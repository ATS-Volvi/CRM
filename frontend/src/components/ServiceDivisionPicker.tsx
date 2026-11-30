import React, { useState, useRef, useEffect, useMemo } from "react";
import {
  Search,
  ChevronDown,
  Check,
  X,
  Building2,
  Droplets,
  Truck,
  Wrench,
  Layers
} from "lucide-react";
import { DiscoveryDivision } from "../utils/discoveryPlaybooks";

interface ServiceDivisionPickerProps {
  divisions: DiscoveryDivision[];
  value: string;
  onChange: (id: string) => void;
}

interface PillarDef {
  id: string;
  label: string;
  icon: React.ElementType;
  accent: string;
  match: (div: DiscoveryDivision) => boolean;
}

const SERVICE_PILLARS: PillarDef[] = [
  {
    id: "facilities",
    label: "Facilities, Cabins & Camp",
    icon: Building2,
    accent: "text-[#2B5BA8] bg-[#2B5BA8]/10",
    match: (d) =>
      d.id.startsWith("cat_01") ||
      d.id.startsWith("cat_02") ||
      d.id.startsWith("cat_03") ||
      d.id.startsWith("cat_06") ||
      /cabin|toilet|camp|catering|modular/i.test(d.name)
  },
  {
    id: "waste_water",
    label: "Waste, Sewage & Water",
    icon: Droplets,
    accent: "text-emerald-700 bg-emerald-50",
    match: (d) =>
      d.id.startsWith("cat_07") ||
      d.id.startsWith("cat_08") ||
      d.id.startsWith("cat_09") ||
      d.id.startsWith("cat_10") ||
      /waste|sewage|vacuum|water/i.test(d.name)
  },
  {
    id: "fleet",
    label: "Fleet, Equipment & Transport",
    icon: Truck,
    accent: "text-amber-700 bg-amber-50",
    match: (d) =>
      d.id.startsWith("cat_04") ||
      d.id.startsWith("cat_11") ||
      /equipment|vehicle|transport|mobilization/i.test(d.name)
  },
  {
    id: "fabrication",
    label: "Fabrication & Industrial",
    icon: Wrench,
    accent: "text-violet-700 bg-violet-50",
    match: (d) =>
      d.id.startsWith("cat_05") || /fabricat|industrial|welding/i.test(d.name)
  }
];

function parseDivisionLabel(rawName: string): {
  code?: string;
  title: string;
  entity?: string;
} {
  let text = rawName.trim();
  let entity: string | undefined;
  let code: string | undefined;

  const entityMatch = text.match(/\(([^)]+)\)\s*$/);
  if (entityMatch) {
    entity = entityMatch[1].trim();
    text = text.slice(0, entityMatch.index).trim();
  }

  const codeMatch = text.match(/^(CAT-\d+):\s*/i);
  if (codeMatch) {
    code = codeMatch[1].toUpperCase();
    text = text.slice(codeMatch[0].length).trim();
  }

  return { code, title: text, entity };
}

function getEntityBadgeClass(entity?: string): string {
  if (!entity) return "bg-slate-100 text-slate-600";
  const upper = entity.toUpperCase();
  if (upper === "FFHAT") return "bg-emerald-50 text-emerald-700 border border-emerald-200/80";
  if (upper === "FACEC") return "bg-blue-50 text-[#2B5BA8] border border-blue-200/80";
  if (upper.includes("FTC")) return "bg-indigo-50 text-indigo-700 border border-indigo-200/80";
  return "bg-teal-50 text-teal-700 border border-teal-200/80";
}

export const ServiceDivisionPicker: React.FC<ServiceDivisionPickerProps> = ({
  divisions,
  value,
  onChange
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const selected = useMemo(
    () => divisions.find((d) => d.id === value) || divisions[0],
    [divisions, value]
  );

  // Focus search input when popover opens
  useEffect(() => {
    if (open) {
      setTimeout(() => searchInputRef.current?.focus(), 20);
    } else {
      setQuery("");
    }
  }, [open]);

  // Close on outside click or Escape key
  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const filteredDivisions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return divisions;
    return divisions.filter((d) => {
      const inName = d.name.toLowerCase().includes(q);
      const inHint = d.hint.toLowerCase().includes(q);
      const inId = d.id.toLowerCase().includes(q);
      const inQuestions = d.questions.some(
        (ques) =>
          ques.title.toLowerCase().includes(q) ||
          ques.options.some((o) => o.toLowerCase().includes(q))
      );
      return inName || inHint || inId || inQuestions;
    });
  }, [divisions, query]);

  const grouped = useMemo(() => {
    const usedIds = new Set<string>();
    const sections: {
      id: string;
      label: string;
      icon: React.ElementType;
      accent: string;
      items: DiscoveryDivision[];
    }[] = [];

    for (const pillar of SERVICE_PILLARS) {
      const items = filteredDivisions.filter((d) => !usedIds.has(d.id) && pillar.match(d));
      if (items.length > 0) {
        items.forEach((d) => usedIds.add(d.id));
        sections.push({
          id: pillar.id,
          label: pillar.label,
          icon: pillar.icon,
          accent: pillar.accent,
          items
        });
      }
    }

    const remaining = filteredDivisions.filter((d) => !usedIds.has(d.id));
    if (remaining.length > 0) {
      sections.push({
        id: "other",
        label: "Other / Custom Services",
        icon: Layers,
        accent: "text-slate-600 bg-slate-100",
        items: remaining
      });
    }

    return sections;
  }, [filteredDivisions]);

  const selectedParsed = selected ? parseDivisionLabel(selected.name) : null;

  return (
    <div ref={containerRef} className="relative">
      {/* Trigger Button */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`w-full flex items-center justify-between gap-2 bg-slate-50/90 dark:bg-slate-900/90 border rounded-xl px-2.5 py-2 text-left transition-all cursor-pointer ${
          open
            ? "border-[#2B5BA8] ring-2 ring-[#2B5BA8]/15 bg-white"
            : "border-slate-200 dark:border-slate-700 hover:border-[#2B5BA8]/60"
        }`}
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            {selectedParsed?.code && (
              <span className="text-[9px] font-black px-1.5 py-0.5 rounded-md bg-[#2B5BA8]/10 text-[#2B5BA8] shrink-0">
                {selectedParsed.code}
              </span>
            )}
            <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
              {selectedParsed?.title || "Select Service Division"}
            </span>
          </div>
          {selectedParsed?.entity && (
            <span className="text-[9px] font-semibold text-slate-400 block mt-0.5">
              {selectedParsed.entity} · {selected?.questions.length ?? 0} questions
            </span>
          )}
        </div>
        <ChevronDown
          className={`w-4 h-4 text-slate-400 shrink-0 transition-transform duration-150 ${
            open ? "rotate-180 text-[#2B5BA8]" : ""
          }`}
        />
      </button>

      {/* Searchable Grouped Popover */}
      {open && (
        <div className="absolute left-0 top-full mt-2 w-[340px] sm:w-[440px] max-w-[90vw] bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl shadow-slate-900/15 z-50 overflow-hidden animate-fade-in">
          {/* Sticky Search Header */}
          <div className="p-2.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900">
            <div className="relative flex items-center">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search service, CAT code, or entity (e.g. water, toilet, FFHAT)..."
                className="w-full pl-8 pr-8 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-[#2B5BA8]/20 focus:border-[#2B5BA8]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  className="absolute right-2.5 p-0.5 rounded-md text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Grouped Service List */}
          <div className="max-h-[380px] overflow-y-auto p-2 space-y-3">
            {grouped.length === 0 ? (
              <div className="py-8 text-center">
                <p className="text-xs font-semibold text-slate-500">
                  No services match &ldquo;{query}&rdquo;
                </p>
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  className="mt-1.5 text-[11px] font-bold text-[#2B5BA8] hover:underline cursor-pointer"
                >
                  Clear search
                </button>
              </div>
            ) : (
              grouped.map((section) => {
                const SectionIcon = section.icon;
                return (
                  <div key={section.id} className="space-y-1">
                    {/* Group Header */}
                    <div className="flex items-center gap-1.5 px-2 py-1">
                      <span
                        className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 ${section.accent}`}
                      >
                        <SectionIcon className="w-3 h-3" />
                      </span>
                      <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        {section.label}
                      </span>
                    </div>

                    {/* Items */}
                    <div className="space-y-0.5">
                      {section.items.map((div) => {
                        const parsed = parseDivisionLabel(div.name);
                        const isSelected = div.id === selected?.id;
                        return (
                          <button
                            key={div.id}
                            type="button"
                            onClick={() => {
                              onChange(div.id);
                              setOpen(false);
                            }}
                            className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl text-left transition-all cursor-pointer ${
                              isSelected
                                ? "bg-[#2B5BA8] text-white shadow-xs"
                                : "hover:bg-slate-100/90 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200"
                            }`}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                {parsed.code && (
                                  <span
                                    className={`text-[9px] font-black px-1.5 py-0.5 rounded-md shrink-0 ${
                                      isSelected
                                        ? "bg-white/20 text-white"
                                        : "bg-slate-200/80 text-slate-700 dark:bg-slate-700 dark:text-slate-200"
                                    }`}
                                  >
                                    {parsed.code}
                                  </span>
                                )}
                                <span className="text-xs font-bold truncate">
                                  {parsed.title}
                                </span>
                              </div>
                              <p
                                className={`text-[10px] mt-0.5 truncate ${
                                  isSelected ? "text-white/80" : "text-slate-400"
                                }`}
                              >
                                {div.questions.length} discovery questions ·{" "}
                                {div.questions.reduce((acc, q) => acc + q.options.length, 0)} options
                              </p>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              {parsed.entity && (
                                <span
                                  className={`text-[9px] font-extrabold px-1.5 py-0.5 rounded-full ${
                                    isSelected
                                      ? "bg-white/20 text-white"
                                      : getEntityBadgeClass(parsed.entity)
                                  }`}
                                >
                                  {parsed.entity}
                                </span>
                              )}
                              {isSelected && <Check className="w-3.5 h-3.5 text-white shrink-0" />}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Footer */}
          <div className="px-3 py-2 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 flex items-center justify-between text-[10px] text-slate-400">
            <span>{filteredDivisions.length} of {divisions.length} services</span>
            <span>Managed in Master Data → 5-Min Call Questions</span>
          </div>
        </div>
      )}
    </div>
  );
};
