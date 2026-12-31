import React, { useState, useMemo } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ClipboardCheck,
  Search,
  Layers,
  X,
} from "lucide-react";
import { siteInspectionApi } from "../api/siteInspection";
import { getStatusStyle, SiteInspectionRecord, APPROVER_ROLES } from "../lib/siteInspection";
import { useAuth } from "../context/AuthContext";
import { SiteInspectionSettingsModal } from "../components/SiteInspectionSettingsModal";
import { SiteInspectionRouteModal } from "../components/SiteInspectionRouteModal";
import { SiteInspectionLocationModal } from "../components/SiteInspectionLocationModal";

type TabType = "todo" | "awaiting_approval" | "approved" | "unassigned" | "all";

export default function SiteInspections() {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const isSiteManager = user?.role === "site_manager";
  const isApprover = Boolean(user?.role && APPROVER_ROLES.includes(user.role.toLowerCase()));
  const canManageSettings = Boolean(
    user?.role && ["admin", "director", "ops_manager"].includes(user.role.toLowerCase())
  );

  const [activeTab, setActiveTab] = useState<TabType>("todo");
  const [searchQuery, setSearchQuery] = useState("");
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isRouteModalOpen, setIsRouteModalOpen] = useState(false);
  const [appliedSequenceMap, setAppliedSequenceMap] = useState<Map<string, number>>(new Map());
  const [locationModalInspection, setLocationModalInspection] = useState<SiteInspectionRecord | null>(null);

  // Manual Reassignment Modal State
  const [reassignModalInspection, setReassignModalInspection] = useState<SiteInspectionRecord | null>(null);
  const [reassignTargetId, setReassignTargetId] = useState("");
  const [reassignReason, setReassignReason] = useState("");
  const [reassignError, setReassignError] = useState<string | null>(null);
  const [isReassigning, setIsReassigning] = useState(false);
  const [inspectorsList, setInspectorsList] = useState<Array<{ id: string; name: string; email: string }>>([]);

  // Bulk Assign State
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkAssigneeId, setBulkAssigneeId] = useState("");
  const [bulkReason, setBulkReason] = useState("");
  const [isBulkAssigning, setIsBulkAssigning] = useState(false);

  const { data: inspections = [], isLoading, error } = useQuery({
    queryKey: ["site-inspections", isSiteManager],
    queryFn: () => siteInspectionApi.listInspections({ mine: isSiteManager }),
  });

  const now = new Date();

  const todoCount = useMemo(() => {
    return inspections.filter((ins) => {
      if (!["REQUESTED", "DRAFT", "CHANGES_REQUESTED"].includes(ins.status)) return false;
      if (!ins.assignedToId || ins.assignmentState === "UNASSIGNED") return false;
      return true;
    }).length;
  }, [inspections]);

  const unassignedCount = useMemo(() => {
    return inspections.filter((ins) => {
      if (ins.status === "APPROVED" || ins.status === "CANCELLED") return false;
      return !ins.assignedToId || ins.assignmentState === "UNASSIGNED" || ins.assignmentState === "NEEDS_AREA" || ins.assignmentState === "PENDING_CONFIRMATION";
    }).length;
  }, [inspections]);

  const todoOverdueCount = useMemo(() => {
    return inspections.filter((ins) => {
      if (!["REQUESTED", "DRAFT", "CHANGES_REQUESTED"].includes(ins.status)) return false;
      if (!ins.dueAt) return false;
      return new Date(ins.dueAt) < now;
    }).length;
  }, [inspections, now]);

  const filteredInspections = useMemo<SiteInspectionRecord[]>(() => {
    const list = inspections.filter((ins: SiteInspectionRecord) => {
      // Tab filter
      if (activeTab === "todo") {
        if (!["REQUESTED", "DRAFT", "CHANGES_REQUESTED"].includes(ins.status)) return false;
        if (!ins.assignedToId || ins.assignmentState === "UNASSIGNED") return false;
      } else if (activeTab === "awaiting_approval") {
        if (ins.status !== "SUBMITTED") return false;
      } else if (activeTab === "approved") {
        if (ins.status !== "APPROVED") return false;
      } else if (activeTab === "unassigned") {
        if (ins.status === "APPROVED" || ins.status === "CANCELLED") return false;
        if (ins.assignedToId && ins.assignmentState !== "UNASSIGNED" && ins.assignmentState !== "NEEDS_AREA" && ins.assignmentState !== "PENDING_CONFIRMATION") {
          return false;
        }
      }

      // Search filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const num = (ins.inspectionNumber || "").toLowerCase();
        const client = (ins.clientOrganization || "").toLowerCase();
        const site = (ins.siteName || "").toLowerCase();
        const rfq = (ins.rfqNumber || "").toLowerCase();
        const leadCo = (ins.lead?.company || "").toLowerCase();
        const area = (ins.siteAreaName || "").toLowerCase();
        if (!num.includes(q) && !client.includes(q) && !site.includes(q) && !rfq.includes(q) && !leadCo.includes(q) && !area.includes(q)) {
          return false;
        }
      }

      return true;
    });

    if (appliedSequenceMap.size > 0 && activeTab === "todo") {
      return [...list].sort((a: SiteInspectionRecord, b: SiteInspectionRecord) => {
        const orderA = appliedSequenceMap.get(a.id) ?? 999;
        const orderB = appliedSequenceMap.get(b.id) ?? 999;
        return orderA - orderB;
      });
    }

    return list;
  }, [inspections, activeTab, searchQuery, appliedSequenceMap]);

  // Open Reassign Modal
  const openReassignModal = async (ins: SiteInspectionRecord) => {
    setReassignModalInspection(ins);
    setReassignTargetId(ins.assignedToId || "");
    setReassignReason("");
    setReassignError(null);
    if (inspectorsList.length === 0) {
      try {
        const mgrs = await siteInspectionApi.getSiteManagers();
        setInspectorsList(mgrs || []);
      } catch {}
    }
  };

  const handleExecuteReassign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reassignModalInspection || !reassignTargetId) return;
    if (!reassignReason.trim()) {
      setReassignError("A justification reason is required for manual reassignment.");
      return;
    }

    setIsReassigning(true);
    setReassignError(null);
    try {
      await siteInspectionApi.reassignInspection(
        reassignModalInspection.id,
        reassignTargetId,
        reassignReason.trim()
      );
      setReassignModalInspection(null);
      queryClient.invalidateQueries({ queryKey: ["site-inspections"] });
    } catch (err: any) {
      setReassignError(err?.message || "Failed to reassign inspection.");
    } finally {
      setIsReassigning(false);
    }
  };

  const handleBulkAssign = async () => {
    if (selectedIds.length === 0) return;
    if (!bulkReason.trim()) {
      alert("Please provide a reason for bulk assignment.");
      return;
    }

    setIsBulkAssigning(true);
    try {
      await siteInspectionApi.bulkAssign({
        inspectionIds: selectedIds,
        targetAssigneeId: bulkAssigneeId || null,
        reason: bulkReason.trim(),
      });
      setSelectedIds([]);
      setBulkReason("");
      queryClient.invalidateQueries({ queryKey: ["site-inspections"] });
    } catch (err: any) {
      alert(err?.message || "Bulk assign failed");
    } finally {
      setIsBulkAssigning(false);
    }
  };

  const getStatusSubtext = (ins: SiteInspectionRecord) => {
    if (ins.status === "DRAFT") return "Not yet requested";
    if (ins.status === "REQUESTED") return "Pending confirmation";
    if (ins.status === "SUBMITTED") return "Awaiting approval";
    if (ins.status === "APPROVED") return "Inspection approved";
    if (ins.status === "CHANGES_REQUESTED") return "Revisions requested";
    return "In progress";
  };

  const getSummarySubtitle = () => {
    if (activeTab === "todo") {
      if (filteredInspections.length === 0) return "No inspections pending right now.";
      const unassignedInView = filteredInspections.filter((i) => !i.assignedToId).length;
      if (todoOverdueCount > 0 && unassignedInView > 0) {
        return `${filteredInspections.length} inspection${filteredInspections.length === 1 ? "" : "s"} to do. ${todoOverdueCount} overdue and ${unassignedInView} need${unassignedInView === 1 ? "s" : ""} an inspector.`;
      }
      if (todoOverdueCount > 0) {
        return `${filteredInspections.length} inspection${filteredInspections.length === 1 ? "" : "s"} to do. ${todoOverdueCount} overdue.`;
      }
      return `${filteredInspections.length} inspection${filteredInspections.length === 1 ? "" : "s"} scheduled to do.`;
    }
    if (activeTab === "awaiting_approval") {
      return `${filteredInspections.length} inspection${filteredInspections.length === 1 ? "" : "s"} awaiting manager approval.`;
    }
    if (activeTab === "approved") {
      return `${filteredInspections.length} approved inspection${filteredInspections.length === 1 ? "" : "s"} ready for scoping.`;
    }
    if (activeTab === "unassigned") {
      return `${filteredInspections.length} inspection${filteredInspections.length === 1 ? "" : "s"} currently waiting for inspector assignment.`;
    }
    return `Showing ${filteredInspections.length} of ${inspections.length} total site inspections.`;
  };

  return (
    <div className="space-y-5 w-full max-w-[1440px] mx-auto px-6 md:px-8 py-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            {isSiteManager ? "My site inspections" : "Site inspections"}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {getSummarySubtitle()}
          </p>
        </div>

        {/* Header Actions */}
        <div className="flex items-center gap-2.5 flex-wrap">
          <Link
            to="/inspector/mobile"
            className="px-4 py-2 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-semibold rounded-xl transition-colors"
            title="Switch to Field Inspector Mobile View"
          >
            Mobile app
          </Link>

          {canManageSettings && (
            <button
              onClick={() => setIsSettingsOpen(true)}
              className="px-4 py-2 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-semibold rounded-xl transition-colors cursor-pointer"
            >
              Settings
            </button>
          )}

          <button
            onClick={() => setIsRouteModalOpen(true)}
            className="px-4 py-2 bg-[#235347] hover:bg-[#163832] text-white text-xs font-semibold rounded-xl shadow-2xs transition-colors cursor-pointer"
            title="Optimize daily visit sequence to minimize travel kilometers and save fuel"
          >
            Plan route
          </button>
        </div>
      </div>

      {/* Control Bar: Tabs & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
        {/* Clean Pill / Text Tabs */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {[
            { key: "todo", label: `To do (${todoCount})` },
            { key: "awaiting_approval", label: "Awaiting approval" },
            { key: "approved", label: "Approved" },
            ...(isApprover
              ? [{ key: "unassigned", label: unassignedCount > 0 ? `Unassigned (${unassignedCount})` : "Unassigned" }]
              : []),
            { key: "all", label: `All (${inspections.length})` },
          ].map((tab) => {
            const isSelected = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key as TabType)}
                className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                  isSelected
                    ? "bg-[#122E27] text-white shadow-2xs"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-white/70"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Search */}
        <div className="relative sm:w-80">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search number, client, site or area"
            className="w-full !pl-9 pr-3.5 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-800 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#235347]/15 focus:border-[#235347]"
          />
        </div>
      </div>

      {/* Caption Row */}
      <div className="text-xs text-slate-500 dark:text-slate-400">
        {appliedSequenceMap.size > 0 && activeTab === "todo"
          ? "Sorted by optimized visit route sequence"
          : "Sorted by most overdue"}
      </div>

      {/* Unassigned Bulk Actions Bar (if in unassigned tab) */}
      {activeTab === "unassigned" && isApprover && filteredInspections.length > 0 && (
        <div className="p-4 bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-2 font-semibold text-amber-900 dark:text-amber-200 cursor-pointer">
              <input
                type="checkbox"
                checked={
                  selectedIds.length > 0 &&
                  selectedIds.length === filteredInspections.length
                }
                onChange={(e) => {
                  if (e.target.checked) {
                    setSelectedIds(filteredInspections.map((i) => i.id));
                  } else {
                    setSelectedIds([]);
                  }
                }}
                className="rounded accent-amber-600"
              />
              <span>Select All ({selectedIds.length} selected)</span>
            </label>
          </div>

          {selectedIds.length > 0 && (
            <div className="flex items-center gap-2 flex-wrap">
              <input
                type="text"
                placeholder="Reason for bulk assign..."
                value={bulkReason}
                onChange={(e) => setBulkReason(e.target.value)}
                className="px-3 py-1.5 bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-800 rounded-xl text-xs text-slate-800 dark:text-white"
              />
              <button
                onClick={handleBulkAssign}
                disabled={isBulkAssigning}
                className="flex items-center gap-1.5 px-4 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-semibold rounded-xl shadow-2xs transition-all cursor-pointer disabled:opacity-50 text-xs"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>{isBulkAssigning ? "Assigning..." : "Auto-Assign Selected"}</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Inspection Horizontal Split Cards */}
      {isLoading ? (
        <div className="py-20 text-center text-xs text-slate-400">Loading site inspections...</div>
      ) : filteredInspections.length === 0 ? (
        <div className="py-16 text-center bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-8 space-y-3 shadow-[0_6px_20px_-8px_rgba(15,23,42,0.06)]">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center mx-auto">
            <ClipboardCheck className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            No inspections match your filter
          </h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            Site inspections are created when leads enter the Contacted stage or when requested directly from the Lead detail view.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredInspections.map((ins) => {
            const statusInfo = getStatusStyle(ins.status);
            const dueDate = ins.dueAt ? new Date(ins.dueAt) : null;
            const diffDays = dueDate
              ? Math.ceil((dueDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
              : null;
            const isClosedStatus = ins.status === "APPROVED" || ins.status === "CANCELLED";
            const isOverdue = Boolean(dueDate && !isClosedStatus && dueDate < now);
            const daysOverdue = isOverdue && dueDate
              ? Math.max(1, Math.ceil((now.getTime() - dueDate.getTime()) / (1000 * 60 * 60 * 24)))
              : null;

            const activeScopes = (ins.services || []).filter((s) => s.isActive);
            const scopeSummary = activeScopes
              .map((s) => s.serviceType.toLowerCase())
              .join(" and ");
            const isSelected = selectedIds.includes(ins.id);

            const clientLabel = (ins.clientOrganization || ins.lead?.company || "").toLowerCase().trim();
            const areaLabel = (ins.siteAreaName || "").toLowerCase().trim();
            const siteLabel = (ins.siteName || "").toLowerCase().trim();
            const isBogusArea =
              !areaLabel ||
              areaLabel === clientLabel ||
              areaLabel === siteLabel ||
              areaLabel === "location not set" ||
              areaLabel === "client site";
            const displayArea = isBogusArea ? (ins.siteAddress || null) : ins.siteAreaName;
            const hasGps = ins.latitude != null && ins.longitude != null;

            // Left sidebar color & label based on status / SLA
            const leftPanelClass = isOverdue
              ? "bg-[#9E333E]"
              : ins.status === "APPROVED"
              ? "bg-[#1F6A48]"
              : ins.status === "SUBMITTED"
              ? "bg-[#9A6700]"
              : "bg-[#235347]";

            const dueFormatted = dueDate
              ? dueDate.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })
              : null;

            const statusValueColor =
              ins.status === "APPROVED"
                ? "text-emerald-700"
                : ins.status === "REQUESTED" || ins.status === "CHANGES_REQUESTED"
                ? "text-amber-700"
                : "text-slate-900 dark:text-white";

            const hasBaseDistance = ins.baseToSiteStraightKm != null;
            const isBaseMissing = !hasBaseDistance && !ins.baseName;

            return (
              <div
                key={ins.id}
                className={`bg-white dark:bg-slate-900 border rounded-2xl overflow-hidden shadow-[0_6px_20px_-8px_rgba(15,23,42,0.06)] hover:shadow-[0_10px_24px_-8px_rgba(15,23,42,0.1)] transition-all flex flex-col md:flex-row ${
                  isSelected
                    ? "border-amber-500 ring-2 ring-amber-500/20"
                    : "border-slate-200/90 dark:border-slate-800"
                }`}
              >
                {/* LEFT COLORED SLA / STATUS RAIL */}
                <div className={`md:w-36 shrink-0 px-4 py-3.5 flex flex-col justify-between text-white ${leftPanelClass}`}>
                  <div>
                    {activeTab === "unassigned" && isApprover && (
                      <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-white/90 mb-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedIds((prev) => [...prev, ins.id]);
                            } else {
                              setSelectedIds((prev) => prev.filter((id) => id !== ins.id));
                            }
                          }}
                          className="rounded accent-white"
                        />
                        <span>Select</span>
                      </label>
                    )}

                    {isOverdue ? (
                      <>
                        <div className="text-3xl font-bold leading-none tabular-nums">
                          {daysOverdue}
                        </div>
                        <div className="text-[11px] font-medium text-white/90 mt-1">
                          days overdue
                        </div>
                      </>
                    ) : ins.status === "APPROVED" ? (
                      <>
                        <div className="text-base font-bold leading-tight">Approved</div>
                        <div className="text-[11px] text-white/85 mt-1">Inspection complete</div>
                      </>
                    ) : ins.status === "SUBMITTED" ? (
                      <>
                        <div className="text-base font-bold leading-tight">Review</div>
                        <div className="text-[11px] text-white/85 mt-1">Awaiting sign-off</div>
                      </>
                    ) : diffDays !== null && diffDays >= 0 ? (
                      <>
                        <div className="text-3xl font-bold leading-none tabular-nums">
                          {diffDays}
                        </div>
                        <div className="text-[11px] font-medium text-white/90 mt-1">
                          {diffDays === 1 ? "day left" : "days left"}
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="text-base font-bold leading-tight">{statusInfo.label}</div>
                        <div className="text-[11px] text-white/85 mt-1">Active visit</div>
                      </>
                    )}
                  </div>

                  <div className="text-[11px] text-white/85 mt-3 leading-snug">
                    {dueFormatted ? (
                      <>
                        Due {dueFormatted}
                      </>
                    ) : (
                      <span>No due date</span>
                    )}
                  </div>
                </div>

                {/* MIDDLE STRUCTURED DETAILS */}
                <div className="flex-1 px-5 py-3.5 flex flex-col justify-between gap-2.5 min-w-0">
                  <div>
                    {/* Top Metadata Line */}
                    <div className="flex items-center gap-2 flex-wrap text-[11px] text-slate-500 dark:text-slate-400">
                      <span>
                        {ins.inspectionNumber}
                        {ins.priority ? `, ${ins.priority.toLowerCase()}` : ""}
                        {scopeSummary ? `, ${scopeSummary}` : ""}
                      </span>
                      {appliedSequenceMap.has(ins.id) && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-600 text-white">
                          #{appliedSequenceMap.get(ins.id)} Stop
                        </span>
                      )}
                    </div>

                    {/* Organization Title */}
                    <h3 className="text-[15px] font-bold text-slate-900 dark:text-white mt-0.5 truncate">
                      {ins.clientOrganization || ins.lead?.company || "Unnamed Client"}
                    </h3>

                    {/* Location Line */}
                    <div className="mt-0.5">
                      {displayArea ? (
                        <button
                          type="button"
                          onClick={() => setLocationModalInspection(ins)}
                          className="text-xs text-slate-500 dark:text-slate-400 hover:text-[#235347] dark:hover:text-emerald-400 transition-colors text-left cursor-pointer truncate max-w-full"
                          title="Click to view or edit site location pin"
                        >
                          {displayArea} ({hasGps ? "GPS pinned" : "area only"})
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setLocationModalInspection(ins)}
                          className="text-xs font-medium text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                          title="Location missing: Click to select industrial zone or paste Google Maps pin"
                        >
                          Location needed — click to set pin
                        </button>
                      )}
                    </div>
                  </div>

                  {/* 3-Column Bottom Spec Strip */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-0.5">
                    {/* Col 1: Status */}
                    <div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">Status</div>
                      <div className={`text-xs font-semibold mt-0.5 ${statusValueColor}`}>
                        {statusInfo.label}
                      </div>
                      <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
                        {getStatusSubtext(ins)}
                      </div>
                    </div>

                    {/* Col 2: Operations Base */}
                    <div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {ins.baseName ? `From ${ins.baseName}` : "Operations base"}
                      </div>
                      {hasBaseDistance ? (
                        <>
                          <div className="text-xs font-semibold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                            {ins.baseToSiteStraightKm} km
                          </div>
                          <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 truncate">
                            {ins.totalCycleKm != null
                              ? `${ins.totalCycleKm} km round trip, about ${ins.estFuelLitres || 0} L diesel`
                              : "Distance calculated"}
                          </div>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => setLocationModalInspection(ins)}
                            className="text-xs font-semibold text-amber-700 dark:text-amber-400 hover:underline mt-0.5 block cursor-pointer"
                          >
                            {isBaseMissing ? "Not set" : "Pending GPS"}
                          </button>
                          <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
                            Distance and fuel unknown
                          </div>
                        </>
                      )}
                    </div>

                    {/* Col 3: Inspector */}
                    <div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">Inspector</div>
                      <div
                        className={`text-xs font-semibold mt-0.5 truncate ${
                          ins.assignedTo
                            ? "text-slate-900 dark:text-white"
                            : "text-amber-700 dark:text-amber-400"
                        }`}
                      >
                        {ins.assignedTo?.name || "Unassigned"}
                      </div>
                      <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 truncate">
                        {ins.assignedTo ? "Assigned inspector" : "Needed before the visit"}
                      </div>
                    </div>
                  </div>
                </div>

                {/* RIGHT ACTION STACK */}
                <div className="md:w-44 shrink-0 px-4 py-3.5 flex flex-col justify-center gap-1.5 border-t md:border-t-0 md:border-l border-slate-100 dark:border-slate-800/80">
                  {isApprover ? (
                    <button
                      onClick={() => openReassignModal(ins)}
                      className="w-full py-1.5 px-3 bg-[#235347] hover:bg-[#163832] text-white text-xs font-semibold rounded-xl transition-colors cursor-pointer text-center whitespace-nowrap"
                      title="Assign or reassign inspector"
                    >
                      {ins.assignedTo ? "Reassign inspector" : "Assign inspector"}
                    </button>
                  ) : (
                    <Link
                      to={`/site-inspections/${ins.id}`}
                      className="w-full py-1.5 px-3 bg-[#235347] hover:bg-[#163832] text-white text-xs font-semibold rounded-xl transition-colors text-center whitespace-nowrap"
                    >
                      {ins.status === "SUBMITTED" ? "Review visit" : "Start visit"}
                    </Link>
                  )}

                  <Link
                    to={`/site-inspections/${ins.id}`}
                    className="w-full py-1.5 px-3 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-semibold rounded-xl transition-colors text-center whitespace-nowrap"
                  >
                    View details
                  </Link>

                  <div className="flex items-center justify-center gap-2.5 pt-0.5 flex-wrap">
                    {!hasBaseDistance ? (
                      <button
                        type="button"
                        onClick={() => setLocationModalInspection(ins)}
                        className="text-[11px] font-medium text-[#235347] dark:text-emerald-400 hover:underline cursor-pointer whitespace-nowrap"
                      >
                        Set operations base
                      </button>
                    ) : ins.clientRepPhone ? (
                      <a
                        href={`https://wa.me/${ins.clientRepPhone.replace(/\D/g, "")}?text=${encodeURIComponent(
                          `Hello ${ins.clientRepName || "Client"}, I am the Nexus site inspector assigned for inspection ${ins.inspectionNumber}. Could you please share your site gate number or WhatsApp live location pin?`
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] font-medium text-[#235347] dark:text-emerald-400 hover:underline whitespace-nowrap"
                      >
                        Message
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setLocationModalInspection(ins)}
                        className="text-[11px] font-medium text-[#235347] dark:text-emerald-400 hover:underline cursor-pointer whitespace-nowrap"
                      >
                        Edit pin
                      </button>
                    )}

                    {ins.latitude != null && ins.longitude != null && (
                      <a
                        href={`https://www.google.com/maps/dir/?api=1&destination=${ins.latitude},${ins.longitude}&travelmode=driving`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:underline whitespace-nowrap"
                        title="Open Google Maps driving directions"
                      >
                        Navigate
                      </a>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Settings Modal */}
      <SiteInspectionSettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        onSaved={() => queryClient.invalidateQueries({ queryKey: ["site-inspections"] })}
      />

      {/* Reassign Modal */}
      {reassignModalInspection && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-face-line dark:border-slate-800 rounded-3xl w-full max-w-md shadow-2xl overflow-hidden p-6 space-y-4 text-sm">
            <div className="flex items-center justify-between border-b border-face-line dark:border-slate-800 pb-3">
              <h3 className="font-extrabold text-base text-face-ink dark:text-white">
                Reassign Site Inspection: {reassignModalInspection.inspectionNumber}
              </h3>
              <button
                onClick={() => setReassignModalInspection(null)}
                className="text-face-muted hover:text-face-ink"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {reassignError && (
              <div className="p-3 bg-face-red-light dark:bg-rose-950/40 border border-face-red/30 dark:border-rose-800 rounded-xl text-face-red dark:text-rose-300">
                {reassignError}
              </div>
            )}

            <form onSubmit={handleExecuteReassign} className="space-y-3">
              <div>
                <label className="font-bold text-face-ink dark:text-slate-300 block mb-1">
                  Select Inspector
                </label>
                <select
                  value={reassignTargetId}
                  onChange={(e) => setReassignTargetId(e.target.value)}
                  className="w-full px-3 py-2 bg-face-field dark:bg-slate-800/60 border border-face-line dark:border-slate-700 rounded-xl text-face-ink dark:text-white focus:outline-none focus:ring-2 focus:ring-face-green/20 focus:border-face-green"
                  required
                >
                  <option value="">Select Site Manager...</option>
                  {inspectorsList.map((insp) => (
                    <option key={insp.id} value={insp.id}>
                      {insp.name} ({insp.email})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-bold text-face-ink dark:text-slate-300 block mb-1">
                  Reassignment Reason (Mandatory for Audit Trail)
                </label>
                <textarea
                  rows={2}
                  value={reassignReason}
                  onChange={(e) => setReassignReason(e.target.value)}
                  placeholder="e.g. Previous inspector on leave; reassigning to Ras Tanura team."
                  className="w-full px-3 py-2 bg-face-field dark:bg-slate-800/60 border border-face-line dark:border-slate-700 rounded-xl text-sm text-face-ink dark:text-white focus:outline-none focus:ring-2 focus:ring-face-green/20 focus:border-face-green"
                  required
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setReassignModalInspection(null)}
                  className="px-4 py-2 text-face-muted hover:text-face-ink font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isReassigning}
                  className="px-4 py-2 bg-face-green hover:bg-face-green-dark text-white font-bold rounded-xl shadow-xs transition-all disabled:opacity-50 cursor-pointer"
                >
                  {isReassigning ? "Saving..." : "Confirm Reassignment"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Route Optimization Itinerary Modal */}
      <SiteInspectionRouteModal
        isOpen={isRouteModalOpen}
        onClose={() => setIsRouteModalOpen(false)}
        inspections={inspections}
        onApplySequence={(sortedIds) => {
          const map = new Map<string, number>();
          sortedIds.forEach((id, idx) => map.set(id, idx + 1));
          setAppliedSequenceMap(map);
          setActiveTab("todo");
        }}
      />

      {/* Quick Location & GPS Pin Modal */}
      <SiteInspectionLocationModal
        isOpen={Boolean(locationModalInspection)}
        inspection={locationModalInspection}
        onClose={() => setLocationModalInspection(null)}
        onSaved={() => queryClient.invalidateQueries({ queryKey: ["site-inspections"] })}
      />
    </div>
  );
}
