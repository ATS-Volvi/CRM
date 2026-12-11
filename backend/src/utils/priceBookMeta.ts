export interface PriceBookStorefrontMeta {
  imageUrl: string | null;
  showOnStorefront: boolean;
  isActive: boolean;
}

export const parsePriceBookSegmentPricing = (raw: any): Record<string, any> => {
  if (!raw) return {};
  if (typeof raw === "object" && !Array.isArray(raw)) {
    return { ...raw };
  }
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed;
      }
    } catch {}
  }
  return {};
};

export const extractPriceBookStorefrontMeta = (entry: any): PriceBookStorefrontMeta => {
  const meta = parsePriceBookSegmentPricing(entry?.segmentPricing);
  const rawImg = meta._imageUrl ?? entry?.imageUrl ?? null;
  const imageUrl = typeof rawImg === "string" && rawImg.trim() ? rawImg.trim() : null;
  const isActive = meta._isActive !== false && entry?.isActive !== false;
  const showOnStorefront =
    isActive && meta._showOnStorefront !== false && entry?.showOnStorefront !== false;
  return {
    imageUrl,
    showOnStorefront,
    isActive
  };
};

export const mergePriceBookStorefrontMeta = (
  existingRaw: any,
  patch: { imageUrl?: string | null; showOnStorefront?: boolean; isActive?: boolean }
): string => {
  const meta = parsePriceBookSegmentPricing(existingRaw);
  if (patch.imageUrl !== undefined) {
    const cleanImg = typeof patch.imageUrl === "string" ? patch.imageUrl.trim() : "";
    if (cleanImg) meta._imageUrl = cleanImg;
    else delete meta._imageUrl;
  }
  if (patch.showOnStorefront !== undefined) {
    meta._showOnStorefront = Boolean(patch.showOnStorefront);
  }
  if (patch.isActive !== undefined) {
    meta._isActive = Boolean(patch.isActive);
  }
  return JSON.stringify(meta);
};
