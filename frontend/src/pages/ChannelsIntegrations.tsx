import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useMutation } from "@tanstack/react-query";
import {
  MessageCircle,
  Mail,
  Globe,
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
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { MasterDataNav } from "../components/MasterDataNav";
import { WhatsAppDiagnosticsModal } from "../components/WhatsAppDiagnosticsModal";
import { DealAssignmentSettingsCard } from "../components/DealAssignmentSettingsCard";
import { CommissionSplitAndTiersCard } from "../components/CommissionSplitAndTiersCard";
import { apiClient } from "../lib/apiClient";

export default function ChannelsIntegrations() {
  const { token, user } = useAuth();
  const [activeSubTab, setActiveSubTab] = useState<"channels" | "routing">("channels");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [showDiagnostics, setShowDiagnostics] = useState(false);
  const [authCode, setAuthCode] = useState("");
  const [showCodeInput, setShowCodeInput] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const copyText = (key: string, value: string) => {
    navigator.clipboard.writeText(value);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  // 1. Live WhatsApp Channel Health & Company Number (no secrets exposed)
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

  // 2. Live AI Intake Settings (for Email Filter Mode badge)
  const { data: intakeSettings } = useQuery({
    queryKey: ["aiIntakeSettings"],
    queryFn: async () => {
      const res = await apiClient.get("/whatsapp/intake-settings");
      return res.data?.settings || null;
    },
    enabled: Boolean(token),
  });

  // 3. Gmail Connector Status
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
      const res = await fetch("/api/v1/gmail/callback", {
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
      refetchGmail();
      showToast("Gmail connected successfully!");
    },
    onError: (err: any) => showToast(err.message || "Failed to connect Gmail"),
  });

  const syncGmailMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/v1/gmail/sync", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Sync failed");
      return res.json();
    },
    onSuccess: (data) => {
      refetchGmail();
      showToast(data?.message || "Gmail inbox synced.");
    },
    onError: (err: any) => showToast(err.message || "Failed to sync Gmail"),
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

  const handleStartGmailAuth = async () => {
    try {
      const res = await fetch("/api/v1/gmail/auth", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.url && data.url.includes("google.com")) {
        window.open(data.url, "_blank", "width=600,height=700");
        setShowCodeInput(true);
      } else {
        connectGmailMutation.mutate(`mock_code_${Date.now()}`);
      }
    } catch {
      showToast("Failed to start Gmail OAuth flow.");
    }
  };

  const waChannel = waHealth?.channelInfo;
  const originBase =
    waChannel?.webhookUrl && waChannel.webhookUrl.startsWith("http")
      ? waChannel.webhookUrl.replace(/\/api\/v1\/whatsapp\/webhook$/, "")
      : window.location.origin;

  const waWebhookUrl = `${originBase}/api/v1/whatsapp/webhook`;
  const webRfqWebhookUrl = `${originBase}/api/v1/public/leads`;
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
              Connect your official company WhatsApp number, Email inbox, and Website RFQ forms into one unified sales pipeline.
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
          {/* 1. WhatsApp Business Channel */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-emerald-50 text-emerald-700">
                  <MessageCircle className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-black text-slate-900">WhatsApp Business Channel</h2>
                  <p className="text-[11px] text-slate-500">1 official company number shared across your sales team.</p>
                </div>
              </div>
              {waChannel && (
                <span
                  className={`text-[10px] font-black uppercase px-2.5 py-1 rounded-full border shrink-0 ${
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

            <div className="p-3.5 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-3">
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <p className="text-[10px] font-bold text-emerald-800 uppercase tracking-wider">Active Company Number</p>
                  <p className="font-mono font-bold text-slate-900 mt-0.5">{waChannel?.activeNumber || "Loading..."}</p>
                </div>
                <div>
                  <p className="text-[10px] font-bold text-emerald-800 uppercase tracking-wider">Provider</p>
                  <p className="font-bold text-slate-900 mt-0.5">
                    {waChannel?.provider === "twilio"
                      ? "Twilio WhatsApp API"
                      : waChannel?.provider === "meta"
                      ? "Meta WhatsApp Cloud API"
                      : "Not Configured"}
                  </p>
                </div>
              </div>

              <div className="space-y-1">
                <p className="text-[10px] font-bold text-emerald-800 uppercase tracking-wider">
                  Inbound Webhook URL (POST)
                </p>
                <div className="flex items-center gap-2 bg-white border border-emerald-300 rounded-lg px-3 py-1.5">
                  <code className="text-[11px] text-slate-700 flex-1 truncate font-mono">{waWebhookUrl}</code>
                  <button
                    type="button"
                    onClick={() => copyText("wa", waWebhookUrl)}
                    className="shrink-0 text-emerald-600 hover:text-emerald-800 cursor-pointer"
                    title="Copy WhatsApp webhook URL"
                  >
                    {copiedKey === "wa" ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            </div>

            <div className="space-y-1.5 text-[11px]">
              {[
                {
                  done: waChannel?.provider !== "unconfigured" && Boolean(waChannel),
                  label: "API credentials stored securely in server environment variables",
                },
                {
                  done: Boolean(waChannel?.signatureVerificationActive),
                  label: "Twilio webhook signature verification active in production",
                },
                {
                  done: Boolean(waChannel && !waChannel.isSandbox && waChannel.provider !== "unconfigured"),
                  label: waChannel?.isSandbox
                    ? "Switch Render TWILIO_WHATSAPP_NUMBER from Sandbox to dedicated FACE number to go live"
                    : "Dedicated company WhatsApp number live",
                },
              ].map((step, i) => (
                <div
                  key={i}
                  className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg ${
                    step.done ? "bg-emerald-50/70 text-emerald-900" : "bg-amber-50/80 text-amber-900"
                  }`}
                >
                  <CheckCircle className={`w-3.5 h-3.5 shrink-0 ${step.done ? "text-emerald-600" : "text-amber-500"}`} />
                  <span>{step.label}</span>
                </div>
              ))}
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
                    <p className="text-[11px] text-slate-500">Monitors your commercial inbox and filters RFQs via AI Intent Gate.</p>
                  </div>
                </div>
                <span className="text-[10px] font-black uppercase px-2.5 py-1 rounded-full border bg-blue-50 text-[#2B5BA8] border-blue-200 shrink-0">
                  Filter: {intakeSettings?.emailFilterMode || "enforce"}
                </span>
              </div>

              {gmailConfig?.connected ? (
                <div className="p-3.5 bg-blue-50/60 border border-blue-200 rounded-xl space-y-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900">{gmailConfig.emailAddress || "Connected Gmail Inbox"}</span>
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

          {/* 3. Website RFQ Forms (FaceWeb) */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs space-y-3.5">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-indigo-50 text-indigo-600">
                  <Globe className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-black text-slate-900">Website RFQ Forms (FaceWeb)</h2>
                  <p className="text-[11px] text-slate-500">Direct lead ingestion from website forms &amp; interactive project map.</p>
                </div>
              </div>
              <span className="text-[10px] font-black uppercase px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                Active
              </span>
            </div>

            <div className="space-y-1">
              <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Public Ingestion Endpoint (POST)</p>
              <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5">
                <code className="text-[11px] text-slate-700 flex-1 truncate font-mono">{webRfqWebhookUrl}</code>
                <button
                  type="button"
                  onClick={() => copyText("web", webRfqWebhookUrl)}
                  className="shrink-0 text-slate-500 hover:text-slate-800 cursor-pointer"
                  title="Copy Website endpoint"
                >
                  {copiedKey === "web" ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
              <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">✓ Rate Limited</span>
              <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">✓ Honeypot Bot Shield</span>
              <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">✓ Auto Ref # (LD-...)</span>
            </div>
          </div>

          {/* 4. Social Channels (Instagram / Meta Ads) */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs space-y-3.5">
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
              When you launch Meta or Instagram campaigns, connect your Meta Page token in Render to route DMs through the exact same pre-qualification bot and cross-channel deduplication engine.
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
