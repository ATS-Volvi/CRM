import test from "node:test";
import assert from "node:assert/strict";
import { getDefaultFaceVariantMeta } from "../../src/utils/faceVariantGroups";
import {
  extractPriceBookStorefrontMeta,
  mergePriceBookStorefrontMeta
} from "../../src/utils/priceBookMeta";

test("getDefaultFaceVariantMeta returns canonical families for multi-variant SKUs", () => {
  const camp2x1 = getDefaultFaceVariantMeta("LI-021");
  assert.deepEqual(camp2x1, {
    variantGroup: "Camp Accommodation Plans",
    variantLabel: "2x1 Junior · 2 Meals (Sat–Thu)"
  });

  const paintCans = getDefaultFaceVariantMeta("li-039");
  assert.deepEqual(paintCans, {
    variantGroup: "Hazardous Waste Treatment & Disposal (MWAN)",
    variantLabel: "Empty Paint Cans"
  });

  assert.equal(getDefaultFaceVariantMeta("LI-014"), null);
  assert.equal(getDefaultFaceVariantMeta("CUSTOM-999"), null);
});

test("extractPriceBookStorefrontMeta falls back to SKU variant defaults unless explicitly overridden or cleared", () => {
  const fallback = extractPriceBookStorefrontMeta({ sku: "LI-021", segmentPricing: "{}" });
  assert.equal(fallback.variantGroup, "Camp Accommodation Plans");
  assert.equal(fallback.variantLabel, "2x1 Junior · 2 Meals (Sat–Thu)");

  const customSeg = mergePriceBookStorefrontMeta("{}", {
    variantGroup: "Custom Executive Suites",
    variantLabel: "VIP Suite"
  });
  const overridden = extractPriceBookStorefrontMeta({ sku: "LI-021", segmentPricing: customSeg });
  assert.equal(overridden.variantGroup, "Custom Executive Suites");
  assert.equal(overridden.variantLabel, "VIP Suite");

  // Explicitly clearing removes fallback without losing other segmentPricing flags
  const clearedSeg = mergePriceBookStorefrontMeta(customSeg, {
    showOnStorefront: true,
    variantGroup: "",
    variantLabel: null
  });
  const cleared = extractPriceBookStorefrontMeta({ sku: "LI-021", segmentPricing: clearedSeg });
  assert.equal(cleared.variantGroup, null);
  assert.equal(cleared.variantLabel, null);
  assert.equal(cleared.showOnStorefront, true);
});
