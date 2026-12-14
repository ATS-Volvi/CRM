import { useState } from "react";
import { AlertTriangle, Trash2 } from "lucide-react";
import {
  CatalogPriceEntry,
  computeDiscountPctFromPromo,
  computePromoFromDiscountPct,
  evaluatePromoPriceGuardrail,
  shouldAutoUpdatePromoBadge
} from "../utils/promoPricing";

export interface FeaturedProductValue {
  productId: string;
  promoPrice?: number | null;
  promoBadge?: string | null;
}

interface FeaturedProductPriceRowProps {
  item: FeaturedProductValue;
  entry?: CatalogPriceEntry | null;
  currency: string;
  showThumbnail?: boolean;
  onChangeMeta: (patch: Partial<FeaturedProductValue>) => void;
  onRemove: () => void;
}

export function FeaturedProductPriceRow({
  item,
  entry,
  currency,
  showThumbnail = false,
  onChangeMeta,
  onRemove
}: FeaturedProductPriceRowProps) {
  const [priceMode, setPriceMode] = useState<"amount" | "percent">("amount");

  const unitPrice = Number(entry?.unitPrice || 0);
  const canUsePercent = unitPrice > 0;
  const guardrail = evaluatePromoPriceGuardrail(entry, item.promoPrice, currency);
  const currentDiscountPct = computeDiscountPctFromPromo(unitPrice, item.promoPrice);

  const handlePercentChange = (rawValue: string) => {
    if (rawValue === "") {
      onChangeMeta({
        promoPrice: null,
        ...(shouldAutoUpdatePromoBadge(item.promoBadge) ? { promoBadge: "Featured Offer" } : {})
      });
      return;
    }
    const pct = Number(rawValue);
    if (!Number.isFinite(pct)) return;
    const clampedPct = Math.min(100, Math.max(0, pct));
    const computedPromo = computePromoFromDiscountPct(unitPrice, clampedPct);
    const formattedPct = Number(clampedPct.toFixed(1));
    const nextPatch: Partial<FeaturedProductValue> = {
      promoPrice: computedPromo
    };
    if (shouldAutoUpdatePromoBadge(item.promoBadge)) {
      nextPatch.promoBadge =
        formattedPct > 0 ? `${formattedPct}% OFF` : "Featured Offer";
    }
    onChangeMeta(nextPatch);
  };

  const isSevere =
    guardrail.level === "below_cost" || guardrail.level === "zero_price";
  const hasAlert = guardrail.level !== "ok" && Boolean(guardrail.message);

  return (
    <div
      className={`rounded-xl border text-xs transition-colors ${
        isSevere
          ? "bg-rose-50/70 dark:bg-rose-950/30 border-rose-300 dark:border-rose-800"
          : hasAlert
          ? "bg-amber-50/70 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800"
          : "bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800"
      }`}
    >
      <div className="flex flex-wrap items-center gap-2 p-2.5">
        {showThumbnail && (
          entry?.imageUrl ? (
            <img
              src={entry.imageUrl}
              alt={entry.name || item.productId}
              className="w-9 h-9 rounded-lg object-cover border border-emerald-200 shrink-0"
            />
          ) : (
            <div className="w-9 h-9 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold text-[10px] shrink-0">
              {entry?.sku ? entry.sku.split("-")[0] : "SKU"}
            </div>
          )
        )}

        <div className="flex-1 min-w-[140px]">
          <div className="font-bold text-slate-900 dark:text-white truncate">
            {entry?.name || item.productId}
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500">
            {entry?.sku && <span>{entry.sku} ·</span>}
            <span>
              Std: {currency} {unitPrice.toLocaleString()}
            </span>
            {guardrail.floorPrice !== null && (
              <span className="text-slate-600 dark:text-slate-300 font-medium">
                · Floor: {currency} {guardrail.floorPrice.toLocaleString()}
              </span>
            )}
            {guardrail.level === "ok" && currentDiscountPct !== null && (
              <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white font-bold text-[9px]">
                -{currentDiscountPct}%
              </span>
            )}
          </div>
        </div>

        {/* Amount vs % Off input + mode toggle */}
        <div className="flex items-center gap-1">
          <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden">
            <button
              type="button"
              onClick={() => setPriceMode("amount")}
              className={`px-1.5 py-1 text-[10px] font-bold cursor-pointer transition-colors ${
                priceMode === "amount"
                  ? "bg-slate-900 text-white"
                  : "text-slate-500 hover:bg-slate-100"
              }`}
              title="Enter fixed offer price"
            >
              {currency}
            </button>
            <button
              type="button"
              disabled={!canUsePercent}
              onClick={() => setPriceMode("percent")}
              className={`px-1.5 py-1 text-[10px] font-bold transition-colors ${
                !canUsePercent
                  ? "text-slate-300 cursor-not-allowed"
                  : priceMode === "percent"
                  ? "bg-slate-900 text-white cursor-pointer"
                  : "text-slate-500 hover:bg-slate-100 cursor-pointer"
              }`}
              title={
                canUsePercent
                  ? "Calculate offer price by % off standard rate"
                  : "Standard price must be > 0 to use %"
              }
            >
              %
            </button>
          </div>

          {priceMode === "amount" ? (
            <input
              type="number"
              min="0"
              step="0.01"
              value={item.promoPrice ?? ""}
              onChange={(e) =>
                onChangeMeta({
                  promoPrice: e.target.value === "" ? null : Number(e.target.value)
                })
              }
              placeholder="Offer price"
              aria-label={`Offer price for ${entry?.name || item.productId}`}
              className={`w-24 px-2 py-1 rounded-lg border bg-white dark:bg-slate-900 text-[11px] ${
                isSevere
                  ? "border-rose-400 focus:outline-none focus:ring-1 focus:ring-rose-400"
                  : hasAlert
                  ? "border-amber-400 focus:outline-none focus:ring-1 focus:ring-amber-400"
                  : "border-slate-200 dark:border-slate-700"
              }`}
            />
          ) : (
            <div className="flex items-center gap-1">
              <input
                type="number"
                min="0"
                max="100"
                step="0.5"
                value={currentDiscountPct ?? ""}
                onChange={(e) => handlePercentChange(e.target.value)}
                placeholder="% off"
                aria-label={`Discount percent for ${entry?.name || item.productId}`}
                className="w-16 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px]"
              />
              {item.promoPrice != null && (
                <span className="text-[10px] font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                  = {currency} {Number(item.promoPrice).toLocaleString()}
                </span>
              )}
            </div>
          )}
        </div>

        <input
          type="text"
          value={item.promoBadge || ""}
          onChange={(e) => onChangeMeta({ promoBadge: e.target.value })}
          placeholder="Badge (e.g. 15% OFF)"
          className="w-28 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px]"
        />

        <button
          type="button"
          onClick={onRemove}
          className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
          title="Remove"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>

      {hasAlert && (
        <div
          className={`px-2.5 py-1.5 border-t flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold ${
            isSevere
              ? "border-rose-200 text-rose-800 dark:border-rose-800 dark:text-rose-200"
              : "border-amber-200 text-amber-800 dark:border-amber-800 dark:text-amber-200"
          }`}
        >
          <span className="inline-flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>{guardrail.message}</span>
          </span>

          {(guardrail.level === "below_floor" ||
            guardrail.level === "below_cost" ||
            guardrail.level === "zero_price") &&
            guardrail.floorPrice !== null && (
              <button
                type="button"
                onClick={() =>
                  onChangeMeta({
                    promoPrice: guardrail.floorPrice
                  })
                }
                className="px-2 py-0.5 rounded bg-white border border-current text-[10px] font-bold hover:bg-slate-50 cursor-pointer shrink-0"
              >
                Use Floor ({currency} {guardrail.floorPrice.toLocaleString()})
              </button>
            )}
        </div>
      )}
    </div>
  );
}
