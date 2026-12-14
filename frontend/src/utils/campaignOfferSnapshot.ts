export interface OfferFeaturedItem {
  productId: string;
  promoPrice?: number | null;
  promoBadge?: string | null;
}

export interface OfferSnapshotInput {
  enabled: boolean;
  overrideHeroBanner: boolean;
  heroBannerUrl: string;
  heroTitle: string;
  heroSubtitle: string;
  expiredBehavior: string;
  expiredRedirectUrl: string;
  featuredProducts: OfferFeaturedItem[];
}

/**
 * Normalizes Campaign Offer tab state into the exact PUT payload shape
 * so dirty-state detection has zero false positives.
 */
export function buildCampaignOfferPayload(input: OfferSnapshotInput) {
  return {
    enabled: Boolean(input.enabled),
    overrideHeroBanner: Boolean(input.overrideHeroBanner),
    heroBannerUrl: input.heroBannerUrl.trim() || null,
    heroTitle: input.heroTitle.trim() || null,
    heroSubtitle: input.heroSubtitle.trim() || null,
    expiredBehavior: input.expiredBehavior || "catalog_fallback",
    expiredRedirectUrl: input.expiredRedirectUrl.trim() || null,
    featuredProducts: (input.featuredProducts || []).map((item) => ({
      productId: String(item.productId),
      promoPrice:
        item.promoPrice !== undefined && item.promoPrice !== null && !Number.isNaN(Number(item.promoPrice))
          ? Number(item.promoPrice)
          : null,
      promoBadge: item.promoBadge ? String(item.promoBadge).trim() || null : null
    }))
  };
}

export function serializeCampaignOfferSnapshot(input: OfferSnapshotInput): string {
  return JSON.stringify(buildCampaignOfferPayload(input));
}
