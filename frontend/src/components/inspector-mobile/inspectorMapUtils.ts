import {
  computeMetrics,
  haversineKm,
  SiteInspectionRecord,
  SiteInspectionServiceItem,
} from "../../lib/siteInspection";

export const GLOBE_INTRO_STORAGE_KEY = "nexus_inspector_globe_seen_date";

export interface LatLng {
  lat: number;
  lng: number;
}

export interface DestinationTravelSummary {
  coords: LatLng | null;
  originCoords: LatLng | null;
  distanceKm: number | null;
  driveMinutes: number | null;
  distanceLabel: string;
  driveTimeLabel: string;
}

export interface CardDistanceSummary {
  baseKm: number;
  baseKmLabel: string;
  totalCycleKm: number;
  cycleLabel: string;
  estFuelLitres: number;
  fuelLabel: string;
}

export function getLocalDateKey(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

export function shouldShowGlobeIntro(now: Date = new Date()): boolean {
  if (prefersReducedMotion()) return false;
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(GLOBE_INTRO_STORAGE_KEY) !== getLocalDateKey(now);
  } catch {
    return true;
  }
}

export function markGlobeIntroSeen(now: Date = new Date()): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(GLOBE_INTRO_STORAGE_KEY, getLocalDateKey(now));
  } catch {
    // Ignore storage quota errors
  }
}

export function getInspectionCoords(ins?: Partial<SiteInspectionRecord> | null): LatLng | null {
  if (!ins) return null;
  const rawLat = ins.latitude ?? ins.siteLatitudeHint;
  const rawLng = ins.longitude ?? ins.siteLongitudeHint;
  if (rawLat == null || rawLng == null) return null;
  const lat = Number(rawLat);
  const lng = Number(rawLng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) {
    return null;
  }
  return { lat, lng };
}

export function formatDriveMinutes(minutes: number | null | undefined): string {
  if (minutes == null || !Number.isFinite(minutes) || minutes <= 0) return "Est. unavailable";
  const rounded = Math.max(1, Math.round(minutes));
  if (rounded < 60) return `${rounded} min`;
  const hrs = Math.floor(rounded / 60);
  const rem = rounded % 60;
  return rem > 0 ? `${hrs}h ${rem}m` : `${hrs}h`;
}

/**
 * Selects the single destination shown on Map Home:
 * 1) Active in-progress visit, or
 * 2) Stop #1 from optimized route, or
 * 3) First active To-do inspection.
 */
export function selectFeaturedDestination(
  inspections: SiteInspectionRecord[],
  activeVisit: SiteInspectionRecord | null | undefined,
  sequenceMap?: Map<string, { stopNumber: number; distanceKm?: number; minutes?: number }>
): SiteInspectionRecord | null {
  if (activeVisit) return activeVisit;

  const todo = inspections.filter(
    (ins) =>
      !["APPROVED", "CANCELLED", "SUBMITTED"].includes(ins.status) &&
      ins.assignmentState !== "DECLINED"
  );
  if (todo.length === 0) return null;

  if (sequenceMap && sequenceMap.size > 0) {
    const sorted = [...todo].sort(
      (a, b) => (sequenceMap.get(a.id)?.stopNumber ?? 999) - (sequenceMap.get(b.id)?.stopNumber ?? 999)
    );
    return sorted[0];
  }

  return todo[0];
}

export function computeDestinationTravel(
  ins: Partial<SiteInspectionRecord> | null | undefined,
  liveDriverCoords: LatLng | null | undefined,
  bases: Array<{ id: string; latitude?: number; longitude?: number }>,
  routeOverride?: { distanceKm?: number; minutes?: number } | null
): DestinationTravelSummary {
  const destCoords = getInspectionCoords(ins);
  const matchedBase =
    bases.find((b) => b.id === ins?.baseId) ||
    (ins?.base?.latitude != null ? ins.base : null) ||
    bases[0];

  const originCoords: LatLng | null =
    liveDriverCoords ??
    (matchedBase && matchedBase.latitude != null && matchedBase.longitude != null
      ? { lat: Number(matchedBase.latitude), lng: Number(matchedBase.longitude) }
      : null);

  if (routeOverride?.distanceKm != null && routeOverride.distanceKm > 0) {
    const mins =
      routeOverride.minutes != null && routeOverride.minutes > 0
        ? Math.round(routeOverride.minutes)
        : Math.max(1, Math.round((routeOverride.distanceKm / 65) * 60));
    return {
      coords: destCoords,
      originCoords,
      distanceKm: Math.round(routeOverride.distanceKm * 10) / 10,
      driveMinutes: mins,
      distanceLabel: `${Math.round(routeOverride.distanceKm * 10) / 10} km`,
      driveTimeLabel: formatDriveMinutes(mins),
    };
  }

  let distKm: number | null = null;
  if (destCoords && originCoords) {
    distKm = haversineKm(originCoords.lat, originCoords.lng, destCoords.lat, destCoords.lng);
  } else if (ins?.mobilizationKm != null && Number(ins.mobilizationKm) > 0) {
    distKm = Math.round(Number(ins.mobilizationKm) * 10) / 10;
  } else if (ins?.baseToSiteStraightKm != null && Number(ins.baseToSiteStraightKm) > 0) {
    distKm = Math.round(Number(ins.baseToSiteStraightKm) * 10) / 10;
  }

  const mins = distKm != null && distKm > 0 ? Math.max(1, Math.round((distKm / 65) * 60)) : null;

  return {
    coords: destCoords,
    originCoords,
    distanceKm: distKm,
    driveMinutes: mins,
    distanceLabel: distKm != null ? `${distKm} km` : "Distance pending",
    driveTimeLabel: mins != null ? formatDriveMinutes(mins) : "GPS required",
  };
}

/**
 * Computes consistent real one-way, round-trip cycle, and diesel estimates per site
 * (eliminating legacy 24/48/198/79.2 static fallbacks).
 */
export function computeCardDistanceSummary(
  ins: Partial<SiteInspectionRecord>,
  bases: Array<{ id: string; latitude?: number; longitude?: number }>,
  liveServicesOverride?: SiteInspectionServiceItem[]
): CardDistanceSummary {
  const coords = getInspectionCoords(ins);
  const matchedBase =
    bases.find((b) => b.id === ins.baseId) ||
    (ins.base?.latitude != null ? ins.base : null) ||
    bases[0];

  const calculatedStraight =
    coords && matchedBase?.latitude != null && matchedBase?.longitude != null
      ? haversineKm(Number(matchedBase.latitude), Number(matchedBase.longitude), coords.lat, coords.lng)
      : 0;

  const oneWayKm =
    ins.mobilizationKm != null && Number(ins.mobilizationKm) > 0
      ? Math.round(Number(ins.mobilizationKm) * 10) / 10
      : ins.baseToSiteStraightKm != null && Number(ins.baseToSiteStraightKm) > 0
      ? Math.round(Number(ins.baseToSiteStraightKm) * 10) / 10
      : calculatedStraight;

  const servicesToUse = liveServicesOverride ?? ins.services ?? [];
  const computed = computeMetrics(oneWayKm, servicesToUse);

  const hasLiveOverride = Array.isArray(liveServicesOverride) || Number(ins.mobilizationKm) > 0;
  const totalCycleKm =
    !hasLiveOverride && ins.totalCycleKm != null && Number(ins.totalCycleKm) > 0
      ? Math.round(Number(ins.totalCycleKm) * 10) / 10
      : computed.totalCycleKm;

  const estFuelLitres =
    !hasLiveOverride && ins.estFuelLitres != null && Number(ins.estFuelLitres) > 0
      ? Math.round(Number(ins.estFuelLitres) * 10) / 10
      : Math.round(totalCycleKm * 0.4 * 10) / 10;

  return {
    baseKm: oneWayKm,
    baseKmLabel: oneWayKm > 0 ? `${oneWayKm} km` : coords ? "0 km" : "Pending GPS",
    totalCycleKm,
    cycleLabel: totalCycleKm > 0 ? `${totalCycleKm} km` : "0 km",
    estFuelLitres,
    fuelLabel: estFuelLitres > 0 ? `~${estFuelLitres}L Diesel` : "0L",
  };
}

export function buildNavigationUrl(ins?: Partial<SiteInspectionRecord> | null): string | null {
  if (!ins) return null;
  const coords = getInspectionCoords(ins);
  if (coords) {
    return `https://www.google.com/maps/dir/?api=1&destination=${coords.lat},${coords.lng}&travelmode=driving`;
  }
  const query = ins.siteAddress || ins.siteAreaName || ins.siteName;
  if (query && String(query).trim()) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(String(query).trim())}`;
  }
  return null;
}

export function buildWhatsAppUrl(ins?: Partial<SiteInspectionRecord> | null): string | null {
  if (!ins?.clientRepPhone) return null;
  const cleanDigits = String(ins.clientRepPhone).replace(/\D/g, "");
  if (!cleanDigits) return null;
  const text = `Hello ${ins.clientRepName || "Client"}, I am the Nexus site inspector assigned for inspection ${ins.inspectionNumber || ""}. Could you please share your site gate number or WhatsApp live location pin?`;
  return `https://wa.me/${cleanDigits}?text=${encodeURIComponent(text)}`;
}
