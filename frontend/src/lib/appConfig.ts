/**
 * Runtime configuration helpers shared across Web CRM, PWA, and Capacitor native shells.
 * Uses process.env.VITE_* (injected at build time via Vite `define` and available directly in Jest).
 */

declare global {
  interface Window {
    Capacitor?: {
      isNativePlatform?: () => boolean;
      getPlatform?: () => string;
    };
  }
}

export function getApiBaseUrl(): string {
  const raw = typeof process !== "undefined" ? process.env?.VITE_API_BASE_URL : "";
  return String(raw || "").trim().replace(/\/+$/, "");
}

export function resolveApiUrl(path: string): string {
  if (!path) return path;
  if (/^https?:\/\//i.test(path)) return path;
  const base = getApiBaseUrl();
  if (!base) return path;
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${base}${normalizedPath}`;
}

export function isCapacitorNative(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.Capacitor?.isNativePlatform?.() === true;
  } catch {
    return false;
  }
}

export function isStandalonePwa(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const mediaMatch = typeof window.matchMedia === "function"
      && window.matchMedia("(display-mode: standalone)").matches;
    const iosStandalone = (window.navigator as any)?.standalone === true;
    return Boolean(mediaMatch || iosStandalone);
  } catch {
    return false;
  }
}

export function isInspectorAppMode(): boolean {
  const mode = typeof process !== "undefined" ? String(process.env?.VITE_APP_MODE || "").trim().toLowerCase() : "";
  return mode === "inspector" || isCapacitorNative();
}

export function shouldPersistAuthSession(role?: string | null): boolean {
  return isInspectorAppMode() || isStandalonePwa() || role === "site_manager";
}

export function isDemoToolsEnabled(): boolean {
  return !isInspectorAppMode();
}
