import {
  computeDiscountPctFromPromo,
  computePromoFromDiscountPct,
  evaluatePromoPriceGuardrail,
  resolveEffectiveFloorPrice,
  shouldAutoUpdatePromoBadge
} from "../utils/promoPricing";

describe("promoPricing guardrail and % off utilities", () => {
  test("resolveEffectiveFloorPrice resolves minSellingPrice > minPrice > floor_price", () => {
    expect(
      resolveEffectiveFloorPrice({ id: "1", minSellingPrice: 60, minPrice: 55, floor_price: 50 })
    ).toBe(60);
    expect(resolveEffectiveFloorPrice({ id: "2", minPrice: 55, floor_price: 50 })).toBe(55);
    expect(resolveEffectiveFloorPrice({ id: "3", floor_price: 50 })).toBe(50);
    expect(resolveEffectiveFloorPrice({ id: "4", minPrice: 0 })).toBeNull();
    expect(resolveEffectiveFloorPrice(null)).toBeNull();
  });

  test("computePromoFromDiscountPct and computeDiscountPctFromPromo convert cleanly", () => {
    expect(computePromoFromDiscountPct(23000, 15)).toBe(19550);
    expect(computePromoFromDiscountPct(68, 25)).toBe(51);
    expect(computePromoFromDiscountPct(100, 150)).toBe(0);
    expect(computePromoFromDiscountPct(100, -10)).toBe(100);
    expect(computePromoFromDiscountPct(0, 15)).toBeNull();

    expect(computeDiscountPctFromPromo(23000, 19550)).toBe(15);
    expect(computeDiscountPctFromPromo(68, 55)).toBe(19.1);
    expect(computeDiscountPctFromPromo(68, 68)).toBeNull();
    expect(computeDiscountPctFromPromo(68, null)).toBeNull();
  });

  test("shouldAutoUpdatePromoBadge preserves custom promo badges", () => {
    expect(shouldAutoUpdatePromoBadge("")).toBe(true);
    expect(shouldAutoUpdatePromoBadge("Featured Offer")).toBe(true);
    expect(shouldAutoUpdatePromoBadge("15% OFF")).toBe(true);
    expect(shouldAutoUpdatePromoBadge("12.5% Off")).toBe(true);
    expect(shouldAutoUpdatePromoBadge("RAMADAN DEAL")).toBe(false);
    expect(shouldAutoUpdatePromoBadge("VIP EXCLUSIVE")).toBe(false);
  });

  test("evaluatePromoPriceGuardrail flags zero price, below cost, below floor, and above standard", () => {
    const entry = {
      id: "pump",
      unitPrice: 23000,
      minPrice: 19500,
      internalCost: 15000
    };

    expect(evaluatePromoPriceGuardrail(entry, null).level).toBe("ok");

    const ok = evaluatePromoPriceGuardrail(entry, 20000);
    expect(ok.level).toBe("ok");
    expect(ok.message).toBeNull();
    expect(ok.discountPct).toBe(13);

    const belowFloor = evaluatePromoPriceGuardrail(entry, 18000);
    expect(belowFloor.level).toBe("below_floor");
    expect(belowFloor.floorPrice).toBe(19500);
    expect(belowFloor.message).toContain("19,500");

    const belowCost = evaluatePromoPriceGuardrail(entry, 14000);
    expect(belowCost.level).toBe("below_cost");
    expect(belowCost.message).toContain("15,000");

    const zeroPrice = evaluatePromoPriceGuardrail(entry, 0);
    expect(zeroPrice.level).toBe("zero_price");
    expect(zeroPrice.floorPrice).toBe(19500);

    const aboveStd = evaluatePromoPriceGuardrail(entry, 25000);
    expect(aboveStd.level).toBe("above_std");
  });
});
