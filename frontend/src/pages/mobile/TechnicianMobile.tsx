import React, { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Wrench,
  MapPin,
  Phone,
  Clock,
  Navigation,
  LogIn,
  LogOut,
  CheckCircle2,
  RefreshCw,
  Calendar,
  AlertCircle,
  Power,
  Monitor,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { apiClient } from "../../lib/apiClient";
import { useAuth } from "../../context/AuthContext";
import { isInspectorAppMode } from "../../lib/appConfig";
import {
  AppointmentCompletionModal,
  CompletionProofPayload,
} from "../../components/AppointmentCompletionModal";

interface TechAppointment {
  id: string;
  appointmentNumber?: string;
  subject?: string;
  status: string;
  scheduledStartTime?: string | null;
  scheduledEndTime?: string | null;
  checkedInAt?: string | null;
  checkedOutAt?: string | null;
  actualDuration?: number | null;
  completionNotes?: string | null;
  completionPhotos?: Array<{ dataUrl: string; fileName: string; takenAt: string }> | null;
  customerSignature?: string | null;
  signedByName?: string | null;
}

interface TechWorkOrder {
  id: string;
  workOrderNumber: string;
  workOrderType?: string;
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
  serviceAppointments?: TechAppointment[];
}

function captureQuickGps(): Promise<{ lat: number; lng: number } | null> {
  return new Promise((resolve) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      return resolve(null);
    }
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 4000, maximumAge: 60000 }
    );
  });
}

export default function TechnicianMobile() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const inspectorOnlyMode = isInspectorAppMode();

  const [tab, setTab] = useState<"active" | "completed">("active");
  const [completionTarget, setCompletionTarget] = useState<{
    workOrderId: string;
    appointment: TechAppointment;
  } | null>(null);
  const [toast, setToast] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  const showToast = (type: "ok" | "err", msg: string) => {
    setToast({ type, msg });
    window.setTimeout(() => setToast(null), 3500);
  };

  const { data: workOrders = [], isLoading, isFetching, refetch } = useQuery({
    queryKey: ["technician-mobile-jobs"],
    queryFn: async () => {
      const res = await apiClient.get<TechWorkOrder[]>("/api/v1/work-orders");
      return Array.isArray(res) ? res : [];
    },
  });

  const checkInMutation = useMutation({
    mutationFn: async ({ workOrderId, appointmentId }: { workOrderId: string; appointmentId: string }) => {
      const gps = await captureQuickGps();
      return apiClient.put(`/api/v1/work-orders/${workOrderId}/appointments/${appointmentId}`, {
        action: "check-in",
        ...(gps ? { checkInLat: gps.lat, checkInLng: gps.lng } : {}),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["technician-mobile-jobs"] });
      showToast("ok", "Checked in — job is now In Progress.");
    },
    onError: (err: any) => showToast("err", err?.message || "Failed to check in."),
  });

  const checkOutMutation = useMutation({
    mutationFn: async ({
      workOrderId,
      appointmentId,
      proof,
    }: {
      workOrderId: string;
      appointmentId: string;
      proof?: CompletionProofPayload;
    }) => {
      const gps = await captureQuickGps();
      return apiClient.put(`/api/v1/work-orders/${workOrderId}/appointments/${appointmentId}`, {
        action: "check-out",
        ...(gps ? { checkOutLat: gps.lat, checkOutLng: gps.lng } : {}),
        ...(proof || {}),
      });
    },
    onSuccess: () => {
      setCompletionTarget(null);
      queryClient.invalidateQueries({ queryKey: ["technician-mobile-jobs"] });
      showToast("ok", "Job completed and saved!");
    },
    onError: (err: any) => showToast("err", err?.message || "Failed to complete job."),
  });

  const jobs = useMemo(() => {
    const items: Array<{ wo: TechWorkOrder; sa: TechAppointment }> = [];
    for (const wo of workOrders) {
      for (const sa of wo.serviceAppointments || []) {
        const isDone = Boolean(sa.checkedOutAt) || sa.status === "Completed" || sa.status === "Canceled";
        if ((tab === "active" && !isDone) || (tab === "completed" && isDone)) {
          items.push({ wo, sa });
        }
      }
    }
    return items;
  }, [workOrders, tab]);

  const activeCount = useMemo(
    () =>
      workOrders.reduce(
        (sum, wo) =>
          sum +
          (wo.serviceAppointments || []).filter(
            (sa) => !sa.checkedOutAt && sa.status !== "Completed" && sa.status !== "Canceled"
          ).length,
        0
      ),
    [workOrders]
  );

  const doneCount = useMemo(
    () =>
      workOrders.reduce(
        (sum, wo) =>
          sum +
          (wo.serviceAppointments || []).filter(
            (sa) => Boolean(sa.checkedOutAt) || sa.status === "Completed"
          ).length,
        0
      ),
    [workOrders]
  );

  const handleSignOut = () => {
    logout();
    navigate("/login");
  };

  return (
    <div className="min-h-dvh w-full bg-[#F6FAF7] flex flex-col">
      {/* Header */}
      <header className="bg-[#0B2B26] text-white px-4 pt-5 pb-4 safe-top sticky top-0 z-30 shadow-sm">
        <div className="flex items-center justify-between gap-2 max-w-lg mx-auto w-full">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#235347] flex items-center justify-center shrink-0">
              <Wrench className="w-5 h-5 text-[#DAF1DE]" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base font-extrabold tracking-tight truncate">My Field Jobs</h1>
              <p className="text-[11px] text-[#DAF1DE]/80 truncate">{user?.name || "Technician"}</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => refetch()}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              title="Refresh jobs"
            >
              <RefreshCw className={`w-4 h-4 ${isFetching ? "animate-spin" : ""}`} />
            </button>
            {!inspectorOnlyMode && (
              <button
                type="button"
                onClick={() => navigate("/work-orders")}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                title="Desktop view"
              >
                <Monitor className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={handleSignOut}
              className="p-2 rounded-xl bg-white/10 hover:bg-rose-500/80 text-white cursor-pointer"
              title="Sign out"
            >
              <Power className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Filter Pills */}
        <div className="grid grid-cols-2 gap-2 mt-3.5 max-w-lg mx-auto w-full">
          <button
            type="button"
            onClick={() => setTab("active")}
            className={`py-2 px-3 rounded-xl text-xs font-extrabold transition-colors whitespace-nowrap cursor-pointer ${
              tab === "active"
                ? "bg-[#DAF1DE] text-[#0B2B26]"
                : "bg-white/10 text-white/85 hover:bg-white/15"
            }`}
          >
            To Do ({activeCount})
          </button>
          <button
            type="button"
            onClick={() => setTab("completed")}
            className={`py-2 px-3 rounded-xl text-xs font-extrabold transition-colors whitespace-nowrap cursor-pointer ${
              tab === "completed"
                ? "bg-[#DAF1DE] text-[#0B2B26]"
                : "bg-white/10 text-white/85 hover:bg-white/15"
            }`}
          >
            Completed ({doneCount})
          </button>
        </div>
      </header>

      {/* Toast */}
      {toast && (
        <div
          className={`mx-4 mt-3 max-w-lg self-center w-[calc(100%-2rem)] px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 shadow-sm ${
            toast.type === "ok"
              ? "bg-emerald-600 text-white"
              : "bg-rose-600 text-white"
          }`}
        >
          {toast.type === "ok" ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{toast.msg}</span>
        </div>
      )}

      {/* Job Cards */}
      <main className="flex-1 w-full max-w-lg mx-auto px-4 py-4 space-y-3 pb-10">
        {isLoading ? (
          <div className="py-16 text-center text-xs text-slate-500">
            <Clock className="w-5 h-5 animate-spin mx-auto mb-2 text-[#235347]" />
            Loading your jobs...
          </div>
        ) : jobs.length === 0 ? (
          <div className="bg-white border border-[#235347]/15 rounded-3xl p-8 text-center space-y-2 shadow-xs">
            <Wrench className="w-8 h-8 mx-auto text-slate-300" />
            <p className="text-sm font-bold text-slate-800">
              {tab === "active" ? "No active jobs assigned" : "No completed jobs yet"}
            </p>
            <p className="text-xs text-slate-500">
              {tab === "active"
                ? "When dispatch assigns a work order to you, it will appear here."
                : "Completed visits with notes, photos, and sign-off will show here."}
            </p>
          </div>
        ) : (
          jobs.map(({ wo, sa }) => {
            const addressParts = [wo.street, wo.city, wo.state, wo.country].filter(Boolean);
            const fullAddress = addressParts.join(", ");
            const phone = wo.primaryPhone || wo.account?.phone || "";
            const mapsUrl = fullAddress
              ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(fullAddress)}`
              : null;
            const isCheckedIn = Boolean(sa.checkedInAt);
            const isDone = Boolean(sa.checkedOutAt) || sa.status === "Completed";
            const startStr = sa.scheduledStartTime
              ? new Date(sa.scheduledStartTime).toLocaleString([], {
                  day: "numeric",
                  month: "short",
                  hour: "2-digit",
                  minute: "2-digit",
                })
              : null;

            return (
              <div
                key={sa.id}
                className="bg-white border border-[#235347]/20 rounded-3xl p-4 space-y-3 shadow-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-mono text-[11px] font-extrabold text-[#163832] whitespace-nowrap">
                        {wo.workOrderNumber}
                      </span>
                      <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#DAF1DE] text-[#0B2B26] whitespace-nowrap">
                        {sa.appointmentNumber || "Visit"}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap ${
                          wo.priority === "Critical" || wo.priority === "High"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {wo.priority}
                      </span>
                    </div>
                    <h2 className="text-sm font-extrabold text-[#0B2B26] mt-1 leading-snug">
                      {wo.subject}
                    </h2>
                    {sa.subject && sa.subject !== wo.subject && (
                      <p className="text-xs font-semibold text-[#235347] mt-0.5">{sa.subject}</p>
                    )}
                  </div>
                  <span
                    className={`text-[10px] font-extrabold px-2.5 py-1 rounded-full whitespace-nowrap shrink-0 ${
                      isDone
                        ? "bg-emerald-100 text-emerald-800"
                        : isCheckedIn
                        ? "bg-blue-100 text-blue-800"
                        : "bg-slate-100 text-slate-700"
                    }`}
                  >
                    {isDone ? "Completed" : sa.status}
                  </span>
                </div>

                {wo.description && (
                  <p className="text-xs text-slate-600 bg-[#F6FAF7] rounded-2xl px-3 py-2">
                    {wo.description}
                  </p>
                )}

                <div className="space-y-1.5 text-xs text-slate-700">
                  {startStr && (
                    <div className="flex items-center gap-2">
                      <Calendar className="w-3.5 h-3.5 text-[#163832] shrink-0" />
                      <span className="font-semibold">{startStr}</span>
                    </div>
                  )}
                  {fullAddress && (
                    <div className="flex items-start gap-2">
                      <MapPin className="w-3.5 h-3.5 text-[#163832] shrink-0 mt-0.5" />
                      <span>{fullAddress}</span>
                    </div>
                  )}
                  {wo.account?.name && (
                    <div className="text-[11px] font-semibold text-slate-500 pl-5.5">
                      Client: {wo.account.name}
                    </div>
                  )}
                </div>

                {/* Quick Call / Navigate Row */}
                {(mapsUrl || phone) && (
                  <div className="flex items-center gap-2">
                    {mapsUrl && (
                      <a
                        href={mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 min-h-[42px] px-3 py-2 rounded-xl bg-[#DAF1DE] hover:bg-[#DAF1DE]/80 text-[#0B2B26] text-xs font-extrabold flex items-center justify-center gap-1.5 whitespace-nowrap"
                      >
                        <Navigation className="w-3.5 h-3.5 shrink-0" />
                        <span>Navigate</span>
                      </a>
                    )}
                    {phone && (
                      <a
                        href={`tel:${phone}`}
                        className="flex-1 min-h-[42px] px-3 py-2 rounded-xl bg-white border border-[#235347]/25 text-[#0B2B26] text-xs font-extrabold flex items-center justify-center gap-1.5 whitespace-nowrap"
                      >
                        <Phone className="w-3.5 h-3.5 shrink-0" />
                        <span>Call</span>
                      </a>
                    )}
                  </div>
                )}

                {/* Primary Check In / Check Out CTA */}
                {!isDone && !isCheckedIn && (
                  <button
                    type="button"
                    onClick={() =>
                      checkInMutation.mutate({ workOrderId: wo.id, appointmentId: sa.id })
                    }
                    disabled={checkInMutation.isPending}
                    className="w-full min-h-[48px] py-3 rounded-2xl bg-[#163832] hover:bg-[#235347] text-white text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    <LogIn className="w-4 h-4" />
                    <span>{checkInMutation.isPending ? "Checking In..." : "Check In On Site"}</span>
                  </button>
                )}

                {!isDone && isCheckedIn && (
                  <button
                    type="button"
                    onClick={() => setCompletionTarget({ workOrderId: wo.id, appointment: sa })}
                    className="w-full min-h-[48px] py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Complete &amp; Check Out</span>
                  </button>
                )}

                {/* Completed Proof Summary */}
                {isDone && (sa.completionNotes || (sa.completionPhotos && sa.completionPhotos.length > 0) || sa.signedByName) && (
                  <div className="pt-2.5 border-t border-slate-100 space-y-2 text-[11px]">
                    {sa.completionNotes && (
                      <p className="text-slate-600">
                        <span className="font-bold text-slate-800">Notes:</span> {sa.completionNotes}
                      </p>
                    )}
                    {Array.isArray(sa.completionPhotos) && sa.completionPhotos.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {sa.completionPhotos.map((p, idx) => (
                          <img
                            key={idx}
                            src={p.dataUrl}
                            alt={p.fileName || "Completion photo"}
                            className="w-14 h-14 rounded-xl object-cover border border-slate-200"
                          />
                        ))}
                      </div>
                    )}
                    {(sa.signedByName || sa.customerSignature) && (
                      <div className="flex items-center gap-2 text-slate-600">
                        <span className="font-bold text-slate-800">Signed by:</span>
                        <span>{sa.signedByName || "Customer"}</span>
                        {sa.customerSignature && (
                          <img
                            src={sa.customerSignature}
                            alt="Signature"
                            className="h-7 bg-slate-50 border border-slate-200 rounded px-1"
                          />
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </main>

      <AppointmentCompletionModal
        isOpen={Boolean(completionTarget)}
        appointmentNumber={completionTarget?.appointment.appointmentNumber}
        subject={completionTarget?.appointment.subject}
        isSubmitting={checkOutMutation.isPending}
        onClose={() => setCompletionTarget(null)}
        onSubmit={(proof) => {
          if (!completionTarget) return;
          checkOutMutation.mutate({
            workOrderId: completionTarget.workOrderId,
            appointmentId: completionTarget.appointment.id,
            proof,
          });
        }}
      />
    </div>
  );
}
