import { describe, expect, it } from "@jest/globals";
import {
  parseMapLinkOrCoords,
  haversineDistanceKm,
  estimateRoadHaulageKm,
  sortAndGroupFacilities,
  formatFacilityOptionLabel,
} from "../utils/facilityProximity";
import { SiteFacility } from "../lib/siteInspection";

const SAMPLE_FACILITIES: SiteFacility[] = [
  {
    id: "fac-jubail-gen",
    serviceType: "GENERAL",
    name: "Jubail Ind. Waste Landfill #4",
    area: "Jubail",
    region: "Eastern Province",
    lat: 27.08,
    lng: 49.52,
    isActive: true,
  },
  {
    id: "fac-riyadh-gen",
    serviceType: "GENERAL",
    name: "Al-Sulay Landfill Riyadh",
    area: "Riyadh",
    region: "Central Province",
    lat: 24.64,
    lng: 46.84,
    isActive: true,
  },
  {
    id: "fac-neom-gen",
    serviceType: "GENERAL",
    name: "NEOM Tabuk Landfill",
    area: "Neom",
    region: "Tabuk Province",
    lat: 28.01,
    lng: 35.26,
    isActive: true,
  },
  {
    id: "fac-inactive-riyadh",
    serviceType: "GENERAL",
    name: "Closed Riyadh Dump",
    area: "Riyadh",
    region: "Central Province",
    lat: 24.7,
    lng: 46.7,
    isActive: false,
  },
  {
    id: "fac-riyadh-stp",
    serviceType: "SEWAGE",
    name: "Riyadh South STP",
    area: "Riyadh",
    region: "Central Province",
    lat: 24.55,
    lng: 46.75,
    isActive: true,
  },
];

describe("facilityProximity helpers", () => {
  it("parses raw GPS coordinates and Google Maps links cleanly", () => {
    const raw = parseMapLinkOrCoords("24.6412, 46.8401");
    expect(raw.lat).toBeCloseTo(24.6412, 4);
    expect(raw.lng).toBeCloseTo(46.8401, 4);
    expect(raw.source).toBe("COORDINATES");

    const url = parseMapLinkOrCoords("https://www.google.com/maps/place/Test/@24.7136,46.6753,15z");
    expect(url.lat).toBeCloseTo(24.7136, 4);
    expect(url.lng).toBeCloseTo(46.6753, 4);
    expect(url.source).toBe("GOOGLE_MAPS_URL");

    const queryUrl = parseMapLinkOrCoords("https://maps.google.com/?q=16.8892,42.5511");
    expect(queryUrl.lat).toBeCloseTo(16.8892, 4);
    expect(queryUrl.lng).toBeCloseTo(42.5511, 4);
  });

  it("filters active facilities by stream, excludes inactive, and sorts Riyadh closest-first", () => {
    const grouped = sortAndGroupFacilities(SAMPLE_FACILITIES, "GENERAL", {
      lat: 24.5823,
      lng: 46.8821,
      areaHint: "Riyadh Industrial Zone (MODON)",
    });

    expect(grouped.allSorted.map((x) => x.facility.id)).toEqual([
      "fac-riyadh-gen",
      "fac-jubail-gen",
      "fac-neom-gen",
    ]);
    expect(grouped.nearby.map((x) => x.facility.id)).toEqual(["fac-riyadh-gen"]);
    expect(grouped.other.map((x) => x.facility.id)).toEqual(["fac-jubail-gen", "fac-neom-gen"]);

    const label = formatFacilityOptionLabel(grouped.nearby[0]);
    expect(label).toContain("Al-Sulay Landfill Riyadh");
    expect(label).toContain("Riyadh");
    expect(label).toMatch(/~\d+ km/);
  });

  it("computes positive distance and road haulage estimate", () => {
    const dist = haversineDistanceKm(24.7136, 46.6753, 24.64, 46.84);
    expect(dist).toBeGreaterThan(5);
    expect(dist).toBeLessThan(35);
    expect(estimateRoadHaulageKm(dist)).toBeGreaterThanOrEqual(dist);
  });
});
