import React, { useState } from "react";
import {
  Layers,
  Maximize2,
  Minimize2,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

export interface StackItem {
  id: string;
  label: string;
  shortLabel?: string;
  badge?: string | number | null;
  badgeColor?: string;
  icon: React.ReactNode;
  content: React.ReactNode;
}

export interface DossierSmartStackProps {
  items: StackItem[];
  defaultTab?: string;
  title?: string;
  className?: string;
}

export const DossierSmartStack: React.FC<DossierSmartStackProps> = ({
  items,
  defaultTab,
  title = "Dossier Smart Stack",
  className = ""
}) => {
  const [activeIndex, setActiveIndex] = useState(() => {
    if (defaultTab) {
      const idx = items.findIndex((it) => it.id === defaultTab);
      return idx >= 0 ? idx : 0;
    }
    return 0;
  });

  const [isExpanded, setIsExpanded] = useState(false);
  const [touchStartX, setTouchStartX] = useState<number | null>(null);

  if (items.length === 0) return null;

  const currentItem = items[activeIndex] || items[0];

  const handlePrev = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setActiveIndex((prev) => (prev > 0 ? prev - 1 : items.length - 1));
  };

  const handleNext = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setActiveIndex((prev) => (prev < items.length - 1 ? prev + 1 : 0));
  };

  // Touch swipe support (left = next, right = prev)
  const onTouchStart = (e: React.TouchEvent) => {
    setTouchStartX(e.touches[0].clientX);
  };

  const onTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX === null) return;
    const touchEndX = e.changedTouches[0].clientX;
    const diff = touchStartX - touchEndX;
    if (diff > 45) {
      handleNext();
    } else if (diff < -45) {
      handlePrev();
    }
    setTouchStartX(null);
  };

  return (
    <div className={`relative transition-all duration-300 ${className}`}>
      {/* Main Bundle Card Surface */}
      <div
        onTouchStart={!isExpanded ? onTouchStart : undefined}
        onTouchEnd={!isExpanded ? onTouchEnd : undefined}
        className="zen-card rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs p-4 relative overflow-hidden transition-all duration-200 select-text"
      >
        {/* Top Header: Bundle Title & Expand/Collapse Toggle */}
        <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-100 dark:border-slate-800/80">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-xl bg-[#0D3B2E] text-[#DAF1DE] flex items-center justify-center shadow-2xs shrink-0">
              <Layers className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0">
              <span className="text-[10px] uppercase tracking-wider font-bold text-[#235347] dark:text-emerald-400/80 block leading-tight">
                Smart Stack
              </span>
              <h3 className="text-[13px] font-bold text-slate-900 dark:text-white leading-snug">
                {title}
              </h3>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={() => setIsExpanded(!isExpanded)}
              className="flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:text-[#0D3B2E] dark:hover:text-emerald-400 bg-slate-50/90 dark:bg-slate-800/80 hover:bg-[#DAF1DE]/50 dark:hover:bg-slate-800 transition-all cursor-pointer border border-slate-200/90 dark:border-slate-700 active:scale-95"
              title={isExpanded ? "Collapse to single card bundle" : "Expand all cards in full"}
            >
              {isExpanded ? (
                <>
                  <Minimize2 className="w-3 h-3 text-[#235347] dark:text-emerald-400" />
                  <span>Collapse</span>
                </>
              ) : (
                <>
                  <Maximize2 className="w-3 h-3 text-[#235347] dark:text-emerald-400" />
                  <span>Expand ({items.length})</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* ── BUNDLED VIEW: Single Active Card with Segmented Switcher & Stack Pager ── */}
        {!isExpanded ? (
          <div className="space-y-3">
            {/* White Pill Capsule Bar matching Workspace Tab Switcher */}
            <div className="bg-white dark:bg-slate-900 p-1 rounded-full flex items-center justify-between gap-0.5 border border-slate-200/90 dark:border-slate-800 shadow-2xs overflow-x-auto no-scrollbar">
              {items.map((item, idx) => {
                const isActive = idx === activeIndex;
                const isNumericBadge =
                  typeof item.badge === "number" ||
                  (typeof item.badge === "string" && /^\d+$/.test(item.badge));
                const isPendingBadge = item.badge === "Fetching";
                const isDense = items.length >= 4;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveIndex(idx)}
                    title={item.label}
                    className={`${isDense ? "px-1.5 py-1 text-[10px] gap-0.5" : "flex-1 px-2 py-1.5 text-[11px] gap-1"} flex items-center justify-center rounded-full transition-all duration-150 cursor-pointer whitespace-nowrap border ${isActive
                        ? "bg-[#E5E7EB] text-slate-900 border-[#D1D5DB] shadow-2xs font-bold dark:bg-slate-700 dark:text-white dark:border-slate-600"
                        : "text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-slate-800 border-transparent font-medium"
                      }`}
                  >
                    <span className={`shrink-0 ${isDense ? "scale-90" : ""} ${isActive ? "text-slate-900 dark:text-white" : "text-slate-500 dark:text-slate-400"}`}>
                      {item.icon}
                    </span>
                    <span>{item.shortLabel || item.label}</span>
                    {isNumericBadge && (
                      <span
                        className={`text-[9px] font-bold px-1 py-0 rounded-full shrink-0 tabular-nums leading-snug ${isActive
                            ? "bg-white text-slate-900 dark:bg-slate-800 dark:text-slate-100"
                            : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                          }`}
                      >
                        {item.badge}
                      </span>
                    )}
                    {isPendingBadge && (
                      <span
                        className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Active Widget Content Body */}
            <div className="min-h-[180px] transition-all duration-200">
              {currentItem.content}
            </div>

            {/* Clean Stack Pagination Footer */}
            <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-400">
              <button
                type="button"
                onClick={(e) => handlePrev(e)}
                className="px-2.5 py-1 rounded-full bg-white dark:bg-slate-800 border border-slate-200/90 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-semibold text-[11px] transition-all cursor-pointer flex items-center gap-1 hover:bg-slate-50 active:scale-95"
                title="Previous card in stack"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Prev</span>
              </button>

              <div className="flex items-center gap-1.5">
                {items.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveIndex(idx)}
                    className={`transition-all rounded-full cursor-pointer ${idx === activeIndex
                        ? "w-4 h-1.5 bg-[#0D3B2E] dark:bg-emerald-500"
                        : "w-1.5 h-1.5 bg-slate-300 dark:bg-slate-700 hover:bg-slate-400"
                      }`}
                    title={`Switch to ${item.label}`}
                  />
                ))}
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-300 ml-1 tabular-nums">
                  {activeIndex + 1} / {items.length}
                </span>
              </div>

              <button
                type="button"
                onClick={(e) => handleNext(e)}
                className="px-2.5 py-1 rounded-full bg-white dark:bg-slate-800 border border-slate-200/90 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-semibold text-[11px] transition-all cursor-pointer flex items-center gap-1 hover:bg-slate-50 active:scale-95"
                title="Next card in stack"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ) : (
          /* ── EXPANDED VIEW: All Widgets Rendered In Full Depth ── */
          <div className="space-y-6 pt-1 animate-fade-in">
            {items.map((item, idx) => (
              <div
                key={item.id}
                className={`space-y-3.5 ${idx > 0 ? "pt-5 border-t border-slate-200/80 dark:border-slate-800" : ""
                  }`}
              >
                {/* Section Header */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-7 h-7 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0 border border-emerald-200/70 dark:border-emerald-800 shadow-2xs">
                      {item.icon}
                    </div>
                    <h4 className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white">
                      {item.label}
                    </h4>
                  </div>
                  {item.badge !== undefined && item.badge !== null && (
                    <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 shadow-2xs">
                      {item.badge}
                    </span>
                  )}
                </div>

                {/* Section Content */}
                <div className="text-xs">
                  {item.content}
                </div>
              </div>
            ))}

            {/* Bottom Collapse Button */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 text-center">
              <button
                onClick={() => setIsExpanded(false)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 transition cursor-pointer border border-emerald-200/80 dark:border-emerald-800 shadow-2xs active:scale-95"
              >
                <Minimize2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Collapse back to Smart Stack</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
