import { useState, useEffect, useRef } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  MessageCircle,
  Mail,
  Share2,
  Copy,
  Check,
  CheckCircle,
  RefreshCw,
  ShieldAlert,
  ExternalLink,
  SlidersHorizontal,
  GitBranch,
  Plug,
  Plus,
  Trash2,
  Users,
  Building2,
  Pencil,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { MasterDataNav } from "../components/MasterDataNav";
import { WhatsAppDiagnosticsModal } from "../components/WhatsAppDiagnosticsModal";
import { DealAssignmentSettingsCard } from "../components/DealAssignmentSettingsCard";
import { CommissionSplitAndTiersCard } from "../components/CommissionSplitAndTiersCard";

type ChannelScope = "all_teams" | "specific_team";

interface TeamWhatsAppNumber {
  id: string;
  scope?: ChannelScope;
  teamName: string;
  phoneNumber: string;
  defaultOwnerId?: string | null;
  defaultOwnerName?: string | null;
  memberIds?: string[];
  memberNames?: string[];
  isActive: boolean;
  isDefault?: boolean;
}

interface TeamEmailInbox {
  id: string;
  emailAddress: string;
  scope: ChannelScope;
  teamName: string;
  memberIds?: string[];
  memberNames?: string[];
  isActive: boolean;
  isDefault?: boolean;
}

interface SalesRepOption {
  id: string;
  name: string;
  role?: string;
}

export default function ChannelsIntegrations() {
  const { token, user } = useAuth();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const handledOAuthCodeRef = useRef<string | null>(null);
  const [activeSubTab, setActiveSubTab] = useState<"channels" | "routing">("channels");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [showDiagnostics, setShowDiagnostics] = useState(false);
  const [authCode, setAuthCode] = useState("");
  const [showCodeInput, setShowCodeInput] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [gmailError, setGmailError] = useState<string | null>(null);

  // Add / Edit Team WhatsApp Number form state
  const [showAddTeamForm, setShowAddTeamForm] = useState(false);
  const [editingTeamId, setEditingTeamId] = useState<string | null>(null);
  const [newTeamScope, setNewTeamScope] = useState<ChannelScope>("specific_team");
  const [newTeamName, setNewTeamName] = useState("");
  const [newTeamPhone, setNewTeamPhone] = useState("");
  const [newTeamMemberIds, setNewTeamMemberIds] = useState<string[]>([]);

  // Add / Edit Team Email Inbox form state
  const [showAddEmailForm, setShowAddEmailForm] = useState(false);
  const [editingEmailId, setEditingEmailId] = useState<string | null>(null);
  const [newEmailScope, setNewEmailScope] = useState<ChannelScope>("specific_team");
  const [newEmailTeamName, setNewEmailTeamName] = useState("");
  const [newEmailAddress, setNewEmailAddress] = useState("");
  const [newEmailMemberIds, setNewEmailMemberIds] = useState<string[]>([]);

  const toggleSelection = (list: string[], setList: (v: string[]) => void, id: string) => {
    setList(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  // CRM Sales Reps for Team Member assignment
  const { data: salesReps = [] } = useQuery<SalesRepOption[]>({
    queryKey: ["channelsSalesReps"],
    queryFn: async () => {
      const res = await fetch("/api/v1/salespersons", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return [];
      const raw = await res.json();
      const arr = Array.isArray(raw) ? raw : Array.isArray(raw?.salespersons) ? raw.salespersons : [];
      return arr
        .filter((u: any) => u && u.id)
        .map((u: any) => ({
          id: String(u.id),
          name:
            u.name ||
            `${u.firstName || ""} ${u.lastName || ""}`.trim() ||
            u.email ||
            "Sales Rep",
          role: u.role,
        }));
    },
    enabled: Boolean(token),
  });

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const copyText = (key: string, value: string) => {
    navigator.clipboard.writeText(value);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  // 1. Multi-Team WhatsApp Numbers
  const { data: teamNumbers = [] } = useQuery<TeamWhatsAppNumber[]>({
    queryKey: ["whatsappTeamNumbers"],
    queryFn: async () => {
      const res = await fetch("/api/v1/whatsapp/team-numbers", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return [];
      const data = await res.json();
      return Array.isArray(data?.teams) ? data.teams : [];
    },
    enabled: Boolean(token),
  });

  const saveTeamsMutation = useMutation({
    mutationFn: async (nextTeams: TeamWhatsAppNumber[]) => {
      const res = await fetch("/api/v1/whatsapp/team-numbers", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ teams: nextTeams }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.error || "Failed to update team numbers.");
      }
      const data = await res.json();
      return (data?.teams || nextTeams) as TeamWhatsAppNumber[];
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["whatsappTeamNumbers"] });
      showToast("Team WhatsApp numbers updated.");
    },
    onError: (err: any) => {
      showToast(err?.message || "Failed to update team numbers.");
    },
  });

  const resetTeamForm = () => {
    setEditingTeamId(null);
    setNewTeamScope("specific_team");
    setNewTeamName("");
    setNewTeamPhone("");
    setNewTeamMemberIds([]);
    setShowAddTeamForm(false);
  };

  const handleStartEditTeam = (team: TeamWhatsAppNumber) => {
    const isAll = team.scope === "all_teams" || team.teamName === "All Teams (Company-Wide)";
    setEditingTeamId(team.id);
    setNewTeamScope(isAll ? "all_teams" : "specific_team");
    setNewTeamName(isAll ? "" : team.teamName);
    setNewTeamPhone(team.phoneNumber);
    setNewTeamMemberIds(Array.isArray(team.memberIds) ? team.memberIds : []);
    setShowAddTeamForm(true);
  };

  const handleAddTeam = () => {
    if (!newTeamPhone.trim()) return;
    if (newTeamScope === "specific_team" && !newTeamName.trim()) return;
    const pickedMembers = newTeamScope === "specific_team" ? newTeamMemberIds : [];
    const pickedNames = pickedMembers
      .map((id) => salesReps.find((r) => r.id === id)?.name)
      .filter((n): n is string => Boolean(n));

    const updatedList = editingTeamId
      ? teamNumbers.map((t) =>
          t.id === editingTeamId
            ? {
                ...t,
                scope: newTeamScope,
                teamName: newTeamScope === "all_teams" ? "All Teams (Company-Wide)" : newTeamName.trim(),
                phoneNumber: newTeamPhone.trim(),
                memberIds: pickedMembers,
                memberNames: pickedNames,
              }
            : t
        )
      : [
          ...teamNumbers,
          {
            id: `team-${Date.now()}`,
            scope: newTeamScope,
            teamName: newTeamScope === "all_teams" ? "All Teams (Company-Wide)" : newTeamName.trim(),
            phoneNumber: newTeamPhone.trim(),
            memberIds: pickedMembers,
            memberNames: pickedNames,
            isActive: true,
            isDefault: teamNumbers.length === 0,
          },
        ];

    saveTeamsMutation.mutate(updatedList, {
      onSuccess: () => resetTeamForm(),
    });
  };

  const handleToggleTeamActive = (id: string) => {
    const updated = teamNumbers.map((t) =>
      t.id === id ? { ...t, isActive: !t.isActive } : t
    );
    saveTeamsMutation.mutate(updated);
  };

  const handleDeleteTeam = (id: string) => {
    if (teamNumbers.length <= 1) {
      showToast("At least one primary WhatsApp number is required.");
      return;
    }
    const updated = teamNumbers.filter((t) => t.id !== id);
    saveTeamsMutation.mutate(updated);
  };

  // 2. Multi-Team Email Inboxes
  const { data: teamEmails = [] } = useQuery<TeamEmailInbox[]>({
    queryKey: ["teamEmailInboxes"],
    queryFn: async () => {
      const res = await fetch("/api/v1/whatsapp/team-emails", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return [];
      const data = await res.json();
      return Array.isArray(data?.emails) ? data.emails : [];
    },
    enabled: Boolean(token),
  });

  const saveEmailsMutation = useMutation({
    mutationFn: async (nextEmails: TeamEmailInbox[]) => {
      const res = await fetch("/api/v1/whatsapp/team-emails", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ emails: nextEmails }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.error || "Failed to update team email inboxes.");
      }
      const data = await res.json();
      return (data?.emails || nextEmails) as TeamEmailInbox[];
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["teamEmailInboxes"] });
      showToast("Team email inboxes updated.");
    },
    onError: (err: any) => {
      showToast(err?.message || "Failed to update team email inboxes.");
    },
  });

  const resetEmailForm = () => {
    setEditingEmailId(null);
    setNewEmailScope("specific_team");
    setNewEmailTeamName("");
    setNewEmailAddress("");
    setNewEmailMemberIds([]);
    setShowAddEmailForm(false);
  };

  const handleStartEditEmail = (inbox: TeamEmailInbox) => {
    const isAll = inbox.scope === "all_teams" || inbox.teamName === "All Teams (Company-Wide)";
    setEditingEmailId(inbox.id);
    setNewEmailScope(isAll ? "all_teams" : "specific_team");
    setNewEmailTeamName(isAll ? "" : inbox.teamName);
    setNewEmailAddress(inbox.emailAddress);
    setNewEmailMemberIds(Array.isArray(inbox.memberIds) ? inbox.memberIds : []);
    setShowAddEmailForm(true);
  };

  const handleAddEmail = () => {
    const trimmedEmail = newEmailAddress.trim().toLowerCase();
    if (!trimmedEmail || !trimmedEmail.includes("@")) return;
    if (newEmailScope === "specific_team" && !newEmailTeamName.trim()) return;
    const pickedMembers = newEmailScope === "specific_team" ? newEmailMemberIds : [];
    const pickedNames = pickedMembers
      .map((id) => salesReps.find((r) => r.id === id)?.name)
      .filter((n): n is string => Boolean(n));

    const updatedList = editingEmailId
      ? teamEmails.map((e) =>
          e.id === editingEmailId
            ? {
                ...e,
                emailAddress: trimmedEmail,
                scope: newEmailScope,
                teamName: newEmailScope === "all_teams" ? "All Teams (Company-Wide)" : newEmailTeamName.trim(),
                memberIds: pickedMembers,
                memberNames: pickedNames,
              }
            : e
        )
      : [
          ...teamEmails,
          {
            id: `email-${Date.now()}`,
            emailAddress: trimmedEmail,
            scope: newEmailScope,
            teamName: newEmailScope === "all_teams" ? "All Teams (Company-Wide)" : newEmailTeamName.trim(),
            memberIds: pickedMembers,
            memberNames: pickedNames,
            isActive: true,
            isDefault: teamEmails.length === 0,
          },
        ];

    saveEmailsMutation.mutate(updatedList, {
      onSuccess: () => resetEmailForm(),
    });
  };

  const handleToggleEmailActive = (id: string) => {
    const updated = teamEmails.map((e) =>
      e.id === id ? { ...e, isActive: !e.isActive } : e
    );
    saveEmailsMutation.mutate(updated);
  };

  const handleDeleteEmail = (id: string) => {
    const updated = teamEmails.filter((e) => e.id !== id);
    saveEmailsMutation.mutate(updated);
  };

  // 3. Live WhatsApp Webhook URL (from health endpoint)
  const { data: waHealth } = useQuery({
    queryKey: ["whatsappChannelHealth"],
    queryFn: async () => {
      const res = await fetch("/api/v1/whatsapp/health", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return null;
      return res.json();
    },
    enabled: Boolean(token),
  });

  // 4. Live AI Intake Settings (for Email Filter Mode badge)
  const { data: intakeSettings } = useQuery({
    queryKey: ["aiIntakeSettings"],
    queryFn: async () => {
      const res = await fetch("/api/v1/whatsapp/intake-settings", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return null;
      const data = await res.json();
      return data?.settings || null;
    },
    enabled: Boolean(token),
  });

  // 5. Gmail Connector Status
  const { data: gmailConfig, refetch: refetchGmail } = useQuery({
    queryKey: ["gmailStatus"],
    queryFn: async () => {
      const res = await fetch("/api/v1/gmail/status", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return null;
      return res.json();
    },
    enabled: Boolean(token),
  });

  const connectGmailMutation = useMutation({
    mutationFn: async (code: string) => {
      const res = await fetch("/api/v1/gmail/connect", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ code }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to connect Gmail");
      }
      return res.json();
    },
    onSuccess: () => {
      setShowCodeInput(false);
      setAuthCode("");
      setGmailError(null);
      refetchGmail();
      showToast("Gmail connected successfully!");
    },
    onError: (err: any) => {
      const msg = err.message || "Failed to connect Gmail";
      setGmailError(msg);
      showToast(msg);
    },
  });

  const syncGmailMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/v1/gmail/sync", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.error || `Sync failed (${res.status})`);
      }
      return res.json();
    },
    onSuccess: (data) => {
      setGmailError(null);
      refetchGmail();
      showToast(data?.message || `Gmail synced (${data?.ingestedCount ?? 0} lead(s) ingested).`);
    },
    onError: (err: any) => {
      const msg = err.message || "Failed to sync Gmail";
      setGmailError(msg);
      showToast(msg);
    },
  });

  const disconnectGmailMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/v1/gmail/disconnect", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Disconnect failed");
      return res.json();
    },
    onSuccess: () => {
      refetchGmail();
      showToast("Gmail account disconnected.");
    },
  });

  // Auto-complete Google OAuth when redirected back with ?code=...
  useEffect(() => {
    const code = searchParams.get("code");
    if (code && token && handledOAuthCodeRef.current !== code) {
      handledOAuthCodeRef.current = code;
      connectGmailMutation.mutate(code);
      const next = new URLSearchParams(searchParams);
      next.delete("code");
      next.delete("scope");
      next.delete("authuser");
      next.delete("prompt");
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, token]);

  const handleStartGmailAuth = async () => {
    setGmailError(null);
    try {
      const res = await fetch("/api/v1/gmail/auth-url", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        const msg = err?.error || `Failed to start Gmail OAuth (${res.status}).`;
        setGmailError(msg);
        showToast(msg);
        return;
      }
      const data = await res.json();
      if (data.url && data.url.includes("google.com") && !data.url.includes("MOCK_CLIENT_ID")) {
        window.location.href = data.url;
      } else {
        connectGmailMutation.mutate(`mock_code_${Date.now()}`);
      }
    } catch (e: any) {
      const msg = e?.message || "Failed to start Gmail OAuth flow.";
      setGmailError(msg);
      showToast(msg);
    }
  };

  const waChannel = waHealth?.channelInfo;
  const originBase =
    waChannel?.webhookUrl && waChannel.webhookUrl.startsWith("http")
      ? waChannel.webhookUrl.replace(/\/api\/v1\/whatsapp\/webhook$/, "")
      : window.location.origin;

  const waWebhookUrl = `${originBase}/api/v1/whatsapp/webhook`;
  const isAdmin = ["admin", "director", "sales_director", "sales_manager", "manager"].includes(
    (user?.role || "").toLowerCase()
  );

  return (
    <div className="p-4 sm:p-6 max-w-6xl mx-auto">
      <MasterDataNav />

      {toast && (
        <div className="mb-5 px-4 py-3 rounded-2xl border bg-emerald-50 border-emerald-200 text-emerald-800 flex items-center gap-2 text-xs font-bold shadow-xs">
          <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Clean Header + Sub-Tab Switcher */}
      <div className="bg-white rounded-2xl border border-[var(--crm-card-border,#DCECE0)] p-5 mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-2xs">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200">
            <Plug className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-black text-slate-900">Channels &amp; Integrations</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Assign WhatsApp Business numbers and commercial email inboxes company-wide or per sales team.
            </p>
          </div>
        </div>

        <div className="inline-flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200 self-start sm:self-auto shrink-0">
          <button
            type="button"
            onClick={() => setActiveSubTab("channels")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
              activeSubTab === "channels"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            <Plug className="w-3.5 h-3.5 text-emerald-600" />
            <span>Connected Channels</span>
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setActiveSubTab("routing")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                activeSubTab === "routing"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <GitBranch className="w-3.5 h-3.5 text-[#2B5BA8]" />
              <span>Sales Routing &amp; Splits</span>
            </button>
          )}
        </div>
      </div>

      {/* TAB 1: CONNECTED CHANNELS */}
      {activeSubTab === "channels" ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* 1. Team WhatsApp Numbers (Multi-Team Production Card) */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-emerald-50 text-emerald-700">
                  <MessageCircle className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-black text-slate-900">Team WhatsApp Numbers</h2>
                  <p className="text-[11px] text-slate-500">
                    Use one company-wide WhatsApp number for all teams, or assign dedicated numbers per team.
                  </p>
                </div>
              </div>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    if (showAddTeamForm && !editingTeamId) {
                      resetTeamForm();
                    } else {
                      resetTeamForm();
                      setShowAddTeamForm(true);
                    }
                  }}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1 shrink-0 cursor-pointer shadow-2xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Number</span>
                </button>
              )}
            </div>

            {/* Add / Edit Team Number Inline Form */}
            {showAddTeamForm && (
              <div className="p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-200 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <p className="font-black text-emerald-950 text-[11px] uppercase tracking-wider">
                    {editingTeamId ? "Edit WhatsApp Number & Members" : "New WhatsApp Number"}
                  </p>
                  <div className="inline-flex items-center bg-white p-0.5 rounded-lg border border-emerald-200">
                    <button
                      type="button"
                      onClick={() => setNewTeamScope("all_teams")}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer ${
                        newTeamScope === "all_teams"
                          ? "bg-emerald-600 text-white shadow-2xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      <Building2 className="w-3 h-3" />
                      <span>All Teams</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewTeamScope("specific_team")}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer ${
                        newTeamScope === "specific_team"
                          ? "bg-emerald-600 text-white shadow-2xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      <Users className="w-3 h-3" />
                      <span>Specific Team</span>
                    </button>
                  </div>
                </div>

                {newTeamScope === "all_teams" ? (
                  <div className="space-y-1.5">
                    <input
                      type="text"
                      value={newTeamPhone}
                      onChange={(e) => setNewTeamPhone(e.target.value)}
                      placeholder="Company WhatsApp Number (e.g. +966501234567)"
                      className="w-full px-3 py-2 rounded-lg bg-white border border-slate-200 text-xs font-mono focus:outline-none focus:border-emerald-500"
                    />
                    <p className="text-[11px] text-emerald-900/80">
                      Shared across all teams — AI auto-classifies incoming enquiries and routes to the right team.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={newTeamName}
                        onChange={(e) => setNewTeamName(e.target.value)}
                        placeholder="Team / Division (e.g. FACEC Cabins)"
                        className="px-3 py-2 rounded-lg bg-white border border-slate-200 text-xs focus:outline-none focus:border-emerald-500"
                      />
                      <input
                        type="text"
                        value={newTeamPhone}
                        onChange={(e) => setNewTeamPhone(e.target.value)}
                        placeholder="WhatsApp Number (e.g. +966501234567)"
                        className="px-3 py-2 rounded-lg bg-white border border-slate-200 text-xs font-mono focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                    {salesReps.length > 0 && (
                      <div className="space-y-1">
                        <p className="text-[10px] font-bold text-emerald-900/80 uppercase tracking-wider">
                          Team Members (leads route round-robin only to selected reps)
                        </p>
                        <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto pr-1">
                          {salesReps.map((rep) => {
                            const selected = newTeamMemberIds.includes(rep.id);
                            return (
                              <button
                                key={rep.id}
                                type="button"
                                onClick={() => toggleSelection(newTeamMemberIds, setNewTeamMemberIds, rep.id)}
                                className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition-all cursor-pointer flex items-center gap-1 ${
                                  selected
                                    ? "bg-emerald-600 text-white border-emerald-600 shadow-2xs"
                                    : "bg-white text-slate-600 border-slate-200 hover:border-emerald-400"
                                }`}
                              >
                                {selected && <Check className="w-3 h-3" />}
                                <span>{rep.name}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={resetTeamForm}
                    className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 font-bold text-xs cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleAddTeam}
                    disabled={
                      saveTeamsMutation.isPending ||
                      !newTeamPhone.trim() ||
                      (newTeamScope === "specific_team" && !newTeamName.trim())
                    }
                    className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-xs cursor-pointer"
                  >
                    {editingTeamId ? "Save Changes" : "Save"}
                  </button>
                </div>
              </div>
            )}

            {/* Configured Team Numbers List */}
            <div className="space-y-2">
              {teamNumbers.map((team) => {
                const isCompanyWide =
                  team.scope === "all_teams" || team.teamName === "All Teams (Company-Wide)";
                return (
                  <div
                    key={team.id}
                    className={`p-3 rounded-xl border flex items-center justify-between gap-3 transition-colors ${
                      team.isActive
                        ? "bg-slate-50/70 border-slate-200"
                        : "bg-slate-50/40 border-slate-200/60 opacity-60"
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        {isCompanyWide ? (
                          <span className="text-[11px] font-black text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-md flex items-center gap-1">
                            <Building2 className="w-3 h-3 shrink-0" />
                            <span>All Teams</span>
                          </span>
                        ) : (
                          <span className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                            <Users className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            {team.teamName}
                          </span>
                        )}
                        <span className="font-mono text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                          {team.phoneNumber}
                        </span>
                      </div>
                      {!isCompanyWide && Array.isArray(team.memberNames) && team.memberNames.length > 0 && (
                        <div className="flex items-center gap-1 flex-wrap">
                          <span className="text-[10px] font-semibold text-slate-400">Members:</span>
                          {team.memberNames.map((mName, idx) => (
                            <span
                              key={`${team.id}-m-${idx}`}
                              className="text-[10px] font-bold text-slate-700 bg-white border border-slate-200 px-1.5 py-0.5 rounded"
                            >
                              {mName}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleToggleTeamActive(team.id)}
                        className={`text-[10px] font-black uppercase px-2.5 py-1 rounded-full border cursor-pointer ${
                          team.isActive
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : "bg-slate-100 text-slate-500 border-slate-200"
                        }`}
                      >
                        {team.isActive ? "Active" : "Paused"}
                      </button>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => handleStartEditTeam(team)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                          title="Edit team & members"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {isAdmin && teamNumbers.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleDeleteTeam(team.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                          title="Remove team number"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Subtle Webhook URL row */}
            <div className="space-y-1 pt-1">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                Inbound Webhook Endpoint (POST)
              </p>
              <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5">
                <code className="text-[11px] text-slate-600 flex-1 truncate font-mono">{waWebhookUrl}</code>
                <button
                  type="button"
                  onClick={() => copyText("wa", waWebhookUrl)}
                  className="shrink-0 text-slate-500 hover:text-emerald-700 cursor-pointer"
                  title="Copy WhatsApp webhook URL"
                >
                  {copiedKey === "wa" ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2 flex-wrap">
              <Link
                to="/master-data/intake-rules"
                className="text-xs font-bold text-[#2B5BA8] hover:underline flex items-center gap-1"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>AI Intake Rules</span>
              </Link>
              <button
                type="button"
                onClick={() => setShowDiagnostics(true)}
                className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-emerald-400 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>Diagnostics &amp; Logs</span>
              </button>
            </div>
          </div>

          {/* 2. Email / Gmail Lead Ingestion */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs space-y-4 flex flex-col justify-between">
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-blue-50 text-[#2B5BA8]">
                    <Mail className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-black text-slate-900">Email &amp; Gmail Lead Ingestion</h2>
                    <p className="text-[11px] text-slate-500">
                      Use one company-wide sales email for all teams, or assign dedicated inboxes per team.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[10px] font-black uppercase px-2.5 py-1 rounded-full border bg-blue-50 text-[#2B5BA8] border-blue-200">
                    Filter: {intakeSettings?.emailFilterMode || "enforce"}
                  </span>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        if (showAddEmailForm && !editingEmailId) {
                          resetEmailForm();
                        } else {
                          resetEmailForm();
                          setShowAddEmailForm(true);
                        }
                      }}
                      className="px-3 py-1.5 rounded-xl bg-[#2B5BA8] hover:bg-[#234b8c] text-white text-xs font-bold flex items-center gap-1 cursor-pointer shadow-2xs"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Email</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Add / Edit Team Email Inline Form */}
              {showAddEmailForm && (
                <div className="p-3.5 rounded-xl bg-blue-50/60 border border-blue-200 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <p className="font-black text-slate-900 text-[11px] uppercase tracking-wider">
                      {editingEmailId ? "Edit Email Inbox & Members" : "New Email Inbox"}
                    </p>
                    <div className="inline-flex items-center bg-white p-0.5 rounded-lg border border-blue-200">
                      <button
                        type="button"
                        onClick={() => setNewEmailScope("all_teams")}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer ${
                          newEmailScope === "all_teams"
                            ? "bg-[#2B5BA8] text-white shadow-2xs"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        <Building2 className="w-3 h-3" />
                        <span>All Teams</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setNewEmailScope("specific_team")}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer ${
                          newEmailScope === "specific_team"
                            ? "bg-[#2B5BA8] text-white shadow-2xs"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        <Users className="w-3 h-3" />
                        <span>Specific Team</span>
                      </button>
                    </div>
                  </div>

                  {newEmailScope === "all_teams" ? (
                    <div className="space-y-1.5">
                      <input
                        type="email"
                        value={newEmailAddress}
                        onChange={(e) => setNewEmailAddress(e.target.value)}
                        placeholder="Company Sales Email (e.g. sales@face.sa)"
                        className="w-full px-3 py-2 rounded-lg bg-white border border-slate-200 text-xs font-mono focus:outline-none focus:border-[#2B5BA8]"
                      />
                      <p className="text-[11px] text-slate-600">
                        Shared across all teams — AI auto-classifies incoming RFQs and routes to the right team.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={newEmailTeamName}
                          onChange={(e) => setNewEmailTeamName(e.target.value)}
                          placeholder="Team / Division (e.g. FACEC Cabins)"
                          className="px-3 py-2 rounded-lg bg-white border border-slate-200 text-xs focus:outline-none focus:border-[#2B5BA8]"
                        />
                        <input
                          type="email"
                          value={newEmailAddress}
                          onChange={(e) => setNewEmailAddress(e.target.value)}
                          placeholder="Team Email (e.g. cabins@face.sa)"
                          className="px-3 py-2 rounded-lg bg-white border border-slate-200 text-xs font-mono focus:outline-none focus:border-[#2B5BA8]"
                        />
                      </div>
                      {salesReps.length > 0 && (
                        <div className="space-y-1">
                          <p className="text-[10px] font-bold text-slate-600 uppercase tracking-wider">
                            Team Members (leads route round-robin only to selected reps)
                          </p>
                          <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto pr-1">
                            {salesReps.map((rep) => {
                              const selected = newEmailMemberIds.includes(rep.id);
                              return (
                                <button
                                  key={rep.id}
                                  type="button"
                                  onClick={() => toggleSelection(newEmailMemberIds, setNewEmailMemberIds, rep.id)}
                                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition-all cursor-pointer flex items-center gap-1 ${
                                    selected
                                      ? "bg-[#2B5BA8] text-white border-[#2B5BA8] shadow-2xs"
                                      : "bg-white text-slate-600 border-slate-200 hover:border-[#2B5BA8]"
                                  }`}
                                >
                                  {selected && <Check className="w-3 h-3" />}
                                  <span>{rep.name}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={resetEmailForm}
                      className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 font-bold text-xs cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleAddEmail}
                      disabled={
                        saveEmailsMutation.isPending ||
                        !newEmailAddress.trim().includes("@") ||
                        (newEmailScope === "specific_team" && !newEmailTeamName.trim())
                      }
                      className="px-3.5 py-1.5 rounded-lg bg-[#2B5BA8] hover:bg-[#234b8c] disabled:opacity-50 text-white font-bold text-xs cursor-pointer"
                    >
                      {editingEmailId ? "Save Changes" : "Save"}
                    </button>
                  </div>
                </div>
              )}

              {/* Configured Team Email Inboxes List */}
              {teamEmails.length > 0 && (
                <div className="space-y-2">
                  {teamEmails.map((inbox) => {
                    const isCompanyWide =
                      inbox.scope === "all_teams" || inbox.teamName === "All Teams (Company-Wide)";
                    return (
                      <div
                        key={inbox.id}
                        className={`p-3 rounded-xl border flex items-center justify-between gap-3 transition-colors ${
                          inbox.isActive
                            ? "bg-slate-50/70 border-slate-200"
                            : "bg-slate-50/40 border-slate-200/60 opacity-60"
                        }`}
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            {isCompanyWide ? (
                              <span className="text-[11px] font-black text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-md flex items-center gap-1">
                                <Building2 className="w-3 h-3 shrink-0" />
                                <span>All Teams</span>
                              </span>
                            ) : (
                              <span className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                                <Users className="w-3.5 h-3.5 text-[#2B5BA8] shrink-0" />
                                {inbox.teamName}
                              </span>
                            )}
                            <span className="font-mono text-[11px] font-bold text-[#2B5BA8] bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-md truncate">
                              {inbox.emailAddress}
                            </span>
                          </div>
                          {!isCompanyWide && Array.isArray(inbox.memberNames) && inbox.memberNames.length > 0 && (
                            <div className="flex items-center gap-1 flex-wrap">
                              <span className="text-[10px] font-semibold text-slate-400">Members:</span>
                              {inbox.memberNames.map((mName, idx) => (
                                <span
                                  key={`${inbox.id}-m-${idx}`}
                                  className="text-[10px] font-bold text-slate-700 bg-white border border-slate-200 px-1.5 py-0.5 rounded"
                                >
                                  {mName}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleToggleEmailActive(inbox.id)}
                            className={`text-[10px] font-black uppercase px-2.5 py-1 rounded-full border cursor-pointer ${
                              inbox.isActive
                                ? "bg-blue-50 text-[#2B5BA8] border-blue-200"
                                : "bg-slate-100 text-slate-500 border-slate-200"
                            }`}
                          >
                            {inbox.isActive ? "Active" : "Paused"}
                          </button>
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => handleStartEditEmail(inbox)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-[#2B5BA8] hover:bg-blue-50 cursor-pointer"
                              title="Edit email & members"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => handleDeleteEmail(inbox.id)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                              title="Remove email inbox"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {gmailError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium">
                  {gmailError}
                </div>
              )}

              {gmailConfig?.connected ? (
                <div className="p-3.5 bg-blue-50/60 border border-blue-200 rounded-xl space-y-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900">
                      {gmailConfig.email || gmailConfig.emailAddress || "Connected Gmail Inbox"}
                    </span>
                    <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                      Connected
                    </span>
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => syncGmailMutation.mutate()}
                      disabled={syncGmailMutation.isPending}
                      className="px-3 py-1.5 rounded-lg bg-[#2B5BA8] hover:bg-[#234b8c] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${syncGmailMutation.isPending ? "animate-spin" : ""}`} />
                      <span>{syncGmailMutation.isPending ? "Syncing..." : "Sync Inbox Now"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (confirm("Disconnect Gmail account? Email lead ingestion will pause.")) {
                          disconnectGmailMutation.mutate();
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg bg-white border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-bold cursor-pointer"
                    >
                      Disconnect
                    </button>
                  </div>
                </div>
              ) : (
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-3 text-xs">
                  <p className="text-slate-600">
                    Connect your company sales inbox (e.g., <code className="font-mono text-slate-800">sales@face.sa</code>) to auto-ingest RFQs while blocking newsletters, CVs, and OTPs.
                  </p>
                  <button
                    type="button"
                    onClick={handleStartGmailAuth}
                    disabled={connectGmailMutation.isPending}
                    className="px-3.5 py-2 rounded-xl bg-[#2B5BA8] hover:bg-[#234b8c] text-white text-xs font-bold cursor-pointer"
                  >
                    Connect Gmail Account
                  </button>
                  {showCodeInput && (
                    <div className="flex gap-2 pt-1">
                      <input
                        type="text"
                        value={authCode}
                        onChange={(e) => setAuthCode(e.target.value)}
                        placeholder="Paste Google OAuth code..."
                        className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => authCode.trim() && connectGmailMutation.mutate(authCode.trim())}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                      >
                        Verify
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
              <Link to="/held-emails" className="text-[#2B5BA8] font-bold hover:underline flex items-center gap-1">
                <span>Open AI Intake Queue</span>
                <ExternalLink className="w-3 h-3" />
              </Link>
              <Link to="/master-data/intake-rules" className="text-slate-600 font-bold hover:text-slate-900">
                Edit Filter Mode →
              </Link>
            </div>
          </div>

          {/* 3. Social Channels (Instagram / Meta Ads) */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs space-y-3.5 lg:col-span-2">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-purple-50 text-purple-600">
                  <Share2 className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-black text-slate-900">Social DMs &amp; Paid Ads (Meta / Instagram)</h2>
                  <p className="text-[11px] text-slate-500">Connect Facebook Lead Ads &amp; Instagram DMs into the same AI Intake Gate.</p>
                </div>
              </div>
              <span className="text-[10px] font-black uppercase px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                Ready to Connect
              </span>
            </div>

            <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200/80 rounded-xl p-3">
              Connect your Meta Business Page to route Instagram DMs and Facebook Lead Ads through the same pre-qualification bot and cross-channel deduplication engine.
            </p>
          </div>
        </div>
      ) : (
        /* TAB 2: SALES ROUTING & COMMISSION SPLITS */
        <div className="space-y-6">
          <CommissionSplitAndTiersCard />
          <DealAssignmentSettingsCard />
        </div>
      )}

      <WhatsAppDiagnosticsModal isOpen={showDiagnostics} onClose={() => setShowDiagnostics(false)} />
    </div>
  );
}
