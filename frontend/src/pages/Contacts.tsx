import { useQuery } from "@tanstack/react-query";
import { apiClient } from "../lib/apiClient";
import { Mail, Phone, Building, ArrowUpRight } from "lucide-react";
import { KpiCardStrip } from "../components/KpiCardStrip";

export default function Contacts() {
  const { data: contacts, isLoading, error } = useQuery({
    queryKey: ["contacts"],
    queryFn: async () => {
      const res = await apiClient("/api/v1/contacts");
      return res.json();
    },
  });

  if (isLoading) {
    return (
      <div className="flex justify-center items-center h-full">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-[#276749]" />
      </div>
    );
  }

  if (error) {
    return <div className="text-rose-600 p-6 text-xs font-semibold">Error loading contacts</div>;
  }

  const withDealsCount = (contacts || []).filter((c: any) => (c.deals?.length || 0) > 0).length;
  const withEmailCount = (contacts || []).filter((c: any) => Boolean(c.email)).length;

  return (
    <div className="w-full px-6 md:px-8 py-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
            Contacts
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage your global directory of stakeholders, decision makers, and leads.
          </p>
        </div>
      </div>

      <KpiCardStrip
        columns={3}
        items={[
          {
            label: "Total Contacts",
            value: contacts?.length || 0,
            unit: "contacts",
            sublabel: "Stakeholders & decision makers",
            accent: "emerald",
          },
          {
            label: "Active Deal Links",
            value: withDealsCount,
            unit: "linked",
            sublabel: "Contacts tied to deals",
            accent: "blue",
          },
          {
            label: "Reachable Emails",
            value: withEmailCount,
            unit: "verified",
            sublabel: "Contacts with email addresses",
            accent: "indigo",
          },
        ]}
      />

      <div className="crm-table-card">
        <div className="px-5 pt-4 pb-3 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex-1 min-w-[220px] max-w-md">
            <input
              type="text"
              placeholder="Search contacts..."
              className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl py-2 px-3.5 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:ring-2 focus:ring-[#276749]/15 focus:border-[#276749] outline-none transition-all"
            />
          </div>
          <span className="text-xs text-slate-500 font-medium">
            {contacts?.length || 0} total contacts
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="crm-table-head-row">
                <th className="px-6 py-3 text-xs font-medium text-slate-500">Name</th>
                <th className="px-6 py-3 text-xs font-medium text-slate-500">Account</th>
                <th className="px-6 py-3 text-xs font-medium text-slate-500">Contact Info</th>
                <th className="px-6 py-3 text-xs font-medium text-slate-500">Active Deals</th>
                <th className="px-6 py-3 text-xs font-medium text-slate-500 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {contacts?.map((contact: any) => (
                <tr
                  key={contact.id}
                  className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <td className="px-6 py-3.5 whitespace-nowrap">
                    <div className="flex items-center gap-3">
                      <div className="h-8 w-8 shrink-0 flex items-center justify-center rounded-full bg-[#DCEFE5] text-[#1F6A48] font-bold text-xs">
                        {contact.firstName?.charAt(0) || "?"}
                        {contact.lastName?.charAt(0) || ""}
                      </div>
                      <div>
                        <div className="text-xs font-semibold text-slate-900 dark:text-white">
                          {contact.firstName} {contact.lastName}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          Source: {contact.sourceChannel || "Unknown"}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-3.5 whitespace-nowrap">
                    <div className="flex items-center text-xs font-medium text-slate-700 dark:text-slate-200">
                      <Building className="w-3.5 h-3.5 text-slate-400 mr-2 shrink-0" />
                      {contact.account?.name || (
                        <span className="text-slate-400 italic">Unassigned</span>
                      )}
                    </div>
                  </td>
                  <td className="px-6 py-3.5 whitespace-nowrap">
                    <div className="flex flex-col space-y-0.5 text-xs text-slate-600 dark:text-slate-300">
                      <div className="flex items-center">
                        <Mail className="w-3 h-3 text-slate-400 mr-1.5 shrink-0" />
                        <span>{contact.email || "-"}</span>
                      </div>
                      <div className="flex items-center text-[11px] text-slate-500">
                        <Phone className="w-3 h-3 text-slate-400 mr-1.5 shrink-0" />
                        <span>{contact.phone || "-"}</span>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-3.5 whitespace-nowrap">
                    {contact.deals?.length > 0 ? (
                      <span className="px-2.5 py-0.5 inline-flex text-[11px] font-semibold rounded-md bg-emerald-50 text-emerald-700">
                        {contact.deals.length} Deals
                      </span>
                    ) : (
                      <span className="text-xs text-slate-400">No deals</span>
                    )}
                  </td>
                  <td className="px-6 py-3.5 whitespace-nowrap text-right">
                    <button className="px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-lg hover:bg-slate-50 transition-all inline-flex items-center gap-1 cursor-pointer">
                      <span>View</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
              {contacts?.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-xs text-slate-500">
                    No contacts found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
