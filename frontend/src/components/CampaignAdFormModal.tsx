import React, { useState, useEffect } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { X, AlertCircle, CheckCircle2, Tv } from "lucide-react";
import { campaignsApi } from "../api/marketing";
import { CampaignAd } from "../types/marketing";

interface CampaignAdFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  campaignId: string;
  campaignName?: string;
  defaultPlatform?: string;
  onSuccess?: (savedAd: CampaignAd) => void;
}

const PLATFORMS = [
  "Google Ads",
  "Meta / Facebook",
  "Instagram",
  "LinkedIn Ads",
  "Twitter / X",
  "TikTok",
  "YouTube",
  "WhatsApp Business",
  "Email",
  "Direct",
  "Other"
];

const CREATIVE_TYPES = [
  "Image",
  "Video",
  "Carousel",
  "Text / Search",
  "Banner",
  "Dynamic Product Ad",
  "Story / Reel",
  "Lead Form Ad",
  "Other"
];

const STATUSES: { value: "ACTIVE" | "PAUSED" | "ARCHIVED"; label: string }[] = [
  { value: "ACTIVE", label: "Active" },
  { value: "PAUSED", label: "Paused" },
  { value: "ARCHIVED", label: "Archived" }
];

export function CampaignAdFormModal({
  isOpen,
  onClose,
  campaignId,
  campaignName,
  defaultPlatform,
  onSuccess
}: CampaignAdFormModalProps) {
  const queryClient = useQueryClient();

  const [name, setName] = useState("");
  const [externalId, setExternalId] = useState("");
  const [platform, setPlatform] = useState("Google Ads");
  const [creativeType, setCreativeType] = useState("Image");
  const [status, setStatus] = useState<"ACTIVE" | "PAUSED" | "ARCHIVED">("ACTIVE");
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setName("");
      setExternalId("");
      setPlatform(defaultPlatform || "Google Ads");
      setCreativeType("Image");
      setStatus("ACTIVE");
      setFormErrors({});
      setServerError(null);
    }
  }, [isOpen, defaultPlatform]);

  const validate = () => {
    const errors: Record<string, string> = {};
    if (!name.trim()) {
      errors.name = "Ad name is required.";
    }
    if (externalId.trim() && externalId.trim().length > 100) {
      errors.externalId = "External ID is too long (max 100 characters).";
    }
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const mutation = useMutation({
    mutationFn: async () => {
      const payload: Partial<CampaignAd> = {
        name: name.trim(),
        externalId: externalId.trim() || undefined,
        platform: platform || undefined,
        creativeType: creativeType || undefined,
        status
      };
      return await campaignsApi.createCampaignAd(campaignId, payload);
    },
    onSuccess: (savedAd) => {
      queryClient.invalidateQueries({ queryKey: ["campaign-detail", campaignId] });
      queryClient.invalidateQueries({ queryKey: ["campaigns-analytics"] });
      queryClient.invalidateQueries({ queryKey: ["campaign-leads", campaignId] });
      queryClient.invalidateQueries({ queryKey: ["campaigns"] });
      if (onSuccess) onSuccess(savedAd);
      onClose();
    },
    onError: (err: any) => {
      setServerError(err.message || "An unexpected error occurred while saving the ad.");
    }
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setServerError(null);
    if (!validate()) return;
    mutation.mutate();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
      <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-8">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/50">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-200">
              <Tv className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Register Creative Ad</h2>
              <p className="text-xs text-slate-500">
                {campaignName ? `Under campaign: ${campaignName}` : "Sub-campaign ad unit for attribution"}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={mutation.isPending}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
          {serverError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{serverError}</span>
            </div>
          )}

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Ad / Creative Name <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Q4 Cabin Carousel Ad"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
            />
            {formErrors.name && <p className="text-rose-600 mt-1">{formErrors.name}</p>}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">External Ad ID</label>
              <input
                type="text"
                value={externalId}
                onChange={(e) => setExternalId(e.target.value)}
                placeholder="e.g., meta_ad_102"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
              {formErrors.externalId && <p className="text-rose-600 mt-1">{formErrors.externalId}</p>}
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as "ACTIVE" | "PAUSED" | "ARCHIVED")}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              >
                {STATUSES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Platform</label>
              <select
                value={platform}
                onChange={(e) => setPlatform(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              >
                {PLATFORMS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Creative Type</label>
              <select
                value={creativeType}
                onChange={(e) => setCreativeType(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              >
                {CREATIVE_TYPES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={mutation.isPending}
              className="px-4 py-2 font-bold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={mutation.isPending}
              className="px-4 py-2 font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-sm transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{mutation.isPending ? "Saving..." : "Register Ad"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
