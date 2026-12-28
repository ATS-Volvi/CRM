import {
  getApiBaseUrl,
  resolveApiUrl,
  isInspectorAppMode,
  shouldPersistAuthSession,
  isDemoToolsEnabled,
} from "../lib/appConfig";
import { resolveUploadMimeType, uploadInspectionPhoto } from "../lib/siteInspectionUpload";
import { captureNativePhoto } from "../lib/nativeBridge";
import { siteInspectionApi } from "../api/siteInspection";

describe("Mobile App Store / Capacitor Config & S3 Photo Upload", () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
    jest.restoreAllMocks();
  });

  test("1. resolveApiUrl keeps relative paths on web CRM and prefixes VITE_API_BASE_URL for native builds", () => {
    delete process.env.VITE_API_BASE_URL;
    expect(getApiBaseUrl()).toBe("");
    expect(resolveApiUrl("/api/v1/site-inspections")).toBe("/api/v1/site-inspections");

    process.env.VITE_API_BASE_URL = "https://crm-k8g4.onrender.com/";
    expect(getApiBaseUrl()).toBe("https://crm-k8g4.onrender.com");
    expect(resolveApiUrl("/api/v1/auth/login")).toBe("https://crm-k8g4.onrender.com/api/v1/auth/login");
    expect(resolveApiUrl("https://s3.example.com/presigned")).toBe("https://s3.example.com/presigned");
  });

  test("2. isInspectorAppMode toggles dedicated app mode, persistent session, and hides demo tools", () => {
    delete process.env.VITE_APP_MODE;
    expect(isInspectorAppMode()).toBe(false);
    expect(isDemoToolsEnabled()).toBe(true);
    expect(shouldPersistAuthSession("sales_rep")).toBe(false);
    expect(shouldPersistAuthSession("site_manager")).toBe(true);

    process.env.VITE_APP_MODE = "inspector";
    expect(isInspectorAppMode()).toBe(true);
    expect(isDemoToolsEnabled()).toBe(false);
    expect(shouldPersistAuthSession("sales_rep")).toBe(true);
  });

  test("3. resolveUploadMimeType normalizes common field image/PDF extensions", () => {
    expect(resolveUploadMimeType("gate.JPG")).toBe("image/jpeg");
    expect(resolveUploadMimeType("layout.png")).toBe("image/png");
    expect(resolveUploadMimeType("hazard.webp")).toBe("image/webp");
    expect(resolveUploadMimeType("permit.pdf")).toBe("application/pdf");
  });

  test("4. uploadInspectionPhoto uses 3-step presign -> S3 PUT -> complete when storageDriver is s3", async () => {
    const presignSpy = jest
      .spyOn(siteInspectionApi, "presignAttachment")
      .mockResolvedValue({
        uploadUrl: "https://bucket.s3.amazonaws.com/signed-key",
        storageKey: "inspections/1/photo.jpg",
        expiresIn: 300,
      });
    const completeSpy = jest
      .spyOn(siteInspectionApi, "completeAttachment")
      .mockResolvedValue({ id: "att-s3-1" });
    const multipartSpy = jest.spyOn(siteInspectionApi, "uploadAttachments").mockResolvedValue([]);

    const fetchMock = jest.fn().mockResolvedValue({ ok: true, status: 200 } as any);
    (global as any).fetch = fetchMock;

    const blob = new Blob(["fake-jpeg"], { type: "image/jpeg" });
    const res = await uploadInspectionPhoto({
      inspectionId: "insp-1",
      file: blob,
      fileName: "gate.jpg",
      storageDriver: "s3",
      tag: "Gate / Access Point",
      caption: "Gate - Synced",
    });

    expect(res).toEqual({ id: "att-s3-1" });
    expect(presignSpy).toHaveBeenCalledWith("insp-1", {
      fileName: "gate.jpg",
      mimeType: "image/jpeg",
      sizeBytes: blob.size,
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "https://bucket.s3.amazonaws.com/signed-key",
      expect.objectContaining({ method: "PUT", credentials: "omit", mode: "cors" })
    );
    expect(completeSpy).toHaveBeenCalledWith("insp-1", {
      storageKey: "inspections/1/photo.jpg",
      fileName: "gate.jpg",
      tag: "Gate / Access Point",
      caption: "Gate - Synced",
    });
    expect(multipartSpy).not.toHaveBeenCalled();
  });

  test("5. uploadInspectionPhoto falls back to multipart upload + tag update in local storage mode", async () => {
    const multipartSpy = jest
      .spyOn(siteInspectionApi, "uploadAttachments")
      .mockResolvedValue([{ id: "att-local-1" }]);
    const updateSpy = jest
      .spyOn(siteInspectionApi, "updateAttachment")
      .mockResolvedValue({ id: "att-local-1", tag: "Hazard / Road Obstacle" });

    const blob = new Blob(["fake-jpeg"], { type: "image/jpeg" });
    const res = await uploadInspectionPhoto({
      inspectionId: "insp-2",
      file: blob,
      fileName: "road.jpg",
      storageDriver: "local",
      tag: "Hazard / Road Obstacle",
      caption: "Road - Captured",
    });

    expect(res).toEqual({ id: "att-local-1" });
    expect(multipartSpy).toHaveBeenCalled();
    expect(updateSpy).toHaveBeenCalledWith("insp-2", "att-local-1", {
      tag: "Hazard / Road Obstacle",
      caption: "Road - Captured",
    });
  });

  test("6. captureNativePhoto cleanly returns null outside Capacitor native shells", async () => {
    const file = await captureNativePhoto("Gate / Access Point");
    expect(file).toBeNull();
  });
});
