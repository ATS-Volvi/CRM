import {
  buildCampaignOfferPayload,
  serializeCampaignOfferSnapshot
} from "../utils/campaignOfferSnapshot";

describe("CampaignOffersTab Unsaved Changes Snapshot Helper", () => {
  const baseState = {
    enabled: true,
    overrideHeroBanner: false,
    heroBannerUrl: "",
    heroTitle: "",
    heroSubtitle: "",
    expiredBehavior: "catalog_fallback",
    expiredRedirectUrl: "https://face-website-fawn.vercel.app/quote.html",
    featuredProducts: []
  };

  test("normalizes whitespace and matches identical states cleanly", () => {
    const snapA = serializeCampaignOfferSnapshot(baseState);
    const snapB = serializeCampaignOfferSnapshot({
      ...baseState,
      heroTitle: "   ",
      heroBannerUrl: "   "
    });
    expect(snapA).toBe(snapB);
  });

  test("detects featured product selections or promo updates as unsaved changes", () => {
    const initialSnap = serializeCampaignOfferSnapshot(baseState);
    const editedSnap = serializeCampaignOfferSnapshot({
      ...baseState,
      featuredProducts: [
        { productId: "li-002", promoPrice: 22500, promoBadge: "Featured Offer" }
      ]
    });
    expect(editedSnap).not.toBe(initialSnap);

    const payload = buildCampaignOfferPayload({
      ...baseState,
      overrideHeroBanner: true,
      heroBannerUrl: " /api/v1/campaign-assets/poster.png ",
      featuredProducts: [{ productId: "li-002", promoPrice: 22500, promoBadge: "  VIP  " }]
    });
    expect(payload.heroBannerUrl).toBe("/api/v1/campaign-assets/poster.png");
    expect(payload.featuredProducts[0].promoBadge).toBe("VIP");
  });
});
