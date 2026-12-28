import React from "react";

export type KpiAccentColor = "blue" | "emerald" | "indigo" | "cyan" | "amber" | "rose";

const ACCENT_BORDER_CLASS: Record<KpiAccentColor, string> = {
  blue: "border-b-[#3B82F6]",
  emerald: "border-b-[#10B981]",
  indigo: "border-b-[#6366F1]",
  cyan: "border-b-[#06B6D4]",
  amber: "border-b-[#F59E0B]",
  rose: "border-b-[#F43F5E]",
};

export interface KpiCardItem {
  label: string;
  value: React.ReactNode;
  unit?: string;
  sublabel?: React.ReactNode;
  accent?: KpiAccentColor;
  onClick?: () => void;
}

export function KpiCardStrip({
  items,
  columns = 4,
}: {
  items: KpiCardItem[];
  columns?: 3 | 4;
}) {
  const gridCols =
    columns === 3
      ? "grid-cols-1 sm:grid-cols-3"
      : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4";

  return (
    <div className={`grid ${gridCols} gap-4`}>
      {items.map((kpi) => {
        const borderClass = ACCENT_BORDER_CLASS[kpi.accent || "blue"];
        const clickable = typeof kpi.onClick === "function";

        return (
          <div
            key={kpi.label}
            onClick={kpi.onClick}
            className={`bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 border-b-[3px] ${borderClass} px-5 py-4 shadow-[0_6px_20px_-8px_rgba(15,23,42,0.08)] flex flex-col justify-between transition-shadow hover:shadow-[0_10px_24px_-8px_rgba(15,23,42,0.12)] ${
              clickable ? "cursor-pointer" : ""
            }`}
          >
            <span className="text-[13px] font-semibold text-slate-800 dark:text-slate-100">
              {kpi.label}
            </span>
            <div className="flex items-baseline gap-1.5 mt-2">
              <span className="text-[26px] leading-none font-bold text-slate-950 dark:text-white tracking-tight tabular-nums">
                {kpi.value}
              </span>
              {kpi.unit && (
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {kpi.unit}
                </span>
              )}
            </div>
            {kpi.sublabel && (
              <div className="text-xs text-slate-400 dark:text-slate-500 mt-2.5 font-medium">
                {kpi.sublabel}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
