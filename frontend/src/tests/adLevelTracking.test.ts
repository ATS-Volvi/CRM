import {
  buildTrackedCampaignUrl,
  resolveChannelSourceMedium
} from "../utils/campaignTrackingUrl";
import { buildQrSvg, encodeQrMatrix } from "../utils/qrCodeSvg";
import { suggestDefaultVariableValue, buildPreviewSegments } from "../utils/whatsappTemplateHelpers";

describe("Per-Ad / Story Tracked Link Helpers", () => {
  test("appends utm_content cleanly before any URL hash fragment", () => {
    const url = buildTrackedCampaignUrl(
      "WA-BG-SHE",
      "instagram",
      "paid_social",
      "https://crm-k8g4.onrender.com/quote#form",
      "CABIN_AD_1"
    );
    expect(url).toBe(
      "https://crm-k8g4.onrender.com/quote?utm_campaign=WA-BG-SHE&utm_source=instagram&utm_medium=paid_social&utm_content=CABIN_AD_1#form"
    );
  });

  test("omits utm_content when blank or undefined (backward compatible)", () => {
    const url = buildTrackedCampaignUrl(
      "WA-BG-SHE",
      "whatsapp",
      "broadcast",
      "https://crm-k8g4.onrender.com/quote",
      "   "
    );
    expect(url).toBe(
      "https://crm-k8g4.onrender.com/quote?utm_campaign=WA-BG-SHE&utm_source=whatsapp&utm_medium=broadcast"
    );
  });

  test("resolves standard source/medium pairs from platform labels", () => {
    expect(resolveChannelSourceMedium("Instagram")).toEqual({
      source: "instagram",
      medium: "paid_social"
    });
    expect(resolveChannelSourceMedium("WhatsApp Business")).toEqual({
      source: "whatsapp",
      medium: "broadcast"
    });
    expect(resolveChannelSourceMedium("Email")).toEqual({
      source: "email",
      medium: "newsletter"
    });
    expect(resolveChannelSourceMedium("Meta / Facebook")).toEqual({
      source: "facebook",
      medium: "paid_social"
    });
  });

  test("generates scannable QR SVG and resolves {{storefrontUrl}} preview segments", () => {
    const url = "http://localhost:5173/c/WA-Q4-CABN-FFER";
    const matrix = encodeQrMatrix(url);
    expect(matrix.length).toBeGreaterThanOrEqual(21);
    expect(matrix.length).toBe(matrix[0].length);
    const svg = buildQrSvg(url);
    expect(svg.startsWith("<svg ")).toBe(true);
    expect(svg.includes("</svg>")).toBe(true);

    expect(suggestDefaultVariableValue("url", "Browse offer at {{url}}")).toBe("{{storefrontUrl}}");
    const segs = buildPreviewSegments("Tap {{1}} to open offer", [{ key: "1", value: "{{storefrontUrl}}" }], false);
    expect(segs.some((s) => s.resolvedValue?.includes("/c/OFFER"))).toBe(true);
  });
});
