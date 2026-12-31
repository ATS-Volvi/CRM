import React, { useRef, useState } from "react";
import {
  X,
  MapPin,
  Phone,
  Navigation,
  Calendar,
  LogIn,
  Camera,
  Trash2,
  PenTool,
  CheckCircle2,
  AlertTriangle,
  PauseCircle,
  Send,
} from "lucide-react";
import type { CompletionPhoto, CompletionProofPayload } from "../AppointmentCompletionModal";

export interface CockpitWorkOrder {
  id: string;
  workOrderNumber: string;
  subject: string;
  description?: string | null;
  status: string;
  priority: string;
  street?: string | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
  primaryPhone?: string | null;
  account?: { id: string; name: string; phone?: string | null } | null;
}

export interface CockpitAppointment {
  id: string;
  appointmentNumber?: string;
  subject?: string;
  description?: string | null;
  status: string;
  statusReason?: string | null;
  scheduledStartTime?: string | null;
  scheduledEndTime?: string | null;
  checkedInAt?: string | null;
  checkedOutAt?: string | null;
  checkInLat?: number | null;
  checkInLng?: number | null;
  checkOutLat?: number | null;
  checkOutLng?: number | null;
  completionNotes?: string | null;
  completionPhotos?: CompletionPhoto[] | null;
  customerSignature?: string | null;
  signedByName?: string | null;
}

interface TechnicianJobCockpitProps {
  workOrder: CockpitWorkOrder;
  appointment: CockpitAppointment;
  isSubmitting: boolean;
  onClose: () => void;
  onCheckIn: () => void;
  onComplete: (proof: CompletionProofPayload) => void;
  onUpdateStatus: (status: "On Hold" | "Cannot Complete", reason: string) => void;
}

const HOLD_REASONS = [
  "Gate locked / no site access",
  "Client representative absent",
  "Spare parts required",
  "Unsafe site condition",
  "Client requested reschedule",
];

export const TechnicianJobCockpit: React.FC<TechnicianJobCockpitProps> = ({
  workOrder,
  appointment,
  isSubmitting,
  onClose,
  onCheckIn,
  onComplete,
  onUpdateStatus,
}) => {
  const [section, setSection] = useState<"arrival" | "issues" | "proof">("arrival");
  const [issueReason, setIssueReason] = useState(appointment.statusReason || "");
  const [notes, setNotes] = useState(appointment.completionNotes || "");
  const [signedByName, setSignedByName] = useState(appointment.signedByName || "");
  const [photos, setPhotos] = useState<CompletionPhoto[]>(
    Array.isArray(appointment.completionPhotos) ? appointment.completionPhotos : []
  );
  const [hasSignature, setHasSignature] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);

  const isDone = Boolean(appointment.checkedOutAt) || appointment.status === "Completed";
  const isCheckedIn = Boolean(appointment.checkedInAt);
  const fullAddress = [workOrder.street, workOrder.city, workOrder.state, workOrder.country]
    .filter(Boolean)
    .join(", ");
  const phone = workOrder.primaryPhone || workOrder.account?.phone || "";
  const mapsUrl = fullAddress
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(fullAddress)}`
    : null;

  const getPos = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const pt = "touches" in e ? e.touches[0] : e;
    return {
      x: ((pt.clientX - rect.left) / rect.width) * canvas.width,
      y: ((pt.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const startDraw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (isDone) return;
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    drawingRef.current = true;
    const { x, y } = getPos(e);
    ctx.strokeStyle = "#0B2B26";
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const moveDraw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || isDone) return;
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    if ("touches" in e) e.preventDefault();
    const { x, y } = getPos(e);
    ctx.lineTo(x, y);
    ctx.stroke();
    setHasSignature(true);
  };

  const endDraw = () => {
    drawingRef.current = false;
  };

  const clearSignature = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (canvas && ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasSignature(false);
  };

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, Math.max(0, 6 - photos.length));
    files.forEach((file) => {
      if (!file.type.startsWith("image/")) return;
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") {
          setPhotos((prev) => [
            ...prev.slice(0, 5),
            {
              dataUrl: reader.result as string,
              fileName: file.name || "photo.jpg",
              takenAt: new Date().toISOString(),
            },
          ]);
        }
      };
      reader.readAsDataURL(file);
    });
    e.target.value = "";
  };

  const handleFinish = () => {
    const sig = hasSignature && canvasRef.current ? canvasRef.current.toDataURL("image/png") : undefined;
    onComplete({
      completionNotes: notes.trim() || undefined,
      completionPhotos: photos.length > 0 ? photos : undefined,
      customerSignature: sig,
      signedByName: signedByName.trim() || undefined,
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#F6FAF7] flex flex-col">
      {/* Header */}
      <header className="bg-white border-b border-[#235347]/15 px-3 pt-3 pb-2.5 safe-top shrink-0">
        <div className="flex items-center gap-2 pb-2">
          <button
            type="button"
            onClick={onClose}
            className="min-w-[42px] min-h-[42px] rounded-xl text-[#0B2B26] hover:bg-[#DAF1DE] flex items-center justify-center cursor-pointer shrink-0"
            aria-label="Close job"
          >
            <X className="w-5 h-5" />
          </button>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-nowrap">
              <span className="font-mono text-xs font-extrabold text-[#163832] whitespace-nowrap">
                {workOrder.workOrderNumber}
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#DAF1DE] text-[#0B2B26] whitespace-nowrap shrink-0">
                {isDone ? "Completed" : appointment.status}
              </span>
            </div>
            <p className="text-[11px] font-semibold text-[#235347] truncate">{workOrder.subject}</p>
          </div>
        </div>

        {/* 3-Step Jump Pills */}
        <div className="grid grid-cols-3 gap-1.5">
          {[
            { id: "arrival" as const, num: "01", label: "Arrival" },
            { id: "issues" as const, num: "02", label: "Issues" },
            { id: "proof" as const, num: "03", label: "Proof" },
          ].map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSection(s.id)}
              className={`min-h-[38px] px-2 py-1.5 rounded-xl text-[11px] font-extrabold transition-colors whitespace-nowrap cursor-pointer ${
                section === s.id
                  ? "bg-[#163832] text-white"
                  : "bg-[#F6FAF7] text-[#235347] border border-[#235347]/15"
              }`}
            >
              {s.num} {s.label}
            </button>
          ))}
        </div>
      </header>

      {/* Body */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {section === "arrival" && (
          <div className="space-y-3">
            <div className="bg-white border border-[#235347]/20 rounded-2xl p-4 space-y-3">
              <div className="text-xs font-extrabold text-[#0B2B26] uppercase tracking-wider">
                Job Details &amp; Site Contact
              </div>
              {appointment.scheduledStartTime && (
                <div className="flex items-center gap-2 text-xs text-[#235347] font-semibold">
                  <Calendar className="w-4 h-4 text-[#163832]" />
                  <span>
                    {new Date(appointment.scheduledStartTime).toLocaleString([], {
                      weekday: "short",
                      day: "numeric",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </div>
              )}
              {fullAddress && (
                <div className="flex items-start gap-2 text-xs text-slate-700">
                  <MapPin className="w-4 h-4 text-[#163832] shrink-0 mt-0.5" />
                  <span>{fullAddress}</span>
                </div>
              )}
              {workOrder.account?.name && (
                <div className="text-xs font-semibold text-slate-600">
                  Client: <span className="text-[#0B2B26]">{workOrder.account.name}</span>
                </div>
              )}
              {(workOrder.description || appointment.description) && (
                <p className="text-xs text-slate-600 bg-[#F6FAF7] rounded-xl p-3">
                  {appointment.description || workOrder.description}
                </p>
              )}

              <div className="flex items-center gap-2 pt-1">
                {mapsUrl && (
                  <a
                    href={mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 min-h-[44px] px-3 py-2 rounded-xl bg-[#DAF1DE] text-[#0B2B26] text-xs font-extrabold flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    <Navigation className="w-4 h-4" />
                    <span>Navigate</span>
                  </a>
                )}
                {phone && (
                  <a
                    href={`tel:${phone}`}
                    className="flex-1 min-h-[44px] px-3 py-2 rounded-xl bg-white border border-[#235347]/25 text-[#0B2B26] text-xs font-extrabold flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    <Phone className="w-4 h-4" />
                    <span>Call Client</span>
                  </a>
                )}
              </div>
            </div>

            <div className="bg-white border border-[#235347]/20 rounded-2xl p-4 space-y-2.5 text-xs">
              <div className="text-xs font-extrabold text-[#0B2B26] uppercase tracking-wider">
                Arrival &amp; Completion Stamps
              </div>
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-[#F6FAF7]">
                <span className="font-bold text-[#235347]">Entered Site</span>
                <span className="font-mono font-bold text-[#0B2B26]">
                  {appointment.checkedInAt
                    ? new Date(appointment.checkedInAt).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })
                    : "Not yet"}
                </span>
              </div>
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-[#F6FAF7]">
                <span className="font-bold text-[#235347]">Completed</span>
                <span className="font-mono font-bold text-[#0B2B26]">
                  {appointment.checkedOutAt
                    ? new Date(appointment.checkedOutAt).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })
                    : "Not yet"}
                </span>
              </div>
              {appointment.checkInLat != null && (
                <p className="text-[11px] font-mono text-emerald-700">
                  Check-In GPS: {Number(appointment.checkInLat).toFixed(4)}, {Number(appointment.checkInLng).toFixed(4)}
                </p>
              )}
            </div>
          </div>
        )}

        {section === "issues" && (
          <div className="bg-white border border-[#235347]/20 rounded-2xl p-4 space-y-3">
            <div className="text-xs font-extrabold text-[#0B2B26] uppercase tracking-wider flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              <span>Report Access Issue / Hold</span>
            </div>
            <p className="text-xs text-slate-600">
              Can&apos;t start or finish this visit? Pick a reason so dispatch gets updated immediately.
            </p>
            <div className="flex flex-wrap gap-1.5">
              {HOLD_REASONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  disabled={isDone}
                  onClick={() => setIssueReason(r)}
                  className={`px-3 py-1.5 rounded-full text-[11px] font-bold border cursor-pointer ${
                    issueReason === r
                      ? "bg-amber-600 text-white border-amber-600"
                      : "bg-[#F6FAF7] text-[#235347] border-[#235347]/20"
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
            <textarea
              rows={3}
              disabled={isDone}
              value={issueReason}
              onChange={(e) => setIssueReason(e.target.value)}
              placeholder="Add details for dispatch (e.g. Gate 4 guard asked for updated permit)..."
              className="w-full px-3.5 py-2.5 text-xs bg-[#F6FAF7] border border-[#235347]/20 rounded-xl focus:bg-white focus:outline-none"
            />
            {!isDone && (
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  disabled={isSubmitting || !issueReason.trim()}
                  onClick={() => onUpdateStatus("On Hold", issueReason.trim())}
                  className="min-h-[44px] py-2 px-3 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <PauseCircle className="w-4 h-4" />
                  <span>Mark On Hold</span>
                </button>
                <button
                  type="button"
                  disabled={isSubmitting || !issueReason.trim()}
                  onClick={() => onUpdateStatus("Cannot Complete", issueReason.trim())}
                  className="min-h-[44px] py-2 px-3 rounded-xl bg-rose-100 hover:bg-rose-200 text-rose-800 text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <AlertTriangle className="w-4 h-4" />
                  <span>Cannot Complete</span>
                </button>
              </div>
            )}
          </div>
        )}

        {section === "proof" && (
          <div className="bg-white border border-[#235347]/20 rounded-2xl p-4 space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-extrabold text-[#0B2B26]">Work Performed / Notes</label>
              <textarea
                rows={3}
                disabled={isDone}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Describe work completed, parts used, or follow-up needed..."
                className="w-full px-3.5 py-2.5 text-xs bg-[#F6FAF7] border border-[#235347]/20 rounded-xl focus:bg-white focus:outline-none"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-extrabold text-[#0B2B26]">
                  Photos ({photos.length}/6)
                </label>
                {!isDone && photos.length < 6 && (
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#DAF1DE] text-[#0B2B26] rounded-xl text-xs font-bold cursor-pointer">
                    <Camera className="w-3.5 h-3.5" />
                    <span>Take / Add Photo</span>
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      multiple
                      className="hidden"
                      onChange={handlePhotoChange}
                    />
                  </label>
                )}
              </div>
              {photos.length > 0 && (
                <div className="grid grid-cols-3 gap-2">
                  {photos.map((p, idx) => (
                    <div
                      key={idx}
                      className="relative aspect-square rounded-xl overflow-hidden border border-slate-200"
                    >
                      <img src={p.dataUrl} alt={p.fileName} className="w-full h-full object-cover" />
                      {!isDone && (
                        <button
                          type="button"
                          onClick={() => setPhotos((prev) => prev.filter((_, i) => i !== idx))}
                          className="absolute top-1 right-1 p-1 rounded-full bg-slate-900/75 text-white cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-extrabold text-[#0B2B26] inline-flex items-center gap-1.5">
                  <PenTool className="w-3.5 h-3.5 text-[#163832]" />
                  <span>Customer Sign-Off</span>
                </label>
                {!isDone && hasSignature && (
                  <button
                    type="button"
                    onClick={clearSignature}
                    className="text-[11px] font-bold text-rose-600 cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
              <input
                type="text"
                disabled={isDone}
                value={signedByName}
                onChange={(e) => setSignedByName(e.target.value)}
                placeholder="Customer representative name"
                className="w-full px-3.5 py-2 text-xs bg-[#F6FAF7] border border-[#235347]/20 rounded-xl focus:bg-white focus:outline-none"
              />
              {isDone && appointment.customerSignature ? (
                <img
                  src={appointment.customerSignature}
                  alt="Customer signature"
                  className="h-24 w-full object-contain bg-[#F6FAF7] rounded-xl border border-[#235347]/20 p-2"
                />
              ) : (
                <div className="border border-dashed border-[#235347]/35 rounded-xl bg-[#F6FAF7] overflow-hidden touch-none">
                  <canvas
                    ref={canvasRef}
                    width={480}
                    height={140}
                    onMouseDown={startDraw}
                    onMouseMove={moveDraw}
                    onMouseUp={endDraw}
                    onMouseLeave={endDraw}
                    onTouchStart={startDraw}
                    onTouchMove={moveDraw}
                    onTouchEnd={endDraw}
                    className="w-full h-32 block cursor-crosshair"
                  />
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Sticky Footer */}
      <footer className="p-3.5 bg-white border-t border-[#235347]/15 safe-bottom shrink-0 flex items-center gap-2.5">
        {isDone ? (
          <div className="w-full min-h-[48px] py-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-extrabold rounded-2xl flex items-center justify-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            <span>Job Completed &amp; Verified</span>
          </div>
        ) : !isCheckedIn ? (
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => {
              onCheckIn();
              setSection("proof");
            }}
            className="w-full min-h-[48px] py-3 bg-[#163832] hover:bg-[#235347] text-white text-xs font-extrabold rounded-2xl flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            <LogIn className="w-4 h-4" />
            <span>{isSubmitting ? "Checking In..." : "Check In On Site"}</span>
          </button>
        ) : (
          <button
            type="button"
            disabled={isSubmitting}
            onClick={handleFinish}
            className="w-full min-h-[48px] py-3 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold rounded-2xl flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            <Send className="w-4 h-4" />
            <span>{isSubmitting ? "Saving..." : "Complete & Check Out"}</span>
          </button>
        )}
      </footer>
    </div>
  );
};
