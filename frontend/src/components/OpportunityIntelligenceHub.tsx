import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Sparkles,
  RefreshCw,
  Package,
  Layers,
  Clock,
  DollarSign,
  TrendingUp,
  Phone,
  CheckCircle2,
  ShieldCheck,
  Wrench,
  Truck
} from "lucide-react";
import { apiClient } from "../lib/apiClient";

export type OpportunityIntelligenceTab = "scope" | "sow";

interface OpportunityIntelligenceHubProps {
  oppId: string;
  opp: any;
  quotes?: any[];
  dealRisk?: { label: string; reason?: string; level?: string; bgClass?: string };
  activeTab?: OpportunityIntelligenceTab;
  onTabChange?: (tab: OpportunityIntelligenceTab) => void;
  onActionClick?: (actionText: string) => void;
  onSendEmailClick?: () => void;
  onLogCallClick?: () => void;
  onRecordPoClick?: () => void;
  onSendQuoteClick?: (quoteId: string) => void;
  className?: string;
}

export const OpportunityIntelligenceHub: React.FC<OpportunityIntelligenceHubProps> = ({
  oppId,
  opp,
  quotes = [],
  dealRisk,
  activeTab: externalTab,
  onTabChange,
  onActionClick,
  onSendEmailClick,
  onLogCallClick,
  onRecordPoClick,
  onSendQuoteClick,
  className = ""
}) => {
  const [internalTab, setInternalTab] = useState<OpportunityIntelligenceTab>("scope");
  const currentTab = externalTab !== undefined ? externalTab : internalTab;

  // Technical SOW & Site Readiness execution state
  const [executionDivision, setExecutionDivision] = useState("UHP Hydrojetting 40k PSI");
  const [plantAccessGate, setPlantAccessGate] = useState("Saudi Aramco Restricted Area");
  const [mobilizationSchedule, setMobilizationSchedule] = useState("Scheduled Turnaround (Within 14-30 Days)");
  const [sowMsdsVerified, setSowMsdsVerified] = useState(true);
  const [securityPermitsVerified, setSecurityPermitsVerified] = useState(true);
  const [jsaPermitVerified, setJsaPermitVerified] = useState(false);
  const [utilitiesHookupVerified, setUtilitiesHookupVerified] = useState(false);

  const handleTabSelect = (tab: OpportunityIntelligenceTab) => {
    if (onTabChange) {
      onTabChange(tab);
    } else {
      setInternalTab(tab);
    }
  };

  const endpoint = `/api/v1/opportunities/${oppId}/ai-summary`;

  const { data, isFetching, refetch } = useQuery<any>({
    queryKey: ["ai-requirement-summary", "opportunity", oppId],
    queryFn: async () => {
      return await apiClient.get<any>(endpoint);
    },
    enabled: !!oppId,
    staleTime: 5 * 60 * 1000
  });

  const deliverables: string[] = data?.primaryDeliverables || [];
  const specs: string[] = data?.technicalSpecs || [];
  const intentScore: number | null = typeof data?.intentScore === "number" ? data.intentScore : null;
  const budgetBenchmark =
    data?.budgetAndCommercials ||
    data?.budgetBenchmark ||
    (opp?.amount ? `SAR ${Number(opp.amount).toLocaleString()}` : "SAR 120,000 (Target Commercial Scope)");
  const deliveryTimeline = data?.timelineAndConstraints || data?.deliveryTimeline || "Standard 30-day quote validity & turnaround schedule";
  const specTier = specs[0] || "Standard Commercial Tier Specifications (Industrial Grade)";
  const scopeVolume = deliverables[0] || opp?.name || "Standard General Industry Commercial Equipment";
  const rawQuote =
    data?.coreRequest ||
    data?.rawSummaryText ||
    opp?.lead?.body ||
    opp?.lead?.subject ||
    `Client is requesting official pricing for ${opp?.name || "Standard General Industry Commercial Equipment"}.`;
  const recommendedAction =
    data?.recommendedAction ||
    (quotes.some((q: any) => q.status === "Approved")
      ? "Follow up on approved quote & prepare customer execution agreement."
      : quotes.length > 0
        ? `Follow up on open quotation #${quotes[0].quoteNumber || quotes[0].id?.slice(0, 8)} and confirm schedule/procurement timing with client.`
        : "Configure and send itemized quotation package from catalog based on confirmed scope.");

  return (
    <div
      className={`bg-white dark:bg-slate-900 border border-[#8EB69B]/80 dark:border-emerald-700/60 ring-2 ring-[#DAF1DE]/65 dark:ring-emerald-900/30 rounded-2xl px-4 py-2.5 shadow-xs text-slate-900 dark:text-slate-100 relative overflow-hidden transition-all duration-200 ${className}`}
    >
      {/* ── Top Header Bar: Title + Segmented Switcher + Intent & Win Prob Pills ── */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-2 pb-2 mb-2 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-1.5 min-w-0 shrink-0">
          <div className="w-6 h-6 rounded-lg bg-gradient-to-r from-[#1D4ED8] via-[#0D9488] to-[#10B981] text-white flex items-center justify-center shrink-0 shadow-2xs">
            <Sparkles className="w-3 h-3" />
          </div>
          <div className="flex items-center gap-1.5 whitespace-nowrap">
            <h3 className="text-[11px] font-black uppercase tracking-wide text-slate-900 dark:text-white leading-tight">
              Opportunity Intelligence &amp; Playbook Hub
            </h3>
            <span className="text-[9px] font-black uppercase tracking-wide bg-emerald-50 dark:bg-emerald-950 text-[#059669] dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-900/60 px-1.5 py-0.5 rounded-full font-mono">
              Deal Copilot
            </span>
          </div>
        </div>

        {/* ── Segmented Pill Switcher & Metrics ── */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {/* Segmented Switcher */}
          <div className="bg-slate-100 dark:bg-slate-800/80 p-0.5 rounded-xl flex items-center gap-0.5 border border-slate-200/80 dark:border-slate-700/80">
            <button
              type="button"
              onClick={() => handleTabSelect("scope")}
              className={`flex items-center gap-1 py-1 px-2 rounded-lg text-[10.5px] font-bold transition-all cursor-pointer whitespace-nowrap ${currentTab === "scope"
                  ? "bg-gradient-to-r from-[#1D4ED8] via-[#0D9488] to-[#10B981] text-white shadow-xs font-black"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60"
                }`}
            >
              <Package className="w-3 h-3" />
              <span>Scope &amp; Commercials</span>
            </button>

            <button
              type="button"
              onClick={() => handleTabSelect("sow")}
              className={`flex items-center gap-1 py-1 px-2 rounded-lg text-[10.5px] font-bold transition-all cursor-pointer whitespace-nowrap ${currentTab === "sow"
                  ? "bg-gradient-to-r from-[#1D4ED8] via-[#0D9488] to-[#10B981] text-white shadow-xs font-black"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60"
                }`}
            >
              <Layers className="w-3 h-3" />
              <span>Technical SOW &amp; Execution</span>
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse ml-0.5" />
            </button>
          </div>

          {/* Win Probability Pill */}
          <div className="flex items-center gap-1 px-2 py-0.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-800 text-[10.5px] font-bold text-emerald-800 dark:text-emerald-200 whitespace-nowrap">
            <span className="text-[10px] text-slate-400 font-semibold">Win Prob:</span>
            <strong className="font-extrabold text-[#059669]">
              {opp?.probability !== null && opp?.probability !== undefined
                ? `${opp.probability}%`
                : opp?.status === "WON"
                  ? "100%"
                  : "85%"}
            </strong>
          </div>

          {/* Intent Pill */}
          <div className="flex items-center gap-1 px-2 py-0.5 rounded-xl bg-[#DAF1DE]/55 dark:bg-emerald-950/70 border border-[#8EB69B]/70 dark:border-emerald-800 text-[10.5px] font-bold text-[#0D3B2E] dark:text-emerald-200 whitespace-nowrap">
            <TrendingUp className="w-3 h-3 text-[#235347] dark:text-emerald-400" />
            <span>
              Intent:{" "}
              <strong className="font-extrabold text-[#0D3B2E] dark:text-emerald-300">
                {intentScore !== null ? `${intentScore}%` : "85%"}
              </strong>
            </span>
          </div>
        </div>
      </div>

      {/* ── Active Tab View 1: Customer Scope & Commercials ── */}
      {currentTab === "scope" && (
        <div className="space-y-2 animate-fade-in">
          {/* Main Inbound Quote Callout */}
          <div className="bg-emerald-50/40 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-900/40 rounded-lg px-3 py-1.5 flex items-center gap-2">
            <span className="text-sm leading-none text-emerald-600 dark:text-emerald-400 font-serif shrink-0">&ldquo;</span>
            <p className="text-xs text-slate-700 dark:text-slate-300 italic font-medium leading-snug">
              {rawQuote}
            </p>
          </div>

          {/* 4-Column Metric Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            <div className="px-2.5 py-1.5 bg-slate-50/70 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/70 rounded-lg">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1 leading-tight">
                <Package className="w-3 h-3 text-[#059669]" /> Estimated Scope &amp; Volume
              </span>
              <div className="font-bold text-xs text-slate-900 dark:text-white line-clamp-1 leading-snug mt-0.5" title={scopeVolume}>
                {scopeVolume}
              </div>
            </div>

            <div className="px-2.5 py-1.5 bg-slate-50/70 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/70 rounded-lg">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1 leading-tight">
                <Layers className="w-3 h-3 text-[#059669]" /> Specification Tier
              </span>
              <div className="font-bold text-xs text-slate-900 dark:text-white line-clamp-1 leading-snug mt-0.5" title={specTier}>
                {specTier}
              </div>
            </div>

            <div className="px-2.5 py-1.5 bg-slate-50/70 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/70 rounded-lg">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1 leading-tight">
                <Clock className="w-3 h-3 text-[#059669]" /> Delivery &amp; Staging Schedule
              </span>
              <div className="font-bold text-xs text-slate-900 dark:text-white line-clamp-1 leading-snug mt-0.5" title={deliveryTimeline}>
                {deliveryTimeline}
              </div>
            </div>

            <div className="px-2.5 py-1.5 bg-slate-50/70 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/70 rounded-lg">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1 leading-tight">
                <DollarSign className="w-3 h-3 text-[#059669]" /> Commercial Target Benchmark
              </span>
              <div className="font-bold text-xs text-slate-900 dark:text-white line-clamp-1 leading-snug mt-0.5" title={budgetBenchmark}>
                {budgetBenchmark}
              </div>
            </div>
          </div>

          {/* ── 5-Min Discovery Call & Pre-Sales Handoff Brief (Synced from Lead) ── */}
          {(() => {
            const rawQual = opp?.lead?.qualificationData;
            let parsedQual: any = {};
            if (rawQual) {
              try {
                parsedQual = typeof rawQual === "string" ? JSON.parse(rawQual) : rawQual;
              } catch {
                parsedQual = {};
              }
            }
            const dc = parsedQual?.discoveryCall;
            const fallbackReq: string =
              parsedQual?.requirement ||
              opp?.lead?.requirements ||
              opp?.requirementSummary ||
              opp?.description ||
              opp?.notes ||
              "";

            if (!dc && !fallbackReq.trim()) return null;

            return (
              <div className="px-3 py-2 rounded-xl bg-gradient-to-br from-slate-50 via-white to-emerald-50/30 dark:from-slate-800/70 dark:via-slate-900 dark:to-emerald-950/20 border border-emerald-200/70 dark:border-emerald-900/50 space-y-1.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-[10px] font-black uppercase tracking-wider text-emerald-900 dark:text-emerald-300 flex items-center gap-1.5">
                    <Sparkles className="w-3 h-3 text-[#059669]" />
                    5-Min Discovery Call &amp; Pre-Sales Handoff Brief
                  </span>
                  <span className="text-[9px] font-bold px-2 py-0 rounded-full bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800">
                    Synced from Lead Qualification
                  </span>
                </div>

                {dc ? (
                  <div className="space-y-1.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-[11px]">
                      {dc.serviceName && (
                        <div className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700">
                          <span className="text-[9px] font-bold uppercase text-slate-400 block">Service Division</span>
                          <span className="font-bold text-slate-900 dark:text-white line-clamp-2">{dc.serviceName}</span>
                        </div>
                      )}
                      {dc.location && (
                        <div className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700">
                          <span className="text-[9px] font-bold uppercase text-slate-400 block">Project Site</span>
                          <span className="font-bold text-slate-900 dark:text-white">{dc.location}</span>
                        </div>
                      )}
                      {dc.facility && (
                        <div className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700">
                          <span className="text-[9px] font-bold uppercase text-slate-400 block">Plant Access / PTW</span>
                          <span className="font-bold text-slate-900 dark:text-white line-clamp-2">{dc.facility}</span>
                        </div>
                      )}
                      {dc.urgency && (
                        <div className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700">
                          <span className="text-[9px] font-bold uppercase text-slate-400 block">Mobilization Window</span>
                          <span className="font-bold text-slate-900 dark:text-white line-clamp-2">{dc.urgency}</span>
                        </div>
                      )}
                    </div>

                    {Array.isArray(dc.selectedSpecs) && dc.selectedSpecs.length > 0 && (
                      <div className="space-y-1">
                        <span className="text-[9px] font-black uppercase tracking-wider text-slate-400 block">
                          Captured Technical Specifications ({dc.selectedSpecs.length})
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {dc.selectedSpecs.map((spec: string) => (
                            <span
                              key={spec}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 border border-emerald-200/80 dark:border-emerald-800 text-[11px] font-semibold"
                            >
                              <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                              <span>{spec}</span>
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {dc.customNotes && (
                      <div className="text-xs text-slate-700 dark:text-slate-300 bg-white/90 dark:bg-slate-900/80 px-2.5 py-1.5 rounded-lg border border-slate-200/80 dark:border-slate-700 whitespace-pre-line">
                        <span className="text-[9px] font-black uppercase tracking-wider text-slate-400 block mb-0.5">
                          Pre-Sales Notes
                        </span>
                        {dc.customNotes}
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-line leading-snug bg-white/90 dark:bg-slate-900/80 px-2.5 py-1.5 rounded-lg border border-slate-200/80 dark:border-slate-700">
                    {fallbackReq}
                  </p>
                )}
              </div>
            );
          })()}
        </div>
      )}

      {/* ── Active Tab View 2: Technical SOW & Site Readiness (FACE Contractor Services) ── */}
      {currentTab === "sow" && (
        <div className="p-3.5 bg-emerald-50/40 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-900/60 rounded-xl space-y-3 animate-fade-in">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-emerald-200/60 dark:border-emerald-900/40 pb-2">
            <div className="flex items-center gap-2">
              <Wrench className="w-4 h-4 text-[#059669]" />
              <h4 className="text-xs font-black uppercase tracking-wider text-emerald-950 dark:text-emerald-200">
                Technical Execution Scope &amp; SOW Verification
              </h4>
            </div>
            <span className="text-[10px] text-[#059669] dark:text-emerald-300 font-semibold flex items-center gap-1">
              <ShieldCheck className="w-3 h-3" /> Execution Readiness &amp; Plant Clearances
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {/* 1. Service Division & Equipment Staging */}
            <div className="bg-white dark:bg-slate-900 p-2.5 rounded-xl border border-emerald-200/70 dark:border-slate-800 space-y-1.5">
              <label className="text-[10px] font-black uppercase tracking-wider text-slate-700 dark:text-slate-200 block">
                1. Service Division &amp; Equipment
              </label>
              <select
                value={executionDivision}
                onChange={(e) => setExecutionDivision(e.target.value)}
                className="w-full text-xs font-semibold p-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-hidden focus:ring-1 focus:ring-emerald-500"
              >
                <option value="UHP Hydrojetting 40k PSI">Industrial Services &amp; High-Pressure Hydrojetting (40,000 PSI)</option>
                <option value="Hazardous Waste Sludge">Waste Management Solutions (WMS - NCEC HazMat &amp; Recycling)</option>
                <option value="Heavy Equipment Rental">Heavy &amp; Light Equipment Rental (Cranes, Super Suckers, Rig Fleet)</option>
                <option value="Modular TCF Facilities">Temporary Construction Facilities (TCF &amp; Modular Units)</option>
                <option value="Chemical & Tank Decon">Chemical &amp; Tank Decontamination</option>
              </select>
              <p className="text-[10px] text-slate-500 dark:text-slate-400">
                Operating pressure, flow rate (GPM), and required chemical compatibility verified.
              </p>
            </div>

            {/* 2. Plant Access & Gate Clearance */}
            <div className="bg-white dark:bg-slate-900 p-2.5 rounded-xl border border-emerald-200/70 dark:border-slate-800 space-y-1.5">
              <label className="text-[10px] font-black uppercase tracking-wider text-slate-700 dark:text-slate-200 block">
                2. Plant Access &amp; Gate Clearance
              </label>
              <select
                value={plantAccessGate}
                onChange={(e) => setPlantAccessGate(e.target.value)}
                className="w-full text-xs font-semibold p-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-hidden focus:ring-1 focus:ring-emerald-500"
              >
                <option value="Saudi Aramco Restricted Area">Saudi Aramco Restricted Area (Plant ID / Sticker)</option>
                <option value="SABIC / RCJY Royal Commission">SABIC / RCJY Royal Commission Zone</option>
                <option value="MODON Industrial City">MODON Industrial City (Standard Gate Access)</option>
                <option value="Remote Greenfield / NEOM">Remote Greenfield / NEOM Utilities Grid</option>
              </select>
              <p className="text-[10px] text-emerald-700 dark:text-emerald-400 font-medium">
                Driver Aramco ID, medical fit-to-work, and vehicle safety stickers verified for dispatch.
              </p>
            </div>

            {/* 3. Mobilization & Compliance Checklist */}
            <div className="bg-white dark:bg-slate-900 p-2.5 rounded-xl border border-emerald-200/70 dark:border-slate-800 space-y-1.5">
              <label className="text-[10px] font-black uppercase tracking-wider text-slate-700 dark:text-slate-200 block">
                3. Mobilization &amp; Site Readiness
              </label>
              <select
                value={mobilizationSchedule}
                onChange={(e) => setMobilizationSchedule(e.target.value)}
                className="w-full text-xs font-semibold p-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-hidden focus:ring-1 focus:ring-emerald-500"
              >
                <option value="Emergency Shutdown (<24h)">Emergency Mobilization (&lt;24 hrs - Priority)</option>
                <option value="Scheduled Turnaround (Within 14-30 Days)">Scheduled Turnaround (14-30 Days)</option>
                <option value="Annual Maintenance Contract (AMC)">Annual Maintenance Framework (AMC)</option>
                <option value="Capital Project Expansion">Capital Project Expansion Scope</option>
              </select>

              <div className="space-y-1 pt-1">
                <label className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sowMsdsVerified}
                    onChange={(e) => setSowMsdsVerified(e.target.checked)}
                    className="rounded text-emerald-600 focus:ring-emerald-500"
                  />
                  <span>Verified detailed SOW &amp; MSDS sheets</span>
                </label>
                <label className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={securityPermitsVerified}
                    onChange={(e) => setSecurityPermitsVerified(e.target.checked)}
                    className="rounded text-emerald-600 focus:ring-emerald-500"
                  />
                  <span>Gate security passes &amp; stickers cleared</span>
                </label>
                <label className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={jsaPermitVerified}
                    onChange={(e) => setJsaPermitVerified(e.target.checked)}
                    className="rounded text-emerald-600 focus:ring-emerald-500"
                  />
                  <span>JSA (Job Safety Analysis) &amp; Work Permits ready</span>
                </label>
                <label className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={utilitiesHookupVerified}
                    onChange={(e) => setUtilitiesHookupVerified(e.target.checked)}
                    className="rounded text-emerald-600 focus:ring-emerald-500"
                  />
                  <span>Water &amp; electrical hookup locations confirmed</span>
                </label>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Persistent Bottom Action Bar ── */}
      <div className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50/60 dark:bg-slate-800/40 px-2.5 py-1 rounded-lg">
        <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 min-w-0">
          <Sparkles className="w-3.5 h-3.5 text-[#059669] shrink-0" />
          <span className="truncate">
            <strong className="text-slate-900 dark:text-white">Recommended:</strong>{" "}
            {recommendedAction}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
          <button
            type="button"
            onClick={() => refetch()}
            disabled={isFetching}
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:text-[#059669] hover:bg-slate-50 dark:hover:bg-slate-800 transition-all cursor-pointer active:scale-95"
            title="Refresh AI Summary"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? "animate-spin text-[#059669]" : ""}`} />
          </button>
        </div>
      </div>
    </div>
  );
};
