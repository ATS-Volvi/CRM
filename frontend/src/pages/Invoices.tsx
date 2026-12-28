import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { 
  CheckCircle2, Clock, AlertCircle, 
  Eye, Search
} from "lucide-react";
import { formatCurrency } from "../utils/currency";
import { KpiCardStrip } from "../components/KpiCardStrip";

export default function Invoices() {
  const { token } = useAuth();
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const { data: invoices, isLoading } = useQuery({
    queryKey: ["invoices"],
    queryFn: async () => {
      const res = await fetch("/api/v1/invoices", {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) throw new Error("Failed to fetch invoices");
      return res.json();
    }
  });

  const filteredInvoices = (invoices || []).filter((inv: any) => {
    const company = inv.quote?.deal?.lead?.company || "";
    const contact = `${inv.quote?.deal?.lead?.firstName || ""} ${inv.quote?.deal?.lead?.lastName || ""}`;
    const invNumber = `INV-${inv.id.substring(0, 6)}`.toLowerCase();
    const query = searchQuery.toLowerCase();
    
    const matchesSearch = invNumber.includes(query) || company.toLowerCase().includes(query) || contact.toLowerCase().includes(query);
    const pStatus = (inv.paymentStatus || "unpaid").toLowerCase();
    const matchesStatus = statusFilter === "all" || pStatus === statusFilter;

    return matchesSearch && matchesStatus;
  });

  // Calculate high level metrics
  const totalInvoiced = (invoices || []).reduce((sum: number, inv: any) => sum + (Number(inv.totalAmount || 0) * 1.05), 0);
  const totalCollected = (invoices || []).reduce((sum: number, inv: any) => sum + Number(inv.amountPaid || 0), 0);
  const outstandingBalance = Math.max(0, totalInvoiced - totalCollected);

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-24 gap-3">
        <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
        <p className="text-on-surface-variant text-sm font-medium">Loading invoices & accounts receivable...</p>
      </div>
    );
  }

  return (
    <div className="p-6 md:p-8 max-w-[1440px] mx-auto min-h-screen space-y-6 animate-fade-in">
      
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">Invoices & Receivables</h1>
          <p className="text-sm text-slate-500 mt-0.5">Track billing, invoice line items, real-time payment status, and collected balances.</p>
        </div>
      </div>

      {/* KPI Metrics */}
      <KpiCardStrip
        columns={3}
        items={[
          {
            label: "Total Invoiced",
            value: formatCurrency(totalInvoiced),
            sublabel: `${(invoices || []).length} total invoices issued`,
            accent: "blue",
          },
          {
            label: "Collected Revenue",
            value: formatCurrency(totalCollected),
            sublabel: totalInvoiced > 0 ? `${Math.round((totalCollected / totalInvoiced) * 100)}% collection rate` : "0% collected",
            accent: "emerald",
          },
          {
            label: "Outstanding AR",
            value: formatCurrency(outstandingBalance),
            sublabel: "Pending customer settlement",
            accent: "amber",
          },
        ]}
      />

      {/* Unified Card: Filter Bar + Invoice Table */}
      <div className="crm-table-card">
        <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search invoice ID or client..."
              className="w-full pl-9 pr-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#276A4B]/20 focus:border-[#276A4B] transition-all"
            />
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto flex-wrap">
            <span className="text-xs font-medium text-slate-500">Payment:</span>
            <div className="flex flex-wrap gap-1">
              {["all", "unpaid", "partial", "paid", "overdue"].map((status) => (
                <button
                  key={status}
                  onClick={() => setStatusFilter(status)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-all border ${
                    statusFilter === status
                      ? "bg-[#276A4B] text-white border-[#276A4B] shadow-2xs"
                      : "bg-white dark:bg-slate-900 hover:bg-slate-50 text-slate-600 border-slate-200"
                  }`}
                >
                  {status}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="crm-table-head-row">
                <th className="crm-th">Invoice ID</th>
                <th className="crm-th">Client / Account</th>
                <th className="crm-th">Total (inc. VAT)</th>
                <th className="crm-th">Payment Progress</th>
                <th className="crm-th">Payment Status</th>
                <th className="crm-th">Due Date</th>
                <th className="crm-th text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredInvoices.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-16 text-center space-y-3">
                    <p className="font-medium text-slate-500 text-sm">No invoices match your filter criteria.</p>
                    <Link to="/quotes" className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#276A4B] text-white text-xs font-semibold rounded-xl shadow-2xs hover:bg-[#1E533B] transition-colors">
                      View Quotes to Generate Invoices
                    </Link>
                  </td>
                </tr>
              ) : (
                filteredInvoices.map((invoice: any) => {
                  const invSubtotal = Number(invoice.totalAmount || 0);
                  const invTotal = invSubtotal * 1.05;
                  const invPaid = Number(invoice.amountPaid || 0);
                  const pStatus = (invoice.paymentStatus || "unpaid").toLowerCase();
                  const pct = invTotal > 0 ? Math.min(100, Math.round((invPaid / invTotal) * 100)) : 0;
                  const clientName = invoice.quote?.deal?.lead?.company || "Valued Client";

                  return (
                    <tr key={invoice.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="px-5 py-3.5">
                        <Link to={`/invoices/${invoice.id}`} className="font-mono font-semibold text-[#276A4B] text-xs hover:underline flex items-center gap-1">
                          INV-{invoice.id.substring(0, 6).toUpperCase()}
                        </Link>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <span className="w-7 h-7 rounded-full bg-[#DCEFE5] text-[#1F6A48] text-xs font-semibold flex items-center justify-center shrink-0">
                            {clientName.charAt(0).toUpperCase()}
                          </span>
                          <div>
                            <p className="font-medium text-slate-900 dark:text-slate-100 text-sm">{clientName}</p>
                            <p className="text-xs text-slate-500">
                              {invoice.quote?.deal?.lead?.firstName} {invoice.quote?.deal?.lead?.lastName}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-3.5 font-semibold text-slate-900 dark:text-slate-100 text-sm font-mono tabular-nums">
                        {formatCurrency(invTotal)}
                      </td>
                      <td className="px-5 py-3.5 min-w-[160px]">
                        <div className="space-y-1">
                          <div className="flex justify-between text-[11px] font-medium text-slate-500 tabular-nums">
                            <span>{formatCurrency(invPaid)}</span>
                            <span>{pct}%</span>
                          </div>
                          <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                pStatus === "paid" ? "bg-emerald-500" : pStatus === "partial" ? "bg-amber-500" : "bg-slate-300"
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 text-[11px] font-medium capitalize rounded-full border ${
                          pStatus === "paid"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : pStatus === "partial"
                            ? "bg-amber-50 text-amber-700 border-amber-200"
                            : pStatus === "overdue"
                            ? "bg-rose-50 text-rose-700 border-rose-200"
                            : "bg-slate-100 text-slate-700 border-slate-200"
                        }`}>
                          {pStatus === "paid" && <CheckCircle2 className="w-3 h-3 text-emerald-600" />}
                          {pStatus === "partial" && <Clock className="w-3 h-3 text-amber-600" />}
                          {pStatus === "overdue" && <AlertCircle className="w-3 h-3 text-rose-600" />}
                          {pStatus}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-xs font-medium text-slate-500">
                        {invoice.dueDate ? new Date(invoice.dueDate).toLocaleDateString() : "Net 30"}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <Link
                          to={`/invoices/${invoice.id}`}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white dark:bg-slate-900 hover:bg-slate-50 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium rounded-lg transition-colors"
                        >
                          <Eye className="w-3.5 h-3.5 text-[#276A4B]" /> View & Pay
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
    </div>
  );
}
