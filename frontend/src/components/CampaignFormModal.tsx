import React, { useState, useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  X,
  AlertCircle,
  AlertTriangle,
  Sparkles,
  ChevronRight,
  ChevronDown
} from "lucide-react";
import { campaignsApi } from "../api/marketing";
import { Campaign, CampaignStatus } from "../types/marketing";
import { apiClient } from "../lib/apiClient";
import {
  generateCampaignCodeSuggestion,
  validateCampaignCode,
  checkAmbiguousCodeCharacters
} from "../utils/campaignCodeHelper";

interface CampaignFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  campaign?: Campaign | null;
  onSuccess?: (savedCampaign: Campaign) => void;
}

export const NEW_CAMPAIGN_CHANNELS = ["WhatsApp", "Instagram", "Email"] as const;

export interface ChannelOption {
  value: string;
  label: string;
  isLegacy?: boolean;
}

export function getCampaignChannelOptions(
  currentChannel?: string | null,
  isEdit = false
): ChannelOption[] {
  const standardOptions: ChannelOption[] = NEW_CAMPAIGN_CHANNELS.map((ch) => ({
    value: ch,
    label: ch,
    isLegacy: false
  }));

  if (isEdit && currentChannel) {
    const isStandard = NEW_CAMPAIGN_CHANNELS.some(
      (ch) => ch.toLowerCase() === currentChannel.toLowerCase()
    );
    if (!isStandard) {
      return [
        ...standardOptions,
        {
          value: currentChannel,
          label: `${currentChannel} (Legacy)`,
          isLegacy: true
        }
      ];
    }
  }

  return standardOptions;
}

const PLATFORMS = [
  "Direct",
  "Google Ads",
  "Meta / Facebook",
  "Instagram",
  "LinkedIn Ads",
  "Twitter / X",
  "WhatsApp Business",
  "Email Newsletter",
  "Organic Search",
  "Event / Expo",
  "Other"
];

const STATUSES: { value: CampaignStatus; label: string; description: string }[] = [
  { value: "DRAFT", label: "Draft", description: "Planning stage, not yet receiving traffic" },
  { value: "ACTIVE", label: "Active", description: "Currently live and receiving inbound leads" },
  { value: "PAUSED", label: "Paused", description: "Temporarily stopped media spend" },
  { value: "COMPLETED", label: "Completed", description: "Concluded campaign run" },
  { value: "CANCELLED", label: "Cancelled", description: "Terminated or abandoned campaign" },
];

const CURRENCIES = ["INR", "SAR", "USD", "EUR", "AED"];

export function CampaignFormModal({
  isOpen,
  onClose,
  campaign,
  onSuccess
}: CampaignFormModalProps) {
  const queryClient = useQueryClient();
  const isEdit = Boolean(campaign && campaign.id);

  // Form states
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [isCodeManuallyEdited, setIsCodeManuallyEdited] = useState(false);
  const [description, setDescription] = useState("");
  const [channel, setChannel] = useState("WhatsApp");
  const [platform, setPlatform] = useState("Direct");
  const [status, setStatus] = useState<CampaignStatus>("DRAFT");
  const [budget, setBudget] = useState<string>("");
  const [actualSpend, setActualSpend] = useState<string>("");
  const [currency, setCurrency] = useState("SAR");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [targetAudience, setTargetAudience] = useState("");
  const [objective, setObjective] = useState("");
  const [ownerId, setOwnerId] = useState("");

  // Validation, Error & Progressive Disclosure states
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [isEditingCode, setIsEditingCode] = useState(false);
  const [showMoreDetails, setShowMoreDetails] = useState(false);

  // Fetch campaigns for code uniqueness validation & suggestions
  const { data: allCampaignsData } = useQuery({
    queryKey: ["campaigns-for-code-validation"],
    queryFn: () => campaignsApi.getCampaigns({ limit: 150 }),
    enabled: isOpen
  });

  const existingCampaignList = (allCampaignsData?.data || []) as Campaign[];
  const existingCampaignCodes = existingCampaignList.map((c) => c.code).filter(Boolean);

  // Channel options: WhatsApp, Instagram, Email for new campaigns; legacy preserved on edit
  const channelOptions = getCampaignChannelOptions(campaign?.channel, isEdit);

  const currencyOptions = CURRENCIES.includes(currency)
    ? CURRENCIES
    : [currency, ...CURRENCIES];

  // Fetch salespersons/users for owner selection
  const { data: salespersons = [] } = useQuery({
    queryKey: ["salespersons-for-campaign-owner"],
    queryFn: async () => {
      try {
        const res = await apiClient.get<any[]>("/api/v1/salespersons");
        return Array.isArray(res) ? res : (res as any)?.data || [];
      } catch (e) {
        return [];
      }
    },
    enabled: isOpen
  });

  // Populate or reset form on open / campaign change
  useEffect(() => {
    if (isOpen) {
      setFormErrors({});
      setServerError(null);

      if (campaign) {
        setName(campaign.name || "");
        setCode(campaign.code || "");
        setIsCodeManuallyEdited(true);
        setDescription(campaign.description || "");
        setChannel(campaign.channel || "WhatsApp");
        setPlatform(campaign.platform || "Direct");
        setStatus(campaign.status || "DRAFT");
        setBudget(campaign.budget !== undefined && campaign.budget !== null ? String(campaign.budget) : "");
        setActualSpend(campaign.actualSpend !== undefined && campaign.actualSpend !== null ? String(campaign.actualSpend) : "");
        setCurrency(campaign.currency || "INR");
        setStartDate(campaign.startDate ? campaign.startDate.split("T")[0] : "");
        setEndDate(campaign.endDate ? campaign.endDate.split("T")[0] : "");
        setTargetAudience(campaign.targetAudience || "");
        setObjective(campaign.objective || "");
        setOwnerId(campaign.ownerId || (campaign as any).owner?.id || "");
        setIsEditingCode(false);
        setShowMoreDetails(
          Boolean(
            campaign.description ||
            campaign.targetAudience ||
            campaign.objective ||
            campaign.ownerId ||
            (campaign.platform && campaign.platform !== "Direct")
          )
        );
      } else {
        setName("");
        setIsCodeManuallyEdited(false);
        const initialSuggestion = generateCampaignCodeSuggestion("", "WhatsApp", existingCampaignCodes);
        setCode(initialSuggestion);
        setDescription("");
        setChannel("WhatsApp");
        setPlatform("Direct");
        setStatus("DRAFT");
        setBudget("");
        setActualSpend("");
        setCurrency("SAR");
        setStartDate("");
        setEndDate("");
        setTargetAudience("");
        setObjective("");
        setOwnerId("");
        setIsEditingCode(false);
        setShowMoreDetails(false);
      }
    }
  }, [isOpen, campaign]);

  // Auto-suggest code on name or channel change for new campaigns (if not manually edited)
  const handleNameChange = (newName: string) => {
    setName(newName);
    if (formErrors.name) setFormErrors((prev) => ({ ...prev, name: "" }));
    if (!isEdit && !isCodeManuallyEdited) {
      const suggestion = generateCampaignCodeSuggestion(newName, channel, existingCampaignCodes);
      setCode(suggestion);
      if (formErrors.code) setFormErrors((prev) => ({ ...prev, code: "" }));
    }
  };

  const handleChannelChange = (newChannel: string) => {
    setChannel(newChannel);
    if (!isEdit && !isCodeManuallyEdited) {
      const suggestion = generateCampaignCodeSuggestion(name, newChannel, existingCampaignCodes);
      setCode(suggestion);
      if (formErrors.code) setFormErrors((prev) => ({ ...prev, code: "" }));
    }
  };

  const handleRegenerateCode = () => {
    const suggestion = generateCampaignCodeSuggestion(name, channel, existingCampaignCodes);
    setCode(suggestion);
    setIsCodeManuallyEdited(false);
    if (formErrors.code) setFormErrors((prev) => ({ ...prev, code: "" }));
  };

  const ambiguousCodeWarning = checkAmbiguousCodeCharacters(code);

  // Client-side validation
  const validateForm = () => {
    const errors: Record<string, string> = {};

    if (!name.trim()) {
      errors.name = "Campaign name is required.";
    }

    const codeValidation = validateCampaignCode(code, existingCampaignList, campaign?.id);
    if (!codeValidation.isValid && codeValidation.error) {
      errors.code = codeValidation.error;
    }

    if (budget && isNaN(Number(budget))) {
      errors.budget = "Budget must be a valid number.";
    } else if (budget && Number(budget) < 0) {
      errors.budget = "Budget cannot be negative.";
    }

    if (actualSpend && isNaN(Number(actualSpend))) {
      errors.actualSpend = "Actual spend must be a valid number.";
    } else if (actualSpend && Number(actualSpend) < 0) {
      errors.actualSpend = "Actual spend cannot be negative.";
    }

    if (startDate && endDate && new Date(endDate) < new Date(startDate)) {
      errors.endDate = "End date cannot be earlier than start date.";
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  // Mutation for Create / Update
  const saveMutation = useMutation({
    mutationFn: async (payload: Partial<Campaign>) => {
      if (isEdit && campaign?.id) {
        return await campaignsApi.updateCampaign(campaign.id, payload);
      } else {
        return await campaignsApi.createCampaign(payload);
      }
    },
    onSuccess: (savedData) => {
      queryClient.invalidateQueries({ queryKey: ["campaigns"] });
      queryClient.invalidateQueries({ queryKey: ["campaigns-analytics"] });
      queryClient.invalidateQueries({ queryKey: ["campaign-detail"] });
      if (onSuccess) onSuccess(savedData);
      onClose();
    },
    onError: (err: any) => {
      const msg = err.message || "An error occurred while saving the campaign.";
      setServerError(msg);

      // Highlight code field error if uniqueness violation
      if (msg.toLowerCase().includes("code") && msg.toLowerCase().includes("already exists")) {
        setFormErrors((prev) => ({
          ...prev,
          code: msg
        }));
      }
    }
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setServerError(null);

    if (!validateForm()) {
      return;
    }

    const payload: Partial<Campaign> = {
      name: name.trim(),
      code: code.trim().toUpperCase(),
      description: description.trim() || undefined,
      channel,
      platform: platform.trim() || undefined,
      status,
      budget: budget ? Number(budget) : 0,
      actualSpend: actualSpend !== "" ? Number(actualSpend) : null,
      currency,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      targetAudience: targetAudience.trim() || undefined,
      objective: objective.trim() || undefined,
      ownerId: ownerId || undefined
    };

    saveMutation.mutate(payload);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
      <div className="relative w-full max-w-xl bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden my-8 animate-in fade-in zoom-in-95 duration-200">
        {/* Deep Forest Header */}
        <div className="flex items-center justify-between px-6 py-5 bg-[#0D231C] text-white">
          <div>
            <h2 className="text-lg font-bold text-white leading-tight">
              {isEdit ? "Edit campaign" : "New campaign"}
            </h2>
            <p className="text-xs text-white/75 mt-0.5">
              {isEdit
                ? `Update campaign configuration and attribution for ${campaign?.code}`
                : "Only the name and channel are required."}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={saveMutation.isPending}
            aria-label="Close modal"
            className="w-8 h-8 rounded-full border border-white/25 text-white hover:bg-white/10 flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Server Error Alert */}
        {serverError && (
          <div className="mx-6 mt-4 p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold block">Submission error</span>
              <span>{serverError}</span>
            </div>
          </div>
        )}

        {/* Form Body */}
        <form onSubmit={handleSubmit}>
          <div className="p-6 space-y-5 max-h-[72vh] overflow-y-auto">
            {/* Row 1: Campaign Name & Channel */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
              <div className="sm:col-span-7">
                <label className="block text-xs font-semibold text-slate-900 dark:text-slate-100 mb-1.5">
                  Campaign name (required)
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => handleNameChange(e.target.value)}
                  placeholder="e.g. Q4 Google Search Industrial Surge"
                  className={`w-full px-4 py-2.5 text-xs rounded-2xl border bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1E5643]/20 focus:border-[#1E5643] transition-all ${
                    formErrors.name ? "border-rose-300 ring-1 ring-rose-300" : "border-slate-200 dark:border-slate-700"
                  }`}
                />
                {formErrors.name && (
                  <span className="text-[11px] text-rose-500 font-medium mt-1 block">{formErrors.name}</span>
                )}
              </div>

              <div className="sm:col-span-5">
                <label className="block text-xs font-semibold text-slate-900 dark:text-slate-100 mb-1.5">
                  Channel (required)
                </label>
                <select
                  value={channel}
                  onChange={(e) => handleChannelChange(e.target.value)}
                  className="w-full px-4 py-2.5 text-xs rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1E5643]/20 focus:border-[#1E5643] cursor-pointer"
                >
                  {channelOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Inline Tracking Code Strip */}
            <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/70 px-4 py-3 space-y-2">
              {!isEditingCode && !formErrors.code ? (
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div className="text-xs text-slate-600 dark:text-slate-300">
                    Tracking code{" "}
                    <span className="font-bold text-slate-900 dark:text-white">{code || "—"}</span>,
                    used to match leads
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsEditingCode(true)}
                    className="text-xs font-semibold text-[#1E5643] dark:text-emerald-400 hover:underline cursor-pointer shrink-0"
                  >
                    Edit code
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      Tracking code (unique)
                    </label>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={handleRegenerateCode}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1E5643] dark:text-emerald-400 hover:underline cursor-pointer"
                      >
                        <Sparkles className="w-3 h-3" />
                        <span>Auto-suggest</span>
                      </button>
                      {!formErrors.code && (
                        <button
                          type="button"
                          onClick={() => setIsEditingCode(false)}
                          className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                        >
                          Done
                        </button>
                      )}
                    </div>
                  </div>
                  <input
                    type="text"
                    value={code}
                    onChange={(e) => {
                      setCode(e.target.value.toUpperCase());
                      setIsCodeManuallyEdited(true);
                      if (formErrors.code) setFormErrors((prev) => ({ ...prev, code: "" }));
                    }}
                    placeholder="e.g. WA-DEC26"
                    className={`w-full px-3.5 py-2 text-xs font-campaign-code rounded-xl border bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1E5643]/20 focus:border-[#1E5643] ${
                      formErrors.code ? "border-rose-300 ring-1 ring-rose-300" : "border-slate-200 dark:border-slate-700"
                    }`}
                  />
                  {formErrors.code && (
                    <span className="text-[11px] text-rose-500 font-medium block">{formErrors.code}</span>
                  )}
                </div>
              )}

              {ambiguousCodeWarning.hasWarning && !formErrors.code && (
                <div className="flex items-center gap-1.5 text-amber-700 dark:text-amber-300 text-[11px] font-medium">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-500" />
                  <span>{ambiguousCodeWarning.warning}</span>
                </div>
              )}
            </div>

            {/* Budget and dates Section */}
            <div className="space-y-3.5">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Budget and dates
              </h3>

              {/* Financials Row: Currency, Budget, Spent so far */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
                <div className="sm:col-span-3">
                  <label className="block text-xs font-semibold text-slate-900 dark:text-slate-100 mb-1.5">
                    Currency
                  </label>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-xs rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1E5643]/20 focus:border-[#1E5643] cursor-pointer"
                  >
                    {currencyOptions.map((curr) => (
                      <option key={curr} value={curr}>
                        {curr}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-4">
                  <label className="block text-xs font-semibold text-slate-900 dark:text-slate-100 mb-1.5">
                    Budget
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={budget}
                    onChange={(e) => {
                      setBudget(e.target.value);
                      if (formErrors.budget) setFormErrors((prev) => ({ ...prev, budget: "" }));
                    }}
                    placeholder="0.00"
                    className={`w-full px-4 py-2.5 text-xs rounded-2xl border bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1E5643]/20 focus:border-[#1E5643] ${
                      formErrors.budget ? "border-rose-300 ring-1 ring-rose-300" : "border-slate-200 dark:border-slate-700"
                    }`}
                  />
                  {formErrors.budget && (
                    <span className="text-[11px] text-rose-500 font-medium mt-1 block">{formErrors.budget}</span>
                  )}
                </div>

                <div className="sm:col-span-5">
                  <label className="block text-xs font-semibold text-slate-900 dark:text-slate-100 mb-1.5">
                    Spent so far
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={actualSpend}
                    onChange={(e) => {
                      setActualSpend(e.target.value);
                      if (formErrors.actualSpend) setFormErrors((prev) => ({ ...prev, actualSpend: "" }));
                    }}
                    placeholder="Leave blank if none"
                    className={`w-full px-4 py-2.5 text-xs rounded-2xl border bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1E5643]/20 focus:border-[#1E5643] ${
                      formErrors.actualSpend ? "border-rose-300 ring-1 ring-rose-300" : "border-slate-200 dark:border-slate-700"
                    }`}
                  />
                  {formErrors.actualSpend && (
                    <span className="text-[11px] text-rose-500 font-medium mt-1 block">{formErrors.actualSpend}</span>
                  )}
                </div>
              </div>

              {/* Dates & Status Row: Start date, End date (optional), Status */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-900 dark:text-slate-100 mb-1.5">
                    Start date
                  </label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => {
                      setStartDate(e.target.value);
                      if (formErrors.endDate) setFormErrors((prev) => ({ ...prev, endDate: "" }));
                    }}
                    className="w-full px-3.5 py-2.5 text-xs rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1E5643]/20 focus:border-[#1E5643] cursor-pointer"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-900 dark:text-slate-100 mb-1.5">
                    End date (optional)
                  </label>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => {
                      setEndDate(e.target.value);
                      if (formErrors.endDate) setFormErrors((prev) => ({ ...prev, endDate: "" }));
                    }}
                    className={`w-full px-3.5 py-2.5 text-xs rounded-2xl border bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1E5643]/20 focus:border-[#1E5643] cursor-pointer ${
                      formErrors.endDate ? "border-rose-300 ring-1 ring-rose-300" : "border-slate-200 dark:border-slate-700"
                    }`}
                  />
                  {formErrors.endDate && (
                    <span className="text-[11px] text-rose-500 font-medium mt-1 block">{formErrors.endDate}</span>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-900 dark:text-slate-100 mb-1.5">
                    Status
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as CampaignStatus)}
                    className="w-full px-3.5 py-2.5 text-xs rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1E5643]/20 focus:border-[#1E5643] cursor-pointer"
                  >
                    {STATUSES.map((st) => (
                      <option key={st.value} value={st.value}>
                        {st.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Collapsible More details (optional) */}
            <div className="border-t border-slate-100 dark:border-slate-800 pt-3.5 space-y-3.5">
              <button
                type="button"
                onClick={() => setShowMoreDetails((prev) => !prev)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1E5643] dark:text-emerald-400 hover:underline cursor-pointer"
              >
                {showMoreDetails ? (
                  <ChevronDown className="w-3.5 h-3.5" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5" />
                )}
                <span>More details (optional)</span>
              </button>

              {showMoreDetails && (
                <div className="space-y-3.5 pt-1 animate-fade-in">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-900 dark:text-slate-100 mb-1.5">
                        Platform / Ad network
                      </label>
                      <input
                        type="text"
                        value={platform}
                        onChange={(e) => setPlatform(e.target.value)}
                        placeholder="e.g. Google Ads, Meta Ads"
                        list="platform-suggestions"
                        className="w-full px-4 py-2.5 text-xs rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1E5643]/20 focus:border-[#1E5643]"
                      />
                      <datalist id="platform-suggestions">
                        {PLATFORMS.map((p) => (
                          <option key={p} value={p} />
                        ))}
                      </datalist>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-900 dark:text-slate-100 mb-1.5">
                        Campaign owner
                      </label>
                      <select
                        value={ownerId}
                        onChange={(e) => setOwnerId(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-xs rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1E5643]/20 focus:border-[#1E5643] cursor-pointer"
                      >
                        <option value="">Current user / Unassigned</option>
                        {salespersons.map((sp: any) => (
                          <option key={sp.id} value={sp.id}>
                            {sp.name} {sp.role ? `(${sp.role})` : ""}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-900 dark:text-slate-100 mb-1.5">
                        Target audience / segment
                      </label>
                      <input
                        type="text"
                        value={targetAudience}
                        onChange={(e) => setTargetAudience(e.target.value)}
                        placeholder="e.g. GCC Tier-1 Contractors, Facility Managers"
                        className="w-full px-4 py-2.5 text-xs rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1E5643]/20 focus:border-[#1E5643]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-900 dark:text-slate-100 mb-1.5">
                        Strategic objective
                      </label>
                      <input
                        type="text"
                        value={objective}
                        onChange={(e) => setObjective(e.target.value)}
                        placeholder="e.g. Generate 50 Qualified Industrial Leads"
                        className="w-full px-4 py-2.5 text-xs rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1E5643]/20 focus:border-[#1E5643]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-900 dark:text-slate-100 mb-1.5">
                      Description & scope notes
                    </label>
                    <textarea
                      rows={3}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Provide strategic context, messaging notes, or creative guidelines for this campaign..."
                      className="w-full px-4 py-2.5 text-xs rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1E5643]/20 focus:border-[#1E5643] leading-relaxed"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Modal Footer */}
          <div className="flex items-center justify-end gap-2.5 px-6 py-4 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900">
            <button
              type="button"
              onClick={onClose}
              disabled={saveMutation.isPending}
              className="px-5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-full transition-colors cursor-pointer"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={saveMutation.isPending}
              className="px-6 py-2 text-xs font-semibold text-[#0D231C] bg-[#C4F075] hover:bg-[#B4E460] active:scale-[0.98] rounded-full transition-all cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
            >
              {saveMutation.isPending ? (
                <>
                  <span className="w-3.5 h-3.5 border-2 border-[#0D231C]/30 border-t-[#0D231C] rounded-full animate-spin"></span>
                  <span>Saving...</span>
                </>
              ) : (
                <span>{isEdit ? "Save changes" : "Create campaign"}</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
