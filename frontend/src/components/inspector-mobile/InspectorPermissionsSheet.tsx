import React from "react";
import { Camera, CheckCircle2, MapPin, ShieldCheck, XCircle, Loader2 } from "lucide-react";
import { InspectorPermissionStatus } from "../../lib/nativeBridge";

interface InspectorPermissionsSheetProps {
  status: InspectorPermissionStatus;
  isRequesting: boolean;
  onAllowAll: () => void;
  onSkip: () => void;
}

const Badge: React.FC<{ state: "granted" | "denied" | "prompt" }> = ({ state }) => {
  if (state === "granted") {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#DAF1DE] text-[#163832] text-[10px] font-extrabold shrink-0">
        <CheckCircle2 className="w-3.5 h-3.5" />
        Allowed
      </span>
    );
  }
  if (state === "denied") {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#0B2B26] text-white text-[10px] font-extrabold shrink-0">
        <XCircle className="w-3.5 h-3.5" />
        Blocked
      </span>
    );
  }
  return (
    <span className="px-2.5 py-1 rounded-full bg-[#F6FAF7] border border-[#235347]/20 text-[#235347] text-[10px] font-bold shrink-0">
      Needed
    </span>
  );
};

export const InspectorPermissionsSheet: React.FC<InspectorPermissionsSheetProps> = ({
  status,
  isRequesting,
  onAllowAll,
  onSkip,
}) => {
  return (
    <div className="absolute inset-0 z-[1400] bg-[#0B2B26]/65 backdrop-blur-xs flex items-end justify-center p-3">
      <div className="w-full bg-white rounded-[28px] p-5 shadow-2xl border border-[#235347]/15 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#163832] text-[#DAF1DE] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-extrabold text-[#0B2B26] tracking-tight">
              Enable Field Permissions
            </h2>
            <p className="text-xs font-medium text-[#235347] leading-relaxed mt-0.5">
              Allow access once so your live map, GPS stamps, and site photo uploads work smoothly.
            </p>
          </div>
        </div>

        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-[#F6FAF7] border border-[#235347]/15">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#DAF1DE] text-[#163832] flex items-center justify-center shrink-0">
                <MapPin className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-[#0B2B26]">GPS Location</p>
                <p className="text-[11px] font-medium text-[#235347] truncate">
                  Live map pin, routes &amp; site check-ins
                </p>
              </div>
            </div>
            <Badge state={status.location} />
          </div>

          <div className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-[#F6FAF7] border border-[#235347]/15">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#DAF1DE] text-[#163832] flex items-center justify-center shrink-0">
                <Camera className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-[#0B2B26]">Camera &amp; Photos</p>
                <p className="text-[11px] font-medium text-[#235347] truncate">
                  Inspection evidence &amp; site photos
                </p>
              </div>
            </div>
            <Badge state={status.camera} />
          </div>
        </div>

        <div className="space-y-2 pt-1">
          <button
            type="button"
            onClick={onAllowAll}
            disabled={isRequesting}
            className="w-full min-h-[48px] px-4 py-3 rounded-2xl bg-[#163832] hover:bg-[#235347] text-white text-sm font-bold flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer disabled:opacity-60"
          >
            {isRequesting && <Loader2 className="w-4 h-4 animate-spin text-[#DAF1DE]" />}
            <span>{isRequesting ? "Requesting access..." : "Allow Permissions"}</span>
          </button>

          <button
            type="button"
            onClick={onSkip}
            disabled={isRequesting}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-2xl bg-white hover:bg-[#F6FAF7] text-[#235347] text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
          >
            Not now
          </button>
        </div>
      </div>
    </div>
  );
};
