export interface StorefrontProductItem {
  id: string;
  sku: string;
  name: string;
  description?: string | null;
  category: string;
  uom?: string | null;
  variantGroup?: string | null;
  variantLabel?: string | null;
  imageUrl?: string | null;
  unitPrice: number;
  promoPrice: number | null;
  effectivePrice: number;
  promoBadge: string | null;
}

export interface ParsedSpecItem {
  label: string;
  value: string;
}

const normalizeGroupKey = (raw?: string | null): string =>
  String(raw || "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();

/**
 * Parses pipe-delimited or bullet-delimited catalog descriptions (e.g.
 * "Quote Code: 3416-FACEC | Billing Basis: Per PAX / Day | Sub-Category: Junior")
 * into structured spec pairs while skipping placeholder values.
 */
export const parseStorefrontSpecs = (description?: string | null): {
  specs: ParsedSpecItem[];
  plainNotes: string | null;
} => {
  const raw = String(description || "").trim();
  if (!raw) return { specs: [], plainNotes: null };

  const segments = raw
    .split(/\s*[|•]\s*/)
    .map((s) => s.trim())
    .filter(Boolean);

  const specs: ParsedSpecItem[] = [];
  const plainParts: string[] = [];

  for (const seg of segments) {
    const colonIdx = seg.indexOf(":");
    if (colonIdx > 0 && colonIdx < 32) {
      const label = seg.slice(0, colonIdx).trim();
      const value = seg.slice(colonIdx + 1).trim();
      const valLower = value.toLowerCase();
      if (
        !value ||
        valLower === "none" ||
        valLower === "(none printed)" ||
        valLower === "n/a"
      ) {
        continue;
      }
      specs.push({ label, value });
    } else {
      plainParts.push(seg);
    }
  }

  return {
    specs,
    plainNotes: plainParts.length > 0 ? plainParts.join(" · ") : null,
  };
};

/**
 * Merges featured campaign items (which carry promo prices & badges) with full catalog items,
 * keeping the featured version first whenever the same product ID appears in both lists.
 */
export const mergeVariantPool = <T extends StorefrontProductItem>(
  featuredProducts: T[] = [],
  catalogProducts: T[] = []
): T[] => {
  const seen = new Set<string>();
  const merged: T[] = [];
  for (const item of [...featuredProducts, ...catalogProducts]) {
    const id = String(item?.id || "").trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    merged.push(item);
  }
  return merged;
};

/**
 * Maps each product ID to the number of active variants in its variant family (`>= 1`).
 */
export const getVariantCountByProductId = <T extends StorefrontProductItem>(
  pool: T[]
): Record<string, number> => {
  const countsByGroup = new Map<string, number>();
  for (const item of pool) {
    const key = normalizeGroupKey(item.variantGroup);
    if (!key) continue;
    countsByGroup.set(key, (countsByGroup.get(key) || 0) + 1);
  }

  const out: Record<string, number> = {};
  for (const item of pool) {
    const key = normalizeGroupKey(item.variantGroup);
    out[item.id] = key ? countsByGroup.get(key) || 1 : 1;
  }
  return out;
};

/**
 * Resolves all variants belonging to the same `variantGroup` as `selectedProduct`,
 * sorted stably by SKU (putting the selected product first when SKU is blank).
 */
export const resolveProductVariants = <T extends StorefrontProductItem>(
  selectedProduct: T,
  pool: T[]
): T[] => {
  const targetKey = normalizeGroupKey(selectedProduct.variantGroup);
  if (!targetKey) return [selectedProduct];

  const matching: T[] = [];
  const seenIds = new Set<string>();
  for (const item of [selectedProduct, ...pool]) {
    if (!item?.id || seenIds.has(item.id)) continue;
    if (normalizeGroupKey(item.variantGroup) === targetKey) {
      seenIds.add(item.id);
      matching.push(item);
    }
  }

  if (matching.length <= 1) return [selectedProduct];

  return matching.sort((a, b) => {
    const skuA = String(a.sku || "").trim();
    const skuB = String(b.sku || "").trim();
    if (skuA && skuB && skuA !== skuB) {
      return skuA.localeCompare(skuB, undefined, { numeric: true, sensitivity: "base" });
    }
    return String(a.name || "").localeCompare(String(b.name || ""));
  });
};
