import React, { useState, useMemo } from "react";
import {
  Mail,
  MessageSquare,
  Phone,
  FileText,
  CheckCircle2,
  GitBranch,
  History,
  ChevronDown,
  ChevronUp,
  Sparkles,
  ShieldCheck,
  Clock
} from "lucide-react";
import { DealReassignmentHistorySection } from "./DealReassignmentHistorySection";

export type ActivityFilterType = "all" | "email" | "comms" | "note" | "audit";

interface OpportunityActivityFeedProps {
  dealId: string;
  humanActivities: any[];
  systemAuditActivities: any[];
  onReplyEmail: (act: any) => void;
  onRecordPoFromActivity: (act: any) => void;
  forcedFilter?: ActivityFilterType;
  embedded?: boolean;
}

interface ParsedNotes {
  evidenceBadges: string[];
  plainText: string;
}

function parseActivityNotes(rawNotes?: string | null): ParsedNotes {
  if (!rawNotes) return { evidenceBadges: [], plainText: "" };
  const trimmed = rawNotes.trim();
  if (!trimmed) return { evidenceBadges: [], plainText: "" };

  // Detect JSON arrays/objects (e.g. [{"type":"REQUIREMENTS_DOCUMENTED","description":"..."}])
  if (
    (trimmed.startsWith("[") && trimmed.endsWith("]")) ||
    (trimmed.startsWith("{") && trimmed.endsWith("}"))
  ) {
    try {
      const parsed = JSON.parse(trimmed);
      const arr = Array.isArray(parsed) ? parsed : [parsed];
      const badges = arr
        .map((item: any) => {
          if (typeof item === "string") return item;
          if (item?.description) return String(item.description);
          if (item?.type) {
            return String(item.type)
              .replace(/_/g, " ")
              .toLowerCase()
              .replace(/\b\w/g, (c) => c.toUpperCase());
          }
          return "";
        })
        .filter(Boolean);
      if (badges.length > 0) {
        return { evidenceBadges: badges, plainText: "" };
      }
    } catch {
      // Not valid JSON — render as normal text
    }
  }

  return {
    evidenceBadges: [],
    plainText: trimmed.replace(/₹/g, "SAR ")
  };
}

function getActivityMeta(act: any): {
  label: string;
  icon: React.ElementType;
  badgeClass: string;
  iconClass: string;
} {
  const t = (act.type || "").toLowerCase();
  const outcome = (act.outcome || "").toLowerCase();

  if (t.includes("whatsapp") || t.includes("sms")) {
    return {
      label: "WhatsApp",
      icon: MessageSquare,
      badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800",
      iconClass: "bg-emerald-50 text-emerald-600 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-400"
    };
  }
  if (t.includes("email") || outcome.includes("email")) {
    return {
      label: "Email",
      icon: Mail,
      badgeClass: "bg-sky-50 text-sky-700 border-sky-200/80 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800",
      iconClass: "bg-sky-50 text-sky-600 border-sky-200 dark:bg-sky-950 dark:text-sky-400"
    };
  }
  if (t === "call") {
    return {
      label: "Call",
      icon: Phone,
      badgeClass: "bg-teal-50 text-teal-700 border-teal-200/80 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800",
      iconClass: "bg-teal-50 text-teal-600 border-teal-200 dark:bg-teal-950 dark:text-teal-400"
    };
  }
  if (t.includes("quote") || outcome.includes("quote") || outcome.includes("quotation")) {
    return {
      label: "Quote",
      icon: FileText,
      badgeClass: "bg-blue-50 text-[#2B5BA8] border-blue-200/80 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800",
      iconClass: "bg-blue-50 text-[#2B5BA8] border-blue-200 dark:bg-blue-950 dark:text-blue-400"
    };
  }
  if (outcome.includes("requirement") || outcome.includes("discovery")) {
    return {
      label: "Requirements",
      icon: Sparkles,
      badgeClass: "bg-indigo-50 text-indigo-700 border-indigo-200/80 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800",
      iconClass: "bg-indigo-50 text-indigo-600 border-indigo-200 dark:bg-indigo-950 dark:text-indigo-400"
    };
  }
  if (t === "stage_change") {
    return {
      label: "Stage Change",
      icon: GitBranch,
      badgeClass: "bg-amber-50 text-amber-800 border-amber-200/80 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800",
      iconClass: "bg-amber-50 text-amber-600 border-amber-200 dark:bg-amber-950 dark:text-amber-400"
    };
  }
  return {
    label: "Note",
    icon: FileText,
    badgeClass: "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
    iconClass: "bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-400"
  };
}

function getDayLabel(dateStr: string): string {
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return "Earlier";
  const now = new Date();
  const todayKey = now.toDateString();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);

  const formatted = d.toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" });
  if (d.toDateString() === todayKey) return `Today · ${d.toLocaleDateString([], { day: "numeric", month: "short" })}`;
  if (d.toDateString() === yesterday.toDateString()) return `Yesterday · ${d.toLocaleDateString([], { day: "numeric", month: "short" })}`;
  return formatted;
}

function formatTime(dateStr: string): string {
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export const OpportunityActivityFeed: React.FC<OpportunityActivityFeedProps> = ({
  dealId,
  humanActivities,
  systemAuditActivities,
  onReplyEmail,
  onRecordPoFromActivity,
  forcedFilter,
  embedded = false
}) => {
  const [internalFilter, setInternalFilter] = useState<ActivityFilterType>("all");
  const filter = forcedFilter ?? internalFilter;
  const setFilter = setInternalFilter;
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  // Filtered human activities for the main sales timeline
  const filteredHuman = useMemo(() => {
    return humanActivities.filter((act) => {
      if (filter === "all") return true;
      const t = (act.type || "").toLowerCase();
      const content = `${act.outcome || ""} ${act.notes || ""}`.toLowerCase();
      if (filter === "email") return t.includes("email") || content.includes("email");
      if (filter === "comms") {
        return t.includes("whatsapp") || t.includes("sms") || t === "call" || t === "meeting";
      }
      if (filter === "note") {
        const isAutoLog = /commercial quote #|quote #qt-|customer requirements documented|purchase order|stage changed/i.test(content);
        return (t === "note" || !t) && !isAutoLog;
      }
      return true;
    });
  }, [humanActivities, filter]);

  // Group sales activities by day
  const groupedHuman = useMemo(() => {
    const groups: { day: string; items: any[] }[] = [];
    const map = new Map<string, any[]>();
    for (const act of filteredHuman) {
      const day = getDayLabel(act.createdAt);
      if (!map.has(day)) {
        const list: any[] = [];
        map.set(day, list);
        groups.push({ day, items: list });
      }
      map.get(day)!.push(act);
    }
    return groups;
  }, [filteredHuman]);

  // Deduplicate consecutive identical system audit events (e.g. repeated stage transitions)
  const deduplicatedAudit = useMemo(() => {
    const result: { act: any; count: number }[] = [];
    for (const act of systemAuditActivities) {
      const key = `${act.type}|${(act.outcome || "").trim()}`;
      const last = result[result.length - 1];
      if (last && `${last.act.type}|${(last.act.outcome || "").trim()}` === key) {
        last.count += 1;
      } else {
        result.push({ act, count: 1 });
      }
    }
    return result;
  }, [systemAuditActivities]);

  const filterPills: { id: ActivityFilterType; label: string; count?: number }[] = [
    { id: "all", label: "All Activity", count: humanActivities.length },
    { id: "email", label: "Emails" },
    { id: "comms", label: "WhatsApp & Calls" },
    { id: "note", label: "Notes" },
    { id: "audit", label: "Audit & History", count: deduplicatedAudit.length }
  ];

  return (
    <div className={embedded ? "space-y-4 pt-1" : "space-y-4"}>
      <div
        className={
          embedded
            ? "space-y-4"
            : "bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs space-y-4"
        }
      >
        {/* Header & Filter Pills (hidden when controlled by parent unified tabs) */}
        {!forcedFilter && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200">
              {filter === "audit" ? "Audit & Stage Transition Log" : "Activity Timeline"}
            </h3>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {filterPills.map((pill) => {
              const isActive = filter === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setFilter(pill.id)}
                  className={`text-[11px] font-bold px-3 py-1.5 rounded-full transition-all cursor-pointer flex items-center gap-1.5 ${
                    isActive
                      ? pill.id === "audit"
                        ? "bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-900 shadow-2xs"
                        : "bg-[#2B5BA8] text-white shadow-2xs"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-700"
                  }`}
                >
                  {pill.id === "audit" && <History className="w-3 h-3" />}
                  <span>{pill.label}</span>
                  {pill.count !== undefined && pill.count > 0 && (
                    <span
                      className={`text-[9px] font-black px-1.5 py-0.2 rounded-full ${
                        isActive ? "bg-white/20 text-white" : "bg-slate-200/80 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      {pill.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
        )}

        {/* VIEW A: AUDIT & HISTORY (COMPACT, ZERO RAW JSON, DEDUPLICATED) */}
        {filter === "audit" ? (
          <div className="space-y-4">
            {deduplicatedAudit.length === 0 ? (
              <div className="p-8 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-400">
                No system audit events recorded for this opportunity yet.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200/80 dark:border-slate-800 rounded-xl overflow-hidden">
                {deduplicatedAudit.map(({ act, count }) => {
                  const meta = getActivityMeta(act);
                  const Icon = meta.icon;
                  const parsed = parseActivityNotes(act.notes);
                  const summary = (act.outcome || "System event recorded")
                    .replace(/₹/g, "SAR ")
                    .replace(/\s*\[VERIFIED\]/gi, "");

                  return (
                    <div
                      key={act.id}
                      className="px-3.5 py-2.5 bg-white dark:bg-slate-900 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex items-start gap-2.5 min-w-0 flex-1">
                        <div
                          className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 ${meta.iconClass}`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${meta.badgeClass}`}
                            >
                              {meta.label}
                            </span>
                            <span className="font-semibold text-slate-800 dark:text-slate-200">
                              {summary}
                            </span>
                            {count > 1 && (
                              <span className="text-[10px] font-black px-1.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 border border-slate-200 dark:border-slate-700">
                                ×{count}
                              </span>
                            )}
                          </div>

                          {/* Parsed Evidence Badges (replaces raw JSON!) */}
                          {parsed.evidenceBadges.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {parsed.evidenceBadges.map((badge, i) => (
                                <span
                                  key={i}
                                  className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800"
                                >
                                  <ShieldCheck className="w-3 h-3 text-emerald-600 shrink-0" />
                                  <span>{badge}</span>
                                </span>
                              ))}
                            </div>
                          )}

                          {/* Plain text note (if distinct from summary) */}
                          {parsed.plainText &&
                            parsed.plainText.toLowerCase() !== summary.toLowerCase() && (
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                                {parsed.plainText}
                              </p>
                            )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1 text-[10px] text-slate-400 shrink-0 pl-8 sm:pl-0">
                        <Clock className="w-3 h-3" />
                        <span>
                          {new Date(act.createdAt).toLocaleString([], {
                            day: "numeric",
                            month: "short",
                            hour: "2-digit",
                            minute: "2-digit"
                          })}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Rep Reassignment History right inside Audit & History */}
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
              <DealReassignmentHistorySection dealId={dealId} />
            </div>
          </div>
        ) : (
          /* VIEW B: CLEAN HUMAN SALES ACTIVITY TIMELINE (GROUPED BY DAY) */
          <>
            {groupedHuman.length === 0 ? (
              <div className="p-8 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-400">
                {filter !== "all"
                  ? "No activity records match the selected filter."
                  : "No customer interactions recorded yet. Use the composer above to send an email or log a note."}
              </div>
            ) : (
              <div className="space-y-5">
                {groupedHuman.map((group) => (
                  <div key={group.day} className="space-y-2.5">
                    {/* Day Separator */}
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 bg-slate-50 dark:bg-slate-800/80 px-2.5 py-0.5 rounded-full border border-slate-200/70 dark:border-slate-700">
                        {group.day}
                      </span>
                      <div className="flex-1 h-px bg-slate-100 dark:bg-slate-800" />
                    </div>

                    {/* Compact Timeline Items */}
                    <div className="space-y-2">
                      {group.items.map((act) => {
                        const meta = getActivityMeta(act);
                        const Icon = meta.icon;
                        const parsed = parseActivityNotes(act.notes);
                        const title = (act.outcome || "Activity recorded").replace(/₹/g, "SAR ");
                        const hasLongBody =
                          parsed.plainText.length > 180 ||
                          parsed.plainText.split("\n").length > 3;
                        const isExpanded = Boolean(expandedIds[act.id]);
                        const isEmailCard =
                          (act.type || "").toLowerCase().includes("email") ||
                          (act.outcome || "").toLowerCase().includes("email");

                        return (
                          <div
                            key={act.id}
                            className="flex items-start gap-3 p-3 rounded-xl bg-slate-50/60 dark:bg-slate-800/40 hover:bg-slate-50 dark:hover:bg-slate-800/70 border border-slate-200/70 dark:border-slate-800 transition-colors"
                          >
                            {/* Color-Coded Icon */}
                            <div
                              className={`w-7 h-7 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${meta.iconClass}`}
                            >
                              <Icon className="w-3.5 h-3.5" />
                            </div>

                            {/* Body */}
                            <div className="min-w-0 flex-1 space-y-1.5 text-xs">
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2 min-w-0 flex-wrap">
                                  <span
                                    className={`text-[10px] font-bold px-2 py-0.5 rounded-md border shrink-0 ${meta.badgeClass}`}
                                  >
                                    {meta.label}
                                  </span>
                                  <span className="font-bold text-slate-800 dark:text-slate-100 leading-snug">
                                    {title}
                                  </span>
                                </div>
                                <span className="text-[10px] text-slate-400 font-medium shrink-0">
                                  {formatTime(act.createdAt)}
                                </span>
                              </div>

                              {/* Parsed Evidence Badges */}
                              {parsed.evidenceBadges.length > 0 && (
                                <div className="flex flex-wrap gap-1.5">
                                  {parsed.evidenceBadges.map((badge, i) => (
                                    <span
                                      key={i}
                                      className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200"
                                    >
                                      <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                      <span>{badge}</span>
                                    </span>
                                  ))}
                                </div>
                              )}

                              {/* Collapsible Note Content (No nested heavy box!) */}
                              {parsed.plainText &&
                                parsed.plainText.toLowerCase() !== title.toLowerCase() && (
                                  <div className="space-y-1">
                                    <p
                                      className={`text-xs text-slate-600 dark:text-slate-300 whitespace-pre-wrap leading-relaxed ${
                                        hasLongBody && !isExpanded ? "line-clamp-3" : ""
                                      }`}
                                    >
                                      {parsed.plainText}
                                    </p>
                                    {hasLongBody && (
                                      <button
                                        type="button"
                                        onClick={() => toggleExpand(act.id)}
                                        className="text-[11px] font-bold text-[#2B5BA8] hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                                      >
                                        {isExpanded ? (
                                          <>
                                            Show less <ChevronUp className="w-3 h-3" />
                                          </>
                                        ) : (
                                          <>
                                            Show more <ChevronDown className="w-3 h-3" />
                                          </>
                                        )}
                                      </button>
                                    )}
                                  </div>
                                )}

                              {/* Preserved Quick Actions on Email Cards */}
                              {isEmailCard && (
                                <div className="flex items-center gap-2 pt-1">
                                  <button
                                    type="button"
                                    onClick={() => onReplyEmail(act)}
                                    className="text-[10px] font-bold text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/40 hover:bg-sky-100 px-2 py-0.5 rounded-md border border-sky-200 dark:border-sky-800 flex items-center gap-1 cursor-pointer transition-colors"
                                  >
                                    <Mail className="w-3 h-3 text-sky-600" />
                                    <span>Reply via Email</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => onRecordPoFromActivity(act)}
                                    className="text-[10px] font-bold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 px-2 py-0.5 rounded-md border border-amber-300 dark:border-amber-800 flex items-center gap-1 cursor-pointer transition-colors"
                                  >
                                    <FileText className="w-3 h-3 text-amber-600" />
                                    <span>Record as PO</span>
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
