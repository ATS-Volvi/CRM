import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  Building2,
  User,
  Target,
  CheckCircle2,
  ArrowRight,
  X,
  AlertCircle,
  Plus,
  Search
} from "lucide-react";
import { apiClient } from "../lib/apiClient";

interface LeadConversionModalProps {
  isOpen: boolean;
  onClose: () => void;
  lead: {
    id: string;
    firstName: string;
    lastName: string;
    company?: string;
    email?: string;
    phone?: string;
    estimatedValue?: number;
    budgetRange?: string;
    assignedToId?: string;
    leadScore?: number;
    accountId?: string;
    expectedValue?: number;
    requirements?: string;
    qualificationData?: any;
  };
  discoverySummary?: string;
  onConverted?: (result: any) => void;
}

export const LeadConversionModal: React.FC<LeadConversionModalProps> = ({
  isOpen,
  onClose,
  lead,
  discoverySummary,
  onConverted
}) => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conversionSuccess, setConversionSuccess] = useState<any | null>(null);

  // Account State
  const [accountMode, setAccountMode] = useState<"existing" | "new">("new");
  const [accounts, setAccounts] = useState<any[]>([]);
  const [selectedAccountId, setSelectedAccountId] = useState<string>(lead.accountId || "");
  const [newAccountName, setNewAccountName] = useState(
    lead.company || `${lead.firstName} ${lead.lastName}`.trim()
  );

  // Contact State
  const [contactMode, setContactMode] = useState<"existing" | "new">("new");
  const [contacts, setContacts] = useState<any[]>([]);
  const [selectedContactId, setSelectedContactId] = useState<string>("");
  const [newContactFirstName, setNewContactFirstName] = useState(lead.firstName || "");
  const [newContactLastName, setNewContactLastName] = useState(lead.lastName || "");
  const [newContactEmail, setNewContactEmail] = useState(lead.email || "");
  const [newContactPhone, setNewContactPhone] = useState(lead.phone || "");

  // Opportunity State
  const [opportunityName, setOpportunityName] = useState(
    `${lead.company || lead.firstName} — Commercial Requirement`
  );
  const [estimatedValue, setEstimatedValue] = useState<number>(
    lead.estimatedValue || (lead.leadScore ? lead.leadScore * 10000 : 500000)
  );
  const [expectedCloseDate, setExpectedCloseDate] = useState<string>(
    new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split("T")[0]
  );
  const [requirementSummary, setRequirementSummary] = useState(
    "Turnkey requirement qualified from pre-sales lead conversation."
  );

  // Fetch candidate existing accounts & sync latest discovery/qualification brief
  useEffect(() => {
    if (isOpen) {
      setError(null);
      setConversionSuccess(null);

      // Sync qualified / 5-Min Discovery Call summary & budget into conversion fields
      const parsedQual =
        typeof lead?.qualificationData === "string"
          ? (() => { try { return JSON.parse(lead.qualificationData); } catch { return {}; } })()
          : lead?.qualificationData || {};
      const syncedReq =
        parsedQual.requirement ||
        lead?.requirements ||
        discoverySummary ||
        "Turnkey requirement qualified from pre-sales lead conversation.";
      setRequirementSummary(syncedReq);

      const syncedVal =
        Number(parsedQual.estimatedValue || parsedQual.budget || lead?.expectedValue || lead?.estimatedValue || 0);
      if (syncedVal > 0) {
        setEstimatedValue(syncedVal);
      }

      apiClient
        .get("/api/v1/accounts?limit=50")
        .then((res: any) => {
          const list = Array.isArray(res) ? res : res.data || [];
          setAccounts(list);
          // Check if existing account matches company name
          if (lead.company) {
            const match = list.find(
              (a: any) => a.name.toLowerCase() === lead.company?.toLowerCase()
            );
            if (match) {
              setSelectedAccountId(match.id);
              setAccountMode("existing");
            }
          }
        })
        .catch((err) => console.error("Error loading accounts:", err));
    }
    // Only reset/initialize when the modal opens — NOT when `lead` refetches after conversion!
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // Fetch candidate contacts if existing account selected
  useEffect(() => {
    if (isOpen && selectedAccountId && accountMode === "existing") {
      apiClient
        .get(`/api/v1/contacts?accountId=${selectedAccountId}`)
        .then((res: any) => {
          const list = Array.isArray(res) ? res : res.data || [];
          setContacts(list);
          if (list.length > 0) {
            const match = list.find(
              (c: any) =>
                (lead.email && c.email === lead.email) ||
                (c.firstName === lead.firstName && c.lastName === lead.lastName)
            );
            if (match) {
              setSelectedContactId(match.id);
              setContactMode("existing");
            }
          }
        })
        .catch((err) => console.error("Error loading contacts:", err));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, selectedAccountId, accountMode]);

  if (!isOpen) return null;

  const handleConvert = async () => {
    setLoading(true);
    setError(null);

    try {
      const reqText = (requirementSummary || "").trim() || (lead.company || "").trim() || "Turnkey requirement qualified from pre-sales lead conversation.";
      const estVal = Number(estimatedValue) || 500000;

      const existingQual =
        typeof lead?.qualificationData === "string"
          ? (() => { try { return JSON.parse(lead.qualificationData); } catch { return {}; } })()
          : lead?.qualificationData || {};

      const payload: any = {
        requirement: reqText,
        estimatedValue: estVal,
        qualificationData: {
          ...existingQual,
          requirement: reqText,
          estimatedValue: estVal,
          budget: lead.budgetRange || existingQual.budget || "Standard",
          timeline: existingQual.timeline || "Within 30 Days",
          decisionMaker: `${newContactFirstName} ${newContactLastName}`.trim() || existingQual.decisionMaker || "Decision Maker",
          notes: `Converted from Lead #${lead.id}`
        }
      };

      if (accountMode === "existing" && selectedAccountId) {
        payload.accountId = selectedAccountId;
      }
      if (contactMode === "existing" && selectedContactId) {
        payload.contactId = selectedContactId;
      }

      const res = await apiClient.post(`/api/v1/leads/${lead.id}/convert`, payload);
      setConversionSuccess(res);
      if (onConverted) onConverted(res);
    } catch (err: any) {
      setError(err.message || "Failed to convert lead into opportunity.");
    } finally {
      setLoading(false);
    }
  };

  const handleOpenOpportunity = () => {
    if (conversionSuccess?.deal?.id) {
      navigate(`/opportunities/${conversionSuccess.deal.id}`);
    } else {
      navigate("/pipeline");
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-6 py-5 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between gap-4 bg-gradient-to-r from-emerald-50/60 via-slate-50 to-blue-50/40 dark:from-slate-800/60 dark:to-slate-900">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-[#1D4ED8] via-[#0D9488] to-[#10B981] text-white flex items-center justify-center shadow-md shadow-emerald-500/20 shrink-0">
              <Target className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-black text-slate-900 dark:text-white tracking-tight">
                  Convert Lead to Opportunity
                </h3>
                <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 uppercase tracking-wider">
                  Conversion Step
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium mt-0.5">
                Transform this qualified enquiry into a formal commercial sales requirement.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-4 flex-1">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Success State */}
          {conversionSuccess ? (
            <div className="py-6 text-center space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto border border-emerald-200 shadow-xs">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <div>
                <h4 className="text-base font-black text-slate-900">Lead Converted Successfully!</h4>
                <p className="text-xs text-slate-500 max-w-md mx-auto mt-1">
                  The pre-sales enquiry has been closed, and unified records have been established:
                </p>
              </div>

              <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200/90 text-left text-xs space-y-2 max-w-md mx-auto">
                <div className="flex items-center gap-2 text-slate-700">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    <strong>Account:</strong> {conversionSuccess.account?.name || newAccountName}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-slate-700">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    <strong>Contact:</strong> {conversionSuccess.contact?.firstName || newContactFirstName}{" "}
                    {conversionSuccess.contact?.lastName || newContactLastName}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-slate-700">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    <strong>Opportunity:</strong> {conversionSuccess.deal?.name || opportunityName}
                  </span>
                </div>
              </div>

              <button
                onClick={handleOpenOpportunity}
                className="mx-auto px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#17614A] to-emerald-600 hover:from-emerald-700 hover:to-emerald-800 text-white text-xs font-bold shadow-md shadow-emerald-600/20 inline-flex items-center gap-2 cursor-pointer transition-all active:scale-95"
              >
                <span>Open Opportunity Workspace</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <>
              {/* SECTION 1: ACCOUNT */}
              <div className="space-y-3 bg-slate-50/80 dark:bg-slate-800/60 border border-slate-200/90 dark:border-slate-700 rounded-2xl p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-black text-slate-800 dark:text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-[#059669]" /> 1. Account (Company)
                  </span>
                  <div className="inline-flex items-center bg-white dark:bg-slate-900 p-0.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setAccountMode("new")}
                      className={`px-2.5 py-1 rounded-md font-bold transition-all cursor-pointer ${
                        accountMode === "new"
                          ? "bg-[#2B5BA8] text-white shadow-2xs"
                          : "text-slate-500 hover:text-slate-800"
                      }`}
                    >
                      Create New
                    </button>
                    <button
                      type="button"
                      onClick={() => setAccountMode("existing")}
                      className={`px-2.5 py-1 rounded-md font-bold transition-all cursor-pointer ${
                        accountMode === "existing"
                          ? "bg-[#2B5BA8] text-white shadow-2xs"
                          : "text-slate-500 hover:text-slate-800"
                      }`}
                    >
                      Select Existing
                    </button>
                  </div>
                </div>

                {accountMode === "new" ? (
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                      Account / Company Name
                    </label>
                    <input
                      type="text"
                      value={newAccountName}
                      onChange={(e) => setNewAccountName(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                      placeholder="e.g. Gulf Manufacturing Co."
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                      Select Existing Account
                    </label>
                    <select
                      value={selectedAccountId}
                      onChange={(e) => setSelectedAccountId(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                    >
                      <option value="">-- Choose Account --</option>
                      {accounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name} ({a.industry || "General"})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {/* SECTION 2: CONTACT */}
              <div className="space-y-3 bg-slate-50/80 dark:bg-slate-800/60 border border-slate-200/90 dark:border-slate-700 rounded-2xl p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-black text-slate-800 dark:text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-[#2B5BA8]" /> 2. Primary Contact
                  </span>
                  {accountMode === "existing" && contacts.length > 0 && (
                    <div className="inline-flex items-center bg-white dark:bg-slate-900 p-0.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setContactMode("new")}
                        className={`px-2.5 py-1 rounded-md font-bold transition-all cursor-pointer ${
                          contactMode === "new"
                            ? "bg-[#2B5BA8] text-white shadow-2xs"
                            : "text-slate-500 hover:text-slate-800"
                        }`}
                      >
                        New Contact
                      </button>
                      <button
                        type="button"
                        onClick={() => setContactMode("existing")}
                        className={`px-2.5 py-1 rounded-md font-bold transition-all cursor-pointer ${
                          contactMode === "existing"
                            ? "bg-[#2B5BA8] text-white shadow-2xs"
                            : "text-slate-500 hover:text-slate-800"
                        }`}
                      >
                        Existing
                      </button>
                    </div>
                  )}
                </div>

                {contactMode === "new" ? (
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                        First Name
                      </label>
                      <input
                        type="text"
                        value={newContactFirstName}
                        onChange={(e) => setNewContactFirstName(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                        Last Name
                      </label>
                      <input
                        type="text"
                        value={newContactLastName}
                        onChange={(e) => setNewContactLastName(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                        Email Address
                      </label>
                      <input
                        type="email"
                        value={newContactEmail}
                        onChange={(e) => setNewContactEmail(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                      />
                    </div>
                  </div>
                ) : (
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                      Select Existing Contact
                    </label>
                    <select
                      value={selectedContactId}
                      onChange={(e) => setSelectedContactId(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                    >
                      <option value="">-- Choose Contact --</option>
                      {contacts.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.firstName} {c.lastName} ({c.email || c.phone || "No direct email"})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {/* SECTION 3: OPPORTUNITY */}
              <div className="space-y-3 bg-slate-50/80 dark:bg-slate-800/60 border border-slate-200/90 dark:border-slate-700 rounded-2xl p-4">
                <span className="text-[11px] font-black text-slate-800 dark:text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
                  <Target className="w-3.5 h-3.5 text-emerald-600" /> 3. Commercial Opportunity
                </span>

                <div className="space-y-2.5">
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                      Opportunity Name
                    </label>
                    <input
                      type="text"
                      value={opportunityName}
                      onChange={(e) => setOpportunityName(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                      placeholder="e.g. SCADA System Modernization Phase 1"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                        Estimated Deal Value (SAR)
                      </label>
                      <input
                        type="number"
                        value={estimatedValue}
                        onChange={(e) => setEstimatedValue(Number(e.target.value))}
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                        Expected Close Date
                      </label>
                      <input
                        type="date"
                        value={expectedCloseDate}
                        onChange={(e) => setExpectedCloseDate(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                      Scope / Requirement Summary
                    </label>
                    <textarea
                      rows={2}
                      value={requirementSummary}
                      onChange={(e) => setRequirementSummary(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-200 resize-none focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                    />
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Modal Footer */}
        {!conversionSuccess && (
          <div className="px-6 py-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2.5 bg-slate-50/70 dark:bg-slate-900/80">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 hover:bg-slate-100 border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConvert}
              disabled={loading || !opportunityName || !estimatedValue}
              className="px-5 py-2 rounded-xl text-xs font-black text-white bg-gradient-to-r from-[#17614A] to-emerald-600 hover:from-emerald-700 hover:to-emerald-800 shadow-md shadow-emerald-600/20 inline-flex items-center gap-1.5 transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
            >
              {loading ? (
                <span>Converting...</span>
              ) : (
                <>
                  <span>Complete Conversion</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
