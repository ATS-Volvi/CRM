import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate, Link } from "react-router-dom";
import {
  Megaphone,
  Search,
  Plus,
  Users,
  Target,
  ArrowRight,
  Edit2,
  Trash2,
  AlertCircle,
  AlertTriangle,
  X,
  RefreshCw,
  Download
} from "lucide-react";
import { campaignsApi, attributionApi } from "../api/marketing";
import { Campaign, SourcePerformance } from "../types/marketing";
import { CampaignFormModal } from "../components/CampaignFormModal";
import {
  formatMoney,
  formatMultiCurrencyTotals,
  calculateSingleCurrencyRoas
} from "../lib/formatMoney";
import { getCampaignWarningBadges } from "../lib/campaignPacing";

const DEFAULT_CHANNELS = [
  "Website",
  "Google",
  "WhatsApp",
  "Email",
  "Instagram",
  "Facebook",
  "LinkedIn",
  "Phone",
  "Manual",
  "Referral",
  "Partner",
  "API",
  "Other"
];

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
    className:
      "bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800"
  },
  PAUSED: {
    label: "Paused",
    className:
      "bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800"
  },
  COMPLETED: {
    label: "Completed",
    className:
      "bg-blue-50 text-blue-700 border-blue-200/80 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800"
  },
  CANCELLED: {
    label: "Cancelled",
    className:
      "bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800"
  },
  DRAFT: {
    label: "Draft",
    className:
      "bg-slate-100 text-slate-700 border-slate-200/80 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700"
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
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<"campaigns" | "sources">("campaigns");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [channelFilter, setChannelFilter] = useState<string>("");

  // Debounce search by 350ms before triggering API fetch
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
    }, 350);
    return () => clearTimeout(timer);
  }, [search]);

  // Modal states for Create / Edit
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [selectedCampaign, setSelectedCampaign] = useState<Campaign | null>(null);

  // CSV Export state
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  // Deletion modal states
  const [campaignToDelete, setCampaignToDelete] = useState<any | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const handleExportCsv = async () => {
    try {
      setIsExporting(true);
      setExportError(null);
      await campaignsApi.exportCampaignsCsv({
        search: debouncedSearch.trim() || undefined,
        status: statusFilter || undefined,
        channel: channelFilter || undefined
      });
    } catch (err: any) {
      setExportError(err.message || "Failed to export campaigns");
    } finally {
      setIsExporting(false);
    }
  };

  // Fetch attribution taxonomy channels
  const { data: taxonomyData } = useQuery({
    queryKey: ["attribution-taxonomy"],
    queryFn: async () => {
      try {
        const res = await attributionApi.getTaxonomy();
        return res;
      } catch (e) {
        return null;
      }
    },
    staleTime: 5 * 60 * 1000
  });

  const availableChannels =
    taxonomyData?.channels && taxonomyData.channels.length > 0
      ? taxonomyData.channels
      : DEFAULT_CHANNELS;

  // Fetch all campaigns with performance data
  const {
    data: campaignsData,
    isLoading: loadingCampaigns,
    refetch: refetchCampaigns
  } = useQuery({
    queryKey: ["campaigns-analytics", debouncedSearch, statusFilter, channelFilter],
    queryFn: async () => {
      try {
        const res = await campaignsApi.getCampaigns({
          limit: 100,
          search: debouncedSearch.trim() || undefined,
          status: statusFilter || undefined,
          channel: channelFilter || undefined
        });
        if (res?.data && Array.isArray(res.data)) {
          return res.data;
        }
      } catch (e) {}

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

  // Delete Campaign Mutation
  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      return await campaignsApi.deleteCampaign(id);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["campaigns-analytics"] });
      queryClient.invalidateQueries({ queryKey: ["campaigns"] });
      setCampaignToDelete(null);
      setDeleteError(null);
    },
    onError: (err: any) => {
      setDeleteError(err.message || "Failed to delete campaign");
    }
  });

  const campaigns: any[] = Array.isArray(campaignsData) ? campaignsData : [];

  // Calculate totals strictly from visible/filtered rows
  let totalLeads = 0;
  const spendByCurrency: Record<string, number> = {};
  const revenueByCurrency: Record<string, number> = {};

  campaigns.forEach((row: any) => {
    const c = row.campaign || row;
    const m = row.metrics || row;
    const curr = (c.currency || "INR").toUpperCase();

    totalLeads += Number(m?.totalLeads ?? m?.leads ?? 0);
    spendByCurrency[curr] = (spendByCurrency[curr] || 0) + (Number(c?.actualSpend) || 0);
    revenueByCurrency[curr] = (revenueByCurrency[curr] || 0) + (Number(m?.totalRevenue ?? m?.revenue) || 0);
  });

  const overallRoas = calculateSingleCurrencyRoas(spendByCurrency, revenueByCurrency);

  const campaignsList: any[] = Array.isArray(campaignsData)
    ? campaignsData
    : (campaignsData as any)?.campaigns || (campaignsData as any)?.data || [];

  const filterChannelOptions = Array.from(
    new Set([
      ...availableChannels,
      ...campaignsList.map((row: any) => (row?.campaign || row)?.channel).filter(Boolean)
    ])
  );

  const hasActiveFilters = Boolean(debouncedSearch.trim() || statusFilter || channelFilter);

  const filteredChannels = (sourceData?.byChannel || []).filter((ch) => {
    if (!debouncedSearch.trim()) return true;
    return ch.channel?.toLowerCase().includes(debouncedSearch.toLowerCase().trim());
  });

  const filteredSourceTypes = (sourceData?.bySourceType || []).filter((st) => {
    if (!debouncedSearch.trim()) return true;
    return st.sourceType?.toLowerCase().includes(debouncedSearch.toLowerCase().trim());
  });

  const isMultiCurrency =
    Object.keys(spendByCurrency).length > 1 || Object.keys(revenueByCurrency).length > 1;

  return (
    <div className="min-h-full bg-[#F4F6FA] dark:bg-slate-950">
      {/* ── DARK INDIGO HERO HEADER & INTEGRATED KPI STRIP ── */}
      <div className="bg-[#1E266D] dark:bg-[#141A4B] text-white border-b border-indigo-950/40">
        <div className="max-w-7xl mx-auto px-6 md:px-8 pt-6 pb-6 space-y-5">
          <div>
            <h1 className="text-xl md:text-2xl font-bold text-white tracking-tight">
              Campaigns & Marketing ROAS
            </h1>
            <p className="text-xs text-indigo-100/80 mt-1">
              Measure full-funnel Marketing-to-Revenue performance, lead acquisition channels, and ROI.
            </p>
          </div>

          {/* Action & Tab Controls */}
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Export CSV Button */}
            <button
              onClick={handleExportCsv}
              disabled={isExporting}
              className="px-4 py-2 bg-white hover:bg-slate-100 text-slate-900 font-semibold rounded-lg text-xs flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap disabled:opacity-50 shadow-xs"
              title="Export filtered campaigns to CSV"
            >
              {isExporting ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-slate-600" />
              ) : (
                <Download className="w-3.5 h-3.5 text-slate-600" />
              )}
              <span>{isExporting ? "Exporting..." : "Export CSV"}</span>
            </button>

            {/* Create Campaign Button */}
            <button
              onClick={() => {
                setSelectedCampaign(null);
                setIsFormModalOpen(true);
              }}
              className="px-4 py-2 bg-[#2F65F6] hover:bg-[#2554D9] active:scale-[0.98] text-white font-semibold rounded-lg text-xs flex items-center gap-1.5 shadow-sm transition-all cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>Create Campaign</span>
            </button>

            {/* Tab Buttons */}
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
                {hasActiveFilters ? "Filtered volume" : "+18.2% vs target"}
              </div>
            </div>

            <div className="lg:px-6">
              <div className="text-[11px] font-medium text-indigo-100/80">
                Total marketing spend
              </div>
              <div className="text-2xl font-bold text-white mt-0.5 tabular-nums">
                {formatMultiCurrencyTotals(spendByCurrency)}
              </div>
              <div className="text-[11px] mt-0.5">
                {Object.keys(spendByCurrency).length > 1 ? (
                  <span className="text-amber-300 font-medium">Mixed currencies</span>
                ) : (
                  <span className="text-indigo-100/75">Actual media & campaign costs</span>
                )}
              </div>
            </div>

            <div className="pr-4 lg:px-6">
              <div className="text-[11px] font-medium text-indigo-100/80">
                Won revenue attributed
              </div>
              <div className="text-2xl font-bold text-white mt-0.5 tabular-nums">
                {formatMultiCurrencyTotals(revenueByCurrency)}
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
                {overallRoas ? overallRoas : "—"}
              </div>
              <div className="text-[11px] mt-0.5">
                {isMultiCurrency ? (
                  <span className="text-amber-300 font-medium">Multi-currency</span>
                ) : (
                  <span className="text-indigo-100/75">Revenue / Actual Spend</span>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── MAIN WORKSPACE CONTENT ── */}
      <div className="max-w-7xl mx-auto px-6 md:px-8 py-5 space-y-4">
        {/* Export Error Banner */}
        {exportError && (
          <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs flex items-center justify-between gap-2 animate-in fade-in">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{exportError}</span>
            </div>
            <button
              onClick={() => setExportError(null)}
              className="p-1 hover:bg-rose-100 dark:hover:bg-rose-900 rounded cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Inline Filter & Search Bar */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Search Input */}
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              placeholder="Search name, code, description"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-8 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder-slate-400 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2F65F6]/20 focus:border-[#2F65F6] transition-all shadow-2xs"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5 rounded cursor-pointer"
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
              className="w-full sm:w-auto px-3 py-2 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-white rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2F65F6]/20 focus:border-[#2F65F6] cursor-pointer shadow-2xs"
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
              className="w-full sm:w-auto px-3 py-2 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-white rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2F65F6]/20 focus:border-[#2F65F6] cursor-pointer shadow-2xs"
            >
              {STATUS_OPTIONS.map((st) => (
                <option key={st.value} value={st.value}>
                  {st.label}
                </option>
              ))}
            </select>
          </div>

          <span className="text-xs text-slate-500 dark:text-slate-400 font-medium px-1">
            Showing <span className="font-semibold text-slate-700 dark:text-slate-200">{campaigns.length}</span> campaign{campaigns.length === 1 ? "" : "s"}
          </span>

          {/* Reset Filters */}
          {hasActiveFilters && (
            <button
              onClick={() => {
                setSearch("");
                setDebouncedSearch("");
                setStatusFilter("");
                setChannelFilter("");
              }}
              className="px-2.5 py-1.5 text-xs text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-lg transition-colors flex items-center gap-1 font-semibold cursor-pointer shrink-0"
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
              <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/90 dark:border-slate-800 py-10 text-center text-xs text-slate-400 shadow-2xs">
                Loading campaign performance data...
              </div>
            ) : campaigns.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/90 dark:border-slate-800 py-12 px-6 text-center text-slate-400 shadow-2xs">
                {hasActiveFilters ? (
                  <div className="space-y-1">
                    <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                      {debouncedSearch.trim()
                        ? `No campaigns matching "${debouncedSearch}"`
                        : "No campaigns match your current filters"}
                    </p>
                    <p className="text-xs text-slate-400">
                      Try adjusting your filters or clearing them to see all campaigns.
                    </p>
                  </div>
                ) : (
                  <>
                    <Megaphone className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
                    <div className="font-semibold text-slate-700 dark:text-slate-300">
                      No active marketing campaigns found
                    </div>
                    <div className="text-xs text-slate-400 mt-1">
                      Click "Create Campaign" to launch a new campaign and start tracking full-funnel attribution.
                    </div>
                  </>
                )}
              </div>
            ) : (
              campaigns.map((row: any) => {
                const c = row.campaign || row;
                const m = row.metrics || row;
                const badges = getCampaignWarningBadges(c, m?.totalLeads ?? m?.leads ?? 0);
                const statusBadge = getStatusBadge(c.status);

                return (
                  <div
                    key={c.id}
                    onClick={() => navigate(`/campaigns/${c.id}`)}
                    className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/90 dark:border-slate-800 px-5 py-4 shadow-2xs hover:border-slate-300 dark:hover:border-slate-700 hover:shadow-xs transition-all cursor-pointer"
                  >
                    {/* Card Top Header */}
                    <div className="flex items-start justify-between gap-4 pb-3 border-b border-slate-100 dark:border-slate-800">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            to={`/campaigns/${c.id}`}
                            onClick={(e) => e.stopPropagation()}
                            className="text-sm font-bold text-slate-900 dark:text-white hover:text-[#2F65F6] dark:hover:text-blue-400 hover:underline truncate max-w-full"
                          >
                            {c.name}
                          </Link>
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${statusBadge.className}`}
                          >
                            {statusBadge.label}
                          </span>
                        </div>

                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          code: <span className="font-campaign-code">{c.code}</span> · {c.channel} ·{" "}
                          {c.platform || "Direct"}
                        </div>

                        {badges.length > 0 && (
                          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 mt-1 text-xs font-semibold">
                            {badges.map((b, idx) => (
                              <span
                                key={b.type}
                                className={
                                  b.severity === "rose"
                                    ? "text-rose-600 dark:text-rose-400"
                                    : b.severity === "amber"
                                    ? "text-rose-700 dark:text-amber-400"
                                    : "text-slate-500 dark:text-slate-400"
                                }
                              >
                                {idx > 0 && <span className="mr-1.5">·</span>}
                                {b.label}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Card Action Buttons */}
                      <div
                        className="flex items-center gap-2 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedCampaign(c);
                            setIsFormModalOpen(true);
                          }}
                          className="w-8 h-8 flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:text-[#2F65F6] dark:hover:text-blue-400 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                          title="Edit Campaign"
                          aria-label={`Edit ${c.name}`}
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeleteError(null);
                            setCampaignToDelete(c);
                          }}
                          className="w-8 h-8 flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 hover:border-rose-200 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors cursor-pointer"
                          title="Delete Campaign"
                          aria-label={`Delete ${c.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>

                        <Link
                          to={`/campaigns/${c.id}`}
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 text-xs font-bold text-[#2F65F6] dark:text-blue-400 hover:text-[#1D4ED8] hover:underline pl-1.5 py-1"
                          title="View Campaign Details"
                        >
                          <span>View</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                    </div>

                    {/* Card Bottom 8-Column Metrics */}
                    <div className="pt-3 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
                      <div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                          Budget
                        </div>
                        <div className="text-xs font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                          {formatMoney(c.budget, c.currency)}
                        </div>
                      </div>

                      <div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                          Spend
                        </div>
                        <div className="text-xs font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                          {c.actualSpend !== null && c.actualSpend !== undefined
                            ? formatMoney(c.actualSpend, c.currency)
                            : "—"}
                        </div>
                      </div>

                      <div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                          Leads
                        </div>
                        <div className="text-xs font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                          {m?.totalLeads || 0}
                        </div>
                      </div>

                      <div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                          Qualified
                        </div>
                        <div className="text-xs font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                          {m?.qualifiedLeads || 0}
                        </div>
                      </div>

                      <div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                          Opps
                        </div>
                        <div className="text-xs font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                          {m?.totalOpportunities || 0}
                        </div>
                      </div>

                      <div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                          Won orders
                        </div>
                        <div className="text-xs font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                          {m?.wonOrdersCount || 0}
                        </div>
                      </div>

                      <div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                          Won revenue
                        </div>
                        <div className="text-xs font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                          {formatMoney(m?.totalRevenue, c.currency)}
                        </div>
                      </div>

                      <div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                          ROAS
                        </div>
                        <div className="text-xs font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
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
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/90 dark:border-slate-800 p-4 space-y-3 shadow-2xs overflow-x-auto">
              <h3 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-100 dark:border-slate-800 pb-2">
                <Users className="w-3.5 h-3.5 text-blue-600" /> Performance by Acquisition Channel
              </h3>

              <table className="enterprise-table [&_th]:dark:bg-slate-800/80 [&_th]:dark:text-slate-400 [&_th]:dark:border-slate-800 [&_td]:dark:text-slate-300 [&_td]:dark:border-slate-800 [&_tr:hover_td]:dark:bg-slate-800/50">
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
                        {debouncedSearch.trim()
                          ? `No channels matching "${debouncedSearch}"`
                          : "No channel attribution data."}
                      </td>
                    </tr>
                  ) : (
                    filteredChannels.map((ch) => (
                      <tr key={ch.channel}>
                        <td className="font-semibold text-slate-800 dark:text-slate-200">{ch.channel}</td>
                        <td>{ch.leads}</td>
                        <td>{ch.qualified}</td>
                        <td>{ch.opportunities}</td>
                        <td className="font-semibold text-slate-800 dark:text-slate-200">{ch.won}</td>
                        <td className="text-emerald-700 dark:text-emerald-400 font-bold">{formatMoney(ch.revenue, "INR")}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* By Source Type */}
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/90 dark:border-slate-800 p-4 space-y-3 shadow-2xs overflow-x-auto">
              <h3 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-100 dark:border-slate-800 pb-2">
                <Target className="w-3.5 h-3.5 text-indigo-600" /> Performance by Source Type
              </h3>

              <table className="enterprise-table [&_th]:dark:bg-slate-800/80 [&_th]:dark:text-slate-400 [&_th]:dark:border-slate-800 [&_td]:dark:text-slate-300 [&_td]:dark:border-slate-800 [&_tr:hover_td]:dark:bg-slate-800/50">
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
                        {debouncedSearch.trim()
                          ? `No source types matching "${debouncedSearch}"`
                          : "No source type attribution data."}
                      </td>
                    </tr>
                  ) : (
                    filteredSourceTypes.map((st) => (
                      <tr key={st.sourceType}>
                        <td className="font-semibold text-slate-800 dark:text-slate-200">{st.sourceType}</td>
                        <td>{st.leads}</td>
                        <td>{st.qualified}</td>
                        <td>{st.opportunities}</td>
                        <td className="font-semibold text-slate-800 dark:text-slate-200">{st.won}</td>
                        <td className="text-emerald-700 dark:text-emerald-400 font-bold">{formatMoney(st.revenue, "INR")}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* ── CREATE / EDIT CAMPAIGN MODAL ── */}
      <CampaignFormModal
        isOpen={isFormModalOpen}
        onClose={() => {
          setIsFormModalOpen(false);
          setSelectedCampaign(null);
        }}
        campaign={selectedCampaign}
        onSuccess={() => {
          refetchCampaigns();
        }}
      />

      {/* ── DELETE CONFIRMATION DIALOG MODAL ── */}
      {campaignToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="relative w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-6 space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center border border-rose-200 dark:border-rose-900 shadow-sm">
                <AlertTriangle className="w-6 h-6" />
              </div>

              <div className="space-y-1.5">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Delete Campaign "{campaignToDelete.name}"?
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Are you sure you want to delete campaign <span className="font-mono font-bold text-slate-700 dark:text-slate-200">({campaignToDelete.code})</span>? This will permanently remove the campaign record.
                </p>
              </div>

              {/* Surfaced Backend Rejection Error */}
              {deleteError && (
                <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold block">Deletion Rejected</span>
                    <span>{deleteError}</span>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setCampaignToDelete(null);
                    setDeleteError(null);
                  }}
                  disabled={deleteMutation.isPending}
                  className="px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
                >
                  Cancel
                </button>

                <button
                  type="button"
                  onClick={() => deleteMutation.mutate(campaignToDelete.id)}
                  disabled={deleteMutation.isPending}
                  className="px-4 py-2 text-xs font-black text-white bg-rose-600 hover:bg-rose-700 active:scale-98 rounded-xl shadow-md shadow-rose-500/20 transition-all cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                >
                  {deleteMutation.isPending ? (
                    <>
                      <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                      <span>Deleting...</span>
                    </>
                  ) : (
                    <>
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete Campaign</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
