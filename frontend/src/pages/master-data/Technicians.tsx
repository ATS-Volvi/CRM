import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Users,
  Plus,
  Search,
  Edit2,
  X,
  CheckCircle2,
  AlertCircle,
  MapPin,
  Award,
  Phone,
  Mail,
  Star,
  Loader2,
  Wrench,
  Building2,
  ShieldCheck,
} from "lucide-react";
import { MasterDataNav } from "../../components/MasterDataNav";
import { apiClient } from "../../lib/apiClient";
import { useAuth } from "../../context/AuthContext";

interface ServiceResourceItem {
  id: string;
  name: string;
  resourceType: string;
  userId?: string | null;
  description?: string | null;
  isActive: boolean;
  location?: string | null;
  territory?: string | null;
  coverageLocations?: string[];
  skills?: string[];
  certifications?: string[];
  experienceYearsWithCompany?: number;
  previousExperience?: string | null;
  attendanceStatus?: "On Duty" | "On Leave" | "Off Shift" | string;
  email?: string | null;
  phone?: string | null;
  averageRating?: number | null;
  feedbackCount?: number;
}

const ADMIN_ROLES = ["admin", "director", "sales_director", "sales_manager", "manager"];
const FIELD_USER_ROLES = ["site_manager", "ops_manager", "hse_officer", "technician", "field_engineer", "inspector"];

const EMPTY_FORM = {
  sourceType: "internal" as "internal" | "external",
  userId: "",
  name: "",
  phone: "",
  email: "",
  vendorCompany: "",
  territory: "",
  coverageLocations: [] as string[],
  skills: "",
  certifications: "",
  experienceYearsWithCompany: 0,
  previousExperience: "",
  attendanceStatus: "On Duty",
  resourceType: "Technician",
  isActive: true,
  description: "",
};

const ATTENDANCE_STYLE: Record<string, { badge: string; dot: string }> = {
  "On Duty": {
    badge: "bg-[var(--crm-chip-light,#DAF1DE)] text-[var(--crm-primary,#235347)] border-[var(--crm-card-border,#DCECE0)]",
    dot: "bg-emerald-500",
  },
  "On Leave": {
    badge: "bg-amber-50 text-amber-800 border-amber-200",
    dot: "bg-amber-500",
  },
  "Off Shift": {
    badge: "bg-slate-100 text-slate-600 border-slate-200",
    dot: "bg-slate-400",
  },
};

function getInitials(name: string): string {
  const parts = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "T";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function Technicians() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const canManage = ADMIN_ROLES.includes(String(user?.role || "").toLowerCase());

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "On Duty" | "On Leave" | "Off Shift">("ALL");
  const [sourceFilter, setSourceFilter] = useState<"ALL" | "internal" | "external">("ALL");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editing, setEditing] = useState<ServiceResourceItem | null>(null);
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [userTerritoryFilter, setUserTerritoryFilter] = useState("ALL");
  const [userRoleScope, setUserRoleScope] = useState<"field" | "all">("field");
  const [toast, setToast] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  const showToast = (type: "ok" | "err", msg: string) => {
    setToast({ type, msg });
    setTimeout(() => setToast(null), 4000);
  };

  const { data: resources = [], isLoading } = useQuery<ServiceResourceItem[]>({
    queryKey: ["service-resources"],
    queryFn: async () => {
      const res = await apiClient.get<ServiceResourceItem[]>("/api/v1/service-resources");
      return Array.isArray(res) ? res : [];
    },
  });

  const { data: availableUsers = [] } = useQuery<any[]>({
    queryKey: ["service-resources-available-users"],
    queryFn: async () => {
      const res = await apiClient.get<any[]>("/api/v1/service-resources/available-users");
      return Array.isArray(res) ? res : [];
    },
    enabled: isModalOpen && !editing,
  });

  // Actual CRM Operations Bases (SiteBases)
  const { data: inspectionMaster } = useQuery<any>({
    queryKey: ["site-inspections-master"],
    queryFn: async () => {
      return apiClient.get<any>("/api/v1/site-inspections/master");
    },
    enabled: isModalOpen,
  });

  // Actual Master Data Site Locations (ProjectSiteLocations)
  const { data: masterLocationsData } = useQuery<any>({
    queryKey: ["master-data-locations-lookup"],
    queryFn: async () => {
      const res = await apiClient.get<any>("/api/v1/master-data/locations");
      return res;
    },
    enabled: isModalOpen,
  });

  const realBases: Array<{ label: string; region?: string }> = useMemo(() => {
    const list = Array.isArray(inspectionMaster?.bases) ? inspectionMaster.bases : [];
    return list
      .filter((b: any) => b?.isActive !== false && b?.name)
      .map((b: any) => ({
        label: String(b.name).trim(),
        region: b.region ? String(b.region).trim() : undefined,
      }));
  }, [inspectionMaster]);

  const realSiteLocations: Array<{ label: string; region?: string }> = useMemo(() => {
    const raw = Array.isArray(masterLocationsData)
      ? masterLocationsData
      : Array.isArray(masterLocationsData?.data)
      ? masterLocationsData.data
      : Array.isArray(masterLocationsData?.locations)
      ? masterLocationsData.locations
      : [];
    const seen = new Set<string>(realBases.map((b) => b.label.toLowerCase()));
    const out: Array<{ label: string; region?: string }> = [];
    raw.forEach((loc: any) => {
      if (loc?.isActive === false) return;
      const name = String(loc?.name || "").trim();
      if (!name || seen.has(name.toLowerCase())) return;
      seen.add(name.toLowerCase());
      out.push({ label: name, region: loc?.region ? String(loc.region).trim() : undefined });
    });
    return out.sort((a, b) => a.label.localeCompare(b.label));
  }, [masterLocationsData, realBases]);

  const filteredAvailableUsers = useMemo(() => {
    const locQuery = userTerritoryFilter !== "ALL" ? userTerritoryFilter.toLowerCase() : "";
    const locToken = locQuery.replace(/operations base|base|hub|industrial city/gi, "").trim();
    return availableUsers.filter((u: any) => {
      if (userRoleScope === "field") {
        const r = String(u?.role || "").toLowerCase();
        if (!FIELD_USER_ROLES.includes(r)) return false;
      }
      if (locQuery) {
        const userTerr = String(u?.territory || "").toLowerCase().trim();
        if (!userTerr) return false;
        const matched =
          userTerr.includes(locQuery) ||
          locQuery.includes(userTerr) ||
          (locToken.length >= 3 && userTerr.includes(locToken));
        if (!matched) return false;
      }
      return true;
    });
  }, [availableUsers, userRoleScope, userTerritoryFilter]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return resources.filter((r) => {
      const matchesStatus = statusFilter === "ALL" || (r.attendanceStatus || "On Duty") === statusFilter;
      const matchesSource =
        sourceFilter === "ALL" ||
        (sourceFilter === "internal" ? Boolean(r.userId) : !r.userId);
      const matchesSearch =
        !q ||
        r.name.toLowerCase().includes(q) ||
        (r.territory || "").toLowerCase().includes(q) ||
        (r.email || "").toLowerCase().includes(q) ||
        (r.coverageLocations || []).some((c) => c.toLowerCase().includes(q)) ||
        (r.skills || []).some((s) => s.toLowerCase().includes(q));
      return matchesStatus && matchesSource && matchesSearch;
    });
  }, [resources, search, statusFilter, sourceFilter]);

  const counts = useMemo(() => {
    return {
      total: resources.length,
      onDuty: resources.filter((r) => r.isActive && (r.attendanceStatus || "On Duty") === "On Duty").length,
      onLeave: resources.filter((r) => r.attendanceStatus === "On Leave").length,
      inactive: resources.filter((r) => !r.isActive).length,
    };
  }, [resources]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      const isExternal = formData.sourceType === "external";
      const payload: Record<string, any> = {
        territory: formData.territory,
        coverageLocations: formData.coverageLocations,
        attendanceStatus: formData.attendanceStatus,
        resourceType: isExternal ? "Contractor" : formData.resourceType || "Technician",
        isActive: formData.isActive,
        description: formData.description,
        previousExperience: isExternal
          ? formData.vendorCompany.trim() || formData.previousExperience || null
          : formData.previousExperience || null,
        skills: formData.skills
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        certifications: formData.certifications
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        experienceYearsWithCompany: Number(formData.experienceYearsWithCompany) || 0,
      };
      if (isExternal) {
        payload.userId = null;
        payload.name = formData.name.trim();
        payload.phone = formData.phone.trim() || null;
        payload.email = formData.email.trim() || null;
      } else if (!editing) {
        payload.userId = formData.userId;
      }
      if (editing) {
        return apiClient.put(`/api/v1/service-resources/${editing.id}`, payload);
      }
      return apiClient.post("/api/v1/service-resources", payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["service-resources"] });
      queryClient.invalidateQueries({ queryKey: ["service-resources-available-users"] });
      setIsModalOpen(false);
      setEditing(null);
      setFormData(EMPTY_FORM);
      showToast("ok", editing ? "Technician updated successfully." : "Technician added successfully.");
    },
    onError: (err: any) => {
      showToast("err", err?.response?.data?.message || err?.message || "Failed to save technician.");
    },
  });

  const openCreate = () => {
    setEditing(null);
    setFormData(EMPTY_FORM);
    setUserTerritoryFilter("ALL");
    setUserRoleScope("field");
    setIsModalOpen(true);
  };

  const openEdit = (item: ServiceResourceItem) => {
    setEditing(item);
    const isExternal = !item.userId;
    setFormData({
      sourceType: isExternal ? "external" : "internal",
      userId: item.userId || "",
      name: item.name || "",
      phone: item.phone || "",
      email: item.email || "",
      vendorCompany: isExternal ? item.previousExperience || "" : "",
      territory: item.territory || item.location || "",
      coverageLocations: Array.isArray(item.coverageLocations) ? item.coverageLocations : [],
      skills: (item.skills || []).join(", "),
      certifications: (item.certifications || []).join(", "),
      experienceYearsWithCompany: item.experienceYearsWithCompany || 0,
      previousExperience: item.previousExperience || "",
      attendanceStatus: item.attendanceStatus || "On Duty",
      resourceType: item.resourceType || (isExternal ? "Contractor" : "Technician"),
      isActive: item.isActive,
      description: item.description || "",
    });
    setIsModalOpen(true);
  };

  return (
    <div className="w-full px-6 md:px-8 py-6 min-h-screen bg-[var(--crm-bg-page,#FFFFFF)] font-sans zen-subtle-glow">
      <MasterDataNav />

      {toast && (
        <div
          className={`mb-4 px-4 py-2.5 rounded-xl border text-xs font-medium flex items-center gap-2 shadow-xs ${
            toast.type === "ok"
              ? "bg-[var(--crm-primary-soft,#EDF8EF)] border-[var(--crm-card-border,#DCECE0)] text-[var(--crm-primary,#235347)]"
              : "bg-rose-50 border-rose-200 text-rose-800"
          }`}
        >
          {toast.type === "ok" ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
          <span>{toast.msg}</span>
        </div>
      )}

      {/* Page Header Card — matches Master Data siblings */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[var(--crm-chip-light,#DAF1DE)] text-[var(--crm-primary,#235347)] flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
                Technicians
              </h1>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-[var(--crm-chip-light,#DAF1DE)] text-[var(--crm-primary,#235347)]">
                Field Workforce
              </span>
            </div>
            <p className="text-xs text-[var(--crm-text-muted,#5C746C)] mt-0.5">
              Manage in-house staff and 3rd-party contractors, home bases, coverage zones, and dispatch readiness.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Link
            to="/field-service"
            className="enterprise-btn-outline whitespace-nowrap py-2 px-3.5 rounded-xl bg-white border-[var(--crm-card-border,#DCECE0)] text-[var(--crm-text-heading,#051F20)] hover:bg-[var(--crm-primary-soft,#EDF8EF)]"
          >
            <Wrench className="w-3.5 h-3.5 text-[var(--crm-primary,#235347)]" />
            <span>Work Orders</span>
          </Link>
          {canManage && (
            <button
              type="button"
              onClick={openCreate}
              className="enterprise-btn-primary whitespace-nowrap py-2 px-4 rounded-xl cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Technician</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Cards — Pre-Sales Leads colored bottom-accent border style */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
        <div className="bg-white rounded-2xl border border-slate-200/80 border-b-[3px] border-b-emerald-500 px-5 py-4 shadow-[0_2px_10px_-6px_rgba(15,23,42,0.08)]">
          <div className="text-xs font-semibold text-slate-600">Total Technicians</div>
          <div className="flex items-baseline gap-1.5 mt-2">
            <span className="text-2xl font-bold tracking-tight text-[var(--crm-text-heading,#051F20)] tabular-nums">
              {counts.total}
            </span>
            <span className="text-xs font-medium text-slate-400">total</span>
          </div>
          <div className="text-[11px] text-slate-400 mt-1.5">Registered workforce</div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 border-b-[3px] border-b-blue-500 px-5 py-4 shadow-[0_2px_10px_-6px_rgba(15,23,42,0.08)]">
          <div className="text-xs font-semibold text-slate-600">On Duty</div>
          <div className="flex items-baseline gap-1.5 mt-2">
            <span className="text-2xl font-bold tracking-tight text-[var(--crm-text-heading,#051F20)] tabular-nums">
              {counts.onDuty}
            </span>
            <span className="text-xs font-medium text-slate-400">ready</span>
          </div>
          <div className="text-[11px] text-slate-400 mt-1.5">Available for dispatch</div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 border-b-[3px] border-b-amber-400 px-5 py-4 shadow-[0_2px_10px_-6px_rgba(15,23,42,0.08)]">
          <div className="text-xs font-semibold text-slate-600">On Leave</div>
          <div className="flex items-baseline gap-1.5 mt-2">
            <span className="text-2xl font-bold tracking-tight text-[var(--crm-text-heading,#051F20)] tabular-nums">
              {counts.onLeave}
            </span>
            <span className="text-xs font-medium text-slate-400">away</span>
          </div>
          <div className="text-[11px] text-slate-400 mt-1.5">Temporarily unavailable</div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 border-b-[3px] border-b-slate-400 px-5 py-4 shadow-[0_2px_10px_-6px_rgba(15,23,42,0.08)]">
          <div className="text-xs font-semibold text-slate-600">Inactive</div>
          <div className="flex items-baseline gap-1.5 mt-2">
            <span className="text-2xl font-bold tracking-tight text-[var(--crm-text-heading,#051F20)] tabular-nums">
              {counts.inactive}
            </span>
            <span className="text-xs font-medium text-slate-400">paused</span>
          </div>
          <div className="text-[11px] text-slate-400 mt-1.5">Paused from dispatch</div>
        </div>
      </div>

      {/* 2-Row Filter Card — matches Pre-Sales Leads pill bar */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_2px_10px_-6px_rgba(15,23,42,0.08)] p-3.5 mb-5 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="inline-flex flex-wrap items-center gap-1 bg-slate-50/90 p-1 rounded-full border border-slate-200/70">
            {[
              { id: "ALL" as const, label: "All Technicians", dot: "bg-emerald-500", showCount: true },
              { id: "On Duty" as const, label: "On Duty", dot: "bg-blue-600" },
              { id: "On Leave" as const, label: "On Leave", dot: "bg-amber-500" },
              { id: "Off Shift" as const, label: "Off Shift", dot: "bg-slate-400" },
            ].map((tab) => {
              const active = statusFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                    active
                      ? "bg-white text-[var(--crm-text-heading,#051F20)] shadow-xs border border-slate-200/80"
                      : "text-slate-600 hover:text-slate-900 border border-transparent"
                  }`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${tab.dot}`} />
                  <span>{tab.label}</span>
                  {tab.showCount && (
                    <span className="ml-0.5 px-1.5 rounded-full bg-slate-100 text-[10px] font-bold text-slate-600 tabular-nums">
                      {counts.total}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="relative w-full lg:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, base, coverage zone, skill..."
              className="enterprise-input !pl-10 !rounded-full w-full bg-slate-50/60 focus:bg-white"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mr-1">
              Type:
            </span>
            {[
              { id: "ALL" as const, label: "All", count: resources.length },
              { id: "internal" as const, label: "In-House", count: resources.filter((r) => Boolean(r.userId)).length },
              { id: "external" as const, label: "3rd-Party", count: resources.filter((r) => !r.userId).length },
            ].map((chip) => {
              const active = sourceFilter === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setSourceFilter(chip.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border transition-all whitespace-nowrap cursor-pointer ${
                    active
                      ? "bg-[#0B2B26] text-white border-[#0B2B26] shadow-2xs"
                      : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  <span>{chip.label}</span>
                  <span
                    className={`px-1.5 rounded-full text-[10px] font-bold tabular-nums ${
                      active ? "bg-white/20 text-white" : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    {chip.count}
                  </span>
                </button>
              );
            })}
          </div>
          <span className="text-[11px] text-slate-400 tabular-nums">
            Showing <strong className="text-slate-700">{filtered.length}</strong> of {resources.length}
          </span>
        </div>
      </div>

      {/* Main Table Card — matches CRM Quotes / Leads table parity */}
      <div className="crm-table-card">

        {/* Table Body */}
        {isLoading ? (
          <div className="py-14 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-[var(--crm-primary,#235347)]" />
            Loading technicians...
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-14 px-6 text-center">
            <div className="w-12 h-12 rounded-2xl bg-[var(--crm-primary-soft,#EDF8EF)] text-[var(--crm-primary,#235347)] flex items-center justify-center mx-auto mb-3">
              <Users className="w-6 h-6" />
            </div>
            <p className="text-sm font-semibold text-[var(--crm-text-heading,#051F20)]">
              {resources.length === 0 ? "No technicians registered yet" : "No technicians match your filters"}
            </p>
            <p className="text-xs text-[var(--crm-text-muted,#5C746C)] mt-1 max-w-md mx-auto">
              {resources.length === 0
                ? "Add an in-house team member or a 3rd-party contractor to enable Work Order dispatch, smart recommendations, and check-in tracking."
                : "Try adjusting your search term or switching the status filter back to All."}
            </p>
            {resources.length === 0 && canManage && (
              <div className="flex items-center justify-center gap-2.5 mt-4">
                <button
                  type="button"
                  onClick={openCreate}
                  className="enterprise-btn-primary py-2 px-4 rounded-xl cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add First Technician</span>
                </button>
                <Link
                  to="/salespersons"
                  className="enterprise-btn-outline py-2 px-3.5 rounded-xl bg-white"
                >
                  Open Business Users
                </Link>
              </div>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="enterprise-table">
              <thead>
                <tr className="crm-table-head-row">
                  <th className="crm-th min-w-[230px]">Technician</th>
                  <th className="crm-th min-w-[260px]">Home Base &amp; Coverage</th>
                  <th className="crm-th whitespace-nowrap">Status</th>
                  <th className="crm-th min-w-[180px]">Skills &amp; Certs</th>
                  <th className="crm-th whitespace-nowrap">Rating</th>
                  <th className="crm-th text-right whitespace-nowrap">Action</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((item) => {
                  const isExternal = !item.userId;
                  const attKey = item.attendanceStatus || "On Duty";
                  const att = ATTENDANCE_STYLE[attKey] || ATTENDANCE_STYLE["On Duty"];
                  const zones = Array.isArray(item.coverageLocations) ? item.coverageLocations : [];
                  const skills = Array.isArray(item.skills) ? item.skills : [];
                  const certs = Array.isArray(item.certifications) ? item.certifications : [];

                  return (
                    <tr key={item.id} className="transition-colors">
                      {/* Technician Identity */}
                      <td>
                        <div className="flex items-start gap-3">
                          <div
                            className={`w-9 h-9 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 ${
                              isExternal
                                ? "bg-indigo-50 text-indigo-700 border border-indigo-200/80"
                                : "bg-[var(--crm-chip-light,#DAF1DE)] text-[var(--crm-primary,#235347)] border border-[var(--crm-card-border,#DCECE0)]"
                            }`}
                          >
                            {getInitials(item.name)}
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-[13px] font-semibold text-[var(--crm-text-heading,#051F20)]">
                                {item.name}
                              </span>
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border whitespace-nowrap ${
                                  isExternal
                                    ? "bg-indigo-50 text-indigo-700 border-indigo-200/80"
                                    : "bg-[var(--crm-primary-soft,#EDF8EF)] text-[var(--crm-primary,#235347)] border-[var(--crm-card-border,#DCECE0)]"
                                }`}
                              >
                                {isExternal ? "3rd-Party" : "In-House"}
                              </span>
                              {!item.isActive && (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-500 border border-slate-200 whitespace-nowrap">
                                  Inactive
                                </span>
                              )}
                            </div>
                            {isExternal && item.previousExperience && (
                              <div className="inline-flex items-center gap-1 text-[11px] text-indigo-700 font-medium mt-0.5">
                                <Building2 className="w-3 h-3 shrink-0" />
                                <span className="truncate">{item.previousExperience}</span>
                              </div>
                            )}
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[var(--crm-text-muted,#5C746C)] mt-0.5">
                              {item.email && (
                                <span className="inline-flex items-center gap-1">
                                  <Mail className="w-3 h-3 text-slate-400 shrink-0" />
                                  {item.email}
                                </span>
                              )}
                              {item.phone && (
                                <span className="inline-flex items-center gap-1">
                                  <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                                  {item.phone}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Home Base & Coverage Zones */}
                      <td>
                        <div className="space-y-1.5">
                          {item.territory || item.location ? (
                            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--crm-text-heading,#051F20)]">
                              <MapPin className="w-3.5 h-3.5 text-[var(--crm-primary,#235347)] shrink-0" />
                              <span>{item.territory || item.location}</span>
                            </div>
                          ) : (
                            <span className="text-slate-400 text-xs">No base set</span>
                          )}
                          {zones.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {zones.map((z) => (
                                <span
                                  key={z}
                                  className="inline-flex items-center px-2 py-0.5 rounded-full bg-[var(--crm-primary-soft,#EDF8EF)] border border-[var(--crm-card-border,#DCECE0)] text-[var(--crm-primary,#235347)] text-[10px] font-medium whitespace-nowrap"
                                >
                                  + {z}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </td>

                      {/* Duty Status — guaranteed single-line pill */}
                      <td className="whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-semibold whitespace-nowrap ${att.badge}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${att.dot}`} />
                          {attKey}
                        </span>
                      </td>

                      {/* Skills & Certifications */}
                      <td>
                        {skills.length === 0 && certs.length === 0 ? (
                          <span className="text-slate-400 text-xs">—</span>
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            {skills.map((s) => (
                              <span
                                key={s}
                                className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200/80 text-[11px] font-medium whitespace-nowrap"
                              >
                                {s}
                              </span>
                            ))}
                            {certs.map((c) => (
                              <span
                                key={c}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200/70 text-[11px] font-medium whitespace-nowrap"
                              >
                                <Award className="w-3 h-3 shrink-0" />
                                {c}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>

                      {/* Rating — single line */}
                      <td className="whitespace-nowrap">
                        {item.averageRating != null ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600 tabular-nums whitespace-nowrap">
                            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400 shrink-0" />
                            {Number(item.averageRating).toFixed(1)}
                            {item.feedbackCount ? (
                              <span className="text-slate-400 font-normal">({item.feedbackCount})</span>
                            ) : null}
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-400 whitespace-nowrap">No ratings</span>
                        )}
                      </td>

                      {/* Action */}
                      <td className="text-right whitespace-nowrap">
                        {canManage && (
                          <button
                            type="button"
                            onClick={() => openEdit(item)}
                            className="enterprise-btn-outline inline-flex py-1.5 px-3 rounded-lg bg-white text-slate-700 hover:bg-[var(--crm-primary-soft,#EDF8EF)] hover:text-[var(--crm-primary,#235347)] hover:border-[var(--crm-card-border,#DCECE0)] cursor-pointer"
                          >
                            <Edit2 className="w-3 h-3" />
                            <span>Edit</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Technician Modal — sticky header/footer, scrollable body */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#051F20]/45 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="w-full max-w-xl max-h-[90vh] flex flex-col rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-[var(--crm-primary-soft,#EDF8EF)]/60 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[var(--crm-chip-light,#DAF1DE)] text-[var(--crm-primary,#235347)] flex items-center justify-center shrink-0">
                  <Users className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[var(--crm-text-heading,#051F20)]">
                    {editing ? `Edit Technician — ${editing.name}` : "Add Technician"}
                  </h3>
                  <p className="text-[11px] text-[var(--crm-text-muted,#5C746C)]">
                    {editing
                      ? "Update base, coverage zones, skills, and availability."
                      : "Register an in-house CRM user or an external contractor."}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-white transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Scrollable Body */}
            <div className="p-5 space-y-4 overflow-y-auto text-xs flex-1">
              {/* Toggle: In-House vs 3rd-Party Contractor */}
              {!editing && (
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[var(--crm-primary-soft,#EDF8EF)] border border-[var(--crm-card-border,#DCECE0)]">
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, sourceType: "internal" })}
                    className={`py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                      formData.sourceType === "internal"
                        ? "bg-white text-[var(--crm-primary,#235347)] shadow-xs"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    In-House (CRM User)
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, sourceType: "external", userId: "" })}
                    className={`py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                      formData.sourceType === "external"
                        ? "bg-white text-indigo-700 shadow-xs"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    <Building2 className="w-3.5 h-3.5" />
                    3rd-Party / External
                  </button>
                </div>
              )}

              {/* In-House User Picker */}
              {formData.sourceType === "internal" && !editing && (
                <div className="space-y-3 p-3.5 rounded-xl bg-slate-50/70 border border-slate-200/80">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Filter by Location
                      </label>
                      <select
                        value={userTerritoryFilter}
                        onChange={(e) => {
                          const next = e.target.value;
                          setUserTerritoryFilter(next);
                          if (next !== "ALL") {
                            setFormData((prev) => ({ ...prev, territory: next, userId: "" }));
                          }
                        }}
                        className="enterprise-input w-full py-1.5"
                      >
                        <option value="ALL">All Locations</option>
                        {realBases.length > 0 && (
                          <optgroup label="Operations Bases">
                            {realBases.map((b) => (
                              <option key={`base-${b.label}`} value={b.label}>
                                {b.label}
                              </option>
                            ))}
                          </optgroup>
                        )}
                        {realSiteLocations.length > 0 && (
                          <optgroup label="Site Locations">
                            {realSiteLocations.map((loc) => (
                              <option key={`loc-${loc.label}`} value={loc.label}>
                                {loc.label}
                              </option>
                            ))}
                          </optgroup>
                        )}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Role Filter
                      </label>
                      <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-slate-200/60 border border-slate-200">
                        <button
                          type="button"
                          onClick={() => setUserRoleScope("field")}
                          className={`py-1 rounded-md text-[11px] font-semibold cursor-pointer transition-all ${
                            userRoleScope === "field"
                              ? "bg-white text-[var(--crm-primary,#235347)] shadow-xs"
                              : "text-slate-500 hover:text-slate-800"
                          }`}
                        >
                          Field Roles
                        </button>
                        <button
                          type="button"
                          onClick={() => setUserRoleScope("all")}
                          className={`py-1 rounded-md text-[11px] font-semibold cursor-pointer transition-all ${
                            userRoleScope === "all"
                              ? "bg-white text-[var(--crm-primary,#235347)] shadow-xs"
                              : "text-slate-500 hover:text-slate-800"
                          }`}
                        >
                          All Users
                        </button>
                      </div>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[11px] font-semibold text-slate-700">
                        Link Business User *
                      </label>
                      <span className="text-[10px] font-medium text-slate-400">
                        {filteredAvailableUsers.length} shown
                      </span>
                    </div>
                    <select
                      value={formData.userId}
                      onChange={(e) => {
                        const selectedId = e.target.value;
                        const matched = availableUsers.find((u: any) => u.id === selectedId);
                        setFormData((prev) => ({
                          ...prev,
                          userId: selectedId,
                          territory: prev.territory || matched?.territory || "",
                        }));
                      }}
                      className="enterprise-input w-full"
                    >
                      <option value="">-- Select a user --</option>
                      {filteredAvailableUsers.map((u: any) => (
                        <option key={u.id} value={u.id}>
                          {u.name} — {u.role}
                          {u.territory ? ` (${u.territory})` : ""}
                        </option>
                      ))}
                    </select>
                    {filteredAvailableUsers.length === 0 && (
                      <p className="text-[11px] text-amber-700 mt-1.5">
                        {availableUsers.length === 0 ? (
                          <>
                            No available users left. Add a user in{" "}
                            <Link to="/salespersons" className="underline font-semibold">
                              Business Users
                            </Link>{" "}
                            or switch to <strong>3rd-Party / External</strong> above.
                          </>
                        ) : (
                          <>
                            No users match this filter.{" "}
                            <button
                              type="button"
                              onClick={() => {
                                setUserRoleScope("all");
                                setUserTerritoryFilter("ALL");
                              }}
                              className="underline font-semibold cursor-pointer"
                            >
                              Show all users &amp; locations
                            </button>
                          </>
                        )}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* 3rd-Party Contractor Details */}
              {formData.sourceType === "external" && (
                <div className="space-y-3 p-3.5 rounded-xl bg-indigo-50/50 border border-indigo-200/70">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Full Name *
                      </label>
                      <input
                        type="text"
                        value={formData.name}
                        onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                        placeholder="e.g. Tariq Al-Harbi"
                        className="enterprise-input w-full"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Vendor / Company
                      </label>
                      <input
                        type="text"
                        value={formData.vendorCompany}
                        onChange={(e) => setFormData({ ...formData, vendorCompany: e.target.value })}
                        placeholder="e.g. Gulf Maintenance LLC"
                        className="enterprise-input w-full"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">Phone</label>
                      <input
                        type="tel"
                        value={formData.phone}
                        onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                        placeholder="+966 5X XXX XXXX"
                        className="enterprise-input w-full"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Email (optional)
                      </label>
                      <input
                        type="email"
                        value={formData.email}
                        onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                        placeholder="contractor@vendor.com"
                        className="enterprise-input w-full"
                      />
                    </div>
                  </div>
                  <p className="text-[11px] text-indigo-700 font-medium">
                    No CRM login required — managers dispatch and check in/out on their behalf.
                  </p>
                </div>
              )}

              {/* Base & Duty Status */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">Home Base</label>
                  <input
                    type="text"
                    list="crm-actual-locations-list"
                    value={formData.territory}
                    onChange={(e) => setFormData({ ...formData, territory: e.target.value })}
                    placeholder="Primary depot / base"
                    className="enterprise-input w-full"
                  />
                  <datalist id="crm-actual-locations-list">
                    {realBases.map((b) => (
                      <option key={`dl-base-${b.label}`} value={b.label} />
                    ))}
                    {realSiteLocations.map((loc) => (
                      <option key={`dl-loc-${loc.label}`} value={loc.label} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">Duty Status</label>
                  <select
                    value={formData.attendanceStatus}
                    onChange={(e) => setFormData({ ...formData, attendanceStatus: e.target.value })}
                    className="enterprise-input w-full"
                  >
                    <option value="On Duty">On Duty</option>
                    <option value="On Leave">On Leave</option>
                    <option value="Off Shift">Off Shift</option>
                  </select>
                </div>
              </div>

              {/* Coverage Zones */}
              {(realBases.length > 0 || realSiteLocations.length > 0) && (
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-semibold text-slate-700">
                      Coverage Zones
                    </label>
                    <span className="text-[10px] text-slate-400">
                      Optional secondary areas this tech can visit
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto p-2.5 rounded-xl border border-[var(--crm-card-border,#DCECE0)] bg-[var(--crm-primary-soft,#EDF8EF)]/40">
                    {[...realBases, ...realSiteLocations]
                      .filter((loc) => loc.label !== formData.territory)
                      .map((loc) => {
                        const selected = formData.coverageLocations.includes(loc.label);
                        return (
                          <button
                            key={`cz-${loc.label}`}
                            type="button"
                            onClick={() => {
                              setFormData((prev) => ({
                                ...prev,
                                coverageLocations: selected
                                  ? prev.coverageLocations.filter((c) => c !== loc.label)
                                  : [...prev.coverageLocations, loc.label],
                              }));
                            }}
                            className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition-all whitespace-nowrap cursor-pointer ${
                              selected
                                ? "bg-[var(--crm-primary,#235347)] text-white border-[var(--crm-primary,#235347)] shadow-xs"
                                : "bg-white text-slate-600 border-slate-200 hover:border-[var(--crm-primary,#235347)]/40 hover:text-[var(--crm-primary,#235347)]"
                            }`}
                          >
                            {selected ? "✓ " : "+ "}
                            {loc.label}
                          </button>
                        );
                      })}
                  </div>
                </div>
              )}

              {/* Skills & Certifications */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Skills (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={formData.skills}
                    onChange={(e) => setFormData({ ...formData, skills: e.target.value })}
                    placeholder="e.g. Installation, Repair, Hazmat"
                    className="enterprise-input w-full"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Certifications (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={formData.certifications}
                    onChange={(e) => setFormData({ ...formData, certifications: e.target.value })}
                    placeholder="e.g. ARAMCO, H2S, Confined Space"
                    className="enterprise-input w-full"
                  />
                </div>
              </div>

              {/* Experience & Active */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Years Experience
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={formData.experienceYearsWithCompany}
                    onChange={(e) =>
                      setFormData({ ...formData, experienceYearsWithCompany: Number(e.target.value) || 0 })
                    }
                    className="enterprise-input w-full tabular-nums"
                  />
                </div>
                <div className="flex items-end pb-2">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={formData.isActive}
                      onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
                      className="rounded border-slate-300 text-[var(--crm-primary,#235347)] focus:ring-[var(--crm-primary,#235347)]"
                    />
                    Active for dispatch
                  </label>
                </div>
              </div>

              {/* Notes */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="Vehicle assignment, shift notes, specialties..."
                  className="enterprise-input w-full"
                />
              </div>
            </div>

            {/* Modal Sticky Footer */}
            <div className="px-5 py-3.5 border-t border-slate-100 bg-slate-50/60 flex justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="enterprise-btn-outline bg-white py-2 px-4 rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  (formData.sourceType === "internal" && !editing && !formData.userId) ||
                  (formData.sourceType === "external" && !formData.name.trim()) ||
                  saveMutation.isPending
                }
                onClick={() => saveMutation.mutate()}
                className="enterprise-btn-primary py-2 px-4 rounded-xl disabled:opacity-50 cursor-pointer"
              >
                {saveMutation.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{editing ? "Save Changes" : "Add Technician"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
