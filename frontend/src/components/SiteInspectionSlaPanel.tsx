import React, { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Clock, PauseCircle, PlayCircle, CalendarClock, CheckCircle2, XCircle, Loader2, X } from "lucide-react";
import { siteInspectionApi } from "../api/siteInspection";
import { SiteInspectionRecord } from "../lib/siteInspection";

const SLA_ADMIN_ROLES = ["admin", "director", "ops_manager"];

interface SiteInspectionSlaPanelProps {
  inspection: SiteInspectionRecord;
  userRole?: string;
  isInspector: boolean;
  onSuccess?: (message: string) => void;
  onError?: (message: string) => void;
}

export function SiteInspectionSlaPanel({
  inspection,
  userRole,
  isInspector,
  onSuccess,
  onError,
}: SiteInspectionSlaPanelProps) {
  const queryClient = useQueryClient();
  const canManageSla = Boolean(userRole && SLA_ADMIN_ROLES.includes(userRole));
  const isTerminal = ["APPROVED", "CANCELLED"].includes(inspection.status);
  const isPaused = inspection.status === "WAITING_ON_CLIENT" || Boolean(inspection.slaPausedAt);
  const hasPendingMoreTime = inspection.moreTimeStatus === "PENDING";

  const [reviewComment, setReviewComment] = useState("");
  const [showWaitingModal, setShowWaitingModal] = useState(false);
  const [waitingReason, setWaitingReason] = useState("");
  const [waitingExpectedAt, setWaitingExpectedAt] = useState("");
  const [showOverrideModal, setShowOverrideModal] = useState(false);
  const [overrideMilestone, setOverrideMilestone] = useState<"accept" | "schedule" | "submit" | "review">("submit");
  const [overrideDueAt, setOverrideDueAt] = useState("");
  const [overrideReason, setOverrideReason] = useState("");

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["site-inspections"] });
    queryClient.invalidateQueries({ queryKey: ["site-inspection", inspection.id] });
    queryClient.invalidateQueries({ queryKey: ["lead-site-inspection"] });
  };

  const getErrMsg = (err: any, fallback: string) =>
    err?.response?.data?.error || err?.message || fallback;

  const reviewMoreTimeMutation = useMutation({
    mutationFn: ({ action, comment }: { action: "APPROVE" | "REJECT"; comment?: string }) =>
      siteInspectionApi.reviewMoreTime(inspection.id, action, comment),
    onSuccess: (_data, vars) => {
      setReviewComment("");
      invalidate();
      onSuccess?.(
        vars.action === "APPROVE"
          ? "More-time request approved and SLA deadline extended."
          : "More-time request rejected."
      );
    },
    onError: (err: any) => onError?.(getErrMsg(err, "Failed to review more-time request.")),
  });

  const waitingMutation = useMutation({
    mutationFn: ({ reason, expectedAt }: { reason: string; expectedAt?: string }) =>
      siteInspectionApi.markWaitingOnClient(inspection.id, reason, expectedAt || undefined),
    onSuccess: () => {
      setShowWaitingModal(false);
      setWaitingReason("");
      setWaitingExpectedAt("");
      invalidate();
      onSuccess?.("SLA clock paused (Waiting on Client).");
    },
    onError: (err: any) => onError?.(getErrMsg(err, "Failed to pause SLA clock.")),
  });

  const resumeMutation = useMutation({
    mutationFn: () => siteInspectionApi.resumeFromWaitingOnClient(inspection.id),
    onSuccess: () => {
      invalidate();
      onSuccess?.("SLA clock resumed.");
    },
    onError: (err: any) => onError?.(getErrMsg(err, "Failed to resume SLA clock.")),
  });

  const overrideMutation = useMutation({
    mutationFn: ({
      milestone,
      newDueAt,
      reason,
    }: {
      milestone: "accept" | "schedule" | "submit" | "review";
      newDueAt: string;
      reason: string;
    }) => siteInspectionApi.overrideDueDate(inspection.id, milestone, newDueAt, reason),
    onSuccess: () => {
      setShowOverrideModal(false);
      setOverrideDueAt("");
      setOverrideReason("");
      invalidate();
      onSuccess?.("SLA due date overridden and logged.");
    },
    onError: (err: any) => onError?.(getErrMsg(err, "Failed to override due date.")),
  });

  const showPauseControl =
    !isTerminal && !isPaused && isInspector && ["REQUESTED", "DRAFT", "CHANGES_REQUESTED"].includes(inspection.status);
  const showResumeControl = !isTerminal && isPaused && (isInspector || canManageSla);
  const showOverrideControl = !isTerminal && canManageSla;
  const showMoreTimeReview = hasPendingMoreTime && canManageSla;

  if (!showPauseControl && !showResumeControl && !showOverrideControl && !showMoreTimeReview && !isPaused) {
    return null;
  }

  const formatLocalDate = (val?: string | null) => {
    if (!val) return "—";
    try {
      return new Date(val).toLocaleString([], {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return String(val);
    }
  };

  return (
    <div className="space-y-3">
      {/* Paused / Waiting on Client Banner */}
      {isPaused && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30">
          <div className="flex items-start gap-2.5">
            <PauseCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" />
            <div className="text-xs">
              <div className="font-bold text-amber-900 dark:text-amber-200">
                SLA Clock Paused — Waiting on Client
              </div>
              <div className="text-amber-800/90 dark:text-amber-300/90 mt-0.5">
                {inspection.waitingOnClientReason || "Awaiting client access or confirmation."}
                {inspection.waitingOnClientExpectedAt && (
                  <span className="ml-2 font-mono text-[11px]">
                    (Expected: {formatLocalDate(inspection.waitingOnClientExpectedAt)})
                  </span>
                )}
              </div>
            </div>
          </div>
          {showResumeControl && (
            <button
              type="button"
              onClick={() => resumeMutation.mutate()}
              disabled={resumeMutation.isPending}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50 shrink-0"
            >
              {resumeMutation.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <PlayCircle className="w-3.5 h-3.5" />}
              <span>Resume SLA</span>
            </button>
          )}
        </div>
      )}

      {/* Pending More-Time Request Review (Ops / Director / Admin) */}
      {showMoreTimeReview && (
        <div className="p-3.5 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/30 space-y-2.5">
          <div className="flex items-start gap-2">
            <Clock className="w-4 h-4 text-indigo-600 dark:text-indigo-400 mt-0.5 shrink-0" />
            <div className="text-xs">
              <div className="font-bold text-indigo-900 dark:text-indigo-100">
                More-Time Extension Requested (+{inspection.moreTimeRequestedHours || 0}h)
              </div>
              <p className="text-indigo-800/90 dark:text-indigo-300 mt-0.5">
                {inspection.moreTimeReason || "No reason provided."}
              </p>
            </div>
          </div>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <input
              type="text"
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              placeholder="Optional reviewer note..."
              className="flex-1 px-2.5 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-100"
            />
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => reviewMoreTimeMutation.mutate({ action: "REJECT", comment: reviewComment.trim() || undefined })}
                disabled={reviewMoreTimeMutation.isPending}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-rose-300 dark:border-rose-700 bg-white dark:bg-slate-900 text-rose-700 dark:text-rose-300 hover:bg-rose-50 text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                <XCircle className="w-3.5 h-3.5" />
                Reject
              </button>
              <button
                type="button"
                onClick={() => reviewMoreTimeMutation.mutate({ action: "APPROVE", comment: reviewComment.trim() || undefined })}
                disabled={reviewMoreTimeMutation.isPending}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {reviewMoreTimeMutation.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                Approve
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Compact SLA Action Bar */}
      {(showPauseControl || showOverrideControl) && (
        <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 px-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/50 text-xs">
          <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
            <Clock className="w-3.5 h-3.5 text-slate-500" />
            <span className="font-semibold">SLA Controls</span>
            {inspection.slaSubmitDueAt && (
              <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                Submit due: {formatLocalDate(inspection.slaSubmitDueAt)}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {showPauseControl && (
              <button
                type="button"
                onClick={() => setShowWaitingModal(true)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-900 text-amber-800 dark:text-amber-300 hover:bg-amber-50 text-xs font-semibold cursor-pointer"
              >
                <PauseCircle className="w-3.5 h-3.5" />
                Waiting on Client
              </button>
            )}
            {showOverrideControl && (
              <button
                type="button"
                onClick={() => {
                  const defaultIso = inspection.slaSubmitDueAt
                    ? new Date(inspection.slaSubmitDueAt).toISOString().slice(0, 16)
                    : "";
                  setOverrideMilestone("submit");
                  setOverrideDueAt(defaultIso);
                  setShowOverrideModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 text-xs font-semibold cursor-pointer"
              >
                <CalendarClock className="w-3.5 h-3.5" />
                Override Due Date
              </button>
            )}
          </div>
        </div>
      )}

      {/* Waiting on Client Modal */}
      {showWaitingModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <PauseCircle className="w-4 h-4 text-amber-600" />
                Mark Waiting on Client (Pause SLA)
              </h3>
              <button
                type="button"
                onClick={() => setShowWaitingModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Reason *
                </label>
                <textarea
                  rows={3}
                  value={waitingReason}
                  onChange={(e) => setWaitingReason(e.target.value)}
                  placeholder="e.g. Waiting for gate pass confirmation from plant security"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Expected Resolution (Optional)
                </label>
                <input
                  type="datetime-local"
                  value={waitingExpectedAt}
                  onChange={(e) => setWaitingExpectedAt(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-100"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowWaitingModal(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!waitingReason.trim() || waitingMutation.isPending}
                onClick={() =>
                  waitingMutation.mutate({
                    reason: waitingReason.trim(),
                    expectedAt: waitingExpectedAt ? new Date(waitingExpectedAt).toISOString() : undefined,
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
              >
                {waitingMutation.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Pause SLA Clock
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Override Due Date Modal */}
      {showOverrideModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-slate-700 dark:text-slate-300" />
                Override SLA Due Date
              </h3>
              <button
                type="button"
                onClick={() => setShowOverrideModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Milestone
                </label>
                <select
                  value={overrideMilestone}
                  onChange={(e) => setOverrideMilestone(e.target.value as any)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-100"
                >
                  <option value="accept">Accept</option>
                  <option value="schedule">Schedule</option>
                  <option value="submit">Submit</option>
                  <option value="review">Review</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  New Due Date & Time *
                </label>
                <input
                  type="datetime-local"
                  value={overrideDueAt}
                  onChange={(e) => setOverrideDueAt(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Reason (Audit Logged) *
                </label>
                <textarea
                  rows={2}
                  value={overrideReason}
                  onChange={(e) => setOverrideReason(e.target.value)}
                  placeholder="e.g. Client rescheduled plant shutdown access"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-100"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowOverrideModal(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!overrideDueAt || !overrideReason.trim() || overrideMutation.isPending}
                onClick={() =>
                  overrideMutation.mutate({
                    milestone: overrideMilestone,
                    newDueAt: new Date(overrideDueAt).toISOString(),
                    reason: overrideReason.trim(),
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
              >
                {overrideMutation.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Save Override
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
