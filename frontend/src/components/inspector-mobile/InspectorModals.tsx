import React from "react";
import { ArrowRight, CheckCircle2, ExternalLink, MapPin, X } from "lucide-react";
import { SiteInspectionRecord } from "../../lib/siteInspection";
import { MobileAttachmentThumbnail, MobilePreviewPhoto } from "./MobileAttachmentThumbnail";

interface InspectorModalsProps {
  declineModalItem: SiteInspectionRecord | null;
  declineReason: string;
  setDeclineReason: (v: string) => void;
  onCloseDecline: () => void;
  onConfirmDecline: () => void;
  declinePending: boolean;

  scheduleModalItem: SiteInspectionRecord | null;
  scheduledDateTime: string;
  setScheduledDateTime: (v: string) => void;
  onCloseSchedule: () => void;
  onConfirmSchedule: () => void;
  schedulePending: boolean;

  dutyAcceptedToast: { inspectionNumber: string; clientName: string } | null;
  onCloseDutyAccepted: () => void;

  submissionSuccessModal: { inspectionNumber: string; clientOrganization: string } | null;
  onCloseSubmissionSuccess: () => void;

  previewPhoto: MobilePreviewPhoto | null;
  onClosePreviewPhoto: () => void;
}

export const InspectorModals: React.FC<InspectorModalsProps> = ({
  declineModalItem,
  declineReason,
  setDeclineReason,
  onCloseDecline,
  onConfirmDecline,
  declinePending,
  scheduleModalItem,
  scheduledDateTime,
  setScheduledDateTime,
  onCloseSchedule,
  onConfirmSchedule,
  schedulePending,
  dutyAcceptedToast,
  onCloseDutyAccepted,
  submissionSuccessModal,
  onCloseSubmissionSuccess,
  previewPhoto,
  onClosePreviewPhoto,
}) => {
  return (
    <>
      {declineModalItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0B2B26]/75 backdrop-blur-xs">
          <div className="bg-white border border-[#235347]/25 rounded-3xl w-full max-w-sm p-5 space-y-4 shadow-2xl">
            <h3 className="text-sm font-extrabold text-[#0B2B26]">
              Decline Inspection: {declineModalItem.inspectionNumber}
            </h3>
            <p className="text-xs font-medium text-[#235347]">
              Please state why you are unable to perform this survey:
            </p>
            <textarea
              value={declineReason}
              onChange={(e) => setDeclineReason(e.target.value)}
              placeholder="Mandatory decline reason..."
              rows={3}
              className="w-full p-3 bg-[#F6FAF7] border border-[#235347]/25 rounded-xl text-xs text-[#0B2B26]"
            />
            <div className="flex items-center gap-2 justify-end">
              <button
                type="button"
                onClick={onCloseDecline}
                className="min-h-[44px] px-4 py-2 text-xs font-bold text-[#235347] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={onConfirmDecline}
                disabled={!declineReason.trim() || declinePending}
                className="min-h-[44px] px-4 py-2 bg-[#163832] text-white text-xs font-bold rounded-xl disabled:opacity-50 cursor-pointer"
              >
                {declinePending ? "Declining..." : "Confirm Decline"}
              </button>
            </div>
          </div>
        </div>
      )}

      {scheduleModalItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0B2B26]/75 backdrop-blur-xs">
          <div className="bg-white border border-[#235347]/25 rounded-3xl w-full max-w-sm p-5 space-y-4 shadow-2xl">
            <h3 className="text-sm font-extrabold text-[#0B2B26]">
              Schedule Visit: {scheduleModalItem.inspectionNumber}
            </h3>
            <p className="text-xs font-medium text-[#235347]">
              Select planned date and time for arrival at the site:
            </p>
            <input
              type="datetime-local"
              value={scheduledDateTime}
              onChange={(e) => setScheduledDateTime(e.target.value)}
              className="w-full min-h-[44px] p-2.5 bg-[#F6FAF7] border border-[#235347]/25 rounded-xl text-xs font-bold text-[#0B2B26]"
            />
            <div className="flex items-center gap-2 justify-end">
              <button
                type="button"
                onClick={onCloseSchedule}
                className="min-h-[44px] px-4 py-2 text-xs font-bold text-[#235347] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={onConfirmSchedule}
                disabled={!scheduledDateTime || schedulePending}
                className="min-h-[44px] px-4 py-2 bg-[#163832] text-white text-xs font-bold rounded-xl disabled:opacity-50 cursor-pointer"
              >
                {schedulePending ? "Saving..." : "Confirm Schedule"}
              </button>
            </div>
          </div>
        </div>
      )}

      {dutyAcceptedToast && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0B2B26]/75 backdrop-blur-xs">
          <div className="bg-white border border-[#235347]/20 rounded-3xl w-full max-w-sm p-6 space-y-4 shadow-2xl text-center">
            <div className="w-16 h-16 rounded-3xl bg-[#DAF1DE] text-[#163832] flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-9 h-9" />
            </div>
            <div className="space-y-1">
              <span className="inline-block px-3 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-[#DAF1DE] text-[#0B2B26]">
                Duty Accepted
              </span>
              <h3 className="text-base font-extrabold text-[#0B2B26]">
                Inspection Added to To-Do
              </h3>
              <p className="font-mono text-xs font-bold text-[#163832]">
                {dutyAcceptedToast.inspectionNumber}
              </p>
            </div>
            <p className="text-xs text-[#235347] font-medium">
              Accepted <strong className="text-[#0B2B26]">{dutyAcceptedToast.clientName}</strong>. Tap{" "}
              <strong>Start Survey</strong> when ready on site.
            </p>
            <button
              type="button"
              onClick={onCloseDutyAccepted}
              className="w-full min-h-[48px] py-3 bg-[#163832] hover:bg-[#235347] text-white text-xs font-extrabold rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <span>View in Active Tasks</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {submissionSuccessModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0B2B26]/75 backdrop-blur-xs">
          <div className="bg-white border border-[#235347]/20 rounded-3xl w-full max-w-sm p-6 space-y-4 shadow-2xl text-center">
            <div className="w-16 h-16 rounded-3xl bg-[#DAF1DE] text-[#163832] flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-9 h-9" />
            </div>
            <div className="space-y-1">
              <span className="inline-block px-3 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-[#DAF1DE] text-[#0B2B26]">
                Submitted for Approval
              </span>
              <h3 className="text-base font-extrabold text-[#0B2B26]">Audit Report Logged</h3>
              <p className="font-mono text-xs font-bold text-[#163832]">
                {submissionSuccessModal.inspectionNumber}
              </p>
            </div>
            <p className="text-xs text-[#235347] font-medium">
              Submitted for <strong className="text-[#0B2B26]">{submissionSuccessModal.clientOrganization}</strong> and awaiting supervisor approval.
            </p>
            <button
              type="button"
              onClick={onCloseSubmissionSuccess}
              className="w-full min-h-[48px] py-3 bg-[#163832] hover:bg-[#235347] text-white text-xs font-extrabold rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <span>View in Awaiting Approval</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {previewPhoto && (
        <div
          className="fixed inset-0 z-50 flex flex-col justify-between bg-[#0B2B26]/95 p-4 safe-top safe-bottom-bar"
          onClick={onClosePreviewPhoto}
        >
          <div
            className="flex items-center justify-between gap-3 pb-3 border-b border-[#235347] text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="min-w-0">
              <span className="text-xs font-extrabold truncate block">{previewPhoto.fileName}</span>
              <p className="text-[11px] text-[#DAF1DE] truncate">
                {previewPhoto.tag || "Field Audit Evidence"}
              </p>
            </div>
            <button
              type="button"
              onClick={onClosePreviewPhoto}
              className="min-w-[44px] min-h-[44px] rounded-full bg-[#163832] text-white flex items-center justify-center cursor-pointer"
              title="Close Preview"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div
            className="flex-1 my-3 flex items-center justify-center overflow-hidden min-h-0"
            onClick={(e) => e.stopPropagation()}
          >
            <MobileAttachmentThumbnail
              inspectionId={previewPhoto.inspectionId}
              attachmentId={previewPhoto.attachmentId}
              blob={previewPhoto.blob}
              fileName={previewPhoto.fileName}
              className="max-h-[68vh] max-w-full w-auto object-contain rounded-2xl"
            />
          </div>

          <div className="pt-3 border-t border-[#235347] space-y-2" onClick={(e) => e.stopPropagation()}>
            {previewPhoto.latitude != null && previewPhoto.longitude != null && (
              <div className="flex items-center justify-between bg-[#163832] rounded-xl p-2.5 text-xs">
                <div className="flex items-center gap-2 text-[#DAF1DE] font-mono truncate">
                  <MapPin className="w-4 h-4 shrink-0" />
                  <span>
                    {previewPhoto.latitude.toFixed(6)}°N, {previewPhoto.longitude.toFixed(6)}°E
                  </span>
                </div>
                <a
                  href={`https://www.google.com/maps?q=${previewPhoto.latitude},${previewPhoto.longitude}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[36px] px-3 py-1 bg-[#DAF1DE] text-[#0B2B26] text-[11px] font-extrabold rounded-lg flex items-center gap-1"
                >
                  <span>Maps</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            )}
            <button
              type="button"
              onClick={onClosePreviewPhoto}
              className="w-full min-h-[44px] py-2.5 bg-[#DAF1DE] text-[#0B2B26] font-extrabold text-xs rounded-xl cursor-pointer"
            >
              Close Preview
            </button>
          </div>
        </div>
      )}
    </>
  );
};
