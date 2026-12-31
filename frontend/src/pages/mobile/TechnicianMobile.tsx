import React, { useEffect, useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Wrench,
  MapPin,
  Phone,
  Clock,
  Navigation,
  CheckCircle2,
  RefreshCw,
  Calendar,
  AlertCircle,
  WifiOff,
  ChevronRight,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { apiClient } from "../../lib/apiClient";
import { useAuth } from "../../context/AuthContext";
import { isInspectorAppMode } from "../../lib/appConfig";
import {
  checkInspectorPermissions,
  requestAllInspectorPermissions,
  type InspectorPermissionStatus,
} from "../../lib/nativeBridge";
import type { CompletionProofPayload } from "../../components/AppointmentCompletionModal";
import {
  TechnicianBottomNav,
  type TechnicianNavTab,
} from "../../components/technician-mobile/TechnicianBottomNav";
import { TechnicianProfileView } from "../../components/technician-mobile/TechnicianProfileView";
import {
  TechnicianJobCockpit,
  type CockpitAppointment,
  type CockpitWorkOrder,
} from "../../components/technician-mobile/TechnicianJobCockpit";
import { InspectorPermissionsSheet } from "../../components/inspector-mobile/InspectorPermissionsSheet";

interface TechWorkOrder extends CockpitWorkOrder {
  workOrderType?: string;
  serviceAppointments?: CockpitAppointment[];
}

interface QueuedTechAction {
  id: string;
  workOrderId: string;
  appointmentId: string;
  payload: Record<string, any>;
  createdAt: string;
}

const OFFLINE_QUEUE_KEY = "nexus_tech_offline_actions_v1";

function loadQueue(): QueuedTechAction[] {
  try {
    const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveQueue(items: QueuedTechAction[]) {
  try {
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(items));
  } catch {}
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

function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export default function TechnicianMobile() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const inspectorOnlyMode = isInspectorAppMode();

  const [navTab, setNavTab] = useState<TechnicianNavTab>("schedule");
  const [scheduleFilter, setScheduleFilter] = useState<"active" | "completed">("active");
  const [openJob, setOpenJob] = useState<{ woId: string; saId: string } | null>(null);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== "undefined" ? navigator.onLine : true
  );
  const [queuedActions, setQueuedActions] = useState<QueuedTechAction[]>(() => loadQueue());
  const [syncing, setSyncing] = useState(false);
  const [toast, setToast] = useState<{ type: "ok" | "err"; msg: string } | null>(null);
  const [permStatus, setPermStatus] = useState<InspectorPermissionStatus>({
    location: "prompt",
    camera: "prompt",
  });
  const [showPermSheet, setShowPermSheet] = useState(false);

  const showToast = (type: "ok" | "err", msg: string) => {
    setToast({ type, msg });
    window.setTimeout(() => setToast(null), 3500);
  };

  useEffect(() => {
    checkInspectorPermissions()
      .then((s) => setPermStatus(s))
      .catch(() => {});
  }, []);

  const syncOfflineQueue = async () => {
    const items = loadQueue();
    if (items.length === 0 || !navigator.onLine) return;
    setSyncing(true);
    const remaining: QueuedTechAction[] = [];
    let synced = 0;
    for (const item of items) {
      try {
        await apiClient.put(
          `/api/v1/work-orders/${item.workOrderId}/appointments/${item.appointmentId}`,
          item.payload
        );
        synced++;
      } catch {
        remaining.push(item);
      }
    }
    saveQueue(remaining);
    setQueuedActions(remaining);
    setSyncing(false);
    if (synced > 0) {
      queryClient.invalidateQueries({ queryKey: ["technician-mobile-jobs"] });
      showToast("ok", `Synced ${synced} offline update${synced === 1 ? "" : "s"}.`);
    }
  };

  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      syncOfflineQueue();
    };
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  const { data: workOrders = [], isLoading, isFetching, refetch } = useQuery({
    queryKey: ["technician-mobile-jobs"],
    queryFn: async () => {
      const res = await apiClient.get<TechWorkOrder[]>("/api/v1/work-orders");
      return Array.isArray(res) ? res : [];
    },
  });

  const enqueueOrSend = async (
    workOrderId: string,
    appointmentId: string,
    payload: Record<string, any>,
    successMsg: string
  ) => {
    if (!navigator.onLine) {
      const next = [
        ...loadQueue(),
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          workOrderId,
          appointmentId,
          payload,
          createdAt: new Date().toISOString(),
        },
      ];
      saveQueue(next);
      setQueuedActions(next);
      showToast("ok", "Saved offline — will auto-sync when connected.");
      return;
    }
    await apiClient.put(`/api/v1/work-orders/${workOrderId}/appointments/${appointmentId}`, payload);
    queryClient.invalidateQueries({ queryKey: ["technician-mobile-jobs"] });
    showToast("ok", successMsg);
  };

  const actionMutation = useMutation({
    mutationFn: async ({
      kind,
      workOrderId,
      appointmentId,
      proof,
      status,
      reason,
    }: {
      kind: "check-in" | "check-out" | "status";
      workOrderId: string;
      appointmentId: string;
      proof?: CompletionProofPayload;
      status?: "On Hold" | "Cannot Complete";
      reason?: string;
    }) => {
      if (kind === "check-in") {
        const gps = await captureQuickGps();
        return enqueueOrSend(
          workOrderId,
          appointmentId,
          {
            action: "check-in",
            ...(gps ? { checkInLat: gps.lat, checkInLng: gps.lng } : {}),
          },
          "Checked in on site!"
        );
      }
      if (kind === "check-out") {
        const gps = await captureQuickGps();
        return enqueueOrSend(
          workOrderId,
          appointmentId,
          {
            action: "check-out",
            ...(gps ? { checkOutLat: gps.lat, checkOutLng: gps.lng } : {}),
            ...(proof || {}),
          },
          "Job completed and saved!"
        );
      }
      return enqueueOrSend(
        workOrderId,
        appointmentId,
        { status, statusReason: reason },
        `Marked as ${status}.`
      );
    },
    onError: (err: any) => showToast("err", err?.message || "Update failed."),
  });

  // Strictly sorted by promised scheduledStartTime (chronological order!)
  const allEntries = useMemo(() => {
    const list: Array<{ wo: TechWorkOrder; sa: CockpitAppointment }> = [];
    for (const wo of workOrders) {
      for (const sa of wo.serviceAppointments || []) {
        list.push({ wo, sa });
      }
    }
    return list.sort((a, b) => {
      const ta = a.sa.scheduledStartTime ? new Date(a.sa.scheduledStartTime).getTime() : Infinity;
      const tb = b.sa.scheduledStartTime ? new Date(b.sa.scheduledStartTime).getTime() : Infinity;
      return ta - tb;
    });
  }, [workOrders]);

  const activeEntries = useMemo(
    () =>
      allEntries.filter(
        ({ sa }) => !sa.checkedOutAt && sa.status !== "Completed" && sa.status !== "Canceled"
      ),
    [allEntries]
  );

  const completedEntries = useMemo(
    () => allEntries.filter(({ sa }) => Boolean(sa.checkedOutAt) || sa.status === "Completed"),
    [allEntries]
  );

  const groupedActive = useMemo(() => {
    const now = new Date();
    const overdue: typeof activeEntries = [];
    const today: typeof activeEntries = [];
    const upcoming: typeof activeEntries = [];
    for (const entry of activeEntries) {
      if (!entry.sa.scheduledStartTime) {
        upcoming.push(entry);
        continue;
      }
      const d = new Date(entry.sa.scheduledStartTime);
      if (d < now && !isSameDay(d, now)) overdue.push(entry);
      else if (isSameDay(d, now)) today.push(entry);
      else upcoming.push(entry);
    }
    return { overdue, today, upcoming };
  }, [activeEntries]);

  const openEntry = useMemo(() => {
    if (!openJob) return null;
    return allEntries.find((e) => e.wo.id === openJob.woId && e.sa.id === openJob.saId) || null;
  }, [openJob, allEntries]);

  const nextStop = activeEntries[0] || null;

  const handleRequestPermissions = async () => {
    const updated = await requestAllInspectorPermissions().catch(() => permStatus);
    setPermStatus(updated);
    setShowPermSheet(false);
  };

  const renderJobCard = ({ wo, sa }: { wo: TechWorkOrder; sa: CockpitAppointment }) => {
    const fullAddress = [wo.street, wo.city, wo.state, wo.country].filter(Boolean).join(", ");
    const isDone = Boolean(sa.checkedOutAt) || sa.status === "Completed";
    const isCheckedIn = Boolean(sa.checkedInAt);
    const startStr = sa.scheduledStartTime
      ? new Date(sa.scheduledStartTime).toLocaleString([], {
          day: "numeric",
          month: "short",
          hour: "2-digit",
          minute: "2-digit",
        })
      : "Unscheduled";

    return (
      <button
        key={sa.id}
        type="button"
        onClick={() => setOpenJob({ woId: wo.id, saId: sa.id })}
        className="w-full text-left bg-white border border-[#235347]/20 rounded-3xl p-4 space-y-2.5 shadow-xs active:scale-[0.99] transition-transform cursor-pointer"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="font-mono text-[11px] font-extrabold text-[#163832]">
                {wo.workOrderNumber}
              </span>
              <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#DAF1DE] text-[#0B2B26]">
                {sa.appointmentNumber || "Visit"}
              </span>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                  wo.priority === "Critical" || wo.priority === "High"
                    ? "bg-amber-100 text-amber-800"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                {wo.priority}
              </span>
            </div>
            <h3 className="text-sm font-extrabold text-[#0B2B26] mt-1 leading-snug">
              {wo.subject}
            </h3>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <span
              className={`text-[10px] font-extrabold px-2.5 py-1 rounded-full whitespace-nowrap ${
                isDone
                  ? "bg-emerald-100 text-emerald-800"
                  : isCheckedIn
                  ? "bg-blue-100 text-blue-800"
                  : sa.status === "On Hold"
                  ? "bg-amber-100 text-amber-800"
                  : sa.status === "Cannot Complete"
                  ? "bg-rose-100 text-rose-800"
                  : "bg-slate-100 text-slate-700"
              }`}
            >
              {isDone ? "Completed" : sa.status}
            </span>
            <ChevronRight className="w-4 h-4 text-[#235347]/50" />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#235347]">
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <Calendar className="w-3.5 h-3.5 text-[#163832]" />
            {startStr}
          </span>
          {fullAddress && (
            <span className="inline-flex items-center gap-1 truncate max-w-full">
              <MapPin className="w-3.5 h-3.5 text-[#163832] shrink-0" />
              <span className="truncate">{fullAddress}</span>
            </span>
          )}
        </div>
      </button>
    );
  };

  return (
    <div className="min-h-dvh w-full bg-[#F6FAF7] flex flex-col">
      {/* Top Header */}
      <header className="bg-[#0B2B26] text-white px-4 pt-5 pb-3.5 safe-top sticky top-0 z-30 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#235347] flex items-center justify-center shrink-0">
              <Wrench className="w-5 h-5 text-[#DAF1DE]" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base font-extrabold tracking-tight truncate">
                {navTab === "schedule"
                  ? "My Schedule"
                  : navTab === "map"
                  ? "Field Route"
                  : "Technician Profile"}
              </h1>
              <p className="text-[11px] text-[#DAF1DE]/80 truncate">
                {user?.name || "Technician"} • {activeEntries.length} active
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => refetch()}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer shrink-0"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${isFetching ? "animate-spin" : ""}`} />
          </button>
        </div>

        {/* Offline / Pending Sync Banner */}
        {(!isOnline || queuedActions.length > 0) && (
          <div className="mt-2.5 px-3 py-2 rounded-xl bg-amber-500/20 border border-amber-300/40 text-amber-100 text-[11px] font-bold flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5">
              <WifiOff className="w-3.5 h-3.5 shrink-0" />
              {!isOnline
                ? "Offline mode — actions will queue"
                : `${queuedActions.length} update${queuedActions.length === 1 ? "" : "s"} waiting to sync`}
            </span>
            {isOnline && queuedActions.length > 0 && (
              <button
                type="button"
                disabled={syncing}
                onClick={syncOfflineQueue}
                className="px-2.5 py-1 rounded-lg bg-amber-300 text-[#0B2B26] font-extrabold text-[10px] cursor-pointer"
              >
                {syncing ? "Syncing..." : "Sync Now"}
              </button>
            )}
          </div>
        )}
      </header>

      {/* Toast */}
      {toast && (
        <div
          className={`mx-4 mt-3 px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 shadow-sm ${
            toast.type === "ok" ? "bg-emerald-600 text-white" : "bg-rose-600 text-white"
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

      {/* Main Content */}
      {navTab === "schedule" && (
        <main className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setScheduleFilter("active")}
              className={`py-2 px-3 rounded-xl text-xs font-extrabold cursor-pointer ${
                scheduleFilter === "active"
                  ? "bg-[#163832] text-white"
                  : "bg-white text-[#235347] border border-[#235347]/20"
              }`}
            >
              Active ({activeEntries.length})
            </button>
            <button
              type="button"
              onClick={() => setScheduleFilter("completed")}
              className={`py-2 px-3 rounded-xl text-xs font-extrabold cursor-pointer ${
                scheduleFilter === "completed"
                  ? "bg-[#163832] text-white"
                  : "bg-white text-[#235347] border border-[#235347]/20"
              }`}
            >
              Completed ({completedEntries.length})
            </button>
          </div>

          {isLoading ? (
            <div className="py-16 text-center text-xs text-slate-500">
              <Clock className="w-5 h-5 animate-spin mx-auto mb-2 text-[#235347]" />
              Loading schedule...
            </div>
          ) : scheduleFilter === "active" ? (
            activeEntries.length === 0 ? (
              <div className="bg-white border border-[#235347]/15 rounded-3xl p-8 text-center space-y-2">
                <Wrench className="w-8 h-8 mx-auto text-slate-300" />
                <p className="text-sm font-bold text-slate-800">No active jobs assigned</p>
                <p className="text-xs text-slate-500">
                  When dispatch assigns a visit to you, it appears here in time order.
                </p>
              </div>
            ) : (
              <>
                {groupedActive.overdue.length > 0 && (
                  <section className="space-y-2">
                    <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-rose-700 px-1">
                      Overdue ({groupedActive.overdue.length})
                    </h2>
                    {groupedActive.overdue.map(renderJobCard)}
                  </section>
                )}
                {groupedActive.today.length > 0 && (
                  <section className="space-y-2">
                    <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-[#163832] px-1">
                      Today ({groupedActive.today.length})
                    </h2>
                    {groupedActive.today.map(renderJobCard)}
                  </section>
                )}
                {groupedActive.upcoming.length > 0 && (
                  <section className="space-y-2">
                    <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-[#235347] px-1">
                      Upcoming ({groupedActive.upcoming.length})
                    </h2>
                    {groupedActive.upcoming.map(renderJobCard)}
                  </section>
                )}
              </>
            )
          ) : completedEntries.length === 0 ? (
            <div className="bg-white border border-[#235347]/15 rounded-3xl p-8 text-center text-xs text-slate-500">
              No completed jobs yet.
            </div>
          ) : (
            <div className="space-y-2">{completedEntries.map(renderJobCard)}</div>
          )}
        </main>
      )}

      {navTab === "map" && (
        <main className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
          {nextStop ? (
            <>
              <div className="bg-[#0B2B26] text-white rounded-3xl p-5 space-y-3 shadow-sm">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#DAF1DE]/80">
                  Next Scheduled Appointment
                </div>
                <div>
                  <div className="font-mono text-xs text-[#DAF1DE]">
                    {nextStop.wo.workOrderNumber} • {nextStop.sa.appointmentNumber || "Visit"}
                  </div>
                  <h2 className="text-lg font-extrabold leading-snug mt-0.5">
                    {nextStop.wo.subject}
                  </h2>
                  {nextStop.sa.scheduledStartTime && (
                    <p className="text-xs text-[#DAF1DE]/85 mt-1">
                      {new Date(nextStop.sa.scheduledStartTime).toLocaleString([], {
                        weekday: "short",
                        day: "numeric",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </p>
                  )}
                </div>

                {[nextStop.wo.street, nextStop.wo.city, nextStop.wo.country].filter(Boolean).length >
                  0 && (
                  <p className="text-xs text-white/90 flex items-start gap-1.5">
                    <MapPin className="w-4 h-4 text-[#DAF1DE] shrink-0 mt-0.5" />
                    <span>
                      {[nextStop.wo.street, nextStop.wo.city, nextStop.wo.country]
                        .filter(Boolean)
                        .join(", ")}
                    </span>
                  </p>
                )}

                <div className="flex items-center gap-2 pt-1">
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                      [nextStop.wo.street, nextStop.wo.city, nextStop.wo.country]
                        .filter(Boolean)
                        .join(", ") || nextStop.wo.subject
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 min-h-[46px] px-3 py-2.5 rounded-2xl bg-[#DAF1DE] text-[#0B2B26] text-xs font-extrabold flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    <Navigation className="w-4 h-4" />
                    <span>Start navigation</span>
                  </a>
                  {(nextStop.wo.primaryPhone || nextStop.wo.account?.phone) && (
                    <a
                      href={`tel:${nextStop.wo.primaryPhone || nextStop.wo.account?.phone}`}
                      className="min-h-[46px] px-4 py-2.5 rounded-2xl bg-white/15 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      <Phone className="w-4 h-4" />
                      <span>Call</span>
                    </a>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setOpenJob({ woId: nextStop.wo.id, saId: nextStop.sa.id })}
                  className="w-full min-h-[44px] py-2.5 rounded-2xl bg-white text-[#0B2B26] text-xs font-extrabold cursor-pointer"
                >
                  Open Job Cockpit
                </button>
              </div>

              <div className="space-y-2">
                <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-[#235347] px-1">
                  Full Appointment Lineup ({activeEntries.length})
                </h3>
                {activeEntries.map((entry, idx) => (
                  <div key={entry.sa.id} className="flex items-center gap-2.5">
                    <div className="w-7 h-7 rounded-full bg-[#163832] text-white text-xs font-extrabold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </div>
                    <div className="flex-1 min-w-0">{renderJobCard(entry)}</div>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="bg-white border border-[#235347]/15 rounded-3xl p-8 text-center space-y-2">
              <MapPin className="w-8 h-8 mx-auto text-slate-300" />
              <p className="text-sm font-bold text-slate-800">No active stops</p>
              <p className="text-xs text-slate-500">All scheduled visits are completed.</p>
            </div>
          )}
        </main>
      )}

      {navTab === "profile" && (
        <TechnicianProfileView
          user={user as any}
          permissionStatus={permStatus}
          onReviewPermissions={() => setShowPermSheet(true)}
          inspectorOnlyMode={inspectorOnlyMode}
          onSwitchToDesktop={() => navigate("/work-orders")}
          onSignOut={() => {
            logout();
            navigate("/login");
          }}
        />
      )}

      <TechnicianBottomNav
        activeTab={navTab}
        activeJobCount={activeEntries.length}
        onSelect={setNavTab}
      />

      {openEntry && (
        <TechnicianJobCockpit
          workOrder={openEntry.wo}
          appointment={openEntry.sa}
          isSubmitting={actionMutation.isPending}
          onClose={() => setOpenJob(null)}
          onCheckIn={() =>
            actionMutation.mutate({
              kind: "check-in",
              workOrderId: openEntry.wo.id,
              appointmentId: openEntry.sa.id,
            })
          }
          onComplete={(proof) =>
            actionMutation.mutate(
              {
                kind: "check-out",
                workOrderId: openEntry.wo.id,
                appointmentId: openEntry.sa.id,
                proof,
              },
              { onSuccess: () => setOpenJob(null) }
            )
          }
          onUpdateStatus={(status, reason) =>
            actionMutation.mutate(
              {
                kind: "status",
                workOrderId: openEntry.wo.id,
                appointmentId: openEntry.sa.id,
                status,
                reason,
              },
              { onSuccess: () => setOpenJob(null) }
            )
          }
        />
      )}

      {showPermSheet && (
        <InspectorPermissionsSheet
          status={permStatus}
          isRequesting={false}
          onAllowAll={handleRequestPermissions}
          onSkip={() => setShowPermSheet(false)}
        />
      )}
    </div>
  );
}
