import {
  getVariantCountByProductId,
  mergeVariantPool,
  parseStorefrontSpecs,
  resolveProductVariants,
  StorefrontProductItem
} from "../utils/storefrontVariants";

const makeItem = (overrides: Partial<StorefrontProductItem>): StorefrontProductItem => ({
  id: overrides.id || "id-1",
  sku: overrides.sku || "LI-001",
  name: overrides.name || "Sample Product",
  description: overrides.description ?? null,
  category: overrides.category || "General",
  uom: overrides.uom ?? "nos",
  variantGroup: overrides.variantGroup ?? null,
  variantLabel: overrides.variantLabel ?? null,
  imageUrl: overrides.imageUrl ?? null,
  unitPrice: overrides.unitPrice ?? 100,
  promoPrice: overrides.promoPrice ?? null,
  effectivePrice: overrides.effectivePrice ?? overrides.unitPrice ?? 100,
  promoBadge: overrides.promoBadge ?? null,
});

describe("storefrontVariants", () => {
  test("mergeVariantPool keeps featured promotional override first when ID exists in both pools", () => {
    const featured = [
      makeItem({
        id: "camp-2x1",
        sku: "LI-021",
        promoPrice: 55,
        effectivePrice: 55,
        promoBadge: "SUMMER DEAL",
        variantGroup: "Camp Accommodation Plans",
      }),
    ];
    const catalog = [
      makeItem({
        id: "camp-2x1",
        sku: "LI-021",
        promoPrice: null,
        effectivePrice: 68,
        variantGroup: "Camp Accommodation Plans",
      }),
      makeItem({
        id: "camp-1x1",
        sku: "LI-022",
        unitPrice: 130,
        effectivePrice: 130,
        variantGroup: "Camp Accommodation Plans",
      }),
    ];

    const pool = mergeVariantPool(featured, catalog);
    expect(pool).toHaveLength(2);
    expect(pool[0].promoPrice).toBe(55);
    expect(pool[0].promoBadge).toBe("SUMMER DEAL");
    expect(pool[1].sku).toBe("LI-022");
  });

  test("getVariantCountByProductId and resolveProductVariants group siblings cleanly and sort by SKU", () => {
    const pool = [
      makeItem({ id: "v3", sku: "LI-022", variantGroup: "Camp Accommodation Plans" }),
      makeItem({ id: "v1", sku: "LI-016", variantGroup: "Camp Accommodation Plans" }),
      makeItem({ id: "v2", sku: "LI-021", variantGroup: "camp accommodation plans" }),
      makeItem({ id: "solo", sku: "LI-014", variantGroup: null }),
    ];

    const counts = getVariantCountByProductId(pool);
    expect(counts.v1).toBe(3);
    expect(counts.v2).toBe(3);
    expect(counts.v3).toBe(3);
    expect(counts.solo).toBe(1);

    const resolvedCamp = resolveProductVariants(pool[1], pool);
    expect(resolvedCamp.map((r) => r.sku)).toEqual(["LI-016", "LI-021", "LI-022"]);

    const resolvedSolo = resolveProductVariants(pool[3], pool);
    expect(resolvedSolo.map((r) => r.sku)).toEqual(["LI-014"]);
  });

  test("parseStorefrontSpecs parses structured pipe descriptions and drops empty/none tokens", () => {
    const parsed = parseStorefrontSpecs(
      "Quote Code: (none printed) | Sub-cat: Hazardous MWAN | Billing Basis: Per M3 | Min Billing: None"
    );
    expect(parsed.specs).toEqual([
      { label: "Sub-cat", value: "Hazardous MWAN" },
      { label: "Billing Basis", value: "Per M3" },
    ]);
    expect(parsed.plainNotes).toBeNull();
  });
});
