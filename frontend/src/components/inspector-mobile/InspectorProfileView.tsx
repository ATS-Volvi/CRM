import React from "react";
import { LogOut, Monitor, ShieldCheck, MapPin, Camera, Trash2, RefreshCw } from "lucide-react";
import { Link } from "react-router-dom";
import { InspectorPermissionStatus } from "../../lib/nativeBridge";
import { MiniGlobe } from "./MiniGlobe";

interface InspectorProfileViewProps {
  user?: { name?: string; email?: string; role?: string } | null;
  baseName: string;
  baseCoords?: { lat: number; lng: number } | null;
  permissionStatus?: InspectorPermissionStatus;
  onReviewPermissions?: () => void;
  inspectorOnlyMode: boolean;
  onSwitchToDesktop: () => void;
  onSignOut: () => void;
}

const APP_VERSION_LABEL = "v1.0.4 (Build 5)";

function formatPermLabel(state?: "granted" | "denied" | "prompt"): { text: string; tone: string } {
  if (state === "granted") return { text: "Allowed", tone: "text-[#163832]" };
  if (state === "denied") return { text: "Blocked", tone: "text-red-700" };
  return { text: "Needed", tone: "text-amber-700" };
}

export const InspectorProfileView: React.FC<InspectorProfileViewProps> = ({
  user,
  baseName,
  baseCoords,
  permissionStatus,
  onReviewPermissions,
  inspectorOnlyMode,
  onSwitchToDesktop,
  onSignOut,
}) => {
  const gpsMeta = formatPermLabel(permissionStatus?.location);
  const camMeta = formatPermLabel(permissionStatus?.camera);
  return (
    <main className="flex-1 overflow-y-auto px-4 py-5 space-y-4 bg-[#F6FAF7]">
      <div className="bg-white border border-[#235347]/20 rounded-3xl overflow-hidden shadow-xs">
        <div className="relative h-40 w-full bg-[#040A18]">
          <MiniGlobe
            targetLon={baseCoords?.lng ?? 45.08}
            targetLat={baseCoords?.lat ?? 23.89}
            label={baseName}
            radiusScale={0.4}
          />
          <span className="absolute top-3 right-3 px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-white/95 text-[#163832] shadow-sm">
            Active On Duty
          </span>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-[#163832] flex items-center justify-center text-white font-extrabold text-lg shrink-0">
              {user?.name?.slice(0, 2).toUpperCase() || "FI"}
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-extrabold text-[#0B2B26] truncate">
                {user?.name || "Field Inspector"}
              </h2>
              <p className="text-xs font-medium text-[#235347] truncate">{user?.email}</p>
              <span className="inline-block mt-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-[#DAF1DE] text-[#163832]">
                Field Site Inspector
              </span>
            </div>
          </div>

          <div className="pt-3 border-t border-[#235347]/15 grid grid-cols-2 gap-2.5 text-xs">
            <div className="bg-[#F6FAF7] p-3 rounded-2xl border border-[#235347]/10">
              <span className="text-[10px] uppercase font-bold text-[#235347] block">Status</span>
              <span className="font-extrabold text-[#163832] block mt-0.5">Active On Duty</span>
            </div>
            <div className="bg-[#F6FAF7] p-3 rounded-2xl border border-[#235347]/10">
              <span className="text-[10px] uppercase font-bold text-[#235347] block">Base Depot</span>
              <span className="font-extrabold text-[#0B2B26] block mt-0.5 truncate">{baseName}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white border border-[#235347]/20 rounded-3xl p-4 shadow-xs space-y-2 text-xs">
        <div className="flex items-center justify-between px-1">
          <h3 className="font-extrabold text-[#0B2B26] uppercase tracking-wider text-[11px]">
            Device Permissions
          </h3>
          {onReviewPermissions && (
            <button
              type="button"
              onClick={onReviewPermissions}
              className="min-h-[36px] px-2.5 py-1 rounded-xl bg-[#DAF1DE] hover:bg-[#DAF1DE]/80 text-[#163832] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Review</span>
            </button>
          )}
        </div>
        <div className="flex items-center justify-between p-3 rounded-2xl bg-[#F6FAF7]">
          <span className="font-bold text-[#235347] inline-flex items-center gap-2">
            <MapPin className="w-3.5 h-3.5 text-[#163832]" />
            <span>GPS Location</span>
          </span>
          <span className={`font-mono font-extrabold ${gpsMeta.tone}`}>{gpsMeta.text}</span>
        </div>
        <div className="flex items-center justify-between p-3 rounded-2xl bg-[#F6FAF7]">
          <span className="font-bold text-[#235347] inline-flex items-center gap-2">
            <Camera className="w-3.5 h-3.5 text-[#163832]" />
            <span>Camera &amp; Photos</span>
          </span>
          <span className={`font-mono font-extrabold ${camMeta.tone}`}>{camMeta.text}</span>
        </div>
      </div>

      <div className="bg-white border border-[#235347]/20 rounded-3xl p-4 shadow-xs space-y-2 text-xs">
        <h3 className="font-extrabold text-[#0B2B26] uppercase tracking-wider text-[11px] px-1">
          Offline Field Capabilities
        </h3>
        <div className="flex items-center justify-between p-3 rounded-2xl bg-[#F6FAF7]">
          <span className="font-bold text-[#235347]">Local Inspection Drafts</span>
          <span className="font-mono font-extrabold text-[#163832]">Ready</span>
        </div>
        <div className="flex items-center justify-between p-3 rounded-2xl bg-[#F6FAF7]">
          <span className="font-bold text-[#235347]">Camera Hardware Access</span>
          <span className={`font-mono font-extrabold ${permissionStatus?.camera === "granted" ? "text-[#163832]" : "text-amber-700"}`}>
            {permissionStatus?.camera === "granted" ? "Enabled" : permissionStatus?.camera === "denied" ? "Blocked" : "Needed"}
          </span>
        </div>
        <div className="flex items-center justify-between p-3 rounded-2xl bg-[#F6FAF7]">
          <span className="font-bold text-[#235347]">GPS Stamping</span>
          <span className={`font-mono font-extrabold ${permissionStatus?.location === "granted" ? "text-[#163832]" : "text-red-700"}`}>
            {permissionStatus?.location === "granted" ? "Active" : permissionStatus?.location === "denied" ? "Paused (Blocked)" : "Pending"}
          </span>
        </div>
      </div>

      {!inspectorOnlyMode && (
        <button
          type="button"
          onClick={onSwitchToDesktop}
          className="w-full min-h-[48px] py-3 bg-[#DAF1DE] hover:bg-[#DAF1DE]/80 text-[#0B2B26] text-xs font-extrabold rounded-2xl flex items-center justify-center gap-2 cursor-pointer transition-colors"
        >
          <Monitor className="w-4 h-4 text-[#163832]" />
          <span>Switch to Desktop CRM Workspace</span>
        </button>
      )}

      <Link
        to="/privacy"
        className="w-full min-h-[44px] py-2.5 px-4 bg-white border border-[#235347]/20 hover:bg-[#DAF1DE]/40 text-[#235347] text-xs font-bold rounded-2xl flex items-center justify-center gap-2 transition-colors"
      >
        <ShieldCheck className="w-4 h-4 text-[#163832]" />
        <span>Privacy Policy</span>
      </Link>

      <Link
        to="/privacy"
        className="w-full min-h-[44px] py-2.5 px-4 bg-white border border-[#235347]/20 hover:bg-[#DAF1DE]/40 text-[#235347] text-xs font-bold rounded-2xl flex items-center justify-center gap-2 transition-colors"
      >
        <Trash2 className="w-4 h-4 text-[#163832]" />
        <span>Account &amp; Data Deletion Request</span>
      </Link>

      <button
        type="button"
        onClick={onSignOut}
        className="w-full min-h-[48px] py-3 bg-white hover:bg-[#F6FAF7] border-2 border-[#163832] text-[#0B2B26] text-xs font-extrabold rounded-2xl flex items-center justify-center gap-2 cursor-pointer transition-colors"
      >
        <LogOut className="w-4 h-4 text-[#163832]" />
        <span>Sign Out</span>
      </button>

      <p className="text-center text-[11px] font-semibold text-[#235347]/70 pb-2">
        Nexus Inspect · {APP_VERSION_LABEL}
      </p>
    </main>
  );
};
