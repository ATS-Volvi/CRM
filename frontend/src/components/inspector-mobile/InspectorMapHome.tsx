import React, { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Navigation, Play, ClipboardList, WifiOff, MapPinOff } from "lucide-react";
import { SiteInspectionRecord } from "../../lib/siteInspection";
import {
  buildNavigationUrl,
  computeDestinationTravel,
  LatLng,
} from "./inspectorMapUtils";

interface InspectorMapHomeProps {
  destination: SiteInspectionRecord | null;
  activeVisit: SiteInspectionRecord | null;
  driverCoords: LatLng | null;
  bases: Array<{ id: string; name?: string; latitude?: number; longitude?: number }>;
  isOnline: boolean;
  todoCount: number;
  isLoading: boolean;
  onResumeVisit: (inspection: SiteInspectionRecord) => void;
  onOpenAllDuties: () => void;
}

export const InspectorMapHome: React.FC<InspectorMapHomeProps> = ({
  destination,
  activeVisit,
  driverCoords,
  bases,
  isOnline,
  todoCount,
  isLoading,
  onResumeVisit,
  onOpenAllDuties,
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const [osrmSummary, setOsrmSummary] = useState<{ distanceKm?: number; minutes?: number } | null>(null);

  const travel = computeDestinationTravel(destination, driverCoords, bases, osrmSummary);
  const hasRealMap = Boolean(isOnline && travel.coords);
  const navUrl = buildNavigationUrl(destination);

  useEffect(() => {
    setOsrmSummary(null);

    if (!hasRealMap || !mapContainerRef.current || !travel.coords) {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
      return;
    }

    const dest = travel.coords;
    const orig = travel.originCoords;

    // Clean any previous map instance cleanly
    if (mapInstanceRef.current) {
      mapInstanceRef.current.remove();
      mapInstanceRef.current = null;
    }

    const map = L.map(mapContainerRef.current, {
      zoomControl: false,
      attributionControl: true,
    });
    mapInstanceRef.current = map;

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap",
      maxZoom: 18,
    }).addTo(map);

    const layers: L.Layer[] = [];

    // Destination mint teardrop SVG pin
    const destIcon = L.divIcon({
      className: "",
      iconSize: [34, 42],
      iconAnchor: [17, 42],
      html: `<svg width="34" height="42" viewBox="0 0 34 42" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M17 1C8.71573 1 2 7.71573 2 16C2 26.8 17 41 17 41C17 41 32 26.8 32 16C32 7.71573 25.2843 1 17 1Z" fill="#DAF1DE" stroke="#163832" stroke-width="2.5"/>
        <circle cx="17" cy="16" r="5.5" fill="#163832"/>
      </svg>`,
    });
    layers.push(L.marker([dest.lat, dest.lng], { icon: destIcon }).addTo(map));

    // Origin GPS / Base marker
    if (orig) {
      const originIcon = L.divIcon({
        className: "",
        iconSize: [22, 22],
        iconAnchor: [11, 11],
        html: `<div style="width:22px;height:22px;border-radius:9999px;background:rgba(218,241,222,0.38);display:flex;align-items:center;justify-content:center;border:2px solid #163832;">
          <div style="width:10px;height:10px;border-radius:9999px;background:#FFFFFF;border:2px solid #163832;"></div>
        </div>`,
      });
      layers.push(L.marker([orig.lat, orig.lng], { icon: originIcon }).addTo(map));
    }

    let fallbackLine: L.Polyline | null = null;
    if (orig) {
      fallbackLine = L.polyline(
        [
          [orig.lat, orig.lng],
          [dest.lat, dest.lng],
        ],
        {
          color: "#DAF1DE",
          weight: 4,
          opacity: 0.75,
          dashArray: "7 7",
        }
      ).addTo(map);
      layers.push(fallbackLine);

      const bounds = L.latLngBounds([
        [orig.lat, orig.lng],
        [dest.lat, dest.lng],
      ]);
      map.fitBounds(bounds, { padding: [46, 56], maxZoom: 14 });
    } else {
      map.setView([dest.lat, dest.lng], 13);
    }

    // Fetch real driving route geometry via OSRM (free public endpoint; keeps dashed line on failure)
    const controller = new AbortController();
    if (orig) {
      const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${orig.lng},${orig.lat};${dest.lng},${dest.lat}?overview=full&geometries=geojson`;
      fetch(osrmUrl, { signal: controller.signal })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (controller.signal.aborted || !mapInstanceRef.current) return;
          const route = data?.routes?.[0];
          const coords: Array<[number, number]> = route?.geometry?.coordinates || [];
          if (coords.length >= 2) {
            if (fallbackLine) {
              mapInstanceRef.current.removeLayer(fallbackLine);
            }
            const latLngs: L.LatLngExpression[] = coords.map(([lng, lat]) => [lat, lng]);
            L.polyline(latLngs, { color: "#0B2B26", weight: 7, opacity: 0.45 }).addTo(mapInstanceRef.current);
            const routeLine = L.polyline(latLngs, { color: "#DAF1DE", weight: 4.5, opacity: 0.96 }).addTo(
              mapInstanceRef.current
            );
            mapInstanceRef.current.fitBounds(routeLine.getBounds(), { padding: [42, 52], maxZoom: 14 });
            if (typeof route.distance === "number" && typeof route.duration === "number") {
              setOsrmSummary({
                distanceKm: Math.round((route.distance / 1000) * 10) / 10,
                minutes: Math.max(1, Math.round(route.duration / 60)),
              });
            }
          }
        })
        .catch(() => {
          // Dashed Haversine fallback remains active cleanly
        });
    }

    return () => {
      controller.abort();
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, [hasRealMap, destination?.id, travel.coords?.lat, travel.coords?.lng, travel.originCoords?.lat, travel.originCoords?.lng]);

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
      {/* Map Area (Hidden cleanly when offline or when destination coordinates are missing) */}
      {hasRealMap ? (
        <div className="relative flex-1 min-h-[240px] w-full isolate">
          <div ref={mapContainerRef} className="inspector-green-map w-full h-full z-0" />

          {/* Floating On Duty Pill */}
          <div className="absolute top-3 left-4 z-20 inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-white text-[#0B2B26] text-xs font-bold shadow-md min-h-[44px]">
            <span className="w-2.5 h-2.5 rounded-full bg-[#163832]" />
            <span>On duty</span>
          </div>
        </div>
      ) : (
        <div className="px-4 pt-4 pb-6 bg-[#163832] text-white space-y-2.5 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-white text-[#0B2B26] text-xs font-bold shadow-sm min-h-[44px]">
              <span className="w-2.5 h-2.5 rounded-full bg-[#163832]" />
              <span>On duty</span>
            </div>

            {!isOnline ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#235347] text-[#DAF1DE] text-xs font-bold min-h-[44px]">
                <WifiOff className="w-3.5 h-3.5" />
                <span>Offline Mode</span>
              </span>
            ) : destination && !travel.coords ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#235347] text-[#DAF1DE] text-xs font-bold min-h-[44px]">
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
            : "rounded-t-[28px] -mt-3 flex-1 justify-between shadow-[0_-10px_28px_rgba(11,43,38,0.16)]"
        }`}
      >
        <div className="space-y-1">
          <span className="text-xs font-semibold text-[#235347] block">
            {activeVisit ? "Active visit" : "Next destination"}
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
                className="flex-1 min-h-[48px] px-4 py-3 rounded-2xl bg-[#163832] hover:bg-[#235347] text-white text-sm font-bold flex items-center justify-center gap-2 shadow-sm transition-colors active:scale-[0.99]"
              >
                <Navigation className="w-4 h-4 shrink-0" />
                <span>Start navigation</span>
              </a>
            ) : (
              <button
                type="button"
                disabled
                className="flex-1 min-h-[48px] px-4 py-3 rounded-2xl bg-[#DAF1DE]/60 text-[#235347] text-sm font-bold flex items-center justify-center gap-2 opacity-70 cursor-not-allowed"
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
