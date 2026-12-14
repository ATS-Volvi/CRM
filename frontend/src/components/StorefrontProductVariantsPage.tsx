import { useMemo, useState } from "react";
import { ArrowLeft, Check, Layers, Minus, Plus, ShoppingBag, Tag } from "lucide-react";
import {
  parseStorefrontSpecs,
  resolveProductVariants,
  StorefrontProductItem
} from "../utils/storefrontVariants";

interface StorefrontProductVariantsPageProps<T extends StorefrontProductItem> {
  selectedProduct: T;
  pool: T[];
  currency: string;
  isExpired: boolean;
  selectedQtyMap: Record<string, number>;
  backLabel: string;
  onBack: () => void;
  onAdjustQty: (productId: string, delta: number) => void;
  onSelectCategory?: (category: string) => void;
  onOpenBag?: () => void;
}

export function StorefrontProductVariantsPage<T extends StorefrontProductItem>({
  selectedProduct,
  pool,
  currency,
  isExpired,
  selectedQtyMap,
  backLabel,
  onBack,
  onAdjustQty,
  onSelectCategory,
  onOpenBag
}: StorefrontProductVariantsPageProps<T>) {
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const variants = useMemo(
    () => resolveProductVariants(selectedProduct, pool),
    [selectedProduct, pool]
  );

  const hasMultipleVariants = variants.length > 1;
  const pageTitle =
    hasMultipleVariants && selectedProduct.variantGroup
      ? selectedProduct.variantGroup
      : selectedProduct.name;

  const { specs: heroSpecs, plainNotes } = useMemo(
    () => parseStorefrontSpecs(selectedProduct.description),
    [selectedProduct.description]
  );

  const positivePrices = useMemo(
    () =>
      variants
        .map((v) => Number(v.effectivePrice || 0))
        .filter((n) => Number.isFinite(n) && n > 0),
    [variants]
  );
  const minPrice = positivePrices.length > 0 ? Math.min(...positivePrices) : 0;
  const maxPrice = positivePrices.length > 0 ? Math.max(...positivePrices) : 0;

  const familyQtyTotal = useMemo(
    () => variants.reduce((sum, v) => sum + (selectedQtyMap[v.id] || 0), 0),
    [variants, selectedQtyMap]
  );

  const heroImageUrl =
    selectedProduct.imageUrl || variants.find((v) => Boolean(v.imageUrl))?.imageUrl || null;
  const monogram = (
    selectedProduct.sku ? selectedProduct.sku.split("-")[0] : selectedProduct.name.slice(0, 3)
  ).toUpperCase();

  return (
    <main
      id="storefront-product-detail"
      className="flex-1 max-w-[1320px] w-full mx-auto px-4 sm:px-10 py-8 sm:py-12 pb-28 space-y-10"
    >
      {/* Top Breadcrumb Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 pb-4">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 px-3 py-1.5 border border-neutral-300 bg-white hover:border-neutral-950 hover:bg-neutral-950 hover:text-white text-neutral-900 font-bold tracking-[0.12em] uppercase text-[10px] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{backLabel}</span>
          </button>
          <span className="text-neutral-300">/</span>
          {selectedProduct.category && (
            <>
              <button
                type="button"
                onClick={() => onSelectCategory?.(selectedProduct.category)}
                className="text-[11px] font-semibold tracking-[0.12em] uppercase text-neutral-500 hover:text-neutral-950 cursor-pointer"
              >
                {selectedProduct.category}
              </button>
              <span className="text-neutral-300">/</span>
            </>
          )}
          <span className="font-mono text-[11px] text-neutral-700 font-semibold">
            {hasMultipleVariants ? `${variants.length} Variants` : selectedProduct.sku}
          </span>
        </div>

        {familyQtyTotal > 0 && onOpenBag && (
          <button
            type="button"
            onClick={onOpenBag}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 bg-[#0F4C3A] text-white text-[10px] font-bold tracking-[0.14em] uppercase hover:bg-[#0B3A2C] transition-colors cursor-pointer"
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span>In Bag ({familyQtyTotal}) · Review Quote</span>
          </button>
        )}
      </div>

      {/* Hero Product Overview Card */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
        <div className="lg:col-span-5">
          <div className="relative aspect-[4/3] bg-[#F4F3EF] border border-neutral-200 overflow-hidden">
            {heroImageUrl && !failedImages[selectedProduct.id] ? (
              <img
                src={heroImageUrl}
                alt={pageTitle}
                onError={() =>
                  setFailedImages((prev) => ({ ...prev, [selectedProduct.id]: true }))
                }
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-6 relative select-none">
                <div className="absolute inset-4 border border-neutral-300/60 pointer-events-none" />
                <span className="font-serif text-7xl font-normal tracking-tight text-neutral-900/[0.08]">
                  {monogram}
                </span>
                <span className="mt-2 text-[10px] font-semibold tracking-[0.24em] uppercase text-neutral-400">
                  {selectedProduct.sku || "SPECIFICATION"}
                </span>
              </div>
            )}

            {!isExpired && selectedProduct.promoBadge && (
              <span className="absolute top-3 left-3 px-2.5 py-1 bg-neutral-950 text-white text-[9px] font-bold tracking-[0.18em] uppercase">
                {selectedProduct.promoBadge}
              </span>
            )}
            {hasMultipleVariants && (
              <span className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 px-3 py-1.5 bg-white/95 backdrop-blur border border-neutral-200 text-neutral-950 text-[10px] font-bold tracking-[0.14em] uppercase shadow-sm">
                <Layers className="w-3.5 h-3.5 text-[#0F4C3A]" />
                <span>{variants.length} Variants Available</span>
              </span>
            )}
          </div>
        </div>

        <div className="lg:col-span-7 space-y-5">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold tracking-[0.18em] uppercase text-neutral-400">
              <span>{selectedProduct.category || "Industrial Solutions"}</span>
              <span>·</span>
              <span className="font-mono text-neutral-600">{selectedProduct.sku}</span>
            </div>
            <h1 className="font-serif text-2xl sm:text-4xl text-neutral-950 mt-2 leading-tight">
              {pageTitle}
            </h1>
            {hasMultipleVariants && (
              <p className="text-xs sm:text-sm text-neutral-600 mt-2 leading-relaxed">
                Showing all{" "}
                <strong className="font-semibold text-neutral-950">{variants.length}</strong>{" "}
                options in this product line. Highlighted entry:{" "}
                <span className="font-semibold text-neutral-900">{selectedProduct.name}</span>.
              </p>
            )}
          </div>

          {/* Price Range Summary */}
          <div className="p-4 sm:p-5 bg-white border border-neutral-200 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-[10px] font-bold tracking-[0.18em] uppercase text-neutral-400">
                {hasMultipleVariants ? "Rate Range Across Variants" : "Standard Commercial Rate"}
              </div>
              <div className="text-xl sm:text-2xl font-bold text-neutral-950 mt-1">
                {minPrice > 0
                  ? maxPrice > minPrice
                    ? `${currency} ${minPrice.toLocaleString()} – ${maxPrice.toLocaleString()}`
                    : `${currency} ${minPrice.toLocaleString()}`
                  : "Price on Request"}
              </div>
              {selectedProduct.uom && !hasMultipleVariants && (
                <div className="text-xs text-neutral-500 mt-0.5">
                  Unit of Measure: <span className="font-medium">{selectedProduct.uom}</span>
                </div>
              )}
            </div>

            {!hasMultipleVariants && (
              <div>
                {(selectedQtyMap[selectedProduct.id] || 0) > 0 ? (
                  <div className="inline-flex items-center border border-neutral-950 bg-neutral-950 text-white">
                    <button
                      type="button"
                      onClick={() => onAdjustQty(selectedProduct.id, -1)}
                      className="px-3.5 py-2.5 hover:bg-neutral-800 cursor-pointer"
                      aria-label="Decrease quantity"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-10 text-center text-sm font-bold">
                      {selectedQtyMap[selectedProduct.id]}
                    </span>
                    <button
                      type="button"
                      onClick={() => onAdjustQty(selectedProduct.id, 1)}
                      className="px-3.5 py-2.5 hover:bg-neutral-800 cursor-pointer"
                      aria-label="Increase quantity"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => onAdjustQty(selectedProduct.id, 1)}
                    className="px-6 py-3 bg-neutral-950 hover:bg-[#0F4C3A] text-white text-[11px] font-bold tracking-[0.16em] uppercase transition-colors cursor-pointer"
                  >
                    + Add to Quote Bag
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Structured Specification Chips */}
          {(heroSpecs.length > 0 || plainNotes) && (
            <div className="space-y-2.5">
              <div className="text-[10px] font-bold tracking-[0.18em] uppercase text-neutral-400">
                Specifications & Billing Terms
              </div>
              {heroSpecs.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {heroSpecs.map((spec, idx) => (
                    <div
                      key={`${spec.label}-${idx}`}
                      className="px-3.5 py-2.5 bg-white border border-neutral-200 text-xs"
                    >
                      <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-neutral-400 block">
                        {spec.label}
                      </span>
                      <span className="text-neutral-900 font-medium mt-0.5 block">
                        {spec.value}
                      </span>
                    </div>
                  ))}
                </div>
              )}
              {plainNotes && (
                <p className="text-xs sm:text-sm text-neutral-600 leading-relaxed bg-white border border-neutral-200 px-3.5 py-2.5">
                  {plainNotes}
                </p>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Variants List Section */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-neutral-200 pb-3">
          <div>
            <div className="text-[10px] font-bold tracking-[0.2em] uppercase text-neutral-400">
              {hasMultipleVariants ? "SELECT VARIANT & QUANTITY" : "SELECTED CONFIGURATION"}
            </div>
            <h2 className="font-serif text-xl sm:text-2xl text-neutral-950 mt-0.5">
              {hasMultipleVariants
                ? `All ${variants.length} Variants`
                : "Line Item Details"}
            </h2>
          </div>
          <p className="text-xs text-neutral-500">
            Add one or more configurations directly to your Quote Bag.
          </p>
        </div>

        <div className="space-y-3">
          {variants.map((variant) => {
            const qty = selectedQtyMap[variant.id] || 0;
            const inBag = qty > 0;
            const isHighlighted = variant.id === selectedProduct.id;
            const hasDiscount =
              !isExpired &&
              variant.promoPrice !== null &&
              variant.promoPrice < variant.unitPrice;
            const discountPct =
              hasDiscount && variant.unitPrice > 0
                ? Math.round(
                    ((variant.unitPrice - Number(variant.promoPrice)) / variant.unitPrice) * 100
                  )
                : 0;
            const { specs } = parseStorefrontSpecs(variant.description);
            const primaryTitle = variant.variantLabel || variant.name;

            return (
              <div
                key={variant.id}
                data-testid={`variant-row-${variant.sku || variant.id}`}
                className={`p-4 sm:p-5 bg-white border transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                  isHighlighted
                    ? "border-neutral-950 ring-1 ring-neutral-950/15"
                    : "border-neutral-200 hover:border-neutral-400"
                }`}
              >
                <div className="flex items-start sm:items-center gap-4 min-w-0 flex-1">
                  {variant.imageUrl && !failedImages[variant.id] ? (
                    <img
                      src={variant.imageUrl}
                      alt={variant.name}
                      loading="lazy"
                      onError={() =>
                        setFailedImages((prev) => ({ ...prev, [variant.id]: true }))
                      }
                      className="w-16 h-14 object-cover border border-neutral-200 shrink-0 bg-[#F4F3EF]"
                    />
                  ) : (
                    <div className="w-16 h-14 bg-[#F4F3EF] border border-neutral-200 flex items-center justify-center text-[10px] font-mono text-neutral-500 shrink-0">
                      {variant.sku || "VAR"}
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-[10px] font-semibold tracking-[0.14em] uppercase">
                      <span className="font-mono text-neutral-600">{variant.sku}</span>
                      {variant.uom && (
                        <span className="px-2 py-0.5 bg-neutral-100 text-neutral-700 border border-neutral-200">
                          {variant.uom}
                        </span>
                      )}
                      {hasMultipleVariants && isHighlighted && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-neutral-950 text-white text-[9px] font-bold">
                          <Check className="w-2.5 h-2.5" />
                          <span>Selected</span>
                        </span>
                      )}
                      {!isExpired && (variant.promoBadge || discountPct > 0) && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-amber-50 text-amber-900 border border-amber-300 text-[9px] font-bold">
                          <Tag className="w-2.5 h-2.5" />
                          <span>{variant.promoBadge || `${discountPct}% OFF`}</span>
                        </span>
                      )}
                      {inBag && (
                        <span className="px-2 py-0.5 bg-[#0F4C3A] text-white text-[9px] font-bold">
                          IN BAG · {qty}
                        </span>
                      )}
                    </div>

                    <h3 className="text-sm sm:text-base font-semibold text-neutral-950 mt-1">
                      {primaryTitle}
                    </h3>
                    {variant.variantLabel && variant.name !== variant.variantLabel && (
                      <p className="text-xs text-neutral-500 mt-0.5">{variant.name}</p>
                    )}

                    {specs.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {specs
                          .filter((s) => !/quote code|code/i.test(s.label))
                          .slice(0, 3)
                          .map((spec, idx) => (
                            <span
                              key={`${spec.label}-${idx}`}
                              className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#FAF9F6] border border-neutral-200 text-[11px] text-neutral-600"
                            >
                              <span className="text-neutral-400">{spec.label}:</span>
                              <span className="font-medium text-neutral-800">{spec.value}</span>
                            </span>
                          ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-5 pt-3 sm:pt-0 border-t sm:border-t-0 border-neutral-100 shrink-0">
                  <div className="text-left sm:text-right">
                    <div className="text-base font-bold text-neutral-950">
                      {Number(variant.effectivePrice || 0) > 0
                        ? `${currency} ${Number(variant.effectivePrice).toLocaleString()}`
                        : "Price on Request"}
                    </div>
                    {hasDiscount && (
                      <div className="flex items-center sm:justify-end gap-2 text-[11px] mt-0.5">
                        <span className="text-neutral-400 line-through">
                          {currency} {Number(variant.unitPrice).toLocaleString()}
                        </span>
                        {discountPct > 0 && (
                          <span className="font-bold text-[#0F4C3A]">Save {discountPct}%</span>
                        )}
                      </div>
                    )}
                  </div>

                  {inBag ? (
                    <div className="inline-flex items-center border border-neutral-950 bg-neutral-950 text-white">
                      <button
                        type="button"
                        onClick={() => onAdjustQty(variant.id, -1)}
                        className="px-3 py-2 hover:bg-neutral-800 cursor-pointer"
                        aria-label={`Decrease quantity for ${variant.name}`}
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-8 text-center text-xs font-bold">{qty}</span>
                      <button
                        type="button"
                        onClick={() => onAdjustQty(variant.id, 1)}
                        className="px-3 py-2 hover:bg-neutral-800 cursor-pointer"
                        aria-label={`Increase quantity for ${variant.name}`}
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onAdjustQty(variant.id, 1)}
                      className="px-4 py-2.5 border border-neutral-950 text-neutral-950 hover:bg-neutral-950 hover:text-white text-[10px] font-bold tracking-[0.16em] uppercase transition-colors cursor-pointer"
                    >
                      Add to Quote
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </main>
  );
}
