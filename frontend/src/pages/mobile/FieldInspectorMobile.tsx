import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MasterDataResponse, siteInspectionApi } from "../../api/siteInspection";
import { useAuth } from "../../context/AuthContext";
import { isCapacitorNative, isDemoToolsEnabled, isInspectorAppMode } from "../../lib/appConfig";
import {
  captureNativePhoto,
  checkInspectorPermissions,
  getNativeCoordinates,
  InspectorPermissionStatus,
  registerHardwareBackButton,
  requestAllInspectorPermissions,
} from "../../lib/nativeBridge";
import {
  getOfflinePhotosForInspection,
  OfflinePhotoRecord,
  saveOfflinePhoto,
  syncOfflinePhotos,
} from "../../lib/offlinePhotoQueue";
import {
  clearFailedOrConflictActions,
  enqueueOfflineAction,
  getOfflineActions,
  isLikelyNetworkError,
  syncOfflineActions,
} from "../../lib/offlineActionQueue";
import {
  computeMetrics,
  haversineKm,
  SiteFacility,
  SiteInspectionRecord,
  SiteInspectionServiceItem,
} from "../../lib/siteInspection";
import { uploadInspectionPhoto } from "../../lib/siteInspectionUpload";
import { estimateRoadHaulageKm, sortAndGroupFacilities } from "../../utils/facilityProximity";
import { clientOptimizeDailyRoute, ClientRouteResult } from "../../utils/routeOptimizer";
import { GlobeIntroOverlay } from "../../components/inspector-mobile/GlobeIntroOverlay";
import { InspectorBottomNav } from "../../components/inspector-mobile/InspectorBottomNav";
import { InspectorDutiesList, TabFilter } from "../../components/inspector-mobile/InspectorDutiesList";
import { InspectorMapHome } from "../../components/inspector-mobile/InspectorMapHome";
import { InspectorModals } from "../../components/inspector-mobile/InspectorModals";
import { InspectorPermissionsSheet } from "../../components/inspector-mobile/InspectorPermissionsSheet";
import { InspectorProfileView } from "../../components/inspector-mobile/InspectorProfileView";
import { InspectorSurveyCockpit } from "../../components/inspector-mobile/InspectorSurveyCockpit";
import { MobilePreviewPhoto } from "../../components/inspector-mobile/MobileAttachmentThumbnail";
import {
  computeCardDistanceSummary,
  computeDestinationTravel,
  LatLng,
  selectFeaturedDestination,
  shouldShowGlobeIntro,
} from "../../components/inspector-mobile/inspectorMapUtils";

const DEFAULT_BASES = [
  { id: "11111111-1111-4111-a111-111111111111", code: "JUBAIL", name: "Jubail Operations Base", region: "Eastern Province", latitude: 27.0, longitude: 49.65 },
  { id: "22222222-2222-4222-a222-222222222222", code: "JAFURAH", name: "Jafurah Operations Base", region: "Eastern Province", latitude: 25.55, longitude: 49.85 },
  { id: "33333333-3333-4333-a333-333333333333", code: "YANBU", name: "Yanbu Operations Base", region: "Western Province", latitude: 24.09, longitude: 38.06 },
  { id: "44444444-4444-4444-a444-444444444444", code: "RIYADH", name: "Riyadh Operations Base", region: "Central Province", latitude: 24.71, longitude: 46.68 },
];

const DEFAULT_FACILITIES: SiteFacility[] = [
  { id: "f1010000-0000-4000-a000-000000000001", serviceType: "SEWAGE", name: "Ras Tanura STP", area: "Ras Tanura", lat: 26.65, lng: 50.15, isActive: true },
  { id: "f1020000-0000-4000-a000-000000000002", serviceType: "SEWAGE", name: "Jubail Industrial Wastewater Treatment Plant", area: "Jubail", lat: 27.02, lng: 49.58, isActive: true },
  { id: "f1030000-0000-4000-a000-000000000003", serviceType: "SEWAGE", name: "Yanbu Municipal Wastewater Facility", area: "Yanbu", lat: 24.05, lng: 38.12, isActive: true },
  { id: "f2010000-0000-4000-a000-000000000001", serviceType: "GENERAL", name: "Jubail Ind. Waste Landfill #4", area: "Jubail", lat: 27.08, lng: 49.52, isActive: true },
  { id: "f2020000-0000-4000-a000-000000000002", serviceType: "GENERAL", name: "Dammam Municipal Landfill", area: "Dammam", lat: 26.35, lng: 49.98, isActive: true },
  { id: "f2030000-0000-4000-a000-000000000003", serviceType: "GENERAL", name: "Yanbu Industrial Sanitary Landfill", area: "Yanbu", lat: 23.98, lng: 38.22, isActive: true },
  { id: "f3010000-0000-4000-a000-000000000001", serviceType: "HAZARDOUS", name: "Bee'ah/EDCO Hazmat Complex Jubail", area: "Jubail", lat: 26.96, lng: 49.61, isActive: true },
  { id: "f3020000-0000-4000-a000-000000000002", serviceType: "HAZARDOUS", name: "SEPCO Environmental Services Yanbu", area: "Yanbu", lat: 24.12, lng: 38.02, isActive: true },
  { id: "f3030000-0000-4000-a000-000000000003", serviceType: "HAZARDOUS", name: "National Environmental Preservation Co (BEEA) Jubail", area: "Jubail", lat: 27.04, lng: 49.49, isActive: true },
];

async function compressImageFile(file: File): Promise<File> {
  if (!file.type.startsWith("image/") || file.size < 400 * 1024) {
    return file;
  }
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const MAX_DIM = 1600;
        let width = img.width;
        let height = img.height;
        if (width > height) {
          if (width > MAX_DIM) {
            height = Math.round((height * MAX_DIM) / width);
            width = MAX_DIM;
          }
        } else if (height > MAX_DIM) {
          width = Math.round((width * MAX_DIM) / height);
          height = MAX_DIM;
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx?.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => {
            if (blob) {
              resolve(new File([blob], file.name, { type: "image/jpeg", lastModified: Date.now() }));
            } else {
              resolve(file);
            }
          },
          "image/jpeg",
          0.82
        );
      };
      img.onerror = () => resolve(file);
      img.src = e.target?.result as string;
    };
    reader.onerror = () => resolve(file);
    reader.readAsDataURL(file);
  });
}

export default function FieldInspectorMobile() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, logout } = useAuth();
  const inspectorOnlyMode = isInspectorAppMode();
  const demoToolsEnabled = isDemoToolsEnabled();

  const [showGlobeIntro, setShowGlobeIntro] = useState<boolean>(() => shouldShowGlobeIntro());
  const [bottomNav, setBottomNav] = useState<"duties" | "profile">("duties");
  const [dutiesSubView, setDutiesSubView] = useState<"map" | "list">("map");
  const [activeTab, setActiveTab] = useState<TabFilter>("today");
  const [searchQuery, setSearchQuery] = useState("");
  const [driverCoords, setDriverCoords] = useState<LatLng | null>(null);

  const [declineModalItem, setDeclineModalItem] = useState<SiteInspectionRecord | null>(null);
  const [declineReason, setDeclineReason] = useState("");
  const [declinedIds, setDeclinedIds] = useState<string[]>(() => {
    try {
      const uid = user?.id || "anon";
      const raw = localStorage.getItem(`si_declined_${uid}`);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [scheduleModalItem, setScheduleModalItem] = useState<SiteInspectionRecord | null>(null);
  const [scheduledDateTime, setScheduledDateTime] = useState("");
  const [submissionSuccessModal, setSubmissionSuccessModal] = useState<{
    inspectionNumber: string;
    clientOrganization: string;
  } | null>(null);
  const [dutyAcceptedToast, setDutyAcceptedToast] = useState<{
    inspectionNumber: string;
    clientName: string;
  } | null>(null);

  const [activeSurveyInspection, setActiveSurveyInspection] = useState<SiteInspectionRecord | null>(null);
  const [surveyFormData, setSurveyFormData] = useState<Partial<SiteInspectionRecord>>({});
  const [surveyServices, setSurveyServices] = useState<SiteInspectionServiceItem[]>([]);
  const [surveyFeedback, setSurveyFeedback] = useState<{ text: string; type: "success" | "error" } | null>(null);
  const [selectedPhotoTag, setSelectedPhotoTag] = useState<string>("Gate / Access Point");
  const [isCapturingGps, setIsCapturingGps] = useState(false);
  const [completenessErrors, setCompletenessErrors] = useState<string[]>([]);
  const [previewPhoto, setPreviewPhoto] = useState<MobilePreviewPhoto | null>(null);
  const [slaActionMode, setSlaActionMode] = useState<"waiting" | "more_time" | null>(null);
  const [slaActionReason, setSlaActionReason] = useState("");
  const [slaRequestedHours, setSlaRequestedHours] = useState(4);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== "undefined" ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      setSurveyFeedback({ text: "Network Restored: Online", type: "success" });
      setTimeout(() => setSurveyFeedback(null), 3000);
    };
    const handleOffline = () => {
      setIsOnline(false);
      setSurveyFeedback({ text: "Offline Mode: Edits saved locally", type: "error" });
    };
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  const [permissionStatus, setPermissionStatus] = useState<InspectorPermissionStatus>({
    location: "prompt",
    camera: "prompt",
  });
  const [showPermissionsSheet, setShowPermissionsSheet] = useState(false);
  const [isRequestingPermissions, setIsRequestingPermissions] = useState(false);

  // Check permissions silently on mount without auto-popping OS dialogs over the globe intro.
  // Fetch live GPS immediately if already granted; otherwise show our clean onboarding sheet after login.
  useEffect(() => {
    let active = true;
    const doneKey = `nexus_inspector_permissions_done_${user?.id || "anon"}`;
    const alreadyPrompted = (() => {
      try {
        return localStorage.getItem(doneKey) === "1";
      } catch {
        return false;
      }
    })();

    checkInspectorPermissions()
      .then((status) => {
        if (!active) return;
        setPermissionStatus(status);
        if (status.location === "granted") {
          getNativeCoordinates(5000)
            .then((pos) => {
              if (active) setDriverCoords({ lat: pos.latitude, lng: pos.longitude });
            })
            .catch(() => {});
        }
        const needsAny = status.location !== "granted" || status.camera !== "granted";
        if (needsAny && !alreadyPrompted) {
          setShowPermissionsSheet(true);
        }
      })
      .catch(() => {
        if (active && !alreadyPrompted) setShowPermissionsSheet(true);
      });

    return () => {
      active = false;
    };
  }, [user?.id]);

  const markPermissionsPromptDone = () => {
    try {
      localStorage.setItem(`nexus_inspector_permissions_done_${user?.id || "anon"}`, "1");
    } catch {}
  };

  const handleAllowAllPermissions = async () => {
    setIsRequestingPermissions(true);
    try {
      const result = await requestAllInspectorPermissions();
      setPermissionStatus({ location: result.location, camera: result.camera });
      if (result.coords) {
        setDriverCoords({ lat: result.coords.latitude, lng: result.coords.longitude });
      }
      markPermissionsPromptDone();
      window.setTimeout(() => setShowPermissionsSheet(false), 650);
    } finally {
      setIsRequestingPermissions(false);
    }
  };

  const handleSkipPermissions = () => {
    markPermissionsPromptDone();
    setShowPermissionsSheet(false);
  };

  const [offlinePhotos, setOfflinePhotos] = useState<OfflinePhotoRecord[]>([]);
  const [isSyncingPhotos, setIsSyncingPhotos] = useState(false);
  const [pendingOfflineActions, setPendingOfflineActions] = useState(0);
  const [offlineConflictCount, setOfflineConflictCount] = useState(0);
  const [isSyncingActions, setIsSyncingActions] = useState(false);

  const refreshPendingActions = async () => {
    const list = await getOfflineActions();
    setPendingOfflineActions(list.filter((a) => a.status === "pending").length);
    setOfflineConflictCount(list.filter((a) => a.status === "conflict" || a.status === "failed").length);
  };

  const runOfflineActionSync = async () => {
    if (isSyncingActions) return;
    setIsSyncingActions(true);
    try {
      const res = await syncOfflineActions({
        getInspection: (id) => siteInspectionApi.getInspection(id),
        syncPhotosForInspection: (id) =>
          syncOfflinePhotos(id, async (photo) => {
            const file = new File([photo.blob], photo.fileName, { type: photo.mimeType });
            await uploadInspectionPhoto({
              inspectionId: id,
              file,
              fileName: photo.fileName,
              storageDriver: masterData?.storageDriver,
              tag: photo.tag,
              caption: `${photo.tag} - Synced from offline queue`,
            });
          }),
        accept: (id) => siteInspectionApi.acceptInspection(id),
        startVisit: (id) => siteInspectionApi.startVisit(id),
        saveDraft: (id, data) => siteInspectionApi.saveDraft(id, data),
        submit: (id, data) => siteInspectionApi.submitInspection(id, data),
      });
      await refreshPendingActions();
      if (res.syncedCount > 0) {
        queryClient.invalidateQueries({ queryKey: ["site-inspections"] });
        queryClient.invalidateQueries({ queryKey: ["lead-site-inspection"] });
        setSurveyFeedback({
          text: `Synced ${res.syncedCount} offline action${res.syncedCount > 1 ? "s" : ""}!`,
          type: "success",
        });
        setTimeout(() => setSurveyFeedback(null), 3500);
      } else if (res.conflictCount > 0 || res.failedCount > 0) {
        setSurveyFeedback({
          text: res.errors[0] || "Some offline actions need review.",
          type: "error",
        });
      }
    } finally {
      setIsSyncingActions(false);
    }
  };

  useEffect(() => {
    refreshPendingActions();
  }, []);

  useEffect(() => {
    if (isOnline && pendingOfflineActions > 0 && !isSyncingActions) {
      runOfflineActionSync();
    }
  }, [isOnline]);

  const loadOfflinePhotos = async (id: string) => {
    try {
      const list = await getOfflinePhotosForInspection(id);
      setOfflinePhotos(list);
    } catch {
      setOfflinePhotos([]);
    }
  };

  useEffect(() => {
    if (activeSurveyInspection?.id) {
      const draftKey = `si_local_draft_${activeSurveyInspection.id}`;
      try {
        localStorage.setItem(
          draftKey,
          JSON.stringify({
            formData: surveyFormData,
            services: surveyServices,
            updatedAt: new Date().toISOString(),
          })
        );
      } catch {}
    }
  }, [surveyFormData, surveyServices, activeSurveyInspection]);

  const {
    data: rawInspections = [],
    isLoading,
    isRefetching,
    refetch,
  } = useQuery({
    queryKey: ["site-inspections", "mine"],
    queryFn: () => siteInspectionApi.listInspections({ mine: true }),
    refetchInterval: 5000,
  });

  const inspections = useMemo(
    () =>
      rawInspections.filter(
        (ins) =>
          !declinedIds.includes(ins.id) ||
          Boolean(ins.acceptedAt) ||
          (ins.assignedToId === user?.id && ins.assignmentState === "ASSIGNED")
      ),
    [rawInspections, declinedIds, user?.id]
  );

  const { data: masterData } = useQuery<MasterDataResponse>({
    queryKey: ["site-inspections-master"],
    queryFn: () => siteInspectionApi.getMasterData(),
  });

  const bases = masterData?.bases?.length ? masterData.bases : DEFAULT_BASES;
  const facilities = useMemo(() => {
    const dbFacs = masterData?.facilities || [];
    if (dbFacs.length === 0) return DEFAULT_FACILITIES;
    const typesPresent = new Set(dbFacs.map((f) => f.serviceType));
    const missingFallbacks = DEFAULT_FACILITIES.filter((f) => !typesPresent.has(f.serviceType));
    return [...dbFacs, ...missingFallbacks];
  }, [masterData?.facilities]);

  const currentlyOnSiteInspection = useMemo(() => {
    return (
      inspections.find(
        (ins) => ins.startedAt && !["SUBMITTED", "APPROVED", "CANCELLED"].includes(ins.status)
      ) || null
    );
  }, [inspections]);

  const [routeResult, setRouteResult] = useState<ClientRouteResult | null>(null);
  const [isOptimizing, setIsOptimizing] = useState(false);
  const [showRouteMap, setShowRouteMap] = useState(true);

  const handleOptimizeRoute = async () => {
    const activeCandidates = inspections.filter(
      (ins) => !["APPROVED", "CANCELLED"].includes(ins.status) && ins.assignmentState !== "DECLINED"
    );
    const targetInspections = activeCandidates.length >= 2 ? activeCandidates : filteredInspections;
    if (targetInspections.length < 2) {
      alert("At least 2 inspections are required to calculate an optimal driving route.");
      return;
    }
    setIsOptimizing(true);
    try {
      let startLocation = {
        name: bases[0]?.name || "Operations Base",
        latitude: bases[0]?.latitude ?? 27.0,
        longitude: bases[0]?.longitude ?? 49.65,
      };
      try {
        const livePos = await getNativeCoordinates(3500);
        startLocation = {
          name: "Current GPS Location",
          latitude: livePos.latitude,
          longitude: livePos.longitude,
        };
      } catch {}

      let result: ClientRouteResult;
      try {
        const serverRes = await siteInspectionApi.optimizeRoute({
          inspectionIds: targetInspections.map((c) => c.id),
          startLocation,
          returnToBase: true,
          mode: "SLA_GUARDED",
        });
        result = serverRes.data || serverRes;
      } catch {
        result = clientOptimizeDailyRoute(targetInspections, {
          startLocation,
          returnToBase: true,
          mode: "SLA_GUARDED",
        });
      }
      setRouteResult(result);
    } finally {
      setIsOptimizing(false);
    }
  };

  const sequenceMap = useMemo(() => {
    const map = new Map<string, { stopNumber: number; distanceKm?: number; minutes?: number }>();
    if (!routeResult?.optimizedOrder) return map;
    routeResult.optimizedOrder.forEach((wp, idx) => {
      const leg = routeResult.legs?.find(
        (l) => l.toInspectionId === wp.id || l.toName.includes(wp.siteName) || l.toName.includes(wp.clientName)
      );
      map.set(wp.id, {
        stopNumber: idx + 1,
        distanceKm: leg?.distanceKm,
        minutes: leg?.estimatedMinutes,
      });
    });
    return map;
  }, [routeResult]);

  const filteredInspections = useMemo(() => {
    const list = inspections.filter((ins) => {
      if (activeTab === "today") {
        if (["APPROVED", "CANCELLED"].includes(ins.status)) return false;
        if (ins.assignmentState === "DECLINED") return false;
      } else if (activeTab === "pending") {
        if (ins.acceptedAt || ins.status !== "REQUESTED") return false;
      } else if (activeTab === "in_review") {
        if (ins.status !== "SUBMITTED") return false;
      } else if (activeTab === "approved") {
        if (ins.status !== "APPROVED") return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const num = (ins.inspectionNumber || "").toLowerCase();
        const client = (ins.clientOrganization || ins.lead?.company || "").toLowerCase();
        const site = (ins.siteName || ins.siteAreaName || "").toLowerCase();
        return num.includes(q) || client.includes(q) || site.includes(q);
      }
      return true;
    });

    if (sequenceMap.size > 0) {
      return [...list].sort(
        (a, b) => (sequenceMap.get(a.id)?.stopNumber ?? 999) - (sequenceMap.get(b.id)?.stopNumber ?? 999)
      );
    }
    return list;
  }, [inspections, activeTab, searchQuery, sequenceMap]);

  const activeUnroutedCount = useMemo(() => {
    if (!routeResult?.optimizedOrder) return 0;
    const currentIds = new Set(routeResult.optimizedOrder.map((s) => s.id));
    return filteredInspections.filter(
      (i) => !["APPROVED", "CANCELLED", "SUBMITTED"].includes(i.status) && !currentIds.has(i.id)
    ).length;
  }, [routeResult, filteredInspections]);

  const stats = useMemo(() => {
    const pendingCount = inspections.filter(
      (i) => !i.acceptedAt && (i.status === "REQUESTED" || i.assignmentState === "PENDING_CONFIRMATION")
    ).length;
    const activeCount = inspections.filter(
      (i) => !["APPROVED", "CANCELLED", "SUBMITTED"].includes(i.status) && i.assignmentState !== "DECLINED"
    ).length;
    const inReviewCount = inspections.filter((i) => i.status === "SUBMITTED").length;
    const overdueCount = inspections.filter(
      (i) => i.dueAt && new Date(i.dueAt).getTime() < Date.now() && i.status !== "APPROVED"
    ).length;
    return { pendingCount, activeCount, inReviewCount, overdueCount };
  }, [inspections]);

  const featuredDestination = useMemo(
    () => selectFeaturedDestination(inspections, currentlyOnSiteInspection, sequenceMap),
    [inspections, currentlyOnSiteInspection, sequenceMap]
  );

  const featuredTravel = useMemo(
    () => computeDestinationTravel(featuredDestination, driverCoords, bases),
    [featuredDestination, driverCoords, bases]
  );

  // Mutations
  const acceptMutation = useMutation({
    mutationFn: async (id: string) => {
      if (!navigator.onLine) {
        await enqueueOfflineAction({ inspectionId: id, type: "accept" });
        await refreshPendingActions();
        return { queued: true as const };
      }
      try {
        return await siteInspectionApi.acceptInspection(id);
      } catch (err: any) {
        if (isLikelyNetworkError(err)) {
          await enqueueOfflineAction({ inspectionId: id, type: "accept" });
          await refreshPendingActions();
          return { queued: true as const };
        }
        throw err;
      }
    },
    onSuccess: (updated: any) => {
      if (updated?.queued) {
        setSurveyFeedback({ text: "Offline: Accept queued and will sync when online.", type: "success" });
        setTimeout(() => setSurveyFeedback(null), 3500);
        setActiveTab("today");
        return;
      }
      queryClient.invalidateQueries({ queryKey: ["site-inspections"] });
      queryClient.invalidateQueries({ queryKey: ["lead-site-inspection"] });
      setDutyAcceptedToast({
        inspectionNumber: updated?.inspectionNumber || "Inspection",
        clientName: updated?.clientOrganization || updated?.siteName || "Client Site",
      });
      setActiveTab("today");
    },
    onError: (err: any) => alert("Unable to accept inspection: " + (err.message || "Unknown error")),
  });

  const declineMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      siteInspectionApi.declineInspection(id, reason),
    onSuccess: (_data, variables) => {
      setDeclineModalItem(null);
      setDeclineReason("");
      setDeclinedIds((prev) => {
        const next = prev.includes(variables.id) ? prev : [...prev, variables.id];
        try {
          const uid = user?.id || "anon";
          localStorage.setItem(`si_declined_${uid}`, JSON.stringify(next));
        } catch {}
        return next;
      });
      setRouteResult((prev) => {
        if (!prev?.optimizedOrder) return prev;
        const remaining = prev.optimizedOrder.filter((s) => s.id !== variables.id);
        return remaining.length >= 2 ? { ...prev, optimizedOrder: remaining } : null;
      });
      queryClient.invalidateQueries({ queryKey: ["site-inspections"] });
    },
  });

  const scheduleMutation = useMutation({
    mutationFn: ({ id, scheduledVisitAt }: { id: string; scheduledVisitAt: string }) =>
      siteInspectionApi.scheduleVisit(id, scheduledVisitAt),
    onSuccess: () => {
      setScheduleModalItem(null);
      setScheduledDateTime("");
      queryClient.invalidateQueries({ queryKey: ["site-inspections"] });
    },
  });

  const startVisitMutation = useMutation({
    mutationFn: async (id: string) => {
      if (!navigator.onLine) {
        await enqueueOfflineAction({ inspectionId: id, type: "start_visit" });
        await refreshPendingActions();
        const local = inspections.find((i) => i.id === id);
        return { queued: true as const, local };
      }
      try {
        return await siteInspectionApi.startVisit(id);
      } catch (err: any) {
        if (isLikelyNetworkError(err)) {
          await enqueueOfflineAction({ inspectionId: id, type: "start_visit" });
          await refreshPendingActions();
          const local = inspections.find((i) => i.id === id);
          return { queued: true as const, local };
        }
        throw err;
      }
    },
    onSuccess: (updated: any) => {
      if (updated?.queued) {
        if (updated.local) {
          openSurveyForm({ ...updated.local, startedAt: new Date().toISOString() });
        }
        setSurveyFeedback({ text: "Offline: Check-in queued for auto-sync.", type: "success" });
        setTimeout(() => setSurveyFeedback(null), 3500);
        return;
      }
      queryClient.invalidateQueries({ queryKey: ["site-inspections"] });
      openSurveyForm(updated);
    },
  });

  const saveDraftMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: any }) => {
      const baseUpdatedAt = activeSurveyInspection?.updatedAt || null;
      if (!navigator.onLine) {
        await enqueueOfflineAction({ inspectionId: id, type: "save_draft", payload: data, baseUpdatedAt });
        await refreshPendingActions();
        return { queued: true as const };
      }
      try {
        return await siteInspectionApi.saveDraft(id, data);
      } catch (err: any) {
        if (isLikelyNetworkError(err)) {
          await enqueueOfflineAction({ inspectionId: id, type: "save_draft", payload: data, baseUpdatedAt });
          await refreshPendingActions();
          return { queued: true as const };
        }
        throw err;
      }
    },
    onSuccess: (res: any) => {
      if (res?.queued) {
        setSurveyFeedback({ text: "Offline: Draft queued & will sync when online.", type: "success" });
        setTimeout(() => setSurveyFeedback(null), 3000);
        return;
      }
      setSurveyFeedback({ text: "Draft saved locally & synced to server!", type: "success" });
      queryClient.invalidateQueries({ queryKey: ["site-inspections"] });
      setTimeout(() => setSurveyFeedback(null), 3000);
    },
    onError: (err: any) => {
      setSurveyFeedback({ text: err.message || "Failed to save draft.", type: "error" });
    },
  });

  const submitSurveyMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: any }) => {
      const baseUpdatedAt = activeSurveyInspection?.updatedAt || null;
      if (!navigator.onLine) {
        await enqueueOfflineAction({ inspectionId: id, type: "submit", payload: data, baseUpdatedAt });
        await refreshPendingActions();
        return { queued: true as const };
      }
      try {
        return await siteInspectionApi.submitInspection(id, data);
      } catch (err: any) {
        if (isLikelyNetworkError(err)) {
          await enqueueOfflineAction({ inspectionId: id, type: "submit", payload: data, baseUpdatedAt });
          await refreshPendingActions();
          return { queued: true as const };
        }
        throw err;
      }
    },
    onSuccess: (res: any) => {
      if (res?.queued) {
        setActiveSurveyInspection(null);
        setSurveyFeedback({
          text: "Offline: Submission queued. Photos & survey will sync on reconnect.",
          type: "success",
        });
        setTimeout(() => setSurveyFeedback(null), 4000);
        return;
      }
      queryClient.invalidateQueries({ queryKey: ["site-inspections"] });
      const current = activeSurveyInspection;
      setActiveSurveyInspection(null);
      setSurveyFeedback(null);
      setSubmissionSuccessModal({
        inspectionNumber: current?.inspectionNumber || "Inspection",
        clientOrganization: current?.clientOrganization || current?.siteName || "Client Plant",
      });
    },
    onError: (err: any) => {
      setSurveyFeedback({ text: err.message || "Failed to submit inspection.", type: "error" });
    },
  });

  const waitingOnClientMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      siteInspectionApi.markWaitingOnClient(id, reason),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ["site-inspections"] });
      if (updated) setActiveSurveyInspection(updated);
      setSlaActionMode(null);
      setSlaActionReason("");
      setSurveyFeedback({ text: "SLA clock paused (Waiting on Client).", type: "success" });
      setTimeout(() => setSurveyFeedback(null), 3000);
    },
    onError: (err: any) => {
      setSurveyFeedback({ text: err.message || "Failed to pause SLA clock.", type: "error" });
    },
  });

  const resumeSlaMutation = useMutation({
    mutationFn: (id: string) => siteInspectionApi.resumeFromWaitingOnClient(id),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ["site-inspections"] });
      if (updated) setActiveSurveyInspection(updated);
      setSurveyFeedback({ text: "SLA clock resumed.", type: "success" });
      setTimeout(() => setSurveyFeedback(null), 3000);
    },
    onError: (err: any) => {
      setSurveyFeedback({ text: err.message || "Failed to resume SLA clock.", type: "error" });
    },
  });

  const requestMoreTimeMutation = useMutation({
    mutationFn: ({ id, hours, reason }: { id: string; hours: number; reason: string }) =>
      siteInspectionApi.requestMoreTime(id, hours, reason),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ["site-inspections"] });
      if (updated) setActiveSurveyInspection(updated);
      setSlaActionMode(null);
      setSlaActionReason("");
      setSurveyFeedback({ text: "More-time request submitted for approval.", type: "success" });
      setTimeout(() => setSurveyFeedback(null), 3000);
    },
    onError: (err: any) => {
      setSurveyFeedback({ text: err.message || "Failed to submit extension request.", type: "error" });
    },
  });

  const openSurveyForm = (inspection: SiteInspectionRecord) => {
    setActiveSurveyInspection(inspection);
    setSurveyFeedback(null);
    setCompletenessErrors([]);
    loadOfflinePhotos(inspection.id);

    siteInspectionApi
      .getInspection(inspection.id)
      .then((fresh) => {
        if (fresh) setActiveSurveyInspection(fresh);
      })
      .catch(() => {});

    const draftKey = `si_local_draft_${inspection.id}`;
    const inspectorHomeBaseId = (user as any)?.inspectorProfile?.homeBaseId || (user as any)?.homeBaseId;
    const defaultBase =
      bases.find((b) => b.id === inspection.baseId) ||
      (inspectorHomeBaseId ? bases.find((b) => b.id === inspectorHomeBaseId) : undefined) ||
      bases[0];
    const lat = inspection.latitude ?? (demoToolsEnabled ? 25.08 : undefined);
    const lng = inspection.longitude ?? (demoToolsEnabled ? 48.02 : undefined);
    const calculatedStraight =
      lat != null && lng != null && defaultBase?.latitude != null && defaultBase?.longitude != null
        ? haversineKm(Number(defaultBase.latitude), Number(defaultBase.longitude), Number(lat), Number(lng))
        : 0;

    const initialOneWay =
      inspection.mobilizationKm != null && Number(inspection.mobilizationKm) > 0
        ? Number(inspection.mobilizationKm)
        : inspection.baseToSiteStraightKm != null && Number(inspection.baseToSiteStraightKm) > 0
        ? Number(inspection.baseToSiteStraightKm)
        : calculatedStraight;

    let loadedFormData: Partial<SiteInspectionRecord> = {
      ...inspection,
      baseId: inspection.baseId || defaultBase?.id || "",
      baseName: inspection.baseName || defaultBase?.name || "",
      baseToSiteStraightKm: initialOneWay,
      mobilizationKm: initialOneWay,
      latitude: lat,
      longitude: lng,
      siteAreaName: inspection.siteAreaName || "",
      siteAddress: inspection.siteAddress || "",
      clientOrganization: inspection.clientOrganization || inspection.lead?.company || "",
      clientRepName: inspection.clientRepName || "",
      clientRepPhone: inspection.clientRepPhone || "",
      speedLimitKmh: inspection.speedLimitKmh || 80,
      auditAt: inspection.auditAt ? inspection.auditAt.slice(0, 16) : new Date().toISOString().slice(0, 16),
      accepted: Boolean(inspection.accepted || demoToolsEnabled),
    };

    let loadedServices: SiteInspectionServiceItem[] | null = null;
    try {
      const saved = localStorage.getItem(draftKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.formData) loadedFormData = { ...loadedFormData, ...parsed.formData };
        if (Array.isArray(parsed.services) && parsed.services.length > 0) loadedServices = parsed.services;
      }
    } catch {}

    const types: Array<"SEWAGE" | "GENERAL" | "HAZARDOUS"> = ["SEWAGE", "GENERAL", "HAZARDOUS"];
    const existing = loadedServices || inspection.services || [];
    const hasAnyActive = existing.some((s) => s.isActive);
    const merged = types.map((st, i) => {
      const matchedFacility = sortAndGroupFacilities(facilities, st, {
        lat: loadedFormData.latitude ?? inspection.latitude,
        lng: loadedFormData.longitude ?? inspection.longitude,
        areaHint: inspection.siteAddress || inspection.siteName || inspection.baseName,
      }).allSorted[0]?.facility;
      const found = existing.find((s) => s.serviceType === st);
      if (found) {
        const curFac = facilities.find((f) => f.id === found.facilityId);
        const targetFac = curFac && curFac.serviceType === st ? curFac : matchedFacility;
        const nextDist =
          found.distanceKm && Number(found.distanceKm) > 0
            ? Number(found.distanceKm)
            : targetFac?.lat != null && targetFac?.lng != null && loadedFormData.latitude != null && loadedFormData.longitude != null
            ? estimateRoadHaulageKm(
                haversineKm(
                  Number(loadedFormData.latitude),
                  Number(loadedFormData.longitude),
                  Number(targetFac.lat),
                  Number(targetFac.lng)
                )
              )
            : 0;
        return {
          ...found,
          facilityId: targetFac?.id || found.facilityId || "",
          facilityName: targetFac?.name || found.facilityName || "",
          distanceKm: nextDist,
        };
      }
      return {
        serviceType: st,
        isActive: !hasAnyActive && i === 0,
        facilityId: matchedFacility?.id || "",
        facilityName: matchedFacility?.name || "",
        distanceKm: matchedFacility?.lat != null && lat != null && lng != null
          ? estimateRoadHaulageKm(haversineKm(Number(lat), Number(lng), Number(matchedFacility.lat), Number(matchedFacility.lng)))
          : 0,
        roadCondition: "Good" as const,
        wasteDescription: "",
        estimatedVolume: 50,
        volumeUnit: "m3" as const,
        logisticsNote: "",
      };
    });

    const summary = computeMetrics(Number(loadedFormData.mobilizationKm || loadedFormData.baseToSiteStraightKm || 0), merged);
    setSurveyFormData({
      ...loadedFormData,
      totalCycleKm: loadedFormData.totalCycleKm && Number(loadedFormData.totalCycleKm) > 0 ? loadedFormData.totalCycleKm : summary.totalCycleKm,
      estFuelLitres: loadedFormData.estFuelLitres && Number(loadedFormData.estFuelLitres) > 0 ? loadedFormData.estFuelLitres : summary.estFuelLitres,
    });
    setSurveyServices(merged);
  };

  const sanitizeServicesForSubmission = (services: SiteInspectionServiceItem[]) => {
    const siteCoords = {
      lat: surveyFormData.latitude ?? activeSurveyInspection?.latitude,
      lng: surveyFormData.longitude ?? activeSurveyInspection?.longitude,
      areaHint:
        surveyFormData.siteAddress ??
        activeSurveyInspection?.siteAddress ??
        activeSurveyInspection?.siteName ??
        activeSurveyInspection?.baseName,
    };
    return services.map((s) => {
      const matchingFac = sortAndGroupFacilities(facilities, s.serviceType, siteCoords).allSorted[0]?.facility;
      const curFac = facilities.find((f) => f.id === s.facilityId);
      const validFacility = curFac && curFac.serviceType === s.serviceType ? curFac : matchingFac;
      const computedKm =
        Number(s.distanceKm) > 0
          ? Number(s.distanceKm)
          : validFacility?.lat != null && validFacility?.lng != null && siteCoords.lat != null && siteCoords.lng != null
          ? estimateRoadHaulageKm(
              haversineKm(Number(siteCoords.lat), Number(siteCoords.lng), Number(validFacility.lat), Number(validFacility.lng))
            )
          : 0;
      const targetFacId = validFacility?.id || s.facilityId || matchingFac?.id;
      const isDbFacility = Boolean(targetFacId && masterData?.facilities?.some((f) => f.id === targetFacId));
      return {
        ...s,
        facilityId: isDbFacility ? targetFacId : null,
        facilityName: validFacility?.name || s.facilityName || matchingFac?.name || "",
        distanceKm: computedKm,
        roadCondition: s.roadCondition || "Good",
      };
    });
  };

  const handleAutoCaptureGps = async () => {
    setIsCapturingGps(true);
    try {
      const pos = await getNativeCoordinates(15000);
      setIsCapturingGps(false);
      setDriverCoords({ lat: pos.latitude, lng: pos.longitude });
      setSurveyFormData((prev) => {
        const base = bases.find((b) => b.id === prev.baseId) || bases[0];
        const straight =
          base?.latitude != null && base?.longitude != null
            ? haversineKm(Number(base.latitude), Number(base.longitude), pos.latitude, pos.longitude)
            : Number(prev.baseToSiteStraightKm || 0);
        const mob = Number(prev.mobilizationKm) > 0 ? Number(prev.mobilizationKm) : straight;
        const { totalCycleKm, estFuelLitres } = computeMetrics(mob, surveyServices);
        return {
          ...prev,
          latitude: pos.latitude,
          longitude: pos.longitude,
          baseToSiteStraightKm: straight,
          mobilizationKm: mob,
          totalCycleKm,
          estFuelLitres,
        };
      });
      const accLabel = pos.accuracy ? ` (±${Math.round(pos.accuracy)}m)` : "";
      setSurveyFeedback({ text: `GPS coordinates captured${accLabel}`, type: "success" });
      setTimeout(() => setSurveyFeedback(null), 3000);
    } catch (err: any) {
      setIsCapturingGps(false);
      alert(`Could not capture GPS: ${err?.message || "Permission denied"}. Please check location permissions.`);
    }
  };

  const processAndUploadCapturedFile = async (file: File) => {
    if (!activeSurveyInspection) return;
    try {
      setSurveyFeedback({ text: "Optimizing & compressing photo...", type: "success" });
      const compressed = await compressImageFile(file);

      if (!isOnline) {
        await saveOfflinePhoto(activeSurveyInspection.id, compressed, compressed.name, selectedPhotoTag);
        await loadOfflinePhotos(activeSurveyInspection.id);
        setSurveyFeedback({ text: "Offline Mode: Photo saved to device queue!", type: "success" });
        setTimeout(() => setSurveyFeedback(null), 3000);
        return;
      }

      try {
        setSurveyFeedback({ text: "Uploading photo...", type: "success" });
        await uploadInspectionPhoto({
          inspectionId: activeSurveyInspection.id,
          file: compressed,
          fileName: compressed.name,
          storageDriver: masterData?.storageDriver,
          tag: selectedPhotoTag,
          caption: `${selectedPhotoTag} - Captured on site`,
        });
        const fresh = await siteInspectionApi.getInspection(activeSurveyInspection.id);
        setActiveSurveyInspection(fresh);
        setSurveyFeedback({ text: "Photo uploaded & tagged successfully!", type: "success" });
        setTimeout(() => setSurveyFeedback(null), 2500);
      } catch {
        await saveOfflinePhoto(activeSurveyInspection.id, compressed, compressed.name, selectedPhotoTag);
        await loadOfflinePhotos(activeSurveyInspection.id);
        setSurveyFeedback({ text: "Upload timed out: Photo queued offline.", type: "success" });
        setTimeout(() => setSurveyFeedback(null), 3500);
      }
    } catch (err: any) {
      setSurveyFeedback({ text: err.message || "Failed to process photo", type: "error" });
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const file = e.target.files[0];
    e.target.value = "";
    await processAndUploadCapturedFile(file);
  };

  const handleTakePhotoClick = async () => {
    if (isCapacitorNative()) {
      try {
        const nativeFile = await captureNativePhoto(selectedPhotoTag);
        if (nativeFile) {
          await processAndUploadCapturedFile(nativeFile);
        }
        return;
      } catch {}
    }
    fileInputRef.current?.click();
  };

  const handleAddDemoPhoto = async () => {
    if (!activeSurveyInspection) return;
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 640;
      canvas.height = 480;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.fillStyle = "#0B2B26";
        ctx.fillRect(0, 0, 640, 480);
        ctx.fillStyle = "#163832";
        ctx.fillRect(0, 0, 640, 80);
        ctx.fillStyle = "#FFFFFF";
        ctx.font = "bold 22px Poppins, sans-serif";
        ctx.fillText("NEXUS FIELD INSPECTION EVIDENCE", 30, 50);
        ctx.fillStyle = "#DAF1DE";
        ctx.font = "16px monospace";
        ctx.fillText(`Inspection: ${activeSurveyInspection.inspectionNumber}`, 30, 140);
        ctx.fillText(`Category: ${selectedPhotoTag}`, 30, 180);
      }
      canvas.toBlob(
        async (blob) => {
          if (!blob) return;
          const file = new File([blob], `evidence_${Date.now()}.jpg`, { type: "image/jpeg" });
          await processAndUploadCapturedFile(file);
        },
        "image/jpeg",
        0.85
      );
    } catch {}
  };

  const handleSyncOfflinePhotos = async () => {
    if (!activeSurveyInspection || !isOnline || isSyncingPhotos) return;
    setIsSyncingPhotos(true);
    setSurveyFeedback({ text: "Syncing offline photos to server...", type: "success" });

    try {
      const result = await syncOfflinePhotos(activeSurveyInspection.id, async (record) => {
        await uploadInspectionPhoto({
          inspectionId: activeSurveyInspection.id,
          file: record.blob,
          fileName: record.fileName,
          storageDriver: masterData?.storageDriver,
          tag: record.tag,
          caption: `${record.tag} - Synced from offline queue`,
        });
      });

      setIsSyncingPhotos(false);
      await loadOfflinePhotos(activeSurveyInspection.id);
      const fresh = await siteInspectionApi.getInspection(activeSurveyInspection.id);
      setActiveSurveyInspection(fresh);
      setSurveyFeedback({
        text:
          result.syncedCount > 0
            ? `Synced ${result.syncedCount} offline photo(s)!`
            : "All offline photos are synced.",
        type: "success",
      });
      setTimeout(() => setSurveyFeedback(null), 3000);
    } catch (err: any) {
      setIsSyncingPhotos(false);
      setSurveyFeedback({ text: err.message || "Failed to sync photos", type: "error" });
    }
  };

  const handleValidateAndSubmit = async () => {
    if (!activeSurveyInspection) return;
    const errors: string[] = [];

    const baseId = surveyFormData.baseId || bases[0]?.id;
    if (!baseId) errors.push("Please select an Operations Base depot.");

    let workingServices = surveyServices;
    if (workingServices.filter((s) => s.isActive).length === 0 && workingServices.length > 0) {
      workingServices = workingServices.map((s, idx) => (idx === 0 ? { ...s, isActive: true } : s));
      setSurveyServices(workingServices);
    }

    if (surveyFormData.latitude == null || surveyFormData.longitude == null) {
      errors.push("Please capture or enter Site GPS coordinates.");
    }
    if (!String(surveyFormData.clientOrganization || "").trim()) {
      errors.push("Client organization name is required.");
    }
    if (!String(surveyFormData.clientRepName || "").trim()) {
      errors.push("Client representative name is required.");
    }

    const activeServices = sanitizeServicesForSubmission(workingServices).filter((s) => s.isActive);
    for (const svc of activeServices) {
      if (!svc.facilityId && !svc.facilityName) {
        errors.push(`Please select a disposal facility for active ${svc.serviceType} service.`);
      }
      if (!svc.distanceKm || Number(svc.distanceKm) <= 0) {
        errors.push(`Haulage distance must be greater than 0 km for ${svc.serviceType} service.`);
      }
    }

    const totalPhotos = (activeSurveyInspection.attachments?.length || 0) + offlinePhotos.length;
    if (totalPhotos === 0) {
      errors.push("At least one on-site photo must be captured.");
    }

    if (errors.length > 0) {
      setCompletenessErrors(errors);
      setSurveyFeedback({ text: "Please resolve the required items above.", type: "error" });
      return;
    }

    setCompletenessErrors([]);
    const sanitizedServices = sanitizeServicesForSubmission(workingServices);
    const liveSummary = computeCardDistanceSummary(
      { ...activeSurveyInspection, ...surveyFormData },
      bases,
      sanitizedServices
    );
    const payload = {
      ...surveyFormData,
      baseId,
      baseName: surveyFormData.baseName || bases.find((b) => b.id === baseId)?.name || "",
      mobilizationKm: liveSummary.baseKm,
      baseToSiteStraightKm: liveSummary.baseKm,
      totalCycleKm: liveSummary.totalCycleKm,
      estFuelLitres: liveSummary.estFuelLitres,
      services: sanitizedServices,
      accepted: true,
    };
    submitSurveyMutation.mutate({ id: activeSurveyInspection.id, data: payload });
  };

  // Android Hardware Back Button Handling
  useEffect(() => {
    return registerHardwareBackButton(() => {
      if (previewPhoto) {
        setPreviewPhoto(null);
        return true;
      }
      if (slaActionMode) {
        setSlaActionMode(null);
        return true;
      }
      if (declineModalItem) {
        setDeclineModalItem(null);
        return true;
      }
      if (scheduleModalItem) {
        setScheduleModalItem(null);
        return true;
      }
      if (activeSurveyInspection) {
        setActiveSurveyInspection(null);
        return true;
      }
      if (bottomNav === "profile") {
        setBottomNav("duties");
        return true;
      }
      if (dutiesSubView === "list") {
        setDutiesSubView("map");
        return true;
      }
      return false;
    });
  }, [
    previewPhoto,
    slaActionMode,
    declineModalItem,
    scheduleModalItem,
    activeSurveyInspection,
    bottomNav,
    dutiesSubView,
  ]);

  const featuredDestinationName = featuredDestination
    ? featuredDestination.clientOrganization ||
      featuredDestination.lead?.company ||
      featuredDestination.siteName ||
      featuredDestination.inspectionNumber
    : undefined;

  const featuredDestinationMeta = featuredDestination
    ? [
        featuredDestination.siteAreaName || featuredDestination.siteAddress || "Client Site",
        featuredTravel.distanceLabel,
        featuredTravel.driveTimeLabel,
      ]
        .filter(Boolean)
        .join(" · ")
    : undefined;

  return (
    <div
      className={
        inspectorOnlyMode
          ? "mobile-min-dvh bg-[#F6FAF7] flex justify-center font-sans"
          : "mobile-min-dvh bg-[#EAF2EC] flex justify-center sm:py-6 font-sans"
      }
    >
      {/* Phone Frame Container: overflow-hidden & flex-col keeps sticky bottom nav strictly inside frame */}
      <div
        className={
          inspectorOnlyMode
            ? "w-full max-w-lg mobile-dvh bg-white text-[#0B2B26] flex flex-col relative overflow-hidden"
            : "w-full max-w-md mobile-dvh sm:h-[844px] sm:max-h-[844px] bg-white text-[#0B2B26] flex flex-col select-none sm:rounded-[40px] shadow-2xl sm:shadow-[0_25px_70px_-15px_rgba(11,43,38,0.28),0_0_0_10px_#0B2B26] border-x sm:border border-[#235347]/20 relative overflow-hidden"
        }
      >
        {/* Once-per-day 3D Blue Globe Intro Overlay (respects Reduce Motion & has Skip button) */}
        {showGlobeIntro && (
          <GlobeIntroOverlay
            destinationName={featuredDestinationName}
            destinationMeta={featuredDestinationMeta}
            activeVisitExists={Boolean(currentlyOnSiteInspection)}
            todoCount={stats.activeCount}
            onComplete={() => setShowGlobeIntro(false)}
          />
        )}

        {/* One-time post-login Permissions Sheet (GPS + Camera) shown cleanly after globe intro */}
        {!showGlobeIntro && showPermissionsSheet && (
          <InspectorPermissionsSheet
            status={permissionStatus}
            isRequesting={isRequestingPermissions}
            onAllowAll={handleAllowAllPermissions}
            onSkip={handleSkipPermissions}
          />
        )}

        {/* Offline Sync Queue Indicator (only shown when queued actions or conflicts exist) */}
        {(pendingOfflineActions > 0 || offlineConflictCount > 0) && (
          <div className="px-3 py-1.5 bg-amber-50 border-b border-amber-200 flex items-center justify-between gap-2 text-[11px] font-semibold text-amber-900 shrink-0 z-30">
            <span>
              {pendingOfflineActions > 0
                ? `${pendingOfflineActions} offline action${pendingOfflineActions > 1 ? "s" : ""} queued`
                : `${offlineConflictCount} offline sync issue${offlineConflictCount > 1 ? "s" : ""}`}
              {offlineConflictCount > 0 && pendingOfflineActions > 0 ? ` · ${offlineConflictCount} need review` : ""}
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              {isOnline && pendingOfflineActions > 0 && (
                <button
                  type="button"
                  disabled={isSyncingActions}
                  onClick={runOfflineActionSync}
                  className="px-2 py-0.5 rounded-full bg-amber-600 text-white text-[10px] font-bold disabled:opacity-50 cursor-pointer"
                >
                  {isSyncingActions ? "Syncing..." : "Sync Now"}
                </button>
              )}
              {offlineConflictCount > 0 && (
                <button
                  type="button"
                  onClick={async () => {
                    await clearFailedOrConflictActions();
                    await refreshPendingActions();
                  }}
                  className="px-2 py-0.5 rounded-full border border-amber-400 bg-white text-amber-800 text-[10px] font-bold cursor-pointer"
                >
                  Dismiss
                </button>
              )}
            </div>
          </div>
        )}

        {/* Active View Area */}
        {bottomNav === "duties" && dutiesSubView === "map" && (
          <InspectorMapHome
            destination={featuredDestination}
            activeVisit={currentlyOnSiteInspection}
            inspections={inspections}
            routeResult={routeResult}
            driverCoords={driverCoords}
            bases={bases}
            isOnline={isOnline}
            todoCount={stats.activeCount}
            isLoading={isLoading}
            isOptimizing={isOptimizing}
            onOptimizeRoute={handleOptimizeRoute}
            onResumeVisit={openSurveyForm}
            onOpenAllDuties={() => setDutiesSubView("list")}
          />
        )}

        {bottomNav === "duties" && dutiesSubView === "list" && (
          <InspectorDutiesList
            inspections={inspections}
            filteredInspections={filteredInspections}
            activeTab={activeTab}
            setActiveTab={setActiveTab}
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            stats={stats}
            currentlyOnSiteInspection={currentlyOnSiteInspection}
            routeResult={routeResult}
            showRouteMap={showRouteMap}
            setShowRouteMap={setShowRouteMap}
            onResetRoute={() => setRouteResult(null)}
            onOptimizeRoute={handleOptimizeRoute}
            isOptimizing={isOptimizing}
            activeUnroutedCount={activeUnroutedCount}
            sequenceMap={sequenceMap}
            bases={bases}
            isLoading={isLoading}
            isRefetching={isRefetching}
            isOnline={isOnline}
            inspectorOnlyMode={inspectorOnlyMode}
            onRefresh={() => refetch()}
            onBackToMap={() => setDutiesSubView("map")}
            onAcceptDuty={(id) => acceptMutation.mutate(id)}
            acceptPending={acceptMutation.isPending}
            onDeclineDuty={(ins) => setDeclineModalItem(ins)}
            onScheduleDuty={(ins) => setScheduleModalItem(ins)}
            onStartVisit={(id) => startVisitMutation.mutate(id)}
            startVisitPending={startVisitMutation.isPending}
            onOpenCockpit={openSurveyForm}
          />
        )}

        {bottomNav === "profile" && (
          <InspectorProfileView
            user={user}
            baseName={bases[0]?.name || "Operations Base"}
            baseCoords={
              bases[0]?.latitude != null && bases[0]?.longitude != null
                ? { lat: Number(bases[0].latitude), lng: Number(bases[0].longitude) }
                : null
            }
            permissionStatus={permissionStatus}
            onReviewPermissions={() => {
              checkInspectorPermissions()
                .then((s) => setPermissionStatus(s))
                .catch(() => {});
              setShowPermissionsSheet(true);
            }}
            inspectorOnlyMode={inspectorOnlyMode}
            onSwitchToDesktop={() => navigate("/site-inspections")}
            onSignOut={() => {
              logout();
              navigate("/login");
            }}
          />
        )}

        {/* Fixed Inside Frame: Duties & Profile Bottom Navigation */}
        {!activeSurveyInspection && (
          <InspectorBottomNav
            activeTab={bottomNav}
            onSelectDuties={() => {
              if (bottomNav === "duties") {
                setDutiesSubView("map");
              } else {
                setBottomNav("duties");
              }
            }}
            onSelectProfile={() => setBottomNav("profile")}
          />
        )}

        {/* Full-Screen Survey Cockpit */}
        {activeSurveyInspection && (
          <InspectorSurveyCockpit
            inspection={activeSurveyInspection}
            inspectorOnlyMode={inspectorOnlyMode}
            demoToolsEnabled={demoToolsEnabled}
            bases={bases}
            facilities={facilities}
            formData={surveyFormData}
            setFormData={setSurveyFormData}
            services={surveyServices}
            setServices={setSurveyServices}
            feedback={surveyFeedback}
            completenessErrors={completenessErrors}
            selectedPhotoTag={selectedPhotoTag}
            setSelectedPhotoTag={setSelectedPhotoTag}
            offlinePhotos={offlinePhotos}
            isOnline={isOnline}
            isSyncingPhotos={isSyncingPhotos}
            isCapturingGps={isCapturingGps}
            saveDraftPending={saveDraftMutation.isPending}
            submitPending={submitSurveyMutation.isPending}
            waitingPending={waitingOnClientMutation.isPending}
            resumePending={resumeSlaMutation.isPending}
            moreTimePending={requestMoreTimeMutation.isPending}
            slaActionMode={slaActionMode}
            setSlaActionMode={setSlaActionMode}
            slaActionReason={slaActionReason}
            setSlaActionReason={setSlaActionReason}
            slaRequestedHours={slaRequestedHours}
            setSlaRequestedHours={setSlaRequestedHours}
            fileInputRef={fileInputRef}
            onClose={() => setActiveSurveyInspection(null)}
            onSaveDraft={() =>
              saveDraftMutation.mutate({
                id: activeSurveyInspection.id,
                data: {
                  ...surveyFormData,
                  services: sanitizeServicesForSubmission(surveyServices),
                },
              })
            }
            onSubmit={handleValidateAndSubmit}
            onAutoCaptureGps={handleAutoCaptureGps}
            onTakePhotoClick={handleTakePhotoClick}
            onFileInputChange={handlePhotoUpload}
            onAddDemoPhoto={handleAddDemoPhoto}
            onSyncOfflinePhotos={handleSyncOfflinePhotos}
            onPreviewPhoto={(photo) => setPreviewPhoto(photo)}
            onPauseWaitingOnClient={(reason) =>
              waitingOnClientMutation.mutate({ id: activeSurveyInspection.id, reason })
            }
            onResumeSla={() => resumeSlaMutation.mutate(activeSurveyInspection.id)}
            onRequestMoreTime={(hours, reason) =>
              requestMoreTimeMutation.mutate({ id: activeSurveyInspection.id, hours, reason })
            }
          />
        )}

        <InspectorModals
          declineModalItem={declineModalItem}
          declineReason={declineReason}
          setDeclineReason={setDeclineReason}
          onCloseDecline={() => setDeclineModalItem(null)}
          onConfirmDecline={() => {
            if (declineModalItem && declineReason.trim()) {
              declineMutation.mutate({ id: declineModalItem.id, reason: declineReason });
            }
          }}
          declinePending={declineMutation.isPending}
          scheduleModalItem={scheduleModalItem}
          scheduledDateTime={scheduledDateTime}
          setScheduledDateTime={setScheduledDateTime}
          onCloseSchedule={() => setScheduleModalItem(null)}
          onConfirmSchedule={() => {
            if (scheduleModalItem && scheduledDateTime) {
              scheduleMutation.mutate({
                id: scheduleModalItem.id,
                scheduledVisitAt: new Date(scheduledDateTime).toISOString(),
              });
            }
          }}
          schedulePending={scheduleMutation.isPending}
          dutyAcceptedToast={dutyAcceptedToast}
          onCloseDutyAccepted={() => {
            setDutyAcceptedToast(null);
            setActiveTab("today");
          }}
          submissionSuccessModal={submissionSuccessModal}
          onCloseSubmissionSuccess={() => {
            setSubmissionSuccessModal(null);
            setActiveTab("in_review");
            setBottomNav("duties");
            setDutiesSubView("list");
          }}
          previewPhoto={previewPhoto}
          onClosePreviewPhoto={() => setPreviewPhoto(null)}
        />
      </div>
    </div>
  );
}
