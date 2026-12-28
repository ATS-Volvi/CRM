import React, { useEffect, useRef, useState } from "react";
import earthBlueMarbleUrl from "../../assets/earth-blue-marble.jpg";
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
const DEG2RAD = Math.PI / 180;
const INTRO_DURATION_MS = 12000;

const VERT_SHADER = `
attribute vec2 a_pos;
void main() {
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const FRAG_SHADER = `
precision highp float;

uniform vec2 u_resolution;
uniform vec2 u_center;
uniform float u_radius;
uniform float u_targetLon;
uniform float u_targetLat;
uniform float u_time;
uniform float u_hasTexture;
uniform sampler2D u_earthTex;

const float PI = 3.14159265359;
const float TAU = 6.28318530718;

float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float hash21(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float noise3(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);

  float n000 = hash31(i + vec3(0.0, 0.0, 0.0));
  float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
  float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
  float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
  float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
  float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
  float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
  float n111 = hash31(i + vec3(1.0, 1.0, 1.0));

  float nx00 = mix(n000, n100, f.x);
  float nx10 = mix(n010, n110, f.x);
  float nx01 = mix(n001, n101, f.x);
  float nx11 = mix(n011, n111, f.x);

  float nxy0 = mix(nx00, nx10, f.y);
  float nxy1 = mix(nx01, nx11, f.y);
  return mix(nxy0, nxy1, f.z);
}

float fbmClouds(vec3 p) {
  float v = 0.0;
  float a = 0.52;
  vec3 shift = vec3(17.1, 31.7, 11.3);
  for (int i = 0; i < 4; i++) {
    v += a * noise3(p);
    p = p * 2.07 + shift;
    a *= 0.48;
  }
  return v;
}

vec3 starfieldBackground(vec2 fragCoord, vec2 res, float timeSec) {
  vec2 uv = fragCoord / res;
  // Deep orbital black-navy gradient
  vec3 col = mix(vec3(0.012, 0.024, 0.055), vec3(0.028, 0.062, 0.135), pow(1.0 - uv.y, 1.3));

  // Subtle diagonal Milky Way cosmic haze
  float bandCoord = (uv.x * 0.72 + uv.y * 0.68) - 0.78;
  float milky = exp(-bandCoord * bandCoord * 16.0);
  col += vec3(0.022, 0.042, 0.088) * milky;

  // Sharp multi-scale pinpoint stars across 2 grid strata
  for (int layer = 0; layer < 2; layer++) {
    float scale = layer == 0 ? 95.0 : 185.0;
    vec2 grid = fragCoord / (res.y / scale);
    vec2 cell = floor(grid);
    vec2 f = fract(grid) - 0.5;
    float seed = hash21(cell + float(layer) * 137.0);
    float threshold = layer == 0 ? 0.968 : 0.955;
    if (seed > threshold) {
      vec2 jitter = vec2(hash21(cell + 19.3), hash21(cell + 73.7)) - 0.5;
      float d = length(f - jitter * 0.58);
      float size = layer == 0 ? 0.095 : 0.068;
      float intensity = smoothstep(size, 0.0, d);
      float twinkle = 0.76 + 0.24 * sin(timeSec * (1.8 + fract(seed * 23.0) * 2.5) + seed * 40.0);
      vec3 starTint = mix(vec3(0.78, 0.88, 1.0), vec3(1.0, 0.94, 0.84), fract(seed * 41.7));
      col += starTint * intensity * twinkle * (layer == 0 ? 0.95 : 0.55);
    }
  }
  return col;
}

vec4 sampleEarthAlbedo(vec3 e) {
  float lon = atan(e.x, e.z);
  float lat = asin(clamp(e.y, -1.0, 1.0));
  vec2 texUv = vec2(lon / TAU + 0.5, lat / PI + 0.5);

  if (u_hasTexture < 0.5) {
    // Immediate pre-decode oceanic fallback
    return vec4(0.06, 0.22, 0.48, 1.0);
  }
  // Soft 2-tap horizontal sample eliminates sub-pixel shimmer while panning
  vec3 c1 = texture2D(u_earthTex, texUv + vec2(0.00028, 0.0)).rgb;
  vec3 c2 = texture2D(u_earthTex, texUv - vec2(0.00028, 0.0)).rgb;
  return vec4(0.5 * (c1 + c2), 1.0);
}

void main() {
  vec3 bg = starfieldBackground(gl_FragCoord.xy, u_resolution, u_time);

  vec2 p = (gl_FragCoord.xy - u_center) / u_radius;
  float r2 = dot(p, p);
  float r = sqrt(r2);

  // Sun coming from upper-left-front so Saudi Arabia is warmly sunlit with a realistic shadow limb
  vec3 sunDir = normalize(vec3(-0.56, 0.34, 0.75));

  // Outer Rayleigh atmospheric corona glow around the planet
  float haloSun = 0.28 + 0.72 * clamp(dot(normalize(p + 1e-5), sunDir.xy) * 0.55 + 0.55, 0.0, 1.0);
  float exosphereWide = exp(-max(r - 0.992, 0.0) * 7.8) * 0.42 * haloSun;
  float exosphereTight = exp(-max(r - 0.996, 0.0) * 26.0) * 0.68 * haloSun;
  vec3 atmoColor = mix(vec3(0.16, 0.46, 0.96), vec3(0.56, 0.84, 1.0), clamp(exosphereTight, 0.0, 1.0));
  vec3 spaceWithHalo = bg + atmoColor * (exosphereWide + exosphereTight);

  float aa = 1.6 / max(u_radius, 1.0);
  if (r > 1.0 + aa) {
    gl_FragColor = vec4(spaceWithHalo, 1.0);
    return;
  }

  float sphereMask = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, r);
  float z = sqrt(max(0.0, 1.0 - r2));
  vec3 nView = vec3(p.x, p.y, z);

  // Rotate view-space normal into Earth-fixed unit coordinates centered on (u_targetLon, u_targetLat)
  float cosLat = cos(u_targetLat);
  float sinLat = sin(u_targetLat);
  float cosLon = cos(u_targetLon);
  float sinLon = sin(u_targetLon);

  float y1 = nView.y * cosLat + nView.z * sinLat;
  float z1 = -nView.y * sinLat + nView.z * cosLat;
  float x1 = nView.x;

  vec3 e = normalize(vec3(
    x1 * cosLon + z1 * sinLon,
    y1,
    -x1 * sinLon + z1 * cosLon
  ));

  vec3 albedo = sampleEarthAlbedo(e).rgb;
  // Subtle natural contrast boost so desert dunes & coastal reefs read cleanly
  albedo = pow(max(albedo, 0.0), vec3(0.95)) * 1.06;

  float ndotl = dot(nView, sunDir);
  float diffuse = smoothstep(-0.14, 0.72, ndotl) * 0.84 + max(ndotl, 0.0) * 0.24;
  float twilight = exp(-pow((ndotl + 0.04) * 7.2, 2.0));

  // Detect water smoothly from natural satellite ocean blue vs continental terrain
  float oceanMask = smoothstep(0.015, 0.12, albedo.b - max(albedo.r, albedo.g * 0.94));
  vec3 halfVec = normalize(sunDir + vec3(0.0, 0.0, 1.0));
  float spec = pow(max(dot(nView, halfVec), 0.0), 48.0) * 0.36 * oceanMask * smoothstep(0.0, 0.25, ndotl);

  // Procedural drifting atmospheric cloud wisps on Earth coordinates
  vec3 cloudCoord = e * 3.45 + vec3(u_time * 0.016, 0.03, -u_time * 0.008);
  vec3 warpCoord = e * 1.9 + vec3(-u_time * 0.006, 0.0, u_time * 0.01);
  float swirl = fbmClouds(warpCoord);
  float cloudRaw = fbmClouds(cloudCoord + swirl * 0.42);
  float cloudAlpha = smoothstep(0.54, 0.84, cloudRaw) * 0.56;

  // Faint cloud shadow offset away from sun
  float cloudShadowRaw = fbmClouds(cloudCoord + vec3(0.045, -0.025, 0.0) + swirl * 0.42);
  float cloudShadow = smoothstep(0.54, 0.84, cloudShadowRaw) * 0.18;

  vec3 nightAmbient = vec3(0.028, 0.055, 0.125);
  vec3 litSurface = albedo * (nightAmbient + diffuse * (1.0 - cloudShadow))
    + vec3(0.75, 0.36, 0.14) * twilight * 0.14
    + vec3(0.95, 0.98, 1.0) * spec;

  vec3 cloudColor = vec3(0.96, 0.98, 1.0) * (0.08 + diffuse * 0.98)
    + vec3(0.85, 0.46, 0.24) * twilight * 0.18;
  vec3 earthCol = mix(litSurface, cloudColor, cloudAlpha);

  // Inner Rayleigh blue atmospheric rim scattering + horizon haze
  float fresnel = pow(1.0 - max(nView.z, 0.0), 3.1);
  float rimSun = 0.24 + 0.86 * smoothstep(-0.22, 0.52, ndotl);
  earthCol = mix(earthCol, vec3(0.42, 0.74, 1.0), fresnel * 0.42 * rimSun);
  earthCol += vec3(0.24, 0.58, 1.0) * fresnel * 0.52 * rimSun;

  // Subtle tone compression to preserve cloud & desert highlights
  earthCol = earthCol / (1.0 + 0.12 * earthCol);

  vec3 finalCol = mix(spaceWithHalo, earthCol, sphereMask);
  gl_FragColor = vec4(finalCol, 1.0);
}
`;

function compileShader(
  gl: WebGLRenderingContext,
  type: number,
  src: string
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function projectEarthToView(
  lonDeg: number,
  latDeg: number,
  targetLonRad: number,
  targetLatRad: number
): { x: number; y: number; z: number } {
  const lon = lonDeg * DEG2RAD;
  const lat = latDeg * DEG2RAD;
  const cosLat = Math.cos(lat);
  const ex = cosLat * Math.sin(lon);
  const ey = Math.sin(lat);
  const ez = cosLat * Math.cos(lon);

  const cosLonT = Math.cos(targetLonRad);
  const sinLonT = Math.sin(targetLonRad);
  const x1 = ex * cosLonT - ez * sinLonT;
  const y1 = ey;
  const z1 = ex * sinLonT + ez * cosLonT;

  const cosLatT = Math.cos(targetLatRad);
  const sinLatT = Math.sin(targetLatRad);
  return {
    x: x1,
    y: y1 * cosLatT - z1 * sinLatT,
    z: y1 * sinLatT + z1 * cosLatT,
  };
}

export const GlobeIntroOverlay: React.FC<GlobeIntroOverlayProps> = ({
  destinationName,
  destinationMeta,
  activeVisitExists,
  todoCount,
  onComplete,
}) => {
  const glCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const hudCanvasRef = useRef<HTMLCanvasElement | null>(null);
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

    const glCanvas = glCanvasRef.current;
    const hudCanvas = hudCanvasRef.current;
    if (!glCanvas || !hudCanvas) return;

    const hudCtx = hudCanvas.getContext("2d");
    const gl =
      (glCanvas.getContext("webgl", {
        antialias: true,
        alpha: false,
        powerPreference: "high-performance",
      }) as WebGLRenderingContext | null) ||
      (glCanvas.getContext("experimental-webgl") as WebGLRenderingContext | null);

    let program: WebGLProgram | null = null;
    let earthTex: WebGLTexture | null = null;
    let posBuffer: WebGLBuffer | null = null;
    let textureReady = false;

    if (gl) {
      const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SHADER);
      const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SHADER);
      if (vs && fs) {
        program = gl.createProgram();
        if (program) {
          gl.attachShader(program, vs);
          gl.attachShader(program, fs);
          gl.linkProgram(program);
          if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
            gl.deleteProgram(program);
            program = null;
          }
        }
        gl.deleteShader(vs);
        gl.deleteShader(fs);
      }

      if (program) {
        posBuffer = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, posBuffer);
        gl.bufferData(
          gl.ARRAY_BUFFER,
          new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
          gl.STATIC_DRAW
        );
        const loc = gl.getAttribLocation(program, "a_pos");
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

        earthTex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, earthTex);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGBA,
          1,
          1,
          0,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          new Uint8Array([15, 56, 122, 255])
        );
      }
    }

    const earthImg = new Image();
    earthImg.decoding = "async";
    earthImg.onload = () => {
      if (gl && earthTex && !completedRef.current) {
        gl.bindTexture(gl.TEXTURE_2D, earthTex);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, earthImg);
        textureReady = true;
      }
    };
    earthImg.src = earthBlueMarbleUrl;

    const uRes = gl && program ? gl.getUniformLocation(program, "u_resolution") : null;
    const uCenter = gl && program ? gl.getUniformLocation(program, "u_center") : null;
    const uRadius = gl && program ? gl.getUniformLocation(program, "u_radius") : null;
    const uTargetLon = gl && program ? gl.getUniformLocation(program, "u_targetLon") : null;
    const uTargetLat = gl && program ? gl.getUniformLocation(program, "u_targetLat") : null;
    const uTime = gl && program ? gl.getUniformLocation(program, "u_time") : null;
    const uHasTex = gl && program ? gl.getUniformLocation(program, "u_hasTexture") : null;
    const uEarthTex = gl && program ? gl.getUniformLocation(program, "u_earthTex") : null;

    let rafId = 0;
    const startTime = performance.now();

    const renderFrame = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / INTRO_DURATION_MS);

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = glCanvas.getBoundingClientRect();
      const w = Math.max(300, Math.floor(rect.width));
      const h = Math.max(300, Math.floor(rect.height));

      if (glCanvas.width !== w * dpr || glCanvas.height !== h * dpr) {
        glCanvas.width = w * dpr;
        glCanvas.height = h * dpr;
      }
      if (hudCanvas.width !== w * dpr || hudCanvas.height !== h * dpr) {
        hudCanvas.width = w * dpr;
        hudCanvas.height = h * dpr;
      }

      // Smooth orbital deceleration into Saudi Arabia (0..0.64), then aerial zoom-in (0.66..1.0)
      const spinProgress = Math.min(1, t / 0.64);
      const easeSpin = 1 - Math.pow(1 - spinProgress, 3.2);
      const zoomProgress = t > 0.66 ? (t - 0.66) / 0.34 : 0;
      const easeZoom = zoomProgress * zoomProgress * (3 - 2 * zoomProgress);

      const startLon = SAUDI_LON - 125;
      const curLonDeg = startLon + (SAUDI_LON - startLon) * easeSpin;
      const startLat = 8;
      const curLatDeg = startLat + (SAUDI_LAT - startLat) * easeSpin;

      const curLonRad = curLonDeg * DEG2RAD;
      const curLatRad = curLatDeg * DEG2RAD;

      const baseRadius = Math.min(w, h) * 0.355;
      const radius = baseRadius * (1 + easeZoom * 1.42);
      const cx = w * 0.5;
      const cy = h * 0.5;

      if (gl && program) {
        gl.viewport(0, 0, glCanvas.width, glCanvas.height);
        gl.useProgram(program);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, earthTex);
        if (uEarthTex) gl.uniform1i(uEarthTex, 0);
        if (uRes) gl.uniform2f(uRes, glCanvas.width, glCanvas.height);
        // GL origin is bottom-left, DOM origin is top-left
        if (uCenter) gl.uniform2f(uCenter, cx * dpr, (h - cy) * dpr);
        if (uRadius) gl.uniform1f(uRadius, radius * dpr);
        if (uTargetLon) gl.uniform1f(uTargetLon, curLonRad);
        if (uTargetLat) gl.uniform1f(uTargetLat, curLatRad);
        if (uTime) gl.uniform1f(uTime, elapsed * 0.001);
        if (uHasTex) gl.uniform1f(uHasTex, textureReady ? 1 : 0);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else if (hudCtx) {
        // Fallback 2D shaded deep-blue ocean globe if WebGL context is unavailable
        hudCtx.save();
        hudCtx.scale(dpr, dpr);
        hudCtx.fillStyle = "#040A18";
        hudCtx.fillRect(0, 0, w, h);
        const grad = hudCtx.createRadialGradient(
          cx - radius * 0.35,
          cy - radius * 0.3,
          radius * 0.1,
          cx,
          cy,
          radius
        );
        grad.addColorStop(0, "#3B82F6");
        grad.addColorStop(0.65, "#1E40AF");
        grad.addColorStop(1, "#0B1938");
        hudCtx.fillStyle = grad;
        hudCtx.beginPath();
        hudCtx.arc(cx, cy, radius, 0, Math.PI * 2);
        hudCtx.fill();
        hudCtx.restore();
      }

      // Overlay crisp orbital pinpoint on Central Saudi Arabia once locked into hemisphere
      if (hudCtx) {
        if (gl && program) {
          hudCtx.clearRect(0, 0, hudCanvas.width, hudCanvas.height);
        }
        const saudiView = projectEarthToView(SAUDI_LON, SAUDI_LAT, curLonRad, curLatRad);
        if (saudiView.z > 0.18 && spinProgress > 0.42) {
          const sx = cx + saudiView.x * radius;
          // Project y upwards in view space -> subtract from DOM cy
          const sy = cy - saudiView.y * radius;
          const alpha =
            Math.min(1, (spinProgress - 0.42) / 0.35) * Math.min(1, (saudiView.z - 0.18) * 2.5);

          hudCtx.save();
          hudCtx.scale(dpr, dpr);
          hudCtx.globalAlpha = Math.max(0, Math.min(1, alpha));

          const pulse = (elapsed % 1600) / 1600;
          const ringR = 7 + pulse * 16;
          hudCtx.strokeStyle = `rgba(255, 255, 255, ${(1 - pulse) * 0.65})`;
          hudCtx.lineWidth = 1.25;
          hudCtx.beginPath();
          hudCtx.arc(sx, sy, ringR, 0, Math.PI * 2);
          hudCtx.stroke();

          // Soft halo + crisp glowing beacon dot
          hudCtx.fillStyle = "rgba(56, 189, 248, 0.38)";
          hudCtx.beginPath();
          hudCtx.arc(sx, sy, 8.5, 0, Math.PI * 2);
          hudCtx.fill();

          hudCtx.fillStyle = "#FFFFFF";
          hudCtx.beginPath();
          hudCtx.arc(sx, sy, 4, 0, Math.PI * 2);
          hudCtx.fill();

          // Clean minimalist orbital telemetry label pill
          const label = "Saudi Arabia";
          hudCtx.font = "600 11.5px Poppins, sans-serif";
          const textW = hudCtx.measureText(label).width;
          const pillW = textW + 18;
          const pillH = 22;
          const pillX = sx - pillW / 2;
          const pillY = sy - 33;

          hudCtx.fillStyle = "rgba(6, 15, 34, 0.72)";
          hudCtx.beginPath();
          if (typeof hudCtx.roundRect === "function") {
            hudCtx.roundRect(pillX, pillY, pillW, pillH, 11);
          } else {
            hudCtx.rect(pillX, pillY, pillW, pillH);
          }
          hudCtx.fill();

          hudCtx.strokeStyle = "rgba(147, 197, 253, 0.45)";
          hudCtx.lineWidth = 0.8;
          hudCtx.stroke();

          hudCtx.fillStyle = "#F8FAFC";
          hudCtx.textAlign = "center";
          hudCtx.textBaseline = "middle";
          hudCtx.fillText(label, sx, pillY + pillH / 2 + 0.5);
          hudCtx.restore();
        }
      }

      if (t >= 1) {
        finishIntro();
      } else {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => {
      cancelAnimationFrame(rafId);
      if (gl) {
        if (earthTex) gl.deleteTexture(earthTex);
        if (posBuffer) gl.deleteBuffer(posBuffer);
        if (program) gl.deleteProgram(program);
      }
    };
  }, []);

  return (
    <div
      className={`absolute inset-0 z-[1500] flex flex-col bg-[#030712] transition-opacity duration-300 ${
        fadingOut ? "opacity-0 pointer-events-none" : "opacity-100"
      }`}
    >
      {/* Top Photorealistic Orbital Earth Viewport */}
      <div className="relative flex-1 min-h-0 overflow-hidden">
        <canvas ref={glCanvasRef} className="w-full h-full block" />
        <canvas ref={hudCanvasRef} className="absolute inset-0 w-full h-full block pointer-events-none" />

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
