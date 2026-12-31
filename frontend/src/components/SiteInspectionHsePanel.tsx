import React, { useEffect, useState } from "react";
import { ShieldCheck, Save, AlertTriangle, CheckCircle2 } from "lucide-react";
import { apiClient } from "../lib/apiClient";
import { APPROVER_ROLES } from "../lib/siteInspection";

interface HseChecklistState {
  permitVerified: boolean;
  ppeConfirmed: boolean;
  hazmatChecked: boolean;
  emergencyAccessOk: boolean;
}

interface SiteInspectionHsePanelProps {
  inspection: any;
  userRole?: string;
  onSuccess?: (msg: string) => void;
  onError?: (msg: string) => void;
}

const CHECKLIST_ITEMS: Array<{ key: keyof HseChecklistState; label: string; help: string }> = [
  {
    key: "permitVerified",
    label: "Site Entry Permit & Safety Induction Verified",
    help: "Client security pass, Aramco/NCEC/MWAN access permit or induction confirmed.",
  },
  {
    key: "ppeConfirmed",
    label: "PPE Requirements Confirmed",
    help: "Hard hat, safety boots, hi-vis, gloves, gas monitor / respirator requirements documented.",
  },
  {
    key: "hazmatChecked",
    label: "Hazardous Waste & Spill Containment Checked",
    help: "SDS/manifest needs, containment bunding, and disposal facility compliance verified.",
  },
  {
    key: "emergencyAccessOk",
    label: "Emergency Access & Crane / Hose Clearance OK",
    help: "Safe tanker staging, reversing path, and overhead/lift clearances confirmed.",
  },
];

const RISK_STYLES: Record<string, string> = {
  LOW: "bg-emerald-50 text-emerald-700 border-emerald-200",
  MEDIUM: "bg-amber-50 text-amber-700 border-amber-200",
  HIGH: "bg-orange-50 text-orange-700 border-orange-200",
  CRITICAL: "bg-rose-50 text-rose-700 border-rose-200",
};

export const SiteInspectionHsePanel: React.FC<SiteInspectionHsePanelProps> = ({
  inspection,
  userRole,
  onSuccess,
  onError,
}) => {
  const canEdit = Boolean(userRole && APPROVER_ROLES.includes(userRole.toLowerCase()));

  const [checklist, setChecklist] = useState<HseChecklistState>({
    permitVerified: false,
    ppeConfirmed: false,
    hazmatChecked: false,
    emergencyAccessOk: false,
  });
  const [riskLevel, setRiskLevel] = useState<string>("LOW");
  const [notes, setNotes] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);

  useEffect(() => {
    const existing = inspection?.hseChecklist || {};
    setChecklist({
      permitVerified: Boolean(existing.permitVerified),
      ppeConfirmed: Boolean(existing.ppeConfirmed),
      hazmatChecked: Boolean(existing.hazmatChecked),
      emergencyAccessOk: Boolean(existing.emergencyAccessOk),
    });
    setRiskLevel(inspection?.hseRiskLevel || "LOW");
    setNotes(inspection?.hseNotes || "");
    setSavedAt(inspection?.hseReviewedAt || null);
  }, [inspection?.id, inspection?.hseReviewedAt]);

  const checkedCount = Object.values(checklist).filter(Boolean).length;
  const allChecked = checkedCount === CHECKLIST_ITEMS.length;

  // Hide panel completely if user is not an approver AND no HSE review has been recorded yet
  if (!canEdit && !savedAt) {
    return null;
  }

  const handleSave = async () => {
    if (!inspection?.id) return;
    setSaving(true);
    try {
      const res: any = await apiClient.put(`/api/v1/site-inspections/${inspection.id}/hse-review`, {
        hseChecklist: checklist,
        hseRiskLevel: riskLevel,
        hseNotes: notes,
      });
      setSavedAt(res?.inspection?.hseReviewedAt || new Date().toISOString());
      onSuccess?.("HSE safety checklist saved.");
    } catch (err: any) {
      onError?.(err?.response?.data?.error || err?.message || "Failed to save HSE review.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-emerald-600/10 text-emerald-700 dark:text-emerald-400 flex items-center justify-center">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <span>HSE &amp; Safety Compliance Review</span>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                  RISK_STYLES[riskLevel] || RISK_STYLES.LOW
                }`}
              >
                {riskLevel} RISK
              </span>
            </h3>
            <p className="text-[11px] text-slate-500">
              {checkedCount}/{CHECKLIST_ITEMS.length} safety checks verified
              {savedAt ? ` • Last reviewed ${new Date(savedAt).toLocaleString()}` : ""}
            </p>
          </div>
        </div>

        {canEdit && (
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#163832] hover:bg-[#235347] text-white text-xs font-semibold rounded-xl cursor-pointer disabled:opacity-60 transition-colors"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? "Saving..." : "Save HSE Review"}</span>
          </button>
        )}
      </div>

      {/* Checklist Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
        {CHECKLIST_ITEMS.map((item) => {
          const checked = checklist[item.key];
          return (
            <label
              key={item.key}
              className={`flex items-start gap-2.5 p-3 rounded-xl border transition-colors ${
                canEdit ? "cursor-pointer" : "cursor-default"
              } ${
                checked
                  ? "bg-emerald-50/60 border-emerald-200 dark:bg-emerald-950/20 dark:border-emerald-800"
                  : "bg-slate-50/70 border-slate-200/80 dark:bg-slate-800/40 dark:border-slate-700"
              }`}
            >
              <input
                type="checkbox"
                checked={checked}
                disabled={!canEdit}
                onChange={(e) =>
                  setChecklist((prev) => ({ ...prev, [item.key]: e.target.checked }))
                }
                className="mt-0.5 rounded accent-emerald-600"
              />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <span>{item.label}</span>
                  {checked && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">{item.help}</p>
              </div>
            </label>
          );
        })}
      </div>

      {/* Risk Level & Notes */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3 pt-1">
        <div>
          <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1">
            Risk Level
          </label>
          <select
            value={riskLevel}
            disabled={!canEdit}
            onChange={(e) => setRiskLevel(e.target.value)}
            className="w-full px-3 py-2 text-xs font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
          >
            <option value="LOW">LOW</option>
            <option value="MEDIUM">MEDIUM</option>
            <option value="HIGH">HIGH</option>
            <option value="CRITICAL">CRITICAL</option>
          </select>
        </div>

        <div className="md:col-span-3">
          <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1">
            Safety &amp; Compliance Notes
          </label>
          <textarea
            rows={2}
            value={notes}
            disabled={!canEdit}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Document required permits, escort needs, H2S/confined-space controls, or safety conditions before mobilization..."
            className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
          />
        </div>
      </div>

      {!allChecked && (riskLevel === "HIGH" || riskLevel === "CRITICAL") && (
        <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>High/Critical risk site — verify all 4 HSE checks before approving mobilization.</span>
        </div>
      )}
    </div>
  );
};
