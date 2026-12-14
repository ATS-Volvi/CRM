export interface CatalogPriceEntry {
  id: string;
  sku?: string;
  name?: string;
  category?: string;
  unitPrice?: number | null;
  minPrice?: number | null;
  minSellingPrice?: number | null;
  floor_price?: number | null;
  internalCost?: number | null;
  imageUrl?: string | null;
  description?: string | null;
}

export type PromoGuardrailLevel =
  | "ok"
  | "zero_price"
  | "below_cost"
  | "below_floor"
  | "above_std";

export interface PromoGuardrailEvaluation {
  level: PromoGuardrailLevel;
  message: string | null;
  floorPrice: number | null;
  internalCost: number | null;
  discountPct: number | null;
}

const toPositiveNumber = (raw: unknown): number | null => {
  if (raw === null || raw === undefined || raw === "") return null;
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) return null;
  return num;
};

/**
 * Resolves the protected floor rate from Master Data fields (`minSellingPrice`, `minPrice`, or `floor_price`).
 */
export const resolveEffectiveFloorPrice = (entry?: CatalogPriceEntry | null): number | null => {
  if (!entry) return null;
  return (
    toPositiveNumber(entry.minSellingPrice) ??
    toPositiveNumber(entry.minPrice) ??
    toPositiveNumber(entry.floor_price) ??
    null
  );
};

/**
 * Computes a 2-decimal offer price from a standard unit price and `% off` (clamped to `0..100`).
 */
export const computePromoFromDiscountPct = (
  unitPrice: number | null | undefined,
  discountPct: number
): number | null => {
  const std = Number(unitPrice);
  if (!Number.isFinite(std) || std <= 0 || !Number.isFinite(discountPct)) return null;
  const clampedPct = Math.min(100, Math.max(0, discountPct));
  const next = std * (1 - clampedPct / 100);
  return Math.max(0, Number(next.toFixed(2)));
};

/**
 * Computes `% off` when an offer price is lower than a positive standard price.
 */
export const computeDiscountPctFromPromo = (
  unitPrice: number | null | undefined,
  promoPrice: number | null | undefined
): number | null => {
  const std = Number(unitPrice);
  if (!Number.isFinite(std) || std <= 0) return null;
  if (promoPrice === null || promoPrice === undefined) return null;
  const promo = Number(promoPrice);
  if (!Number.isFinite(promo) || promo < 0 || promo >= std) return null;
  const rawPct = ((std - promo) / std) * 100;
  return Number(rawPct.toFixed(rawPct % 1 === 0 ? 0 : 1));
};

/**
 * Checks whether a promo badge is generic/auto-generated so `% Off` updates won't clobber custom labels.
 */
export const shouldAutoUpdatePromoBadge = (badge?: string | null): boolean => {
  const clean = String(badge || "").trim();
  if (!clean) return true;
  if (/^featured\s+offer$/i.test(clean)) return true;
  return /^\d+(?:\.\d+)?%\s*off$/i.test(clean);
};

/**
 * Evaluates a featured offer price against standard rate, floor rate, and internal cost margin.
 */
export const evaluatePromoPriceGuardrail = (
  entry: CatalogPriceEntry | null | undefined,
  promoPrice: number | null | undefined,
  currency = "SAR"
): PromoGuardrailEvaluation => {
  const floorPrice = resolveEffectiveFloorPrice(entry);
  const internalCost = toPositiveNumber(entry?.internalCost);
  const std = toPositiveNumber(entry?.unitPrice);

  if (promoPrice === null || promoPrice === undefined || Number.isNaN(Number(promoPrice))) {
    return {
      level: "ok",
      message: null,
      floorPrice,
      internalCost,
      discountPct: null
    };
  }

  const numericPromo = Number(promoPrice);
  const discountPct = computeDiscountPctFromPromo(std, numericPromo);

  if (numericPromo <= 0 && std !== null) {
    return {
      level: "zero_price",
      message: `Offer price is ${currency} 0 — clear field to use standard rate (${currency} ${std.toLocaleString()}) or adjust above ${currency} 0.`,
      floorPrice,
      internalCost,
      discountPct: 100
    };
  }

  if (internalCost !== null && numericPromo < internalCost) {
    return {
      level: "below_cost",
      message: `Below internal cost (${currency} ${internalCost.toLocaleString()}) — negative margin!`,
      floorPrice,
      internalCost,
      discountPct
    };
  }

  if (floorPrice !== null && numericPromo < floorPrice) {
    return {
      level: "below_floor",
      message: `Below floor rate (${currency} ${floorPrice.toLocaleString()})`,
      floorPrice,
      internalCost,
      discountPct
    };
  }

  if (std !== null && numericPromo > std) {
    return {
      level: "above_std",
      message: `Offer price exceeds standard rate (${currency} ${std.toLocaleString()})`,
      floorPrice,
      internalCost,
      discountPct: null
    };
  }

  return {
    level: "ok",
    message: null,
    floorPrice,
    internalCost,
    discountPct
  };
};
