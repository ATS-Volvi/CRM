import React, { useEffect, useRef } from "react";
import earthBlueMarbleUrl from "../../assets/earth-blue-marble.jpg";
import { prefersReducedMotion } from "./inspectorMapUtils";

interface MiniGlobeProps {
  targetLon?: number;
  targetLat?: number;
  label?: string;
  className?: string;
  radiusScale?: number;
  showStars?: boolean;
}

const DEFAULT_LON = 45.08;
const DEFAULT_LAT = 23.89;
const DEG2RAD = Math.PI / 180;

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
uniform float u_showStars;
uniform sampler2D u_earthTex;

const float PI = 3.14159265359;
const float TAU = 6.28318530718;

float hash21(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec3 starfieldBackground(vec2 fragCoord, vec2 res, float timeSec) {
  vec2 uv = fragCoord / res;
  vec3 col = mix(vec3(0.012, 0.024, 0.055), vec3(0.028, 0.062, 0.135), pow(1.0 - uv.y, 1.3));
  if (u_showStars < 0.5) return col;

  for (int layer = 0; layer < 2; layer++) {
    float scale = layer == 0 ? 70.0 : 130.0;
    vec2 grid = fragCoord / max(res.y / scale, 1.0);
    vec2 cell = floor(grid);
    vec2 f = fract(grid) - 0.5;
    float seed = hash21(cell + float(layer) * 137.0);
    if (seed > 0.962) {
      vec2 jitter = vec2(hash21(cell + 19.3), hash21(cell + 73.7)) - 0.5;
      float d = length(f - jitter * 0.55);
      float intensity = smoothstep(layer == 0 ? 0.1 : 0.075, 0.0, d);
      float twinkle = 0.78 + 0.22 * sin(timeSec * 2.0 + seed * 40.0);
      col += vec3(0.84, 0.92, 1.0) * intensity * twinkle * (layer == 0 ? 0.85 : 0.45);
    }
  }
  return col;
}

void main() {
  vec3 bg = starfieldBackground(gl_FragCoord.xy, u_resolution, u_time);
  vec2 p = (gl_FragCoord.xy - u_center) / u_radius;
  float r2 = dot(p, p);
  float r = sqrt(r2);
  vec3 sunDir = normalize(vec3(-0.56, 0.34, 0.75));

  float haloSun = 0.3 + 0.7 * clamp(dot(normalize(p + 1e-5), sunDir.xy) * 0.55 + 0.55, 0.0, 1.0);
  float exoWide = exp(-max(r - 0.992, 0.0) * 7.8) * 0.42 * haloSun;
  float exoTight = exp(-max(r - 0.996, 0.0) * 26.0) * 0.65 * haloSun;
  vec3 atmo = mix(vec3(0.16, 0.46, 0.96), vec3(0.56, 0.84, 1.0), clamp(exoTight, 0.0, 1.0));
  vec3 spaceWithHalo = bg + atmo * (exoWide + exoTight);

  float aa = 1.6 / max(u_radius, 1.0);
  if (r > 1.0 + aa) {
    gl_FragColor = vec4(spaceWithHalo, 1.0);
    return;
  }

  float sphereMask = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, r);
  float z = sqrt(max(0.0, 1.0 - r2));
  vec3 nView = vec3(p.x, p.y, z);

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

  vec3 albedo = vec3(0.06, 0.22, 0.48);
  if (u_hasTexture > 0.5) {
    float lon = atan(e.x, e.z);
    float lat = asin(clamp(e.y, -1.0, 1.0));
    vec2 texUv = vec2(lon / TAU + 0.5, lat / PI + 0.5);
    albedo = texture2D(u_earthTex, texUv).rgb;
    albedo = pow(max(albedo, 0.0), vec3(0.95)) * 1.06;
  }

  float ndotl = dot(nView, sunDir);
  float diffuse = smoothstep(-0.14, 0.72, ndotl) * 0.84 + max(ndotl, 0.0) * 0.24;
  float oceanMask = smoothstep(0.015, 0.12, albedo.b - max(albedo.r, albedo.g * 0.94));
  vec3 halfVec = normalize(sunDir + vec3(0.0, 0.0, 1.0));
  float spec = pow(max(dot(nView, halfVec), 0.0), 48.0) * 0.34 * oceanMask * smoothstep(0.0, 0.25, ndotl);

  vec3 earthCol = albedo * (vec3(0.04, 0.075, 0.15) + diffuse) + vec3(0.95, 0.98, 1.0) * spec;
  float fresnel = pow(1.0 - max(nView.z, 0.0), 3.1);
  float rimSun = 0.24 + 0.86 * smoothstep(-0.22, 0.52, ndotl);
  earthCol = mix(earthCol, vec3(0.42, 0.74, 1.0), fresnel * 0.42 * rimSun);
  earthCol += vec3(0.24, 0.58, 1.0) * fresnel * 0.48 * rimSun;

  gl_FragColor = vec4(mix(spaceWithHalo, earthCol, sphereMask), 1.0);
}
`;

function compileShader(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
  const s = gl.createShader(type);
  if (!s) return null;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    gl.deleteShader(s);
    return null;
  }
  return s;
}

function projectToView(lonDeg: number, latDeg: number, targetLonRad: number, targetLatRad: number) {
  const lon = lonDeg * DEG2RAD;
  const lat = latDeg * DEG2RAD;
  const ex = Math.cos(lat) * Math.sin(lon);
  const ey = Math.sin(lat);
  const ez = Math.cos(lat) * Math.cos(lon);

  const x1 = ex * Math.cos(targetLonRad) - ez * Math.sin(targetLonRad);
  const z1 = ex * Math.sin(targetLonRad) + ez * Math.cos(targetLonRad);
  return {
    x: x1,
    y: ey * Math.cos(targetLatRad) - z1 * Math.sin(targetLatRad),
    z: ey * Math.sin(targetLatRad) + z1 * Math.cos(targetLatRad),
  };
}

export const MiniGlobe: React.FC<MiniGlobeProps> = ({
  targetLon = DEFAULT_LON,
  targetLat = DEFAULT_LAT,
  label,
  className = "",
  radiusScale = 0.36,
  showStars = true,
}) => {
  const glCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const hudCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const glCanvas = glCanvasRef.current;
    const hudCanvas = hudCanvasRef.current;
    if (!glCanvas || !hudCanvas) return;

    const hudCtx = hudCanvas.getContext("2d");
    const gl =
      (glCanvas.getContext("webgl", { antialias: true, alpha: false }) as WebGLRenderingContext | null) ||
      (glCanvas.getContext("experimental-webgl") as WebGLRenderingContext | null);

    let program: WebGLProgram | null = null;
    let earthTex: WebGLTexture | null = null;
    let posBuffer: WebGLBuffer | null = null;
    let textureReady = false;
    let disposed = false;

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
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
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
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([15, 56, 122, 255]));
      }
    }

    const img = new Image();
    img.decoding = "async";
    img.onload = () => {
      if (!disposed && gl && earthTex) {
        gl.bindTexture(gl.TEXTURE_2D, earthTex);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
        textureReady = true;
        if (reduced) draw(performance.now());
      }
    };
    img.src = earthBlueMarbleUrl;

    const uRes = gl && program ? gl.getUniformLocation(program, "u_resolution") : null;
    const uCenter = gl && program ? gl.getUniformLocation(program, "u_center") : null;
    const uRadius = gl && program ? gl.getUniformLocation(program, "u_radius") : null;
    const uTargetLon = gl && program ? gl.getUniformLocation(program, "u_targetLon") : null;
    const uTargetLat = gl && program ? gl.getUniformLocation(program, "u_targetLat") : null;
    const uTime = gl && program ? gl.getUniformLocation(program, "u_time") : null;
    const uHasTex = gl && program ? gl.getUniformLocation(program, "u_hasTexture") : null;
    const uShowStars = gl && program ? gl.getUniformLocation(program, "u_showStars") : null;
    const uEarthTex = gl && program ? gl.getUniformLocation(program, "u_earthTex") : null;

    const reduced = prefersReducedMotion();
    const startTime = performance.now();
    let rafId = 0;

    const draw = (now: number) => {
      if (disposed) return;
      const elapsedSec = reduced ? 0 : (now - startTime) * 0.001;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = glCanvas.getBoundingClientRect();
      const w = Math.max(120, Math.floor(rect.width));
      const h = Math.max(120, Math.floor(rect.height));

      if (glCanvas.width !== w * dpr || glCanvas.height !== h * dpr) {
        glCanvas.width = w * dpr;
        glCanvas.height = h * dpr;
      }
      if (hudCanvas.width !== w * dpr || hudCanvas.height !== h * dpr) {
        hudCanvas.width = w * dpr;
        hudCanvas.height = h * dpr;
      }

      // Gentle orbital sway around the pinned region so the pin stays clearly visible
      const lonOffset = reduced ? 0 : Math.sin(elapsedSec * 0.45) * 14;
      const curLonRad = (targetLon + lonOffset) * DEG2RAD;
      const curLatRad = targetLat * DEG2RAD;
      const radius = Math.min(w, h) * radiusScale;
      const cx = w * 0.5;
      const cy = h * 0.5;

      if (gl && program) {
        gl.viewport(0, 0, glCanvas.width, glCanvas.height);
        gl.useProgram(program);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, earthTex);
        if (uEarthTex) gl.uniform1i(uEarthTex, 0);
        if (uRes) gl.uniform2f(uRes, glCanvas.width, glCanvas.height);
        if (uCenter) gl.uniform2f(uCenter, cx * dpr, (h - cy) * dpr);
        if (uRadius) gl.uniform1f(uRadius, radius * dpr);
        if (uTargetLon) gl.uniform1f(uTargetLon, curLonRad);
        if (uTargetLat) gl.uniform1f(uTargetLat, curLatRad);
        if (uTime) gl.uniform1f(uTime, elapsedSec);
        if (uHasTex) gl.uniform1f(uHasTex, textureReady ? 1 : 0);
        if (uShowStars) gl.uniform1f(uShowStars, showStars ? 1 : 0);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else if (hudCtx) {
        hudCtx.save();
        hudCtx.scale(dpr, dpr);
        hudCtx.fillStyle = "#040A18";
        hudCtx.fillRect(0, 0, w, h);
        const grad = hudCtx.createRadialGradient(cx - radius * 0.3, cy - radius * 0.3, radius * 0.1, cx, cy, radius);
        grad.addColorStop(0, "#3B82F6");
        grad.addColorStop(0.65, "#1E40AF");
        grad.addColorStop(1, "#0B1938");
        hudCtx.fillStyle = grad;
        hudCtx.beginPath();
        hudCtx.arc(cx, cy, radius, 0, Math.PI * 2);
        hudCtx.fill();
        hudCtx.restore();
      }

      if (hudCtx) {
        if (gl && program) hudCtx.clearRect(0, 0, hudCanvas.width, hudCanvas.height);
        const pt = projectToView(targetLon, targetLat, curLonRad, curLatRad);
        if (pt.z > 0.15) {
          const sx = cx + pt.x * radius;
          const sy = cy - pt.y * radius;
          hudCtx.save();
          hudCtx.scale(dpr, dpr);

          hudCtx.fillStyle = "rgba(56, 189, 248, 0.38)";
          hudCtx.beginPath();
          hudCtx.arc(sx, sy, 8, 0, Math.PI * 2);
          hudCtx.fill();

          hudCtx.fillStyle = "#FFFFFF";
          hudCtx.beginPath();
          hudCtx.arc(sx, sy, 3.6, 0, Math.PI * 2);
          hudCtx.fill();

          if (label) {
            hudCtx.font = "600 11px Poppins, sans-serif";
            const tw = hudCtx.measureText(label).width;
            const pw = tw + 16;
            const ph = 20;
            const px = sx - pw / 2;
            const py = sy - 29;
            hudCtx.fillStyle = "rgba(6, 15, 34, 0.78)";
            hudCtx.beginPath();
            if (typeof hudCtx.roundRect === "function") {
              hudCtx.roundRect(px, py, pw, ph, 10);
            } else {
              hudCtx.rect(px, py, pw, ph);
            }
            hudCtx.fill();
            hudCtx.strokeStyle = "rgba(147, 197, 253, 0.45)";
            hudCtx.lineWidth = 0.8;
            hudCtx.stroke();
            hudCtx.fillStyle = "#F8FAFC";
            hudCtx.textAlign = "center";
            hudCtx.textBaseline = "middle";
            hudCtx.fillText(label, sx, py + ph / 2 + 0.5);
          }
          hudCtx.restore();
        }
      }

      if (!reduced) {
        rafId = requestAnimationFrame(draw);
      }
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      if (gl) {
        if (earthTex) gl.deleteTexture(earthTex);
        if (posBuffer) gl.deleteBuffer(posBuffer);
        if (program) gl.deleteProgram(program);
      }
    };
  }, [targetLon, targetLat, label, radiusScale, showStars]);

  return (
    <div className={`relative w-full h-full overflow-hidden bg-[#040A18] ${className}`}>
      <canvas ref={glCanvasRef} className="w-full h-full block" />
      <canvas ref={hudCanvasRef} className="absolute inset-0 w-full h-full block pointer-events-none" />
    </div>
  );
};
