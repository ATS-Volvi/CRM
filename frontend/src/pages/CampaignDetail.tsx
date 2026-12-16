import { useState, useMemo } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  Megaphone,
  TrendingUp,
  BarChart2,
  Users,
  DollarSign,
  Layers,
  AlertCircle,
  ArrowRight,
  ArrowUpDown,
  Briefcase,
  RefreshCw,
  Plus
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell
} from "recharts";
import { campaignsApi } from "../api/marketing";
import { Campaign, CampaignMetrics, CampaignAd } from "../types/marketing";
import { CampaignAdFormModal } from "../components/CampaignAdFormModal";
import { formatMoney } from "../lib/formatMoney";

function getStatusBadgeClass(status: string): string {
  switch ((status || "").toUpperCase()) {
    case "ACTIVE":
      return "bg-emerald-50 text-emerald-800 border-emerald-200/80";
    case "PAUSED":
      return "bg-amber-50 text-amber-800 border-amber-200/80";
    case "COMPLETED":
      return "bg-blue-50 text-blue-800 border-blue-200/80";
    case "CANCELLED":
      return "bg-rose-50 text-rose-800 border-rose-200/80";
    case "DRAFT":
    default:
      return "bg-white text-[#1E266D] border-white/80";
  }
}

export default function CampaignDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<
    "overview" | "performance" | "leads" | "opportunities" | "ads"
  >("overview");
  const [isAdModalOpen, setIsAdModalOpen] = useState(false);

  const {
    data: campaignDetailData,
    isLoading: loadingCampaign,
    isPending: pendingCampaign,
    isError: errorCampaign,
    refetch: refetchCampaign
  } = useQuery({
    queryKey: ["campaign-detail", id],
    queryFn: async () => {
      if (!id) throw new Error("Campaign ID required");
      return await campaignsApi.getCampaignById(id);
    },
    enabled: !!id
  });

  const {
    data: leadsData,
    isLoading: loadingLeads,
    refetch: refetchLeads
  } = useQuery({
    queryKey: ["campaign-leads", id],
    queryFn: async () => {
      if (!id) return { data: [], total: 0 };
      return await campaignsApi.getCampaignLeads(id, { limit: 100 });
    },
    enabled: !!id && (activeTab === "leads" || activeTab === "overview" || activeTab === "ads")
  });

  const {
    data: oppsData,
    isLoading: loadingOpps,
    refetch: refetchOpps
  } = useQuery({
    queryKey: ["campaign-opportunities", id],
    queryFn: async () => {
      if (!id) return { data: [] };
      return await campaignsApi.getCampaignOpportunities(id);
    },
    enabled: !!id && (activeTab === "opportunities" || activeTab === "overview" || activeTab === "ads")
  });

  const rawData: any = campaignDetailData;
  const campaign: Campaign | null =
    rawData?.campaign || (rawData?.id ? (rawData as Campaign) : null);
  const leads = Array.isArray(leadsData?.data) ? leadsData.data : [];
  const ads: CampaignAd[] = Array.isArray(campaign?.ads) ? campaign.ads : [];

  const [adSortField, setAdSortField] = useState<"leads" | null>("leads");
  const [adSortDirection, setAdSortDirection] = useState<"asc" | "desc">("desc");

  const sortedAds = useMemo(() => {
    const list = [...ads];
    if (adSortField === "leads") {
      list.sort((a, b) => {
        if (!a || !b) return 0;
        const aLeads = leads.filter((l: any) => l && l.adId === a.id).length;
        const bLeads = leads.filter((l: any) => l && l.adId === b.id).length;
        return adSortDirection === "asc" ? aLeads - bLeads : bLeads - aLeads;
      });
    }
    return list;
  }, [ads, adSortField, adSortDirection, leads]);

  if (loadingCampaign || (pendingCampaign && !campaignDetailData)) {
    return (
      <div className="p-8 max-w-7xl mx-auto space-y-6 animate-pulse">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-slate-200 dark:bg-slate-800 rounded-lg" />
          <div className="h-6 w-48 bg-slate-200 dark:bg-slate-800 rounded" />
        </div>
        <div className="h-32 bg-slate-200 dark:bg-slate-800 rounded-2xl" />
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="h-24 bg-slate-200 dark:bg-slate-800 rounded-xl" />
          <div className="h-24 bg-slate-200 dark:bg-slate-800 rounded-xl" />
          <div className="h-24 bg-slate-200 dark:bg-slate-800 rounded-xl" />
          <div className="h-24 bg-slate-200 dark:bg-slate-800 rounded-xl" />
        </div>
      </div>
    );
  }

  if (errorCampaign || !campaign || !campaign.id) {
    return (
      <div className="p-8 max-w-2xl mx-auto text-center space-y-5 my-12">
        <div className="w-16 h-16 bg-rose-50 text-rose-600 rounded-2xl flex items-center justify-center mx-auto border border-rose-200 shadow-sm">
          <AlertCircle className="w-8 h-8" />
        </div>
        <div>
          <h2 className="text-xl font-extrabold text-slate-900">Campaign Not Found</h2>
          <p className="text-sm text-slate-500 mt-1">
            The campaign with identifier{" "}
            <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">{id}</code>{" "}
            could not be found or has been removed.
          </p>
        </div>
        <div className="flex items-center justify-center gap-3 pt-2">
          <button
            onClick={() => navigate("/campaigns")}
            className="px-4 py-2 bg-slate-900 text-white font-semibold rounded-xl text-xs hover:bg-slate-800 transition-all shadow-xs flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Campaigns
          </button>
          <button
            onClick={() => refetchCampaign()}
            className="px-4 py-2 bg-white text-slate-700 border border-slate-200 font-semibold rounded-xl text-xs hover:bg-slate-50 transition-all shadow-xs flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Try Again
          </button>
        </div>
      </div>
    );
  }

  const performance =
    rawData?.performance || (rawData?.metrics ? { metrics: rawData.metrics } : null);
  const rawMetrics = performance?.metrics;
  const metrics: CampaignMetrics = {
    totalLeads: Number(rawMetrics?.totalLeads ?? 0),
    qualifiedLeads: Number(rawMetrics?.qualifiedLeads ?? 0),
    totalOpportunities: Number(rawMetrics?.totalOpportunities ?? 0),
    wonDealsCount: Number(rawMetrics?.wonDealsCount ?? 0),
    wonOrdersCount: Number(rawMetrics?.wonOrdersCount ?? 0),
    totalRevenue: Number(rawMetrics?.totalRevenue ?? 0),
    conversionRateLeadToQual: Number(rawMetrics?.conversionRateLeadToQual ?? 0),
    conversionRateQualToOpp: Number(rawMetrics?.conversionRateQualToOpp ?? 0),
    conversionRateOppToWon: Number(rawMetrics?.conversionRateOppToWon ?? 0),
    costPerLead:
      rawMetrics?.costPerLead !== null && rawMetrics?.costPerLead !== undefined
        ? Number(rawMetrics.costPerLead)
        : null,
    costPerQualifiedLead:
      rawMetrics?.costPerQualifiedLead !== null && rawMetrics?.costPerQualifiedLead !== undefined
        ? Number(rawMetrics.costPerQualifiedLead)
        : null,
    costPerOpportunity:
      rawMetrics?.costPerOpportunity !== null && rawMetrics?.costPerOpportunity !== undefined
        ? Number(rawMetrics.costPerOpportunity)
        : null,
    costPerWonDeal:
      rawMetrics?.costPerWonDeal !== null && rawMetrics?.costPerWonDeal !== undefined
        ? Number(rawMetrics.costPerWonDeal)
        : null,
    roas:
      rawMetrics?.roas !== null && rawMetrics?.roas !== undefined
        ? Number(rawMetrics.roas)
        : null,
    roiPct:
      rawMetrics?.roiPct !== null && rawMetrics?.roiPct !== undefined
        ? Number(rawMetrics.roiPct)
        : null
  };

  const opportunities = Array.isArray(oppsData?.data) ? oppsData.data : [];

  const currency = campaign.currency || "INR";
  const budget = Number(campaign.budget || 0);
  const actualSpend =
    campaign.actualSpend !== null && campaign.actualSpend !== undefined
      ? Number(campaign.actualSpend)
      : null;
  const budgetUtilizedPct =
    budget > 0 && actualSpend !== null && !isNaN(actualSpend)
      ? Math.min(100, Math.round((actualSpend / budget) * 100))
      : null;

  const detailTabs: {
    id: "overview" | "performance" | "leads" | "opportunities" | "ads";
    label: string;
  }[] = [
    { id: "overview", label: "Overview" },
    { id: "performance", label: "Performance & Funnel" },
    { id: "leads", label: `Attributed Leads · ${metrics.totalLeads || leads.length}` },
    { id: "opportunities", label: `Opportunities · ${metrics.totalOpportunities || opportunities.length}` },
    { id: "ads", label: `Ads & Creatives · ${ads.length}` }
  ];

  return (
    <div className="min-h-full bg-[#F4F6FA] dark:bg-slate-950">
      <div className="p-6 md:p-8 space-y-5 max-w-7xl mx-auto">
        {/* ── 1. TOP BREADCRUMB & HERO BANNER ── */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
              <button
                onClick={() => navigate("/campaigns")}
                className="inline-flex items-center gap-1.5 text-[#2B37A4] dark:text-blue-400 hover:underline font-semibold transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Campaigns
              </button>
              <span className="text-slate-400">/</span>
              <span className="font-mono text-slate-700 dark:text-slate-200 font-medium">
                {campaign.code}
              </span>
            </div>

            <button
              onClick={() => {
                refetchCampaign();
                refetchLeads();
                refetchOpps();
              }}
              className="p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-[#2B37A4] hover:bg-slate-50 transition-colors shadow-2xs cursor-pointer"
              title="Refresh Campaign Data"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Purple / Indigo Gradient Hero Card */}
          <div className="rounded-2xl bg-gradient-to-r from-[#1E266D] via-[#2B2F8F] to-[#4A3BC7] text-white p-6 shadow-sm space-y-5">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <Megaphone className="w-5 h-5 text-white/90 shrink-0" />
                <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                  {campaign.name}
                </h1>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-wider uppercase border ${getStatusBadgeClass(
                    campaign.status
                  )}`}
                >
                  {campaign.status}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-indigo-100/85">
                <span>
                  code: <span className="font-mono">{campaign.code}</span>
                </span>
                <span>·</span>
                <span>{campaign.channel}</span>
                <span>·</span>
                <span>{campaign.platform || "Direct"}</span>
                {campaign.startDate && (
                  <>
                    <span>·</span>
                    <span>
                      {new Date(campaign.startDate).toLocaleDateString()}
                      {campaign.endDate
                        ? ` – ${new Date(campaign.endDate).toLocaleDateString()}`
                        : " (Ongoing)"}
                    </span>
                  </>
                )}
              </div>
            </div>

            {/* Quick Hero Financial Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-white/15">
              <div>
                <span className="text-[11px] font-medium text-indigo-100/80 block">
                  Allocated budget
                </span>
                <span className="text-lg sm:text-xl font-bold text-white mt-0.5 block tabular-nums">
                  {formatMoney(budget, currency)}
                </span>
              </div>
              <div>
                <span className="text-[11px] font-medium text-indigo-100/80 block">
                  Actual spend
                </span>
                <span className="text-lg sm:text-xl font-bold text-white mt-0.5 block tabular-nums">
                  {formatMoney(actualSpend, currency)}
                </span>
              </div>
              <div>
                <span className="text-[11px] font-medium text-indigo-100/80 block">
                  Won revenue
                </span>
                <span className="text-lg sm:text-xl font-bold text-white mt-0.5 block tabular-nums">
                  {formatMoney(metrics.totalRevenue, currency)}
                </span>
              </div>
              <div>
                <span className="text-[11px] font-medium text-indigo-100/80 block">
                  Return (ROAS)
                </span>
                <span className="text-lg sm:text-xl font-bold text-white mt-0.5 block tabular-nums">
                  {metrics.roas !== null && metrics.roas !== undefined ? `${metrics.roas}x` : "—"}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* ── 2. PILL TAB NAVIGATION BAR ── */}
        <div className="flex flex-wrap items-center gap-2">
          {detailTabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold border transition-all cursor-pointer whitespace-nowrap shadow-2xs ${
                  isActive
                    ? "bg-[#2B37A4] dark:bg-[#2F65F6] text-white border-[#2B37A4] dark:border-[#2F65F6]"
                    : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-800"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* ── 3. TAB 1: OVERVIEW ── */}
        {activeTab === "overview" && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl p-4 shadow-2xs space-y-1">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Total leads inbound
                </span>
                <div className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                  {metrics.totalLeads}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {metrics.qualifiedLeads} qualified ({metrics.conversionRateLeadToQual}%)
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl p-4 shadow-2xs space-y-1">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Opportunities created
                </span>
                <div className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                  {metrics.totalOpportunities}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {metrics.wonDealsCount} won deals ({metrics.conversionRateOppToWon}%)
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl p-4 shadow-2xs space-y-1">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Closed won revenue
                </span>
                <div className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                  {formatMoney(metrics.totalRevenue, currency)}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {metrics.wonOrdersCount} confirmed purchase orders
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl p-4 shadow-2xs space-y-1">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Marketing return (ROAS)
                </span>
                <div className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                  {metrics.roas !== null && metrics.roas !== undefined ? `${metrics.roas}x` : "—"}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {metrics.roiPct !== null && metrics.roiPct !== undefined
                    ? `${metrics.roiPct > 0 ? "+" : ""}${metrics.roiPct}% ROI`
                    : "Spend basis required"}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-7 space-y-5">
                <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl p-5 shadow-2xs space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Campaign specification
                    </h3>
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      ID: {campaign.id ? `${campaign.id.slice(0, 8)}...` : "—"}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <div>
                      <span className="block text-[11px] font-medium text-slate-400 dark:text-slate-500 mb-0.5">
                        Campaign name
                      </span>
                      <span className="font-bold text-slate-900 dark:text-white text-sm">
                        {campaign.name}
                      </span>
                    </div>

                    <div>
                      <span className="block text-[11px] font-medium text-slate-400 dark:text-slate-500 mb-0.5">
                        Unique code
                      </span>
                      <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                        {campaign.code}
                      </span>
                    </div>

                    <div>
                      <span className="block text-[11px] font-medium text-slate-400 dark:text-slate-500 mb-0.5">
                        Acquisition channel
                      </span>
                      <span className="font-bold text-slate-900 dark:text-slate-100">
                        {campaign.channel}
                      </span>
                    </div>

                    <div>
                      <span className="block text-[11px] font-medium text-slate-400 dark:text-slate-500 mb-0.5">
                        Platform / media
                      </span>
                      <span className="font-bold text-slate-900 dark:text-slate-100">
                        {campaign.platform || "Direct"}
                      </span>
                    </div>

                    <div>
                      <span className="block text-[11px] font-medium text-slate-400 dark:text-slate-500 mb-0.5">
                        Target audience
                      </span>
                      <span className="font-bold text-slate-900 dark:text-slate-100">
                        {campaign.targetAudience || "General Commercial Audience"}
                      </span>
                    </div>

                    <div>
                      <span className="block text-[11px] font-medium text-slate-400 dark:text-slate-500 mb-0.5">
                        Primary objective
                      </span>
                      <span className="font-bold text-slate-900 dark:text-slate-100">
                        {campaign.objective || "Lead Generation & Direct Acquisition"}
                      </span>
                    </div>

                    <div>
                      <span className="block text-[11px] font-medium text-slate-400 dark:text-slate-500 mb-0.5">
                        Campaign owner
                      </span>
                      <span className="font-bold text-slate-900 dark:text-slate-100">
                        {(campaign as any).owner?.name || "Unassigned"}
                      </span>
                      {(campaign as any).owner?.email && (
                        <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                          {(campaign as any).owner?.email}
                        </span>
                      )}
                    </div>

                    <div>
                      <span className="block text-[11px] font-medium text-slate-400 dark:text-slate-500 mb-0.5">
                        Created date
                      </span>
                      <span className="font-bold text-slate-900 dark:text-slate-100">
                        {campaign.createdAt
                          ? new Date(campaign.createdAt).toLocaleDateString(undefined, {
                              year: "numeric",
                              month: "short",
                              day: "numeric"
                            })
                          : "—"}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl p-5 shadow-2xs space-y-2.5">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Strategic scope & description
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {campaign.description ||
                      "No strategic scope notes provided for this marketing campaign."}
                  </p>
                </div>
              </div>

              <div className="lg:col-span-5 space-y-5">
                <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl p-5 shadow-2xs space-y-4">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Commercial budget & spend
                  </h3>

                  <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                    <div className="flex justify-between items-center py-2.5 first:pt-0">
                      <span className="font-medium text-slate-500 dark:text-slate-400">
                        Allocated Budget:
                      </span>
                      <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                        {formatMoney(budget, currency)}
                      </span>
                    </div>

                    <div className="flex justify-between items-center py-2.5 last:pb-0">
                      <span className="font-medium text-slate-500 dark:text-slate-400">
                        Actual Spend:
                      </span>
                      <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                        {formatMoney(actualSpend, currency)}
                      </span>
                    </div>
                  </div>

                  {budgetUtilizedPct !== null && (
                    <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <div className="flex justify-between items-center text-xs">
                        <span className="font-medium text-slate-500 dark:text-slate-400">
                          Budget Utilized:
                        </span>
                        <span className="font-bold text-[#2B37A4] dark:text-blue-400 tabular-nums">
                          {budgetUtilizedPct}%
                        </span>
                      </div>
                      <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            budgetUtilizedPct > 90
                              ? "bg-rose-500"
                              : budgetUtilizedPct > 75
                              ? "bg-amber-500"
                              : "bg-[#2B37A4]"
                          }`}
                          style={{ width: `${Math.min(100, budgetUtilizedPct)}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>

                <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl p-5 shadow-2xs space-y-4">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Campaign schedule
                  </h3>

                  <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                    <div className="flex justify-between items-center py-2.5 first:pt-0">
                      <span className="font-medium text-slate-500 dark:text-slate-400">
                        Start Date:
                      </span>
                      <span className="font-bold text-slate-900 dark:text-slate-100">
                        {campaign.startDate
                          ? new Date(campaign.startDate).toLocaleDateString()
                          : "Not specified"}
                      </span>
                    </div>

                    <div className="flex justify-between items-center py-2.5">
                      <span className="font-medium text-slate-500 dark:text-slate-400">
                        End Date:
                      </span>
                      <span className="font-bold text-slate-900 dark:text-slate-100">
                        {campaign.endDate
                          ? new Date(campaign.endDate).toLocaleDateString()
                          : "Ongoing / Open"}
                      </span>
                    </div>

                    <div className="flex justify-between items-center py-2.5 last:pb-0">
                      <span className="font-medium text-slate-500 dark:text-slate-400">
                        Operating Currency:
                      </span>
                      <span className="font-bold text-slate-900 dark:text-slate-100 font-mono">
                        {currency}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── 4. TAB 2: PERFORMANCE & FUNNEL ── */}
        {activeTab === "performance" && (
          <div className="space-y-6">
            {metrics.totalLeads === 0 && leads.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-12 text-center shadow-xs space-y-3">
                <div className="w-14 h-14 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center mx-auto">
                  <BarChart2 className="w-7 h-7" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">No data yet</h3>
                  <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                    There are no leads or interactions attributed to this campaign yet. Performance
                    charts and funnel conversion rates will populate automatically as leads are
                    captured.
                  </p>
                </div>
              </div>
            ) : (
              <>
                <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-6 shadow-xs space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
                    <div>
                      <h3 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
                        <TrendingUp className="w-4 h-4 text-blue-600" /> Attribution
                        Marketing-to-Revenue Funnel
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        End-to-end conversion efficiency from initial lead acquisition to closed won
                        revenue.
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-xs font-black bg-blue-50 text-blue-700 border border-blue-200">
                      Full-Funnel Attribution
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-5 gap-3 items-stretch">
                    <div className="bg-gradient-to-b from-blue-50/80 to-white dark:from-slate-800 dark:to-slate-900 border border-blue-200/90 rounded-xl p-4 flex flex-col justify-between shadow-2xs">
                      <div>
                        <span className="text-[10px] font-black uppercase tracking-wider text-blue-700">
                          1. Inbound Leads
                        </span>
                        <div className="text-2xl font-black text-slate-900 dark:text-white mt-1">
                          {metrics.totalLeads}
                        </div>
                        <span className="text-[11px] text-slate-500 font-medium">
                          Attributed touches
                        </span>
                      </div>
                      <div className="mt-3 pt-2 border-t border-blue-100 text-[11px] font-bold text-blue-600 flex items-center justify-between">
                        <span>Qual. Rate</span>
                        <span>{metrics.conversionRateLeadToQual}%</span>
                      </div>
                    </div>

                    <div className="bg-gradient-to-b from-indigo-50/80 to-white dark:from-slate-800 dark:to-slate-900 border border-indigo-200/90 rounded-xl p-4 flex flex-col justify-between shadow-2xs">
                      <div>
                        <span className="text-[10px] font-black uppercase tracking-wider text-indigo-700">
                          2. Qualified Leads
                        </span>
                        <div className="text-2xl font-black text-slate-900 dark:text-white mt-1">
                          {metrics.qualifiedLeads}
                        </div>
                        <span className="text-[11px] text-slate-500 font-medium">
                          Sales accepted
                        </span>
                      </div>
                      <div className="mt-3 pt-2 border-t border-indigo-100 text-[11px] font-bold text-indigo-600 flex items-center justify-between">
                        <span>Opp. Conv.</span>
                        <span>{metrics.conversionRateQualToOpp}%</span>
                      </div>
                    </div>

                    <div className="bg-gradient-to-b from-purple-50/80 to-white dark:from-slate-800 dark:to-slate-900 border border-purple-200/90 rounded-xl p-4 flex flex-col justify-between shadow-2xs">
                      <div>
                        <span className="text-[10px] font-black uppercase tracking-wider text-purple-700">
                          3. Opportunities
                        </span>
                        <div className="text-2xl font-black text-slate-900 dark:text-white mt-1">
                          {metrics.totalOpportunities}
                        </div>
                        <span className="text-[11px] text-slate-500 font-medium">Active deals</span>
                      </div>
                      <div className="mt-3 pt-2 border-t border-purple-100 text-[11px] font-bold text-purple-600 flex items-center justify-between">
                        <span>Win Rate</span>
                        <span>{metrics.conversionRateOppToWon}%</span>
                      </div>
                    </div>

                    <div className="bg-gradient-to-b from-teal-50/80 to-white dark:from-slate-800 dark:to-slate-900 border border-teal-200/90 rounded-xl p-4 flex flex-col justify-between shadow-2xs">
                      <div>
                        <span className="text-[10px] font-black uppercase tracking-wider text-teal-700">
                          4. Won Orders
                        </span>
                        <div className="text-2xl font-black text-slate-900 dark:text-white mt-1">
                          {metrics.wonOrdersCount}
                        </div>
                        <span className="text-[11px] text-slate-500 font-medium">
                          ({metrics.wonDealsCount} won deals)
                        </span>
                      </div>
                      <div className="mt-3 pt-2 border-t border-teal-100 text-[11px] font-bold text-teal-600 flex items-center justify-between">
                        <span>Closed</span>
                        <span>100%</span>
                      </div>
                    </div>

                    <div className="bg-gradient-to-b from-emerald-50/80 to-white dark:from-slate-800 dark:to-slate-900 border border-emerald-300/90 rounded-xl p-4 flex flex-col justify-between shadow-2xs">
                      <div>
                        <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700">
                          5. Total Revenue
                        </span>
                        <div className="text-xl font-black text-emerald-600 mt-1 truncate">
                          {formatMoney(metrics.totalRevenue, currency)}
                        </div>
                        <span className="text-[11px] text-slate-500 font-medium">
                          Attributed revenue
                        </span>
                      </div>
                      <div className="mt-3 pt-2 border-t border-emerald-100 text-[11px] font-bold text-emerald-600 flex items-center justify-between">
                        <span>ROAS</span>
                        <span>
                          {metrics.roas !== null && metrics.roas !== undefined
                            ? `${metrics.roas}x`
                            : "—"}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="space-y-3">
                  <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <DollarSign className="w-4 h-4 text-emerald-600" /> Unit Economics & Cost
                    Efficiency
                  </h3>

                  <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
                    <div className="bg-white dark:bg-slate-900 border border-slate-200/90 rounded-2xl p-4 shadow-xs space-y-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Cost / Lead (CPL)
                      </span>
                      <div className="text-lg font-black text-slate-900 dark:text-white">
                        {formatMoney(metrics.costPerLead, currency)}
                      </div>
                      <span className="text-[10px] text-slate-400 block truncate">
                        Per inbound lead
                      </span>
                    </div>

                    <div className="bg-white dark:bg-slate-900 border border-slate-200/90 rounded-2xl p-4 shadow-xs space-y-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Cost / Qual. Lead (CPQL)
                      </span>
                      <div className="text-lg font-black text-slate-900 dark:text-white">
                        {formatMoney(metrics.costPerQualifiedLead, currency)}
                      </div>
                      <span className="text-[10px] text-slate-400 block truncate">
                        Per qualified lead
                      </span>
                    </div>

                    <div className="bg-white dark:bg-slate-900 border border-slate-200/90 rounded-2xl p-4 shadow-xs space-y-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Cost / Opportunity
                      </span>
                      <div className="text-lg font-black text-slate-900 dark:text-white">
                        {formatMoney(metrics.costPerOpportunity, currency)}
                      </div>
                      <span className="text-[10px] text-slate-400 block truncate">
                        Per created deal
                      </span>
                    </div>

                    <div className="bg-white dark:bg-slate-900 border border-slate-200/90 rounded-2xl p-4 shadow-xs space-y-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Cost / Won Deal
                      </span>
                      <div className="text-lg font-black text-slate-900 dark:text-white">
                        {formatMoney(metrics.costPerWonDeal, currency)}
                      </div>
                      <span className="text-[10px] text-slate-400 block truncate">
                        Per closed customer
                      </span>
                    </div>

                    <div className="bg-white dark:bg-slate-900 border border-blue-200 rounded-2xl p-4 shadow-xs space-y-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-blue-600">
                        ROAS Return
                      </span>
                      <div className="text-lg font-black text-blue-600">
                        {metrics.roas !== null && metrics.roas !== undefined
                          ? `${metrics.roas}x`
                          : "—"}
                      </div>
                      <span className="text-[10px] text-slate-400 block truncate">
                        Revenue / Spend
                      </span>
                    </div>

                    <div className="bg-white dark:bg-slate-900 border border-emerald-200 rounded-2xl p-4 shadow-xs space-y-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600">
                        ROI %
                      </span>
                      <div className="text-lg font-black text-emerald-600">
                        {metrics.roiPct !== null && metrics.roiPct !== undefined
                          ? `${metrics.roiPct > 0 ? "+" : ""}${metrics.roiPct}%`
                          : "—"}
                      </div>
                      <span className="text-[10px] text-slate-400 block truncate">
                        Net Profit Return
                      </span>
                    </div>
                  </div>
                </div>

                <div className="bg-white dark:bg-slate-900 border border-slate-200/90 rounded-2xl p-5 shadow-xs space-y-4">
                  <div className="border-b border-slate-100 pb-3">
                    <h3 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                      <BarChart2 className="w-4 h-4 text-indigo-600" /> Stage Conversion Funnel
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Lifecycle volume & conversion percentages between stages.
                    </p>
                  </div>

                  <div className="h-52 w-full pt-1">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        layout="vertical"
                        data={[
                          {
                            stage: "Leads",
                            count: metrics.totalLeads,
                            label: "1. Inbound Leads",
                            conv: "100%",
                            fill: "#2563eb"
                          },
                          {
                            stage: "Qualified",
                            count: metrics.qualifiedLeads,
                            label: "2. Qualified",
                            conv: `${metrics.conversionRateLeadToQual}% of Leads`,
                            fill: "#4f46e5"
                          },
                          {
                            stage: "Opps",
                            count: metrics.totalOpportunities,
                            label: "3. Opportunities",
                            conv: `${metrics.conversionRateQualToOpp}% of Qualified`,
                            fill: "#7c3aed"
                          },
                          {
                            stage: "Won",
                            count: metrics.wonOrdersCount,
                            label: "4. Won Orders",
                            conv: `${metrics.conversionRateOppToWon}% of Opps`,
                            fill: "#059669"
                          }
                        ]}
                        margin={{ top: 5, right: 20, left: 10, bottom: 5 }}
                      >
                        <CartesianGrid
                          strokeDasharray="3 3"
                          horizontal={false}
                          stroke="#e2e8f0"
                          opacity={0.5}
                        />
                        <XAxis
                          type="number"
                          stroke="#94a3b8"
                          fontSize={10}
                          allowDecimals={false}
                          tickLine={false}
                        />
                        <YAxis
                          type="category"
                          dataKey="stage"
                          stroke="#94a3b8"
                          fontSize={10}
                          tickLine={false}
                          width={65}
                        />
                        <Tooltip
                          formatter={(val: any, _name: any, item: any) => [
                            `${val} (${item.payload.conv})`,
                            item.payload.label
                          ]}
                          contentStyle={{
                            backgroundColor: "#0f172a",
                            borderColor: "#334155",
                            borderRadius: "0.75rem",
                            color: "#fff",
                            fontSize: "11px"
                          }}
                        />
                        <Bar dataKey="count" radius={[0, 6, 6, 0]}>
                          {[
                            { fill: "#2563eb" },
                            { fill: "#4f46e5" },
                            { fill: "#7c3aed" },
                            { fill: "#059669" }
                          ].map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={entry.fill} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* ── 5. TAB 3: ATTRIBUTED LEADS ── */}
        {activeTab === "leads" && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200">
                Attributed Leads ({leads.length})
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Customers who originated or interacted through this marketing campaign.
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/75 text-[10px] uppercase font-bold tracking-wider text-slate-500">
                    <th className="py-3 px-4">Lead / Customer</th>
                    <th className="py-3 px-4">Company</th>
                    <th className="py-3 px-4">Contact</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Assigned Rep</th>
                    <th className="py-3 px-4">Attributed Ad</th>
                    <th className="py-3 px-4">Created Date</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {loadingLeads ? (
                    <tr>
                      <td colSpan={8} className="text-center py-8 text-slate-400">
                        Loading attributed leads...
                      </td>
                    </tr>
                  ) : leads.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="text-center py-10 text-slate-400">
                        <Users className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                        <div className="font-semibold text-slate-700">No leads attributed yet</div>
                        <div className="text-xs text-slate-400 mt-0.5">
                          Incoming leads tagged with campaign code <code>{campaign.code}</code> will
                          appear here automatically.
                        </div>
                      </td>
                    </tr>
                  ) : (
                    leads.map((l: any) => {
                      if (!l) return null;
                      const fullName =
                        `${l.firstName || ""} ${l.lastName || ""}`.trim() ||
                        l.name ||
                        `Lead #${l.leadNumber || (l.id ? l.id.slice(0, 8) : "—")}`;
                      return (
                        <tr key={l.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3 px-4">
                            <Link
                              to={`/leads/${l.id}`}
                              className="font-bold text-slate-900 hover:text-blue-600"
                            >
                              {fullName}
                            </Link>
                            {l.leadNumber && (
                              <span className="text-[10px] text-slate-400 font-mono block">
                                {l.leadNumber}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-slate-700">{l.company || "—"}</td>
                          <td className="py-3 px-4 text-slate-600">
                            {l.email && (
                              <div className="text-[11px] truncate max-w-[160px]">{l.email}</div>
                            )}
                            {l.phone && <div className="text-[10px] text-slate-400">{l.phone}</div>}
                          </td>
                          <td className="py-3 px-4">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-slate-100 text-slate-700 border border-slate-200">
                              {l.status || "NEW"}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-slate-700">
                            {l.assignedTo?.name || "Unassigned"}
                          </td>
                          <td className="py-3 px-4 text-slate-600">
                            {l.ad?.name || "Direct / Campaign"}
                          </td>
                          <td className="py-3 px-4 text-slate-500 text-[11px]">
                            {l.createdAt ? new Date(l.createdAt).toLocaleDateString() : "—"}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <Link
                              to={`/leads/${l.id}`}
                              className="text-xs font-bold text-blue-600 hover:underline inline-flex items-center gap-1"
                            >
                              View <ArrowRight className="w-3 h-3" />
                            </Link>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ── 6. TAB 4: OPPORTUNITIES ── */}
        {activeTab === "opportunities" && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200">
                Attributed Opportunities & Deals ({opportunities.length})
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Commercial opportunities generated from leads acquired by this campaign.
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/75 text-[10px] uppercase font-bold tracking-wider text-slate-500">
                    <th className="py-3 px-4">Opportunity Name</th>
                    <th className="py-3 px-4">Account / Client</th>
                    <th className="py-3 px-4">Deal Amount</th>
                    <th className="py-3 px-4">Stage / Status</th>
                    <th className="py-3 px-4">Creative / Ad</th>
                    <th className="py-3 px-4">Created Date</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {loadingOpps ? (
                    <tr>
                      <td colSpan={7} className="text-center py-8 text-slate-400">
                        Loading attributed opportunities...
                      </td>
                    </tr>
                  ) : opportunities.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-center py-10 text-slate-400">
                        <Briefcase className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                        <div className="font-semibold text-slate-700">
                          No opportunities attributed yet
                        </div>
                        <div className="text-xs text-slate-400 mt-0.5">
                          When attributed leads are qualified and converted to commercial deals, they
                          will appear here.
                        </div>
                      </td>
                    </tr>
                  ) : (
                    opportunities.map((d: any) => {
                      if (!d) return null;
                      return (
                        <tr key={d.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3 px-4">
                            <Link
                              to={`/opportunities/${d.id}`}
                              className="font-bold text-slate-900 hover:text-blue-600"
                            >
                              {d.name || "Unnamed Opportunity"}
                            </Link>
                          </td>
                          <td className="py-3 px-4 text-slate-700">
                            {d.account?.name || "Direct Account"}
                          </td>
                          <td className="py-3 px-4 font-bold text-slate-900">
                            {formatMoney(d.amount, currency)}
                          </td>
                          <td className="py-3 px-4">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-slate-100 text-slate-700 border border-slate-200">
                              {d.stage?.name || d.status || "OPEN"}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-slate-600">
                            {d.ad?.name || "Campaign-wide"}
                          </td>
                          <td className="py-3 px-4 text-slate-500 text-[11px]">
                            {d.createdAt ? new Date(d.createdAt).toLocaleDateString() : "—"}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <Link
                              to={`/opportunities/${d.id}`}
                              className="text-xs font-bold text-blue-600 hover:underline inline-flex items-center gap-1"
                            >
                              View <ArrowRight className="w-3 h-3" />
                            </Link>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ── 7. TAB 5: ADS & CREATIVES ── */}
        {activeTab === "ads" && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200">
                  Tracked Creatives & Ads ({ads.length})
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Sub-campaign ad units and creative variations attributed under this campaign.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setIsAdModalOpen(true)}
                className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-md shadow-blue-500/20 transition-all cursor-pointer whitespace-nowrap self-start sm:self-auto"
              >
                <Plus className="w-4 h-4" />
                <span>Add Ad</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/75 text-[10px] uppercase font-bold tracking-wider text-slate-500">
                    <th className="py-3 px-4">Ad / Creative Name</th>
                    <th className="py-3 px-4">External Ad ID</th>
                    <th className="py-3 px-4">Platform</th>
                    <th className="py-3 px-4">Creative Type</th>
                    <th className="py-3 px-4">Status</th>
                    <th
                      className="py-3 px-4 cursor-pointer hover:bg-slate-100/80 transition-colors select-none"
                      onClick={() => {
                        if (adSortField === "leads") {
                          setAdSortDirection(adSortDirection === "desc" ? "asc" : "desc");
                        } else {
                          setAdSortField("leads");
                          setAdSortDirection("desc");
                        }
                      }}
                      title="Sort by Leads"
                    >
                      <div className="flex items-center gap-1 font-bold text-slate-700">
                        <span>Leads</span>
                        <ArrowUpDown
                          className={`w-3 h-3 ${
                            adSortField === "leads" ? "text-blue-600" : "text-slate-400"
                          }`}
                        />
                      </div>
                    </th>
                    <th className="py-3 px-4">Qualified</th>
                    <th className="py-3 px-4">Opps</th>
                    <th className="py-3 px-4">Created Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {sortedAds.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="text-center py-10 text-slate-400">
                        <Layers className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                        <div className="font-semibold text-slate-700">
                          No creative ads registered
                        </div>
                        <div className="text-xs text-slate-400 mt-0.5 mb-3">
                          Attribution is currently operating at the campaign level (code:{" "}
                          {campaign.code}).
                        </div>
                        <button
                          type="button"
                          onClick={() => setIsAdModalOpen(true)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 text-blue-700 border border-blue-200 rounded-xl text-xs font-bold hover:bg-blue-100 transition-colors cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Register First Ad</span>
                        </button>
                      </td>
                    </tr>
                  ) : (
                    sortedAds.map((ad) => {
                      const adLeads = leads.filter((l: any) => l.adId === ad.id).length;
                      const adQual = leads.filter(
                        (l: any) =>
                          l.adId === ad.id && (l.status === "QUALIFIED" || l.status === "CONVERTED")
                      ).length;
                      const adOpps = opportunities.filter((o: any) => o.adId === ad.id).length;

                      return (
                        <tr key={ad.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3 px-4 font-bold text-slate-900">{ad.name}</td>
                          <td className="py-3 px-4 font-mono text-slate-600">
                            {ad.externalId || "—"}
                          </td>
                          <td className="py-3 px-4 text-slate-700">
                            {ad.platform || campaign.platform || "Direct"}
                          </td>
                          <td className="py-3 px-4 text-slate-600">
                            {ad.creativeType || "Standard Ad"}
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider border ${
                                ad.status === "ACTIVE"
                                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                  : ad.status === "PAUSED"
                                  ? "bg-amber-50 text-amber-700 border-amber-200"
                                  : "bg-slate-100 text-slate-600 border-slate-200"
                              }`}
                            >
                              {ad.status || "ACTIVE"}
                            </span>
                          </td>
                          <td className="py-3 px-4 font-bold text-slate-900">
                            {adLeads > 0 ? adLeads : "—"}
                          </td>
                          <td className="py-3 px-4 text-slate-700">
                            {adQual > 0 ? adQual : "—"}
                          </td>
                          <td className="py-3 px-4 text-slate-700">
                            {adOpps > 0 ? adOpps : "—"}
                          </td>
                          <td className="py-3 px-4 text-slate-500 text-[11px]">
                            {ad.createdAt ? new Date(ad.createdAt).toLocaleDateString() : "—"}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* ── ADD CREATIVE AD MODAL ── */}
      {campaign && (
        <CampaignAdFormModal
          isOpen={isAdModalOpen}
          onClose={() => setIsAdModalOpen(false)}
          campaignId={campaign.id}
          campaignName={campaign.name}
          defaultPlatform={campaign.platform || campaign.channel}
          onSuccess={() => {
            refetchCampaign();
          }}
        />
      )}
    </div>
  );
}
