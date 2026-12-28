import {
  buildNavigationUrl,
  buildWhatsAppUrl,
  computeCardDistanceSummary,
  computeDestinationTravel,
  formatDriveMinutes,
  getLocalDateKey,
  GLOBE_INTRO_STORAGE_KEY,
  markGlobeIntroSeen,
  selectFeaturedDestination,
  shouldShowGlobeIntro,
} from "../components/inspector-mobile/inspectorMapUtils";
import { SiteInspectionRecord } from "../lib/siteInspection";

describe("Field Inspector Mobile Redesign Helpers", () => {
  const bases = [
    { id: "base-jubail", name: "Jubail Operations Base", latitude: 27.0, longitude: 49.65 },
    { id: "base-riyadh", name: "Riyadh Operations Base", latitude: 24.71, longitude: 46.68 },
  ];

  afterEach(() => {
    delete (global as any).window;
  });

  test("1. Globe intro shows once per day and respects prefers-reduced-motion", () => {
    const store = new Map<string, string>();
    let reducedMotion = false;

    (global as any).window = {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, v),
      },
      matchMedia: () => ({ matches: reducedMotion }),
    };

    const today = new Date("2026-12-28T09:00:00");
    expect(shouldShowGlobeIntro(today)).toBe(true);

    markGlobeIntroSeen(today);
    expect(store.get(GLOBE_INTRO_STORAGE_KEY)).toBe(getLocalDateKey(today));
    expect(shouldShowGlobeIntro(today)).toBe(false);

    // Next day resets cleanly
    const tomorrow = new Date("2026-12-29T08:00:00");
    expect(shouldShowGlobeIntro(tomorrow)).toBe(true);

    // Reduce motion suppresses animation immediately
    reducedMotion = true;
    expect(shouldShowGlobeIntro(tomorrow)).toBe(false);
  });

  test("2. Featured destination prefers active visit, otherwise next route stop or first To-do", () => {
    const ins1 = { id: "1", status: "REQUESTED", assignmentState: "ASSIGNED" } as SiteInspectionRecord;
    const ins2 = { id: "2", status: "DRAFT", startedAt: "2026-12-28T07:00:00Z" } as SiteInspectionRecord;
    const ins3 = { id: "3", status: "APPROVED" } as SiteInspectionRecord;

    const seqMap = new Map([
      ["1", { stopNumber: 1, distanceKm: 14, minutes: 15 }],
      ["2", { stopNumber: 2, distanceKm: 32, minutes: 35 }],
    ]);

    expect(selectFeaturedDestination([ins1, ins2, ins3], ins2, seqMap)?.id).toBe("2");
    expect(selectFeaturedDestination([ins1, ins3], null, seqMap)?.id).toBe("1");

    const seqFlipped = new Map([["1", { stopNumber: 2 }], ["4", { stopNumber: 1 }]]);
    const ins4 = { id: "4", status: "DRAFT" } as SiteInspectionRecord;
    expect(selectFeaturedDestination([ins1, ins4], null, seqFlipped)?.id).toBe("4");
  });

  test("3. Different sites produce distinct real distances & fuel (never hardcoded 198km / 79.2L)", () => {
    const nearbySite: Partial<SiteInspectionRecord> = {
      id: "site-near",
      baseId: "base-jubail",
      latitude: 27.08,
      longitude: 49.58,
      services: [{ serviceType: "SEWAGE", isActive: true, distanceKm: 12 }],
    };

    const farSite: Partial<SiteInspectionRecord> = {
      id: "site-far",
      baseId: "base-riyadh",
      latitude: 25.4,
      longitude: 47.9,
      services: [{ serviceType: "GENERAL", isActive: true, distanceKm: 40 }],
    };

    const noCoordsSite: Partial<SiteInspectionRecord> = {
      id: "site-missing",
      baseId: "base-jubail",
      latitude: null,
      longitude: null,
      services: [],
    };

    const nearSummary = computeCardDistanceSummary(nearbySite, bases);
    const farSummary = computeCardDistanceSummary(farSite, bases);
    const missingSummary = computeCardDistanceSummary(noCoordsSite, bases);

    expect(nearSummary.totalCycleKm).not.toBe(198);
    expect(nearSummary.estFuelLitres).not.toBe(79.2);
    expect(farSummary.totalCycleKm).not.toBe(198);
    expect(farSummary.totalCycleKm).toBeGreaterThan(nearSummary.totalCycleKm);
    expect(farSummary.estFuelLitres).toBeGreaterThan(nearSummary.estFuelLitres);
    expect(missingSummary.baseKmLabel).toBe("Pending GPS");
    expect(missingSummary.cycleLabel).toBe("0 km");
    expect(missingSummary.fuelLabel).toBe("0L");
  });

  test("4. Destination travel computes real distance and drive time from GPS", () => {
    const ins: Partial<SiteInspectionRecord> = {
      id: "dest-1",
      latitude: 27.15,
      longitude: 49.45,
      baseId: "base-jubail",
    };

    const travel = computeDestinationTravel(ins, { lat: 27.0, lng: 49.65 }, bases);
    expect(travel.distanceKm).toBeGreaterThan(15);
    expect(travel.driveMinutes).toBeGreaterThan(10);
    expect(travel.distanceLabel).toContain("km");
    expect(formatDriveMinutes(75)).toBe("1h 15m");
  });

  test("5. Navigation and WhatsApp helpers handle coords and addresses cleanly", () => {
    expect(buildNavigationUrl({ latitude: 24.71, longitude: 46.68 })).toContain("destination=24.71,46.68");
    expect(buildNavigationUrl({ siteAddress: "Riyadh Gate 4" })).toContain("Riyadh%20Gate%204");
    expect(buildWhatsAppUrl({ clientRepPhone: "+966 55 123 4567", inspectionNumber: "SI-1" })).toContain(
      "https://wa.me/966551234567"
    );
  });
});
