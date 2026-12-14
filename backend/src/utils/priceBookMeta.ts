import { getDefaultFaceVariantMeta } from "./faceVariantGroups";

export interface PriceBookStorefrontMeta {
  imageUrl: string | null;
  showOnStorefront: boolean;
  isActive: boolean;
  variantGroup: string | null;
  variantLabel: string | null;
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

const cleanOptionalText = (raw: unknown): string | null =>
  typeof raw === "string" && raw.trim() ? raw.trim() : null;

export const extractPriceBookStorefrontMeta = (entry: any): PriceBookStorefrontMeta => {
  const meta = parsePriceBookSegmentPricing(entry?.segmentPricing);
  const rawImg = meta._imageUrl ?? entry?.imageUrl ?? null;
  const imageUrl = typeof rawImg === "string" && rawImg.trim() ? rawImg.trim() : null;
  const isActive = meta._isActive !== false && entry?.isActive !== false;
  const showOnStorefront =
    isActive && meta._showOnStorefront !== false && entry?.showOnStorefront !== false;
  const defaultMeta = getDefaultFaceVariantMeta(entry?.sku);
  const hasOwnGroup = Object.prototype.hasOwnProperty.call(meta, "_variantGroup");
  const hasOwnLabel = Object.prototype.hasOwnProperty.call(meta, "_variantLabel");
  const variantGroup = hasOwnGroup
    ? cleanOptionalText(meta._variantGroup)
    : cleanOptionalText(entry?.variantGroup) ?? defaultMeta?.variantGroup ?? null;
  const variantLabel = hasOwnLabel
    ? cleanOptionalText(meta._variantLabel)
    : cleanOptionalText(entry?.variantLabel) ?? defaultMeta?.variantLabel ?? null;
  return {
    imageUrl,
    showOnStorefront,
    isActive,
    variantGroup,
    variantLabel
  };
};

export const mergePriceBookStorefrontMeta = (
  existingRaw: any,
  patch: {
    imageUrl?: string | null;
    showOnStorefront?: boolean;
    isActive?: boolean;
    variantGroup?: string | null;
    variantLabel?: string | null;
  }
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
  if (patch.variantGroup !== undefined) {
    meta._variantGroup = cleanOptionalText(patch.variantGroup);
  }
  if (patch.variantLabel !== undefined) {
    meta._variantLabel = cleanOptionalText(patch.variantLabel);
  }
  return JSON.stringify(meta);
};
