import React, { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Mail,
  Send,
  Plus,
  Edit2,
  Trash2,
  Users,
  Eye,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Clock,
  Sparkles,
  Search,
  Filter,
  RefreshCw,
  X,
  ExternalLink,
  ChevronRight,
  ShieldCheck,
  Ban,
  Pause,
  Play,
  Info,
  MessageSquare,
  Copy,
  Download
} from "lucide-react";
import { parseManualEmailInput, parseManualPhoneInput } from "../utils/manualAudienceParser";
import { campaignsApi } from "../api/marketing";
import {
  Campaign,
  CampaignMessage,
  CampaignRecipient,
  CampaignAudienceFilter,
  CampaignAudienceScope,
  AudiencePreviewResponse,
  CampaignSendModeResponse
} from "../types/marketing";
import { useAuth } from "../context/AuthContext";
import {
  localDateTimeToUtcIso,
  utcIsoToLocalDisplay,
  formatLocalDateTimeMin
} from "../utils/campaignDateHelper";
import {
  CampaignSendModeBanner,
  computeChannelSendMode
} from "./CampaignSendModeBanner";
import { WhatsAppTemplatePicker } from "./WhatsAppTemplatePicker";
import { CampaignEmailBuilder, validateCampaignEmailBodyHtml } from "./CampaignEmailBuilder";

interface CampaignMessagesTabProps {
  campaignId: string;
  campaignName: string;
  campaignCode?: string;
  currency?: string;
}

const AVAILABLE_STATUSES = [
  "NEW",
  "CONTACTED",
  "QUALIFIED",
  "IN_NEGOTIATION",
  "WON",
  "CONVERTED",
  "CLOSED_LOST"
];

export function CampaignMessagesTab({
  campaignId,
  campaignName,
  campaignCode,
  currency = "SAR"
}: CampaignMessagesTabProps) {
  const queryClient = useQueryClient();
  const { user, token } = useAuth();
  const userRole = (user?.role || "").toLowerCase();
  const canManage = ["admin", "director", "manager", "sales_manager"].includes(userRole);

  // Fetch workspace setting for campaign customer name personalization
  const { data: nameSettingData } = useQuery({
    queryKey: ["workspaceSetting", "use_customer_names_in_campaigns"],
    queryFn: async () => {
      try {
        const res = await fetch("/api/v1/workspace/settings/use_customer_names_in_campaigns", {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (!res.ok) return { value: "false" };
        return res.json();
      } catch {
        return { value: "false" };
      }
    },
    enabled: !!token
  });

  const useCustomerNames = nameSettingData?.value === "true";

  // Modals / Drawers state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingMessage, setEditingMessage] = useState<CampaignMessage | null>(null);

  const [isPreviewDrawerOpen, setIsPreviewDrawerOpen] = useState(false);
  const [previewMessage, setPreviewMessage] = useState<CampaignMessage | null>(null);

  const [isRecipientsDrawerOpen, setIsRecipientsDrawerOpen] = useState(false);
  const [selectedMessageForRecipients, setSelectedMessageForRecipients] = useState<CampaignMessage | null>(null);
  const [recipientsPage, setRecipientsPage] = useState(1);
  const [recipientStatusFilter, setRecipientStatusFilter] = useState<string>("ALL");
  const [recipientSearch, setRecipientSearch] = useState<string>("");
  const [exportingRecipientsCsv, setExportingRecipientsCsv] = useState(false);

  const [isSendConfirmOpen, setIsSendConfirmOpen] = useState(false);
  const [messageToSend, setMessageToSend] = useState<CampaignMessage | null>(null);
  const [isScheduling, setIsScheduling] = useState(false);
  const [scheduleDateTime, setScheduleDateTime] = useState("");
  const [liveConfirmed, setLiveConfirmed] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);

  const [messageToDelete, setMessageToDelete] = useState<CampaignMessage | null>(null);
  const [channelFilter, setChannelFilter] = useState<"ALL" | "EMAIL" | "WHATSAPP">("ALL");

  // Form State for Create/Edit Modal
  const [formName, setFormName] = useState("");
  const [formChannel, setFormChannel] = useState<"EMAIL" | "WHATSAPP">("EMAIL");
  const [formTemplateSid, setFormTemplateSid] = useState("");
  const [formTemplateVariables, setFormTemplateVariables] = useState<Array<{ key: string; value: string }>>([
    { key: "1", value: "" }
  ]);
  const [formSubject, setFormSubject] = useState("");
  const [formBodyHtml, setFormBodyHtml] = useState("");
  const [formStatuses, setFormStatuses] = useState<string[]>([]);
  const [formAudienceScope, setFormAudienceScope] = useState<CampaignAudienceScope>("ALL_LEADS");
  const [formSelectedLeadIds, setFormSelectedLeadIds] = useState<string[]>([]);
  const [leadPickerSearch, setLeadPickerSearch] = useState<string>("");
  const [leadPickerLimit, setLeadPickerLimit] = useState<number>(50);
  const [formManualEmailsText, setFormManualEmailsText] = useState<string>("");
  const [formManualPhonesText, setFormManualPhonesText] = useState<string>("");
  const [formMinScore, setFormMinScore] = useState<string>("");
  const [formMaxScore, setFormMaxScore] = useState<string>("");
  const [formIndustry, setFormIndustry] = useState<string>("");
  const [formCountry, setFormCountry] = useState<string>("");
  const [formIncludeCampaignIds, setFormIncludeCampaignIds] = useState<string[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [openSendAfterSave, setOpenSendAfterSave] = useState(false);

  // Parse pasted emails or CSV rows (supporting "Name, email" & deduplication)
  const manualEmailParse = useMemo(
    () => parseManualEmailInput(formManualEmailsText),
    [formManualEmailsText]
  );
  const parsedManualEmails = manualEmailParse.emails;

  // Parse pasted phones or CSV rows (supporting "Name, +9665..." & 8-15 digit validation)
  const manualPhoneParse = useMemo(
    () => parseManualPhoneInput(formManualPhonesText),
    [formManualPhonesText]
  );
  const parsedManualPhones = manualPhoneParse.phones;

  // Query: Searchable CRM leads when "Pick Specific People" is active
  const { data: leadPickerData, isLoading: isLeadPickerLoading } = useQuery({
    queryKey: ["campaign-lead-picker", formChannel, leadPickerSearch, leadPickerLimit],
    queryFn: async () => {
      const qs = new URLSearchParams({ limit: String(leadPickerLimit) });
      if (leadPickerSearch.trim()) qs.set("search", leadPickerSearch.trim());
      const res = await fetch(`/api/v1/leads?${qs.toString()}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      if (!res.ok) return { rows: [], totalFetched: 0 };
      const json = await res.json();
      const allRows = Array.isArray(json) ? json : json?.data || json?.leads || [];
      const rows = formChannel === "WHATSAPP"
        ? allRows.filter((l: any) => l && l.phone)
        : allRows.filter((l: any) => l && l.email);
      return { rows, totalFetched: allRows.length };
    },
    enabled: isModalOpen && formAudienceScope === "SPECIFIC_LEADS"
  });

  const toggleEmailLiveMutation = useMutation({
    mutationFn: (live: boolean) => campaignsApi.updateCampaignSendMode(live),
    onSuccess: () => {
      setBannerError(null);
      queryClient.invalidateQueries({ queryKey: ["campaigns-send-mode"] });
      queryClient.invalidateQueries({ queryKey: ["campaign-message-config", campaignId] });
    },
    onError: (err: any) => {
      setBannerError(err?.message || "Failed to update email delivery mode");
    }
  });

  // Modal live preview state
  const [modalAudiencePreview, setModalAudiencePreview] = useState<AudiencePreviewResponse | null>(null);
  const [isModalPreviewLoading, setIsModalPreviewLoading] = useState(false);

  // Query: All campaigns for audience union selection
  const { data: allCampaignsData } = useQuery({
    queryKey: ["campaigns-list-for-audience"],
    queryFn: () => campaignsApi.getCampaigns({ limit: 100 }),
    staleTime: 60000,
    enabled: Boolean(token)
  });
  const otherCampaigns = useMemo(() => {
    const list = allCampaignsData?.data || [];
    return list.filter((c: Campaign) => c.id !== campaignId);
  }, [allCampaignsData, campaignId]);

  // Query: Send-mode visibility (Feature 3 endpoint)
  const { data: sendModeData } = useQuery<CampaignSendModeResponse>({
    queryKey: ["campaigns-send-mode"],
    queryFn: () => campaignsApi.getCampaignSendMode(),
    staleTime: 30000,
    retry: 1,
    enabled: Boolean(token)
  });

  // Query: Messages list with auto-polling when SENDING
  const {
    data: messages = [],
    isLoading: isMessagesLoading,
    refetch: refetchMessages
  } = useQuery<CampaignMessage[]>({
    queryKey: ["campaign-messages", campaignId],
    queryFn: () => campaignsApi.getCampaignMessages(campaignId),
    enabled: Boolean(canManage && token),
    refetchInterval: (query) => {
      const msgs = query.state.data;
      if (Array.isArray(msgs) && msgs.some((m) => m.status === "SENDING")) {
        return 5000;
      }
      return false;
    }
  });

  // Query: Drawer Recipients
  const {
    data: recipientsData,
    isLoading: isRecipientsLoading,
    refetch: refetchRecipients
  } = useQuery({
    queryKey: [
      "campaign-message-recipients",
      campaignId,
      selectedMessageForRecipients?.id,
      recipientsPage,
      recipientStatusFilter,
      recipientSearch
    ],
    queryFn: () =>
      selectedMessageForRecipients
        ? campaignsApi.getCampaignMessageRecipients(campaignId, selectedMessageForRecipients.id, {
            page: recipientsPage,
            limit: 20,
            status: recipientStatusFilter,
            search: recipientSearch
          })
        : null,
    enabled: Boolean(selectedMessageForRecipients)
  });

  // Query: Drawer Audience Preview
  const {
    data: drawerPreviewData,
    isLoading: isDrawerPreviewLoading,
    refetch: refetchDrawerPreview
  } = useQuery<AudiencePreviewResponse>({
    queryKey: ["campaign-message-preview", campaignId, previewMessage?.id],
    queryFn: () =>
      previewMessage
        ? campaignsApi.previewAudience(
            campaignId,
            previewMessage.id,
            undefined,
            (previewMessage.channel || "EMAIL").toUpperCase() as "EMAIL" | "WHATSAPP"
          )
        : (null as any),
    enabled: Boolean(previewMessage)
  });

  // Open Create Modal
  const handleOpenCreate = () => {
    setEditingMessage(null);
    setFormName("");
    setFormChannel("EMAIL");
    setFormTemplateSid("");
    setFormTemplateVariables([{ key: "1", value: "" }]);
    setFormSubject("");
    setFormBodyHtml("");
    setFormAudienceScope("ALL_LEADS");
    setFormSelectedLeadIds([]);
    setLeadPickerSearch("");
    setFormManualEmailsText("");
    setFormManualPhonesText("");
    setFormStatuses(["NEW", "CONTACTED", "QUALIFIED"]);
    setFormMinScore("");
    setFormMaxScore("");
    setFormIndustry("");
    setFormCountry("");
    setFormIncludeCampaignIds([]);
    setFormError(null);
    setOpenSendAfterSave(false);
    setModalAudiencePreview(null);
    setIsModalOpen(true);
  };

  const openMessageModalFromRecord = (
    msg: CampaignMessage,
    options?: { duplicate?: boolean }
  ) => {
    const isDup = Boolean(options?.duplicate);
    setEditingMessage(isDup ? null : msg);
    setFormName(isDup ? `${msg.name} (Copy)` : msg.name);
    const ch = (msg.channel || "EMAIL").toUpperCase() as "EMAIL" | "WHATSAPP";
    setFormChannel(ch);
    setFormTemplateSid(msg.templateSid || "");

    let vars: Array<{ key: string; value: string }> = [];
    if (msg.templateVariables) {
      try {
        const obj = JSON.parse(msg.templateVariables);
        vars = Object.entries(obj).map(([key, value]) => ({ key, value: String(value) }));
      } catch {}
    }
    if (vars.length === 0) vars = [{ key: "1", value: "" }];
    setFormTemplateVariables(vars);

    setFormSubject(msg.subject || "");
    setFormBodyHtml(msg.bodyHtml || "");

    let parsedFilter: CampaignAudienceFilter = {};
    if (msg.audienceFilter) {
      try {
        parsedFilter = JSON.parse(msg.audienceFilter);
      } catch {}
    }

    const savedNames = parsedFilter.manualNames || {};
    const emailLines = (parsedFilter.manualEmails || []).map((em) => {
      const n = savedNames[em.toLowerCase()] || savedNames[em];
      return n ? `${n}, ${em}` : em;
    });
    const phoneLines = (parsedFilter.manualPhones || []).map((ph) => {
      const d = ph.replace(/\D/g, "");
      const n = savedNames[d] || savedNames[`+${d}`] || savedNames[ph];
      return n ? `${n}, ${ph}` : ph;
    });

    setFormAudienceScope(parsedFilter.audienceScope || "CAMPAIGN");
    setFormSelectedLeadIds(parsedFilter.leadIds || []);
    setLeadPickerSearch("");
    setFormManualEmailsText(emailLines.join("\n"));
    setFormManualPhonesText(phoneLines.join("\n"));
    setFormStatuses(parsedFilter.leadStatus || []);
    setFormMinScore(parsedFilter.minScore !== undefined ? String(parsedFilter.minScore) : "");
    setFormMaxScore(parsedFilter.maxScore !== undefined ? String(parsedFilter.maxScore) : "");
    setFormIndustry(typeof parsedFilter.industry === "string" ? parsedFilter.industry : (parsedFilter.industry || []).join(", "));
    setFormCountry(typeof parsedFilter.country === "string" ? parsedFilter.country : (parsedFilter.country || []).join(", "));
    setFormIncludeCampaignIds(parsedFilter.includeFromCampaignIds || []);
    setFormError(null);
    setOpenSendAfterSave(false);
    setModalAudiencePreview(null);
    setIsModalOpen(true);
  };

  // Open Edit Modal
  const handleOpenEdit = (msg: CampaignMessage) => openMessageModalFromRecord(msg, { duplicate: false });

  // Open Duplicate Modal
  const handleDuplicateMessage = (msg: CampaignMessage) => openMessageModalFromRecord(msg, { duplicate: true });

  const buildAudienceFilterObj = (): CampaignAudienceFilter => {
    if (formChannel === "WHATSAPP") {
      if (formAudienceScope === "SPECIFIC_LEADS") {
        return { audienceScope: "SPECIFIC_LEADS", leadIds: formSelectedLeadIds };
      }
      if (formAudienceScope === "MANUAL_PHONES") {
        return {
          audienceScope: "MANUAL_PHONES",
          manualPhones: parsedManualPhones,
          ...(Object.keys(manualPhoneParse.namesByKey).length > 0
            ? { manualNames: manualPhoneParse.namesByKey }
            : {})
        };
      }
      const waScope: CampaignAudienceScope =
        formAudienceScope === "EXISTING_CUSTOMERS" ||
        formAudienceScope === "ALL_LEADS" ||
        formAudienceScope === "CAMPAIGN"
          ? formAudienceScope
          : "CAMPAIGN";
      return {
        audienceScope: waScope,
        leadStatus: formStatuses.length > 0 ? formStatuses : undefined,
        minScore: formMinScore ? Number(formMinScore) : undefined,
        maxScore: formMaxScore ? Number(formMaxScore) : undefined,
        industry: formIndustry ? formIndustry.split(",").map((s) => s.trim()).filter(Boolean) : undefined,
        country: formCountry ? formCountry.split(",").map((s) => s.trim()).filter(Boolean) : undefined,
        includeFromCampaignIds:
          waScope === "CAMPAIGN" && formIncludeCampaignIds.length > 0 ? formIncludeCampaignIds : undefined
      };
    }

    if (formAudienceScope === "SPECIFIC_LEADS") {
      return {
        audienceScope: "SPECIFIC_LEADS",
        leadIds: formSelectedLeadIds
      };
    }

    if (formAudienceScope === "MANUAL_EMAILS") {
      return {
        audienceScope: "MANUAL_EMAILS",
        manualEmails: parsedManualEmails,
        ...(Object.keys(manualEmailParse.namesByKey).length > 0
          ? { manualNames: manualEmailParse.namesByKey }
          : {})
      };
    }

    return {
      audienceScope: formAudienceScope,
      leadStatus: formStatuses.length > 0 ? formStatuses : undefined,
      minScore: formMinScore ? Number(formMinScore) : undefined,
      maxScore: formMaxScore ? Number(formMaxScore) : undefined,
      industry: formIndustry ? formIndustry.split(",").map((s) => s.trim()).filter(Boolean) : undefined,
      country: formCountry ? formCountry.split(",").map((s) => s.trim()).filter(Boolean) : undefined,
      includeFromCampaignIds:
        formAudienceScope === "CAMPAIGN" && formIncludeCampaignIds.length > 0
          ? formIncludeCampaignIds
          : undefined
    };
  };

  // Run live audience preview in modal
  const handleRunModalPreview = async () => {
    setIsModalPreviewLoading(true);
    setFormError(null);
    try {
      const filterObj = buildAudienceFilterObj();
      const res = await campaignsApi.previewAudience(
        campaignId,
        editingMessage?.id,
        filterObj,
        formChannel
      );
      setModalAudiencePreview(res);
    } catch (err: any) {
      setFormError(err.message || "Failed to preview audience");
    } finally {
      setIsModalPreviewLoading(false);
    }
  };

  // Save Message Mutation (Create / Update)
  const saveMutation = useMutation({
    mutationFn: async () => {
      const filterObj = buildAudienceFilterObj();

      const varsObj: Record<string, string> = {};
      for (const v of formTemplateVariables) {
        if (v.key.trim()) {
          varsObj[v.key.trim()] = v.value;
        }
      }

      const payload: any = {
        name: formName,
        channel: formChannel,
        audienceFilter: JSON.stringify(filterObj)
      };

      if (formChannel === "WHATSAPP") {
        payload.templateSid = formTemplateSid;
        payload.templateVariables = varsObj;
        payload.subject = formSubject || formTemplateSid;
        payload.bodyHtml = formBodyHtml || "";
      } else {
        payload.subject = formSubject;
        payload.bodyHtml = formBodyHtml;
      }

      if (editingMessage) {
        return campaignsApi.updateCampaignMessage(campaignId, editingMessage.id, payload);
      } else {
        return campaignsApi.createCampaignMessage(campaignId, payload);
      }
    },
    onSuccess: (savedMsg: any) => {
      queryClient.invalidateQueries({ queryKey: ["campaign-messages", campaignId] });
      setIsModalOpen(false);
      if (openSendAfterSave) {
        setOpenSendAfterSave(false);
        const msgObj: CampaignMessage | null = savedMsg?.campaignMessage || savedMsg?.data || savedMsg || null;
        if (msgObj && msgObj.id) {
          setMessageToSend(msgObj);
          setSendError(null);
          setIsScheduling(false);
          setScheduleDateTime("");
          setLiveConfirmed(false);
          setIsSendConfirmOpen(true);
        }
      }
    },
    onError: (err: any) => {
      setFormError(err.message || "Failed to save campaign message");
    }
  });

  // Delete Mutation
  const deleteMutation = useMutation({
    mutationFn: (msgId: string) => campaignsApi.deleteCampaignMessage(campaignId, msgId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["campaign-messages", campaignId] });
      setMessageToDelete(null);
    }
  });

  // Pause Mutation
  const pauseMutation = useMutation({
    mutationFn: (msgId: string) => campaignsApi.pauseCampaignMessage(campaignId, msgId),
    onSuccess: () => {
      setBannerError(null);
      queryClient.invalidateQueries({ queryKey: ["campaign-messages", campaignId] });
    },
    onError: (err: any) => {
      setBannerError(err?.message || "Failed to pause message");
    }
  });

  // Cancel Mutation
  const cancelMutation = useMutation({
    mutationFn: (msgId: string) => campaignsApi.cancelCampaignMessage(campaignId, msgId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["campaign-messages", campaignId] });
    }
  });

  // Send Mutation
  const sendMutation = useMutation({
    mutationFn: async (msgId: string) => {
      return campaignsApi.sendCampaignMessage(
        campaignId,
        msgId,
        true,
        isScheduling && scheduleDateTime ? localDateTimeToUtcIso(scheduleDateTime) : undefined
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["campaign-messages", campaignId] });
      setIsSendConfirmOpen(false);
      setMessageToSend(null);
      setIsScheduling(false);
      setScheduleDateTime("");
      setSendError(null);
    },
    onError: (err: any) => {
      setSendError(err.message || "Failed to initiate sending");
    }
  });

  // Unschedule Mutation
  const unscheduleMutation = useMutation({
    mutationFn: (msgId: string) => campaignsApi.unscheduleCampaignMessage(campaignId, msgId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["campaign-messages", campaignId] });
    },
    onError: (err: any) => {
      setBannerError(err.message || "Failed to unschedule message");
    }
  });

  // Resume / Retry Failed Send Mutation
  const resumeMutation = useMutation({
    mutationFn: async ({ msgId, retryFailed }: { msgId: string; retryFailed?: boolean }) => {
      return campaignsApi.resumeCampaignMessage(campaignId, msgId, true, Boolean(retryFailed));
    },
    onSuccess: () => {
      setBannerError(null);
      queryClient.invalidateQueries({ queryKey: ["campaign-messages", campaignId] });
    },
    onError: (err: any) => {
      setBannerError(err.message || "Failed to resume message send");
    }
  });


  const getStatusBadge = (status: string) => {
    switch (status) {
      case "SENDING":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 animate-pulse">
            <RefreshCw className="w-3 h-3 animate-spin" />
            Sending...
          </span>
        );
      case "SENT":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
            <CheckCircle2 className="w-3 h-3" />
            Sent
          </span>
        );
      case "PAUSED":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
            <Pause className="w-3 h-3" />
            Paused
          </span>
        );
      case "PARTIAL":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
            <AlertTriangle className="w-3 h-3" />
            Partially Sent
          </span>
        );
      case "CANCELLED":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
            <Ban className="w-3 h-3" />
            Cancelled
          </span>
        );
      case "SCHEDULED":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
            <Clock className="w-3 h-3" />
            Scheduled
          </span>
        );
      case "DRAFT":
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
            Draft
          </span>
        );
    }
  };

  const getRecipientStatusBadge = (status: string) => {
    switch (status) {
      case "SENT":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-200">
            SENT
          </span>
        );
      case "FAILED":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-200">
            FAILED
          </span>
        );
      case "SKIPPED":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-200">
            SKIPPED
          </span>
        );
      case "QUEUED":
      default:
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
            QUEUED
          </span>
        );
    }
  };

  const filteredMessages = useMemo(() => {
    if (channelFilter === "ALL") return messages;
    return messages.filter((m) => (m.channel || "EMAIL").toUpperCase() === channelFilter);
  }, [messages, channelFilter]);

  const emailCount = useMemo(() => messages.filter((m) => (m.channel || "EMAIL").toUpperCase() === "EMAIL").length, [messages]);
  const waCount = useMemo(() => messages.filter((m) => (m.channel || "").toUpperCase() === "WHATSAPP").length, [messages]);

  return (
    <div className="space-y-3.5">
      {/* ── SAFETY / DRY RUN BANNER ── */}
      {/* ── VISIBLE SEND-MODE BANNER (TAB LEVEL) + ADMIN LIVE TOGGLE ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex-1">
          <CampaignSendModeBanner
            channel={channelFilter}
            config={sendModeData}
            className="mb-0 py-2"
          />
        </div>
        {canManage && channelFilter !== "WHATSAPP" && sendModeData?.email && (
          <button
            type="button"
            disabled={toggleEmailLiveMutation.isPending}
            onClick={() => toggleEmailLiveMutation.mutate(Boolean(sendModeData.email.dryRun))}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-all shrink-0 cursor-pointer disabled:opacity-50 ${
              sendModeData.email.dryRun
                ? "bg-[#1E5643] hover:bg-[#164233] text-white border-[#1E5643] shadow-2xs"
                : "bg-white hover:bg-slate-50 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700"
            }`}
          >
            {toggleEmailLiveMutation.isPending
              ? "Updating..."
              : sendModeData.email.dryRun
              ? "Enable Live Email Sending"
              : "Switch to Test Mode (Dry Run)"}
          </button>
        )}
      </div>

      {bannerError && (
        <div className="px-3.5 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{bannerError}</span>
          </div>
          <button
            type="button"
            onClick={() => setBannerError(null)}
            className="text-rose-500 hover:text-rose-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ── HEADER & ACTIONS ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 px-5 py-3.5 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-2xs">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Mail className="w-4 h-4 text-[#1E5643] dark:text-emerald-400" />
            Campaign Broadcast Messages
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            Compose and broadcast targeted emails or WhatsApp templates to opted-in leads.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {/* Channel Filter Pills */}
          <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-0.5 rounded-full text-xs font-medium">
            <button
              onClick={() => setChannelFilter("ALL")}
              className={`px-3 py-1 rounded-full transition-all cursor-pointer ${
                channelFilter === "ALL"
                  ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white font-semibold shadow-2xs"
                  : "text-slate-500 hover:text-slate-700"
              }`}
            >
              All ({messages.length})
            </button>
            <button
              onClick={() => setChannelFilter("EMAIL")}
              className={`px-3 py-1 rounded-full transition-all flex items-center gap-1 cursor-pointer ${
                channelFilter === "EMAIL"
                  ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white font-semibold shadow-2xs"
                  : "text-slate-500 hover:text-slate-700"
              }`}
            >
              <Mail className="w-3 h-3" />
              Email ({emailCount})
            </button>
            <button
              onClick={() => setChannelFilter("WHATSAPP")}
              className={`px-3 py-1 rounded-full transition-all flex items-center gap-1 cursor-pointer ${
                channelFilter === "WHATSAPP"
                  ? "bg-white dark:bg-slate-700 text-[#1E5643] dark:text-emerald-400 font-semibold shadow-2xs"
                  : "text-slate-500 hover:text-slate-700"
              }`}
            >
              <MessageSquare className="w-3 h-3" />
              WhatsApp ({waCount})
            </button>
          </div>

          {canManage && (
            <button
              onClick={handleOpenCreate}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 bg-[#0D231C] hover:bg-[#1E5643] text-white text-xs font-semibold rounded-full shadow-2xs transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Message</span>
            </button>
          )}
        </div>
      </div>

      {/* ── PERMANENT INLINE WHATSAPP WARNING ── */}
      {channelFilter === "WHATSAPP" && (
        <div className="px-4 py-2.5 rounded-xl border border-emerald-200 dark:border-emerald-700/80 bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200 text-xs flex items-center gap-2.5">
          <Info className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span className="font-medium">
            WhatsApp only delivers to leads who explicitly opted in. Template must be pre-approved in Twilio.
          </span>
        </div>
      )}

      {/* ── MESSAGES LIST ── */}
      {isMessagesLoading ? (
        <div className="p-10 text-center text-slate-400 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
          <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-[#1E5643]" />
          <span className="text-xs">Loading campaign messages...</span>
        </div>
      ) : filteredMessages.length === 0 ? (
        <div className="p-10 text-center bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
          <div className="w-11 h-11 rounded-full bg-emerald-50 dark:bg-emerald-950/60 flex items-center justify-center mx-auto text-[#1E5643] dark:text-emerald-400">
            {channelFilter === "WHATSAPP" ? <MessageSquare className="w-5 h-5" /> : <Mail className="w-5 h-5" />}
          </div>
          <div className="space-y-1">
            <h4 className="text-sm font-bold text-slate-900 dark:text-white">
              {channelFilter === "WHATSAPP" ? "No WhatsApp Messages Created" : "No Messages Created"}
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Create and trigger targeted broadcasts for qualified leads attributed to {campaignName}.
            </p>
          </div>
          {canManage && (
            <button
              onClick={handleOpenCreate}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 bg-[#0D231C] hover:bg-[#1E5643] text-white text-xs font-semibold rounded-full shadow-2xs transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create First Message</span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredMessages.map((msg) => {
            const stats = msg.stats || {
              total: 0,
              queued: 0,
              sent: 0,
              failed: 0,
              skipped: 0,
              opened: 0,
              unsubscribed: 0,
              openRatePct: 0
            };

            return (
              <div
                key={msg.id}
                className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 px-4 py-3 shadow-2xs hover:border-slate-300 dark:hover:border-slate-700 transition-all space-y-2.5"
              >
                {/* Top Row */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-2">
                  <div className="flex items-center gap-2 flex-wrap min-w-0">
                    <span className="font-semibold text-slate-900 dark:text-white text-xs">{msg.name}</span>
                    {msg.channel === "WHATSAPP" ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                        <MessageSquare className="w-2.5 h-2.5" />
                        WhatsApp
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                        <Mail className="w-2.5 h-2.5" />
                        Email
                      </span>
                    )}
                    {getStatusBadge(msg.status)}
                    <span className="text-[11px] text-slate-400 dark:text-slate-500 truncate max-w-md">
                      {msg.channel === "WHATSAPP"
                        ? `· SID: ${msg.templateSid || "N/A"}`
                        : `· Subject: ${msg.subject}`}
                    </span>
                  </div>

                  <div className="text-[11px] text-slate-400 dark:text-slate-500 sm:text-right shrink-0">
                    {msg.sentAt ? (
                      <span>Sent {new Date(msg.sentAt).toLocaleString()}</span>
                    ) : msg.scheduledAt && msg.status === "SCHEDULED" ? (
                      <span className="text-[#1E5643] dark:text-emerald-400 font-medium flex items-center gap-1 sm:justify-end">
                        <Clock className="w-3 h-3" />
                        Scheduled for {utcIsoToLocalDisplay(msg.scheduledAt)}
                      </span>
                    ) : (
                      <span>Created {new Date(msg.createdAt).toLocaleDateString()}</span>
                    )}
                  </div>
                </div>

                {/* Stats Bar */}
                {msg.channel === "WHATSAPP" ? (
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 px-3 py-1.5 bg-slate-50/80 dark:bg-slate-800/60 rounded-xl text-center">
                    <div className="flex items-center justify-center gap-1.5 sm:block">
                      <span className="text-[10px] uppercase font-medium text-slate-400 block">Total Target</span>
                      <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 tabular-nums">{stats.total}</span>
                    </div>
                    <div className="flex items-center justify-center gap-1.5 sm:block">
                      <span className="text-[10px] uppercase font-medium text-slate-400 block">Sent</span>
                      <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">{stats.sent}</span>
                    </div>
                    <div className="flex items-center justify-center gap-1.5 sm:block">
                      <span className="text-[10px] uppercase font-medium text-slate-400 block">Delivered</span>
                      <span className="text-xs font-semibold text-blue-600 dark:text-blue-400 tabular-nums">
                        {stats.delivered ?? 0} ({stats.deliveryRatePct ?? 0}%)
                      </span>
                    </div>
                    <div className="flex items-center justify-center gap-1.5 sm:block">
                      <span className="text-[10px] uppercase font-medium text-slate-400 block">Read</span>
                      <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 tabular-nums">
                        {stats.read ?? 0} ({stats.readRatePct ?? 0}%)
                      </span>
                    </div>
                    <div className="flex items-center justify-center gap-1.5 sm:block">
                      <span className="text-[10px] uppercase font-medium text-slate-400 block">Failed / Skipped</span>
                      <span className="text-xs font-semibold text-slate-600 dark:text-slate-400 tabular-nums">
                        {stats.failed + stats.skipped}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 px-3 py-1.5 bg-slate-50/80 dark:bg-slate-800/60 rounded-xl text-center">
                    <div className="flex items-center justify-center gap-1.5 sm:block">
                      <span className="text-[10px] uppercase font-medium text-slate-400 block">Total Target</span>
                      <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 tabular-nums">{stats.total}</span>
                    </div>
                    <div className="flex items-center justify-center gap-1.5 sm:block">
                      <span className="text-[10px] uppercase font-medium text-slate-400 block">Delivered / Sent</span>
                      <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                        {stats.delivered ? `${stats.delivered} / ${stats.sent}` : stats.sent}
                      </span>
                    </div>
                    <div className="flex items-center justify-center gap-1.5 sm:block">
                      <span className="text-[10px] uppercase font-medium text-slate-400 block">Opened</span>
                      <span className="text-xs font-semibold text-blue-600 dark:text-blue-400 tabular-nums">
                        {stats.opened} ({stats.openRatePct}%)
                      </span>
                    </div>
                    <div className="flex items-center justify-center gap-1.5 sm:block">
                      <span className="text-[10px] uppercase font-medium text-slate-400 block">Clicked</span>
                      <span className="text-xs font-semibold text-purple-600 dark:text-purple-400 tabular-nums">
                        {stats.clicked ?? 0} ({stats.clickRatePct ?? 0}%)
                      </span>
                    </div>
                    <div className="flex items-center justify-center gap-1.5 sm:block">
                      <span className="text-[10px] uppercase font-medium text-slate-400 block">Unsubscribed</span>
                      <span className="text-xs font-semibold text-amber-600 dark:text-amber-400 tabular-nums">{stats.unsubscribed}</span>
                    </div>
                    <div className="flex items-center justify-center gap-1.5 sm:block">
                      <span className="text-[10px] uppercase font-medium text-slate-400 block">Failed / Skipped</span>
                      <span className="text-xs font-semibold text-slate-600 dark:text-slate-400 tabular-nums">
                        {stats.failed + stats.skipped}
                      </span>
                    </div>
                  </div>
                )}

                {/* Bottom Actions */}
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      onClick={() => {
                        setPreviewMessage(msg);
                        setIsPreviewDrawerOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-750 cursor-pointer"
                    >
                      <Users className="w-3 h-3 text-[#1E5643]" />
                      <span>Audience Filter</span>
                    </button>

                    {stats.total > 0 && (
                      <button
                        onClick={() => {
                          setSelectedMessageForRecipients(msg);
                          setRecipientsPage(1);
                          setRecipientSearch("");
                          setRecipientStatusFilter("ALL");
                          setIsRecipientsDrawerOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-750 cursor-pointer"
                      >
                        <Eye className="w-3 h-3 text-emerald-600" />
                        <span>View Recipients ({stats.total})</span>
                      </button>
                    )}

                    {canManage && (
                      <button
                        type="button"
                        onClick={() => handleDuplicateMessage(msg)}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-750 cursor-pointer"
                        title="Clone this broadcast with a new target audience"
                      >
                        <Copy className="w-3 h-3 text-slate-500" />
                        <span>Duplicate</span>
                      </button>
                    )}
                  </div>

                  {canManage && (
                    <div className="flex items-center flex-wrap gap-2">
                      {(msg.status === "DRAFT" ||
                        msg.status === "SCHEDULED" ||
                        msg.status === "PARTIAL" ||
                        msg.status === "FAILED") && (
                        <button
                          onClick={() => handleOpenEdit(msg)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 cursor-pointer"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                      )}

                      {msg.status === "SCHEDULED" && (
                        <>
                          <button
                            onClick={() => unscheduleMutation.mutate(msg.id)}
                            disabled={unscheduleMutation.isPending}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/50 text-xs font-semibold text-amber-800 dark:text-amber-200 hover:bg-amber-100 cursor-pointer"
                          >
                            <Clock className="w-3.5 h-3.5 text-amber-600" />
                            <span>Unschedule</span>
                          </button>
                          <button
                            onClick={() => {
                              setMessageToSend(msg);
                              setIsScheduling(false);
                              setScheduleDateTime("");
                              setSendError(null);
                              setLiveConfirmed(false);
                              setIsSendConfirmOpen(true);
                            }}
                            className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs cursor-pointer"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>Send Now</span>
                          </button>
                          <button
                            onClick={() => cancelMutation.mutate(msg.id)}
                            disabled={cancelMutation.isPending}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 text-xs font-bold cursor-pointer"
                          >
                            <Ban className="w-3.5 h-3.5" />
                            <span>Cancel</span>
                          </button>
                        </>
                      )}

                      {msg.status === "DRAFT" && (
                        <button
                          onClick={() => {
                            if ((msg.channel || "EMAIL").toUpperCase() === "EMAIL") {
                              const emailErr = validateCampaignEmailBodyHtml(msg.bodyHtml || "");
                              if (emailErr) {
                                setBannerError(`${msg.name}: ${emailErr} Click Edit to fix.`);
                                return;
                              }
                            }
                            setBannerError(null);
                            setMessageToSend(msg);
                            setIsScheduling(false);
                            setScheduleDateTime("");
                            setSendError(null);
                            setLiveConfirmed(false);
                            setIsSendConfirmOpen(true);
                          }}
                          className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>Send Broadcast</span>
                        </button>
                      )}

                      {(msg.status === "PAUSED" || msg.status === "PARTIAL" || msg.status === "FAILED") && (
                        <>
                          {(stats.queued > 0 || msg.status === "PAUSED" || stats.failed === 0) && (
                            <button
                              onClick={() => resumeMutation.mutate({ msgId: msg.id, retryFailed: false })}
                              disabled={resumeMutation.isPending}
                              className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-xs cursor-pointer"
                            >
                              {msg.status === "PAUSED" ? (
                                <Play className="w-3.5 h-3.5" />
                              ) : (
                                <RefreshCw className={`w-3.5 h-3.5 ${resumeMutation.isPending ? "animate-spin" : ""}`} />
                              )}
                              <span>{msg.status === "FAILED" ? "Retry Failed" : "Resume Send"}</span>
                            </button>
                          )}
                        </>
                      )}

                      {stats.failed > 0 && msg.status !== "SENDING" && (
                        <button
                          onClick={() => resumeMutation.mutate({ msgId: msg.id, retryFailed: true })}
                          disabled={resumeMutation.isPending}
                          className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-xs cursor-pointer"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${resumeMutation.isPending ? "animate-spin" : ""}`} />
                          <span>Retry Failed ({stats.failed})</span>
                        </button>
                      )}

                      {msg.status === "SENDING" && (
                        <>
                          <button
                            onClick={() => pauseMutation.mutate(msg.id)}
                            disabled={pauseMutation.isPending}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 text-xs font-bold cursor-pointer"
                          >
                            <Pause className="w-3.5 h-3.5" />
                            <span>Pause</span>
                          </button>
                          <button
                            onClick={() => cancelMutation.mutate(msg.id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 text-xs font-bold cursor-pointer"
                          >
                            <Ban className="w-3.5 h-3.5" />
                            <span>Stop / Cancel</span>
                          </button>
                        </>
                      )}

                      {(msg.status === "DRAFT" || msg.status === "CANCELLED") && (
                        <button
                          onClick={() => setMessageToDelete(msg)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                          title="Delete message"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── CREATE / EDIT MESSAGE MODAL ── */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
          <div
            className={`bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full ${
              formChannel === "EMAIL" ? "max-w-5xl" : "max-w-3xl"
            } max-h-[92vh] overflow-y-auto shadow-2xl p-6 space-y-5`}
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {editingMessage ? "Edit Campaign Message" : "Create New Campaign Message"}
                </h3>
                <p className="text-xs text-slate-500">
                  Target: <strong>{campaignName}</strong>
                </p>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            {/* Send Mode Banner inside Modal (updates reactively with formChannel) */}
            <CampaignSendModeBanner
              channel={formChannel}
              config={sendModeData}
              className="mb-1"
            />

            <div className="space-y-4 text-xs">
              {/* Channel Selector */}
              <div className="space-y-1.5">
                <label className="font-bold text-slate-700 dark:text-slate-300 block">Delivery Channel *</label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={Boolean(editingMessage)}
                    onClick={() => {
                      setFormChannel("EMAIL");
                      setModalAudiencePreview(null);
                      if (formAudienceScope === "MANUAL_PHONES") {
                        setFormAudienceScope("MANUAL_EMAILS");
                      }
                    }}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
                      formChannel === "EMAIL"
                        ? "bg-blue-600 text-white shadow-xs"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200"
                    } ${editingMessage ? "opacity-60 cursor-not-allowed" : ""}`}
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>Email Broadcast</span>
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(editingMessage)}
                    onClick={() => {
                      setFormChannel("WHATSAPP");
                      setModalAudiencePreview(null);
                      if (formAudienceScope === "MANUAL_EMAILS") {
                        setFormAudienceScope("MANUAL_PHONES");
                      } else if (formAudienceScope === "ALL_CRM") {
                        setFormAudienceScope("ALL_LEADS");
                      }
                    }}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
                      formChannel === "WHATSAPP"
                        ? "bg-emerald-600 text-white shadow-xs"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200"
                    } ${editingMessage ? "opacity-60 cursor-not-allowed" : ""}`}
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>WhatsApp Template</span>
                  </button>
                </div>
              </div>

              {/* Permanent Warning for WhatsApp */}
              {formChannel === "WHATSAPP" && (
                <div className="p-3.5 rounded-xl border border-emerald-300 dark:border-emerald-700/80 bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200 text-xs flex items-center gap-2.5">
                  <Info className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span className="font-medium">
                    WhatsApp only delivers to leads who explicitly opted in. Template must be pre-approved in Twilio.
                  </span>
                </div>
              )}

              {/* Message Name */}
              <div className="space-y-1">
                <label className="font-bold text-slate-700 dark:text-slate-300">Message Internal Name *</label>
                <input
                  type="text"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="e.g. Q4 Executive Product Update"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-medium"
                />
              </div>

              {/* Channel-Specific Fields */}
              {formChannel === "WHATSAPP" ? (
                <WhatsAppTemplatePicker
                  campaignId={campaignId}
                  campaignName={campaignName}
                  campaignCode={campaignCode}
                  templateSid={formTemplateSid}
                  onTemplateSidChange={setFormTemplateSid}
                  variables={formTemplateVariables}
                  onVariablesChange={setFormTemplateVariables}
                  useCustomerNames={useCustomerNames}
                />
              ) : (
                <div className="space-y-4">
                  {/* Email Subject Line */}
                  <div className="space-y-1">
                    <label className="font-bold text-slate-700 dark:text-slate-300">Email Subject Line *</label>
                    <input
                      type="text"
                      value={formSubject}
                      onChange={(e) => setFormSubject(e.target.value)}
                      placeholder="e.g. Black Friday Sale — Ends Tomorrow for {{company}}"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-medium"
                    />
                  </div>

                  {/* Visual Poster & Block Builder + Live Gmail Preview + Send Test */}
                  <CampaignEmailBuilder
                    key={editingMessage?.id || "new-email-builder"}
                    campaignId={campaignId}
                    campaignName={campaignName}
                    campaignCode={campaignCode}
                    currency={currency}
                    subject={formSubject}
                    bodyHtml={formBodyHtml}
                    onChangeBodyHtml={setFormBodyHtml}
                    defaultTestEmail={user?.email || ""}
                    whatsappNumber={sendModeData?.whatsappBusinessNumber}
                    token={token}
                  />
                </div>
              )}

              {/* Audience Filter Accordion / Box */}
              <div className="space-y-3 p-4 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200/80 dark:border-slate-700/80">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <span className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-blue-500" />
                    Who Should Receive This?
                  </span>
                  <button
                    type="button"
                    onClick={handleRunModalPreview}
                    disabled={isModalPreviewLoading}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-[11px] cursor-pointer"
                  >
                    <RefreshCw className={`w-3 h-3 ${isModalPreviewLoading ? "animate-spin" : ""}`} />
                    <span>Check Recipient Count</span>
                  </button>
                </div>

                {/* Audience Scope Selector (Email + WhatsApp) */}
                {formChannel === "EMAIL" ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {[
                      { id: "ALL_LEADS" as CampaignAudienceScope, title: "Active Leads", desc: "Pipeline leads (New, Contacted, Qualified)" },
                      { id: "EXISTING_CUSTOMERS" as CampaignAudienceScope, title: "Existing Customers (CX)", desc: "Accounts, Contacts & Converted deals" },
                      { id: "ALL_CRM" as CampaignAudienceScope, title: "Everyone (CX + Leads)", desc: "All customers & leads combined" },
                      { id: "SPECIFIC_LEADS" as CampaignAudienceScope, title: "Pick People", desc: "Search & tick specific leads" },
                      { id: "MANUAL_EMAILS" as CampaignAudienceScope, title: "Paste Emails / CSV", desc: "Any external email list or sheet" },
                      { id: "CAMPAIGN" as CampaignAudienceScope, title: "This Campaign Only", desc: "Leads tagged to this campaign" }
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setFormAudienceScope(opt.id);
                          setModalAudiencePreview(null);
                        }}
                        className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                          formAudienceScope === opt.id
                            ? "bg-blue-50 border-blue-400 text-blue-800 dark:bg-blue-950/60 dark:border-blue-600 dark:text-blue-200 shadow-xs"
                            : "bg-white border-slate-200 text-slate-700 hover:border-slate-300 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-300"
                        }`}
                      >
                        <div className="text-xs font-bold">{opt.title}</div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">{opt.desc}</div>
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {[
                      { id: "CAMPAIGN" as CampaignAudienceScope, title: "This Campaign Only", desc: "Opted-in leads tagged to this campaign" },
                      { id: "ALL_LEADS" as CampaignAudienceScope, title: "All Opted-In Leads", desc: "Active opted-in pipeline leads" },
                      { id: "EXISTING_CUSTOMERS" as CampaignAudienceScope, title: "Existing Customers (CX)", desc: "Contacts, Accounts & Won deals" },
                      { id: "SPECIFIC_LEADS" as CampaignAudienceScope, title: "Pick People", desc: "Search & tick leads with phone" },
                      { id: "MANUAL_PHONES" as CampaignAudienceScope, title: "Paste Phones / CSV", desc: "Upload phone numbers (with country code)" }
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setFormAudienceScope(opt.id);
                          setModalAudiencePreview(null);
                        }}
                        className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                          formAudienceScope === opt.id
                            ? "bg-emerald-50 border-emerald-400 text-emerald-900 dark:bg-emerald-950/60 dark:border-emerald-600 dark:text-emerald-200 shadow-xs"
                            : "bg-white border-slate-200 text-slate-700 hover:border-slate-300 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-300"
                        }`}
                      >
                        <div className="text-xs font-bold">{opt.title}</div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">{opt.desc}</div>
                      </button>
                    ))}
                  </div>
                )}

                {/* CX SCOPE INFO & OPTIONAL INDUSTRY FILTER */}
                {formAudienceScope === "EXISTING_CUSTOMERS" && (
                  <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-2">
                    <p className="text-[11px] font-medium text-emerald-900 dark:text-emerald-200">
                      Targets all <strong>Accounts</strong>, <strong>Contacts</strong>, and <strong>Converted / Won</strong> customers — automatically deduplicated and skipping anyone who opted out.
                    </p>
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                        Optional: Filter CX by Industry
                      </label>
                      <input
                        type="text"
                        value={formIndustry}
                        onChange={(e) => setFormIndustry(e.target.value)}
                        placeholder="Leave blank for ALL customers (or e.g. Construction, Real Estate)"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900 text-xs"
                      />
                    </div>
                  </div>
                )}

                {/* OPTION 2: PICK SPECIFIC LEADS */}
                {formAudienceScope === "SPECIFIC_LEADS" && (
                  <div className="space-y-2.5">
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                        <input
                          type="text"
                          value={leadPickerSearch}
                          onChange={(e) => {
                            setLeadPickerSearch(e.target.value);
                            setLeadPickerLimit(50);
                          }}
                          placeholder="Search CRM leads by name, company, or email..."
                          className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                        />
                      </div>
                      <span className="px-2.5 py-1 rounded-lg bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 font-bold text-[11px] shrink-0">
                        {formSelectedLeadIds.length} selected
                      </span>
                    </div>

                    <div className="max-h-48 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
                      {isLeadPickerLoading ? (
                        <div className="p-4 text-center text-xs text-slate-400">Loading leads...</div>
                      ) : !leadPickerData?.rows || leadPickerData.rows.length === 0 ? (
                        <div className="p-4 text-center text-xs text-slate-400">
                          {formChannel === "WHATSAPP" ? "No leads with phone found." : "No leads with email found."}
                        </div>
                      ) : (
                        <>
                          {leadPickerData.rows.map((l: any) => {
                            const checked = formSelectedLeadIds.includes(l.id);
                            const displayName = [l.firstName, l.lastName].filter(Boolean).join(" ") || l.company || l.email;
                            const isEmailOptedOut = formChannel === "EMAIL" && l.optedOutEmail === true;
                            const isWaOptedOut = formChannel === "WHATSAPP" && l.optedOutWhatsapp === true;
                            const isWaNoConsent =
                              formChannel === "WHATSAPP" && !isWaOptedOut && l.whatsappConsentStatus !== "OPTED_IN";
                            return (
                              <label
                                key={l.id}
                                className={`flex items-center justify-between gap-2 px-3 py-2 cursor-pointer text-xs hover:bg-slate-50 dark:hover:bg-slate-800/60 ${
                                  checked ? "bg-blue-50/50 dark:bg-blue-950/30" : ""
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => {
                                      setFormSelectedLeadIds((prev) =>
                                        checked ? prev.filter((id) => id !== l.id) : [...prev, l.id]
                                      );
                                    }}
                                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                                  />
                                  <div className="min-w-0">
                                    <div className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                                      {displayName} {l.company ? `· ${l.company}` : ""}
                                    </div>
                                    <div className="text-[10px] text-slate-500 font-mono truncate">
                                      {formChannel === "WHATSAPP" ? l.phone : l.email}
                                    </div>
                                  </div>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  {isEmailOptedOut && (
                                    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-rose-100 text-rose-700">
                                      Opted Out
                                    </span>
                                  )}
                                  {isWaOptedOut && (
                                    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-rose-100 text-rose-700">
                                      WA Opted Out
                                    </span>
                                  )}
                                  {isWaNoConsent && (
                                    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                                      No WA Consent
                                    </span>
                                  )}
                                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                                    {l.status}
                                  </span>
                                </div>
                              </label>
                            );
                          })}
                          {leadPickerData.totalFetched >= leadPickerLimit && (
                            <div className="p-2 text-center bg-slate-50 dark:bg-slate-800/40">
                              <button
                                type="button"
                                onClick={() => setLeadPickerLimit((lim) => lim + 50)}
                                className="px-3 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-bold text-blue-600 hover:bg-blue-50 cursor-pointer"
                              >
                                Load More Leads...
                              </button>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                )}

                {/* OPTION 3: PASTE EMAILS OR UPLOAD CSV */}
                {formChannel === "EMAIL" && formAudienceScope === "MANUAL_EMAILS" && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        Paste email addresses (one per line or comma-separated) or upload a CSV file:
                      </span>
                      <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 cursor-pointer">
                        <span>Upload CSV</span>
                        <input
                          type="file"
                          accept=".csv,.txt"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            const reader = new FileReader();
                            reader.onload = () => {
                              const text = String(reader.result || "");
                              setFormManualEmailsText((prev) => (prev ? `${prev}\n${text}` : text));
                            };
                            reader.readAsText(file);
                            e.target.value = "";
                          }}
                        />
                      </label>
                    </div>
                    <textarea
                      rows={4}
                      value={formManualEmailsText}
                      onChange={(e) => setFormManualEmailsText(e.target.value)}
                      placeholder={"Alex Morgan, alex@company.com\nclient@company.com"}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                    />
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                        {parsedManualEmails.length} unique email{parsedManualEmails.length === 1 ? "" : "s"} detected
                        {Object.keys(manualEmailParse.namesByKey).length > 0
                          ? ` (${Object.keys(manualEmailParse.namesByKey).length} with name)`
                          : ""}
                      </span>
                      {manualEmailParse.invalidLines.length > 0 && (
                        <span
                          className="font-semibold text-amber-700 dark:text-amber-400"
                          title={manualEmailParse.invalidLines.slice(0, 5).join(" | ")}
                        >
                          · {manualEmailParse.invalidLines.length} invalid row{manualEmailParse.invalidLines.length === 1 ? "" : "s"} skipped ({manualEmailParse.invalidLines[0]})
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {/* OPTION 3B: PASTE WHATSAPP PHONES OR UPLOAD CSV */}
                {formChannel === "WHATSAPP" && formAudienceScope === "MANUAL_PHONES" && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        Paste phone numbers with country code (e.g. +9665...) or upload a CSV file:
                      </span>
                      <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 cursor-pointer">
                        <span>Upload CSV</span>
                        <input
                          type="file"
                          accept=".csv,.txt"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            const reader = new FileReader();
                            reader.onload = () => {
                              const text = String(reader.result || "");
                              setFormManualPhonesText((prev) => (prev ? `${prev}\n${text}` : text));
                            };
                            reader.readAsText(file);
                            e.target.value = "";
                          }}
                        />
                      </label>
                    </div>
                    <textarea
                      rows={4}
                      value={formManualPhonesText}
                      onChange={(e) => setFormManualPhonesText(e.target.value)}
                      placeholder={"Sara Ahmed, +966501112233\n+966554445566"}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                    />
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                        {parsedManualPhones.length} valid phone number{parsedManualPhones.length === 1 ? "" : "s"} detected
                        {Object.keys(manualPhoneParse.namesByKey).length > 0
                          ? ` (${Object.keys(manualPhoneParse.namesByKey).length} with name)`
                          : ""}
                      </span>
                      {manualPhoneParse.invalidLines.length > 0 && (
                        <span
                          className="font-semibold text-amber-700 dark:text-amber-400"
                          title={manualPhoneParse.invalidLines.slice(0, 5).join(" | ")}
                        >
                          · {manualPhoneParse.invalidLines.length} invalid row{manualPhoneParse.invalidLines.length === 1 ? "" : "s"} skipped ({manualPhoneParse.invalidLines[0]})
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {/* OPTION 1, ALL_CRM & CAMPAIGN: STATUS / SCORE / INDUSTRY / COUNTRY FILTERS */}
                {(formAudienceScope === "ALL_LEADS" ||
                  formAudienceScope === "ALL_CRM" ||
                  formAudienceScope === "CAMPAIGN") && (
                  <>
                {/* Status Checkboxes */}
                <div className="space-y-1.5">
                  <span className="font-semibold text-slate-600 dark:text-slate-400 text-[11px]">
                    Lead Statuses:
                  </span>
                  <div className="flex items-center gap-2 flex-wrap">
                    {AVAILABLE_STATUSES.map((st) => {
                      const isChecked = formStatuses.includes(st);
                      return (
                        <label
                          key={st}
                          className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer transition-all ${
                            isChecked
                              ? "bg-blue-50 border-blue-300 text-blue-700 dark:bg-blue-950 dark:border-blue-700 dark:text-blue-300"
                              : "bg-white border-slate-200 text-slate-600 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-400"
                          }`}
                        >
                          <input
                            type="checkbox"
                            className="hidden"
                            checked={isChecked}
                            onChange={() => {
                              if (isChecked) {
                                setFormStatuses(formStatuses.filter((s) => s !== st));
                              } else {
                                setFormStatuses([...formStatuses, st]);
                              }
                            }}
                          />
                          {st}
                        </label>
                      );
                    })}
                  </div>
                </div>

                {/* Score & Industry & Country */}
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">Min Score</label>
                    <input
                      type="number"
                      value={formMinScore}
                      onChange={(e) => setFormMinScore(e.target.value)}
                      placeholder="e.g. 50"
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">Max Score</label>
                    <input
                      type="number"
                      value={formMaxScore}
                      onChange={(e) => setFormMaxScore(e.target.value)}
                      placeholder="e.g. 100"
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">Industry</label>
                    <input
                      type="text"
                      value={formIndustry}
                      onChange={(e) => setFormIndustry(e.target.value)}
                      placeholder="e.g. Technology"
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">Country / Territory</label>
                    <input
                      type="text"
                      value={formCountry}
                      onChange={(e) => setFormCountry(e.target.value)}
                      placeholder="e.g. UAE, Saudi Arabia"
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                    />
                  </div>
                </div>

                {/* Also include leads from campaigns */}
                {formAudienceScope === "CAMPAIGN" && otherCampaigns.length > 0 && (
                  <div className="space-y-1.5 pt-2 border-t border-slate-200/60 dark:border-slate-700/60">
                    <span className="font-semibold text-slate-600 dark:text-slate-400 text-[11px] block">
                      Also include leads from campaigns:
                    </span>
                    <div className="flex items-center gap-2 flex-wrap max-h-36 overflow-y-auto p-0.5">
                      {otherCampaigns.map((c) => {
                        const isChecked = formIncludeCampaignIds.includes(c.id);
                        return (
                          <label
                            key={c.id}
                            className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer transition-all flex items-center gap-1.5 ${
                              isChecked
                                ? "bg-purple-50 border-purple-300 text-purple-700 dark:bg-purple-950 dark:border-purple-700 dark:text-purple-300"
                                : "bg-white border-slate-200 text-slate-600 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-400"
                            }`}
                          >
                            <input
                              type="checkbox"
                              className="hidden"
                              checked={isChecked}
                              onChange={() => {
                                if (isChecked) {
                                  setFormIncludeCampaignIds(formIncludeCampaignIds.filter((id) => id !== c.id));
                                } else {
                                  setFormIncludeCampaignIds([...formIncludeCampaignIds, c.id]);
                                }
                              }}
                            />
                            <span>{c.name} {c.code ? `(${c.code})` : ""}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}
                  </>
                )}

                {/* Audience Live Preview Result inside modal */}
                {modalAudiencePreview && (
                  <div className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <span className="font-bold text-emerald-600 dark:text-emerald-400 text-xs">
                        {modalAudiencePreview.eligibleCount} Eligible Recipients ({formChannel})
                      </span>
                      <span className="text-[11px] text-slate-400">
                        Total Excluded: {modalAudiencePreview.excludedCount}
                      </span>
                    </div>

                    {/* Exclusions Breakdown Pills */}
                    <div className="flex items-center gap-1.5 flex-wrap text-[10px]">
                      {modalAudiencePreview.excludedByReason?.noConsent !== undefined && modalAudiencePreview.excludedByReason.noConsent > 0 && (
                        <span className="px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200">
                          No consent: {modalAudiencePreview.excludedByReason.noConsent}
                        </span>
                      )}
                      {modalAudiencePreview.excludedByReason?.optedOut !== undefined && modalAudiencePreview.excludedByReason.optedOut > 0 && (
                        <span className="px-2 py-0.5 rounded bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200">
                          Opted out: {modalAudiencePreview.excludedByReason.optedOut}
                        </span>
                      )}
                      {modalAudiencePreview.excludedByReason?.noPhone !== undefined && modalAudiencePreview.excludedByReason.noPhone > 0 && (
                        <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                          No phone: {modalAudiencePreview.excludedByReason.noPhone}
                        </span>
                      )}
                      {modalAudiencePreview.excludedByReason?.invalidPhone !== undefined && modalAudiencePreview.excludedByReason.invalidPhone > 0 && (
                        <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                          Invalid phone: {modalAudiencePreview.excludedByReason.invalidPhone}
                        </span>
                      )}
                      {modalAudiencePreview.excludedByReason?.invalidEmail !== undefined && modalAudiencePreview.excludedByReason.invalidEmail > 0 && (
                        <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                          Invalid email: {modalAudiencePreview.excludedByReason.invalidEmail}
                        </span>
                      )}
                      {modalAudiencePreview.excludedByReason?.duplicate !== undefined && modalAudiencePreview.excludedByReason.duplicate > 0 && (
                        <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                          Duplicates: {modalAudiencePreview.excludedByReason.duplicate}
                        </span>
                      )}
                      {modalAudiencePreview.excludedByReason?.closedStatus !== undefined && modalAudiencePreview.excludedByReason.closedStatus > 0 && (
                        <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                          Closed status: {modalAudiencePreview.excludedByReason.closedStatus}
                        </span>
                      )}
                    </div>

                    {modalAudiencePreview.sample.length > 0 && (
                      <div className="max-h-32 overflow-y-auto text-[11px] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="crm-table-head-row">
                              <th className="crm-th py-2 px-2.5">Name</th>
                              <th className="crm-th py-2 px-2.5">{formChannel === "WHATSAPP" ? "Phone (Masked)" : "Email"}</th>
                              <th className="crm-th py-2 px-2.5">Score</th>
                              <th className="crm-th py-2 px-2.5">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {modalAudiencePreview.sample.map((s) => (
                              <tr key={s.id}>
                                <td className="p-1.5 font-medium">{s.firstName} {s.lastName}</td>
                                <td className="p-1.5 text-slate-500 font-mono text-[10px]">
                                  {formChannel === "WHATSAPP" ? (s.phone || "—") : s.email}
                                </td>
                                <td className="p-1.5">{s.leadScore ?? "—"}</td>
                                <td className="p-1.5 font-bold">{s.status}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Modal Actions */}
            <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  saveMutation.isPending ||
                  !formName ||
                  (formChannel === "WHATSAPP" ? !formTemplateSid : !formSubject || !formBodyHtml)
                }
                onClick={() => {
                  setOpenSendAfterSave(false);
                  saveMutation.mutate();
                }}
                className="px-4 py-2 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/60 disabled:opacity-50 text-blue-700 dark:text-blue-300 text-xs font-bold cursor-pointer"
              >
                {saveMutation.isPending && !openSendAfterSave ? "Saving..." : editingMessage ? "Save Changes" : "Save Draft"}
              </button>
              <button
                type="button"
                disabled={
                  saveMutation.isPending ||
                  !formName ||
                  (formChannel === "WHATSAPP" ? !formTemplateSid : !formSubject || !formBodyHtml)
                }
                onClick={() => {
                  if (formChannel === "EMAIL") {
                    const emailErr = validateCampaignEmailBodyHtml(formBodyHtml);
                    if (emailErr) {
                      setFormError(emailErr);
                      return;
                    }
                  }
                  setFormError(null);
                  setOpenSendAfterSave(true);
                  saveMutation.mutate();
                }}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold shadow-xs cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{saveMutation.isPending && openSendAfterSave ? "Preparing..." : "Save & Send"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── SEND CONFIRMATION MODAL ── */}
      {isSendConfirmOpen && messageToSend && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-emerald-50 dark:bg-emerald-950 flex items-center justify-center text-emerald-600 shrink-0">
                <Send className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">Confirm Campaign Broadcast</h3>
                <p className="text-xs text-slate-500">"{messageToSend.name}"</p>
              </div>
            </div>

            {/* Visible Send Mode Banner inside Send Broadcast Confirmation */}
            {(() => {
              const channelKey = messageToSend.channel === "WHATSAPP" ? "whatsapp" : "email";
              const targetMode = computeChannelSendMode(sendModeData?.[channelKey]);
              const isLive = targetMode.mode === "LIVE";

              return (
                <div className="space-y-3">
                  <CampaignSendModeBanner
                    channel={messageToSend.channel || "EMAIL"}
                    config={sendModeData}
                  />

                  {isLive && (
                    <label className="flex items-start gap-2.5 p-3 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50/80 dark:bg-rose-950/50 text-rose-900 dark:text-rose-100 text-xs font-bold cursor-pointer transition-all shadow-xs">
                      <input
                        type="checkbox"
                        checked={liveConfirmed}
                        onChange={(e) => setLiveConfirmed(e.target.checked)}
                        className="mt-0.5 rounded border-rose-400 text-rose-600 focus:ring-rose-500 cursor-pointer"
                      />
                      <span>
                        I understand this broadcast is LIVE and will be sent to ALL eligible recipients.
                      </span>
                    </label>
                  )}
                </div>
              );
            })()}

            {sendError && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 text-xs text-rose-700 dark:text-rose-300">
                {sendError}
              </div>
            )}

            {/* Schedule Option */}
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
              <label className="flex items-center gap-2 cursor-pointer select-none text-xs font-semibold text-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={isScheduling}
                  onChange={(e) => {
                    setIsScheduling(e.target.checked);
                    if (!e.target.checked) setScheduleDateTime("");
                  }}
                  className="rounded text-blue-600 focus:ring-blue-500"
                />
                <span>Schedule for later</span>
              </label>

              {isScheduling && (
                <div className="pt-2 space-y-1">
                  <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Send at (Date & Time):
                  </label>
                  <input
                    type="datetime-local"
                    value={scheduleDateTime}
                    min={formatLocalDateTimeMin(60000)}
                    onChange={(e) => setScheduleDateTime(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs bg-white dark:bg-slate-900"
                  />
                </div>
              )}
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300">
              {isScheduling
                ? `This will schedule your ${messageToSend.channel === "WHATSAPP" ? "WhatsApp broadcast" : "email campaign"} to deliver automatically at the selected time.`
                : `Ready to queue your ${messageToSend.channel === "WHATSAPP" ? "WhatsApp messages" : "email campaign"} for all matching recipients?`}
            </p>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                onClick={() => {
                  setIsSendConfirmOpen(false);
                  setMessageToSend(null);
                  setIsScheduling(false);
                  setScheduleDateTime("");
                  setLiveConfirmed(false);
                }}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                disabled={
                  sendMutation.isPending ||
                  (isScheduling && !scheduleDateTime) ||
                  (computeChannelSendMode(
                    messageToSend.channel === "WHATSAPP"
                      ? sendModeData?.whatsapp
                      : sendModeData?.email
                  ).mode === "LIVE" &&
                    !liveConfirmed)
                }
                onClick={() => sendMutation.mutate(messageToSend.id)}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold shadow-xs cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>
                  {sendMutation.isPending
                    ? isScheduling ? "Scheduling..." : "Sending..."
                    : isScheduling ? "Schedule Campaign" : "Send Campaign Now"}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── DELETE CONFIRMATION MODAL ── */}
      {messageToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-sm p-6 shadow-2xl space-y-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Delete Campaign Message?</h3>
            <p className="text-xs text-slate-500">
              Are you sure you want to delete <strong>{messageToDelete.name}</strong>? This action cannot be undone.
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                onClick={() => setMessageToDelete(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                disabled={deleteMutation.isPending}
                onClick={() => deleteMutation.mutate(messageToDelete.id)}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-xs cursor-pointer"
              >
                {deleteMutation.isPending ? "Deleting..." : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── AUDIENCE PREVIEW DRAWER ── */}
      {isPreviewDrawerOpen && previewMessage && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/50 backdrop-blur-xs">
          <div className="w-full max-w-xl bg-white dark:bg-slate-900 h-full shadow-2xl p-6 overflow-y-auto space-y-5">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
              <div className="space-y-0.5">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">Audience Filter & Matching Leads</h3>
                <p className="text-xs text-slate-500">{previewMessage.name}</p>
              </div>
              <button
                onClick={() => setIsPreviewDrawerOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {isDrawerPreviewLoading ? (
              <div className="p-8 text-center text-slate-400 text-xs">
                <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-blue-500" />
                Calculating matching audience...
              </div>
            ) : drawerPreviewData ? (
              <div className="space-y-4">
                {/* Stat pills */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3 bg-emerald-50 dark:bg-emerald-950/60 rounded-xl border border-emerald-200 dark:border-emerald-800">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 block">
                      Eligible Audience
                    </span>
                    <span className="text-xl font-black text-emerald-800 dark:text-emerald-200">
                      {drawerPreviewData.eligibleCount}
                    </span>
                  </div>

                  <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                      Excluded Leads
                    </span>
                    <span className="text-xl font-black text-slate-700 dark:text-slate-300">
                      {drawerPreviewData.excludedCount}
                    </span>
                  </div>
                </div>

                {/* Excluded Breakdown */}
                <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl text-xs space-y-1">
                  <span className="font-bold text-slate-700 dark:text-slate-300 block text-[11px]">
                    Automatic Exclusion Breakdown:
                  </span>
                  {previewMessage.channel === "WHATSAPP" ? (
                    <div className="grid grid-cols-2 gap-2 text-slate-500 text-[11px]">
                      <div>• No WhatsApp Consent: <strong>{drawerPreviewData.excludedByReason.noConsent ?? 0}</strong></div>
                      <div>• Opted Out: <strong>{drawerPreviewData.excludedByReason.optedOut ?? 0}</strong></div>
                      <div>• No Phone: <strong>{drawerPreviewData.excludedByReason.noPhone ?? 0}</strong></div>
                      <div>• Invalid Phone: <strong>{drawerPreviewData.excludedByReason.invalidPhone ?? 0}</strong></div>
                      <div>• Duplicate Phone: <strong>{drawerPreviewData.excludedByReason.duplicate ?? 0}</strong></div>
                      <div>• Closed/Converted: <strong>{drawerPreviewData.excludedByReason.closedStatus ?? 0}</strong></div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2 text-slate-500 text-[11px]">
                      <div>• Opted Out: <strong>{drawerPreviewData.excludedByReason.optedOut}</strong></div>
                      <div>• Invalid/No Email: <strong>{drawerPreviewData.excludedByReason.invalidEmail}</strong></div>
                      <div>• Duplicate Email: <strong>{drawerPreviewData.excludedByReason.duplicate}</strong></div>
                      <div>• Closed/Converted: <strong>{drawerPreviewData.excludedByReason.closedStatus}</strong></div>
                    </div>
                  )}
                </div>

                {/* Matching Samples */}
                <div className="space-y-2">
                  <span className="font-bold text-xs text-slate-800 dark:text-slate-200 block">
                    Sample Matching Leads (up to 10):
                  </span>
                  {drawerPreviewData.sample.length === 0 ? (
                    <div className="p-4 text-center text-xs text-slate-400 bg-slate-50 dark:bg-slate-800 rounded-xl">
                      No leads match current audience filters.
                    </div>
                  ) : (
                    <div className="crm-table-card text-xs">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="crm-table-head-row">
                            <th className="crm-th py-2.5 px-3">Name</th>
                            <th className="crm-th py-2.5 px-3">{previewMessage.channel === "WHATSAPP" ? "Phone" : "Email"}</th>
                            <th className="crm-th py-2.5 px-3">Company</th>
                            <th className="crm-th py-2.5 px-3">Score</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {drawerPreviewData.sample.map((s) => (
                            <tr key={s.id}>
                              <td className="p-2.5 font-semibold text-slate-900 dark:text-white">
                                {s.firstName} {s.lastName}
                              </td>
                              <td className="p-2.5 text-slate-500 font-mono">
                                {previewMessage.channel === "WHATSAPP"
                                  ? (s.maskedPhone || s.phone || "—")
                                  : s.email}
                              </td>
                              <td className="p-2.5 text-slate-500">{s.company || "—"}</td>
                              <td className="p-2.5 font-bold text-blue-600 dark:text-blue-400">{s.leadScore ?? "—"}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}

      {/* ── RECIPIENTS LOG DRAWER ── */}
      {isRecipientsDrawerOpen && selectedMessageForRecipients && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/50 backdrop-blur-xs">
          <div className="w-full max-w-2xl bg-white dark:bg-slate-900 h-full shadow-2xl p-6 overflow-y-auto space-y-5">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">Recipient Delivery History</h3>
                <p className="text-xs text-slate-500">
                  {selectedMessageForRecipients.name} &bull;{" "}
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    {selectedMessageForRecipients.channel === "WHATSAPP" ? "WhatsApp Template" : "Email"}
                  </span>
                </p>
              </div>
              <button
                onClick={() => setIsRecipientsDrawerOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Filter, Search & CSV Export Bar */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-xs font-bold text-slate-600 dark:text-slate-400">Status:</span>
                  {["ALL", "SENT", "QUEUED", "FAILED", "SKIPPED"].map((st) => (
                    <button
                      key={st}
                      onClick={() => {
                        setRecipientStatusFilter(st);
                        setRecipientsPage(1);
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                        recipientStatusFilter === st
                          ? "bg-blue-600 text-white"
                          : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200"
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={exportingRecipientsCsv}
                  onClick={async () => {
                    if (!selectedMessageForRecipients) return;
                    setExportingRecipientsCsv(true);
                    try {
                      const csvText = await campaignsApi.exportCampaignMessageRecipientsCsv(
                        campaignId,
                        selectedMessageForRecipients.id,
                        { status: recipientStatusFilter, search: recipientSearch }
                      );
                      const blob = new Blob([csvText], { type: "text/csv;charset=utf-8;" });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement("a");
                      a.href = url;
                      a.download = `recipients-${selectedMessageForRecipients.name.replace(/[^a-z0-9-_]+/gi, "-").toLowerCase()}.csv`;
                      document.body.appendChild(a);
                      a.click();
                      document.body.removeChild(a);
                      URL.revokeObjectURL(url);
                    } catch (err: any) {
                      setBannerError(err?.message || "Failed to export recipients CSV");
                    } finally {
                      setExportingRecipientsCsv(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-600" />
                  <span>{exportingRecipientsCsv ? "Exporting..." : "Export CSV"}</span>
                </button>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={recipientSearch}
                  onChange={(e) => {
                    setRecipientSearch(e.target.value);
                    setRecipientsPage(1);
                  }}
                  placeholder="Search by email, phone, or failure error..."
                  className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                />
              </div>
            </div>

            {/* Table */}
            {isRecipientsLoading ? (
              <div className="p-8 text-center text-slate-400 text-xs">
                <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-blue-500" />
                Loading recipient records...
              </div>
            ) : recipientsData && recipientsData.recipients.length > 0 ? (
              <div className="crm-table-card text-xs">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="crm-table-head-row">
                      <th className="crm-th py-2.5 px-3">
                        {selectedMessageForRecipients.channel === "WHATSAPP" ? "Phone / Recipient" : "Email"}
                      </th>
                      <th className="crm-th py-2.5 px-3">Status</th>
                      <th className="crm-th py-2.5 px-3">Sent At</th>
                      {selectedMessageForRecipients.channel === "WHATSAPP" ? (
                        <>
                          <th className="crm-th py-2.5 px-3">Delivered</th>
                          <th className="crm-th py-2.5 px-3">Read</th>
                        </>
                      ) : (
                        <>
                          <th className="crm-th py-2.5 px-3">Delivered</th>
                          <th className="crm-th py-2.5 px-3">Opened</th>
                          <th className="crm-th py-2.5 px-3">Clicked</th>
                          <th className="crm-th py-2.5 px-3">Unsubscribed</th>
                        </>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {recipientsData.recipients.map((r: CampaignRecipient) => {
                      const isWa = selectedMessageForRecipients.channel === "WHATSAPP";
                      return (
                        <tr key={r.id}>
                          <td className="p-2.5 font-medium text-slate-900 dark:text-white">
                            {isWa ? (r.phone || r.email || "—") : r.email}
                            {r.skipReason && (
                              <span className="text-[10px] text-amber-500 block font-normal">
                                Reason: {r.skipReason}
                              </span>
                            )}
                            {r.error && (
                              <span className="text-[10px] text-rose-500 block font-normal">
                                Error: {r.error}
                              </span>
                            )}
                          </td>
                          <td className="p-2.5">{getRecipientStatusBadge(r.status)}</td>
                          <td className="p-2.5 text-slate-500 text-[11px]">
                            {r.sentAt ? new Date(r.sentAt).toLocaleTimeString() : "—"}
                          </td>
                          {isWa ? (
                            <>
                              <td className="p-2.5 text-[11px]">
                                {r.deliveredAt ? (
                                  <span className="text-emerald-600 font-bold">
                                    Yes ({new Date(r.deliveredAt).toLocaleTimeString()})
                                  </span>
                                ) : (
                                  <span className="text-slate-400">No</span>
                                )}
                              </td>
                              <td className="p-2.5 text-[11px]">
                                {r.readAt ? (
                                  <span className="text-blue-600 font-bold">
                                    Yes ({new Date(r.readAt).toLocaleTimeString()})
                                  </span>
                                ) : (
                                  <span className="text-slate-400">No</span>
                                )}
                              </td>
                            </>
                          ) : (
                            <>
                              <td className="p-2.5 text-[11px]">
                                {r.deliveredAt ? (
                                  <span className="text-emerald-600 font-bold">
                                    Yes ({new Date(r.deliveredAt).toLocaleTimeString()})
                                  </span>
                                ) : (
                                  <span className="text-slate-400">—</span>
                                )}
                              </td>
                              <td className="p-2.5 text-[11px]">
                                {r.openedAt ? (
                                  <span className="text-emerald-600 font-bold">
                                    Yes ({new Date(r.openedAt).toLocaleTimeString()})
                                  </span>
                                ) : (
                                  <span className="text-slate-400">No</span>
                                )}
                              </td>
                              <td className="p-2.5 text-[11px]">
                                {r.clickedAt ? (
                                  <span className="text-purple-600 font-bold">
                                    Yes ({new Date(r.clickedAt).toLocaleTimeString()})
                                  </span>
                                ) : (
                                  <span className="text-slate-400">No</span>
                                )}
                              </td>
                              <td className="p-2.5 text-[11px]">
                                {r.unsubscribedAt ? (
                                  <span className="text-amber-600 font-bold">Yes</span>
                                ) : (
                                  <span className="text-slate-400">—</span>
                                )}
                              </td>
                            </>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {recipientsData.total > 20 && (
                  <div className="flex items-center justify-between px-3 py-2 bg-slate-50 dark:bg-slate-800/70 border-t border-slate-200 dark:border-slate-800 text-[11px]">
                    <span className="text-slate-500">
                      Showing page {recipientsPage} of {Math.max(1, Math.ceil(recipientsData.total / 20))} ({recipientsData.total} total)
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={recipientsPage <= 1}
                        onClick={() => setRecipientsPage((p) => Math.max(1, p - 1))}
                        className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold disabled:opacity-40 cursor-pointer"
                      >
                        Prev
                      </button>
                      <button
                        type="button"
                        disabled={recipientsPage >= Math.ceil(recipientsData.total / 20)}
                        onClick={() => setRecipientsPage((p) => p + 1)}
                        className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold disabled:opacity-40 cursor-pointer"
                      >
                        Next
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-8 text-center text-slate-400 text-xs bg-slate-50 dark:bg-slate-800 rounded-xl">
                No recipient records found matching current filter.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
