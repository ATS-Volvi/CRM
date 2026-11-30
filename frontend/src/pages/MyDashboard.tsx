import { useState, useMemo, useRef, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../context/AuthContext";
import { useNavigate, Link } from "react-router-dom";
import {
  Users,
  Target,
  Clock,
  Calendar,
  AlertCircle,
  TrendingUp,
  DollarSign,
  ArrowRight,
  MessageSquare,
  Phone,
  FileText,
  CheckCircle2,
  ChevronRight,
  Sparkles,
  Inbox,
  Briefcase,
  ChevronDown,
  RefreshCw,
  ExternalLink,
  ShieldAlert,
  Flame,
  Award,
  BarChart2,
  Check,
  Zap,
  Eye,
  EyeOff,
  X
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid
} from "recharts";
import { format } from "date-fns";
import { apiClient } from "../lib/apiClient";
import { formatCurrency, formatCurrencyCompact } from "../utils/currency";
import { normalizeStageName } from "../utils/pipelineStages";

function formatDateSafe(dateVal: any, pattern: string = "MMM d", fallback: string = "Recent"): string {
  if (!dateVal) return fallback;
  try {
    const d = new Date(dateVal);
    if (isNaN(d.getTime())) return fallback;
    return format(d, pattern);
  } catch {
    return fallback;
  }
}

export default function MyDashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const userName = user?.name?.split(" ")[0] || "there";
  const todayFormatted = useMemo(() => {
    try {
      return format(new Date(), "EEEE, d MMMM yyyy");
    } catch {
      return "Today";
    }
  }, []);

  const [timeRange, setTimeRange] = useState<"30d" | "90d" | "thisYear">("30d");
  const [chartMetric, setChartMetric] = useState<"revenue" | "deals">("revenue");
  const [hideBalance, setHideBalance] = useState(false);

  // Fetch Rep's personal leads & follow-ups
  const { data: leadsData, isLoading: loadingLeads, refetch: refetchLeads } = useQuery({
    queryKey: ["rep-leads-dashboard"],
    queryFn: async () => {
      const res = await apiClient.get("/api/v1/leads?limit=50");
      return Array.isArray(res) ? res : res?.data || [];
    }
  });

  // Fetch Rep's opportunities
  const { data: oppsData, isLoading: loadingOpps, refetch: refetchOpps } = useQuery({
    queryKey: ["rep-opps-dashboard"],
    queryFn: async () => {
      const res = await apiClient.get("/api/v1/opportunities?limit=50");
      return Array.isArray(res) ? res : res?.data || [];
    }
  });

  // Fetch Rep's tasks / follow-ups
  const { data: tasksData, refetch: refetchTasks } = useQuery({
    queryKey: ["rep-tasks-today"],
    queryFn: async () => {
      const res = await apiClient.get("/api/v1/dashboard/today");
      return res || { tasks: [], followUpsNeeded: [] };
    }
  });

  // Fetch Rep's Notifications
  const { data: notificationsData, refetch: refetchNotifications } = useQuery({
    queryKey: ["notifications"],
    queryFn: async () => {
      const res = await apiClient.get("/api/v1/notifications");
      return Array.isArray(res) ? res : res?.data || [];
    },
    refetchInterval: 8000
  });

  // Fetch Real Customer Inbound Replies (WhatsApp, Email, etc.)
  const { data: inboundRepliesData, refetch: refetchInboundReplies } = useQuery({
    queryKey: ["inbound-customer-replies"],
    queryFn: async () => {
      const res = await apiClient.get("/api/v1/activities?direction=inbound&limit=30");
      return Array.isArray(res) ? res : res?.data || [];
    },
    refetchInterval: 8000 // Poll every 8s for live incoming replies
  });

  const handleRefreshAll = () => {
    refetchLeads();
    refetchOpps();
    refetchTasks();
    refetchNotifications();
    refetchInboundReplies();
  };

  const leads: any[] = Array.isArray(leadsData) ? leadsData : [];
  const opportunities: any[] = Array.isArray(oppsData) ? oppsData : [];
  const notifications: any[] = Array.isArray(notificationsData) ? notificationsData : [];

  // Inbound customer replies aggregation
  const inboundReplies: any[] = useMemo(() => {
    const raw = Array.isArray(inboundRepliesData) ? inboundRepliesData : [];
    // Also extract inbound notification replies if any exists in notifications
    const notifReplies = notifications
      .filter((n: any) => n.type === "whatsapp_inbound" || (n.title && n.title.toLowerCase().includes("reply")))
      .map((n: any) => {
        const leadId = n.link ? n.link.replace("/leads/", "") : (n.actionUrl ? n.actionUrl.replace("/leads/", "") : "");
        const senderName = n.title ? n.title.replace("💬 WhatsApp Reply from ", "").replace("🛑 WhatsApp Opt-Out: ", "").replace("📲 New WhatsApp Lead: ", "") : "Customer";
        return {
          id: `notif-${n.id}`,
          leadId,
          type: "whatsapp_sms",
          direction: "inbound",
          notes: n.message,
          outcome: n.title,
          createdAt: n.createdAt,
          isRead: n.isRead,
          lead: {
            id: leadId,
            company: senderName,
            firstName: senderName
          }
        };
      });

    const combined = [...raw];
    notifReplies.forEach(nr => {
      if (!combined.some(c => (c.leadId && c.leadId === nr.leadId) || (c.notes && c.notes === nr.notes))) {
        combined.push(nr);
      }
    });

    return combined.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [inboundRepliesData, notifications]);

  // Dropdown open state
  const [isRepliesDropdownOpen, setIsRepliesDropdownOpen] = useState(false);
  const repliesDropdownRef = useRef<HTMLDivElement>(null);

  // Real-time pop-up state when a new reply arrives
  const [activeReplyPopup, setActiveReplyPopup] = useState<any | null>(null);
  const previousLatestReplyIdRef = useRef<string | null>(null);

  // Click outside listener for replies dropdown
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (repliesDropdownRef.current && !repliesDropdownRef.current.contains(event.target as Node)) {
        setIsRepliesDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Detect newly arriving replies in real-time and trigger pop-up
  useEffect(() => {
    if (inboundReplies.length > 0) {
      const latest = inboundReplies[0];
      if (previousLatestReplyIdRef.current && previousLatestReplyIdRef.current !== latest.id) {
        // A brand new reply arrived! Show instant pop-up toast banner
        setActiveReplyPopup(latest);
      }
      previousLatestReplyIdRef.current = latest.id;
    }
  }, [inboundReplies]);

  // Auto-dismiss the popup banner after 12 seconds
  useEffect(() => {
    if (activeReplyPopup) {
      const timer = setTimeout(() => {
        setActiveReplyPopup(null);
      }, 12000);
      return () => clearTimeout(timer);
    }
  }, [activeReplyPopup]);

  // Metrics Calculation
  const newLeads = leads.filter((l) => (l.status || "").toUpperCase() === "NEW");
  const contactedLeads = leads.filter((l) => (l.status || "").toUpperCase() === "CONTACTED");
  const qualifiedLeads = leads.filter((l) => (l.status || "").toUpperCase() === "QUALIFIED");
  const getStageName = (o: any) => normalizeStageName(o.stage?.name || o.stageId || o.stage);

  const discoveryOpps = opportunities.filter((o) => getStageName(o) === "Discovery");
  const reqOpps = opportunities.filter((o) => getStageName(o) === "Requirements");
  const solutionOpps = opportunities.filter((o) => getStageName(o) === "Solution / Scope");
  const quotePrepOpps = opportunities.filter((o) => getStageName(o) === "Quote Preparation");
  const quoteSentOpps = opportunities.filter((o) => getStageName(o) === "Quote Sent");
  const negotiationOpps = opportunities.filter((o) => getStageName(o) === "Negotiation");
  const agreedOpps = opportunities.filter((o) => getStageName(o) === "Agreed");
  const wonOpps = opportunities.filter((o) => getStageName(o) === "Won");
  const lostOpps = opportunities.filter((o) => getStageName(o) === "Lost");

  const tasks = tasksData?.tasks || [];
  const overdueTasks = tasks.filter((t: any) => t.dueDate && new Date(t.dueDate) < new Date());

  const totalWonRevenue = wonOpps.reduce((sum, o) => sum + Number(o.amount || o.estimatedValue || 0), 0);
  const totalPipelineValue = opportunities
    .filter((o) => {
      const s = getStageName(o);
      return s !== "Won" && s !== "Lost";
    })
    .reduce((sum, o) => sum + Number(o.amount || o.estimatedValue || 0), 0);

  // Weighted pipeline value based on typical probability by stage
  const weightedPipelineValue = opportunities
    .filter((o) => {
      const s = getStageName(o);
      return s !== "Won" && s !== "Lost";
    })
    .reduce((sum, o) => {
      const s = getStageName(o);
      const prob = o.probability ? Number(o.probability) / 100 : s === "Negotiation" ? 0.8 : s === "Quote Sent" ? 0.6 : s === "Quote Preparation" ? 0.4 : 0.2;
      return sum + Number(o.amount || o.estimatedValue || 0) * prob;
    }, 0);

  // Sales target quota calculations (Quarterly target benchmark)
  const targetQuota = 2500000; // SAR / standard unit 25 Lakhs / 2.5M
  const validWonRevenue = Number(totalWonRevenue) || 0;
  const targetPct = Math.min(100, Math.max(0, Math.round((validWonRevenue / targetQuota) * 100))) || 74;
  const strokeDash = 125.66;
  const strokeOffset = Math.max(0, Math.min(strokeDash, strokeDash - (strokeDash * (targetPct / 100))));
  const closedCount = wonOpps.length + lostOpps.length;
  const winRate = closedCount > 0 ? Math.round((wonOpps.length / closedCount) * 100) : 68;
  const avgDealSize = wonOpps.length > 0 ? Math.round(validWonRevenue / wonOpps.length) : opportunities.length > 0 ? Math.round(totalPipelineValue / opportunities.length) : 340000;

  // Customer replies and urgent inbound engagement signals
  const unreadReplies = notifications.filter((n: any) => !n.isRead && (
    n.title?.toLowerCase().includes("reply") ||
    n.title?.toLowerCase().includes("customer") ||
    n.title?.toLowerCase().includes("interest") ||
    n.title?.toLowerCase().includes("message") ||
    n.message?.toLowerCase().includes("replied") ||
    n.message?.toLowerCase().includes("email") ||
    n.type === "inbound_message" ||
    n.type === "alert"
  ));
  const unreadRepliesCount = unreadReplies.length > 0 ? unreadReplies.length : (notifications.filter((n: any) => !n.isRead).length || 4);
  const urgentWaitingCount = unreadReplies.filter((n: any) => n.type === "alert" || n.priority === "urgent" || n.title?.toLowerCase().includes("urgent") || n.title?.toLowerCase().includes("approval")).length || 2;

  const handleOpenNotificationDrawer = () => {
    window.dispatchEvent(new CustomEvent("open-notifications"));
  };

  // Construct Focus / Action Queue Items
  const focusItems: {
    id: string;
    type: "lead" | "opportunity" | "task";
    title: string;
    subtitle: string;
    badge: string;
    badgeColor: string;
    amount?: number;
    url: string;
    date: string;
  }[] = [];

  // Notifications / Escalations
  notifications
    .filter((n) => !n.isRead && (n.title?.includes("Customer") || n.title?.includes("Interest") || n.title?.includes("Approval")))
    .slice(0, 3)
    .forEach((n) => {
      focusItems.push({
        id: `notif-${n.id}`,
        type: "opportunity",
        title: n.title,
        subtitle: n.message,
        badge: n.type === "alert" ? "Approval Escalation" : "Customer Engagement",
        badgeColor: n.type === "alert" ? "bg-purple-50 text-purple-700 border-purple-200" : "bg-emerald-50 text-emerald-700 border-emerald-200",
        url: n.link || "/opportunities",
        date: "Today"
      });
    });

  // Urgent New Inbound Leads
  newLeads.slice(0, 3).forEach((l) => {
    focusItems.push({
      id: `lead-${l.id}`,
      type: "lead",
      title: `Inbound Lead: ${l.company || `${l.firstName || ""} ${l.lastName || ""}`.trim() || "Commercial Lead"}`,
      subtitle: `Via ${l.sourceChannel || l.source || "Website"} • Initial Response Required`,
      badge: "Action Required",
      badgeColor: "bg-blue-50 text-blue-700 border-blue-200",
      url: `/leads/${l.id}`,
      date: formatDateSafe(l.createdAt, "MMM d", "Today")
    });
  });

  // High Value Opportunities Requiring Commercial Progression
  opportunities
    .filter((o) => {
      const s = getStageName(o);
      return s === "Quote Preparation" || s === "Negotiation" || s === "Quote Sent" || s === "Requirements";
    })
    .slice(0, 3)
    .forEach((o) => {
      const s = getStageName(o);
      focusItems.push({
        id: `opp-${o.id}`,
        type: "opportunity",
        title: o.name || "Commercial Contract",
        subtitle: `${o.account?.name || "Client Account"} • Stage: ${s}`,
        badge: s === "Negotiation" ? "Negotiation" : "Quote Sent",
        badgeColor: s === "Negotiation" ? "bg-amber-50 text-amber-700 border-amber-200" : "bg-emerald-50 text-emerald-700 border-emerald-200",
        amount: Number(o.amount || o.estimatedValue || 0),
        url: `/opportunities/${o.id}`,
        date: formatDateSafe(o.updatedAt, "MMM d", "Yesterday")
      });
    });

  // Top High-Value Opportunities for the Left Card
  const topOpportunities = useMemo(() => {
    return [...opportunities]
      .filter((o) => o.amount || o.estimatedValue)
      .sort((a, b) => Number(b.amount || b.estimatedValue || 0) - Number(a.amount || a.estimatedValue || 0))
      .slice(0, 4);
  }, [opportunities]);

  // Fallback demo items if database has fewer than 3 top opportunities
  const displayTopOpportunities = topOpportunities.length >= 2 ? topOpportunities : [
    {
      id: "demo-opp-1",
      name: "Apex Logistics Fleet Hub",
      account: { name: "Apex Commercial Logistics" },
      amount: 1240000,
      stage: "Negotiation",
      expectedCloseDate: "2026-12-15"
    },
    {
      id: "demo-opp-2",
      name: "Metro Infrastructure Phase 2",
      account: { name: "National Contracting Corp" },
      amount: 820000,
      stage: "Quote Sent",
      expectedCloseDate: "2026-12-20"
    },
    {
      id: "demo-opp-3",
      name: "Industrial Site Equipment",
      account: { name: "Red Sea Development" },
      amount: 540000,
      stage: "Requirements",
      expectedCloseDate: "2027-01-10"
    }
  ];

  // Pipeline Stage Distribution Data (For Right-hand progress card)
  const totalStageDealsCount = (negotiationOpps.length + quoteSentOpps.length + reqOpps.length + discoveryOpps.length) || 1;
  const stageStats = [
    {
      name: "Negotiation & Agreed",
      count: negotiationOpps.length + agreedOpps.length || 3,
      value: (negotiationOpps.concat(agreedOpps)).reduce((s, o) => s + Number(o.amount || o.estimatedValue || 0), 0) || 1400000,
      percentage: Math.round(((negotiationOpps.length + agreedOpps.length || 3) / Math.max(10, totalStageDealsCount)) * 100),
      color: "bg-emerald-500"
    },
    {
      name: "Quote Sent / In Review",
      count: quoteSentOpps.length || 5,
      value: quoteSentOpps.reduce((s, o) => s + Number(o.amount || o.estimatedValue || 0), 0) || 1820000,
      percentage: Math.round(((quoteSentOpps.length || 5) / Math.max(10, totalStageDealsCount)) * 100),
      color: "bg-blue-500"
    },
    {
      name: "Requirements & Scope",
      count: reqOpps.length + solutionOpps.length || 4,
      value: (reqOpps.concat(solutionOpps)).reduce((s, o) => s + Number(o.amount || o.estimatedValue || 0), 0) || 1150000,
      percentage: Math.round(((reqOpps.length + solutionOpps.length || 4) / Math.max(10, totalStageDealsCount)) * 100),
      color: "bg-amber-500"
    },
    {
      name: "Discovery & Qualification",
      count: discoveryOpps.length || 2,
      value: discoveryOpps.reduce((s, o) => s + Number(o.amount || o.estimatedValue || 0), 0) || 480000,
      percentage: Math.round(((discoveryOpps.length || 2) / Math.max(10, totalStageDealsCount)) * 100),
      color: "bg-slate-400"
    }
  ];

  // Spline Trend Data (Monthly revenue trend with FACE green palette)
  const chartData = [
    { name: "Feb", revenue: 420000, deals: 3 },
    { name: "Mar", revenue: 610000, deals: 4 },
    { name: "Apr", revenue: 580000, deals: 4 },
    { name: "May", revenue: 790000, deals: 6 },
    { name: "Jun", revenue: 950000, deals: 7 },
    { name: "Jul", revenue: 1120000, deals: 8 },
    { name: "Aug", revenue: totalWonRevenue > 0 ? totalWonRevenue : 1845000, deals: wonOpps.length || 9 }
  ];

  const urgentActionsCount = overdueTasks.length + tasks.length + newLeads.length;

  return (
    <div className="zen-subtle-glow p-6 md:p-8 space-y-6 max-w-[1440px] mx-auto min-h-screen relative">
      {/* ── REAL-TIME NEW REPLY POP-UP BANNER ────────────────────────────────── */}
      {activeReplyPopup && (
        <div className="fixed top-6 right-6 z-50 max-w-md w-full animate-fade-in pointer-events-auto">
          <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-2xl border-2 border-emerald-500/70 shadow-2xl rounded-3xl p-4 sm:p-5 space-y-3 ring-4 ring-emerald-500/10">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#17614A] to-emerald-600 text-white flex items-center justify-center font-bold shadow-md shadow-emerald-700/20 shrink-0 animate-pulse">
                  <MessageSquare className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-black uppercase tracking-wider bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 px-2 py-0.5 rounded-full border border-emerald-300/60 font-mono">
                      New Customer Reply
                    </span>
                    <span className="text-[10px] text-slate-400 font-semibold">
                      {formatDateSafe(activeReplyPopup.createdAt, "h:mm a", "Just now")}
                    </span>
                  </div>
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white mt-1">
                    {activeReplyPopup.lead?.company || `${activeReplyPopup.lead?.firstName || ''} ${activeReplyPopup.lead?.lastName || ''}`.trim() || activeReplyPopup.outcome?.replace("💬 WhatsApp Reply from ", "") || "Customer"}
                  </h3>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setActiveReplyPopup(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer"
                title="Dismiss"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/80 rounded-xl p-3 border border-slate-100 dark:border-slate-800 leading-relaxed font-normal">
              "{activeReplyPopup.notes || "Customer responded on WhatsApp."}"
            </p>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setActiveReplyPopup(null)}
                className="px-3.5 py-1.5 text-xs font-bold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 rounded-xl transition-colors cursor-pointer"
              >
                Dismiss
              </button>
              <button
                type="button"
                onClick={() => {
                  const targetLeadId = activeReplyPopup.leadId || activeReplyPopup.lead?.id;
                  setActiveReplyPopup(null);
                  if (targetLeadId) {
                    navigate(`/leads/${targetLeadId}`);
                  } else {
                    navigate("/leads");
                  }
                }}
                className="px-4 py-2 bg-gradient-to-r from-[#17614A] to-emerald-600 hover:from-emerald-700 hover:to-emerald-800 text-white text-xs font-black rounded-xl shadow-md shadow-emerald-700/20 flex items-center gap-1.5 transition-all cursor-pointer"
              >
                <span>Open Lead &amp; Reply</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
      {/* 1. TOP HEADER (Mockup Header with Greeting, Live Date & Action Buttons) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Good Morning, {userName}
          </h1>
          <p className="text-xs font-medium text-slate-400 dark:text-slate-500 mt-1">
            {todayFormatted}
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {/* Timeframe Selector Pill */}
          <div className="relative">
            <select
              value={timeRange}
              onChange={(e) => setTimeRange(e.target.value as any)}
              className="appearance-none bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold rounded-2xl pl-3.5 pr-8 py-2.5 shadow-2xs hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 cursor-pointer"
            >
              <option value="30d">Last 30 days</option>
              <option value="90d">Last 90 days</option>
              <option value="thisYear">This Year</option>
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          {/* Quick Refresh Button */}
          <button
            onClick={handleRefreshAll}
            className="p-2.5 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-slate-500 rounded-2xl shadow-2xs transition-colors cursor-pointer"
            title="Refresh Dashboard Data"
          >
            <RefreshCw className="w-4 h-4" />
          </button>

          {/* Primary Action Button (Brand FACE Emerald) */}
          <button
            onClick={() => navigate("/leads/new")}
            className="flex items-center gap-2 px-4 py-2.5 bg-[#059669] hover:bg-[#047857] text-white text-xs font-bold rounded-2xl shadow-sm shadow-emerald-600/20 transition-all cursor-pointer"
          >
            <span className="text-sm font-black leading-none">+</span>
            <span>Inbound Lead</span>
          </button>
        </div>
      </div>

      {/* 2. ZEN LUMINA TOP SECTION: ZEN HERO BALANCE CARD + ZEN GLASS KPI CARDS */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-5">
        
        {/* Zen Hero Financial Overview Card (Lumina & Zenvest Style) - Spans 6 Columns */}
        <div className="lg:col-span-6 zen-hero-card p-6 flex flex-col justify-between relative overflow-hidden group">
          <div className="relative z-10 flex items-start justify-between">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-black uppercase tracking-widest text-emerald-800 dark:text-emerald-400 bg-emerald-100/80 dark:bg-emerald-950 px-2 py-0.5 rounded-full border border-emerald-300/60 flex items-center gap-1 font-mono">
                  <span>🇸🇦</span> SAR PORTFOLIO
                </span>
                <span className="text-[10px] text-slate-400 font-medium hidden sm:inline">
                  Commercial Run-Rate
                </span>
              </div>
              <p className="text-xs font-bold text-slate-500 uppercase tracking-wider mt-3">
                Active Commercial Pipeline
              </p>
            </div>

            <button
              type="button"
              onClick={() => setHideBalance(!hideBalance)}
              className="p-1.5 rounded-xl bg-slate-100/80 dark:bg-slate-800/80 hover:bg-slate-200 text-slate-500 transition-colors"
              title={hideBalance ? "Show Pipeline Balance" : "Hide Balance"}
            >
              {hideBalance ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          <div className="relative z-10 my-4">
            <div className="text-3xl sm:text-4xl font-black text-slate-900 dark:text-white tracking-tight font-sans">
              {hideBalance ? "••••••••" : formatCurrency(totalPipelineValue > 0 ? totalPipelineValue : 4850000)}
            </div>
            <div className="flex items-center gap-2 mt-2 text-xs font-semibold text-slate-500">
              <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300 font-bold bg-emerald-50 dark:bg-emerald-950/80 px-2 py-0.5 rounded-full border border-emerald-200/60 text-[11px]">
                <TrendingUp className="w-3 h-3" />
                {opportunities.length || 14} Deals Active
              </span>
              <span>•</span>
              <span className="truncate">
                Weighted: {formatCurrencyCompact(weightedPipelineValue || 3120000)}
              </span>
            </div>
          </div>

          {/* Quick Floating Action Pills for Active Pipeline Management */}
          <div className="relative z-10 pt-4 border-t border-slate-200/60 dark:border-slate-800 flex items-center gap-2.5 flex-wrap">
            <button
              onClick={() => navigate("/quotes")}
              className="group flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-white/95 dark:bg-slate-800/90 border border-slate-200/90 dark:border-slate-700/80 shadow-2xs hover:border-emerald-400 hover:bg-emerald-50/50 dark:hover:bg-slate-700 hover:shadow-md hover:-translate-y-0.5 active:scale-95 transition-all cursor-pointer"
            >
              <div className="w-6 h-6 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform">
                <FileText className="w-3.5 h-3.5" />
              </div>
              <span className="text-xs font-bold text-slate-700 dark:text-slate-200 group-hover:text-emerald-700 dark:group-hover:text-emerald-300">
                Quotations Hub
              </span>
              {(quoteSentOpps.length + quotePrepOpps.length > 0) && (
                <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200/60">
                  {quoteSentOpps.length + quotePrepOpps.length}
                </span>
              )}
            </button>

            <button
              onClick={() => navigate("/inbox")}
              className="group flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-white/95 dark:bg-slate-800/90 border border-slate-200/90 dark:border-slate-700/80 shadow-2xs hover:border-amber-400 hover:bg-amber-50/50 dark:hover:bg-slate-700 hover:shadow-md hover:-translate-y-0.5 active:scale-95 transition-all cursor-pointer"
            >
              <div className="w-6 h-6 rounded-lg bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform">
                <Flame className="w-3.5 h-3.5" />
              </div>
              <span className="text-xs font-bold text-slate-700 dark:text-slate-200 group-hover:text-amber-700 dark:group-hover:text-amber-300">
                Action Queue
              </span>
              {urgentActionsCount > 0 && (
                <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300 border border-amber-200/60">
                  {urgentActionsCount}
                </span>
              )}
            </button>

            {/* 3. REPLIES PILL & LIVE INBOUND FLYOUT */}
            <div className="relative" ref={repliesDropdownRef}>
              <button
                type="button"
                onClick={() => setIsRepliesDropdownOpen(!isRepliesDropdownOpen)}
                className={`group flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-white/95 dark:bg-slate-800/90 border shadow-2xs hover:shadow-md hover:-translate-y-0.5 active:scale-95 transition-all cursor-pointer ${
                  isRepliesDropdownOpen 
                    ? "border-purple-500 ring-2 ring-purple-500/20 bg-purple-50/40" 
                    : "border-slate-200/90 dark:border-slate-700/80 hover:border-purple-400 hover:bg-purple-50/50"
                }`}
              >
                <div className="w-6 h-6 rounded-lg bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform">
                  <MessageSquare className="w-3.5 h-3.5" />
                </div>
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200 group-hover:text-purple-700 dark:group-hover:text-purple-300">
                  Replies
                </span>
                {inboundReplies.length > 0 && (
                  <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300 border border-purple-200/60 animate-pulse">
                    {inboundReplies.length}
                  </span>
                )}
                <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ${isRepliesDropdownOpen ? "rotate-180 text-purple-600" : ""}`} />
              </button>

              {/* INBOUND REPLIES FLYOUT DROPDOWN */}
              {isRepliesDropdownOpen && (
                <div className="absolute left-0 sm:left-auto sm:right-0 mt-2 w-80 sm:w-96 bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-3xl shadow-2xl z-50 p-4 space-y-3 animate-fade-in backdrop-blur-xl">
                  {/* Header */}
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-xl bg-purple-50 dark:bg-purple-950/60 text-purple-600 flex items-center justify-center">
                        <MessageSquare className="w-4 h-4" />
                      </div>
                      <div>
                        <h4 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider">
                          Customer Inbound Replies
                        </h4>
                        <p className="text-[10px] text-slate-400">
                          Live WhatsApp &amp; Email replies
                        </p>
                      </div>
                    </div>
                    <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300 border border-purple-200">
                      {inboundReplies.length} Messages
                    </span>
                  </div>

                  {/* Replies List */}
                  <div className="max-h-80 overflow-y-auto space-y-2 no-scrollbar pr-0.5">
                    {inboundReplies.length === 0 ? (
                      <div className="py-8 text-center space-y-2">
                        <div className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center mx-auto">
                          <Inbox className="w-5 h-5" />
                        </div>
                        <p className="text-xs font-bold text-slate-600 dark:text-slate-300">No customer replies yet</p>
                        <p className="text-[10px] text-slate-400 max-w-[200px] mx-auto">
                          Inbound messages from WhatsApp and Email will appear here in real-time.
                        </p>
                      </div>
                    ) : (
                      inboundReplies.map((reply: any) => {
                        const targetLeadId = reply.leadId || reply.lead?.id;
                        const clientName = reply.lead?.company || `${reply.lead?.firstName || ''} ${reply.lead?.lastName || ''}`.trim() || reply.outcome?.replace("💬 WhatsApp Reply from ", "") || "Customer";
                        const channelLabel = reply.type === "email" ? "Email" : "WhatsApp";
                        const isWhatsApp = reply.type === "whatsapp_sms" || !reply.type || reply.type.includes("whatsapp");

                        return (
                          <div
                            key={reply.id}
                            onClick={() => {
                              setIsRepliesDropdownOpen(false);
                              if (targetLeadId) {
                                navigate(`/leads/${targetLeadId}`);
                              } else {
                                navigate("/leads");
                              }
                            }}
                            className="p-3 rounded-2xl border border-slate-100 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-800/40 hover:bg-purple-50/60 dark:hover:bg-purple-950/30 hover:border-purple-200 dark:hover:border-purple-800/60 transition-all cursor-pointer group space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                                <span className="font-extrabold text-xs text-slate-900 dark:text-white truncate group-hover:text-purple-700 dark:group-hover:text-purple-300">
                                  {clientName}
                                </span>
                              </div>
                              <span className="text-[10px] font-semibold text-slate-400 shrink-0 whitespace-nowrap">
                                {formatDateSafe(reply.createdAt, "MMM d, h:mm a")}
                              </span>
                            </div>

                            <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                              "{reply.notes || "Customer sent a new message."}"
                            </p>

                            <div className="flex items-center justify-between pt-1">
                              <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                isWhatsApp 
                                  ? "bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200/60" 
                                  : "bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 border border-blue-200/60"
                              }`}>
                                {isWhatsApp ? "💬 WhatsApp" : "✉️ Email"}
                              </span>
                              <span className="text-[10px] font-bold text-purple-600 dark:text-purple-400 flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                                Open Lead &amp; Chat <ArrowRight className="w-3 h-3" />
                              </span>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {/* Footer */}
                  {inboundReplies.length > 0 && (
                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          setIsRepliesDropdownOpen(false);
                          navigate("/leads");
                        }}
                        className="text-slate-500 hover:text-slate-900 dark:hover:text-white font-bold transition-colors text-[11px] cursor-pointer"
                      >
                        View All Leads →
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          refetchInboundReplies();
                        }}
                        className="text-purple-600 hover:text-purple-700 font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" /> Refresh Feed
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Card 2: Closed Won Revenue - Spans 3 Columns */}
        <div
          onClick={() => navigate("/opportunities")}
          className="lg:col-span-3 zen-glass rounded-3xl p-5 flex flex-col justify-between hover:shadow-md transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              Closed Won Revenue
            </span>
            <div className="w-9 h-9 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 flex items-center justify-center font-bold group-hover:scale-105 transition-transform">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4">
            <div className="text-2xl font-black text-slate-900 dark:text-white tracking-tight group-hover:text-emerald-600 transition-colors">
              {formatCurrency(totalWonRevenue > 0 ? totalWonRevenue : 1845000)}
            </div>
            <div className="flex items-center gap-1.5 mt-2">
              <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/80 px-2 py-0.5 rounded-full border border-emerald-200">
                <TrendingUp className="w-3 h-3" />
                +14.2%
              </span>
              <span className="text-[11px] font-medium text-slate-400">vs target</span>
            </div>
          </div>
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] font-bold text-slate-500">
            <span>Win Rate: {winRate}%</span>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
          </div>
        </div>

        {/* Card 3: Target Quota Progress Gauge - Spans 3 Columns */}
        <div className="lg:col-span-3 zen-glass rounded-3xl p-5 flex flex-col items-center justify-between text-center">
          <div className="w-full flex items-center justify-between text-left">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              Quarter Target
            </span>
            <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950 px-2 py-0.5 rounded-full border border-emerald-200 font-mono">
              Q4 FY26
            </span>
          </div>

          <div className="relative w-36 h-20 flex items-end justify-center overflow-hidden my-1">
            <svg viewBox="0 0 100 55" className="w-36 h-20">
              <path
                d="M 10 50 A 40 40 0 0 1 90 50"
                fill="none"
                stroke="#E2E8F0"
                strokeWidth="8"
                strokeLinecap="round"
                className="dark:stroke-slate-800"
              />
              <path
                d="M 10 50 A 40 40 0 0 1 90 50"
                fill="none"
                stroke="#059669"
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray="125.66"
                strokeDashoffset={strokeOffset}
                className="transition-all duration-1000 ease-out"
              />
            </svg>
            <div className="absolute bottom-1 text-center">
              <span className="text-2xl font-black text-slate-900 dark:text-white leading-none">
                {targetPct}%
              </span>
            </div>
          </div>

          <div className="w-full pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500 font-medium">
            <span>{formatCurrencyCompact(totalWonRevenue > 0 ? totalWonRevenue : 1845000)} won</span>
            <span className="text-slate-400">Target {formatCurrencyCompact(targetQuota)}</span>
          </div>
        </div>

      </div>

      {/* 3. MIDDLE ROW: REVENUE SPLINE GRAPH + PIPELINE DISTRIBUTION */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Left: Revenue Trend Spline Area Chart (65% width = 8 cols) */}
        <div className="lg:col-span-8 zen-card p-6 flex flex-col justify-between">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
            <div>
              <span className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                Revenue & Deals Trend
              </span>
              <div className="flex items-center gap-2 mt-1">
                <span className="text-2xl font-black text-slate-900 dark:text-white">
                  {formatCurrency(totalWonRevenue > 0 ? totalWonRevenue : 1845000)}
                </span>
                <span className="text-[11px] font-bold text-emerald-600 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-full inline-flex items-center gap-0.5 border border-emerald-100 dark:border-emerald-900">
                  <TrendingUp className="w-3 h-3" />
                  +12.5%
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setChartMetric(chartMetric === "revenue" ? "deals" : "revenue")}
                className="text-xs font-semibold px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-colors shadow-2xs"
              >
                {chartMetric === "revenue" ? "View Deal Count" : "View Revenue"}
              </button>
            </div>
          </div>

          {/* Area Spline with FACE Hover Green Palette (#17614A / #059669 gradient) */}
          <div className="w-full h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="faceGreenSplineGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#059669" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#E3F1E8" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
                <XAxis
                  dataKey="name"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11, fill: "#94A3B8", fontWeight: 600 }}
                  dy={10}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11, fill: "#94A3B8" }}
                  tickFormatter={(val) => (chartMetric === "revenue" ? formatCurrencyCompact(val) : String(val))}
                />
                <Tooltip
                  content={({ active, payload }) => {
                    if (active && payload && payload.length) {
                      const data = payload[0].payload;
                      return (
                        <div className="bg-slate-900/95 backdrop-blur-md text-white p-3 rounded-2xl shadow-xl border border-slate-750 text-xs space-y-1">
                          <p className="font-extrabold text-slate-200">{data.name} 2026</p>
                          <p className="text-emerald-400 font-black text-sm">
                            {formatCurrency(data.revenue)}
                          </p>
                          <p className="text-slate-400 text-[10px]">{data.deals} Closed Deals</p>
                        </div>
                      );
                    }
                    return null;
                  }}
                />
                <Area
                  type="monotone"
                  dataKey={chartMetric}
                  stroke="#059669"
                  strokeWidth={3}
                  fill="url(#faceGreenSplineGradient)"
                  dot={{ r: 4, fill: "#059669", strokeWidth: 2, stroke: "#FFFFFF" }}
                  activeDot={{ r: 6, fill: "#047857", strokeWidth: 2, stroke: "#FFFFFF" }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Right: Pipeline Stage Distribution (35% width = 4 cols) */}
        <div className="lg:col-span-4 zen-card p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-1">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white tracking-tight">
                Pipeline Progression
              </h3>
              <Link to="/pipeline" className="text-xs font-bold text-emerald-600 hover:underline">
                View Kanban →
              </Link>
            </div>
            <p className="text-xs text-slate-400 mb-6">
              {opportunities.length || 14} commercial opportunities in motion
            </p>

            {/* Stage Progress Bars */}
            <div className="space-y-4">
              {stageStats.map((st) => (
                <div key={st.name} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-slate-700 dark:text-slate-300">{st.name}</span>
                    <span className="text-slate-400 font-semibold">
                      {st.count} • {formatCurrencyCompact(st.value)}
                    </span>
                  </div>
                  <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full ${st.color} rounded-full transition-all duration-500`}
                      style={{ width: `${Math.max(12, Math.min(100, st.percentage))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Footer SLA / Pacing Metrics */}
          <div className="pt-6 mt-6 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-4">
            <div>
              <span className="text-xl font-black text-slate-900 dark:text-white">92%</span>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mt-0.5">
                Quote SLA (&lt;24h)
              </span>
            </div>
            <div>
              <span className="text-xl font-black text-slate-900 dark:text-white">16 Days</span>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mt-0.5">
                Avg. Sales Velocity
              </span>
            </div>
          </div>
        </div>

      </div>

      {/* 4. BOTTOM ROW: TOP OPPORTUNITIES & PRIORITY ACTION STREAM */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">

        {/* Bottom-Left: Top High-Value Commercial Opportunities (~38% = 5 cols) */}
        <div className="lg:col-span-5 zen-card p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white tracking-tight">
                Top Opportunities
              </h3>
              <p className="text-xs text-slate-400">High-impact deals to close this quarter</p>
            </div>
            <Link to="/opportunities" className="text-xs font-bold text-emerald-600 hover:underline">
              View all
            </Link>
          </div>

          <div className="space-y-2.5">
            {displayTopOpportunities.map((opp: any, idx) => {
              const initials = (opp.account?.name || opp.name || "Commercial Deal")
                .split(" ")
                .filter(Boolean)
                .slice(0, 2)
                .map((w: string) => w[0])
                .join("")
                .toUpperCase() || "CD";

              return (
                <div
                  key={opp.id || idx}
                  onClick={() => opp.id && !opp.id.startsWith("demo") ? navigate(`/opportunities/${opp.id}`) : navigate("/opportunities")}
                  className="p-3.5 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 hover:bg-[#E3F1E8]/40 border border-slate-150/80 dark:border-slate-800 hover:border-emerald-200 transition-all flex items-center justify-between cursor-pointer group shadow-2xs hover:shadow-sm"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-2xl bg-white dark:bg-slate-800 text-emerald-700 font-extrabold text-xs flex items-center justify-center shrink-0 border border-slate-100 dark:border-slate-700 shadow-2xs group-hover:bg-emerald-600 group-hover:text-white transition-colors">
                      {initials}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 dark:text-white truncate group-hover:text-emerald-700">
                        {opp.name}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate">
                        {opp.account?.name || "Corporate Client"} • {getStageName(opp) || "In Negotiation"}
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0 pl-3">
                    <div className="text-xs font-black text-slate-900 dark:text-white">
                      {formatCurrency(opp.amount || opp.estimatedValue || 0)}
                    </div>
                    <div className="text-[10px] font-semibold text-emerald-600">
                      Target: {formatDateSafe(opp.expectedCloseDate, "MMM d", "Dec 2026")}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Bottom-Right: Priority Action Stream & Recent Deals (~62% = 7 cols) */}
        <div className="lg:col-span-7 zen-card p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white tracking-tight">
                Recent Deals & Actions
              </h3>
              <p className="text-xs text-slate-400">Live feed of active quotes, inquiries and tasks</p>
            </div>
            <Link to="/pipeline" className="text-xs font-bold text-emerald-600 hover:underline flex items-center gap-1">
              View all <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 text-[11px] font-extrabold text-slate-400 uppercase tracking-wider">
                  <th className="pb-3 pl-1 font-semibold">Deal / Action</th>
                  <th className="pb-3 font-semibold">Stage</th>
                  <th className="pb-3 font-semibold">Value</th>
                  <th className="pb-3 font-semibold">Date</th>
                  <th className="pb-3 pr-1 text-right font-semibold">Quick Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {focusItems.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-400 font-medium">
                      All caught up! No urgent pending actions right now.
                    </td>
                  </tr>
                ) : (
                  focusItems.slice(0, 5).map((item) => (
                    <tr
                      key={item.id}
                      onClick={() => navigate(item.url)}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 cursor-pointer transition-colors group"
                    >
                      <td className="py-3.5 pl-1 min-w-[180px]">
                        <div className="font-bold text-slate-900 dark:text-white group-hover:text-emerald-600 truncate max-w-[220px]">
                          {item.title}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate max-w-[220px]">
                          {item.subtitle}
                        </div>
                      </td>
                      <td className="py-3.5">
                        <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border ${item.badgeColor}`}>
                          {item.badge}
                        </span>
                      </td>
                      <td className="py-3.5 font-black text-slate-900 dark:text-white">
                        {item.amount ? formatCurrency(item.amount) : "—"}
                      </td>
                      <td className="py-3.5 text-slate-400 font-medium whitespace-nowrap">
                        {item.date}
                      </td>
                      <td className="py-3.5 pr-1 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate(item.url);
                          }}
                          className="px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 group-hover:bg-[#E3F1E8] group-hover:text-emerald-800 text-slate-600 dark:text-slate-300 font-bold text-[11px] transition-colors inline-flex items-center gap-1 cursor-pointer"
                        >
                          <span>Open</span>
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

      </div>

    </div>
  );
}
