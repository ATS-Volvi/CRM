import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Megaphone,
  Search,
  Users,
  Sparkles,
  X
} from "lucide-react";
import { attributionApi } from "../api/marketing";
import { CampaignPerformance, SourcePerformance } from "../types/marketing";

const STATUS_OPTIONS = [
  { value: "", label: "All Statuses" },
  { value: "DRAFT", label: "Draft" },
  { value: "ACTIVE", label: "Active" },
  { value: "PAUSED", label: "Paused" },
  { value: "COMPLETED", label: "Completed" },
  { value: "CANCELLED", label: "Cancelled" }
];

const STATUS_BADGE_STYLES: Record<string, { label: string; className: string }> = {
  ACTIVE: {
    label: "Active",
    className: "bg-emerald-50 text-emerald-700 border-emerald-200/80"
  },
  PAUSED: {
    label: "Paused",
    className: "bg-amber-50 text-amber-700 border-amber-200/80"
  },
  COMPLETED: {
    label: "Completed",
    className: "bg-blue-50 text-blue-700 border-blue-200/80"
  },
  CANCELLED: {
    label: "Cancelled",
    className: "bg-rose-50 text-rose-700 border-rose-200/80"
  },
  DRAFT: {
    label: "Draft",
    className: "bg-slate-100 text-slate-700 border-slate-200/80"
  }
};

function getStatusBadge(status?: string) {
  const key = (status || "DRAFT").toUpperCase();
  return (
    STATUS_BADGE_STYLES[key] || {
      label: key.charAt(0) + key.slice(1).toLowerCase(),
      className: STATUS_BADGE_STYLES.DRAFT.className
    }
  );
}

export default function Campaigns() {
  const [activeTab, setActiveTab] = useState<"campaigns" | "sources">("campaigns");
  const [search, setSearch] = useState("");
  const [channelFilter, setChannelFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  // Fetch all campaigns performance
  const { data: campaignsData, isLoading: loadingCampaigns } = useQuery({
    queryKey: ["campaigns-analytics"],
    queryFn: async () => {
      const res = await attributionApi.getCampaignsAnalytics();
      return res.data || [];
    }
  });

  // Fetch lead source & channel analytics
  const { data: sourceData, isLoading: loadingSources } = useQuery<SourcePerformance>({
    queryKey: ["source-analytics"],
    queryFn: async () => {
      const res = await attributionApi.getLeadSourceAnalytics();
      return res;
    }
  });

  const allCampaigns: CampaignPerformance[] = Array.isArray(campaignsData) ? campaignsData : [];

  const filterChannelOptions = useMemo(() => {
    return Array.from(
      new Set(allCampaigns.map((row) => row.campaign?.channel).filter(Boolean) as string[])
    );
  }, [allCampaigns]);

  const campaigns = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allCampaigns.filter((row) => {
      const c = row.campaign;
      if (!c) return false;
      if (channelFilter && c.channel !== channelFilter) return false;
      if (statusFilter && (c.status || "").toUpperCase() !== statusFilter) return false;
      if (q) {
        const hay = `${c.name || ""} ${c.code || ""} ${c.channel || ""} ${c.platform || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allCampaigns, search, channelFilter, statusFilter]);

  const hasActiveFilters = Boolean(search.trim() || channelFilter || statusFilter);

  const filteredChannels = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (sourceData?.byChannel || []).filter((ch) =>
      !q ? true : (ch.channel || "").toLowerCase().includes(q)
    );
  }, [sourceData, search]);

  const filteredSourceTypes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (sourceData?.bySourceType || []).filter((st) =>
      !q ? true : (st.sourceType || "").toLowerCase().includes(q)
    );
  }, [sourceData, search]);

  const totalLeads = campaigns.reduce((sum, c) => sum + (c.metrics?.totalLeads || 0), 0);
  const totalWonRevenue = campaigns.reduce((sum, c) => sum + (c.metrics?.totalRevenue || 0), 0);
  const totalSpend = campaigns.reduce((sum, c) => sum + (c.campaign?.actualSpend || 0), 0);
  const overallRoas = totalSpend > 0 ? (totalWonRevenue / totalSpend).toFixed(2) : null;

  return (
    <div className="min-h-full bg-[#F4F6FA]">
      {/* ── DARK INDIGO HERO HEADER & INTEGRATED KPI STRIP ── */}
      <div className="bg-[#1E266D] text-white border-b border-indigo-950/40">
        <div className="max-w-7xl mx-auto px-6 md:px-8 pt-6 pb-6 space-y-5">
          <div>
            <h1 className="text-xl md:text-2xl font-bold text-white tracking-tight">
              Campaigns & Marketing ROAS
            </h1>
            <p className="text-xs text-indigo-100/80 mt-1">
              Measure full-funnel Marketing-to-Revenue performance, lead acquisition channels, and ROI.
            </p>
          </div>

          {/* Tab Controls */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={() => setActiveTab("campaigns")}
              className={`px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                activeTab === "campaigns"
                  ? "bg-[#141A4B] text-white border border-white/75 shadow-xs"
                  : "bg-white hover:bg-slate-100 text-slate-900 border border-transparent"
              }`}
            >
              Campaigns
            </button>
            <button
              onClick={() => setActiveTab("sources")}
              className={`px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                activeTab === "sources"
                  ? "bg-[#141A4B] text-white border border-white/75 shadow-xs"
                  : "bg-white hover:bg-slate-100 text-slate-900 border border-transparent"
              }`}
            >
              Source Dimensions
            </button>
          </div>

          {/* 4-Column KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-y-4 lg:gap-y-0 lg:divide-x lg:divide-white/15 pt-2">
            <div className="pr-4 lg:pr-6">
              <div className="text-[11px] font-medium text-indigo-100/80">
                Total inbound leads
              </div>
              <div className="text-2xl font-bold text-white mt-0.5 tabular-nums">
                {totalLeads}
              </div>
              <div className="text-[11px] text-indigo-100/75 mt-0.5">
                {hasActiveFilters ? "Filtered volume" : "Across all tracked campaigns"}
              </div>
            </div>

            <div className="lg:px-6">
              <div className="text-[11px] font-medium text-indigo-100/80">
                Total marketing spend
              </div>
              <div className="text-2xl font-bold text-white mt-0.5 tabular-nums">
                ₹{totalSpend.toLocaleString()}
              </div>
              <div className="text-[11px] text-indigo-100/75 mt-0.5">
                Actual media & campaign costs
              </div>
            </div>

            <div className="pr-4 lg:px-6">
              <div className="text-[11px] font-medium text-indigo-100/80">
                Won revenue attributed
              </div>
              <div className="text-2xl font-bold text-white mt-0.5 tabular-nums">
                ₹{totalWonRevenue.toLocaleString()}
              </div>
              <div className="text-[11px] text-indigo-100/75 mt-0.5">
                Closed orders from campaign leads
              </div>
            </div>

            <div className="lg:pl-6">
              <div className="text-[11px] font-medium text-indigo-100/80">
                Overall ROAS / return
              </div>
              <div className="text-2xl font-bold text-white mt-0.5 tabular-nums">
                {overallRoas ? `${overallRoas}x` : "—"}
              </div>
              <div className="text-[11px] text-indigo-100/75 mt-0.5">
                Revenue / Actual Media Spend
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── MAIN WORKSPACE CONTENT ── */}
      <div className="max-w-7xl mx-auto px-6 md:px-8 py-5 space-y-4">
        {/* Inline Filter & Search Bar */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Search Input */}
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              placeholder="Search name, code, channel"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-8 py-2 text-xs bg-white border border-slate-200 text-slate-900 placeholder-slate-400 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2F65F6]/20 focus:border-[#2F65F6] transition-all shadow-2xs"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 rounded cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Channel Dropdown Filter */}
          <div className="w-full sm:w-auto">
            <select
              value={channelFilter}
              onChange={(e) => setChannelFilter(e.target.value)}
              aria-label="Filter by channel"
              className="w-full sm:w-auto px-3 py-2 text-xs font-medium bg-white border border-slate-200 text-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2F65F6]/20 focus:border-[#2F65F6] cursor-pointer shadow-2xs"
            >
              <option value="">All Channels</option>
              {filterChannelOptions.map((ch) => (
                <option key={ch} value={ch}>
                  {ch}
                </option>
              ))}
            </select>
          </div>

          {/* Status Dropdown Filter */}
          <div className="w-full sm:w-auto">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by status"
              className="w-full sm:w-auto px-3 py-2 text-xs font-medium bg-white border border-slate-200 text-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2F65F6]/20 focus:border-[#2F65F6] cursor-pointer shadow-2xs"
            >
              {STATUS_OPTIONS.map((st) => (
                <option key={st.value} value={st.value}>
                  {st.label}
                </option>
              ))}
            </select>
          </div>

          <span className="text-xs text-slate-500 font-medium px-1">
            Showing <span className="font-semibold text-slate-700">{campaigns.length}</span> campaign{campaigns.length === 1 ? "" : "s"}
          </span>

          {/* Reset Filters */}
          {hasActiveFilters && (
            <button
              onClick={() => {
                setSearch("");
                setChannelFilter("");
                setStatusFilter("");
              }}
              className="px-2.5 py-1.5 text-xs text-rose-600 hover:bg-rose-50 rounded-lg transition-colors flex items-center gap-1 font-semibold cursor-pointer shrink-0"
            >
              <X className="w-3 h-3" />
              <span>Reset filters</span>
            </button>
          )}
        </div>

        {/* TAB 1: CAMPAIGNS CARD LIST */}
        {activeTab === "campaigns" && (
          <div className="space-y-3">
            {loadingCampaigns ? (
              <div className="bg-white rounded-xl border border-slate-200/90 py-10 text-center text-xs text-slate-400 shadow-2xs">
                Loading campaign performance data...
              </div>
            ) : campaigns.length === 0 ? (
              <div className="bg-white rounded-xl border border-slate-200/90 py-12 px-6 text-center text-slate-400 shadow-2xs">
                <Megaphone className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                <div className="font-semibold text-slate-700">
                  {hasActiveFilters
                    ? "No campaigns match your current filters"
                    : "No active marketing campaigns found."}
                </div>
              </div>
            ) : (
              campaigns.map((row) => {
                const c = row.campaign;
                const m = row.metrics;
                const statusBadge = getStatusBadge(c.status);

                return (
                  <div
                    key={c.id}
                    className="bg-white rounded-xl border border-slate-200/90 px-5 py-4 shadow-2xs hover:border-slate-300 transition-all"
                  >
                    {/* Card Top Header */}
                    <div className="flex items-start justify-between gap-4 pb-3 border-b border-slate-100">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-slate-900 truncate">
                            {c.name}
                          </span>
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${statusBadge.className}`}
                          >
                            {statusBadge.label}
                          </span>
                        </div>

                        <div className="text-xs text-slate-500 mt-0.5">
                          code: <span className="font-mono">{c.code}</span> · {c.channel} ·{" "}
                          {c.platform || "Direct"}
                        </div>
                      </div>
                    </div>

                    {/* Card Bottom 8-Column Metrics */}
                    <div className="pt-3 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
                      <div>
                        <div className="text-[11px] text-slate-500 font-medium">Budget</div>
                        <div className="text-xs font-bold text-slate-900 mt-0.5 tabular-nums">
                          ₹{Number(c.budget || 0).toLocaleString()}
                        </div>
                      </div>

                      <div>
                        <div className="text-[11px] text-slate-500 font-medium">Spend</div>
                        <div className="text-xs font-bold text-slate-900 mt-0.5 tabular-nums">
                          {c.actualSpend !== null ? `₹${Number(c.actualSpend).toLocaleString()}` : "—"}
                        </div>
                      </div>

                      <div>
                        <div className="text-[11px] text-slate-500 font-medium">Leads</div>
                        <div className="text-xs font-bold text-slate-900 mt-0.5 tabular-nums">
                          {m?.totalLeads || 0}
                        </div>
                      </div>

                      <div>
                        <div className="text-[11px] text-slate-500 font-medium">Qualified</div>
                        <div className="text-xs font-bold text-slate-900 mt-0.5 tabular-nums">
                          {m?.qualifiedLeads || 0}
                        </div>
                      </div>

                      <div>
                        <div className="text-[11px] text-slate-500 font-medium">Opps</div>
                        <div className="text-xs font-bold text-slate-900 mt-0.5 tabular-nums">
                          {m?.totalOpportunities || 0}
                        </div>
                      </div>

                      <div>
                        <div className="text-[11px] text-slate-500 font-medium">Won orders</div>
                        <div className="text-xs font-bold text-slate-900 mt-0.5 tabular-nums">
                          {m?.wonOrdersCount || 0}
                        </div>
                      </div>

                      <div>
                        <div className="text-[11px] text-slate-500 font-medium">Won revenue</div>
                        <div className="text-xs font-bold text-slate-900 mt-0.5 tabular-nums">
                          ₹{Number(m?.totalRevenue || 0).toLocaleString()}
                        </div>
                      </div>

                      <div>
                        <div className="text-[11px] text-slate-500 font-medium">ROAS</div>
                        <div className="text-xs font-bold text-slate-900 mt-0.5 tabular-nums">
                          {m?.roas !== null && m?.roas !== undefined ? `${m.roas}x` : "—"}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* TAB 2: SOURCE DIMENSIONS BREAKDOWN */}
        {activeTab === "sources" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* By Channel */}
            <div className="bg-white rounded-xl border border-slate-200/90 p-4 space-y-3 shadow-2xs overflow-x-auto">
              <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-100 pb-2">
                <Users className="w-3.5 h-3.5 text-blue-600" /> Performance by Acquisition Channel
              </h3>

              <table className="enterprise-table">
                <thead>
                  <tr>
                    <th>Channel</th>
                    <th>Leads</th>
                    <th>Qualified</th>
                    <th>Opps</th>
                    <th>Won</th>
                    <th>Revenue</th>
                  </tr>
                </thead>
                <tbody>
                  {loadingSources ? (
                    <tr>
                      <td colSpan={6} className="text-center py-4 text-slate-400">
                        Loading channel metrics...
                      </td>
                    </tr>
                  ) : filteredChannels.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="text-center py-4 text-slate-400">
                        No channel attribution data.
                      </td>
                    </tr>
                  ) : (
                    filteredChannels.map((ch) => (
                      <tr key={ch.channel}>
                        <td className="font-semibold text-slate-800">{ch.channel}</td>
                        <td>{ch.leads}</td>
                        <td>{ch.qualified}</td>
                        <td>{ch.opportunities}</td>
                        <td>{ch.won}</td>
                        <td className="font-bold text-emerald-600">
                          ₹{Number(ch.revenue || 0).toLocaleString()}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* By Source Type */}
            <div className="bg-white rounded-xl border border-slate-200/90 p-4 space-y-3 shadow-2xs overflow-x-auto">
              <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-100 pb-2">
                <Sparkles className="w-3.5 h-3.5 text-indigo-600" /> Performance by Source Type
              </h3>

              <table className="enterprise-table">
                <thead>
                  <tr>
                    <th>Source Type</th>
                    <th>Leads</th>
                    <th>Qualified</th>
                    <th>Opps</th>
                    <th>Won</th>
                    <th>Revenue</th>
                  </tr>
                </thead>
                <tbody>
                  {loadingSources ? (
                    <tr>
                      <td colSpan={6} className="text-center py-4 text-slate-400">
                        Loading source metrics...
                      </td>
                    </tr>
                  ) : filteredSourceTypes.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="text-center py-4 text-slate-400">
                        No source type attribution data.
                      </td>
                    </tr>
                  ) : (
                    filteredSourceTypes.map((st) => (
                      <tr key={st.sourceType}>
                        <td className="font-semibold text-slate-800">{st.sourceType}</td>
                        <td>{st.leads}</td>
                        <td>{st.qualified}</td>
                        <td>{st.opportunities}</td>
                        <td>{st.won}</td>
                        <td className="font-bold text-emerald-600">
                          ₹{Number(st.revenue || 0).toLocaleString()}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
