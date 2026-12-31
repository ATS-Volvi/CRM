import { useAuth } from "../context/AuthContext";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Settings as SettingsIcon, Shield, CheckCircle, RefreshCw, UserCheck, ToggleLeft, ToggleRight, Users, Mail, MessageCircle, Copy, ExternalLink, Check, ShieldAlert } from "lucide-react";
import { WhatsAppDiagnosticsModal } from "../components/WhatsAppDiagnosticsModal";
import { AdminModulesAndRolesPanel } from "../components/AdminModulesAndRolesPanel";
import { DealAssignmentSettingsCard } from "../components/DealAssignmentSettingsCard";
import { CommissionSplitAndTiersCard } from "../components/CommissionSplitAndTiersCard";
import { MasterDataNav } from "../components/MasterDataNav";

export default function Settings() {
  const { token, user } = useAuth();
  const location = useLocation();
  const isMasterDataRoute = location.pathname.startsWith("/master-data");
  const queryClient = useQueryClient();

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [authCode, setAuthCode] = useState("");
  const [showCodeInput, setShowCodeInput] = useState(false);
  const [copiedWebhook, setCopiedWebhook] = useState(false);
  const [showDiagnostics, setShowDiagnostics] = useState(false);

  // Fetch live WhatsApp channel health & company number info (no secrets exposed)
  const { data: waHealth } = useQuery({
    queryKey: ["whatsappChannelHealth"],
    queryFn: async () => {
      const res = await fetch("/api/v1/whatsapp/health", {
        headers: { "Authorization": `Bearer ${token}` }
      });
      if (!res.ok) return null;
      return res.json();
    },
    enabled: Boolean(token),
  });

  const waChannel = waHealth?.channelInfo;
  const webhookUrl =
    waChannel?.webhookUrl && waChannel.webhookUrl.startsWith("http")
      ? waChannel.webhookUrl
      : `${window.location.origin}/api/v1/whatsapp/webhook`;

  const copyWebhook = () => {
    navigator.clipboard.writeText(webhookUrl);
    setCopiedWebhook(true);
    setTimeout(() => setCopiedWebhook(false), 2000);
  };

  // Fetch current user settings
  const { data: mySettings } = useQuery({
    queryKey: ["mySettings"],
    queryFn: async () => {
      const res = await fetch("/api/v1/users/me/settings", {
        headers: { "Authorization": `Bearer ${token}` }
      });
      if (!res.ok) throw new Error("Failed to fetch settings");
      return res.json();
    }
  });

  // Fetch Gmail status
  const { data: gmailConfig, refetch: refetchGmail } = useQuery({
    queryKey: ["gmailStatus"],
    queryFn: async () => {
      const res = await fetch("/api/v1/gmail/status", {
        headers: { "Authorization": `Bearer ${token}` }
      });
      if (!res.ok) throw new Error("Failed to fetch Gmail status");
      return res.json();
    }
  });

  const connectGmailMutation = useMutation({
    mutationFn: async (code: string) => {
      const res = await fetch("/api/v1/gmail/connect", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` },
        body: JSON.stringify({ code })
      });
      if (!res.ok) throw new Error(await res.text());
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["gmailStatus"] });
      setMessage("Gmail connected successfully!");
      setAuthCode("");
      setShowCodeInput(false);
      setTimeout(() => setMessage(null), 3000);
    },
    onError: (err: any) => {
      alert(err.message || "Failed to connect Gmail");
    }
  });

  const syncGmailMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/v1/gmail/sync", {
        method: "POST",
        headers: { "Authorization": `Bearer ${token}` }
      });
      if (!res.ok) throw new Error(await res.text());
      return res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["leads"] });
      queryClient.invalidateQueries({ queryKey: ["gmailStatus"] });
      setMessage(`Sync complete! Ingested ${data.ingestedCount} new leads.`);
      setTimeout(() => setMessage(null), 4000);
    },
    onError: (err: any) => {
      alert(err.message || "Sync failed");
    }
  });

  const disconnectGmailMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/v1/gmail/disconnect", {
        method: "POST",
        headers: { "Authorization": `Bearer ${token}` }
      });
      if (!res.ok) throw new Error(await res.text());
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["gmailStatus"] });
      setMessage("Gmail disconnected.");
      setTimeout(() => setMessage(null), 3000);
    }
  });

  const handleStartOAuth = async () => {
    try {
      const res = await fetch("/api/v1/gmail/auth-url", {
        headers: { "Authorization": `Bearer ${token}` }
      });
      if (!res.ok) throw new Error("Failed to generate Auth URL");
      const { url } = await res.json();
      
      // If mock client id, open mock prompt
      if (url.includes("MOCK_CLIENT_ID")) {
        const mockCode = prompt("Enter mock authorization code (e.g. mock_auth_code_123) to complete simulated integration:");
        if (mockCode) {
          connectGmailMutation.mutate(mockCode);
        }
      } else {
        window.open(url, "_blank");
        setShowCodeInput(true);
      }
    } catch (err: any) {
      alert(err.message);
    }
  };

  // Fetch direct reports (team members)
  const { data: team } = useQuery<any[]>({
    queryKey: ["myTeam"],
    queryFn: async () => {
      const res = await fetch("/api/v1/users/me/team", {
        headers: { "Authorization": `Bearer ${token}` }
      });
      if (!res.ok) throw new Error("Failed to fetch team members");
      return res.json();
    },
    enabled: !!token && ["admin", "director", "manager"].includes(user?.role || "")
  });

  // Fetch all potential managers
  const { data: salespersons } = useQuery<any[]>({
    queryKey: ["salespersons"],
    queryFn: async () => {
      const res = await fetch("/api/v1/salespersons", {
        headers: { "Authorization": `Bearer ${token}` }
      });
      if (!res.ok) throw new Error("Failed to fetch representatives");
      return res.json();
    },
    enabled: !!token && ["admin", "director", "manager"].includes(user?.role || "")
  });

  const updateSettingsMutation = useMutation({
    mutationFn: async (data: any) => {
      const res = await fetch("/api/v1/users/me/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` },
        body: JSON.stringify(data)
      });
      if (!res.ok) throw new Error(await res.text());
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["mySettings"] });
      setMessage("Settings updated successfully!");
      setPassword("");
      setConfirmPassword("");
      setTimeout(() => setMessage(null), 3000);
    }
  });

  const reassignManagerMutation = useMutation({
    mutationFn: async ({ memberId, managerId }: { memberId: string; managerId: string | null }) => {
      const res = await fetch("/api/v1/users/team/reassign", {
        method: "PUT",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` },
        body: JSON.stringify({ memberId, managerId })
      });
      if (!res.ok) throw new Error(await res.text());
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["myTeam"] });
      setMessage("Team manager reassigned successfully!");
      setTimeout(() => setMessage(null), 3000);
    }
  });

  const handlePasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirmPassword) {
      alert("Passwords do not match!");
      return;
    }
    updateSettingsMutation.mutate({ password });
  };

  const handleAvailabilityToggle = () => {
    if (!mySettings) return;
    updateSettingsMutation.mutate({ isAvailable: !mySettings.isAvailable });
  };

  return (
    <div className="flex-1 overflow-y-auto bg-surface h-[calc(100vh-64px)] relative">
      <div className="max-w-[1100px] mx-auto p-4 sm:p-6 space-y-6">
        {isMasterDataRoute && <MasterDataNav />}

        {/* Page Header */}
        <div className="space-y-1">
          <h2 className="text-2xl font-black text-on-surface flex items-center gap-2.5">
            <SettingsIcon className="w-6 h-6 text-primary" />
            {isMasterDataRoute ? "Channels & Integrations" : "User Settings"}
          </h2>
          <p className="text-xs text-on-surface-variant">
            {isMasterDataRoute
              ? "Manage your official company WhatsApp Business number, Gmail lead ingestion, webhook endpoints, and assignment settings."
              : "Update your password, set availability, and manage connected channels."}
          </p>
        </div>

        {/* Quick Access to Workspace Configurations & Master Data */}
        <div className="bg-surface-container-lowest border border-outline-variant rounded-2xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-outline-variant/60 pb-3">
            <div>
              <h3 className="text-lg font-bold text-on-surface">Workspace Master Data & Administration</h3>
              <p className="text-xs text-on-surface-variant">Access system parameters, price books, and workflow configurations.</p>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { name: "Project Site Locations", path: "/master-data/locations" },
              { name: "Dumping Locations", path: "/master-data/locations?tab=facilities" },
              { name: "Requirements", path: "/master-data/requirements" },
              { name: "Line Items", path: "/master-data/line-items" },
              { name: "Construction Items", path: "/master-data/construction-items" },
              { name: "Pricing Grid", path: "/master-data/pricing" },
              { name: "Lead Sources", path: "/master-data/lead-sources" },
              { name: "KPI Master", path: "/master-data/kpis" },
              { name: "Price Book", path: "/price-book" },
              { name: "Assignment Rules", path: "/rules" },
              { name: "Workflow Engine", path: "/automation" },
              { name: "Approval Queue", path: "/approvals" }
            ].map(item => (
              <a
                key={item.name}
                href={item.path}
                className="p-3 bg-surface hover:bg-surface-container-high border border-outline-variant rounded-xl text-xs font-bold text-on-surface hover:text-primary transition-all flex items-center justify-between group"
              >
                <span>{item.name}</span>
                <span className="text-on-surface-variant group-hover:translate-x-0.5 transition-transform">→</span>
              </a>
            ))}
          </div>
        </div>

        {/* Senior AE Deal Assignment & Capacity Settings */}
        {["admin", "director", "manager"].includes(mySettings?.role || user?.role || "") && (
          <>
            <CommissionSplitAndTiersCard />
            <DealAssignmentSettingsCard />
          </>
        )}

        {message && (
          <div className="bg-emerald-50 border border-emerald-300 text-emerald-800 rounded-xl p-4 text-sm font-semibold flex items-center gap-2 animate-fade-in">
            <CheckCircle className="w-5 h-5 text-emerald-600" />
            {message}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          
          {/* Left Column: Security and Status */}
          <div className="space-y-8">
            {/* Availability card */}
            <div className="bg-surface-container-lowest border border-outline-variant rounded-2xl p-6 shadow-sm space-y-4">
              <h3 className="text-lg font-bold text-on-surface flex items-center gap-2">
                <UserCheck className="w-5 h-5 text-primary" />
                Availability Status
              </h3>
              <p className="text-sm text-on-surface-variant">Configure whether you are currently eligible to receive new lead assignments dynamically.</p>
              
              <div className="flex items-center justify-between p-4 bg-surface rounded-xl border border-outline-variant">
                <div>
                  <p className="font-bold text-sm">Accepting New Leads</p>
                  <p className="text-xs text-on-surface-variant mt-0.5">Toggle availability status on the lead engine</p>
                </div>
                <button 
                  onClick={handleAvailabilityToggle}
                  disabled={updateSettingsMutation.isPending}
                  className="focus:outline-none hover:opacity-90 active:scale-95 transition-all"
                >
                  {mySettings?.isAvailable ? (
                    <ToggleRight className="w-12 h-12 text-primary" />
                  ) : (
                    <ToggleLeft className="w-12 h-12 text-on-surface-variant" />
                  )}
                </button>
              </div>
            </div>

            {/* Gmail Connector Card */}
            <div className="bg-surface-container-lowest border border-outline-variant rounded-2xl p-6 shadow-sm space-y-4">
              <h3 className="text-lg font-bold text-on-surface flex items-center gap-2">
                <Mail className="w-5 h-5 text-primary" />
                Gmail Lead Ingestion
              </h3>
              <p className="text-sm text-on-surface-variant">
                Connect your business Gmail account to automatically monitor and ingest incoming customer emails as leads.
              </p>

              {gmailConfig?.connected ? (
                <div className="space-y-4">
                  <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl space-y-1">
                    <p className="text-xs font-bold text-emerald-800 uppercase tracking-wider">Connected Account</p>
                    <p className="text-sm font-bold text-emerald-950">{gmailConfig.email}</p>
                    <p className="text-[11px] text-emerald-700">
                      Last Checked: {gmailConfig.lastSyncedAt ? new Date(gmailConfig.lastSyncedAt).toLocaleString() : "Never"}
                    </p>
                  </div>

                  <div className="flex gap-2">
                    <button
                      onClick={() => syncGmailMutation.mutate()}
                      disabled={syncGmailMutation.isPending}
                      className="flex-1 py-2.5 bg-primary text-white font-bold rounded-lg hover:opacity-90 active:scale-95 transition-all text-xs shadow-sm flex items-center justify-center gap-1.5 disabled:opacity-50"
                    >
                      <RefreshCw className={`w-4 h-4 ${syncGmailMutation.isPending ? "animate-spin" : ""}`} />
                      Sync Now
                    </button>
                    <button
                      onClick={() => {
                        if (confirm("Disconnect Gmail account? Lead ingestion for this account will stop.")) {
                          disconnectGmailMutation.mutate();
                        }
                      }}
                      disabled={disconnectGmailMutation.isPending}
                      className="py-2.5 px-4 bg-surface-container text-error font-bold rounded-lg hover:bg-surface-container-high transition-colors text-xs"
                    >
                      Disconnect
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <button
                    onClick={handleStartOAuth}
                    className="w-full py-3 bg-primary text-white font-bold rounded-lg hover:opacity-90 active:scale-95 transition-all shadow-md flex items-center justify-center gap-2"
                  >
                    <Mail className="w-5 h-5" />
                    Connect Gmail Account
                  </button>

                  {showCodeInput && (
                    <div className="border border-outline-variant rounded-xl p-4 bg-surface space-y-3">
                      <p className="text-xs text-on-surface-variant leading-relaxed">
                        Consent tab opened in a new window. Copy the authorization code from the redirect URL and paste below to complete setup:
                      </p>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={authCode}
                          onChange={(e) => setAuthCode(e.target.value)}
                          placeholder="4/0AdQt8..."
                          className="flex-1 bg-surface border border-outline rounded-lg px-3 py-2 text-xs focus:ring-1 focus:ring-primary focus:outline-none"
                        />
                        <button
                          onClick={() => connectGmailMutation.mutate(authCode)}
                          disabled={connectGmailMutation.isPending || !authCode.trim()}
                          className="px-4 py-2 bg-secondary text-white text-xs font-bold rounded-lg hover:opacity-90 disabled:opacity-50"
                        >
                          Submit
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* WhatsApp Business API Card */}
            <div className="bg-surface-container-lowest border border-outline-variant rounded-2xl p-6 shadow-sm space-y-4">
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-lg font-bold text-on-surface flex items-center gap-2">
                  <MessageCircle className="w-5 h-5 text-emerald-600" />
                  WhatsApp Business Channel
                </h3>
                {waChannel && (
                  <span
                    className={`text-[10px] font-black uppercase px-2.5 py-1 rounded-full border ${
                      waChannel.provider === "unconfigured"
                        ? "bg-slate-100 text-slate-600 border-slate-200"
                        : waChannel.isSandbox
                        ? "bg-amber-50 text-amber-800 border-amber-200"
                        : "bg-emerald-50 text-emerald-700 border-emerald-200"
                    }`}
                  >
                    {waChannel.provider === "unconfigured"
                      ? "Not Configured"
                      : waChannel.isSandbox
                      ? "Sandbox Testing"
                      : "Live Company Number"}
                  </span>
                )}
              </div>
              <p className="text-xs text-on-surface-variant">
                One official company WhatsApp number shared across your entire sales team. Incoming chats pass through the AI Intake Gate and route automatically to the assigned rep.
              </p>

              <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl space-y-3">
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <p className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider">Active Company Number</p>
                    <p className="font-mono font-bold text-slate-900 mt-0.5">
                      {waChannel?.activeNumber || "Loading..."}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider">Provider</p>
                    <p className="font-bold text-slate-900 mt-0.5 capitalize">
                      {waChannel?.provider === "twilio"
                        ? "Twilio WhatsApp API"
                        : waChannel?.provider === "meta"
                        ? "Meta WhatsApp Cloud API"
                        : "Not Configured"}
                    </p>
                  </div>
                </div>

                <div className="space-y-1">
                  <p className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider">
                    Inbound Webhook URL (POST — Twilio / Meta Console)
                  </p>
                  <div className="flex items-center gap-2 bg-white border border-emerald-300 rounded-lg px-3 py-2">
                    <code className="text-[11px] text-slate-700 flex-1 truncate font-mono">{webhookUrl}</code>
                    <button
                      type="button"
                      onClick={copyWebhook}
                      className="shrink-0 text-emerald-600 hover:text-emerald-800 transition-colors cursor-pointer"
                      title="Copy webhook URL"
                    >
                      {copiedWebhook ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>

              <div className="space-y-2 text-xs">
                <p className="font-bold text-on-surface-variant uppercase tracking-wider text-[10px]">Production Readiness</p>
                {[
                  {
                    done: waChannel?.provider !== "unconfigured" && Boolean(waChannel),
                    label: "API credentials stored securely in server environment variables (never exposed to browser)",
                  },
                  {
                    done: Boolean(waChannel?.signatureVerificationActive),
                    label: "Twilio webhook signature verification active in production",
                  },
                  {
                    done: true,
                    label: "AI Intake Gate & Repeat-Customer Auto-Split active on /api/v1/whatsapp/webhook",
                  },
                  {
                    done: Boolean(waChannel && !waChannel.isSandbox && waChannel.provider !== "unconfigured"),
                    label: waChannel?.isSandbox
                      ? "Switch TWILIO_WHATSAPP_NUMBER on Render from Sandbox (+14155238886) to dedicated FACE number to go live"
                      : "Dedicated company WhatsApp number active",
                  },
                ].map((step, i) => (
                  <div key={i} className={`flex items-center gap-2 p-2 rounded-lg ${step.done ? "bg-emerald-50 text-emerald-800" : "bg-amber-50/70 text-amber-900"}`}>
                    <CheckCircle className={`w-3.5 h-3.5 shrink-0 ${step.done ? "text-emerald-600" : "text-amber-500"}`} />
                    <span>{step.label}</span>
                  </div>
                ))}
              </div>

              <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-3 flex-wrap">
                <Link
                  to="/master-data/intake-rules"
                  className="flex items-center gap-1.5 text-xs font-bold text-[#2B5BA8] hover:underline"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Configure AI Intake Rules</span>
                </Link>

                <button
                  type="button"
                  onClick={() => setShowDiagnostics(true)}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 text-emerald-400 hover:bg-slate-800 text-xs font-extrabold flex items-center gap-1.5 transition-all shadow-sm cursor-pointer"
                >
                  <ShieldAlert className="w-3.5 h-3.5" />
                  Launch Diagnostics &amp; Logs
                </button>
              </div>
            </div>

            {/* Profile info & Password change */}
            <div className="bg-surface-container-lowest border border-outline-variant rounded-2xl p-6 shadow-sm space-y-6">
              <h3 className="text-lg font-bold text-on-surface flex items-center gap-2">
                <Shield className="w-5 h-5 text-secondary" />
                Security & Role info
              </h3>

              <div className="space-y-2 text-sm">
                <p><span className="font-bold">Role:</span> <span className="bg-secondary/15 text-secondary font-bold px-2 py-0.5 rounded text-xs">{mySettings?.role || user?.role}</span></p>
                <p><span className="font-bold">Email:</span> {mySettings?.email || user?.email}</p>
              </div>

              <form onSubmit={handlePasswordSubmit} className="space-y-4 border-t border-outline-variant pt-6">
                <h4 className="font-bold text-sm">Update Password</h4>
                <div>
                  <label className="block text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-2">New Password</label>
                  <input 
                    type="password" 
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full bg-surface border border-outline rounded-lg p-3 text-sm focus:ring-1 focus:ring-primary focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-2">Confirm New Password</label>
                  <input 
                    type="password" 
                    value={confirmPassword}
                    onChange={e => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full bg-surface border border-outline rounded-lg p-3 text-sm focus:ring-1 focus:ring-primary focus:outline-none"
                    required
                  />
                </div>
                <button
                  type="submit"
                  disabled={updateSettingsMutation.isPending || !password.trim()}
                  className="w-full py-3 bg-primary text-white font-bold rounded-lg hover:opacity-90 active:scale-95 transition-all shadow-md disabled:opacity-50"
                >
                  Change Password
                </button>
              </form>
            </div>

          </div>

          {/* Right Column: Team Management (if applicable) */}
          {["admin", "director", "manager"].includes(mySettings?.role || user?.role || "") && (
            <div className="bg-surface-container-lowest border border-outline-variant rounded-2xl p-6 shadow-sm space-y-6">
              <h3 className="text-lg font-bold text-on-surface flex items-center gap-2">
                <Users className="w-5 h-5 text-emerald-600" />
                Team Reports ({team?.length || 0})
              </h3>
              <p className="text-sm text-on-surface-variant">View representatives reporting directly to you and manage their manager assignments.</p>

              <div className="space-y-4 divide-y divide-outline-variant">
                {team?.length === 0 ? (
                  <p className="text-sm text-on-surface-variant py-4">No team members report to you directly.</p>
                ) : (
                  team?.map((member: any) => (
                    <div key={member.id} className="pt-4 first:pt-0 space-y-2">
                      <div className="flex justify-between items-start">
                        <div>
                          <p className="font-bold text-sm">{member.name}</p>
                          <p className="text-xs text-on-surface-variant">{member.email} | {member.role}</p>
                        </div>
                        <span className={`text-xs px-2 py-0.5 rounded font-semibold ${
                          member.isAvailable ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"
                        }`}>
                          {member.isAvailable ? "Available" : "OOO"}
                        </span>
                      </div>

                      <div className="flex items-center gap-3">
                        <label className="text-xs text-on-surface-variant font-bold whitespace-nowrap">Reassign Manager:</label>
                        <select
                          value={member.managerId || ""}
                          onChange={(e) => reassignManagerMutation.mutate({ 
                            memberId: member.id, 
                            managerId: e.target.value || null 
                          })}
                          className="flex-1 bg-surface border border-outline rounded-lg px-2 py-1.5 text-xs focus:ring-1 focus:ring-primary focus:outline-none"
                        >
                          <option value="">No Manager (Direct/Independent)</option>
                          {salespersons
                            ?.filter(s => s.id !== member.id) // Cannot manage yourself
                            ?.map(s => (
                              <option key={s.id} value={s.id}>{s.name} ({s.role})</option>
                            ))}
                        </select>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

        </div>

      </div>

      <WhatsAppDiagnosticsModal
        isOpen={showDiagnostics}
        onClose={() => setShowDiagnostics(false)}
      />

      {user?.role === "admin" && <AdminModulesAndRolesPanel />}
    </div>
  );
}
