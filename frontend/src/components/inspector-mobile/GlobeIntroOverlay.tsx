import React, { useEffect, useRef, useState } from "react";
import { geoGraticule10, geoOrthographic, geoPath } from "d3-geo";
import { feature } from "topojson-client";
import countriesAtlas from "world-atlas/countries-110m.json";
import { markGlobeIntroSeen, prefersReducedMotion } from "./inspectorMapUtils";

interface GlobeIntroOverlayProps {
  destinationName?: string;
  destinationMeta?: string;
  activeVisitExists?: boolean;
  todoCount: number;
  onComplete: () => void;
}

// Target coordinates: Central Saudi Arabia (~45.08E, 23.89N)
const SAUDI_LON = 45.08;
const SAUDI_LAT = 23.89;
const INTRO_DURATION_MS = 4800;

export const GlobeIntroOverlay: React.FC<GlobeIntroOverlayProps> = ({
  destinationName,
  destinationMeta,
  activeVisitExists,
  todoCount,
  onComplete,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const completedRef = useRef(false);
  const [fadingOut, setFadingOut] = useState(false);

  const finishIntro = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    markGlobeIntroSeen();
    setFadingOut(true);
    window.setTimeout(() => {
      onComplete();
    }, 260);
  };

  useEffect(() => {
    if (prefersReducedMotion()) {
      markGlobeIntroSeen();
      onComplete();
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const topo: any = countriesAtlas;
    const landGeo: any = topo?.objects?.countries
      ? feature(topo, topo.objects.countries)
      : null;
    const graticule = geoGraticule10();

    // Pre-generate deterministic starfield inside sky bounds
    const stars = Array.from({ length: 85 }, (_, i) => ({
      x: ((i * 137.5) % 100) / 100,
      y: ((i * 73.1 + 19) % 100) / 100,
      r: (i % 3) * 0.55 + 0.5,
      a: 0.35 + ((i * 29) % 60) / 100,
    }));

    let rafId = 0;
    const startTime = performance.now();

    const renderFrame = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / INTRO_DURATION_MS);

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(300, Math.floor(rect.width));
      const h = Math.max(300, Math.floor(rect.height));

      if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
        canvas.width = w * dpr;
        canvas.height = h * dpr;
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      // 1. Deep starry night background (blue allowed exclusively for globe intro)
      const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
      skyGrad.addColorStop(0, "#050B18");
      skyGrad.addColorStop(1, "#0B1933");
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, w, h);

      for (const s of stars) {
        const twinkle = 0.75 + 0.25 * Math.sin(elapsed * 0.004 + s.x * 20);
        ctx.fillStyle = `rgba(255, 255, 255, ${(s.a * twinkle).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // 2. Smooth rotation & zoom curve:
      // 0..0.65: spin & decelerate over Saudi Arabia
      // 0.65..1.0: hold briefly & zoom in
      const spinProgress = Math.min(1, t / 0.65);
      const easeOutCubic = 1 - Math.pow(1 - spinProgress, 3);
      const zoomProgress = t > 0.68 ? (t - 0.68) / 0.32 : 0;
      const easeZoom = zoomProgress * zoomProgress * (3 - 2 * zoomProgress);

      const startLon = SAUDI_LON - 150;
      const curLon = startLon + (SAUDI_LON - startLon) * easeOutCubic;
      const startLat = 12;
      const curLat = startLat + (SAUDI_LAT - startLat) * easeOutCubic;

      const baseRadius = Math.min(w, h) * 0.35;
      const radius = baseRadius * (1 + easeZoom * 1.35);
      const cx = w / 2;
      const cy = h * 0.52;

      const projection = geoOrthographic()
        .scale(radius)
        .translate([cx, cy])
        .rotate([-curLon, -curLat, 0])
        .clipAngle(90);

      const path = geoPath(projection, ctx);

      // Outer atmospheric blue glow
      const haloGrad = ctx.createRadialGradient(cx, cy, radius * 0.85, cx, cy, radius * 1.32);
      haloGrad.addColorStop(0, "rgba(59, 130, 246, 0.38)");
      haloGrad.addColorStop(0.6, "rgba(37, 99, 235, 0.14)");
      haloGrad.addColorStop(1, "rgba(15, 23, 42, 0)");
      ctx.fillStyle = haloGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 1.32, 0, Math.PI * 2);
      ctx.fill();

      // Blue 3D-shaded ocean sphere
      const oceanGrad = ctx.createRadialGradient(
        cx - radius * 0.32,
        cy - radius * 0.3,
        radius * 0.12,
        cx,
        cy,
        radius
      );
      oceanGrad.addColorStop(0, "#3B82F6");
      oceanGrad.addColorStop(0.55, "#1D4ED8");
      oceanGrad.addColorStop(1, "#0F295C");

      ctx.beginPath();
      path({ type: "Sphere" } as any);
      ctx.fillStyle = oceanGrad;
      ctx.fill();

      // Graticule grid
      ctx.beginPath();
      path(graticule as any);
      ctx.strokeStyle = "rgba(191, 219, 254, 0.18)";
      ctx.lineWidth = 0.7;
      ctx.stroke();

      // Real coastlines & land polygons (natural sage-green)
      if (landGeo) {
        ctx.beginPath();
        path(landGeo);
        ctx.fillStyle = "#76B88A";
        ctx.fill();
        ctx.strokeStyle = "#48885D";
        ctx.lineWidth = 0.65;
        ctx.stroke();
      }

      // 3D sphere rim lighting
      const rimGrad = ctx.createRadialGradient(cx, cy, radius * 0.78, cx, cy, radius);
      rimGrad.addColorStop(0, "rgba(0, 0, 0, 0)");
      rimGrad.addColorStop(1, "rgba(4, 11, 28, 0.42)");
      ctx.beginPath();
      path({ type: "Sphere" } as any);
      ctx.fillStyle = rimGrad;
      ctx.fill();

      // Saudi Arabia beacon dot + label once centered
      const projectedSaudi = projection([SAUDI_LON, SAUDI_LAT]);
      if (projectedSaudi && spinProgress > 0.45) {
        const [sx, sy] = projectedSaudi;
        const alpha = Math.min(1, (spinProgress - 0.45) / 0.35);

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = "rgba(255, 255, 255, 0.25)";
        ctx.beginPath();
        ctx.arc(sx, sy, 12 + Math.sin(elapsed * 0.008) * 3, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#FFFFFF";
        ctx.beginPath();
        ctx.arc(sx, sy, 6, 0, Math.PI * 2);
        ctx.fill();

        ctx.font = "700 13px Poppins, sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = "#FFFFFF";
        ctx.shadowColor = "rgba(0, 0, 0, 0.65)";
        ctx.shadowBlur = 6;
        ctx.fillText("Saudi Arabia", sx, sy - 16);
        ctx.restore();
      }

      ctx.restore();

      if (t >= 1) {
        finishIntro();
      } else {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafId);
  }, []);

  return (
    <div
      className={`absolute inset-0 z-[1500] flex flex-col bg-[#050B18] transition-opacity duration-300 ${
        fadingOut ? "opacity-0 pointer-events-none" : "opacity-100"
      }`}
    >
      {/* Top Globe Viewport */}
      <div className="relative flex-1 min-h-0 overflow-hidden">
        <canvas ref={canvasRef} className="w-full h-full block" />

        {/* On duty pill + Accessible Skip button (>=44px touch target) */}
        <div className="absolute top-0 left-0 right-0 px-4 pt-4 flex items-center justify-between pointer-events-none">
          <div className="pointer-events-auto inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-white text-[#0B2B26] text-xs font-bold shadow-md min-h-[44px]">
            <span className="w-2 h-2 rounded-full bg-[#163832]" />
            <span>On duty</span>
          </div>

          <button
            type="button"
            onClick={finishIntro}
            className="pointer-events-auto px-4 py-2 rounded-full bg-white hover:bg-[#DAF1DE] text-[#0B2B26] text-xs font-bold shadow-md transition-colors cursor-pointer min-h-[44px] min-w-[64px]"
          >
            Skip
          </button>
        </div>
      </div>

      {/* Matching White Rounded Preview Sheet */}
      <div className="bg-white rounded-t-[28px] -mt-6 relative z-10 px-5 pt-5 pb-6 shadow-[0_-12px_32px_rgba(0,0,0,0.28)] space-y-3">
        <div>
          <span className="text-xs font-semibold text-[#235347] block">
            {activeVisitExists ? "Active visit" : "Next destination"}
          </span>
          <h2 className="text-2xl font-extrabold text-[#0B2B26] tracking-tight truncate mt-0.5">
            {destinationName || "Field Operations"}
          </h2>
          <p className="text-xs font-medium text-[#235347] truncate mt-0.5">
            {destinationMeta || "Preparing today's dispatch route..."}
          </p>
        </div>

        <div className="w-full py-3 px-4 rounded-2xl bg-[#DAF1DE] text-[#0B2B26] flex items-center justify-between text-xs font-bold min-h-[44px]">
          <span>All duties</span>
          <span className="text-[#163832] font-extrabold">To do {todoCount}</span>
        </div>
      </div>
    </div>
  );
};
