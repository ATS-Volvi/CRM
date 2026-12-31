import React, { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Navigation, Play, ClipboardList, WifiOff, MapPinOff, Zap, RefreshCw } from "lucide-react";
import { SiteInspectionRecord } from "../../lib/siteInspection";
import { ClientRouteResult } from "../../utils/routeOptimizer";
import {
  buildNavigationUrl,
  computeDestinationTravel,
  getInspectionCoords,
  LatLng,
} from "./inspectorMapUtils";
import { MiniGlobe } from "./MiniGlobe";

const ROUTE_DEFAULT_COLOR = "#DAF1DE";
const ROUTE_OPTIMIZED_COLOR = "#F59E0B";

interface InspectorMapHomeProps {
  destination: SiteInspectionRecord | null;
  activeVisit: SiteInspectionRecord | null;
  inspections: SiteInspectionRecord[];
  routeResult: ClientRouteResult | null;
  driverCoords: LatLng | null;
  bases: Array<{ id: string; name?: string; latitude?: number; longitude?: number }>;
  isOnline: boolean;
  todoCount: number;
  isLoading: boolean;
  isOptimizing?: boolean;
  onOptimizeRoute?: () => void;
  onResumeVisit: (inspection: SiteInspectionRecord) => void;
  onOpenAllDuties: () => void;
}

export const InspectorMapHome: React.FC<InspectorMapHomeProps> = ({
  destination,
  activeVisit,
  inspections,
  routeResult,
  driverCoords,
  bases,
  isOnline,
  todoCount,
  isLoading,
  isOptimizing = false,
  onOptimizeRoute,
  onResumeVisit,
  onOpenAllDuties,
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const [osrmSummary, setOsrmSummary] = useState<{ distanceKm?: number; minutes?: number } | null>(null);
  const [showComparison, setShowComparison] = useState(true);

  const travel = computeDestinationTravel(destination, driverCoords, bases, osrmSummary);
  const navUrl = buildNavigationUrl(destination);

  // Active stops with valid coordinates to show where the inspector needs to go
  const todoStopsWithCoords = useMemo(() => {
    const activeList = inspections.filter(
      (ins) =>
        !["APPROVED", "CANCELLED", "SUBMITTED"].includes(ins.status) &&
        ins.assignmentState !== "DECLINED"
    );
    return activeList
      .map((ins) => ({ ins, coords: getInspectionCoords(ins) }))
      .filter((item): item is { ins: SiteInspectionRecord; coords: LatLng } => Boolean(item.coords));
  }, [inspections]);

  // Ordered optimized waypoints with valid coordinates when optimization is active
  const optimizedStops = useMemo(() => {
    if (!routeResult?.optimizedOrder?.length) return [];
    return routeResult.optimizedOrder
      .map((wp, idx) => {
        const lat = Number(wp.latitude);
        const lng = Number(wp.longitude);
        if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) {
          return null;
        }
        return { wp, stopNumber: idx + 1, coords: { lat, lng } };
      })
      .filter(
        (item): item is { wp: ClientRouteResult["optimizedOrder"][number]; stopNumber: number; coords: LatLng } =>
          Boolean(item)
      );
  }, [routeResult]);

  const isOptimizedActive = optimizedStops.length >= 2;
  const hasRealMap = Boolean(
    isOnline && (travel.coords || todoStopsWithCoords.length > 0 || optimizedStops.length > 0 || driverCoords)
  );
  const canOptimize = Boolean(onOptimizeRoute && todoStopsWithCoords.length >= 2 && !isOptimizedActive);

  // Stable key so map only rebuilds when coordinates, active destination, or optimization state change
  const stopKey = useMemo(
    () =>
      todoStopsWithCoords
        .map((s) => `${s.ins.id}:${s.coords.lat.toFixed(4)},${s.coords.lng.toFixed(4)}`)
        .join("|"),
    [todoStopsWithCoords]
  );

  const optimizedKey = useMemo(
    () =>
      optimizedStops
        .map((s) => `${s.stopNumber}:${s.wp.id}:${s.coords.lat.toFixed(4)},${s.coords.lng.toFixed(4)}`)
        .join("|"),
    [optimizedStops]
  );

  useEffect(() => {
    setOsrmSummary(null);

    if (!hasRealMap || !mapContainerRef.current) {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
      return;
    }

    const dest = travel.coords;
    const fallbackMappedStop = !dest ? todoStopsWithCoords[0] ?? null : null;
    const routeTargetCoords = dest ?? fallbackMappedStop?.coords ?? null;
    const orig = travel.originCoords;
    const isLiveGps = Boolean(driverCoords);

    if (mapInstanceRef.current) {
      mapInstanceRef.current.remove();
      mapInstanceRef.current = null;
    }

    const map = L.map(mapContainerRef.current, {
      zoomControl: false,
      attributionControl: true,
    });
    mapInstanceRef.current = map;

    L.tileLayer(
      "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
      {
        attribution: "Tiles &copy; Esri",
        maxZoom: 19,
      }
    ).addTo(map);

    const boundsPoints: L.LatLngExpression[] = [];

    // 1. Current location (GPS) or Base origin marker with clear pulsing ring
    if (orig) {
      const originLabel = isLiveGps ? "You" : "Base";
      const originIcon = L.divIcon({
        className: "",
        iconSize: [28, 28],
        iconAnchor: [14, 14],
        html: `<div style="position:relative;width:28px;height:28px;display:flex;align-items:center;justify-content:center;">
          <div style="position:absolute;inset:0;border-radius:9999px;background:rgba(56,189,248,0.32);border:1.5px solid rgba(255,255,255,0.65);"></div>
          <div style="position:relative;width:13px;height:13px;border-radius:9999px;background:#0EA5E9;border:2.5px solid #FFFFFF;box-shadow:0 2px 6px rgba(11,43,38,0.55);"></div>
        </div>`,
      });
      L.marker([orig.lat, orig.lng], { icon: originIcon, zIndexOffset: 900 })
        .bindTooltip(originLabel, { direction: "top", offset: [0, -10] })
        .addTo(map);
      boundsPoints.push([orig.lat, orig.lng]);
    }

    // 2. Render all stops ("where and all will have to go")
    if (isOptimizedActive) {
      optimizedStops.forEach(({ wp, stopNumber, coords }) => {
        const isCurrent = destination?.id === wp.id;
        const pinHtml = isCurrent
          ? `<div style="width:32px;height:32px;border-radius:9999px;background:${ROUTE_OPTIMIZED_COLOR};color:#0B2B26;border:3px solid #FFFFFF;box-shadow:0 3px 10px rgba(0,0,0,0.45);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:13px;font-family:Poppins,sans-serif;">${stopNumber}</div>`
          : `<div style="width:26px;height:26px;border-radius:9999px;background:${ROUTE_OPTIMIZED_COLOR};color:#0B2B26;border:2px solid #0B2B26;box-shadow:0 2px 8px rgba(0,0,0,0.4);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:11px;font-family:Poppins,sans-serif;">${stopNumber}</div>`;

        const stopIcon = L.divIcon({
          className: "",
          iconSize: isCurrent ? [32, 32] : [26, 26],
          iconAnchor: isCurrent ? [16, 16] : [13, 13],
          html: pinHtml,
        });
        L.marker([coords.lat, coords.lng], { icon: stopIcon, zIndexOffset: isCurrent ? 850 : 600 })
          .bindTooltip(`${stopNumber}. ${wp.clientName || wp.siteName || wp.inspectionNumber}`, {
            direction: "top",
            offset: [0, -12],
          })
          .addTo(map);
        boundsPoints.push([coords.lat, coords.lng]);
      });
    } else {
      // Unoptimized view: render all pending/todo stops so inspector sees the full workload
      todoStopsWithCoords.forEach(({ ins, coords }) => {
        const isFeatured =
          destination?.id === ins.id || (!dest && fallbackMappedStop?.ins.id === ins.id);
        if (isFeatured) {
          const destIcon = L.divIcon({
            className: "",
            iconSize: [34, 42],
            iconAnchor: [17, 42],
            html: `<svg width="34" height="42" viewBox="0 0 34 42" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M17 1C8.71573 1 2 7.71573 2 16C2 26.8 17 41 17 41C17 41 32 26.8 32 16C32 7.71573 25.2843 1 17 1Z" fill="#DAF1DE" stroke="#163832" stroke-width="2.5"/>
              <circle cx="17" cy="16" r="5.5" fill="#163832"/>
            </svg>`,
          });
          L.marker([coords.lat, coords.lng], { icon: destIcon, zIndexOffset: 850 })
            .bindTooltip(ins.clientOrganization || ins.siteName || ins.inspectionNumber, {
              direction: "top",
              offset: [0, -34],
            })
            .addTo(map);
        } else {
          const stopIcon = L.divIcon({
            className: "",
            iconSize: [22, 22],
            iconAnchor: [11, 11],
            html: `<div style="width:22px;height:22px;border-radius:9999px;background:#FFFFFF;border:2.5px solid #163832;box-shadow:0 2px 6px rgba(11,43,38,0.45);display:flex;align-items:center;justify-content:center;">
              <div style="width:7px;height:7px;border-radius:9999px;background:#235347;"></div>
            </div>`,
          });
          L.marker([coords.lat, coords.lng], { icon: stopIcon, zIndexOffset: 500 })
            .bindTooltip(ins.clientOrganization || ins.siteName || ins.inspectionNumber, {
              direction: "top",
              offset: [0, -10],
            })
            .addTo(map);
        }
        boundsPoints.push([coords.lat, coords.lng]);
      });

      // Ensure featured destination pin still renders even if not in todo list (e.g. edge status)
      if (dest && !todoStopsWithCoords.some((s) => s.ins.id === destination?.id)) {
        const destIcon = L.divIcon({
          className: "",
          iconSize: [34, 42],
          iconAnchor: [17, 42],
          html: `<svg width="34" height="42" viewBox="0 0 34 42" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M17 1C8.71573 1 2 7.71573 2 16C2 26.8 17 41 17 41C17 41 32 26.8 32 16C32 7.71573 25.2843 1 17 1Z" fill="#DAF1DE" stroke="#163832" stroke-width="2.5"/>
            <circle cx="17" cy="16" r="5.5" fill="#163832"/>
          </svg>`,
        });
        L.marker([dest.lat, dest.lng], { icon: destIcon, zIndexOffset: 850 }).addTo(map);
        boundsPoints.push([dest.lat, dest.lng]);
      }
    }

    // 3. Draw fallback straight/multi-stop polyline and fetch OSRM road geometry
    const controller = new AbortController();
    let fallbackLine: L.Polyline | null = null;

    if (isOptimizedActive) {
      // Draw faint dashed GREEN original (unoptimized) route underneath for visual comparison
      if (showComparison && todoStopsWithCoords.length >= 2) {
        const originalPts: LatLng[] = [
          ...(orig ? [orig] : []),
          ...todoStopsWithCoords.map((s) => s.coords),
        ];
        const origFallback = L.polyline(
          originalPts.map((pt) => [pt.lat, pt.lng] as L.LatLngExpression),
          {
            color: "#22C55E",
            weight: 3.5,
            opacity: 0.72,
            dashArray: "6 8",
          }
        ).addTo(map);

        const origParam = originalPts.map((pt) => `${pt.lng},${pt.lat}`).join(";");
        fetch(`https://router.project-osrm.org/route/v1/driving/${origParam}?overview=full&geometries=geojson`, {
          signal: controller.signal,
        })
          .then((r) => (r.ok ? r.json() : null))
          .then((data) => {
            if (controller.signal.aborted || !mapInstanceRef.current) return;
            const coords: Array<[number, number]> = data?.routes?.[0]?.geometry?.coordinates || [];
            if (coords.length >= 2) {
              mapInstanceRef.current.removeLayer(origFallback);
              L.polyline(
                coords.map(([lng, lat]) => [lat, lng] as L.LatLngExpression),
                { color: "#22C55E", weight: 3.8, opacity: 0.78, dashArray: "7 7" }
              ).addTo(mapInstanceRef.current);
            }
          })
          .catch(() => {
            // Dashed green straight-line comparison remains visible
          });
      }

      const sequencePts: LatLng[] = [
        ...(orig ? [orig] : []),
        ...optimizedStops.map((s) => s.coords),
      ];

      if (sequencePts.length >= 2) {
        fallbackLine = L.polyline(
          sequencePts.map((pt) => [pt.lat, pt.lng] as L.LatLngExpression),
          {
            color: ROUTE_OPTIMIZED_COLOR,
            weight: 4.5,
            opacity: 0.85,
            dashArray: "8 7",
          }
        ).addTo(map);

        const coordsParam = sequencePts.map((pt) => `${pt.lng},${pt.lat}`).join(";");
        const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${coordsParam}?overview=full&geometries=geojson`;
        fetch(osrmUrl, { signal: controller.signal })
          .then((r) => (r.ok ? r.json() : null))
          .then((data) => {
            if (controller.signal.aborted || !mapInstanceRef.current) return;
            const route = data?.routes?.[0];
            const coords: Array<[number, number]> = route?.geometry?.coordinates || [];
            if (coords.length >= 2) {
              if (fallbackLine) mapInstanceRef.current.removeLayer(fallbackLine);
              const latLngs: L.LatLngExpression[] = coords.map(([lng, lat]) => [lat, lng]);
              L.polyline(latLngs, { color: "#0B2B26", weight: 8, opacity: 0.55 }).addTo(
                mapInstanceRef.current
              );
              const optLine = L.polyline(latLngs, {
                color: ROUTE_OPTIMIZED_COLOR,
                weight: 4.8,
                opacity: 0.98,
              }).addTo(mapInstanceRef.current);
              mapInstanceRef.current.fitBounds(optLine.getBounds(), { padding: [46, 56], maxZoom: 14 });
            }
          })
          .catch(() => {
            // Dashed amber fallback remains visible
          });
      }
    } else if (orig && routeTargetCoords) {
      fallbackLine = L.polyline(
        [
          [orig.lat, orig.lng],
          [routeTargetCoords.lat, routeTargetCoords.lng],
        ],
        {
          color: ROUTE_DEFAULT_COLOR,
          weight: 4,
          opacity: 0.78,
          dashArray: "7 7",
        }
      ).addTo(map);

      const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${orig.lng},${orig.lat};${routeTargetCoords.lng},${routeTargetCoords.lat}?overview=full&geometries=geojson`;
      fetch(osrmUrl, { signal: controller.signal })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (controller.signal.aborted || !mapInstanceRef.current) return;
          const route = data?.routes?.[0];
          const coords: Array<[number, number]> = route?.geometry?.coordinates || [];
          if (coords.length >= 2) {
            if (fallbackLine) mapInstanceRef.current.removeLayer(fallbackLine);
            const latLngs: L.LatLngExpression[] = coords.map(([lng, lat]) => [lat, lng]);
            L.polyline(latLngs, { color: "#0B2B26", weight: 7, opacity: 0.45 }).addTo(
              mapInstanceRef.current
            );
            L.polyline(latLngs, { color: ROUTE_DEFAULT_COLOR, weight: 4.5, opacity: 0.96 }).addTo(
              mapInstanceRef.current
            );
            if (dest && typeof route.distance === "number" && typeof route.duration === "number") {
              setOsrmSummary({
                distanceKm: Math.round((route.distance / 1000) * 10) / 10,
                minutes: Math.max(1, Math.round(route.duration / 60)),
              });
            }
          }
        })
        .catch(() => {
          // Dashed mint fallback remains active cleanly
        });
    }

    // 4. Frame current location + all stops together
    if (boundsPoints.length >= 2) {
      map.fitBounds(L.latLngBounds(boundsPoints), { padding: [46, 56], maxZoom: 14 });
    } else if (boundsPoints.length === 1) {
      map.setView(boundsPoints[0], 13);
    } else if (dest) {
      map.setView([dest.lat, dest.lng], 13);
    }

    return () => {
      controller.abort();
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, [
    hasRealMap,
    destination?.id,
    travel.coords?.lat,
    travel.coords?.lng,
    travel.originCoords?.lat,
    travel.originCoords?.lng,
    Boolean(driverCoords),
    isOptimizedActive,
    showComparison,
    stopKey,
    optimizedKey,
  ]);

  const titleText = destination
    ? destination.clientOrganization || destination.lead?.company || destination.siteName || destination.inspectionNumber
    : isLoading
    ? "Loading route..."
    : "No active destinations";

  const siteLabel = destination
    ? destination.siteAreaName || destination.siteAddress || destination.siteName || "Client Site"
    : "All assigned inspections completed or waiting for dispatch";

  const subtitleParts = destination
    ? [siteLabel, travel.distanceLabel, travel.driveTimeLabel].filter(Boolean).join(" · ")
    : siteLabel;

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[#163832] overflow-hidden">
      {/* Map Area (Hidden cleanly when offline or when no coordinates exist) */}
      {hasRealMap ? (
        <div className="relative flex-1 min-h-[240px] w-full isolate">
          <div ref={mapContainerRef} className="inspector-green-map w-full h-full z-0" />

          {/* Floating Top Controls: On Duty + Optimize/Optimized Badge */}
          <div className="absolute top-3 left-4 right-4 z-20 flex items-center justify-between gap-2 pointer-events-none">
            <div className="pointer-events-auto inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-white text-[#0B2B26] text-xs font-bold shadow-md min-h-[44px]">
              <span className="w-2.5 h-2.5 rounded-full bg-[#163832]" />
              <span>On duty</span>
            </div>

            {isOptimizedActive ? (
              <div className="pointer-events-auto flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowComparison((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-white hover:bg-[#DAF1DE] text-[#0B2B26] text-[11px] font-bold shadow-md min-h-[44px] cursor-pointer transition-colors"
                  title="Toggle green original route comparison"
                >
                  <span
                    className={`w-2.5 h-2.5 rounded-full ${
                      showComparison ? "bg-[#22C55E]" : "bg-[#0B2B26]/25"
                    }`}
                  />
                  <span>{showComparison ? "Compare" : "Yellow only"}</span>
                </button>
                <div className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-[#0B2B26]/90 border border-[#F59E0B] text-white text-xs font-bold shadow-md min-h-[44px]">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#F59E0B]" />
                  <span>
                    {routeResult && routeResult.distanceSavedKm > 0
                      ? `Saved ${routeResult.distanceSavedKm} km`
                      : `Optimized (${optimizedStops.length})`}
                  </span>
                </div>
              </div>
            ) : canOptimize ? (
              <button
                type="button"
                onClick={onOptimizeRoute}
                disabled={isOptimizing}
                className="pointer-events-auto inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#163832] hover:bg-[#235347] border border-[#DAF1DE]/40 text-white text-xs font-bold shadow-md min-h-[44px] cursor-pointer disabled:opacity-60 transition-colors"
              >
                {isOptimizing ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#F59E0B]" />
                ) : (
                  <Zap className="w-3.5 h-3.5 text-[#F59E0B]" />
                )}
                <span>{isOptimizing ? "Routing..." : "Optimize"}</span>
              </button>
            ) : null}
          </div>

          {/* Compact Map Legend above bottom sheet */}
          <div className="absolute bottom-7 left-4 z-20 inline-flex items-center gap-3 px-3 py-1.5 rounded-full bg-[#0B2B26]/85 text-white text-[10px] font-semibold shadow-md pointer-events-none">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#0EA5E9] border border-white" />
              <span>{driverCoords ? "You" : "Base"}</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#DAF1DE] border border-[#163832]" />
              <span>Stops {todoStopsWithCoords.length}</span>
            </span>
            {todoCount > todoStopsWithCoords.length && (
              <span className="text-[#DAF1DE]/80">
                {todoCount - todoStopsWithCoords.length} no GPS
              </span>
            )}
            {isOptimizedActive && showComparison && (
              <span className="inline-flex items-center gap-1.5 text-[#86EFAC]">
                <span className="w-3.5 h-0.5 border-t-2 border-dashed border-[#22C55E]" />
                <span>Original</span>
              </span>
            )}
            {isOptimizedActive && (
              <span className="inline-flex items-center gap-1.5 text-[#FDE68A]">
                <span className="w-3.5 h-1 rounded-full bg-[#F59E0B]" />
                <span>Optimized</span>
              </span>
            )}
          </div>
        </div>
      ) : (
        <div className="relative flex-1 min-h-[240px] w-full bg-[#040A18] overflow-hidden">
          <MiniGlobe
            targetLon={travel.originCoords?.lng ?? 45.08}
            targetLat={travel.originCoords?.lat ?? 23.89}
            label={isOnline ? "Saudi Arabia" : "Offline View"}
            radiusScale={0.34}
          />
          <div className="absolute top-3 left-4 right-4 z-20 flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-white text-[#0B2B26] text-xs font-bold shadow-md min-h-[44px]">
              <span className="w-2.5 h-2.5 rounded-full bg-[#163832]" />
              <span>On duty</span>
            </div>

            {!isOnline ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#235347]/95 text-[#DAF1DE] text-xs font-bold shadow-md min-h-[44px]">
                <WifiOff className="w-3.5 h-3.5" />
                <span>Offline Mode</span>
              </span>
            ) : destination && !travel.coords ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#235347]/95 text-[#DAF1DE] text-xs font-bold shadow-md min-h-[44px]">
                <MapPinOff className="w-3.5 h-3.5" />
                <span>GPS Coords Needed</span>
              </span>
            ) : null}
          </div>
        </div>
      )}

      {/* White Rounded Bottom Destination Sheet */}
      <div
        className={`bg-white px-5 pt-5 pb-4 flex flex-col gap-3.5 relative z-20 ${
          hasRealMap
            ? "rounded-t-[28px] -mt-5 shadow-[0_-10px_28px_rgba(11,43,38,0.16)]"
            : "rounded-t-[28px] -mt-5 shadow-[0_-10px_28px_rgba(11,43,38,0.2)]"
        }`}
      >
        <div className="space-y-1">
          <span className="text-xs font-semibold text-[#235347] block">
            {activeVisit
              ? "Active visit"
              : isOptimizedActive
              ? "Next stop (Optimized)"
              : "Next destination"}
          </span>
          <h1 className="text-2xl font-extrabold text-[#0B2B26] tracking-tight leading-snug truncate">
            {titleText}
          </h1>
          <p className="text-xs font-medium text-[#235347] leading-relaxed line-clamp-2">
            {subtitleParts}
          </p>
        </div>

        {/* Primary CTA Row */}
        {destination && (
          <div className="flex items-center gap-2.5">
            {navUrl ? (
              <a
                href={navUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 min-h-[48px] px-4 py-3 rounded-2xl bg-[#163832] hover:bg-[#235347] text-white text-sm font-bold flex items-center justify-center gap-2 shadow-sm transition-colors active:scale-[0.99] whitespace-nowrap"
              >
                <Navigation className="w-4 h-4 shrink-0" />
                <span>Start navigation</span>
              </a>
            ) : (
              <button
                type="button"
                disabled
                className="flex-1 min-h-[48px] px-4 py-3 rounded-2xl bg-[#DAF1DE]/60 text-[#235347] text-sm font-bold flex items-center justify-center gap-2 opacity-70 cursor-not-allowed whitespace-nowrap"
              >
                <Navigation className="w-4 h-4 shrink-0" />
                <span>Start navigation</span>
              </button>
            )}

            {activeVisit && (
              <button
                type="button"
                onClick={() => onResumeVisit(activeVisit)}
                className="min-h-[48px] px-4 py-3 rounded-2xl bg-white hover:bg-[#DAF1DE]/40 border-2 border-[#163832] text-[#0B2B26] text-sm font-bold flex items-center justify-center gap-1.5 transition-colors active:scale-[0.99] cursor-pointer shrink-0"
              >
                <Play className="w-4 h-4 fill-[#163832] text-[#163832] shrink-0" />
                <span>Resume visit</span>
              </button>
            )}
          </div>
        )}

        {/* All Duties Mint Action Bar */}
        <button
          type="button"
          onClick={onOpenAllDuties}
          className="w-full min-h-[48px] px-4 py-3 rounded-2xl bg-[#DAF1DE] hover:bg-[#DAF1DE]/80 text-[#0B2B26] flex items-center justify-between transition-colors cursor-pointer active:scale-[0.99]"
        >
          <span className="inline-flex items-center gap-2 text-sm font-bold">
            <ClipboardList className="w-4 h-4 text-[#163832]" />
            <span>All duties</span>
          </span>
          <span className="text-sm font-extrabold text-[#163832]">
            To do {todoCount}
          </span>
        </button>
      </div>
    </div>
  );
};
