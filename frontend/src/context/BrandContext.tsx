import React, { createContext, useContext, useState, useEffect } from "react";

export type BrandMode = "nexus";
export type ThemeColor = "forest" | "emerald" | "sky" | "velvet";

export interface BrandConfig {
  mode: BrandMode;
  isEnergia: boolean;
  isNexus: boolean;
  appName: string;
  tagline: string;
  logoUrl: string | null;
  primaryColor: string;
  badgeText: string;
  badgeGradient: string;
}

interface BrandContextType {
  brandMode: BrandMode;
  setBrandMode: (mode: BrandMode) => void;
  brand: BrandConfig;
  themeColor: ThemeColor;
  setThemeColor: (theme: ThemeColor) => void;
}

const BrandContext = createContext<BrandContextType | undefined>(undefined);

const THEME_STORAGE_KEY = "crm_theme_mode_v2";

export const BrandProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [themeColor, setThemeColorState] = useState<ThemeColor>(() => {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === "emerald") return "emerald";
    return "forest"; // Default to Deep Forest & Soft Mint
  });

  const setThemeColor = (theme: ThemeColor) => {
    const normalized: ThemeColor = theme === "emerald" ? "emerald" : "forest";
    setThemeColorState(normalized);
    localStorage.setItem(THEME_STORAGE_KEY, normalized);
  };

  const brandMode: BrandMode = "nexus";
  const setBrandMode = () => {};

  useEffect(() => {
    document.title = "Nexus CRM | Workspace OS";
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove("theme-sky", "theme-emerald", "theme-velvet", "theme-forest");
    if (themeColor === "emerald") {
      root.classList.add("theme-emerald");
    } else {
      root.classList.add("theme-forest");
    }
  }, [themeColor]);

  const isForest = themeColor !== "emerald";

  const brand: BrandConfig = {
    mode: "nexus",
    isEnergia: false,
    isNexus: true,
    appName: "NEXUS CRM",
    tagline: "Workspace OS",
    logoUrl: null,
    primaryColor: isForest ? "#235347" : "#059669",
    badgeText: "NX",
    badgeGradient: isForest
      ? "bg-gradient-to-br from-[#235347] to-[#163832] shadow-[#051F20]/30"
      : "bg-gradient-to-r from-[#1D4ED8] via-[#0D9488] to-[#10B981] shadow-emerald-500/20",
  };

  return (
    <BrandContext.Provider value={{ brandMode, setBrandMode, brand, themeColor, setThemeColor }}>
      {children}
    </BrandContext.Provider>
  );
};

export const useBrand = (): BrandContextType => {
  const context = useContext(BrandContext);
  if (!context) {
    throw new Error("useBrand must be used within a BrandProvider");
  }
  return context;
};
