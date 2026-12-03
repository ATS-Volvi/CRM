import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ShieldCheck,
  Mail,
  MessageSquare,
  BellRing,
  GitMerge,
  Save,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  RefreshCw,
  Clock,
  Sparkles,
} from "lucide-react";
import { MasterDataNav } from "../components/MasterDataNav";
import { apiClient } from "../lib/apiClient";

type RequiredFieldKey = "service" | "location" | "name" | "company" | "email";

interface IntakeSettings {
  emailFilterMode: "enforce" | "shadow" | "off";
  whatsappIntakeEnabled: boolean;
  whatsappRequiredFields: RequiredFieldKey[];
  whatsappRepeatFastTrack: boolean;
  whatsappGreetingEn: string;
  whatsappGreetingAr: string;
  whatsappNudgeEnabled: boolean;
  whatsappNudgeAfterMinutes: number;
  whatsappEscalateAfterMinutes: number;
  whatsappEscalateAction: "auto_promote" | "notify_manager";
  crossChannelDedupEnabled: boolean;
}

const DEFAULT_SETTINGS: IntakeSettings = {
  emailFilterMode: "enforce",
  whatsappIntakeEnabled: true,
  whatsappRequiredFields: ["service", "location", "name", "company", "email"],
  whatsappRepeatFastTrack: true,
  whatsappGreetingEn: "Thank you for contacting FACE!",
  whatsappGreetingAr: "أهلاً بك في FACE! شكراً لتواصلك معنا.",
  whatsappNudgeEnabled: true,
  whatsappNudgeAfterMinutes: 30,
  whatsappEscalateAfterMinutes: 120,
  whatsappEscalateAction: "auto_promote",
  crossChannelDedupEnabled: true,
};

const FIELD_OPTIONS: { key: RequiredFieldKey; label: string; hint: string }[] = [
  { key: "service", label: "Service Needed", hint: "Matches 11 FACE divisions (Cabins, Toilets, Waste, etc.)" },
  { key: "location", label: "Project Site Location", hint: "Jubail, Dammam, Jafurah, Yanbu, NEOM, etc." },
  { key: "name", label: "Customer Full Name", hint: "Auto-skipped for repeat customers" },
  { key: "company", label: "Company Name", hint: "Auto-skipped for repeat customers" },
  { key: "email", label: "Email Address", hint: "Needed for sending official PDF quotations" },
];

export default function IntakeRules() {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<IntakeSettings>(DEFAULT_SETTINGS);
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const showToast = (type: "success" | "error", text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  };

  const { data, isLoading } = useQuery({
    queryKey: ["aiIntakeSettings"],
    queryFn: async () => {
      const res = await apiClient.get("/api/v1/whatsapp/intake-settings");
      return (res?.settings || DEFAULT_SETTINGS) as IntakeSettings;
    },
  });

  useEffect(() => {
    if (data) setForm(data);
  }, [data]);

  const saveMutation = useMutation({
    mutationFn: async (payload: IntakeSettings) => {
      const res = await apiClient.put("/api/v1/whatsapp/intake-settings", payload);
      if (!res?.settings) throw new Error("Failed to save intake settings.");
      return res.settings as IntakeSettings;
    },
    onSuccess: (saved) => {
      if (saved) setForm(saved);
      queryClient.invalidateQueries({ queryKey: ["aiIntakeSettings"] });
      queryClient.invalidateQueries({ queryKey: ["leadFilterStats"] });
      showToast("success", "AI Intake Rules saved and applied live.");
    },
    onError: (err: any) => {
      showToast("error", err?.message || "Failed to save intake settings.");
    },
  });

  const sweepMutation = useMutation({
    mutationFn: async () => {
      return await apiClient.post("/api/v1/whatsapp/intake-sessions/sweep");
    },
    onSuccess: (res) => {
      showToast(
        "success",
        `Sweep complete: checked ${res?.checked ?? 0}, nudged ${res?.nudged ?? 0}, escalated ${res?.escalated ?? 0}.`
      );
    },
    onError: (err: any) => {
      showToast("error", err?.response?.data?.error || err?.message || "Sweep failed.");
    },
  });

  const toggleField = (key: RequiredFieldKey) => {
    setForm((prev) => {
      const exists = prev.whatsappRequiredFields.includes(key);
      if (exists && prev.whatsappRequiredFields.length <= 1) return prev;
      return {
        ...prev,
        whatsappRequiredFields: exists
          ? prev.whatsappRequiredFields.filter((f) => f !== key)
          : [...prev.whatsappRequiredFields, key],
      };
    });
  };

  return (
    <div className="p-4 sm:p-6 max-w-6xl mx-auto">
      <MasterDataNav />

      {toast && (
        <div
          className={`mb-5 px-4 py-3 rounded-2xl border flex items-center gap-2.5 text-xs font-bold shadow-xs ${
            toast.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-800"
          }`}
        >
          {toast.type === "success" ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
          <span>{toast.text}</span>
        </div>
      )}

      {/* Top Action Header */}
      <div className="bg-white rounded-2xl border border-[var(--crm-card-border,#DCECE0)] p-5 mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-2xs">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-black text-slate-900">AI Lead Intake Gate & Automation Rules</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Control how inbound Emails and WhatsApp enquiries are filtered, pre-qualified, nudged, and deduplicated before reaching your sales team.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Link
            to="/held-emails"
            className="px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-1.5"
          >
            <span>Open AI Intake Queue</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
          <button
            type="button"
            onClick={() => saveMutation.mutate(form)}
            disabled={saveMutation.isPending || isLoading}
            className="px-4 py-2 rounded-xl bg-[#2B5BA8] hover:bg-[#234b8c] text-white text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saveMutation.isPending ? "Saving..." : "Save Rules"}</span>
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-xs text-slate-400">
          Loading AI intake settings...
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* CARD 1: Email AI Intent Filter */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-2xs">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-blue-50 text-[#2B5BA8]">
                <Mail className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-black text-slate-900">Email AI Intent Filter</h2>
                <p className="text-[11px] text-slate-500">Blocks spam, newsletters, CVs, and OTPs while fast-tracking RFQs and repeat contacts.</p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: "enforce", label: "Enforce", desc: "Actively holds non-leads" },
                  { id: "shadow", label: "Shadow", desc: "Logs only, allows all" },
                  { id: "off", label: "Off", desc: "Filter disabled" },
                ] as const
              ).map((opt) => {
                const active = form.emailFilterMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setForm((p) => ({ ...p, emailFilterMode: opt.id }))}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      active
                        ? "border-[#2B5BA8] bg-blue-50/70 ring-2 ring-[#2B5BA8]/15"
                        : "border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    <p className={`text-xs font-black ${active ? "text-[#2B5BA8]" : "text-slate-800"}`}>{opt.label}</p>
                    <p className="text-[10px] text-slate-500 mt-0.5">{opt.desc}</p>
                  </button>
                );
              })}
            </div>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between text-xs">
              <span className="text-slate-600 font-medium">Manage Sender Allowlist & Blocklist domains</span>
              <Link to="/held-emails" className="text-[#2B5BA8] font-bold hover:underline flex items-center gap-1">
                <span>Sender Rules</span>
                <ExternalLink className="w-3 h-3" />
              </Link>
            </div>
          </div>

          {/* CARD 2: Cross-Channel Deduplication */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-2xs">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-indigo-50 text-indigo-600">
                  <GitMerge className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-black text-slate-900">Cross-Channel Deduplication (Email ↔ WhatsApp)</h2>
                  <p className="text-[11px] text-slate-500">Prevents duplicate leads when the same buyer emails an RFQ and texts on WhatsApp.</p>
                </div>
              </div>
              <label className="inline-flex items-center cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={form.crossChannelDedupEnabled}
                  onChange={(e) => setForm((p) => ({ ...p, crossChannelDedupEnabled: e.target.checked }))}
                  className="sr-only peer"
                />
                <div className="w-10 h-5 bg-slate-200 rounded-full peer peer-checked:bg-emerald-600 after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:after:translate-x-5 relative" />
              </label>
            </div>

            <div className="space-y-2 text-[11px] text-slate-600 bg-slate-50 rounded-xl p-3.5 border border-slate-200/80">
              <p className="font-bold text-slate-800 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
                How it protects your pipeline:
              </p>
              <ul className="list-disc pl-4 space-y-1">
                <li><strong>WhatsApp → Open Email Lead:</strong> Matches on email or phone and merges the WhatsApp transcript directly into the existing Lead instead of creating a duplicate.</li>
                <li><strong>Email → Open WhatsApp Lead:</strong> Matches on email or phone number in the email signature, attaches the email to the WhatsApp Lead, and backfills the real email address.</li>
              </ul>
            </div>
          </div>

          {/* CARD 3: WhatsApp AI Intake Gate */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-2xs">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-emerald-50 text-emerald-700">
                  <MessageSquare className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-black text-slate-900">WhatsApp AI Intake Gate</h2>
                  <p className="text-[11px] text-slate-500">Collects required buyer details via automated EN/AR prompts before creating a CRM Lead.</p>
                </div>
              </div>
              <label className="inline-flex items-center cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={form.whatsappIntakeEnabled}
                  onChange={(e) => setForm((p) => ({ ...p, whatsappIntakeEnabled: e.target.checked }))}
                  className="sr-only peer"
                />
                <div className="w-10 h-5 bg-slate-200 rounded-full peer peer-checked:bg-emerald-600 after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:after:translate-x-5 relative" />
              </label>
            </div>

            <div className="flex items-center justify-between p-3 rounded-xl bg-emerald-50/60 border border-emerald-200/70">
              <div>
                <p className="text-xs font-bold text-emerald-950">Repeat-Customer Fast-Track</p>
                <p className="text-[11px] text-emerald-800/80">Auto-qualifies known numbers straight to their previous rep without re-asking profile info.</p>
              </div>
              <input
                type="checkbox"
                checked={form.whatsappRepeatFastTrack}
                onChange={(e) => setForm((p) => ({ ...p, whatsappRepeatFastTrack: e.target.checked }))}
                className="w-4 h-4 accent-emerald-600 cursor-pointer"
              />
            </div>

            <div>
              <p className="text-xs font-bold text-slate-800 mb-2">Required Fields Before Qualifying New Numbers</p>
              <div className="space-y-1.5">
                {FIELD_OPTIONS.map((f) => {
                  const checked = form.whatsappRequiredFields.includes(f.key);
                  return (
                    <label
                      key={f.key}
                      className={`flex items-center justify-between px-3 py-2 rounded-xl border text-xs cursor-pointer transition-colors ${
                        checked ? "bg-emerald-50/40 border-emerald-200" : "bg-white border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      <div>
                        <span className="font-bold text-slate-800">{f.label}</span>
                        <span className="block text-[10px] text-slate-500">{f.hint}</span>
                      </div>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleField(f.key)}
                        className="w-4 h-4 accent-emerald-600"
                      />
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">English Greeting</label>
                <input
                  type="text"
                  value={form.whatsappGreetingEn}
                  onChange={(e) => setForm((p) => ({ ...p, whatsappGreetingEn: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-[#2B5BA8]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Arabic Greeting</label>
                <input
                  type="text"
                  dir="rtl"
                  value={form.whatsappGreetingAr}
                  onChange={(e) => setForm((p) => ({ ...p, whatsappGreetingAr: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-[#2B5BA8]"
                />
              </div>
            </div>
          </div>

          {/* CARD 4: Abandoned WhatsApp Auto-Nudge & Escalation */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-2xs">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-amber-50 text-amber-700">
                  <BellRing className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-black text-slate-900">Abandoned WhatsApp Auto-Nudge & Escalation</h2>
                  <p className="text-[11px] text-slate-500">Ensures warm site enquiries never die silently if a customer stops replying mid-intake.</p>
                </div>
              </div>
              <label className="inline-flex items-center cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={form.whatsappNudgeEnabled}
                  onChange={(e) => setForm((p) => ({ ...p, whatsappNudgeEnabled: e.target.checked }))}
                  className="sr-only peer"
                />
                <div className="w-10 h-5 bg-slate-200 rounded-full peer peer-checked:bg-emerald-600 after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:after:translate-x-5 relative" />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1 flex items-center gap-1">
                  <Clock className="w-3 h-3 text-amber-600" />
                  Send 1 Polite Nudge After (mins)
                </label>
                <input
                  type="number"
                  min={5}
                  max={1440}
                  value={form.whatsappNudgeAfterMinutes}
                  onChange={(e) => setForm((p) => ({ ...p, whatsappNudgeAfterMinutes: Number(e.target.value) || 30 }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold focus:outline-none focus:border-[#2B5BA8]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1 flex items-center gap-1">
                  <Clock className="w-3 h-3 text-rose-600" />
                  Escalate Warm Enquiry After (mins)
                </label>
                <input
                  type="number"
                  min={15}
                  max={4320}
                  value={form.whatsappEscalateAfterMinutes}
                  onChange={(e) => setForm((p) => ({ ...p, whatsappEscalateAfterMinutes: Number(e.target.value) || 120 }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold focus:outline-none focus:border-[#2B5BA8]"
                />
              </div>
            </div>

            <div>
              <p className="text-xs font-bold text-slate-800 mb-2">When Escalation Timer Triggers (Warm Enquiries Only)</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setForm((p) => ({ ...p, whatsappEscalateAction: "auto_promote" }))}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                    form.whatsappEscalateAction === "auto_promote"
                      ? "border-emerald-600 bg-emerald-50/70 ring-2 ring-emerald-500/15"
                      : "border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  <p className="text-xs font-black text-slate-900">Auto-Promote as NEW Lead</p>
                  <p className="text-[10px] text-slate-500 mt-0.5">Creates a NEW Lead for a rep to call & finish qualifying. Pure &ldquo;Hi&rdquo; messages are skipped.</p>
                </button>
                <button
                  type="button"
                  onClick={() => setForm((p) => ({ ...p, whatsappEscalateAction: "notify_manager" }))}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                    form.whatsappEscalateAction === "notify_manager"
                      ? "border-amber-600 bg-amber-50/70 ring-2 ring-amber-500/15"
                      : "border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  <p className="text-xs font-black text-slate-900">Notify Manager Only</p>
                  <p className="text-[10px] text-slate-500 mt-0.5">Keeps the session in AI Intake Queue and sends an in-app alert to managers.</p>
                </button>
              </div>
            </div>

            <div className="pt-1 flex items-center justify-between border-t border-slate-100">
              <span className="text-[11px] text-slate-500">Background sweep runs automatically every 5 minutes.</span>
              <button
                type="button"
                onClick={() => sweepMutation.mutate()}
                disabled={sweepMutation.isPending}
                className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${sweepMutation.isPending ? "animate-spin" : ""}`} />
                <span>Run Sweep Now</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
