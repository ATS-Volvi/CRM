import { useState, useRef } from "react";

import { useAuth } from "../context/AuthContext";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { FileText, Download, CheckCircle2, Clock, Plus, Calendar, X, Search } from "lucide-react";
import { formatCurrency, formatCurrencyCompact } from "../utils/currency";
import { downloadAuthenticatedFile } from "../utils/download";
import { QuoteBillModal } from "../components/QuoteBillModal";
import { KpiCardStrip } from "../components/KpiCardStrip";
import { apiClient } from "../lib/apiClient";

export default function QuoteHistory() {
  const { token } = useAuth();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState(""); // fires after 300ms pause
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [status, setStatus] = useState("All Statuses");
  const [valueBand, setValueBand] = useState("");
  const [category, setCategory] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [poModalQuote, setPoModalQuote] = useState<any | null>(null);
  const [poNumberInput, setPoNumberInput] = useState("");
  const [viewQuoteId, setViewQuoteId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const [showDates, setShowDates] = useState(false);
  const [isSimpleView, setIsSimpleView] = useState(true);

  // Debounce search — only fire API after user pauses 300ms
  const handleSearchChange = (value: string) => {
    setSearch(value);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => setDebouncedSearch(value), 300);
  };

  const { data: quotes, isLoading, refetch } = useQuery<any[]>({
    queryKey: ["quotes", debouncedSearch, status, valueBand, category, startDate, endDate],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (debouncedSearch) params.append("search", debouncedSearch);
      if (status && status !== "All Statuses") params.append("status", status);
      if (valueBand) params.append("valueBand", valueBand);
      if (category) params.append("category", category);
      if (startDate) params.append("startDate", startDate);
      if (endDate) params.append("endDate", endDate);

      const res = await fetch(`/api/v1/quotes?${params.toString()}`, {
        headers: { "Authorization": `Bearer ${token}` }
      });
      if (!res.ok) throw new Error("Failed to fetch quotes");
      return res.json();
    }
  });

  const totalPages = quotes ? Math.ceil(quotes.length / pageSize) : 1;
  const paginatedQuotes = quotes?.slice((page - 1) * pageSize, page * pageSize) || [];

  const invoiceMutation = useMutation({
    queryKey: ["invoiceFromQuote"],
    mutationFn: async (quoteId: string) => {
      const res = await fetch("/api/v1/invoices/from-quote", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` },
        body: JSON.stringify({ quoteId })
      });
      if (!res.ok) throw new Error(await res.text());
      return res.json();
    },
    onSuccess: () => {
      window.location.href = `/invoices`;
    }
  } as any);

  const recordPoMutation = useMutation({
    mutationFn: async ({ quoteId, amount, poNumber }: { quoteId: string; amount: number; poNumber: string }) => {
      const res = await fetch("/api/v1/purchase-orders", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` },
        body: JSON.stringify({ quoteId, amount, poNumber })
      });
      if (!res.ok) throw new Error(await res.text());
      return res.json();
    },
    onSuccess: () => {
      alert("Purchase Order recorded successfully!");
      refetch();
    },
    onError: (err: any) => {
      alert("Error: " + err.message);
    }
  });

  const handleExport = async () => {
    const params = new URLSearchParams();
    if (search) params.append("search", search);
    if (status && status !== "All Statuses") params.append("status", status);
    if (valueBand) params.append("valueBand", valueBand);
    if (category) params.append("category", category);
    if (startDate) params.append("startDate", startDate);
    if (endDate) params.append("endDate", endDate);

    try {
      const res = await fetch(`/api/v1/exports/quotes?${params.toString()}`, {
        headers: { "Authorization": `Bearer ${token}` }
      });
      if (!res.ok) throw new Error("Failed to export quotes");
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "quotes_export.csv";
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const STATUS_TABS = [
    { key: "All Statuses", label: "All Quotes" },
    { key: "Draft", label: "Draft" },
    { key: "Pending Approval", label: "Pending" },
    { key: "Approved", label: "Approved" },
    { key: "Accepted", label: "Accepted" },
    { key: "Rejected", label: "Rejected" },
  ];

  const getStatusBadgeClass = (s?: string) => {
    switch (s) {
      case "Approved":
      case "Accepted":
        return "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200/70 dark:border-emerald-800";
      case "Pending":
      case "Pending Approval":
        return "bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200/70 dark:border-amber-800";
      case "Draft":
        return "bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 border-slate-200/80 dark:border-slate-700";
      case "Rejected":
      case "Declined":
        return "bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200/70 dark:border-rose-800";
      default:
        return "bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border-sky-200/70 dark:border-sky-800";
    }
  };

  return (
    <div className="w-full px-6 md:px-8 py-6 space-y-5 bg-[var(--crm-bg-page,#FFFFFF)] dark:bg-slate-950 min-h-screen">
      {/* ── 1. TOP HEADER (Matches Opportunities / Leads) ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center font-bold border border-emerald-200/70 dark:border-emerald-800/80 shadow-2xs">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                Quotes
              </h1>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-0.5">
                Manage commercial proposals, approvals, and client revisions.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {/* Simple / Full Switcher */}
          <div className="flex items-center bg-slate-100/80 dark:bg-slate-800/80 p-1 rounded-2xl border border-slate-200/70 dark:border-slate-700">
            <button
              onClick={() => setIsSimpleView(true)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                isSimpleView
                  ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                  : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
            >
              Simple
            </button>
            <button
              onClick={() => setIsSimpleView(false)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                !isSimpleView
                  ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                  : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
            >
              Full
            </button>
          </div>

          <button
            onClick={handleExport}
            className="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 hover:border-emerald-400/80 dark:hover:border-emerald-600 hover:bg-emerald-50/50 dark:hover:bg-emerald-950/20 flex items-center gap-2 shadow-2xs transition-all cursor-pointer active:scale-95"
          >
            <Download className="w-3.5 h-3.5 text-emerald-600" />
            <span>Export CSV</span>
          </button>

          <button
            onClick={() => (window.location.href = "/quotes/new")}
            className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-[var(--crm-primary,#235347)] hover:bg-[var(--crm-primary-hover,#163832)] flex items-center gap-1.5 shadow-xs hover:shadow transition-all cursor-pointer active:scale-95"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>New Quote</span>
          </button>
        </div>
      </div>

      {/* ── 2. KPI STRIP ── */}
      <KpiCardStrip
        items={[
          {
            label: "Total Quotations",
            value: quotes?.length || 0,
            unit: "active",
            sublabel: "Active list count",
            accent: "blue",
          },
          {
            label: "Total Value",
            value: formatCurrencyCompact(
              quotes?.reduce((acc: number, q: any) => acc + Number(q.totalAmount || 0), 0) || 0
            ),
            unit: "combined",
            sublabel: "Combined value of filtered quotes",
            accent: "emerald",
          },
          {
            label: "Pending Approvals",
            value:
              quotes?.filter((q: any) => q.status === "Pending Approval" || q.status === "Pending")
                .length || 0,
            unit: "pending",
            sublabel: "Requires action",
            accent: "indigo",
          },
          {
            label: "Accepted (Won)",
            value: quotes?.filter((q: any) => q.status === "Accepted").length || 0,
            unit: "won",
            sublabel: "DocuSigned quotes",
            accent: "cyan",
          },
        ]}
      />

      {/* ── 3. UNIFIED FILTER & SEARCH BAR (Matches Opportunities / Leads) ── */}
      <div className="bg-white dark:bg-slate-900 p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        {/* Status Segmented Tabs */}
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar bg-slate-100/90 dark:bg-slate-800/80 p-1 rounded-xl shrink-0">
          {STATUS_TABS.map((tab) => {
            const isSelected = status === tab.key;
            return (
              <button
                key={tab.key}
                onClick={() => {
                  setStatus(tab.key);
                  setPage(1);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                  isSelected
                    ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <span>{tab.label}</span>
                {tab.key === "All Statuses" && (
                  <span
                    className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                      isSelected
                        ? "bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                        : "bg-slate-200/70 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    {quotes?.length || 0}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Search Box */}
        <div className="relative flex-1 sm:max-w-xs w-full">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            type="text"
            placeholder="Search Ref / Client..."
            value={search}
            onChange={(e) => {
              handleSearchChange(e.target.value);
              setPage(1);
            }}
            className="w-full !pl-10 pr-9 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all placeholder:text-slate-400"
          />
          {search && (
            <button
              onClick={() => {
                handleSearchChange("");
                setPage(1);
              }}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 rounded-md cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* ── 4. INLINE FILTER PILLS ROW ── */}
      <div className="flex flex-wrap items-center gap-2 text-xs py-0.5">
        <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mr-1 shrink-0">
          Filter By:
        </span>

        <select
          value={valueBand}
          onChange={(e) => {
            setValueBand(e.target.value);
            setPage(1);
          }}
          className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 rounded-lg py-1.5 px-3 text-xs font-semibold text-slate-600 dark:text-slate-300 focus:ring-2 focus:ring-emerald-500/15 focus:border-emerald-600 outline-none cursor-pointer"
        >
          <option value="">All Value Bands</option>
          <option value="low">Low (≤ $10k)</option>
          <option value="medium">Medium ($10k - $50k)</option>
          <option value="high">High (&gt; $50k)</option>
        </select>

        <select
          value={category}
          onChange={(e) => {
            setCategory(e.target.value);
            setPage(1);
          }}
          className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 rounded-lg py-1.5 px-3 text-xs font-semibold text-slate-600 dark:text-slate-300 focus:ring-2 focus:ring-emerald-500/15 focus:border-emerald-600 outline-none cursor-pointer"
        >
          <option value="">All Categories</option>
          <option value="Standard Tier">Standard Tier</option>
          <option value="Enterprise VIP">Enterprise VIP</option>
          <option value="Premium Modular">Premium Modular</option>
          <option value="Eco Prefab">Eco Prefab</option>
        </select>

        <button
          onClick={() => setShowDates(!showDates)}
          className={`border rounded-lg py-1.5 px-3 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
            showDates
              ? "bg-emerald-50 text-emerald-700 border-emerald-300"
              : "bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50"
          }`}
        >
          <Calendar className="w-3.5 h-3.5 text-slate-400" />
          <span>Date Range</span>
        </button>

        {showDates && (
          <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1 text-xs animate-fade-in">
            <span className="text-[11px] text-slate-400 font-medium">From</span>
            <input
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setPage(1);
              }}
              className="bg-transparent text-xs text-slate-700 dark:text-slate-200 outline-none"
            />
            <span className="text-[11px] text-slate-400 font-medium">To</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setPage(1);
              }}
              className="bg-transparent text-xs text-slate-700 dark:text-slate-200 outline-none"
            />
          </div>
        )}

        <button
          onClick={() => refetch()}
          className="px-3.5 py-1.5 rounded-lg border border-slate-200/80 dark:border-slate-700 text-emerald-700 dark:text-emerald-400 bg-white dark:bg-slate-900 hover:bg-emerald-50/60 text-xs font-semibold transition-all cursor-pointer"
        >
          Apply Filters
        </button>
      </div>

      {/* ── 5. QUOTATIONS TABLE (Matches Opportunities / Leads) ── */}
      <div className="crm-table-card">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="crm-table-head-row select-none">
                <th className="py-3 px-4 text-xs font-medium text-slate-500 dark:text-slate-400">Ref ID</th>
                <th className="py-3 px-4 text-xs font-medium text-slate-500 dark:text-slate-400">Customer / Lead</th>
                <th className="py-3 px-4 text-xs font-medium text-slate-500 dark:text-slate-400">Value</th>
                {!isSimpleView && (
                  <th className="py-3 px-4 text-xs font-medium text-slate-500 dark:text-slate-400">Stage</th>
                )}
                <th className="py-3 px-4 text-xs font-medium text-slate-500 dark:text-slate-400">Status</th>
                {!isSimpleView && (
                  <th className="py-3 px-4 text-xs font-medium text-slate-500 dark:text-slate-400">Expires In</th>
                )}
                <th className="py-3 px-4 text-xs font-medium text-slate-500 dark:text-slate-400 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {isLoading ? (
                <tr>
                  <td colSpan={isSimpleView ? 5 : 7} className="px-6 py-12 text-center text-xs text-slate-400 animate-pulse">
                    Loading quote history...
                  </td>
                </tr>
              ) : !quotes || quotes.length === 0 ? (
                <tr>
                  <td colSpan={isSimpleView ? 5 : 7} className="px-6 py-16 text-center space-y-3">
                    <p className="font-semibold text-sm text-slate-700 dark:text-slate-300">
                      No quotes built yet — start pitching your proposals!
                    </p>
                    <button
                      onClick={() => (window.location.href = "/quotes/new")}
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-[var(--crm-primary,#235347)] hover:bg-[var(--crm-primary-hover,#163832)] text-white text-xs font-semibold rounded-xl shadow-xs cursor-pointer"
                    >
                      + Create First Quote
                    </button>
                  </td>
                </tr>
              ) : (
                paginatedQuotes?.map((quote: any, idx: number) => {
                  const clientName =
                    quote.deal?.lead?.company ||
                    quote.deal?.lead?.firstName + " " + quote.deal?.lead?.lastName ||
                    "Unknown Client";
                  const ownerName = quote.deal?.owner?.name || "Unassigned";
                  const formattedDate = new Date(quote.createdAt).toLocaleDateString();

                  return (
                    <tr
                      key={quote.id || idx}
                      onClick={() => setViewQuoteId(quote.id)}
                      className="cursor-pointer transition-colors duration-150 hover:bg-[#F4FAF6]/70 dark:hover:bg-slate-800/40 group"
                    >
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="text-xs font-semibold text-[#1F6A48] dark:text-emerald-400">
                          {quote.id.substring(0, 8)}
                        </span>
                        <p className="text-[11px] font-normal text-slate-400 mt-0.5">
                          Created: {formattedDate}
                        </p>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-[#DCEFE5] text-[#1F6A48] flex items-center justify-center font-semibold text-xs shrink-0">
                            {clientName.charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-900 dark:text-white group-hover:text-emerald-700 dark:group-hover:text-emerald-400 transition-colors truncate">
                              {clientName}
                            </div>
                            <div className="text-[11px] font-normal text-slate-400 truncate mt-0.5">
                              {ownerName}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap font-semibold text-xs text-slate-900 dark:text-slate-100 tabular-nums">
                        {formatCurrency(quote.totalAmount)}
                      </td>
                      {!isSimpleView && (
                        <td className="py-3.5 px-4">
                          {(() => {
                            const quoteStatus = quote.status || "Draft";
                            const stageName = quote.deal?.stage?.name;
                            let barWidth = "w-1/4";
                            let barColor = "bg-blue-500";
                            let label = stageName || "DRAFT";

                            if (quoteStatus === "Accepted" || stageName === "Won" || stageName === "Closed Won") {
                              barWidth = "w-full";
                              barColor = "bg-emerald-500";
                              label = stageName || "CLOSED WON";
                            } else if (quoteStatus === "Approved") {
                              barWidth = "w-5/6";
                              barColor = "bg-emerald-500";
                              label = stageName || "APPROVED";
                            } else if (quoteStatus === "Pending Approval" || quoteStatus === "Pending") {
                              barWidth = "w-1/2";
                              barColor = "bg-amber-500";
                              label = stageName || "PENDING APPROVAL";
                            } else if (quoteStatus === "Rejected" || quoteStatus === "Declined") {
                              barWidth = "w-full";
                              barColor = "bg-rose-500";
                              label = stageName || "REJECTED";
                            }

                            return (
                              <>
                                <div className="w-28 h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden flex">
                                  <div className={`h-full ${barColor} ${barWidth} transition-all duration-300`} />
                                </div>
                                <p className="text-[10px] font-semibold text-slate-400 mt-1 uppercase tracking-wider">
                                  {label}
                                </p>
                              </>
                            );
                          })()}
                        </td>
                      )}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-lg text-[11px] font-semibold border shadow-2xs ${getStatusBadgeClass(
                            quote.status
                          )}`}
                        >
                          {quote.status}
                        </span>
                      </td>
                      {!isSimpleView && (
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="flex items-center gap-1.5 text-slate-500">
                            <Clock className="w-3.5 h-3.5" />
                            <span className="text-xs font-medium">
                              {quote.expirationDate
                                ? new Date(quote.expirationDate).toLocaleDateString()
                                : "N/A"}
                            </span>
                          </div>
                        </td>
                      )}
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
                          {quote.status !== "Accepted" && quote.status !== "Superseded" && (
                            <button
                              onClick={async (e) => {
                                e.stopPropagation();
                                if (confirm("Simulate client signing this quote via DocuSign?")) {
                                  const res = await fetch(`/api/v1/public/quotes/${quote.id}/sign`, {
                                    method: "POST",
                                    headers: { "Content-Type": "application/json" },
                                    body: JSON.stringify({
                                      signedBy: quote.deal?.lead
                                        ? `${quote.deal.lead.firstName} ${quote.deal.lead.lastName}`
                                        : "Ahmed Al-Farsi",
                                    }),
                                  });
                                  if (res.ok) {
                                    alert("Quote signed successfully!");
                                    queryClient.invalidateQueries({ queryKey: ["quotes"] });
                                  } else {
                                    const errData = await res.json().catch(() => ({}));
                                    alert(
                                      `Failed to sign quote: ${errData.error || res.statusText || "Server error"}`
                                    );
                                  }
                                }
                              }}
                              className="px-2.5 py-1 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800 text-xs font-bold rounded-lg shadow-2xs transition-all active:scale-95 cursor-pointer"
                            >
                              DocuSign
                            </button>
                          )}
                          <button
                            onClick={() => setViewQuoteId(quote.id)}
                            className="px-2.5 py-1 bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 text-slate-700 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700 text-xs font-bold rounded-lg shadow-2xs transition-all active:scale-95 cursor-pointer"
                          >
                            View
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              downloadAuthenticatedFile(
                                `/api/v1/quotes/${quote.id}/pdf`,
                                `Quote_${quote.id.substring(0, 8)}.pdf`,
                                token
                              );
                            }}
                            className="px-2.5 py-1 bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 text-slate-700 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700 text-xs font-bold rounded-lg shadow-2xs transition-all active:scale-95 cursor-pointer"
                          >
                            PDF
                          </button>
                          {quote.status !== "Rejected" && quote.status !== "Declined" && (
                            <button
                              onClick={async (e) => {
                                e.stopPropagation();
                                if (
                                  confirm(
                                    `Mark quote ${quote.id.substring(0, 8)} as declined/rejected by customer?`
                                  )
                                ) {
                                  await apiClient.post(`/api/v1/quotes/${quote.id}/reject`, {
                                    reason: "Price / Commercial terms",
                                  });
                                  queryClient.invalidateQueries({ queryKey: ["quotes"] });
                                }
                              }}
                              className="px-2.5 py-1 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-bold rounded-lg transition-all cursor-pointer"
                              title="Mark Quote as Declined/Rejected"
                            >
                              Reject
                            </button>
                          )}
                          {quote.status === "Approved" && (
                            <>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setPoModalQuote(quote);
                                  setPoNumberInput(
                                    `PO-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`
                                  );
                                }}
                                disabled={recordPoMutation.isPending}
                                className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-lg transition-all shadow-2xs whitespace-nowrap flex items-center gap-1 cursor-pointer"
                              >
                                <Plus className="w-3 h-3" /> Record PO
                              </button>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  invoiceMutation.mutate(quote.id);
                                }}
                                disabled={invoiceMutation.isPending}
                                className="px-2.5 py-1 bg-[var(--crm-primary,#235347)] hover:bg-[var(--crm-primary-hover,#163832)] text-white text-xs font-bold rounded-lg transition-all shadow-2xs whitespace-nowrap cursor-pointer"
                              >
                                Generate Invoice
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="bg-slate-50/50 dark:bg-slate-900/60 px-6 py-3 flex items-center justify-between border-t border-slate-100 dark:border-slate-800">
          <span className="text-xs text-slate-500">
            Showing {quotes?.length ? Math.min((page - 1) * pageSize + 1, quotes.length) : 0} to{" "}
            {Math.min(page * pageSize, quotes?.length || 0)} of {quotes?.length || 0} results
          </span>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page === 1}
              className="px-2.5 py-1 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 transition-colors disabled:opacity-40 cursor-pointer"
            >
              Prev
            </button>
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
              <button
                key={p}
                onClick={() => setPage(p)}
                className={`w-7 h-7 rounded-lg text-xs font-semibold flex items-center justify-center transition-colors cursor-pointer ${
                  page === p
                    ? "bg-[var(--crm-primary,#235347)] text-white"
                    : "text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                {p}
              </button>
            ))}
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page === totalPages}
              className="px-2.5 py-1 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 transition-colors disabled:opacity-40 cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Modern Record Purchase Order (PO) Modal */}
      {poModalQuote && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-surface border border-outline-variant rounded-2xl max-w-md w-full p-6 shadow-2xl animate-in fade-in zoom-in duration-150">
            <div className="flex justify-between items-center pb-3 border-b border-outline-variant">
              <h3 className="text-sm font-bold text-on-surface flex items-center gap-2">
                <FileText className="w-4 h-4 text-amber-600" /> Record Purchase Order (PO)
              </h3>
              <button onClick={() => setPoModalQuote(null)} className="text-slate-400 hover:text-slate-600 p-1 rounded-lg">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="py-4 space-y-3">
              <div className="bg-surface-container-low p-3.5 rounded-xl border border-outline-variant/60 text-xs text-on-surface-variant space-y-1.5">
                <div className="flex justify-between"><span className="font-semibold text-slate-500">Customer / Lead:</span> <span className="font-bold text-on-surface">{poModalQuote.deal?.lead ? `${poModalQuote.deal.lead.firstName} ${poModalQuote.deal.lead.lastName}` : "Client"}</span></div>
                <div className="flex justify-between"><span className="font-semibold text-slate-500">Quote Ref:</span> <span className="font-mono text-on-surface">{poModalQuote.quoteNumber || "QT-2026-00159"}</span></div>
                <div className="flex justify-between"><span className="font-semibold text-slate-500">Total Value:</span> <span className="font-bold text-green-700">{formatCurrency(poModalQuote.totalAmount || 24000)}</span></div>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-on-surface-variant uppercase tracking-wider mb-1.5">
                  Enter Purchase Order (PO) Number
                </label>
                <input
                  type="text"
                  value={poNumberInput}
                  onChange={(e) => setPoNumberInput(e.target.value)}
                  placeholder="e.g. PO-2026-9941"
                  className="w-full px-3.5 py-2.5 border border-outline-variant rounded-xl text-sm bg-surface text-on-surface focus:ring-2 focus:ring-amber-500 font-mono shadow-2xs"
                  autoFocus
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-outline-variant">
              <button
                onClick={() => setPoModalQuote(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-surface-container rounded-lg transition-all"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  if (poNumberInput.trim()) {
                    recordPoMutation.mutate({ quoteId: poModalQuote.id, amount: poModalQuote.totalAmount, poNumber: poNumberInput.trim() });
                    setPoModalQuote(null);
                  }
                }}
                disabled={recordPoMutation.isPending || !poNumberInput.trim()}
                className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-lg shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" /> Confirm & Record PO
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bill Preview Modal Popup */}
      {viewQuoteId && (
        <QuoteBillModal
          quoteId={viewQuoteId}
          onClose={() => setViewQuoteId(null)}
        />
      )}
    </div>
  );
}
