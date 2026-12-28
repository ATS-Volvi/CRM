import React from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  MapPin,
  MessageSquare,
  Monitor,
  Navigation,
  RefreshCw,
  Route,
  Search,
  X,
  Zap,
} from "lucide-react";
import { getStatusStyle, SiteInspectionRecord } from "../../lib/siteInspection";
import { ClientRouteResult } from "../../utils/routeOptimizer";
import {
  buildNavigationUrl,
  buildWhatsAppUrl,
  computeCardDistanceSummary,
} from "./inspectorMapUtils";

export type TabFilter = "today" | "pending" | "in_review" | "approved" | "all";

interface InspectorDutiesListProps {
  inspections: SiteInspectionRecord[];
  filteredInspections: SiteInspectionRecord[];
  activeTab: TabFilter;
  setActiveTab: (tab: TabFilter) => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  stats: {
    pendingCount: number;
    activeCount: number;
    inReviewCount: number;
    overdueCount: number;
  };
  currentlyOnSiteInspection?: SiteInspectionRecord | null;
  routeResult: ClientRouteResult | null;
  showRouteMap: boolean;
  setShowRouteMap: React.Dispatch<React.SetStateAction<boolean>>;
  onResetRoute: () => void;
  onOptimizeRoute: () => void;
  isOptimizing: boolean;
  activeUnroutedCount: number;
  sequenceMap: Map<string, { stopNumber: number; distanceKm?: number; minutes?: number }>;
  bases: Array<{ id: string; name?: string; latitude?: number; longitude?: number }>;
  isLoading: boolean;
  isRefetching: boolean;
  isOnline: boolean;
  inspectorOnlyMode: boolean;
  onRefresh: () => void;
  onBackToMap: () => void;
  onAcceptDuty: (id: string) => void;
  acceptPending: boolean;
  onDeclineDuty: (ins: SiteInspectionRecord) => void;
  onScheduleDuty: (ins: SiteInspectionRecord) => void;
  onStartVisit: (id: string) => void;
  startVisitPending: boolean;
  onOpenCockpit: (ins: SiteInspectionRecord) => void;
}

export const InspectorDutiesList: React.FC<InspectorDutiesListProps> = ({
  inspections,
  filteredInspections,
  activeTab,
  setActiveTab,
  searchQuery,
  setSearchQuery,
  stats,
  currentlyOnSiteInspection,
  routeResult,
  showRouteMap,
  setShowRouteMap,
  onResetRoute,
  onOptimizeRoute,
  isOptimizing,
  activeUnroutedCount,
  sequenceMap,
  bases,
  isLoading,
  isRefetching,
  isOnline,
  inspectorOnlyMode,
  onRefresh,
  onBackToMap,
  onAcceptDuty,
  acceptPending,
  onDeclineDuty,
  onScheduleDuty,
  onStartVisit,
  startVisitPending,
  onOpenCockpit,
}) => {
  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[#F6FAF7]">
      {/* Compact Green-Themed Header */}
      <header className="bg-white border-b border-[#235347]/15 px-4 safe-top pb-3 shrink-0 shadow-2xs">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onBackToMap}
              className="min-w-[44px] min-h-[44px] rounded-2xl bg-[#DAF1DE] hover:bg-[#DAF1DE]/80 text-[#0B2B26] flex items-center justify-center transition-colors cursor-pointer shrink-0"
              title="Back to Map Home"
              aria-label="Back to Map Home"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h1 className="text-base font-extrabold text-[#0B2B26] tracking-tight truncate">
                  Duties
                </h1>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    isOnline ? "bg-[#DAF1DE] text-[#163832]" : "bg-[#0B2B26] text-white"
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      isOnline ? "bg-[#163832]" : "bg-[#DAF1DE]"
                    }`}
                  />
                  {isOnline ? "Online" : "Offline"}
                </span>
              </div>
              <p className="text-[11px] font-medium text-[#235347] truncate">
                {stats.activeCount} to do · {stats.pendingCount} new orders
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {stats.overdueCount > 0 && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#0B2B26] text-[#DAF1DE] text-[10px] font-bold">
                <AlertTriangle className="w-3 h-3" />
                <span>{stats.overdueCount} Due</span>
              </span>
            )}
            <button
              type="button"
              onClick={onRefresh}
              className="min-w-[44px] min-h-[44px] rounded-2xl text-[#163832] bg-[#DAF1DE]/60 hover:bg-[#DAF1DE] flex items-center justify-center transition-colors cursor-pointer"
              title="Refresh duties"
              aria-label="Refresh duties"
            >
              <RefreshCw className={`w-4 h-4 ${isRefetching ? "animate-spin" : ""}`} />
            </button>
            {!inspectorOnlyMode && (
              <Link
                to="/site-inspections"
                className="min-h-[44px] flex items-center gap-1 px-3 rounded-2xl text-xs font-bold bg-[#DAF1DE]/60 text-[#0B2B26] border border-[#235347]/20 hover:bg-[#DAF1DE] transition-colors"
                title="Switch to Desktop CRM"
              >
                <Monitor className="w-4 h-4" />
                <span className="hidden xs:inline">Desktop</span>
              </Link>
            )}
          </div>
        </div>

        {/* High-Contrast Search Bar */}
        <div className="mt-2.5 relative">
          <Search className="w-4 h-4 text-[#235347] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search inspection #, client, area..."
            className="w-full min-h-[44px] pl-10 pr-4 py-2 bg-[#F6FAF7] border border-[#235347]/25 rounded-2xl text-xs font-semibold text-[#0B2B26] placeholder-[#235347]/60 focus:outline-hidden focus:ring-2 focus:ring-[#163832]/25 focus:border-[#163832]"
          />
        </div>
      </header>

      {/* Active Visit Banner */}
      {currentlyOnSiteInspection && (
        <div className="mx-4 mt-3 p-3 bg-[#163832] text-white rounded-2xl shadow-sm flex items-center justify-between gap-2.5 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#235347] flex items-center justify-center shrink-0">
              <MapPin className="w-4 h-4 text-[#DAF1DE]" />
            </div>
            <div className="min-w-0">
              <span className="text-[10px] uppercase font-bold tracking-wider text-[#DAF1DE] block">
                Active Visit
              </span>
              <h3 className="text-xs font-extrabold truncate">
                {currentlyOnSiteInspection.clientOrganization || currentlyOnSiteInspection.inspectionNumber}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onOpenCockpit(currentlyOnSiteInspection)}
            className="min-h-[44px] px-3.5 py-2 bg-[#DAF1DE] hover:bg-white text-[#0B2B26] rounded-xl text-xs font-extrabold shrink-0 cursor-pointer flex items-center gap-1 transition-colors"
          >
            <span>Resume</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Scrollable Body */}
      <main className="px-4 py-3 space-y-3 overflow-y-auto flex-1">
        {/* Segmented Green Filter Tabs (All >=44px tall) */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {(
            [
              { id: "today", label: "To do", count: stats.activeCount },
              { id: "pending", label: "New Orders", count: stats.pendingCount },
              { id: "in_review", label: "Awaiting Approval", count: stats.inReviewCount },
              { id: "approved", label: "Approved", count: inspections.filter((i) => i.status === "APPROVED").length },
              { id: "all", label: "All", count: inspections.length },
            ] as const
          ).map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`min-h-[44px] px-3.5 py-2 rounded-2xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 ${
                  active
                    ? "bg-[#163832] text-white shadow-xs"
                    : "bg-white text-[#0B2B26] border border-[#235347]/20 hover:bg-[#DAF1DE]/40"
                }`}
              >
                <span>{t.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold ${
                    active ? "bg-[#235347] text-[#DAF1DE]" : "bg-[#DAF1DE] text-[#163832]"
                  }`}
                >
                  {t.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Smart Route Optimization Banner */}
        {((stats.activeCount + stats.pendingCount) >= 2 || filteredInspections.length >= 2) && !routeResult && (
          <div className="bg-[#DAF1DE] border border-[#235347]/20 rounded-2xl p-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#163832] text-[#DAF1DE] flex items-center justify-center shrink-0">
                <Zap className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h4 className="text-xs font-extrabold text-[#0B2B26] truncate">Smart Route Optimization</h4>
                <p className="text-[11px] font-medium text-[#235347] truncate">
                  Sequence {stats.activeCount} stops by shortest circuit
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onOptimizeRoute}
              disabled={isOptimizing}
              className="min-h-[44px] px-3.5 py-2 bg-[#163832] hover:bg-[#235347] text-white text-xs font-bold rounded-xl shrink-0 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {isOptimizing ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Zap className="w-3.5 h-3.5" />}
              <span>{isOptimizing ? "Optimizing..." : "Optimize"}</span>
            </button>
          </div>
        )}

        {/* Active Route Result Card */}
        {routeResult && (
          <div className="bg-white border-2 border-[#163832] rounded-2xl p-3.5 space-y-2.5 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold uppercase tracking-wider text-[#163832] inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#F59E0B]" />
                Optimal Route Sequence
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onBackToMap}
                  className="min-h-[44px] px-3 py-1.5 rounded-lg bg-[#F59E0B] text-[#0B2B26] text-[11px] font-extrabold cursor-pointer"
                >
                  View Map
                </button>
                <button
                  type="button"
                  onClick={() => setShowRouteMap((prev) => !prev)}
                  className="min-h-[44px] px-3 py-1.5 rounded-lg bg-[#DAF1DE] text-[#163832] text-[11px] font-bold cursor-pointer"
                >
                  {showRouteMap ? "Hide" : "Show"}
                </button>
                <button
                  type="button"
                  onClick={onResetRoute}
                  className="min-h-[44px] px-2.5 py-1.5 text-[11px] font-bold text-[#235347] hover:text-[#0B2B26] cursor-pointer"
                >
                  Reset
                </button>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 py-2 bg-[#F6FAF7] rounded-xl text-center border border-[#235347]/15">
              <div>
                <span className="text-[10px] uppercase font-bold text-[#235347] block">Circuit</span>
                <span className="text-xs font-extrabold text-[#0B2B26]">{routeResult.totalDistanceKm} km</span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-[#235347] block">Drive</span>
                <span className="text-xs font-extrabold text-[#0B2B26]">~{routeResult.totalEstimatedMinutes} min</span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-[#163832] block">Saved</span>
                <span className="text-xs font-extrabold text-[#163832]">+{routeResult.distanceSavedKm} km</span>
              </div>
            </div>

            {activeUnroutedCount > 0 && (
              <div className="p-2.5 bg-[#DAF1DE] rounded-xl flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-[#0B2B26] flex items-center gap-1.5 min-w-0 truncate">
                  <AlertCircle className="w-4 h-4 text-[#163832] shrink-0" />
                  +{activeUnroutedCount} new duty awaiting route
                </span>
                <button
                  type="button"
                  onClick={onOptimizeRoute}
                  disabled={isOptimizing}
                  className="min-h-[44px] px-3 py-1.5 bg-[#163832] text-white text-[11px] font-bold rounded-lg shrink-0 cursor-pointer"
                >
                  Re-route
                </button>
              </div>
            )}

            {showRouteMap && (
              <div className="p-2.5 space-y-1.5 bg-[#F6FAF7] rounded-xl border border-[#235347]/15 text-xs">
                {routeResult.optimizedOrder.map((stop, idx) => (
                  <div key={stop.id} className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-5 h-5 rounded-full bg-[#163832] text-white flex items-center justify-center text-[10px] font-extrabold shrink-0">
                        {idx + 1}
                      </span>
                      <span className="font-bold text-[#0B2B26] truncate">{stop.clientName}</span>
                    </div>
                    {routeResult.legs[idx] && (
                      <span className="text-[11px] font-bold text-[#235347] shrink-0">
                        {routeResult.legs[idx].distanceKm} km
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}

            {routeResult.googleMapsUrl && (
              <a
                href={routeResult.googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[44px] py-2.5 bg-[#163832] hover:bg-[#235347] text-white text-xs font-bold rounded-xl flex items-center justify-center gap-2"
              >
                <Navigation className="w-4 h-4" />
                <span>Open Multi-Stop Route ({routeResult.optimizedOrder.length} Stops)</span>
                <ExternalLink className="w-3.5 h-3.5 text-[#DAF1DE]" />
              </a>
            )}
          </div>
        )}

        {/* Compact High-Contrast White Duty Cards */}
        {isLoading ? (
          <div className="py-14 text-center text-xs font-semibold text-[#235347]">
            <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-[#163832]" />
            Loading assigned duties...
          </div>
        ) : filteredInspections.length === 0 ? (
          <div className="py-12 text-center bg-white rounded-3xl border border-[#235347]/20 p-6 space-y-2 shadow-2xs">
            <div className="w-11 h-11 rounded-2xl bg-[#DAF1DE] text-[#163832] flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-extrabold text-[#0B2B26]">All caught up</h3>
            <p className="text-xs font-medium text-[#235347] max-w-xs mx-auto">
              No inspections currently in this view.
            </p>
          </div>
        ) : (
          <div className="space-y-3 pb-4">
            {filteredInspections.map((ins) => {
              const statusInfo = getStatusStyle(ins.status);
              const isPendingAccept = Boolean(
                !ins.acceptedAt &&
                  (ins.status === "REQUESTED" || ins.assignmentState === "PENDING_CONFIRMATION")
              );
              const isVisitStarted = Boolean(ins.startedAt);
              const isReadOnly = ["APPROVED", "CANCELLED", "SUBMITTED"].includes(ins.status);
              const activeScopes = (ins.services || []).filter((s) => s.isActive);
              const distSummary = computeCardDistanceSummary(ins, bases);
              const navUrl = buildNavigationUrl(ins);
              const waUrl = buildWhatsAppUrl(ins);

              return (
                <div
                  key={ins.id}
                  className="bg-white border border-[#235347]/20 rounded-3xl p-4 shadow-xs space-y-2.5"
                >
                  {/* 1. Site Name + Single Status Pill */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="text-base font-extrabold text-[#0B2B26] truncate">
                        {ins.clientOrganization || ins.lead?.company || ins.siteName || "Client Site"}
                      </h2>
                      <div className="flex items-center gap-1.5 text-xs font-medium text-[#235347] mt-0.5">
                        <MapPin className="w-3.5 h-3.5 text-[#163832] shrink-0" />
                        <span className="truncate">
                          {ins.siteAreaName || ins.siteAddress || ins.siteName || "Location pending"}
                        </span>
                      </div>
                    </div>

                    <span
                      className={`shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold ${
                        ins.status === "APPROVED" || ins.status === "SUBMITTED"
                          ? "bg-[#163832] text-white"
                          : "bg-[#DAF1DE] text-[#0B2B26]"
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          ins.status === "APPROVED" || ins.status === "SUBMITTED"
                            ? "bg-[#DAF1DE]"
                            : "bg-[#163832]"
                        }`}
                      />
                      {statusInfo.label}
                    </span>
                  </div>

                  {/* 2. ID, Services & Real Distance */}
                  <div className="flex items-center justify-between gap-2 text-xs pt-0.5">
                    <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                      {sequenceMap.has(ins.id) && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-[#163832] text-white">
                          <Route className="w-3 h-3" />
                          #{sequenceMap.get(ins.id)!.stopNumber}
                        </span>
                      )}
                      <span className="font-mono text-xs font-bold text-[#163832]">
                        {ins.inspectionNumber}
                      </span>
                      {activeScopes.length > 0 ? (
                        activeScopes.map((s) => (
                          <span
                            key={s.serviceType}
                            className="px-2 py-0.5 rounded-md bg-[#DAF1DE] text-[#0B2B26] text-[10px] font-bold uppercase"
                          >
                            {s.serviceType}
                          </span>
                        ))
                      ) : (
                        <span className="px-2 py-0.5 rounded-md bg-[#DAF1DE]/60 text-[#235347] text-[10px] font-bold uppercase">
                          Site Audit
                        </span>
                      )}
                    </div>

                    <span className="text-xs font-extrabold text-[#0B2B26] shrink-0">
                      {distSummary.baseKmLabel}
                    </span>
                  </div>

                  {/* 3. Directions, Message & Single Main Action (All >=44px touch targets) */}
                  <div className="pt-2.5 border-t border-[#235347]/10 flex items-center gap-2">
                    {navUrl ? (
                      <a
                        href={navUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-w-[44px] min-h-[44px] rounded-xl bg-[#DAF1DE]/70 hover:bg-[#DAF1DE] text-[#163832] flex items-center justify-center transition-colors shrink-0"
                        title="Directions"
                        aria-label="Directions"
                      >
                        <Navigation className="w-4 h-4" />
                      </a>
                    ) : (
                      <span
                        className="min-w-[44px] min-h-[44px] rounded-xl bg-[#F6FAF7] text-[#235347]/35 border border-[#235347]/10 flex items-center justify-center shrink-0"
                        title="No coordinates or address set"
                      >
                        <Navigation className="w-4 h-4" />
                      </span>
                    )}

                    {waUrl ? (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-w-[44px] min-h-[44px] rounded-xl bg-[#DAF1DE]/70 hover:bg-[#DAF1DE] text-[#163832] flex items-center justify-center transition-colors shrink-0"
                        title="Message client"
                        aria-label="Message client"
                      >
                        <MessageSquare className="w-4 h-4" />
                      </a>
                    ) : (
                      <span
                        className="min-w-[44px] min-h-[44px] rounded-xl bg-[#F6FAF7] text-[#235347]/35 border border-[#235347]/10 flex items-center justify-center shrink-0"
                        title="No phone number"
                      >
                        <MessageSquare className="w-4 h-4" />
                      </span>
                    )}

                    {!isPendingAccept && !isReadOnly && (
                      <button
                        type="button"
                        onClick={() => onScheduleDuty(ins)}
                        className="min-w-[44px] min-h-[44px] rounded-xl bg-[#F6FAF7] hover:bg-[#DAF1DE]/60 text-[#235347] border border-[#235347]/20 flex items-center justify-center cursor-pointer shrink-0"
                        title="Schedule visit time"
                        aria-label="Schedule visit time"
                      >
                        <Calendar className="w-4 h-4" />
                      </button>
                    )}

                    {isPendingAccept && (
                      <button
                        type="button"
                        onClick={() => onDeclineDuty(ins)}
                        className="min-w-[44px] min-h-[44px] rounded-xl bg-white hover:bg-[#DAF1DE]/40 text-[#0B2B26] border border-[#235347]/30 flex items-center justify-center cursor-pointer shrink-0"
                        title="Decline duty"
                        aria-label="Decline duty"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}

                    {/* One Primary CTA */}
                    {isPendingAccept ? (
                      <button
                        type="button"
                        onClick={() => onAcceptDuty(ins.id)}
                        disabled={acceptPending}
                        className="flex-1 min-h-[44px] px-4 py-2 rounded-xl bg-[#163832] hover:bg-[#235347] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <ClipboardCheck className="w-4 h-4" />
                        <span>{acceptPending ? "Accepting..." : "Accept Duty"}</span>
                      </button>
                    ) : isReadOnly ? (
                      <button
                        type="button"
                        onClick={() => onOpenCockpit(ins)}
                        className="flex-1 min-h-[44px] px-4 py-2 rounded-xl bg-[#DAF1DE] hover:bg-[#DAF1DE]/80 text-[#0B2B26] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <span>View Inspection</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    ) : isVisitStarted ? (
                      <button
                        type="button"
                        onClick={() => onOpenCockpit(ins)}
                        className="flex-1 min-h-[44px] px-4 py-2 rounded-xl bg-[#163832] hover:bg-[#235347] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <span>Resume Visit</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onStartVisit(ins.id)}
                        disabled={startVisitPending}
                        className="flex-1 min-h-[44px] px-4 py-2 rounded-xl bg-[#163832] hover:bg-[#235347] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <span>{startVisitPending ? "Starting..." : "Start Survey"}</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
};
