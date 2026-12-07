import {
  buildTrackedCampaignUrl,
  resolveChannelSourceMedium
} from "../utils/campaignTrackingUrl";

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
});
