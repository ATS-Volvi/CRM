import React, { useRef, useState } from "react";
import { X, Camera, CheckCircle2, Trash2, PenTool } from "lucide-react";

export interface CompletionPhoto {
  dataUrl: string;
  fileName: string;
  takenAt: string;
}

export interface CompletionProofPayload {
  completionNotes?: string;
  completionPhotos?: CompletionPhoto[];
  customerSignature?: string | null;
  signedByName?: string;
}

interface AppointmentCompletionModalProps {
  isOpen: boolean;
  appointmentNumber?: string | null;
  subject?: string | null;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (proof: CompletionProofPayload) => void;
}

export function AppointmentCompletionModal({
  isOpen,
  appointmentNumber,
  subject,
  isSubmitting,
  onClose,
  onSubmit,
}: AppointmentCompletionModalProps) {
  const [notes, setNotes] = useState("");
  const [signedByName, setSignedByName] = useState("");
  const [photos, setPhotos] = useState<CompletionPhoto[]>([]);
  const [hasSignature, setHasSignature] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);

  if (!isOpen) return null;

  const getPos = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const point = "touches" in e ? e.touches[0] : e;
    return {
      x: ((point.clientX - rect.left) / rect.width) * canvas.width,
      y: ((point.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const startDraw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    drawingRef.current = true;
    const { x, y } = getPos(e);
    ctx.strokeStyle = "#0B2B26";
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const moveDraw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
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
    if (canvas && ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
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

  const handleComplete = () => {
    const signatureDataUrl =
      hasSignature && canvasRef.current ? canvasRef.current.toDataURL("image/png") : null;
    onSubmit({
      completionNotes: notes.trim() || undefined,
      completionPhotos: photos.length > 0 ? photos : undefined,
      customerSignature: signatureDataUrl,
      signedByName: signedByName.trim() || undefined,
    });
  };

  const handleClose = () => {
    setNotes("");
    setSignedByName("");
    setPhotos([]);
    clearSignature();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
      <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6 space-y-5">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">Complete &amp; Check Out</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {appointmentNumber || "Service Appointment"}
              {subject ? ` — ${subject}` : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Completion Notes */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-700">
            Work Performed / Completion Notes <span className="text-slate-400 font-normal">(optional)</span>
          </label>
          <textarea
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Summarize work completed, parts replaced, or follow-up recommendations..."
            className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
          />
        </div>

        {/* Completion Photos */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-slate-700">
              Completion Photos <span className="text-slate-400 font-normal">(up to 6, optional)</span>
            </label>
            {photos.length < 6 && (
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg cursor-pointer transition-colors">
                <Camera className="w-3.5 h-3.5" />
                <span>Add Photo</span>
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
              {photos.map((photo, idx) => (
                <div key={idx} className="relative group rounded-xl overflow-hidden border border-slate-200 aspect-square bg-slate-50">
                  <img src={photo.dataUrl} alt={photo.fileName} className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() => setPhotos((prev) => prev.filter((_, i) => i !== idx))}
                    className="absolute top-1 right-1 p-1 bg-slate-900/75 text-white rounded-full opacity-90 hover:opacity-100 cursor-pointer"
                    title="Remove photo"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Customer Sign-Off */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
              <PenTool className="w-3.5 h-3.5 text-slate-500" />
              Customer Sign-Off <span className="text-slate-400 font-normal">(optional)</span>
            </label>
            {hasSignature && (
              <button
                type="button"
                onClick={clearSignature}
                className="text-[11px] font-semibold text-rose-600 hover:text-rose-700 cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
          <input
            type="text"
            value={signedByName}
            onChange={(e) => setSignedByName(e.target.value)}
            placeholder="Signed by (customer representative name)"
            className="w-full px-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
          />
          <div className="border border-dashed border-slate-300 rounded-xl bg-slate-50/70 overflow-hidden touch-none">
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
              className="w-full h-32 cursor-crosshair block"
            />
          </div>
          <p className="text-[11px] text-slate-400">Draw signature above with mouse or finger.</p>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={handleClose}
            disabled={isSubmitting}
            className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleComplete}
            disabled={isSubmitting}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-xl shadow-xs disabled:opacity-60 cursor-pointer transition-colors"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{isSubmitting ? "Completing..." : "Complete & Check Out"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
