import { SiteFacility } from "../lib/siteInspection";

export interface ParsedFacilityCoords {
  lat: number | null;
  lng: number | null;
  source: "COORDINATES" | "GOOGLE_MAPS_URL" | "NONE";
  mapsUrl?: string;
}

export const KNOWN_AREA_DEFAULTS: Array<{
  area: string;
  region: string;
  lat: number;
  lng: number;
}> = [
  { area: "Neom", region: "Tabuk Province", lat: 28.0051, lng: 35.2536 },
  { area: "Jafurah", region: "Eastern Province", lat: 25.2954, lng: 49.8921 },
  { area: "Riyadh", region: "Central Province", lat: 24.7136, lng: 46.6753 },
  { area: "Jubail", region: "Eastern Province", lat: 27.0145, lng: 49.6583 },
  { area: "Jizan", region: "Jazan Province", lat: 16.8892, lng: 42.5511 },
  { area: "Dammam", region: "Eastern Province", lat: 26.4207, lng: 50.0888 },
  { area: "Yanbu", region: "Western Province", lat: 24.0895, lng: 38.0618 },
];

export function parseMapLinkOrCoords(rawInput: string): ParsedFacilityCoords {
  const trimmed = (rawInput || "").trim();
  if (!trimmed) {
    return { lat: null, lng: null, source: "NONE" };
  }

  const cleanCoordStr = trimmed.replace(/[°NSEW]/gi, "");
  const coordRegex =
    /^[-+]?([1-8]?\d(\.\d+)?|90(\.0+)?)[,\s]+[-+]?(180(\.0+)?|((1[0-7]\d)|([1-9]?\d))(\.\d+)?)$/;
  const coordMatch = cleanCoordStr.match(/([-+]?\d{1,2}(?:\.\d+)?)[,\s]+([-+]?\d{1,3}(?:\.\d+)?)/);
  if (coordMatch && coordRegex.test(cleanCoordStr.replace(/\s+/g, " ").trim())) {
    const lat = parseFloat(coordMatch[1]);
    const lng = parseFloat(coordMatch[2]);
    if (lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
      return {
        lat: Math.round(lat * 100000) / 100000,
        lng: Math.round(lng * 100000) / 100000,
        source: "COORDINATES",
        mapsUrl: `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`,
      };
    }
  }

  if (
    trimmed.includes("google.com/maps") ||
    trimmed.includes("maps.google.") ||
    trimmed.includes("maps.app.goo.gl") ||
    trimmed.includes("goo.gl/maps")
  ) {
    const patterns = [
      /@(-?\d+\.\d+),(-?\d+\.\d+)/,
      /[?&](?:q|ll|query)=(-?\d+\.\d+),(-?\d+\.\d+)/,
      /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/,
    ];
    for (const re of patterns) {
      const m = trimmed.match(re);
      if (m) {
        return {
          lat: parseFloat(m[1]),
          lng: parseFloat(m[2]),
          source: "GOOGLE_MAPS_URL",
          mapsUrl: trimmed,
        };
      }
    }
    return { lat: null, lng: null, source: "GOOGLE_MAPS_URL", mapsUrl: trimmed };
  }

  return { lat: null, lng: null, source: "NONE" };
}

export function haversineDistanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

export function estimateRoadHaulageKm(straightKm: number): number {
  if (!Number.isFinite(straightKm) || straightKm <= 0) return 5;
  return Math.max(1, Math.round(straightKm * 1.25));
}

export interface FacilityWithProximity {
  facility: SiteFacility;
  distanceKm: number | null;
  isNearby: boolean;
}

export interface GroupedFacilitiesResult {
  nearby: FacilityWithProximity[];
  other: FacilityWithProximity[];
  allSorted: FacilityWithProximity[];
}

export function sortAndGroupFacilities(
  facilities: SiteFacility[],
  serviceType: "SEWAGE" | "GENERAL" | "HAZARDOUS",
  siteCoords?: { lat?: number | null; lng?: number | null; areaHint?: string | null }
): GroupedFacilitiesResult {
  const hasSiteGps =
    siteCoords?.lat != null &&
    siteCoords?.lng != null &&
    Number.isFinite(Number(siteCoords.lat)) &&
    Number.isFinite(Number(siteCoords.lng));
  const areaHintLower = (siteCoords?.areaHint || "").toLowerCase();

  const matching: FacilityWithProximity[] = facilities
    .filter((f) => f.serviceType === serviceType && f.isActive !== false)
    .map((facility) => {
      const hasFacGps =
        facility.lat != null &&
        facility.lng != null &&
        Number.isFinite(Number(facility.lat)) &&
        Number.isFinite(Number(facility.lng));
      const distanceKm =
        hasSiteGps && hasFacGps
          ? haversineDistanceKm(
              Number(siteCoords!.lat),
              Number(siteCoords!.lng),
              Number(facility.lat),
              Number(facility.lng)
            )
          : null;

      const areaMatchesHint =
        Boolean(areaHintLower && facility.area && areaHintLower.includes(facility.area.toLowerCase())) ||
        Boolean(areaHintLower && facility.name && areaHintLower.includes(facility.name.toLowerCase()));
      const isNearby = areaMatchesHint || (distanceKm !== null && distanceKm <= 120);

      return { facility, distanceKm, isNearby };
    });

  matching.sort((a, b) => {
    if (a.distanceKm !== null && b.distanceKm !== null && a.distanceKm !== b.distanceKm) {
      return a.distanceKm - b.distanceKm;
    }
    if (a.isNearby !== b.isNearby) return a.isNearby ? -1 : 1;
    const areaA = a.facility.area || "";
    const areaB = b.facility.area || "";
    if (areaA !== areaB) return areaA.localeCompare(areaB);
    return a.facility.name.localeCompare(b.facility.name);
  });

  return {
    nearby: matching.filter((item) => item.isNearby),
    other: matching.filter((item) => !item.isNearby),
    allSorted: matching,
  };
}

export function formatFacilityOptionLabel(item: FacilityWithProximity): string {
  const { facility, distanceKm } = item;
  const meta: string[] = [];
  if (facility.area) meta.push(facility.area);
  if (distanceKm !== null) meta.push(`~${distanceKm} km`);
  return meta.length > 0 ? `${facility.name} (${meta.join(" · ")})` : facility.name;
}
