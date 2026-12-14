import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  Image as ImageIcon,
  Type,
  MousePointerClick,
  Minus,
  Upload,
  Link2,
  Trash2,
  ArrowUp,
  ArrowDown,
  Smartphone,
  Monitor,
  Code2,
  LayoutTemplate,
  Send,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Sparkles,
  Tag,
  Layers,
  MessageCircle,
  FileText,
  ShoppingBag,
  Search,
  ChevronDown
} from "lucide-react";
import { campaignsApi } from "../api/marketing";
import { apiClient } from "../lib/apiClient";
import { buildTrackedCampaignUrl, DEFAULT_PUBLIC_QUOTE_URL } from "../utils/campaignTrackingUrl";

export type BuilderThemeId = "dark_promo" | "clean_corporate" | "brand_emerald";

export interface EmailPosterBlock {
  id: string;
  type: "poster";
  imageUrl: string;
  clickUrl: string;
  altText: string;
  interestTag?: string;
  fullBleed?: boolean;
}

export interface EmailTextBlock {
  id: string;
  type: "text";
  heading: string;
  body: string;
  align: "center" | "left";
}

export interface EmailButtonBlock {
  id: string;
  type: "button";
  label: string;
  url: string;
  bgColor: string;
  textColor: string;
}

export interface EmailDividerBlock {
  id: string;
  type: "divider";
}

export type EmailBuilderBlock =
  | EmailPosterBlock
  | EmailTextBlock
  | EmailButtonBlock
  | EmailDividerBlock;

export type LogoPlacement = "top" | "footer" | "none";

export interface FeaturedProductConfig {
  productId: string;
  promoPrice?: number | null;
  promoBadge?: string | null;
}

export interface EmailBuilderState {
  theme: BuilderThemeId;
  brandName: string;
  showBrandLogo?: boolean;
  logoPlacement?: LogoPlacement;
  footerText: string;
  blocks: EmailBuilderBlock[];
  featuredProducts?: FeaturedProductConfig[];
}

interface CampaignEmailBuilderProps {
  campaignId: string;
  campaignName: string;
  campaignCode?: string;
  currency?: string;
  subject: string;
  bodyHtml: string;
  onChangeBodyHtml: (html: string) => void;
  defaultTestEmail?: string;
  whatsappNumber?: string;
  token?: string | null;
}

const SLICE_TAG_PRESETS = [
  "Porta Cabins",
  "Modular Kitchen",
  "Electrical & Plumbing",
  "Rental & AMC",
  "Safety Equipment"
];

const BUILDER_MARKER_REGEX = /<!--\s*NEXUS_EMAIL_BUILDER_V1:([A-Za-z0-9+/=]+)\s*-->/;

const THEME_CONFIG: Record<
  BuilderThemeId,
  {
    label: string;
    outerBg: string;
    cardBg: string;
    textColor: string;
    mutedColor: string;
    headingColor: string;
    dividerColor: string;
    footerBg: string;
    footerText: string;
    accentColor: string;
  }
> = {
  dark_promo: {
    label: "Dark Promo Poster",
    outerBg: "#f1f5f9",
    cardBg: "#0b0f17",
    textColor: "#e2e8f0",
    mutedColor: "#94a3b8",
    headingColor: "#ffffff",
    dividerColor: "#1e293b",
    footerBg: "#070a10",
    footerText: "#94a3b8",
    accentColor: "#ef4444"
  },
  clean_corporate: {
    label: "Clean White",
    outerBg: "#f1f5f9",
    cardBg: "#ffffff",
    textColor: "#334155",
    mutedColor: "#64748b",
    headingColor: "#0f172a",
    dividerColor: "#e2e8f0",
    footerBg: "#f8fafc",
    footerText: "#64748b",
    accentColor: "#2563eb"
  },
  brand_emerald: {
    label: "Brand Emerald",
    outerBg: "#ecfdf5",
    cardBg: "#ffffff",
    textColor: "#1f2937",
    mutedColor: "#4b5563",
    headingColor: "#064e3b",
    dividerColor: "#d1fae5",
    footerBg: "#f0fdf4",
    footerText: "#6b7280",
    accentColor: "#059669"
  }
};

const BUTTON_PRESETS = [
  { label: "Red", bg: "#ef4444", text: "#ffffff" },
  { label: "Emerald", bg: "#059669", text: "#ffffff" },
  { label: "Blue", bg: "#2563eb", text: "#ffffff" },
  { label: "Amber", bg: "#f59e0b", text: "#111827" },
  { label: "White", bg: "#ffffff", text: "#0f172a" },
  { label: "Dark", bg: "#0f172a", text: "#ffffff" }
];

const PLACEHOLDERS = [
  { tag: "{{firstName}}", label: "First Name" },
  { tag: "{{lastName}}", label: "Last Name" },
  { tag: "{{company}}", label: "Company" },
  { tag: "{{campaignName}}", label: "Campaign" },
  { tag: "{{storefrontUrl}}", label: "Storefront Link" }
];

const uid = () => Math.random().toString(36).slice(2, 10);

const escapeHtml = (str: string): string =>
  String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const encodeState = (state: EmailBuilderState): string => {
  try {
    const json = JSON.stringify(state);
    const bytes = new TextEncoder().encode(json);
    let binary = "";
    bytes.forEach((b) => {
      binary += String.fromCharCode(b);
    });
    return btoa(binary);
  } catch {
    return "";
  }
};

const decodeState = (html: string): EmailBuilderState | null => {
  const match = String(html || "").match(BUILDER_MARKER_REGEX);
  if (!match || !match[1]) return null;
  try {
    const binary = atob(match[1]);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json);
    if (parsed && Array.isArray(parsed.blocks)) {
      return parsed as EmailBuilderState;
    }
    return null;
  } catch {
    return null;
  }
};

export const validateCampaignEmailBodyHtml = (html: string): string | null => {
  const decoded = decodeState(html);
  if (!decoded) return null;

  const hasEmptyPoster = decoded.blocks.some(
    (b) => b.type === "poster" && !String(b.imageUrl || "").trim()
  );
  if (hasEmptyPoster) {
    return "Upload or generate a poster image (or remove the blank poster block) before sending.";
  }

  const firstPosterHref = decoded.blocks
    .filter((b): b is Extract<EmailBuilderBlock, { type: "poster" }> => b.type === "poster")
    .map((b) => normalizeUrl(b.clickUrl))
    .find(Boolean);

  const hasDeadButton = decoded.blocks.some(
    (b) => b.type === "button" && !normalizeUrl(b.url) && !firstPosterHref
  );
  if (hasDeadButton) {
    return "Set a destination URL on every CTA button before sending.";
  }

  return null;
};

const normalizeUrl = (url: string): string => {
  const trimmed = String(url || "").trim();
  if (!trimmed || /^https?:\/\/?$/i.test(trimmed)) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
};

export const compileVisualEmailHtml = (state: EmailBuilderState): string => {
  const theme = THEME_CONFIG[state.theme] || THEME_CONFIG.dark_promo;
  const encoded = encodeState(state);

  const firstButtonUrl =
    state.blocks
      .filter((b): b is Extract<EmailBuilderBlock, { type: "button" }> => b.type === "button")
      .map((b) => normalizeUrl(b.url))
      .find(Boolean) || "";
  const firstPosterUrl =
    state.blocks
      .filter((b): b is Extract<EmailBuilderBlock, { type: "poster" }> => b.type === "poster")
      .map((b) => normalizeUrl(b.clickUrl))
      .find(Boolean) || "";

  const blockRows = state.blocks
    .map((block) => {
      if (block.type === "poster") {
        const imgSrc = String(block.imageUrl || "").trim();
        if (!imgSrc) {
          return `<!-- NEXUS_EMPTY_POSTER_START -->
            <tr>
              <td align="center" style="padding: 32px 24px; background-color: ${theme.cardBg}; color: ${theme.mutedColor}; font-family: Arial, Helvetica, sans-serif; font-size: 13px; border-bottom: 1px dashed ${theme.dividerColor};">
                Upload a Canva poster or paste an image URL to preview it here
              </td>
            </tr>
            <!-- NEXUS_EMPTY_POSTER_END -->`;
        }
        const safeAlt = escapeHtml(block.altText || state.brandName || "Promotional Poster");
        // Ensure poster stays clickable by falling back to primary CTA button URL if poster link was left blank
        const safeHref = normalizeUrl(block.clickUrl) || firstButtonUrl;
        const safeTag = escapeHtml((block.interestTag || block.altText || "Poster Slice").trim());
        const imgTag = `<img src="${escapeHtml(imgSrc)}" alt="${safeAlt}" width="600" style="display:block;width:100%;max-width:600px;height:auto;border:0;outline:none;text-decoration:none;" />`;
        const content = safeHref
          ? `<a href="${escapeHtml(safeHref)}" data-nexus-tag="${safeTag}" target="_blank" style="display:block;text-decoration:none;border:0;">${imgTag}</a>`
          : imgTag;
        return `
          <tr>
            <td align="center" style="padding: 0; margin: 0; line-height: 0; font-size: 0;">
              ${content}
            </td>
          </tr>`;
      }

      if (block.type === "text") {
        const headingHtml = block.heading.trim()
          ? `<h2 class="nexus-heading" style="margin: 0 0 10px 0; font-family: Arial, Helvetica, sans-serif; font-size: 22px; line-height: 1.3; font-weight: 700; color: ${theme.headingColor}; text-align: ${block.align};">${escapeHtml(block.heading)}</h2>`
          : "";
        const bodyHtml = block.body.trim()
          ? `<p style="margin: 0; font-family: Arial, Helvetica, sans-serif; font-size: 15px; line-height: 1.55; color: ${theme.textColor}; text-align: ${block.align};">${escapeHtml(block.body).replace(/\n/g, "<br/>")}</p>`
          : "";
        return `
          <tr>
            <td class="nexus-text-td" style="padding: 22px 26px 12px 26px; background-color: ${theme.cardBg};">
              ${headingHtml}
              ${bodyHtml}
            </td>
          </tr>`;
      }

      if (block.type === "button") {
        const safeHref = normalizeUrl(block.url) || firstPosterUrl || "#";
        const safeLabel = escapeHtml(block.label || "Learn More");
        const safeBtnBg = escapeHtml(block.bgColor || theme.accentColor);
        const safeBtnText = escapeHtml(block.textColor || "#ffffff");
        return `
          <tr>
            <td class="nexus-text-td" align="center" style="padding: 10px 26px 26px 26px; background-color: ${theme.cardBg};">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td align="center" style="border-radius: 8px; background-color: ${safeBtnBg}; background-image: linear-gradient(${safeBtnBg}, ${safeBtnBg});">
                    <a class="nexus-cta-btn" href="${escapeHtml(safeHref)}" data-nexus-tag="${safeLabel}" target="_blank" style="display: inline-block; padding: 14px 34px; mso-padding-alt: 14px 34px; font-family: Arial, Helvetica, sans-serif; font-size: 15px; font-weight: 700; color: ${safeBtnText}; text-decoration: none; border-radius: 8px; letter-spacing: 0.3px;">
                      ${safeLabel}
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>`;
      }

      if (block.type === "divider") {
        return `
          <tr>
            <td style="padding: 8px 28px; background-color: ${theme.cardBg};">
              <div style="height: 1px; background-color: ${theme.dividerColor}; line-height: 1px; font-size: 1px;">&nbsp;</div>
            </td>
          </tr>`;
      }

      return "";
    })
    .join("\n");

  const safeBrand = escapeHtml(state.brandName || "FACE");
  const safeFooter = escapeHtml(state.footerText || "You are receiving this promotional update from our team.");
  const placement: LogoPlacement =
    state.logoPlacement || (state.showBrandLogo === false ? "none" : "top");
  // Always pair dark-text logo with a white-locked badge so Gmail Mobile Dark Mode never leaves white logo text on an inverted white card
  const logoToken = "{{faceLogoLightUrl}}";
  const logoBadgeStyle =
    "display:inline-block;background-color:#ffffff;background-image:linear-gradient(#ffffff,#ffffff);border:1px solid #e2e8f0;border-radius:10px;padding:7px 14px;line-height:1;";

  const logoHeaderRow =
    placement === "top"
      ? `
          <tr>
            <td align="center" style="padding: 18px 24px 12px 24px; background-color: ${theme.cardBg};">
              <span style="${logoBadgeStyle}">
                <img src="${logoToken}" alt="${safeBrand}" height="24" style="display:block;height:24px;width:auto;max-width:140px;border:0;outline:none;text-decoration:none;" />
              </span>
            </td>
          </tr>`
      : "";

  const footerLogoHtml =
    placement === "footer"
      ? `<div style="margin: 0 0 12px 0;"><span style="${logoBadgeStyle}"><img src="${logoToken}" alt="${safeBrand}" height="20" style="display:block;height:20px;width:auto;max-width:125px;border:0;" /></span></div>`
      : `<p style="margin: 0 0 6px 0; font-weight: 600; color: ${theme.mutedColor};">${safeBrand}</p>`;

  const outerPadding = "20px 12px";
  const cardRadius = "14px";

  return `<!DOCTYPE html>
<html lang="en" data-nexus-visual="true">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="color-scheme" content="light only" />
  <meta name="supported-color-schemes" content="light only" />
  <title>${safeBrand}</title>
  <style type="text/css">
    :root { color-scheme: light only; supported-color-schemes: light only; }
    @media only screen and (max-width: 600px) {
      .nexus-outer-td { padding: 0 !important; }
      .nexus-card-table { border-radius: 0 !important; width: 100% !important; max-width: 100% !important; border: none !important; }
      .nexus-text-td { padding: 18px 18px !important; }
      .nexus-heading { font-size: 20px !important; }
      .nexus-cta-btn { padding: 14px 28px !important; }
    }
  </style>
</head>
<body style="margin:0;padding:0;background-color:${theme.outerBg};-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;">
  <!-- NEXUS_EMAIL_BUILDER_V1:${encoded} -->
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${theme.outerBg};margin:0;padding:0;">
    <tr>
      <td class="nexus-outer-td" align="center" style="padding: ${outerPadding};">
        <!--[if mso]>
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" align="center">
        <tr><td style="background-color:${theme.cardBg};">
        <![endif]-->
        <table class="nexus-card-table" role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;background-color:${theme.cardBg};border-radius:${cardRadius};border:1px solid ${theme.dividerColor};box-shadow:0 6px 24px rgba(15,23,42,0.12);overflow:hidden;">
          ${logoHeaderRow}
          ${blockRows}
          <tr>
            <td align="center" style="padding: 18px 24px; background-color: ${theme.footerBg}; border-top: 1px solid ${theme.dividerColor}; font-family: Arial, Helvetica, sans-serif; font-size: 12px; line-height: 1.5; color: ${theme.footerText};">
              ${footerLogoHtml}
              <p style="margin: 0 0 10px 0;">${safeFooter}</p>
              <p style="margin: 0;">
                Don't want these emails?
                <a href="{{unsubscribeUrl}}" style="color: ${theme.mutedColor}; text-decoration: underline;">Unsubscribe</a>
              </p>
            </td>
          </tr>
        </table>
        <!--[if mso]>
        </td></tr></table>
        <![endif]-->
      </td>
    </tr>
  </table>
</body>
</html>`;
};

const getDefaultCrmQuoteBase = (): string =>
  typeof window !== "undefined" ? `${window.location.origin}/quote` : "/quote";

const getDefaultCxOfferBase = (): string =>
  typeof window !== "undefined" ? `${window.location.origin}/offer` : "/offer";

const getDefaultCampaignStorefrontBase = (campaignCode?: string): string => {
  const origin =
    typeof window !== "undefined" && window.location?.origin
      ? window.location.origin
      : "http://localhost:5173";
  const cleanCode = String(campaignCode || "").trim();
  return cleanCode ? `${origin}/c/${encodeURIComponent(cleanCode)}` : `${origin}/catalog`;
};

const createDefaultBuilderState = (campaignName: string, campaignCode?: string): EmailBuilderState => {
  const slug = (campaignCode || campaignName || "campaign").trim();
  const defaultDestination = buildTrackedCampaignUrl(
    slug,
    "email",
    "newsletter",
    getDefaultCampaignStorefrontBase(campaignCode || campaignName)
  );
  return {
    theme: "dark_promo",
    brandName: "FACE",
    showBrandLogo: true,
    logoPlacement: "top",
    footerText: `Sent by FACE — ${campaignName || "Promotional Campaign"}.`,
    blocks: [
      {
        id: uid(),
        type: "poster",
        imageUrl: "",
        clickUrl: defaultDestination,
        altText: `${campaignName || "Promotional"} Offer Poster`,
        fullBleed: true
      },
      {
        id: uid(),
        type: "text",
        heading: "Hi {{firstName}}, don't miss this exclusive offer!",
        body: "Explore curated campaign offers and request an instant quote for {{company}} below.",
        align: "center"
      },
      {
        id: uid(),
        type: "button",
        label: "Explore Offer",
        url: defaultDestination,
        bgColor: "#ef4444",
        textColor: "#ffffff"
      }
    ]
  };
};

export function CampaignEmailBuilder({
  campaignId,
  campaignName,
  campaignCode,
  currency = "SAR",
  subject,
  bodyHtml,
  onChangeBodyHtml,
  defaultTestEmail,
  whatsappNumber,
  token
}: CampaignEmailBuilderProps) {
  const initialDecoded = useMemo(() => decodeState(bodyHtml), []);
  const isLegacyRawHtml = Boolean(bodyHtml && bodyHtml.trim() && !initialDecoded);

  const [mode, setMode] = useState<"VISUAL" | "HTML">(isLegacyRawHtml ? "HTML" : "VISUAL");
  const [hasRawHtmlEdits, setHasRawHtmlEdits] = useState(false);
  const [pendingModeSwitchConfirm, setPendingModeSwitchConfirm] = useState(false);
  const [builderState, setBuilderState] = useState<EmailBuilderState>(
    () => initialDecoded || createDefaultBuilderState(campaignName, campaignCode)
  );
  const [previewDevice, setPreviewDevice] = useState<"mobile" | "desktop">("mobile");
  const [uploadingBlockId, setUploadingBlockId] = useState<string | null>(null);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // ElevenLabs AI Poster Generator state
  const [aiOpenBlockId, setAiOpenBlockId] = useState<string | null>(null);
  const [aiPrompt, setAiPrompt] = useState<string>("");
  const [aiStyle, setAiStyle] = useState<"dark_promo" | "clean_corporate" | "festival_sale" | "product_showcase">("dark_promo");
  const [aiAspectRatio, setAiAspectRatio] = useState<"3:4" | "1:1" | "16:9" | "4:5">("16:9");
  const [isGeneratingAi, setIsGeneratingAi] = useState<boolean>(false);

  // Send Test Email state
  const [testEmail, setTestEmail] = useState(defaultTestEmail || "");
  const [isSendingTest, setIsSendingTest] = useState(false);
  const [testResult, setTestResult] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Price Book Showcase & Offers Tab Sync state
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [catalogSearch, setCatalogSearch] = useState("");
  const [catalogItems, setCatalogItems] = useState<
    Array<{ id: string; sku: string; name: string; category?: string; unitPrice: number; description?: string }>
  >([]);
  const [loadingCatalog, setLoadingCatalog] = useState(false);
  const [offerTabConfig, setOfferTabConfig] = useState<Record<string, any> | null>(null);
  const [offerTabFeatured, setOfferTabFeatured] = useState<FeaturedProductConfig[]>([]);
  const [syncingOffers, setSyncingOffers] = useState(false);
  const [syncNotice, setSyncNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    const loadCatalogAndOffers = async () => {
      setLoadingCatalog(true);
      try {
        const [pbRes, offerRes] = await Promise.all([
          apiClient("/api/v1/price-book"),
          campaignId ? apiClient(`/api/v1/campaigns/${campaignId}/offers`).catch(() => null) : Promise.resolve(null)
        ]);
        if (pbRes.ok && active) {
          const data = await pbRes.json();
          if (Array.isArray(data)) {
            setCatalogItems(data.filter((item: any) => item?.isActive !== false));
          }
        }
        if (offerRes && offerRes.ok && active) {
          const offerData = await offerRes.json();
          const cfg = offerData?.config || null;
          setOfferTabConfig(cfg);
          setOfferTabFeatured(Array.isArray(cfg?.featuredProducts) ? cfg.featuredProducts : []);
        }
      } catch {}
      if (active) setLoadingCatalog(false);
    };
    loadCatalogAndOffers();
    return () => {
      active = false;
    };
  }, [campaignId]);

  const handleImportFromOffersTab = () => {
    if (offerTabFeatured.length === 0) return;
    setSyncNotice(null);
    setBuilderState((prev) => ({
      ...prev,
      featuredProducts: offerTabFeatured.map((item) => ({
        productId: item.productId,
        promoPrice: item.promoPrice ?? null,
        promoBadge: item.promoBadge ?? "Featured Offer"
      }))
    }));
    setSyncNotice({
      type: "ok",
      text: `Imported ${offerTabFeatured.length} product(s) from Campaign Offers tab.`
    });
  };

  const handleSyncToOffersTab = async () => {
    if (!campaignId) return;
    setSyncingOffers(true);
    setSyncNotice(null);
    try {
      const baseCfg = offerTabConfig || {};
      const res = await apiClient(`/api/v1/campaigns/${campaignId}/offers`, {
        method: "PUT",
        body: JSON.stringify({
          enabled: baseCfg.enabled !== false,
          overrideHeroBanner: Boolean(baseCfg.overrideHeroBanner),
          heroBannerUrl: baseCfg.heroBannerUrl ?? null,
          heroTitle: baseCfg.heroTitle ?? null,
          heroSubtitle: baseCfg.heroSubtitle ?? null,
          expiredBehavior: baseCfg.expiredBehavior || "catalog_fallback",
          expiredRedirectUrl: baseCfg.expiredRedirectUrl ?? null,
          featuredProducts: selectedFeatured
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "Failed to sync to Campaign Offers tab");
      setOfferTabFeatured(selectedFeatured);
      setOfferTabConfig(data?.config || { ...baseCfg, featuredProducts: selectedFeatured });
      setSyncNotice({
        type: "ok",
        text: `Synced ${selectedFeatured.length} product(s) to Campaign Offers tab & /c/ Storefront.`
      });
    } catch (err: any) {
      setSyncNotice({
        type: "err",
        text: err?.message || "Failed to sync products to Campaign Offers tab"
      });
    } finally {
      setSyncingOffers(false);
    }
  };

  const selectedFeatured = builderState.featuredProducts || [];
  const toggleFeaturedProduct = (productId: string) => {
    setBuilderState((prev) => {
      const curr = prev.featuredProducts || [];
      const exists = curr.some((p) => p.productId === productId);
      const next = exists
        ? curr.filter((p) => p.productId !== productId)
        : [...curr, { productId, promoPrice: null, promoBadge: "Featured Offer" }];
      return { ...prev, featuredProducts: next };
    });
  };
  const updateFeaturedProductMeta = (
    productId: string,
    patch: Partial<FeaturedProductConfig>
  ) => {
    setBuilderState((prev) => ({
      ...prev,
      featuredProducts: (prev.featuredProducts || []).map((p) =>
        p.productId === productId ? { ...p, ...patch } : p
      )
    }));
  };
  const filteredCatalog = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    if (!q) return catalogItems;
    return catalogItems.filter(
      (i) =>
        String(i.name || "").toLowerCase().includes(q) ||
        String(i.sku || "").toLowerCase().includes(q) ||
        String(i.category || "").toLowerCase().includes(q)
    );
  }, [catalogItems, catalogSearch]);

  const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  // Keep parent bodyHtml synced whenever builderState changes in VISUAL mode
  useEffect(() => {
    if (mode === "VISUAL") {
      const compiled = compileVisualEmailHtml(builderState);
      if (compiled !== bodyHtml) {
        onChangeBodyHtml(compiled);
      }
    }
  }, [builderState, mode]);

  const updateBlock = (id: string, patch: Partial<EmailBuilderBlock>) => {
    setBuilderState((prev) => ({
      ...prev,
      blocks: prev.blocks.map((b) => (b.id === id ? ({ ...b, ...patch } as EmailBuilderBlock) : b))
    }));
  };

  const cleanWaDigits = String(whatsappNumber || "").replace(/\D/g, "");

  const buildDestinationPreset = (
    kind: "face_quote" | "crm_quote" | "cx_offer" | "campaign_storefront" | "whatsapp",
    tag?: string
  ): string => {
    const codeOrSlug = (campaignCode || campaignName || "campaign").trim();
    const cleanTag = (tag || "").trim();

    if (kind === "whatsapp") {
      if (!cleanWaDigits) return "";
      const greeting = cleanTag
        ? `Hi FACE team, I saw your "${campaignName || "Email"}" poster on ${cleanTag} and would like a quote.`
        : `Hi FACE team, I saw your "${campaignName || "Email"}" poster and would like a quote.`;
      return `https://wa.me/${cleanWaDigits}?text=${encodeURIComponent(greeting)}`;
    }

    const base =
      kind === "crm_quote"
        ? getDefaultCrmQuoteBase()
        : kind === "cx_offer"
        ? getDefaultCxOfferBase()
        : kind === "campaign_storefront"
        ? getDefaultCampaignStorefrontBase(codeOrSlug)
        : DEFAULT_PUBLIC_QUOTE_URL;

    let url = buildTrackedCampaignUrl(codeOrSlug, "email", "newsletter", base);
    if (cleanTag) {
      url += `${url.includes("?") ? "&" : "?"}interest=${encodeURIComponent(cleanTag)}`;
    }
    return url;
  };

  const addBlock = (type: EmailBuilderBlock["type"]) => {
    const themeAccent = THEME_CONFIG[builderState.theme].accentColor;
    let newBlock: EmailBuilderBlock;
    if (type === "poster") {
      newBlock = {
        id: uid(),
        type: "poster",
        imageUrl: "",
        clickUrl: buildDestinationPreset("campaign_storefront"),
        altText: "Campaign Poster Slice",
        interestTag: "",
        fullBleed: true
      };
    } else if (type === "text") {
      newBlock = { id: uid(), type: "text", heading: "", body: "Add your offer details here...", align: "center" };
    } else if (type === "button") {
      newBlock = {
        id: uid(),
        type: "button",
        label: "Explore Storefront",
        url: buildDestinationPreset("campaign_storefront"),
        bgColor: themeAccent,
        textColor: "#ffffff"
      };
    } else {
      newBlock = { id: uid(), type: "divider" };
    }
    setBuilderState((prev) => ({ ...prev, blocks: [...prev.blocks, newBlock] }));
  };

  const addTwoSliceStack = () => {
    setBuilderState((prev) => ({
      ...prev,
      blocks: [
        ...prev.blocks,
        {
          id: uid(),
          type: "poster",
          imageUrl: "",
          clickUrl: buildDestinationPreset("crm_quote", "Porta Cabins"),
          altText: "Slice — Porta Cabins",
          interestTag: "Porta Cabins",
          fullBleed: true
        },
        {
          id: uid(),
          type: "poster",
          imageUrl: "",
          clickUrl: buildDestinationPreset("whatsapp", "Modular Kitchen"),
          altText: "Slice — Modular Kitchen",
          interestTag: "Modular Kitchen",
          fullBleed: true
        }
      ]
    }));
  };

  const removeBlock = (id: string) => {
    setBuilderState((prev) => ({ ...prev, blocks: prev.blocks.filter((b) => b.id !== id) }));
  };

  const moveBlock = (index: number, dir: -1 | 1) => {
    setBuilderState((prev) => {
      const target = index + dir;
      if (target < 0 || target >= prev.blocks.length) return prev;
      const copy = [...prev.blocks];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item);
      return { ...prev, blocks: copy };
    });
  };

  const handlePosterFileSelect = async (blockId: string, file: File | null) => {
    if (!file) return;
    setUploadingBlockId(blockId);
    setUploadError(null);
    setUploadNotice(null);
    try {
      const res = await campaignsApi.uploadCampaignAsset(campaignId, file, token);
      updateBlock(blockId, { imageUrl: res.url });
      if (res.isLocalhost) {
        setUploadNotice(
          "Poster uploaded! Note: Since you are on localhost, external Gmail apps won't load localhost images — in production (Render) or with a public image URL they load everywhere."
        );
      }
    } catch (err: any) {
      setUploadError(err?.message || "Failed to upload poster image");
    } finally {
      setUploadingBlockId(null);
    }
  };

  const handleGenerateAiPoster = async (blockId: string) => {
    if (!aiPrompt.trim()) {
      setUploadError("Describe the poster you want ElevenLabs to create (e.g. Black Friday Sale — 20% Off Porta Cabins).");
      return;
    }
    setIsGeneratingAi(true);
    setUploadError(null);
    setUploadNotice(null);
    try {
      const res = await campaignsApi.generateCampaignPoster(campaignId, {
        prompt: aiPrompt.trim(),
        style: aiStyle,
        aspectRatio: aiAspectRatio,
        brandName: builderState.brandName || "FACE"
      });
      updateBlock(blockId, { imageUrl: res.url });
      setAiOpenBlockId(null);
      if (res.isLocalhost) {
        setUploadNotice(
          res.fallbackHint
            ? `${res.fallbackHint} (Localhost images preview here and load publicly on Render.)`
            : "Poster generated! Note: Localhost images preview here and load publicly in Gmail once deployed on Render."
        );
      } else if (res.usedStudioFallback && res.fallbackHint) {
        setUploadNotice(res.fallbackHint);
      }
    } catch (err: any) {
      setUploadError(err?.message || "Failed to generate poster with ElevenLabs");
    } finally {
      setIsGeneratingAi(false);
    }
  };

  const handleSendTest = async () => {
    setTestResult(null);
    if (!testEmail.trim()) {
      setTestResult({ type: "err", text: "Enter your email address to receive a test preview." });
      return;
    }
    if (!subject.trim()) {
      setTestResult({ type: "err", text: "Add an Email Subject Line first." });
      return;
    }
    setIsSendingTest(true);
    try {
      const htmlToSend = mode === "VISUAL" ? compileVisualEmailHtml(builderState) : bodyHtml;
      await campaignsApi.sendTestCampaignEmail(campaignId, {
        toEmail: testEmail.trim(),
        subject: subject.trim(),
        bodyHtml: htmlToSend
      });
      setTestResult({ type: "ok", text: `Test email sent to ${testEmail.trim()}! Check your inbox.` });
    } catch (err: any) {
      setTestResult({ type: "err", text: err?.message || "Failed to send test email" });
    } finally {
      setIsSendingTest(false);
    }
  };

  // Sample-personalized HTML for live iframe preview
  const livePreviewHtml = useMemo(() => {
    const raw = mode === "VISUAL" ? compileVisualEmailHtml(builderState) : bodyHtml || "";
    const previewStorefrontUrl = getDefaultCampaignStorefrontBase(campaignCode || campaignName);
    return raw
      .replace(/{{\s*firstName\s*}}/gi, "Alex")
      .replace(/{{\s*lastName\s*}}/gi, "Morgan")
      .replace(/{{\s*company\s*}}/gi, "Acme Corp")
      .replace(/{{\s*campaignName\s*}}/gi, campaignName || "Campaign")
      .replace(/{{\s*campaignCode\s*}}/gi, campaignCode || "")
      .replace(/{{\s*storefrontUrl\s*}}/gi, previewStorefrontUrl)
      .replace(/{{\s*faceLogoDarkUrl\s*}}/gi, "/face-logo-dark.png")
      .replace(/{{\s*faceLogoLightUrl\s*}}/gi, "/face-logo.png")
      .replace(/{{\s*faceLogoUrl\s*}}/gi, "/face-logo.png")
      .replace(/{{\s*unsubscribeUrl\s*}}/gi, "#unsubscribe-preview");
  }, [mode, builderState, bodyHtml, campaignName, campaignCode]);

  const previewSubject = useMemo(() => {
    return (subject || "(No subject yet)")
      .replace(/{{\s*firstName\s*}}/gi, "Alex")
      .replace(/{{\s*lastName\s*}}/gi, "Morgan")
      .replace(/{{\s*company\s*}}/gi, "Acme Corp")
      .replace(/{{\s*campaignName\s*}}/gi, campaignName || "Campaign")
      .replace(/{{\s*campaignCode\s*}}/gi, campaignCode || "");
  }, [subject, campaignName, campaignCode]);

  const handleSelectVisualMode = () => {
    if (mode === "VISUAL") return;
    if (hasRawHtmlEdits) {
      setPendingModeSwitchConfirm(true);
      return;
    }
    setMode("VISUAL");
  };

  return (
    <div className="space-y-4">
      {/* Mode Switcher */}
      <div className="flex items-center justify-between flex-wrap gap-2 bg-slate-50 dark:bg-slate-800/60 p-2 rounded-xl border border-slate-200 dark:border-slate-700">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleSelectVisualMode}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              mode === "VISUAL"
                ? "bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-sm border border-blue-200 dark:border-blue-800"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
            }`}
          >
            <LayoutTemplate className="w-3.5 h-3.5" />
            <span>Visual Poster Builder</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setPendingModeSwitchConfirm(false);
              setMode("HTML");
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              mode === "HTML"
                ? "bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-sm border border-blue-200 dark:border-blue-800"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
            }`}
          >
            <Code2 className="w-3.5 h-3.5" />
            <span>Raw HTML</span>
          </button>
        </div>

        <span className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1 px-1">
          <Sparkles className="w-3.5 h-3.5 text-emerald-500" />
          Auto UTM + Smart Quote Pre-fill + Hot-Click Rep Alert active
        </span>
      </div>

      {/* Main Split: Editor (Left) + Live Inbox Preview (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* LEFT COLUMN: Editor */}
        <div className="lg:col-span-7 space-y-3">
          {pendingModeSwitchConfirm && (
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex items-center justify-between flex-wrap gap-2">
              <span className="font-medium">
                Switching back to Visual Builder will overwrite your manual Raw HTML edits.
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPendingModeSwitchConfirm(false)}
                  className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-amber-300 text-xs font-semibold cursor-pointer"
                >
                  Stay in Raw HTML
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPendingModeSwitchConfirm(false);
                    setHasRawHtmlEdits(false);
                    setMode("VISUAL");
                  }}
                  className="px-2.5 py-1 rounded-lg bg-amber-600 text-white text-xs font-bold cursor-pointer"
                >
                  Switch &amp; Regenerate
                </button>
              </div>
            </div>
          )}

          {mode === "HTML" ? (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 flex-wrap">
                {PLACEHOLDERS.map((p) => (
                  <button
                    key={p.tag}
                    type="button"
                    onClick={() => {
                      setHasRawHtmlEdits(true);
                      onChangeBodyHtml(`${bodyHtml}${p.tag}`);
                    }}
                    className="px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 font-mono text-[11px] hover:bg-blue-100 cursor-pointer"
                  >
                    {p.tag}
                  </button>
                ))}
              </div>
              <textarea
                rows={12}
                value={bodyHtml}
                onChange={(e) => {
                  setHasRawHtmlEdits(true);
                  onChangeBodyHtml(e.target.value);
                }}
                placeholder="<p>Hi {{firstName}}, ...</p>"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono text-xs"
              />
            </div>
          ) : (
            <div className="space-y-3">
              {/* Theme Picker + FACE Logo Header Toggle */}
              <div className="flex items-center justify-between flex-wrap gap-2 p-2.5 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200/80 dark:border-slate-700/80">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">Theme:</span>
                  {(Object.keys(THEME_CONFIG) as BuilderThemeId[]).map((tId) => (
                    <button
                      key={tId}
                      type="button"
                      onClick={() => setBuilderState((prev) => ({ ...prev, theme: tId }))}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                        builderState.theme === tId
                          ? "bg-slate-900 text-white border-slate-900 dark:bg-blue-600 dark:border-blue-600"
                          : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      {THEME_CONFIG[tId].label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1">
                  <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 mr-0.5">Logo:</span>
                  {(
                    [
                      { id: "top" as LogoPlacement, label: "Top" },
                      { id: "footer" as LogoPlacement, label: "Footer" },
                      { id: "none" as LogoPlacement, label: "Off" }
                    ]
                  ).map((lp) => {
                    const activePlacement: LogoPlacement =
                      builderState.logoPlacement || (builderState.showBrandLogo === false ? "none" : "top");
                    return (
                      <button
                        key={lp.id}
                        type="button"
                        onClick={() =>
                          setBuilderState((prev) => ({
                            ...prev,
                            logoPlacement: lp.id,
                            showBrandLogo: lp.id !== "none"
                          }))
                        }
                        className={`px-2 py-1 rounded-lg text-[10px] font-bold border transition-all cursor-pointer ${
                          activePlacement === lp.id
                            ? "bg-emerald-600 text-white border-emerald-600"
                            : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                        }`}
                      >
                        {lp.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {uploadError && (
                <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{uploadError}</span>
                </div>
              )}

              {uploadNotice && (
                <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-[11px] flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{uploadNotice}</span>
                </div>
              )}

              {/* Blocks Stack */}
              <div className="space-y-2.5">
                {builderState.blocks.map((block, idx) => (
                  <div
                    key={block.id}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/70 space-y-2.5 shadow-sm"
                  >
                    {/* Block Header */}
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        {block.type === "poster" && <ImageIcon className="w-3.5 h-3.5 text-purple-500" />}
                        {block.type === "text" && <Type className="w-3.5 h-3.5 text-blue-500" />}
                        {block.type === "button" && <MousePointerClick className="w-3.5 h-3.5 text-emerald-500" />}
                        {block.type === "divider" && <Minus className="w-3.5 h-3.5 text-slate-400" />}
                        <span>
                          {block.type === "poster"
                            ? "Clickable Poster Image"
                            : block.type === "text"
                            ? "Headline & Text"
                            : block.type === "button"
                            ? "Call-to-Action Button"
                            : "Divider"}
                        </span>
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => moveBlock(idx, -1)}
                          disabled={idx === 0}
                          title="Move Up"
                          className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-500 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveBlock(idx, 1)}
                          disabled={idx === builderState.blocks.length - 1}
                          title="Move Down"
                          className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-500 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeBlock(block.id)}
                          title="Remove Block"
                          className="p-1 rounded hover:bg-rose-50 dark:hover:bg-rose-950/40 text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Poster Block Controls */}
                    {block.type === "poster" && (
                      <div className="space-y-2">
                        <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                          <input
                            ref={(el) => {
                              fileInputRefs.current[block.id] = el;
                            }}
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/gif"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0] || null;
                              handlePosterFileSelect(block.id, f);
                              e.target.value = "";
                            }}
                          />
                          <button
                            type="button"
                            onClick={() => fileInputRefs.current[block.id]?.click()}
                            disabled={uploadingBlockId === block.id}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs shrink-0 cursor-pointer disabled:opacity-50"
                          >
                            {uploadingBlockId === block.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Upload className="w-3.5 h-3.5" />
                            )}
                            <span>Upload</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setAiOpenBlockId((prev) => (prev === block.id ? null : block.id))
                            }
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold text-xs shrink-0 cursor-pointer border transition-all ${
                              aiOpenBlockId === block.id
                                ? "bg-slate-900 text-white border-slate-900 dark:bg-emerald-600 dark:border-emerald-600"
                                : "bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800"
                            }`}
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>AI Poster</span>
                          </button>
                          <input
                            type="text"
                            value={block.imageUrl}
                            onChange={(e) => updateBlock(block.id, { imageUrl: e.target.value })}
                            placeholder="or paste public image URL (https://...)"
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-100"
                          />
                        </div>

                        {/* Inline ElevenLabs AI Poster Generator Drawer */}
                        {aiOpenBlockId === block.id && (
                          <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/80 space-y-2.5">
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] font-bold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                                <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                                Generate Poster with AI
                              </span>
                              <button
                                type="button"
                                onClick={() => setAiOpenBlockId(null)}
                                className="text-[10px] font-semibold text-slate-500 hover:text-slate-700 cursor-pointer"
                              >
                                Close
                              </button>
                            </div>
                            <textarea
                              rows={2}
                              value={aiPrompt}
                              onChange={(e) => setAiPrompt(e.target.value)}
                              placeholder="Describe your poster (e.g. Black Friday Sale on Modular Office Cabins — Flat 20% Off, Ends Sunday, dark luxury style)"
                              className="w-full px-2.5 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                            />
                            <div className="flex items-center justify-between flex-wrap gap-2">
                              <div className="flex items-center gap-1 flex-wrap">
                                {[
                                  { id: "dark_promo" as const, label: "Dark Promo" },
                                  { id: "clean_corporate" as const, label: "Corporate" },
                                  { id: "festival_sale" as const, label: "Festival" },
                                  { id: "product_showcase" as const, label: "Product" }
                                ].map((s) => (
                                  <button
                                    key={s.id}
                                    type="button"
                                    onClick={() => setAiStyle(s.id)}
                                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold border cursor-pointer ${
                                      aiStyle === s.id
                                        ? "bg-slate-900 text-white border-slate-900"
                                        : "bg-white text-slate-600 border-slate-200"
                                    }`}
                                  >
                                    {s.label}
                                  </button>
                                ))}
                              </div>
                              <div className="flex items-center gap-1">
                                {(
                                  [
                                    { id: "16:9" as const, label: "16:9 Banner" },
                                    { id: "1:1" as const, label: "1:1 Square" },
                                    { id: "4:5" as const, label: "4:5 Portrait" },
                                    { id: "3:4" as const, label: "3:4 Tall" }
                                  ]
                                ).map((ratio) => (
                                  <button
                                    key={ratio.id}
                                    type="button"
                                    onClick={() => setAiAspectRatio(ratio.id)}
                                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold border cursor-pointer ${
                                      aiAspectRatio === ratio.id
                                        ? "bg-emerald-700 text-white border-emerald-700"
                                        : "bg-white text-slate-600 border-slate-200"
                                    }`}
                                  >
                                    {ratio.label}
                                  </button>
                                ))}
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={isGeneratingAi || !aiPrompt.trim()}
                              onClick={() => handleGenerateAiPoster(block.id)}
                              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-xs cursor-pointer"
                            >
                              {isGeneratingAi ? (
                                <>
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  <span>Generating poster with AI (~5–15s)...</span>
                                </>
                              ) : (
                                <>
                                  <Sparkles className="w-3.5 h-3.5" />
                                  <span>Generate Poster</span>
                                </>
                              )}
                            </button>
                          </div>
                        )}

                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between flex-wrap gap-1.5">
                            <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                              Tap Destination (auto-adds UTM + form pre-fill):
                            </span>
                            <div className="flex items-center gap-1 flex-wrap">
                              <button
                                type="button"
                                onClick={() =>
                                  updateBlock(block.id, {
                                    clickUrl: buildDestinationPreset("crm_quote", block.interestTag)
                                  })
                                }
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 text-[10px] font-bold hover:bg-blue-100 cursor-pointer"
                              >
                                <Link2 className="w-3 h-3" />
                                <span>CRM Quote Page</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  updateBlock(block.id, {
                                    clickUrl: buildDestinationPreset("cx_offer", block.interestTag)
                                  })
                                }
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800 text-[10px] font-bold hover:bg-purple-100 cursor-pointer"
                              >
                                <Sparkles className="w-3 h-3" />
                                <span>1-Click CX Offer</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  updateBlock(block.id, {
                                    clickUrl: buildDestinationPreset("campaign_storefront", block.interestTag)
                                  })
                                }
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800 text-[10px] font-bold hover:bg-teal-100 cursor-pointer"
                              >
                                <ShoppingBag className="w-3 h-3" />
                                <span>Campaign Storefront</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  updateBlock(block.id, {
                                    clickUrl: buildDestinationPreset("face_quote", block.interestTag)
                                  })
                                }
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-[10px] font-bold hover:bg-slate-200 cursor-pointer"
                              >
                                <FileText className="w-3 h-3" />
                                <span>FACE Website</span>
                              </button>
                              <button
                                type="button"
                                disabled={!cleanWaDigits}
                                title={
                                  cleanWaDigits
                                    ? "Link to WhatsApp Business sales chat"
                                    : "Configure TWILIO_WHATSAPP_NUMBER to enable WhatsApp Sales link"
                                }
                                onClick={() =>
                                  updateBlock(block.id, {
                                    clickUrl: buildDestinationPreset("whatsapp", block.interestTag)
                                  })
                                }
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[10px] font-bold hover:bg-emerald-100 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                              >
                                <MessageCircle className="w-3 h-3" />
                                <span>WhatsApp Sales</span>
                              </button>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <Link2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <input
                              type="text"
                              value={block.clickUrl}
                              onChange={(e) => updateBlock(block.id, { clickUrl: e.target.value })}
                              placeholder="Click destination URL (pick a preset above or paste your own https://...)"
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-100"
                            />
                          </div>

                          {/* Slice Interest Tag for multi-slice intent tracking */}
                          <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                            <Tag className="w-3 h-3 text-purple-500 shrink-0" />
                            <input
                              type="text"
                              value={block.interestTag || ""}
                              onChange={(e) => updateBlock(block.id, { interestTag: e.target.value })}
                              placeholder="Slice interest tag (e.g. Porta Cabins)"
                              className="w-44 px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[10px] text-slate-700 dark:text-slate-200"
                            />
                            {SLICE_TAG_PRESETS.map((presetTag) => (
                              <button
                                key={presetTag}
                                type="button"
                                onClick={() => updateBlock(block.id, { interestTag: presetTag })}
                                className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border cursor-pointer ${
                                  block.interestTag === presetTag
                                    ? "bg-purple-600 text-white border-purple-600"
                                    : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100"
                                }`}
                              >
                                {presetTag}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Text Block Controls */}
                    {block.type === "text" && (
                      <div className="space-y-2">
                        <input
                          type="text"
                          value={block.heading}
                          onChange={(e) => updateBlock(block.id, { heading: e.target.value })}
                          placeholder="Optional Headline (e.g. Ends Tomorrow — Flat 20% Off)"
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-white"
                        />
                        <textarea
                          rows={2}
                          value={block.body}
                          onChange={(e) => updateBlock(block.id, { body: e.target.value })}
                          placeholder="Short offer message... Use {{firstName}} or {{company}}"
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-100"
                        />
                        <div className="flex items-center justify-between flex-wrap gap-1.5">
                          <div className="flex items-center gap-1">
                            {PLACEHOLDERS.map((p) => (
                              <button
                                key={p.tag}
                                type="button"
                                onClick={() => updateBlock(block.id, { body: `${block.body} ${p.tag}`.trim() })}
                                className="px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 font-mono text-[10px] hover:bg-blue-100 cursor-pointer"
                              >
                                +{p.label}
                              </button>
                            ))}
                          </div>
                          <div className="flex items-center gap-1 text-[10px]">
                            <button
                              type="button"
                              onClick={() => updateBlock(block.id, { align: "center" })}
                              className={`px-2 py-0.5 rounded border cursor-pointer ${
                                block.align === "center"
                                  ? "bg-slate-900 text-white border-slate-900"
                                  : "bg-white text-slate-600 border-slate-200"
                              }`}
                            >
                              Center
                            </button>
                            <button
                              type="button"
                              onClick={() => updateBlock(block.id, { align: "left" })}
                              className={`px-2 py-0.5 rounded border cursor-pointer ${
                                block.align === "left"
                                  ? "bg-slate-900 text-white border-slate-900"
                                  : "bg-white text-slate-600 border-slate-200"
                              }`}
                            >
                              Left
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Button Block Controls */}
                    {block.type === "button" && (
                      <div className="space-y-2">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={block.label}
                            onChange={(e) => updateBlock(block.id, { label: e.target.value })}
                            placeholder="Button text (e.g. Grab Offer)"
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-white"
                          />
                          <input
                            type="text"
                            value={block.url}
                            onChange={(e) => updateBlock(block.id, { url: e.target.value })}
                            placeholder="Button link (https://...)"
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-100"
                          />
                        </div>
                        <div className="flex items-center justify-between flex-wrap gap-1.5">
                          <span className="text-[10px] font-bold text-slate-500">Quick Link:</span>
                          <div className="flex items-center gap-1 flex-wrap">
                            <button
                              type="button"
                              onClick={() =>
                                updateBlock(block.id, { url: buildDestinationPreset("crm_quote", block.label) })
                              }
                              className="px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 text-[10px] font-bold hover:bg-blue-100 cursor-pointer"
                            >
                              CRM Quote Page
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateBlock(block.id, { url: buildDestinationPreset("cx_offer", block.label) })
                              }
                              className="px-2 py-0.5 rounded-md bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800 text-[10px] font-bold hover:bg-purple-100 cursor-pointer"
                            >
                              1-Click CX Offer
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateBlock(block.id, { url: buildDestinationPreset("campaign_storefront", block.label) })
                              }
                              className="px-2 py-0.5 rounded-md bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800 text-[10px] font-bold hover:bg-teal-100 cursor-pointer"
                            >
                              Campaign Storefront
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateBlock(block.id, { url: buildDestinationPreset("face_quote", block.label) })
                              }
                              className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-[10px] font-bold hover:bg-slate-200 cursor-pointer"
                            >
                              FACE Website
                            </button>
                            <button
                              type="button"
                              disabled={!cleanWaDigits}
                              title={
                                cleanWaDigits
                                  ? "Link to WhatsApp Business sales chat"
                                  : "Configure TWILIO_WHATSAPP_NUMBER to enable WhatsApp Sales link"
                              }
                              onClick={() =>
                                updateBlock(block.id, { url: buildDestinationPreset("whatsapp", block.label) })
                              }
                              className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[10px] font-bold hover:bg-emerald-100 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                            >
                              WhatsApp Sales
                            </button>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[10px] font-bold text-slate-500">Color:</span>
                          {BUTTON_PRESETS.map((preset) => (
                            <button
                              key={preset.label}
                              type="button"
                              onClick={() =>
                                updateBlock(block.id, { bgColor: preset.bg, textColor: preset.text })
                              }
                              style={{ backgroundColor: preset.bg, color: preset.text }}
                              className={`px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer ${
                                block.bgColor === preset.bg
                                  ? "ring-2 ring-blue-500 ring-offset-1 border-transparent"
                                  : "border-slate-300"
                              }`}
                            >
                              {preset.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Add Block Toolbar */}
              <div className="flex items-center gap-2 flex-wrap pt-1">
                <button
                  type="button"
                  onClick={() => addBlock("poster")}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-purple-200 dark:border-purple-800 bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 text-xs font-bold hover:bg-purple-100 cursor-pointer"
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>+ Poster Slice</span>
                </button>
                <button
                  type="button"
                  onClick={addTwoSliceStack}
                  title="Stack 2 seamless clickable poster slices back-to-back like D2C retail promos"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 text-xs font-bold hover:bg-indigo-100 cursor-pointer"
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>+ 2-Slice Stack</span>
                </button>
                <button
                  type="button"
                  onClick={() => addBlock("text")}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 text-xs font-bold hover:bg-blue-100 cursor-pointer"
                >
                  <Type className="w-3.5 h-3.5" />
                  <span>+ Text</span>
                </button>
                <button
                  type="button"
                  onClick={() => addBlock("button")}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-xs font-bold hover:bg-emerald-100 cursor-pointer"
                >
                  <MousePointerClick className="w-3.5 h-3.5" />
                  <span>+ CTA Button</span>
                </button>
                <button
                  type="button"
                  onClick={() => addBlock("divider")}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-bold hover:bg-slate-100 cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                  <span>+ Divider</span>
                </button>
              </div>

              {/* Brand / Footer settings */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-2.5 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200/80 dark:border-slate-700/80">
                <input
                  type="text"
                  value={builderState.brandName}
                  onChange={(e) => setBuilderState((prev) => ({ ...prev, brandName: e.target.value }))}
                  placeholder="Brand / Sender Name"
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium"
                />
                <input
                  type="text"
                  value={builderState.footerText}
                  onChange={(e) => setBuilderState((prev) => ({ ...prev, footerText: e.target.value }))}
                  placeholder="Footer line (e.g. Company address or note)"
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                />
              </div>

              {/* Campaign PriceBook Product Showcase Picker */}
              <div className="rounded-xl border border-emerald-200/80 dark:border-emerald-800/70 bg-emerald-50/40 dark:bg-emerald-950/20 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setCatalogOpen((prev) => !prev)}
                  className="w-full flex items-center justify-between px-3 py-2.5 text-left cursor-pointer hover:bg-emerald-50/80 dark:hover:bg-emerald-950/40 transition-colors"
                >
                  <div className="flex items-center gap-2">
                    <ShoppingBag className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <span>Featured Products Showcase (from Price Book)</span>
                        {selectedFeatured.length > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-extrabold">
                            {selectedFeatured.length} selected
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">
                        {selectedFeatured.length > 0
                          ? "Clicking the poster or CTA opens your branded storefront with these featured items."
                          : "Optional override: leave blank to automatically use products from the Campaign Offers tab."}
                      </div>
                    </div>
                  </div>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-500 transition-transform ${catalogOpen ? "rotate-180" : ""}`}
                  />
                </button>

                {catalogOpen && (
                  <div className="p-3 border-t border-emerald-200/70 dark:border-emerald-800/60 bg-white dark:bg-slate-900 space-y-2.5">
                    {(offerTabFeatured.length > 0 || selectedFeatured.length > 0) && (
                      <div className="flex items-center justify-between flex-wrap gap-2 pb-1 border-b border-slate-100 dark:border-slate-800">
                        <span className="text-[10px] font-semibold text-slate-500">
                          Keep Email links &amp; `/c/` Storefront offers aligned:
                        </span>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {offerTabFeatured.length > 0 && (
                            <button
                              type="button"
                              onClick={handleImportFromOffersTab}
                              className="px-2.5 py-1 rounded-md bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 text-[10px] font-bold hover:bg-blue-100 cursor-pointer"
                            >
                              Import Offers Tab ({offerTabFeatured.length})
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={syncingOffers}
                            onClick={handleSyncToOffersTab}
                            className="px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-[10px] font-bold cursor-pointer"
                          >
                            {syncingOffers ? "Syncing..." : "Sync to /c/ Storefront"}
                          </button>
                        </div>
                      </div>
                    )}

                    {syncNotice && (
                      <div
                        className={`p-2 rounded-lg text-[11px] font-semibold ${
                          syncNotice.type === "ok"
                            ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                            : "bg-rose-50 text-rose-700 border border-rose-200"
                        }`}
                      >
                        {syncNotice.text}
                      </div>
                    )}

                    {selectedFeatured.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                          Selected Campaign Products ({selectedFeatured.length})
                        </div>
                        {selectedFeatured.map((sel) => {
                          const entry = catalogItems.find((i) => i.id === sel.productId);
                          return (
                            <div
                              key={sel.productId}
                              className="flex flex-wrap items-center gap-2 p-2 rounded-lg bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs"
                            >
                              <div className="flex-1 min-w-[140px]">
                                <div className="font-bold text-slate-900 dark:text-white truncate">
                                  {entry?.name || sel.productId}
                                </div>
                                <div className="text-[10px] text-slate-500">
                                  {entry?.sku ? `SKU: ${entry.sku} · ` : ""}
                                  Std: {currency} {Number(entry?.unitPrice || 0).toLocaleString()}
                                </div>
                              </div>
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={sel.promoPrice ?? ""}
                                onChange={(e) =>
                                  updateFeaturedProductMeta(sel.productId, {
                                    promoPrice: e.target.value === "" ? null : Number(e.target.value)
                                  })
                                }
                                placeholder="Offer price"
                                className="w-24 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px]"
                              />
                              <input
                                type="text"
                                value={sel.promoBadge || ""}
                                onChange={(e) =>
                                  updateFeaturedProductMeta(sel.productId, { promoBadge: e.target.value })
                                }
                                placeholder="Badge (e.g. 20% Off)"
                                className="w-28 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px]"
                              />
                              <button
                                type="button"
                                onClick={() => toggleFeaturedProduct(sel.productId)}
                                className="p-1 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                                title="Remove product"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                      <input
                        type="text"
                        value={catalogSearch}
                        onChange={(e) => setCatalogSearch(e.target.value)}
                        placeholder="Search Price Book by product name, SKU, or category..."
                        className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                      />
                    </div>

                    <div className="max-h-40 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
                      {loadingCatalog ? (
                        <div className="p-3 text-center text-xs text-slate-400">Loading Price Book...</div>
                      ) : filteredCatalog.length === 0 ? (
                        <div className="p-3 text-center text-xs text-slate-400">
                          No active Price Book items found. Add items under Master Data → Price Lists.
                        </div>
                      ) : (
                        filteredCatalog.slice(0, 30).map((item) => {
                          const isChecked = selectedFeatured.some((p) => p.productId === item.id);
                          return (
                            <label
                              key={item.id}
                              className={`flex items-center justify-between gap-2 px-2.5 py-2 text-xs cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/60 ${
                                isChecked ? "bg-emerald-50/70 dark:bg-emerald-950/30" : ""
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => toggleFeaturedProduct(item.id)}
                                  className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                                />
                                <div className="min-w-0">
                                  <div className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                                    {item.name}
                                  </div>
                                  <div className="text-[10px] text-slate-500 truncate">
                                    {item.sku} {item.category ? `· ${item.category}` : ""}
                                  </div>
                                </div>
                              </div>
                              <span className="font-mono text-[11px] font-bold text-slate-700 dark:text-slate-300 shrink-0">
                                {currency} {Number(item.unitPrice || 0).toLocaleString()}
                              </span>
                            </label>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: Live Gmail Preview + Send Test Email */}
        <div className="lg:col-span-5 space-y-3">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-950 overflow-hidden">
            {/* Preview Toolbar */}
            <div className="flex items-center justify-between px-3 py-2 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
              <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                Live Gmail Preview
              </span>
              <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg">
                <button
                  type="button"
                  onClick={() => setPreviewDevice("mobile")}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-bold cursor-pointer ${
                    previewDevice === "mobile"
                      ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm"
                      : "text-slate-500"
                  }`}
                >
                  <Smartphone className="w-3 h-3" />
                  <span>Phone</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewDevice("desktop")}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-bold cursor-pointer ${
                    previewDevice === "desktop"
                      ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm"
                      : "text-slate-500"
                  }`}
                >
                  <Monitor className="w-3 h-3" />
                  <span>Desktop</span>
                </button>
              </div>
            </div>

            {/* Simulated Gmail Header + Frame */}
            <div className="p-3 flex justify-center">
              <div
                className={`bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-md overflow-hidden transition-all ${
                  previewDevice === "mobile" ? "w-[320px]" : "w-full"
                }`}
              >
                {/* Gmail-style header bar */}
                <div className="px-3 py-2.5 border-b border-slate-200 dark:border-slate-800 space-y-1">
                  <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                    {previewSubject}
                  </div>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-slate-700 dark:text-slate-300 truncate">
                      {builderState.brandName || "Nexus CRM"}
                    </span>
                    <span className="text-blue-600 dark:text-blue-400 font-medium shrink-0">
                      Unsubscribe
                    </span>
                  </div>
                </div>
                <iframe
                  title="Campaign Email Preview"
                  srcDoc={livePreviewHtml}
                  sandbox="allow-popups allow-popups-to-escape-sandbox"
                  className="w-full h-[380px] border-0 bg-white"
                />
              </div>
            </div>
          </div>

          {/* Send Test Email to Myself */}
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 space-y-2">
            <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200 block">
              Send Test Email to Your Inbox
            </span>
            <div className="flex items-center gap-2">
              <input
                type="email"
                value={testEmail}
                onChange={(e) => setTestEmail(e.target.value)}
                placeholder="your.email@gmail.com"
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              />
              <button
                type="button"
                onClick={handleSendTest}
                disabled={isSendingTest}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 text-white font-bold text-xs shrink-0 cursor-pointer disabled:opacity-50"
              >
                {isSendingTest ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                <span>Test</span>
              </button>
            </div>
            {testResult && (
              <div
                className={`text-[11px] flex items-center gap-1.5 ${
                  testResult.type === "ok"
                    ? "text-emerald-700 dark:text-emerald-400"
                    : "text-rose-600 dark:text-rose-400"
                }`}
              >
                {testResult.type === "ok" ? (
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{testResult.text}</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
