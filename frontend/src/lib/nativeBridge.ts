import { isCapacitorNative } from "./appConfig";

export interface NativePosition {
  latitude: number;
  longitude: number;
  accuracy?: number;
}

/**
 * Captures a photo via Capacitor Camera when running inside an Android/iOS native shell.
 * Returns `null` on web/PWA (caller should fall back to `<input type="file">`) or when cancelled.
 */
export async function captureNativePhoto(tagSlug = "site"): Promise<File | null> {
  if (!isCapacitorNative()) return null;

  const { Camera, CameraResultType, CameraSource } = await import("@capacitor/camera");
  try {
    const perms = await Camera.checkPermissions().catch(() => null);
    if (perms && perms.camera === "denied") {
      await Camera.requestPermissions({ permissions: ["camera", "photos"] }).catch(() => {});
    }

    const photo = await Camera.getPhoto({
      quality: 82,
      allowEditing: false,
      resultType: CameraResultType.Base64,
      source: CameraSource.Camera,
      correctOrientation: true,
      width: 1600,
    });

    if (!photo?.base64String) return null;

    const ext = (photo.format || "jpeg").toLowerCase();
    const mimeType = ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg";
    const binary = atob(photo.base64String);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }

    const safeTag = tagSlug.replace(/[^a-z0-9]+/gi, "_").toLowerCase() || "site";
    return new File([bytes], `field_${safeTag}_${Date.now()}.${ext}`, { type: mimeType });
  } catch (err: any) {
    const msg = String(err?.message || err || "").toLowerCase();
    if (msg.includes("cancel") || msg.includes("dismiss")) {
      return null;
    }
    throw err;
  }
}

/**
 * Resolves live GPS coordinates using native Geolocation on Capacitor or browser navigator.geolocation on web.
 */
export async function getNativeCoordinates(timeoutMs = 15000): Promise<NativePosition> {
  if (isCapacitorNative()) {
    const { Geolocation } = await import("@capacitor/geolocation");
    const perm = await Geolocation.checkPermissions().catch(() => null);
    if (perm && perm.location !== "granted" && perm.coarseLocation !== "granted") {
      await Geolocation.requestPermissions().catch(() => {});
    }
    const pos = await Geolocation.getCurrentPosition({
      enableHighAccuracy: true,
      timeout: timeoutMs,
      maximumAge: 10000,
    });
    return {
      latitude: Number(pos.coords.latitude.toFixed(6)),
      longitude: Number(pos.coords.longitude.toFixed(6)),
      accuracy: pos.coords.accuracy ?? undefined,
    };
  }

  return new Promise((resolve, reject) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      reject(new Error("Geolocation is not supported by your mobile browser."));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          latitude: Number(pos.coords.latitude.toFixed(6)),
          longitude: Number(pos.coords.longitude.toFixed(6)),
          accuracy: pos.coords.accuracy ?? undefined,
        }),
      (err) => reject(err),
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 10000 }
    );
  });
}

/**
 * Subscribes to the Android hardware back button inside Capacitor shells.
 * Returns an unsubscribe cleanup function.
 */
export function registerHardwareBackButton(onBackPressed: () => boolean): () => void {
  if (!isCapacitorNative()) return () => {};

  let cleanupHandle: { remove: () => Promise<void> } | null = null;
  let cancelled = false;

  import("@capacitor/app")
    .then(async ({ App }) => {
      if (cancelled) return;
      cleanupHandle = await App.addListener("backButton", () => {
        const handled = onBackPressed();
        if (!handled) {
          App.exitApp().catch(() => {});
        }
      });
      if (cancelled && cleanupHandle) {
        cleanupHandle.remove().catch(() => {});
      }
    })
    .catch(() => {});

  return () => {
    cancelled = true;
    cleanupHandle?.remove().catch(() => {});
  };
}
