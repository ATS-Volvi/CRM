import React, { useRef, useState } from "react";
import {
  Camera,
  CheckCircle2,
  Compass,
  MapPin,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  Send,
  Timer,
  Truck,
  User,
  X,
} from "lucide-react";
import {
  computeMetrics,
  haversineKm,
  SiteFacility,
  SiteInspectionRecord,
  SiteInspectionServiceItem,
} from "../../lib/siteInspection";
import { OfflinePhotoRecord } from "../../lib/offlinePhotoQueue";
import { FacilitySelect } from "../FacilitySelect";
import { estimateRoadHaulageKm } from "../../utils/facilityProximity";
import { MobileAttachmentThumbnail, MobilePreviewPhoto } from "./MobileAttachmentThumbnail";
import { computeCardDistanceSummary } from "./inspectorMapUtils";

const PHOTO_TAGS = [
  "Gate / Access Point",
  "Waste Storage Area",
  "Hazard / Road Obstacle",
  "Facility Overview",
  "Terrain & Manholes",
  "Other Evidence",
];

const QUICK_OBSERVATION_CHIPS = [
  "Site entry security induction & HSE pass required.",
  "Direct vacuum tanker staging accessible within 15m of sump.",
  "Restricted gate hours (07:00 - 16:00 AST); night dispatch needs escort.",
  "Elevated crane/hose clearance required (>10m vertical lift).",
  "Narrow unsealed gravel access road; heavy 4x2 tankers recommended.",
  "Client EHS officer required to co-sign manifest before mobilization.",
];

interface InspectorSurveyCockpitProps {
  inspection: SiteInspectionRecord;
  inspectorOnlyMode: boolean;
  demoToolsEnabled: boolean;
  bases: Array<{ id: string; code?: string; name?: string; latitude?: number; longitude?: number }>;
  facilities: SiteFacility[];
  formData: Partial<SiteInspectionRecord>;
  setFormData: React.Dispatch<React.SetStateAction<Partial<SiteInspectionRecord>>>;
  services: SiteInspectionServiceItem[];
  setServices: React.Dispatch<React.SetStateAction<SiteInspectionServiceItem[]>>;
  feedback: { text: string; type: "success" | "error" } | null;
  completenessErrors: string[];
  selectedPhotoTag: string;
  setSelectedPhotoTag: (tag: string) => void;
  offlinePhotos: OfflinePhotoRecord[];
  isOnline: boolean;
  isSyncingPhotos: boolean;
  isCapturingGps: boolean;
  saveDraftPending: boolean;
  submitPending: boolean;
  waitingPending: boolean;
  resumePending: boolean;
  moreTimePending: boolean;
  slaActionMode: "waiting" | "more_time" | null;
  setSlaActionMode: (m: "waiting" | "more_time" | null) => void;
  slaActionReason: string;
  setSlaActionReason: (r: string) => void;
  slaRequestedHours: number;
  setSlaRequestedHours: (h: number) => void;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  onClose: () => void;
  onSaveDraft: () => void;
  onSubmit: () => void;
  onAutoCaptureGps: () => void;
  onTakePhotoClick: () => void;
  onFileInputChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onAddDemoPhoto: () => void;
  onSyncOfflinePhotos: () => void;
  onPreviewPhoto: (photo: MobilePreviewPhoto) => void;
  onPauseWaitingOnClient: (reason: string) => void;
  onResumeSla: () => void;
  onRequestMoreTime: (hours: number, reason: string) => void;
}

export const InspectorSurveyCockpit: React.FC<InspectorSurveyCockpitProps> = ({
  inspection,
  inspectorOnlyMode,
  demoToolsEnabled,
  bases,
  facilities,
  formData,
  setFormData,
  services,
  setServices,
  feedback,
  completenessErrors,
  selectedPhotoTag,
  setSelectedPhotoTag,
  offlinePhotos,
  isOnline,
  isSyncingPhotos,
  isCapturingGps,
  saveDraftPending,
  submitPending,
  waitingPending,
  resumePending,
  moreTimePending,
  slaActionMode,
  setSlaActionMode,
  slaActionReason,
  setSlaActionReason,
  slaRequestedHours,
  setSlaRequestedHours,
  fileInputRef,
  onClose,
  onSaveDraft,
  onSubmit,
  onAutoCaptureGps,
  onTakePhotoClick,
  onFileInputChange,
  onAddDemoPhoto,
  onSyncOfflinePhotos,
  onPreviewPhoto,
  onPauseWaitingOnClient,
  onResumeSla,
  onRequestMoreTime,
}) => {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const [activeSection, setActiveSection] = useState<string>("sec-site");

  const isReadOnly = ["APPROVED", "CANCELLED", "SUBMITTED"].includes(inspection.status);
  const liveSummary = computeCardDistanceSummary({ ...inspection, ...formData }, bases, services);
  const activeCount = services.filter((s) => s.isActive).length;

  const recalculateWith = (
    nextForm: Partial<SiteInspectionRecord>,
    nextServices: SiteInspectionServiceItem[]
  ) => {
    const mobKm = Number(nextForm.mobilizationKm ?? nextForm.baseToSiteStraightKm ?? 0) || 0;
    const { totalCycleKm, estFuelLitres } = computeMetrics(mobKm, nextServices);
    return {
      ...nextForm,
      totalCycleKm,
      estFuelLitres,
    };
  };

  const scrollToSection = (sectionId: string) => {
    setActiveSection(sectionId);
    const el = document.getElementById(sectionId);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const container = e.currentTarget;
    if (!container) return;
    const scopesEl = document.getElementById("sec-scopes");
    const evidenceEl = document.getElementById("sec-evidence");
    const containerTop = container.getBoundingClientRect().top;
    const evidenceTop = evidenceEl ? evidenceEl.getBoundingClientRect().top - containerTop : Infinity;
    const scopesTop = scopesEl ? scopesEl.getBoundingClientRect().top - containerTop : Infinity;
    const isNearBottom = container.scrollHeight - container.scrollTop - container.clientHeight < 60;

    if (isNearBottom || evidenceTop <= 160) setActiveSection("sec-evidence");
    else if (scopesTop <= 160) setActiveSection("sec-scopes");
    else setActiveSection("sec-site");
  };

  return (
    <div
      className={
        inspectorOnlyMode
          ? "fixed inset-0 z-50 mobile-dvh bg-[#F6FAF7] flex flex-col overflow-hidden"
          : "fixed inset-0 sm:absolute sm:inset-0 z-50 mobile-dvh sm:h-full bg-[#F6FAF7] flex flex-col overflow-hidden sm:rounded-[40px]"
      }
    >
      {/* Top Wizard Header */}
      <div className="bg-white border-b border-[#235347]/15 px-4 safe-top pb-3 shrink-0 shadow-2xs">
        <div className="flex items-center justify-between gap-2 pb-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="min-w-[44px] min-h-[44px] rounded-xl text-[#0B2B26] hover:bg-[#DAF1DE] flex items-center justify-center transition-colors cursor-pointer shrink-0"
              title="Close Cockpit"
              aria-label="Close Cockpit"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-mono text-xs font-extrabold text-[#163832]">
                  {inspection.inspectionNumber}
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#DAF1DE] text-[#0B2B26]">
                  {isReadOnly ? inspection.status : "Feasibility Audit"}
                </span>
              </div>
              <p className="text-[11px] font-semibold text-[#235347] truncate">
                {formData.clientOrganization || inspection.clientOrganization || inspection.siteName}
              </p>
            </div>
          </div>

          {!isReadOnly && (
            <button
              type="button"
              onClick={onSaveDraft}
              disabled={saveDraftPending}
              className="min-h-[44px] px-3.5 py-1.5 rounded-xl text-xs font-bold bg-[#DAF1DE] hover:bg-[#DAF1DE]/80 text-[#0B2B26] cursor-pointer shrink-0"
            >
              {saveDraftPending ? "Saving..." : "Save Draft"}
            </button>
          )}
        </div>

        {/* Section Jump Pills */}
        <div className="grid grid-cols-3 gap-1.5">
          {[
            { id: "sec-site", num: "01", label: "Site & Gate" },
            { id: "sec-scopes", num: "02", label: "Scopes" },
            { id: "sec-evidence", num: "03", label: "Evidence" },
          ].map((s) => {
            const isActive = activeSection === s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => scrollToSection(s.id)}
                className={`min-h-[44px] py-1.5 px-1.5 rounded-xl text-[11px] font-bold transition-all cursor-pointer flex items-center justify-center gap-1 ${
                  isActive
                    ? "bg-[#163832] text-white"
                    : "bg-[#F6FAF7] hover:bg-[#DAF1DE]/60 text-[#0B2B26] border border-[#235347]/20"
                }`}
              >
                <span className={isActive ? "text-[#DAF1DE]" : "text-[#235347]"}>{s.num}</span>
                <span className="truncate">{s.label}</span>
              </button>
            );
          })}
        </div>

        {/* Stage B SLA Actions */}
        {!isReadOnly && (
          <div className="mt-2 pt-2 border-t border-[#235347]/10 space-y-2">
            <div className="flex items-center gap-2">
              {inspection.status === "WAITING_ON_CLIENT" ? (
                <button
                  type="button"
                  onClick={onResumeSla}
                  disabled={resumePending}
                  className="flex-1 min-h-[44px] py-1.5 px-3 rounded-xl bg-[#DAF1DE] text-[#0B2B26] border border-[#235347]/25 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <PlayCircle className="w-4 h-4 text-[#163832]" />
                  <span>{resumePending ? "Resuming..." : "Resume Inspection (SLA Paused)"}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setSlaActionMode(slaActionMode === "waiting" ? null : "waiting")}
                  className="flex-1 min-h-[44px] py-1.5 px-2.5 rounded-xl bg-[#F6FAF7] hover:bg-[#DAF1DE]/50 border border-[#235347]/25 text-[#0B2B26] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <PauseCircle className="w-4 h-4 text-[#235347]" />
                  <span>Waiting on Client</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setSlaActionMode(slaActionMode === "more_time" ? null : "more_time")}
                disabled={inspection.moreTimeStatus === "PENDING"}
                className="flex-1 min-h-[44px] py-1.5 px-2.5 rounded-xl bg-[#F6FAF7] hover:bg-[#DAF1DE]/50 border border-[#235347]/25 text-[#0B2B26] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Timer className="w-4 h-4 text-[#235347]" />
                <span>
                  {inspection.moreTimeStatus === "PENDING" ? "Extension Pending" : "Request More Time"}
                </span>
              </button>
            </div>

            {slaActionMode && (
              <div className="p-2.5 rounded-xl bg-[#F6FAF7] border border-[#235347]/25 space-y-2">
                {slaActionMode === "more_time" && (
                  <div className="flex items-center gap-1.5 text-xs">
                    <span className="font-bold text-[#0B2B26]">Extra Hours:</span>
                    {[2, 4, 8, 24].map((hrs) => (
                      <button
                        key={hrs}
                        type="button"
                        onClick={() => setSlaRequestedHours(hrs)}
                        className={`min-h-[44px] px-3 rounded-lg font-bold border cursor-pointer ${
                          slaRequestedHours === hrs
                            ? "bg-[#163832] text-white border-[#163832]"
                            : "bg-white text-[#0B2B26] border-[#235347]/25"
                        }`}
                      >
                        +{hrs}h
                      </button>
                    ))}
                  </div>
                )}
                <input
                  type="text"
                  value={slaActionReason}
                  onChange={(e) => setSlaActionReason(e.target.value)}
                  placeholder={
                    slaActionMode === "waiting"
                      ? "Reason (e.g., Waiting for site gate permit)"
                      : "Reason for SLA time extension..."
                  }
                  className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-[#235347]/25 bg-white text-xs text-[#0B2B26]"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSlaActionMode(null);
                      setSlaActionReason("");
                    }}
                    className="min-h-[44px] px-3 py-1.5 rounded-lg text-xs font-bold text-[#235347] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={!slaActionReason.trim() || waitingPending || moreTimePending}
                    onClick={() => {
                      const trimmed = slaActionReason.trim();
                      if (!trimmed) return;
                      if (slaActionMode === "waiting") onPauseWaitingOnClient(trimmed);
                      else onRequestMoreTime(slaRequestedHours, trimmed);
                    }}
                    className="min-h-[44px] px-4 py-1.5 rounded-lg bg-[#163832] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                  >
                    Confirm
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Inline Feedback */}
      {feedback && (
        <div
          className={`px-4 py-2 text-xs font-bold text-center ${
            feedback.type === "success"
              ? "bg-[#DAF1DE] text-[#0B2B26]"
              : "bg-[#0B2B26] text-[#DAF1DE]"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Main Continuous Scroll Body */}
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto p-3.5 space-y-4 pb-12"
      >
        {/* 01. Site Location & Gate */}
        <div id="sec-site" className="space-y-3.5 scroll-mt-2">
          <div className="bg-white border border-[#235347]/20 rounded-2xl p-4 space-y-3 shadow-2xs">
            <div className="flex items-center justify-between pb-2 border-b border-[#235347]/10">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0B2B26] flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-[#163832]" />
                <span>Site Location &amp; Gate Coordinates</span>
              </h3>
              <span className="text-[11px] font-mono font-bold text-[#235347]">
                {formData.latitude != null ? `${formData.latitude}°N, ${formData.longitude}°E` : "GPS Pending"}
              </span>
            </div>

            {!isReadOnly && (
              <button
                type="button"
                onClick={onAutoCaptureGps}
                disabled={isCapturingGps}
                className="w-full min-h-[44px] py-2.5 bg-[#DAF1DE] hover:bg-[#DAF1DE]/80 border border-[#235347]/25 text-[#0B2B26] rounded-xl text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Compass className={`w-4 h-4 text-[#163832] ${isCapturingGps ? "animate-spin" : ""}`} />
                <span>{isCapturingGps ? "Capturing GPS..." : "Capture Live GPS Pin at Gate"}</span>
              </button>
            )}

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] font-bold text-[#235347] uppercase">Latitude</label>
                <input
                  type="number"
                  step="0.000001"
                  disabled={isReadOnly}
                  value={formData.latitude ?? ""}
                  onChange={(e) => {
                    const lat = e.target.value ? Number(e.target.value) : null;
                    setFormData((p) => {
                      const next = { ...p, latitude: lat };
                      const base = bases.find((b) => b.id === next.baseId) || bases[0];
                      if (lat != null && next.longitude != null && base?.latitude != null && base?.longitude != null) {
                        const straight = haversineKm(Number(base.latitude), Number(base.longitude), lat, Number(next.longitude));
                        next.baseToSiteStraightKm = straight;
                        if (!next.mobilizationKm) next.mobilizationKm = straight;
                      }
                      return recalculateWith(next, services);
                    });
                  }}
                  placeholder="24.713600"
                  className="w-full min-h-[44px] p-2.5 bg-white border border-[#235347]/25 rounded-xl text-xs font-mono font-bold text-[#0B2B26]"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-[#235347] uppercase">Longitude</label>
                <input
                  type="number"
                  step="0.000001"
                  disabled={isReadOnly}
                  value={formData.longitude ?? ""}
                  onChange={(e) => {
                    const lng = e.target.value ? Number(e.target.value) : null;
                    setFormData((p) => {
                      const next = { ...p, longitude: lng };
                      const base = bases.find((b) => b.id === next.baseId) || bases[0];
                      if (next.latitude != null && lng != null && base?.latitude != null && base?.longitude != null) {
                        const straight = haversineKm(Number(base.latitude), Number(base.longitude), Number(next.latitude), lng);
                        next.baseToSiteStraightKm = straight;
                        if (!next.mobilizationKm) next.mobilizationKm = straight;
                      }
                      return recalculateWith(next, services);
                    });
                  }}
                  placeholder="46.675300"
                  className="w-full min-h-[44px] p-2.5 bg-white border border-[#235347]/25 rounded-xl text-xs font-mono font-bold text-[#0B2B26]"
                />
              </div>
            </div>

            <div>
              <label className="text-[11px] font-bold text-[#235347] uppercase">Sector / Area Zone</label>
              <input
                type="text"
                disabled={isReadOnly}
                value={formData.siteAreaName ?? ""}
                onChange={(e) => setFormData((p) => ({ ...p, siteAreaName: e.target.value }))}
                placeholder="Industrial Zone / City"
                className="w-full min-h-[44px] p-2.5 bg-white border border-[#235347]/25 rounded-xl text-xs font-bold text-[#0B2B26]"
              />
            </div>

            <div>
              <label className="text-[11px] font-bold text-[#235347] uppercase">Physical Gate Address</label>
              <input
                type="text"
                disabled={isReadOnly}
                value={formData.siteAddress ?? ""}
                onChange={(e) => setFormData((p) => ({ ...p, siteAddress: e.target.value }))}
                placeholder="Gate # / Street"
                className="w-full min-h-[44px] p-2.5 bg-white border border-[#235347]/25 rounded-xl text-xs font-bold text-[#0B2B26]"
              />
            </div>
          </div>

          {/* Client Contact */}
          <div className="bg-white border border-[#235347]/20 rounded-2xl p-4 space-y-2.5 shadow-2xs">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0B2B26] flex items-center gap-1.5 pb-2 border-b border-[#235347]/10">
              <User className="w-4 h-4 text-[#163832]" />
              <span>Client Plant Contact</span>
            </h3>
            <div>
              <label className="text-[11px] font-bold text-[#235347] uppercase">Client Organization</label>
              <input
                type="text"
                disabled={isReadOnly}
                value={formData.clientOrganization ?? ""}
                onChange={(e) => setFormData((p) => ({ ...p, clientOrganization: e.target.value }))}
                placeholder="Client Company / Organization"
                className="w-full min-h-[44px] p-2.5 bg-white border border-[#235347]/25 rounded-xl text-xs font-bold text-[#0B2B26]"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="text-[11px] font-bold text-[#235347] uppercase">Representative Name</label>
                <input
                  type="text"
                  disabled={isReadOnly}
                  value={formData.clientRepName ?? ""}
                  onChange={(e) => setFormData((p) => ({ ...p, clientRepName: e.target.value }))}
                  placeholder="Contact Person Name"
                  className="w-full min-h-[44px] p-2.5 bg-white border border-[#235347]/25 rounded-xl text-xs font-bold text-[#0B2B26]"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-[#235347] uppercase">WhatsApp Phone</label>
                <input
                  type="text"
                  disabled={isReadOnly}
                  value={formData.clientRepPhone ?? ""}
                  onChange={(e) => setFormData((p) => ({ ...p, clientRepPhone: e.target.value }))}
                  placeholder="+9665XXXXXXXX"
                  className="w-full min-h-[44px] p-2.5 bg-white border border-[#235347]/25 rounded-xl text-xs font-bold text-[#0B2B26]"
                />
              </div>
            </div>
          </div>
        </div>

        {/* 02. Haulage & Scopes */}
        <div id="sec-scopes" className="space-y-3.5 scroll-mt-2">
          <div className="bg-white border-2 border-[#163832] rounded-2xl overflow-hidden shadow-2xs">
            <div className="bg-[#163832] text-white px-3.5 py-2.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Truck className="w-4 h-4 text-[#DAF1DE]" />
                <span className="text-xs font-extrabold uppercase tracking-wider">Mobilization</span>
              </div>
              <span className="text-[10px] font-bold bg-[#235347] text-[#DAF1DE] px-2.5 py-0.5 rounded-full uppercase">
                Base Corridor
              </span>
            </div>

            <div className="p-3.5 space-y-3">
              {/* Real Dynamic Logistics Summary (Never hardcoded 198 / 79.2) */}
              <div className="grid grid-cols-2 gap-2 text-xs bg-[#F6FAF7] p-3 rounded-xl border border-[#235347]/15">
                <div>
                  <span className="text-[10px] uppercase font-bold text-[#235347] block">Base / One-Way</span>
                  <span className="font-extrabold text-[#0B2B26] block mt-0.5 text-sm">
                    {liveSummary.baseKmLabel}
                  </span>
                  <span className="text-[11px] text-[#235347] truncate block">
                    {formData.baseName || bases[0]?.name || "Operations Base"}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-[#235347] block">Roundtrip Cycle</span>
                  <span className="font-extrabold text-[#0B2B26] block mt-0.5 text-sm">
                    {liveSummary.cycleLabel}
                  </span>
                  <span className="text-[11px] text-[#235347] block">{liveSummary.fuelLabel}</span>
                </div>
              </div>

              <div>
                <label className="text-[11px] uppercase font-bold text-[#235347] block mb-1">
                  Origin Operations Hub *
                </label>
                <select
                  disabled={isReadOnly}
                  value={formData.baseId ?? ""}
                  onChange={(e) => {
                    const b = bases.find((x) => x.id === e.target.value);
                    setFormData((p) => {
                      const next: Partial<SiteInspectionRecord> = {
                        ...p,
                        baseId: e.target.value,
                        baseName: b?.name || "",
                      };
                      if (b?.latitude != null && b?.longitude != null && p.latitude != null && p.longitude != null) {
                        const straight = haversineKm(Number(b.latitude), Number(b.longitude), Number(p.latitude), Number(p.longitude));
                        next.baseToSiteStraightKm = straight;
                        next.mobilizationKm = straight;
                      }
                      return recalculateWith(next, services);
                    });
                  }}
                  className="w-full min-h-[44px] p-2.5 bg-white border border-[#235347]/25 rounded-xl text-xs font-bold text-[#0B2B26]"
                >
                  <option value="">Select Base...</option>
                  {bases.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.code || "BASE"})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[11px] uppercase font-extrabold text-[#0B2B26] block mb-1">
                  One-Way Mobilization Distance (KM) *
                </label>
                <div className="relative">
                  <input
                    aria-label="One-Way Mobilization Distance (KM)"
                    type="number"
                    step="0.1"
                    min="0"
                    disabled={isReadOnly}
                    value={formData.mobilizationKm ?? formData.baseToSiteStraightKm ?? 0}
                    onChange={(e) => {
                      const val = Number(e.target.value) || 0;
                      setFormData((p) =>
                        recalculateWith(
                          { ...p, baseToSiteStraightKm: val, mobilizationKm: val },
                          services
                        )
                      );
                    }}
                    className="w-full min-h-[48px] text-center text-xl font-extrabold font-mono py-2 bg-white border-2 border-[#163832] rounded-xl text-[#0B2B26]"
                  />
                  <span className="absolute right-3 top-3.5 text-xs font-extrabold text-[#235347]">KM</span>
                </div>
              </div>

              <div>
                <label className="text-[11px] uppercase font-bold text-[#235347] block mb-1">
                  Corridor Road Condition
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(["Good", "Fair", "Poor"] as const).map((r) => {
                    const isSelected = (formData.mobilizationRoute || "").includes(r);
                    return (
                      <button
                        key={r}
                        type="button"
                        disabled={isReadOnly}
                        onClick={() =>
                          setFormData((p) => ({
                            ...p,
                            mobilizationRoute: p.mobilizationRoute
                              ? `${p.mobilizationRoute} (${r} corridor)`
                              : `${r} corridor`,
                          }))
                        }
                        className={`min-h-[44px] text-xs font-bold rounded-xl border cursor-pointer ${
                          isSelected
                            ? "bg-[#163832] text-white border-[#163832]"
                            : "bg-[#F6FAF7] text-[#0B2B26] border-[#235347]/20"
                        }`}
                      >
                        {r}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold text-[#235347] uppercase block mb-1">
                  Logistics Corridor Notes
                </label>
                <textarea
                  disabled={isReadOnly}
                  value={formData.mobilizationRoute ?? ""}
                  onChange={(e) => setFormData((p) => ({ ...p, mobilizationRoute: e.target.value }))}
                  placeholder="Highway / Gate access details..."
                  rows={2}
                  className="w-full p-2.5 bg-white border border-[#235347]/25 rounded-xl text-xs font-medium text-[#0B2B26]"
                />
              </div>
            </div>
          </div>

          {/* Service Scopes */}
          <div className="bg-white border border-[#235347]/20 rounded-2xl p-3 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-bold uppercase text-[#235347] block">RFQ Scope Services</span>
              <span className="text-xs font-extrabold text-[#0B2B26]">HAULAGE DISTANCE INPUTS</span>
            </div>
            <span className="px-2.5 py-1 rounded-lg text-[11px] font-extrabold bg-[#DAF1DE] text-[#163832]">
              {activeCount} of 3 Active
            </span>
          </div>

          {services.map((svc, idx) => (
            <div
              key={svc.serviceType}
              className={`border-2 rounded-2xl overflow-hidden ${
                svc.isActive
                  ? "border-[#163832] bg-white"
                  : "border-[#235347]/20 bg-[#F6FAF7] opacity-80"
              }`}
            >
              <div
                className={`px-3.5 py-2.5 flex items-center justify-between ${
                  svc.isActive ? "bg-[#163832] text-white" : "bg-[#DAF1DE] text-[#0B2B26]"
                }`}
              >
                <span className="text-xs font-extrabold uppercase tracking-wider">
                  {svc.serviceType} WASTE
                </span>
                {!isReadOnly && (
                  <button
                    type="button"
                    onClick={() => {
                      const updated = [...services];
                      updated[idx] = { ...svc, isActive: !svc.isActive };
                      setServices(updated);
                      setFormData((p) => recalculateWith(p, updated));
                    }}
                    className={`min-h-[44px] px-3.5 py-1.5 rounded-full text-[11px] font-extrabold cursor-pointer ${
                      svc.isActive ? "bg-[#235347] text-[#DAF1DE]" : "bg-[#163832] text-white"
                    }`}
                  >
                    {svc.isActive ? "ACTIVE" : "ENABLE"}
                  </button>
                )}
              </div>

              {svc.isActive ? (
                <div className="p-3.5 space-y-3 bg-white">
                  <div>
                    <label className="text-[11px] uppercase font-bold text-[#235347] block mb-1">
                      Disposal Facility *
                    </label>
                    <FacilitySelect
                      facilities={facilities}
                      serviceType={svc.serviceType}
                      value={svc.facilityId ?? ""}
                      fallbackName={svc.facilityName}
                      placeholder={`Select ${svc.serviceType} Facility...`}
                      siteCoords={{
                        lat: formData.latitude ?? inspection.latitude,
                        lng: formData.longitude ?? inspection.longitude,
                        areaHint:
                          formData.siteAddress ??
                          inspection.siteAddress ??
                          inspection.siteName ??
                          inspection.baseName,
                      }}
                      onChange={(facilityId, f, suggestedKm) => {
                        const updated = [...services];
                        const nextDist =
                          suggestedKm != null && (!svc.distanceKm || svc.distanceKm <= 0)
                            ? estimateRoadHaulageKm(suggestedKm)
                            : svc.distanceKm;
                        updated[idx] = {
                          ...svc,
                          facilityId,
                          facilityName: f?.name || "",
                          distanceKm: nextDist,
                        };
                        setServices(updated);
                        setFormData((p) => recalculateWith(p, updated));
                      }}
                      className="w-full min-h-[44px] p-2.5 bg-white border border-[#235347]/25 rounded-xl text-xs font-bold text-[#0B2B26]"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="text-[11px] uppercase font-bold text-[#235347] block mb-1">
                        Haulage KM *
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        disabled={isReadOnly}
                        value={svc.distanceKm ?? 0}
                        onChange={(e) => {
                          const updated = [...services];
                          updated[idx] = { ...svc, distanceKm: Number(e.target.value) || 0 };
                          setServices(updated);
                          setFormData((p) => recalculateWith(p, updated));
                        }}
                        className="w-full min-h-[44px] text-center text-lg font-extrabold font-mono py-1.5 bg-white border-2 border-[#235347]/40 rounded-xl text-[#0B2B26]"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-[#235347] uppercase block mb-1">
                        Est. Volume
                      </label>
                      <div className="flex gap-1.5">
                        <input
                          type="number"
                          disabled={isReadOnly}
                          value={svc.estimatedVolume ?? ""}
                          onChange={(e) => {
                            const updated = [...services];
                            updated[idx] = {
                              ...svc,
                              estimatedVolume: e.target.value ? Number(e.target.value) : null,
                            };
                            setServices(updated);
                          }}
                          className="w-16 min-h-[44px] p-2 text-center bg-white border border-[#235347]/25 rounded-xl text-xs font-mono font-bold text-[#0B2B26]"
                        />
                        <select
                          disabled={isReadOnly}
                          value={svc.volumeUnit ?? "m3"}
                          onChange={(e) => {
                            const updated = [...services];
                            updated[idx] = { ...svc, volumeUnit: e.target.value as any };
                            setServices(updated);
                          }}
                          className="flex-1 min-w-0 min-h-[44px] p-2 bg-white border border-[#235347]/25 rounded-xl text-xs font-bold text-[#0B2B26]"
                        >
                          <option value="m3">m³</option>
                          <option value="L">Liters</option>
                          <option value="ton">Tons</option>
                          <option value="Tanker Loads">Loads</option>
                          <option value="Compactor Bins">Bins</option>
                          <option value="IBC Totes">Totes</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] uppercase font-bold text-[#235347] block mb-1">
                      Approach Road Condition
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {(["Good", "Fair", "Poor"] as const).map((r) => (
                        <button
                          key={r}
                          type="button"
                          disabled={isReadOnly}
                          onClick={() => {
                            const updated = [...services];
                            updated[idx] = { ...svc, roadCondition: r };
                            setServices(updated);
                          }}
                          className={`min-h-[44px] text-xs font-bold rounded-xl border cursor-pointer ${
                            svc.roadCondition === r
                              ? "bg-[#163832] text-white border-[#163832]"
                              : "bg-[#F6FAF7] text-[#0B2B26] border-[#235347]/20"
                          }`}
                        >
                          {r}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-[#235347] uppercase block mb-1">
                      Logistics Note
                    </label>
                    <input
                      type="text"
                      disabled={isReadOnly}
                      value={svc.wasteDescription ?? ""}
                      onChange={(e) => {
                        const updated = [...services];
                        updated[idx] = { ...svc, wasteDescription: e.target.value };
                        setServices(updated);
                      }}
                      placeholder="e.g. Vacuum tanker access; Gate 2"
                      className="w-full min-h-[44px] p-2.5 bg-white border border-[#235347]/25 rounded-xl text-xs font-medium text-[#0B2B26]"
                    />
                  </div>
                </div>
              ) : (
                <div className="p-3 text-center">
                  <span className="text-xs font-medium text-[#235347]">Inactive scope</span>
                </div>
              )}
            </div>
          ))}

          {/* Aggregate Live Haulage & Fuel Bar (Zero static 198 / 79.2) */}
          <div className="bg-[#DAF1DE] rounded-2xl p-3.5 border border-[#235347]/20 flex items-center justify-between text-xs">
            <span className="font-extrabold text-[#0B2B26]">{activeCount} of 3 Scopes Active</span>
            <div className="text-right">
              <span className="text-[10px] uppercase font-bold text-[#235347] block">
                Roundtrip Cycle &amp; Fuel
              </span>
              <span className="font-extrabold text-[#0B2B26]">
                {liveSummary.cycleLabel} · {liveSummary.fuelLabel}
              </span>
            </div>
          </div>
        </div>

        {/* 03. Evidence & Observations */}
        <div id="sec-evidence" className="space-y-3.5 scroll-mt-2">
          <div className="bg-white border border-[#235347]/20 rounded-2xl p-4 space-y-3 shadow-2xs">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0B2B26]">
                Photo Evidence Capture
              </h3>
              <span className="text-[11px] font-bold text-[#163832]">
                {(inspection.attachments?.length || 0) + offlinePhotos.length} Attached
              </span>
            </div>

            {!isReadOnly && (
              <>
                <div>
                  <span className="text-[11px] font-bold text-[#235347] uppercase block mb-1.5">
                    Evidence Tag
                  </span>
                  <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
                    {PHOTO_TAGS.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => setSelectedPhotoTag(tag)}
                        className={`min-h-[44px] px-3 py-1.5 rounded-xl text-[11px] font-bold shrink-0 cursor-pointer ${
                          selectedPhotoTag === tag
                            ? "bg-[#163832] text-white"
                            : "bg-[#F6FAF7] text-[#0B2B26] border border-[#235347]/20"
                        }`}
                      >
                        {tag}
                      </button>
                    ))}
                  </div>
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={onFileInputChange}
                  className="hidden"
                />

                <div className={demoToolsEnabled ? "grid grid-cols-2 gap-2" : "grid grid-cols-1 gap-2"}>
                  <button
                    type="button"
                    onClick={onTakePhotoClick}
                    className="min-h-[48px] py-3 px-3 bg-[#163832] hover:bg-[#235347] text-white rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Camera className="w-4 h-4" />
                    <span>Take Photo</span>
                  </button>
                  {demoToolsEnabled && (
                    <button
                      type="button"
                      onClick={onAddDemoPhoto}
                      className="min-h-[48px] py-3 px-3 bg-[#DAF1DE] hover:bg-[#DAF1DE]/80 text-[#0B2B26] border border-[#235347]/25 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <span>Add Sample Photo</span>
                    </button>
                  )}
                </div>
              </>
            )}

            {offlinePhotos.length > 0 && (
              <div className="flex items-center justify-between p-3 bg-[#DAF1DE] border border-[#235347]/25 rounded-xl text-xs">
                <span className="font-bold text-[#0B2B26]">
                  {offlinePhotos.length} photo(s) queued offline
                </span>
                <button
                  type="button"
                  onClick={onSyncOfflinePhotos}
                  disabled={!isOnline || isSyncingPhotos}
                  className="min-h-[40px] px-3 py-1.5 bg-[#163832] text-white font-bold rounded-lg text-xs disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncingPhotos ? "animate-spin" : ""}`} />
                  <span>{isSyncingPhotos ? "Syncing..." : "Sync Photos"}</span>
                </button>
              </div>
            )}

            {(inspection.attachments && inspection.attachments.length > 0) || offlinePhotos.length > 0 ? (
              <div className="grid grid-cols-3 gap-2">
                {(inspection.attachments || []).map((att) => (
                  <button
                    key={att.id}
                    type="button"
                    onClick={() =>
                      onPreviewPhoto({
                        inspectionId: inspection.id,
                        attachmentId: att.id,
                        fileName: att.fileName,
                        tag: att.tag || undefined,
                        latitude: att.latitude,
                        longitude: att.longitude,
                        takenAt: att.takenAt,
                        isOffline: false,
                      })
                    }
                    className="relative rounded-xl border border-[#235347]/25 bg-[#0B2B26] overflow-hidden aspect-square flex flex-col justify-end p-2 cursor-pointer text-left"
                  >
                    <div className="absolute inset-0">
                      <MobileAttachmentThumbnail
                        inspectionId={inspection.id}
                        attachmentId={att.id}
                        fileName={att.fileName}
                      />
                    </div>
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
                    <span className="relative z-10 text-[10px] font-bold text-white truncate">
                      {att.tag || att.fileName}
                    </span>
                  </button>
                ))}
                {offlinePhotos.map((off) => (
                  <button
                    key={off.id}
                    type="button"
                    onClick={() =>
                      onPreviewPhoto({
                        blob: off.blob,
                        fileName: off.fileName,
                        tag: off.tag,
                        isOffline: true,
                        takenAt: off.createdAt,
                      })
                    }
                    className="relative rounded-xl border-2 border-dashed border-[#163832] bg-[#0B2B26] overflow-hidden aspect-square flex flex-col justify-between p-2 cursor-pointer text-left"
                  >
                    <div className="absolute inset-0">
                      <MobileAttachmentThumbnail blob={off.blob} fileName={off.fileName} />
                    </div>
                    <span className="relative z-10 px-1.5 py-0.5 rounded bg-[#DAF1DE] text-[#0B2B26] text-[9px] font-extrabold w-fit">
                      Offline
                    </span>
                    <span className="relative z-10 text-[10px] font-bold text-white truncate">
                      {off.tag || off.fileName}
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="text-center py-4 border-2 border-dashed border-[#235347]/25 rounded-xl bg-[#F6FAF7]">
                <Camera className="w-6 h-6 text-[#235347]/50 mx-auto mb-1" />
                <p className="text-xs font-medium text-[#235347]">
                  No photos attached yet. Tap Take Photo above.
                </p>
              </div>
            )}
          </div>

          <div className="bg-white border border-[#235347]/20 rounded-2xl p-4 space-y-2.5 shadow-2xs">
            <label className="text-xs font-extrabold uppercase tracking-wider text-[#0B2B26] block">
              Site Observations &amp; Constraints
            </label>
            <textarea
              rows={3}
              disabled={isReadOnly}
              value={formData.observations ?? ""}
              onChange={(e) => setFormData((p) => ({ ...p, observations: e.target.value }))}
              placeholder="Document site gate restrictions, hose routing distances, permits..."
              className="w-full p-2.5 bg-white border border-[#235347]/25 rounded-xl text-xs font-medium text-[#0B2B26]"
            />
            {!isReadOnly && (
              <div className="flex flex-wrap gap-1.5">
                {QUICK_OBSERVATION_CHIPS.map((txt) => {
                  const isAdded = (formData.observations || "").includes(txt);
                  return (
                    <button
                      key={txt}
                      type="button"
                      onClick={() => {
                        const cur = formData.observations || "";
                        const next = isAdded
                          ? cur.replace(txt, "").replace(/\n\n+/g, "\n").trim()
                          : cur
                          ? `${cur}\n${txt}`
                          : txt;
                        setFormData((p) => ({ ...p, observations: next }));
                      }}
                      className={`min-h-[44px] px-3 py-1.5 rounded-xl text-[11px] font-bold text-left cursor-pointer border ${
                        isAdded
                          ? "bg-[#163832] text-white border-[#163832]"
                          : "bg-[#F6FAF7] text-[#0B2B26] border-[#235347]/20"
                      }`}
                    >
                      {txt}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {completenessErrors.length > 0 && (
            <div className="bg-[#0B2B26] text-[#DAF1DE] p-3.5 rounded-2xl space-y-1">
              <h4 className="text-xs font-extrabold">Missing Requirements:</h4>
              <ul className="list-disc pl-4 text-xs space-y-0.5">
                {completenessErrors.map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
            </div>
          )}

          {!isReadOnly && (
            <div className="bg-[#DAF1DE] border border-[#235347]/25 rounded-2xl p-3 flex items-center gap-2 text-xs text-[#0B2B26] font-bold">
              <CheckCircle2 className="w-4 h-4 text-[#163832] shrink-0" />
              <span>Site survey certification ready upon submission.</span>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Sticky Submit Footer */}
      {!isReadOnly && (
        <div className="p-3.5 bg-white border-t border-[#235347]/15 safe-bottom flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onSaveDraft}
            disabled={saveDraftPending}
            className="min-h-[48px] px-4 py-3 bg-[#DAF1DE] text-[#0B2B26] font-extrabold text-xs rounded-2xl cursor-pointer"
          >
            Save Draft
          </button>
          <button
            type="button"
            onClick={onSubmit}
            disabled={submitPending}
            className="flex-1 min-h-[48px] py-3 bg-[#163832] hover:bg-[#235347] text-white font-extrabold text-xs rounded-2xl flex items-center justify-center gap-2 cursor-pointer"
          >
            <Send className="w-4 h-4" />
            <span>{submitPending ? "Submitting..." : "Submit Final Audit"}</span>
          </button>
        </div>
      )}
    </div>
  );
};
