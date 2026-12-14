import { sequelize } from "@nexus-crm/database";
import { Op } from "sequelize";
import crypto from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import { sendEmail, getBaseHtmlTemplate, EmailInlineAttachment } from "./emailService";
import { getUploadRoot } from "./fileStorage";
import { sendWhatsAppTemplateMessage } from "./whatsappService";
import { createSignedOptOutToken } from "./workOrderNotificationService";
import {
  extractPriceBookStorefrontMeta,
  parsePriceBookSegmentPricing
} from "../utils/priceBookMeta";
import { resolveCampaignAndAd, recordLeadTouch } from "./attributionService";

export type AudienceScope =
  | "CAMPAIGN"
  | "ALL_LEADS"
  | "SPECIFIC_LEADS"
  | "MANUAL_EMAILS"
  | "MANUAL_PHONES"
  | "EXISTING_CUSTOMERS"
  | "ALL_CRM";

export interface AudienceFilter {
  audienceScope?: AudienceScope;
  leadIds?: string[];
  manualEmails?: string[];
  manualPhones?: string[];
  manualNames?: Record<string, string>;
  leadStatus?: string[];
  minScore?: number;
  maxScore?: number;
  country?: string[] | string;
  territory?: string[] | string;
  industry?: string[] | string;
  includeFromCampaignIds?: string[];
  _runtimeUrls?: {
    baseUrl?: string;
    frontendUrl?: string;
  };
}

const parseAudienceFilterObject = (raw: unknown): AudienceFilter => {
  if (!raw) return {};
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  }
  return typeof raw === "object" ? (raw as AudienceFilter) : {};
};

const splitDisplayName = (raw?: string | null): { firstName: string; lastName: string } => {
  const clean = String(raw || "").trim();
  if (!clean) return { firstName: "", lastName: "" };
  const parts = clean.split(/\s+/);
  return {
    firstName: parts[0] || "",
    lastName: parts.slice(1).join(" ") || ""
  };
};

export interface ExcludedBreakdown {
  optedOut: number;
  invalidEmail: number;
  duplicate: number;
  closedStatus: number;
}

export interface AudiencePreviewResult {
  eligibleLeads: any[];
  excludedCount: number;
  excludedByReason: ExcludedBreakdown;
}

export interface WhatsAppExcludedBreakdown {
  noPhone: number;
  invalidPhone: number;
  noConsent: number;
  optedOut: number;
  duplicate: number;
  closedStatus: number;
}

export interface WhatsAppAudiencePreviewResult {
  eligibleLeads: any[];
  excludedCount: number;
  excludedByReason: WhatsAppExcludedBreakdown;
}

export interface MessageConfigResult {
  dryRun: boolean;
  maxRecipients: number;
  allowlistActive: boolean;
  allowlistCount: number;
}

export interface WhatsAppConfigResult {
  dryRun: boolean;
  maxRecipients: number;
  allowlistActive: boolean;
  allowlist: string[];
  batchSize: number;
  batchDelayMs: number;
}

export const getCampaignMessageConfig = (): MessageConfigResult => {
  const dryRunEnv = process.env.CAMPAIGN_EMAIL_DRY_RUN ?? "true";
  const dryRun = dryRunEnv.trim().toLowerCase() === "true" || dryRunEnv.trim() === "1";
  const maxRecipients = parseInt(process.env.CAMPAIGN_EMAIL_MAX_RECIPIENTS || "500", 10) || 500;
  const allowlist = (process.env.CAMPAIGN_EMAIL_TEST_ALLOWLIST || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  const allowlistActive = allowlist.length > 0;
  const allowlistCount = allowlist.length;

  return { dryRun, maxRecipients, allowlistActive, allowlistCount };
};

export const CAMPAIGN_EMAIL_LIVE_SETTING_KEY = "campaign_email_live_mode";

export const getEffectiveEmailMessageConfig = async (): Promise<MessageConfigResult> => {
  const base = getCampaignMessageConfig();
  try {
    const WorkspaceSetting = sequelize.models.WorkspaceSetting as any;
    if (WorkspaceSetting) {
      const row = await WorkspaceSetting.findOne({
        where: { key: CAMPAIGN_EMAIL_LIVE_SETTING_KEY }
      });
      if (row && typeof row.value === "string") {
        const val = row.value.trim().toLowerCase();
        if (val === "true") {
          return { ...base, dryRun: false };
        }
        if (val === "false") {
          return { ...base, dryRun: true };
        }
      }
    }
  } catch (err: any) {
    console.warn("[CampaignMessageService] WorkspaceSetting read warn:", err?.message || err);
  }
  return base;
};

export const setCampaignEmailLiveMode = async (
  live: boolean,
  updatedBy?: string
): Promise<MessageConfigResult> => {
  const WorkspaceSetting = sequelize.models.WorkspaceSetting as any;
  if (!WorkspaceSetting) {
    throw new Error("Workspace settings table is not available");
  }
  const value = live ? "true" : "false";
  const existing = await WorkspaceSetting.findOne({
    where: { key: CAMPAIGN_EMAIL_LIVE_SETTING_KEY }
  });
  if (existing) {
    existing.value = value;
    if ("updatedBy" in existing) existing.updatedBy = updatedBy || null;
    await existing.save();
  } else {
    await WorkspaceSetting.create({
      id: crypto.randomUUID(),
      key: CAMPAIGN_EMAIL_LIVE_SETTING_KEY,
      value,
      updatedBy: updatedBy || null
    });
  }
  return getEffectiveEmailMessageConfig();
};

export const normalizePhone = (phone: string | null | undefined): string => {
  if (!phone || typeof phone !== "string") return "";
  return phone.replace(/\D/g, "");
};

export const isValidPhone = (phone: string | null | undefined): boolean => {
  const digits = normalizePhone(phone);
  return digits.length >= 8 && digits.length <= 15;
};

export const maskPhone = (phone: string | null | undefined): string => {
  const digits = normalizePhone(phone);
  if (!digits) return "";
  if (digits.length <= 4) return digits;
  const last4 = digits.slice(-4);
  return `${"•".repeat(Math.max(digits.length - 4, 4))}${last4}`;
};

export const getCampaignWhatsAppConfig = (): WhatsAppConfigResult => {
  const dryRunEnv = process.env.CAMPAIGN_WHATSAPP_DRY_RUN;
  // Default is "true". Only if explicitly set to "false" (case-insensitive) is it false.
  const dryRun =
    dryRunEnv === undefined || dryRunEnv === null || dryRunEnv.trim() === ""
      ? true
      : dryRunEnv.trim().toLowerCase() !== "false";

  const maxRecipients = parseInt(process.env.CAMPAIGN_WHATSAPP_MAX_RECIPIENTS || "200", 10) || 200;
  const allowlist = (process.env.CAMPAIGN_WHATSAPP_TEST_ALLOWLIST || "")
    .split(",")
    .map(normalizePhone)
    .filter(Boolean);
  const allowlistActive = allowlist.length > 0;
  const batchSize = parseInt(process.env.CAMPAIGN_WHATSAPP_BATCH_SIZE || "10", 10) || 10;
  const batchDelayMs = parseInt(process.env.CAMPAIGN_WHATSAPP_BATCH_DELAY_MS || "3000", 10) || 3000;

  return { dryRun, maxRecipients, allowlistActive, allowlist, batchSize, batchDelayMs };
};

const isLocalhostUrl = (url?: string | null): boolean =>
  /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(?:\/|$)/i.test(String(url || "").trim());

export const getPrimaryLanIpv4 = (): string | null => {
  try {
    const nets = os.networkInterfaces();
    const candidates: Array<{ name: string; address: string }> = [];
    for (const [ifaceName, addrs] of Object.entries(nets)) {
      if (!addrs) continue;
      if (/^(lo|utun|awdl|llw|bridge|docker|tun|tap|veth)/i.test(ifaceName)) continue;
      for (const addr of addrs) {
        if (addr.family === "IPv4" && !addr.internal && addr.address) {
          candidates.push({ name: ifaceName, address: addr.address });
        }
      }
    }
    const preferred = candidates.find((c) => /^(en|eth|wlan)/i.test(c.name)) || candidates[0];
    return preferred?.address || null;
  } catch {
    return null;
  }
};

export const resolveEffectivePublicUrls = (req?: any): {
  backendBaseUrl: string;
  frontendBaseUrl: string;
  lanFrontendOrigin: string | null;
} => {
  const configuredBackend = (process.env.BASE_URL || process.env.RENDER_EXTERNAL_URL || "")
    .trim()
    .replace(/\/+$/, "");
  const configuredFrontend = (
    process.env.FRONTEND_URL ||
    process.env.PUBLIC_URL ||
    configuredBackend
  )
    .trim()
    .replace(/\/+$/, "");

  if (process.env.NODE_ENV === "test") {
    return {
      backendBaseUrl: configuredBackend || "http://localhost:5506",
      frontendBaseUrl: configuredFrontend || "http://localhost:5173",
      lanFrontendOrigin: null
    };
  }

  const lanIp = getPrimaryLanIpv4();
  const port = String(process.env.PORT || "5506").trim() || "5506";
  const lanFrontendOrigin = lanIp ? `http://${lanIp}:5173` : null;

  // In production / Render (explicit non-localhost BASE_URL or RENDER_EXTERNAL_URL), always trust configured URLs
  if (configuredBackend && !isLocalhostUrl(configuredBackend)) {
    return {
      backendBaseUrl: configuredBackend,
      frontendBaseUrl: configuredFrontend && !isLocalhostUrl(configuredFrontend) ? configuredFrontend : configuredBackend,
      lanFrontendOrigin: null
    };
  }

  // Local dev: prefer non-localhost request origin/forwarded host (e.g. ngrok tunnel or LAN browser session)
  if (req) {
    const rawOrigin = typeof req.headers?.origin === "string" ? req.headers.origin.trim() : "";
    if (/^https?:\/\//i.test(rawOrigin) && !isLocalhostUrl(rawOrigin)) {
      const cleanOrigin = rawOrigin.replace(/\/+$/, "");
      return {
        backendBaseUrl: cleanOrigin,
        frontendBaseUrl: cleanOrigin,
        lanFrontendOrigin
      };
    }

    const fwdHost = typeof req.headers?.["x-forwarded-host"] === "string"
      ? req.headers["x-forwarded-host"].split(",")[0]?.trim()
      : "";
    const hostHeader = typeof req.get === "function" ? String(req.get("host") || "").trim() : "";
    const candidateHost = fwdHost || hostHeader;
    if (candidateHost && !/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(candidateHost)) {
      const fwdProto = typeof req.headers?.["x-forwarded-proto"] === "string"
        ? req.headers["x-forwarded-proto"].split(",")[0]?.trim()
        : "";
      const proto = fwdProto || (req.protocol === "https" ? "https" : "http");
      const reqOrigin = `${proto}://${candidateHost}`.replace(/\/+$/, "");
      return {
        backendBaseUrl: reqOrigin,
        frontendBaseUrl: reqOrigin,
        lanFrontendOrigin
      };
    }
  }

  // Local dev fallback: rewrite localhost -> Mac Wi-Fi/LAN IP so mobile phones on the same Wi-Fi can open email/QR links
  if (lanIp) {
    return {
      backendBaseUrl: `http://${lanIp}:${port}`,
      frontendBaseUrl: `http://${lanIp}:5173`,
      lanFrontendOrigin
    };
  }

  return {
    backendBaseUrl: configuredBackend || `http://localhost:${port}`,
    frontendBaseUrl: configuredFrontend || "http://localhost:5173",
    lanFrontendOrigin
  };
};

export const rewriteLocalhostUrl = (
  urlStr: string,
  targetFrontendBase?: string | null,
  targetBackendBase?: string | null
): string => {
  try {
    const parsed = new URL(String(urlStr || "").trim());
    if (!/^(localhost|127\.0\.0\.1)$/i.test(parsed.hostname)) {
      return urlStr;
    }
    const replacement =
      parsed.port === "5506" || parsed.pathname.startsWith("/api/")
        ? targetBackendBase
        : targetFrontendBase;
    if (!replacement || isLocalhostUrl(replacement)) {
      return urlStr;
    }
    const target = new URL(replacement);
    parsed.protocol = target.protocol;
    parsed.hostname = target.hostname;
    parsed.port = target.port;
    return parsed.toString();
  } catch {
    return urlStr;
  }
};

export const buildCampaignStorefrontPublicUrl = (
  campaignCodeOrId?: string | null,
  frontendBaseOverride?: string | null
): string => {
  const rawBase =
    frontendBaseOverride ||
    process.env.FRONTEND_URL ||
    process.env.PUBLIC_URL ||
    process.env.BASE_URL ||
    process.env.RENDER_EXTERNAL_URL ||
    "http://localhost:5173";
  const cleanBase = String(rawBase).trim().replace(/\/+$/, "");
  const slug = encodeURIComponent(String(campaignCodeOrId || "").trim());
  return slug ? `${cleanBase}/c/${slug}` : `${cleanBase}/catalog`;
};

export const renderWhatsAppTemplateVariables = (
  templateVariables: Record<string, string> | string | null | undefined,
  lead: any,
  campaignName: string,
  storefrontUrl?: string,
  campaignCode?: string
): Record<string, string> => {
  let parsed: Record<string, any> = {};
  if (typeof templateVariables === "string") {
    try {
      parsed = JSON.parse(templateVariables);
    } catch {
      parsed = {};
    }
  } else if (templateVariables && typeof templateVariables === "object") {
    parsed = templateVariables;
  }

  const dataObj: Record<string, string> = {
    firstName: String(lead?.firstName || "").trim(),
    lastName: String(lead?.lastName || "").trim(),
    company: String(lead?.company || "").trim(),
    campaignName: String(campaignName || "").trim(),
    campaignCode: String(campaignCode || lead?.campaignCode || "").trim(),
    storefrontUrl: String(storefrontUrl || buildCampaignStorefrontPublicUrl(campaignCode || lead?.campaignId)).trim()
  };

  const rendered: Record<string, string> = {};
  const MAX_VAR_LENGTH = 1024;

  for (const [key, rawVal] of Object.entries(parsed)) {
    if (rawVal === undefined || rawVal === null) continue;
    let valStr = String(rawVal);
    for (const [phKey, phVal] of Object.entries(dataObj)) {
      const regex = new RegExp(`{{${phKey}}}`, "g");
      valStr = valStr.replace(regex, phVal);
    }
    valStr = valStr.trim();
    if (valStr.length > MAX_VAR_LENGTH) {
      valStr = valStr.slice(0, MAX_VAR_LENGTH);
    }
    rendered[key] = valStr;
  }

  return rendered;
};

export const isValidEmail = (email: string | null | undefined): boolean => {
  if (!email || typeof email !== "string") return false;
  const trimmed = email.trim();
  if (trimmed.length < 5 || trimmed.length > 254) return false;
  const emailRegex = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;
  return emailRegex.test(trimmed);
};

export const escapeHtml = (str: string | null | undefined): string => {
  if (!str) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
};

export const renderTemplatePlaceholders = (
  templateString: string,
  dataObj: Record<string, string>
): string => {
  let rendered = templateString;
  for (const [key, value] of Object.entries(dataObj)) {
    const regex = new RegExp(`{{${key}}}`, "g");
    rendered = rendered.replace(regex, value);
  }
  return rendered;
};

export const MAX_SUBJECT_LENGTH = 255;

/**
 * Renders and sanitizes campaign email subject line for a given recipient lead:
 * - Applies placeholder substitution for {{firstName}}, {{lastName}}, {{company}}, {{campaignName}}
 * - Replaces missing values gracefully with empty strings (no "undefined", no leftover braces)
 * - Cleans up unknown/unsupported placeholders (no leftover braces)
 * - Strips CR/LF characters (\r, \n) to prevent header injection
 * - Caps total length to MAX_SUBJECT_LENGTH (255 chars)
 */
export const renderEmailSubjectForLead = (
  rawSubject: string | null | undefined,
  lead: any,
  campaignName: string,
  maxLength: number = MAX_SUBJECT_LENGTH,
  extraData?: { campaignCode?: string }
): string => {
  if (!rawSubject) return "";

  const dataObj: Record<string, string> = {
    firstName: lead?.firstName ? String(lead.firstName).trim() : "",
    lastName: lead?.lastName ? String(lead.lastName).trim() : "",
    company: lead?.company ? String(lead.company).trim() : "",
    campaignName: campaignName ? String(campaignName).trim() : "",
    ...(extraData?.campaignCode ? { campaignCode: String(extraData.campaignCode).trim() } : {})
  };

  let rendered = String(rawSubject);
  for (const [key, value] of Object.entries(dataObj)) {
    const regex = new RegExp(`{{\\s*${key}\\s*}}`, "gi");
    rendered = rendered.replace(regex, value);
  }

  // Graceful fallback for unknown/unmatched placeholders: strip {{...}} so no braces remain
  rendered = rendered.replace(/{{\s*[^}]*\s*}}/g, "");

  // Strip CR/LF characters (header injection protection)
  rendered = rendered.replace(/[\r\n]+/g, " ");

  // Normalize duplicate spaces and trim
  rendered = rendered.replace(/\s+/g, " ").trim();

  // Cap length
  if (rendered.length > maxLength) {
    rendered = rendered.slice(0, maxLength).trim();
  }

  return rendered;
};

export const rewriteLinksForClickTracking = (
  html: string,
  recipientId: string,
  baseUrl: string
): string => {
  if (!recipientId || !html) return html;
  const cleanBase = baseUrl.replace(/\/+$/, "");
  return html.replace(
    /<a\b([^>]*?)\bhref=(["'])(https?:\/\/[^"']+)\2([^>]*)>/gi,
    (fullMatch, beforeHref, quote, hrefUrl, afterHref) => {
      const lower = hrefUrl.toLowerCase();
      // Never wrap unsubscribe or already-tracked redirect links
      if (
        lower.includes("/leads/unsubscribe/") ||
        lower.includes("/campaign-messages/click/")
      ) {
        return fullMatch;
      }
      const combinedAttrs = `${beforeHref} ${afterHref}`;
      const tagMatch = combinedAttrs.match(/data-nexus-tag=(["'])([^"']+)\1/i);
      const tagSuffix =
        tagMatch && tagMatch[2] && tagMatch[2].trim()
          ? `&tag=${encodeURIComponent(tagMatch[2].trim())}`
          : "";
      const trackedUrl = `${cleanBase}/api/v1/campaign-messages/click/${encodeURIComponent(recipientId)}?url=${encodeURIComponent(hrefUrl)}${tagSuffix}`;
      return `<a${beforeHref}href=${quote}${trackedUrl}${quote}${afterHref}>`;
    }
  );
};

export interface PromotedProductConfig {
  productId: string;
  promoPrice?: number | null;
  promoBadge?: string | null;
}

export interface SignedOfferTokenPayload {
  r?: string; // recipientId
  m?: string; // campaignMessageId
  c?: string; // campaignId
  cn?: string; // campaignName
  cc?: string; // campaignCode
  l?: string; // leadId
  a?: string; // accountId
  k?: string; // contactId
  e: string; // email
  fn?: string; // firstName
  ln?: string; // lastName
  co?: string; // company
  p?: string; // phone
  t?: string; // interest tag
  fp?: PromotedProductConfig[]; // featured PriceBook products snapshot (used in previews / quick links)
  pr?: boolean; // preview/test mode
  exp?: number; // epoch ms
}

export const extractFeaturedProductsFromMessage = (
  bodyHtml?: string | null,
  audienceFilter?: string | Record<string, any> | null
): PromotedProductConfig[] => {
  const seen = new Set<string>();
  const out: PromotedProductConfig[] = [];

  const pushItems = (list: any) => {
    if (!Array.isArray(list)) return;
    for (const item of list) {
      const pid = String(item?.productId || item?.id || "").trim();
      if (!pid || seen.has(pid)) continue;
      seen.add(pid);
      const rawPromoPrice = item?.promoPrice;
      const parsedPrice =
        rawPromoPrice !== undefined && rawPromoPrice !== null && rawPromoPrice !== ""
          ? Number(rawPromoPrice)
          : null;
      out.push({
        productId: pid,
        promoPrice: parsedPrice !== null && Number.isFinite(parsedPrice) && parsedPrice >= 0 ? parsedPrice : null,
        promoBadge: item?.promoBadge ? String(item.promoBadge).trim().slice(0, 40) : null
      });
    }
  };

  if (bodyHtml) {
    const markerMatch = String(bodyHtml).match(/<!--\s*NEXUS_EMAIL_BUILDER_V1:([A-Za-z0-9+/=]+)\s*-->/);
    if (markerMatch && markerMatch[1]) {
      try {
        const json = Buffer.from(markerMatch[1], "base64").toString("utf8");
        const parsed = JSON.parse(json);
        pushItems(parsed?.featuredProducts);
      } catch {}
    }
  }

  if (audienceFilter) {
    let filterObj: any = audienceFilter;
    if (typeof filterObj === "string") {
      try {
        filterObj = JSON.parse(filterObj);
      } catch {
        filterObj = null;
      }
    }
    pushItems(filterObj?.promotedProducts || filterObj?.featuredProducts);
  }

  return out;
};

const evaluateCampaignOfferState = (campaign?: any) => {
  if (!campaign) {
    return { isExpired: false, expiredReason: null as string | null, endsAt: null as string | null };
  }
  const statusLower = String(campaign.status || "").trim().toLowerCase();
  const endedStatuses = new Set(["completed", "paused", "cancelled", "canceled", "ended", "archived", "closed"]);
  let endsAtIso: string | null = null;
  if (campaign.endDate) {
    const parsedEnd = new Date(campaign.endDate);
    if (!Number.isNaN(parsedEnd.getTime())) {
      // Treat date-only endDate as valid through end of that day UTC
      const endOfDay = new Date(parsedEnd);
      if (endOfDay.getUTCHours() === 0 && endOfDay.getUTCMinutes() === 0 && endOfDay.getUTCSeconds() === 0) {
        endOfDay.setUTCHours(23, 59, 59, 999);
      }
      endsAtIso = endOfDay.toISOString();
      if (Date.now() > endOfDay.getTime()) {
        return {
          isExpired: true,
          expiredReason: `Promotional campaign ended on ${parsedEnd.toISOString().slice(0, 10)}.`,
          endsAt: endsAtIso
        };
      }
    }
  }
  if (endedStatuses.has(statusLower)) {
    return {
      isExpired: true,
      expiredReason: `This campaign is currently ${campaign.status}.`,
      endsAt: endsAtIso
    };
  }
  return { isExpired: false, expiredReason: null, endsAt: endsAtIso };
};

const resolveTemplateTextForOffer = (
  raw: string,
  context?: { firstName?: string; company?: string; campaignName?: string }
) => {
  return String(raw || "")
    .replace(/\{\{\s*firstName\s*\}\}/gi, context?.firstName || "there")
    .replace(/\{\{\s*company\s*\}\}/gi, context?.company || "your project")
    .replace(/\{\{\s*campaignName\s*\}\}/gi, context?.campaignName || "this offer")
    .replace(/\{\{[^}]+\}\}/g, "")
    .replace(/\s+([,.!?])/g, "$1")
    .replace(/\s{2,}/g, " ")
    .trim();
};

const extractOfferPresentationFromMessage = (
  bodyHtml?: string | null,
  context?: { firstName?: string; company?: string; campaignName?: string }
) => {
  if (!bodyHtml) {
    return { heroBannerUrl: null as string | null, heroTitle: null as string | null, heroSubtitle: null as string | null };
  }
  const markerMatch = String(bodyHtml).match(/<!--\s*NEXUS_EMAIL_BUILDER_V1:([A-Za-z0-9+/=]+)\s*-->/);
  if (!markerMatch || !markerMatch[1]) {
    return { heroBannerUrl: null as string | null, heroTitle: null as string | null, heroSubtitle: null as string | null };
  }
  try {
    const parsed = JSON.parse(Buffer.from(markerMatch[1], "base64").toString("utf8"));
    const blocks = Array.isArray(parsed?.blocks) ? parsed.blocks : [];
    const firstPoster = blocks.find((b: any) => b?.type === "poster" && String(b?.imageUrl || "").trim());
    const firstText = blocks.find((b: any) => b?.type === "text" && (String(b?.heading || "").trim() || String(b?.body || "").trim()));
    const rawPosterUrl = firstPoster ? String(firstPoster.imageUrl).trim() : "";
    const heroBannerUrl =
      rawPosterUrl && !rawPosterUrl.includes("{{") && !rawPosterUrl.startsWith("cid:")
        ? rawPosterUrl
        : null;
    const rawTitle = firstText?.heading ? resolveTemplateTextForOffer(String(firstText.heading), context) : "";
    let rawSub = firstText?.body ? resolveTemplateTextForOffer(String(firstText.body), context) : "";
    if (/^(tap the poster above|click the poster|click below)/i.test(rawSub)) {
      rawSub = "";
    }
    return {
      heroBannerUrl,
      heroTitle: rawTitle || null,
      heroSubtitle: rawSub || null
    };
  } catch {
    return { heroBannerUrl: null as string | null, heroTitle: null as string | null, heroSubtitle: null as string | null };
  }
};

const sanitizePublicCatalogDescription = (raw?: string | null) => {
  return String(raw || "")
    .replace(/\s*\|\s*Estimated Rate:\s*[^\n|]+/gi, "")
    .replace(/^Estimated Rate:\s*[^\n|]+\s*\|?\s*/gi, "")
    .trim();
};

export type CampaignExpiredBehavior = "catalog_fallback" | "redirect_url" | "closed_message";

export interface CampaignOfferConfig {
  enabled: boolean;
  overrideHeroBanner?: boolean;
  heroBannerUrl?: string | null;
  heroTitle?: string | null;
  heroSubtitle?: string | null;
  expiredBehavior: CampaignExpiredBehavior;
  expiredRedirectUrl?: string | null;
  featuredProducts: PromotedProductConfig[];
  updatedAt?: string;
}

const DEFAULT_CAMPAIGN_OFFER_CONFIG: CampaignOfferConfig = {
  enabled: true,
  overrideHeroBanner: false,
  heroBannerUrl: null,
  heroTitle: null,
  heroSubtitle: null,
  expiredBehavior: "catalog_fallback",
  expiredRedirectUrl: null,
  featuredProducts: []
};

const sanitizePublicMediaUrl = (raw?: string | null): string | null => {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return trimmed;
  return null;
};

const normalizeCampaignOfferConfig = (raw: any): CampaignOfferConfig => {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_CAMPAIGN_OFFER_CONFIG };
  const behavior: CampaignExpiredBehavior =
    raw.expiredBehavior === "redirect_url" || raw.expiredBehavior === "closed_message"
      ? raw.expiredBehavior
      : "catalog_fallback";
  const seen = new Set<string>();
  const products: PromotedProductConfig[] = [];
  if (Array.isArray(raw.featuredProducts)) {
    for (const item of raw.featuredProducts) {
      const pid = String(item?.productId || item?.id || "").trim();
      if (!pid || seen.has(pid)) continue;
      seen.add(pid);
      const rawPrice = item?.promoPrice;
      const parsedPrice =
        rawPrice !== undefined && rawPrice !== null && rawPrice !== "" ? Number(rawPrice) : null;
      products.push({
        productId: pid,
        promoPrice: parsedPrice !== null && Number.isFinite(parsedPrice) && parsedPrice >= 0 ? parsedPrice : null,
        promoBadge: item?.promoBadge ? String(item.promoBadge).trim().slice(0, 40) : null
      });
    }
  }
  const cleanRedirect = raw.expiredRedirectUrl ? String(raw.expiredRedirectUrl).trim() : null;
  const safeRedirect =
    cleanRedirect && /^https?:\/\//i.test(cleanRedirect) ? cleanRedirect : null;
  return {
    enabled: raw.enabled !== false,
    overrideHeroBanner: Boolean(raw.overrideHeroBanner),
    heroBannerUrl: sanitizePublicMediaUrl(raw.heroBannerUrl ? String(raw.heroBannerUrl) : null),
    heroTitle: raw.heroTitle ? String(raw.heroTitle).trim() : null,
    heroSubtitle: raw.heroSubtitle ? String(raw.heroSubtitle).trim() : null,
    expiredBehavior: behavior,
    expiredRedirectUrl: safeRedirect,
    featuredProducts: products,
    updatedAt: raw.updatedAt || undefined
  };
};

export const getCampaignOfferConfig = async (campaignId?: string | null): Promise<CampaignOfferConfig> => {
  if (!campaignId || !sequelize.models.WorkspaceSetting) {
    return { ...DEFAULT_CAMPAIGN_OFFER_CONFIG };
  }
  try {
    const row = (await sequelize.models.WorkspaceSetting.findOne({
      where: { key: `campaign_offer:${String(campaignId)}` }
    }).catch(() => null)) as any;
    if (!row?.value) return { ...DEFAULT_CAMPAIGN_OFFER_CONFIG };
    const parsed = typeof row.value === "string" ? JSON.parse(row.value) : row.value;
    return normalizeCampaignOfferConfig(parsed);
  } catch {
    return { ...DEFAULT_CAMPAIGN_OFFER_CONFIG };
  }
};

export const saveCampaignOfferConfig = async (
  campaignId: string,
  input: Partial<CampaignOfferConfig>,
  updatedBy?: string | null
): Promise<CampaignOfferConfig> => {
  if (!sequelize.models.WorkspaceSetting) {
    throw new Error("WorkspaceSettings model is unavailable");
  }
  const normalized = normalizeCampaignOfferConfig({
    ...input,
    updatedAt: new Date().toISOString()
  });
  const key = `campaign_offer:${String(campaignId)}`;
  const serialized = JSON.stringify(normalized);
  const existing = (await sequelize.models.WorkspaceSetting.findOne({ where: { key } })) as any;
  if (existing) {
    await existing.update({
      value: serialized,
      updatedBy: updatedBy || existing.updatedBy || null
    });
  } else {
    await sequelize.models.WorkspaceSetting.create({
      id: crypto.randomUUID(),
      key,
      value: serialized,
      description: `Campaign storefront & featured offers config for campaign ${campaignId}`,
      updatedBy: updatedBy || null
    });
  }
  return normalized;
};

export interface StorefrontDefaultHeroConfig {
  mediaUrl: string | null;
  posterUrl: string | null;
  updatedAt?: string;
}

const DEFAULT_STOREFRONT_HERO_KEY = "storefront_default_hero";

const DEFAULT_STOREFRONT_HERO_CONFIG: StorefrontDefaultHeroConfig = {
  mediaUrl: null,
  posterUrl: "/storefront-hero.jpg"
};

const normalizeStorefrontDefaultHeroConfig = (raw: any): StorefrontDefaultHeroConfig => {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_STOREFRONT_HERO_CONFIG };
  const mediaUrl = sanitizePublicMediaUrl(typeof raw.mediaUrl === "string" ? raw.mediaUrl : null);
  const posterUrl =
    sanitizePublicMediaUrl(typeof raw.posterUrl === "string" ? raw.posterUrl : null) ||
    "/storefront-hero.jpg";
  return {
    mediaUrl,
    posterUrl,
    updatedAt: raw.updatedAt || undefined
  };
};

export const getStorefrontDefaultHeroConfig = async (): Promise<StorefrontDefaultHeroConfig> => {
  if (!sequelize.models.WorkspaceSetting) {
    return { ...DEFAULT_STOREFRONT_HERO_CONFIG };
  }
  try {
    const row = (await sequelize.models.WorkspaceSetting.findOne({
      where: { key: DEFAULT_STOREFRONT_HERO_KEY }
    }).catch(() => null)) as any;
    if (!row?.value) return { ...DEFAULT_STOREFRONT_HERO_CONFIG };
    const parsed = typeof row.value === "string" ? JSON.parse(row.value) : row.value;
    return normalizeStorefrontDefaultHeroConfig(parsed);
  } catch {
    return { ...DEFAULT_STOREFRONT_HERO_CONFIG };
  }
};

const STOREFRONT_CATEGORY_IMAGES_KEY = "storefront_category_images";

export const DEFAULT_STOREFRONT_CATEGORY_IMAGES: Record<string, string> = {
  "Portable Cabins / Site Cabins": "/catalog-categories/cabins.jpg",
  "Portable Cabins - Sale & Modification": "/catalog-categories/cabins.jpg",
  "Camp Accommodation & Catering": "/catalog-categories/camp-compound.jpg",
  "Prefab Structures / Steel Sheds": "/catalog-categories/prefab-pavilion.jpg",
  "Landscaping & Gardening": "/catalog-categories/prefab-pavilion.jpg",
  "Event / Exhibition Stall Setup": "/catalog-categories/prefab-pavilion.jpg",
  "Signage & Branding": "/catalog-categories/prefab-pavilion.jpg",
  "Swimming Pool Construction": "/catalog-categories/prefab-pavilion.jpg",
  "Modular Kitchen": "/catalog-categories/interior-fitout.jpg",
  "Commercial Kitchen Equipment": "/catalog-categories/interior-fitout.jpg",
  "Office Interior Fit-out": "/catalog-categories/interior-fitout.jpg",
  "Residential Interior Fit-out": "/catalog-categories/interior-fitout.jpg",
  "Office Furniture": "/catalog-categories/interior-fitout.jpg",
  "False Ceiling & POP": "/catalog-categories/interior-fitout.jpg",
  Flooring: "/catalog-categories/interior-fitout.jpg",
  "Painting & Waterproofing": "/catalog-categories/interior-fitout.jpg",
  "Gym / Fitness Equipment Setup": "/catalog-categories/interior-fitout.jpg",
  "Electrical Installation": "/catalog-categories/electrical-hvac.jpg",
  "HVAC Systems": "/catalog-categories/electrical-hvac.jpg",
  "Solar Power Systems": "/catalog-categories/electrical-hvac.jpg",
  "Home Automation": "/catalog-categories/electrical-hvac.jpg",
  "CCTV & Security Systems": "/catalog-categories/security-fire.jpg",
  "Fire Safety Systems": "/catalog-categories/security-fire.jpg",
  "Elevator / Lift Installation": "/catalog-categories/security-fire.jpg",
  "Borewell & Water Treatment": "/catalog-categories/water-plant.jpg",
  "Water Supply": "/catalog-categories/water-tanker.jpg",
  "Plumbing & Sanitary": "/catalog-categories/water-plant.jpg",
  "Sewage & Vacuum Tanker Services": "/catalog-categories/vacuum-tanker.jpg",
  "Equipment & Vehicle Rental": "/catalog-categories/wheel-loader.jpg",
  "Portable Toilets - Sale": "/catalog-categories/portable-toilet.jpg",
  "Portable Toilets - Rental & Service": "/catalog-categories/portable-toilet.jpg",
  "Transportation & Mobilization": "/catalog-categories/heavy-haulage.jpg",
  "Waste Management - General (Non-Hazardous)": "/catalog-categories/waste-rolloff.jpg",
  "Waste Management - Hazardous": "/catalog-categories/hazmat-drums.jpg",
  "Warehouse Racking Systems": "/catalog-categories/civil-logistics.jpg",
  "Fabrication & Industrial Works": "/catalog-categories/fabrication.jpg",
  "Software Licensing": "/catalog-categories/enterprise-ops.jpg",
  "Cloud Services": "/catalog-categories/enterprise-ops.jpg",
  "AI Addons": "/catalog-categories/enterprise-ops.jpg",
  "Professional Services": "/catalog-categories/enterprise-ops.jpg",
  Security: "/catalog-categories/enterprise-ops.jpg",
  "Support Services": "/catalog-categories/enterprise-ops.jpg",
  "Mobile Addons": "/catalog-categories/enterprise-ops.jpg",
  Analytics: "/catalog-categories/enterprise-ops.jpg",
  Marketing: "/catalog-categories/enterprise-ops.jpg"
};

// Per-SKU visual defaults give each of the 51 FACE service lines
// its exact service-matched industrial photograph unless overridden via per-item or category settings.
export const DEFAULT_STOREFRONT_SKU_IMAGES: Record<string, string> = {
  // Portable Cabins - Sale & Modification
  "LI-001": "/catalog-categories/cabins.jpg",
  "LI-002": "/catalog-categories/electrical-hvac.jpg",
  "LI-003": "/catalog-categories/interior-fitout.jpg",
  "LI-004": "/catalog-categories/electrical-hvac.jpg",
  // Portable Toilets - Sale & Rental/Service
  "LI-005": "/catalog-categories/portable-toilet.jpg",
  "LI-006": "/catalog-categories/portable-toilet.jpg",
  "LI-007": "/catalog-categories/vacuum-tanker.jpg",
  "LI-008": "/catalog-categories/water-tanker.jpg",
  // Equipment & Vehicle Rental
  "LI-009": "/catalog-categories/skid-loader.jpg",
  "LI-010": "/catalog-categories/equipment-rental.jpg",
  "LI-011": "/catalog-categories/boom-truck.jpg",
  "LI-012": "/catalog-categories/wheel-loader.jpg",
  "LI-013": "/catalog-categories/dump-truck.jpg",
  "LI-014": "/catalog-categories/industrial-pump.jpg",
  // Fabrication & Industrial Works
  "LI-015": "/catalog-categories/fabrication.jpg",
  // Camp Accommodation & Catering
  "LI-016": "/catalog-categories/camp-compound.jpg",
  "LI-017": "/catalog-categories/camp-compound.jpg",
  "LI-018": "/catalog-categories/camp-compound.jpg",
  "LI-019": "/catalog-categories/camp-compound.jpg",
  "LI-020": "/catalog-categories/interior-fitout.jpg",
  "LI-021": "/catalog-categories/interior-fitout.jpg",
  "LI-022": "/catalog-categories/interior-fitout.jpg",
  "LI-023": "/catalog-categories/interior-fitout.jpg",
  "LI-024": "/catalog-categories/prefab-pavilion.jpg",
  // Waste Management - General (Non-Hazardous)
  "LI-025": "/catalog-categories/waste-rolloff.jpg",
  "LI-026": "/catalog-categories/waste-rolloff.jpg",
  "LI-027": "/catalog-categories/civil-logistics.jpg",
  "LI-028": "/catalog-categories/waste-rolloff.jpg",
  "LI-029": "/catalog-categories/civil-logistics.jpg",
  "LI-030": "/catalog-categories/waste-rolloff.jpg",
  "LI-031": "/catalog-categories/civil-logistics.jpg",
  "LI-032": "/catalog-categories/waste-rolloff.jpg",
  // Waste Management - Hazardous (MWAN)
  "LI-033": "/catalog-categories/hazmat-drums.jpg",
  "LI-034": "/catalog-categories/hazmat-drums.jpg",
  "LI-035": "/catalog-categories/hazmat-drums.jpg",
  "LI-036": "/catalog-categories/hazmat-drums.jpg",
  "LI-037": "/catalog-categories/security-fire.jpg",
  "LI-038": "/catalog-categories/electrical-hvac.jpg",
  "LI-039": "/catalog-categories/security-fire.jpg",
  "LI-040": "/catalog-categories/ewaste-recycling.jpg",
  // Sewage & Vacuum Tanker Services
  "LI-041": "/catalog-categories/vacuum-tanker.jpg",
  "LI-042": "/catalog-categories/vacuum-tanker.jpg",
  "LI-043": "/catalog-categories/vacuum-tanker.jpg",
  // Water Supply
  "LI-044": "/catalog-categories/water-tanker.jpg",
  "LI-045": "/catalog-categories/water-tanker.jpg",
  "LI-046": "/catalog-categories/water-tanker.jpg",
  "LI-047": "/catalog-categories/water-tanker.jpg",
  // Transportation & Mobilization
  "LI-048": "/catalog-categories/heavy-haulage.jpg",
  "LI-049": "/catalog-categories/boom-truck.jpg",
  "LI-050": "/catalog-categories/boom-truck.jpg",
  "LI-051": "/catalog-categories/heavy-haulage.jpg"
};

const normalizeStorefrontCategoryImages = (raw: any): Record<string, string> => {
  const source =
    raw && typeof raw === "object" && raw.categoryImages && typeof raw.categoryImages === "object"
      ? raw.categoryImages
      : raw;
  if (!source || typeof source !== "object" || Array.isArray(source)) return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(source)) {
    const cat = String(k || "").trim().slice(0, 120);
    if (!cat) continue;
    const cleanUrl = sanitizePublicMediaUrl(typeof v === "string" ? v : null);
    if (cleanUrl) {
      out[cat] = cleanUrl;
    }
  }
  return out;
};

export const getStorefrontCategoryImages = async (): Promise<Record<string, string>> => {
  const defaults = { ...DEFAULT_STOREFRONT_CATEGORY_IMAGES };
  if (!sequelize.models.WorkspaceSetting) return defaults;
  try {
    const row = (await sequelize.models.WorkspaceSetting.findOne({
      where: { key: STOREFRONT_CATEGORY_IMAGES_KEY }
    }).catch(() => null)) as any;
    if (!row?.value) return defaults;
    const parsed = typeof row.value === "string" ? JSON.parse(row.value) : row.value;
    return { ...defaults, ...normalizeStorefrontCategoryImages(parsed) };
  } catch {
    return defaults;
  }
};

export const saveStorefrontCategoryImages = async (
  input: Record<string, any>,
  updatedBy?: string | null
): Promise<Record<string, string>> => {
  if (!sequelize.models.WorkspaceSetting) {
    throw new Error("WorkspaceSettings model is unavailable");
  }
  const normalized = normalizeStorefrontCategoryImages(input);
  const serialized = JSON.stringify(normalized);
  const existing = (await sequelize.models.WorkspaceSetting.findOne({
    where: { key: STOREFRONT_CATEGORY_IMAGES_KEY }
  })) as any;
  if (existing) {
    await existing.update({
      value: serialized,
      updatedBy: updatedBy || existing.updatedBy || null
    });
  } else {
    await sequelize.models.WorkspaceSetting.create({
      id: crypto.randomUUID(),
      key: STOREFRONT_CATEGORY_IMAGES_KEY,
      value: serialized,
      description: "Default product thumbnail URLs per Price Book category for public storefronts",
      updatedBy: updatedBy || null
    });
  }
  return { ...DEFAULT_STOREFRONT_CATEGORY_IMAGES, ...normalized };
};

const resolveCategoryFallbackImage = (
  category: string | null | undefined,
  categoryImages?: Record<string, string>
): string | null => {
  if (!category || !categoryImages) return null;
  const trimmed = String(category).trim();
  if (!trimmed) return null;
  if (categoryImages[trimmed]) return categoryImages[trimmed];
  const lower = trimmed.toLowerCase();
  for (const [k, v] of Object.entries(categoryImages)) {
    if (k.trim().toLowerCase() === lower && v) return v;
  }
  return null;
};

export const saveStorefrontDefaultHeroConfig = async (
  input: Partial<StorefrontDefaultHeroConfig>,
  updatedBy?: string | null
): Promise<StorefrontDefaultHeroConfig> => {
  if (!sequelize.models.WorkspaceSetting) {
    throw new Error("WorkspaceSettings model is unavailable");
  }
  const normalized = normalizeStorefrontDefaultHeroConfig({
    ...input,
    updatedAt: new Date().toISOString()
  });
  const serialized = JSON.stringify(normalized);
  const existing = (await sequelize.models.WorkspaceSetting.findOne({
    where: { key: DEFAULT_STOREFRONT_HERO_KEY }
  })) as any;
  if (existing) {
    await existing.update({
      value: serialized,
      updatedBy: updatedBy || existing.updatedBy || null
    });
  } else {
    await sequelize.models.WorkspaceSetting.create({
      id: crypto.randomUUID(),
      key: DEFAULT_STOREFRONT_HERO_KEY,
      value: serialized,
      description: "Default storefront hero video / fallback media for public catalog and campaign pages",
      updatedBy: updatedBy || null
    });
  }
  return normalized;
};

export const resolveStorefrontFallbackImage = (
  entry: any,
  categoryImages?: Record<string, string>
): string | null => {
  const category = String(entry?.category || "").trim();
  const catResolved = resolveCategoryFallbackImage(category, categoryImages);
  const catDefault = category ? DEFAULT_STOREFRONT_CATEGORY_IMAGES[category] || null : null;
  const sku = String(entry?.sku || "").trim().toUpperCase();
  const hasAdminCategoryOverride = Boolean(catResolved && catResolved !== catDefault);

  if (hasAdminCategoryOverride) {
    return catResolved;
  }
  if (sku && DEFAULT_STOREFRONT_SKU_IMAGES[sku]) {
    return DEFAULT_STOREFRONT_SKU_IMAGES[sku];
  }
  return catResolved;
};

const toPublicCatalogDto = (
  entry: any,
  cfg?: PromotedProductConfig | null,
  forceStandardPrices = false,
  categoryImages?: Record<string, string>
) => {
  const basePrice = Number(entry.unitPrice) || 0;
  const hasPromo =
    !forceStandardPrices &&
    cfg &&
    cfg.promoPrice !== null &&
    cfg.promoPrice !== undefined &&
    Number.isFinite(Number(cfg.promoPrice));
  const promoPrice = hasPromo ? Number(cfg!.promoPrice) : null;
  const seg = parsePriceBookSegmentPricing(entry?.segmentPricing);
  const meta = extractPriceBookStorefrontMeta(entry);
  return {
    id: String(entry.id),
    sku: String(entry.sku || ""),
    name: String(entry.name || "Product"),
    description: sanitizePublicCatalogDescription(entry.description),
    category: String(entry.category || "General"),
    uom: String(entry?.uom || seg?.uom || "").trim() || null,
    variantGroup: meta.variantGroup,
    variantLabel: meta.variantLabel,
    imageUrl: meta.imageUrl || resolveStorefrontFallbackImage(entry, categoryImages),
    unitPrice: basePrice,
    promoPrice,
    effectivePrice: promoPrice !== null ? promoPrice : basePrice,
    promoBadge: !forceStandardPrices ? cfg?.promoBadge || null : null
  };
};

const loadPublicCatalogProducts = async (
  configs: PromotedProductConfig[],
  options?: { forceStandardPrices?: boolean }
) => {
  if (!configs || configs.length === 0 || !sequelize.models.PriceBookEntry) {
    return [];
  }
  const ids = configs.map((c) => c.productId).filter(Boolean);
  if (ids.length === 0) return [];

  const [rows, categoryImages] = await Promise.all([
    sequelize.models.PriceBookEntry.findAll({
      where: { id: { [Op.in]: ids } }
    }).catch(() => []) as Promise<any[]>,
    getStorefrontCategoryImages()
  ]);

  const byId = new Map<string, any>();
  for (const row of rows) {
    const plain = typeof row.toJSON === "function" ? row.toJSON() : row;
    if (plain.isActive === false) continue;
    byId.set(String(plain.id), plain);
  }

  const ordered: any[] = [];
  for (const cfg of configs) {
    const entry = byId.get(cfg.productId);
    if (!entry) continue;
    ordered.push(toPublicCatalogDto(entry, cfg, Boolean(options?.forceStandardPrices), categoryImages));
  }
  return ordered;
};

const loadAllPublicCatalogItems = async (
  promotedById?: Map<string, PromotedProductConfig>,
  forceStandardPrices = false
) => {
  if (!sequelize.models.PriceBookEntry) {
    return { products: [] as any[], categories: [] as string[], categoryImages: {} as Record<string, string> };
  }
  const [rows, categoryImages] = await Promise.all([
    sequelize.models.PriceBookEntry.findAll({
      order: [["category", "ASC"], ["name", "ASC"]]
    }).catch(() => []) as Promise<any[]>,
    getStorefrontCategoryImages()
  ]);

  const products: any[] = [];
  const catSet = new Set<string>();
  for (const row of rows) {
    const plain = typeof row.toJSON === "function" ? row.toJSON() : row;
    if (plain.isActive === false) continue;
    const meta = extractPriceBookStorefrontMeta(plain);
    if (!meta.showOnStorefront) continue;
    const cfg = promotedById?.get(String(plain.id)) || null;
    const dto = toPublicCatalogDto(plain, cfg, forceStandardPrices, categoryImages);
    products.push(dto);
    if (dto.category) catSet.add(dto.category);
  }

  return {
    products,
    categories: Array.from(catSet).sort((a, b) => a.localeCompare(b)),
    categoryImages
  };
};

export const createSignedOfferToken = (payload: SignedOfferTokenPayload): string => {
  const withExp: SignedOfferTokenPayload = {
    ...payload,
    e: String(payload.e || "").trim().toLowerCase(),
    exp: payload.exp || Date.now() + 30 * 24 * 60 * 60 * 1000
  };
  const secret = process.env.JWT_SECRET || "email-optout-secret";
  const encoded = Buffer.from(JSON.stringify(withExp)).toString("base64url");
  const hmac = crypto.createHmac("sha256", secret).update(`offer:${encoded}`).digest("hex");
  return `${encoded}.${hmac}`;
};

export const verifySignedOfferToken = (token: string): SignedOfferTokenPayload | null => {
  if (!token || typeof token !== "string" || !token.includes(".")) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig || !/^[0-9a-fA-F]{64}$/.test(sig)) return null;
  try {
    const secret = process.env.JWT_SECRET || "email-optout-secret";
    const expectedSig = crypto.createHmac("sha256", secret).update(`offer:${encoded}`).digest("hex");
    const sigBuf = Buffer.from(sig, "hex");
    const expBuf = Buffer.from(expectedSig, "hex");
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as SignedOfferTokenPayload;
    if (parsed.exp && Date.now() > Number(parsed.exp)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
};

export const personalizePreviewLinksForTestEmail = (
  html: string,
  sampleLead: any,
  recipientEmail: string,
  campaign?: any,
  options?: { frontendUrlOverride?: string; baseUrlOverride?: string }
): string => {
  if (!html) return html;
  const featuredProducts = extractFeaturedProductsFromMessage(html);
  return html.replace(
    /<a\b([^>]*?)\bhref=(["'])(https?:\/\/[^"']+)\2([^>]*)>/gi,
    (fullMatch, beforeHref, quote, hrefUrl, afterHref) => {
      const lower = hrefUrl.toLowerCase();
      if (lower.includes("/leads/unsubscribe/") || lower.includes("/campaign-messages/click/")) {
        return fullMatch;
      }
      const normalizedHref = options?.frontendUrlOverride
        ? rewriteLocalhostUrl(hrefUrl, options.frontendUrlOverride, options.baseUrlOverride)
        : hrefUrl;
      const combinedAttrs = `${beforeHref} ${afterHref}`;
      const tagMatch = combinedAttrs.match(/data-nexus-tag=(["'])([^"']+)\1/i);
      const cleanTag = tagMatch && tagMatch[2] ? tagMatch[2].trim() : undefined;
      let personalized = buildPersonalizedRedirectUrl(
        normalizedHref,
        sampleLead,
        { email: recipientEmail },
        campaign,
        cleanTag
      );
      try {
        const parsed = new URL(personalized);
        const cleanPath = parsed.pathname.replace(/\/+$/, "");
        if (
          cleanPath === "/offer" ||
          cleanPath.startsWith("/c/") ||
          (featuredProducts.length > 0 && cleanPath === "/quote")
        ) {
          const previewToken = createSignedOfferToken({
            c: campaign?.id ? String(campaign.id) : undefined,
            cn: campaign?.name ? String(campaign.name) : undefined,
            cc: campaign?.code ? String(campaign.code) : undefined,
            e: recipientEmail,
            fn: String(sampleLead?.firstName || "Alex"),
            ln: String(sampleLead?.lastName || "Morgan"),
            co: String(sampleLead?.company || "Acme Corp"),
            t: cleanTag || parsed.searchParams.get("interest") || undefined,
            ...(featuredProducts.length > 0 ? { fp: featuredProducts.slice(0, 12) } : {}),
            pr: true
          });
          parsed.pathname = `/offer/${previewToken}`;
          parsed.search = cleanTag ? `?interest=${encodeURIComponent(cleanTag)}` : "";
          personalized = parsed.toString();
        }
      } catch {}
      return `<a${beforeHref}href=${quote}${personalized}${quote}${afterHref}>`;
    }
  );
};

export const FACE_LOGO_CID = "face-logo@nexus";
export const FACE_LOGO_DARK_CID = "face-logo-dark@nexus";

const resolvePublicAssetPath = (filename: string): string | null => {
  const candidates = [
    path.resolve(__dirname, `../../public/${filename}`),
    path.resolve(process.cwd(), `public/${filename}`),
    path.resolve(process.cwd(), `backend/public/${filename}`)
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      return p;
    }
  }
  return null;
};

const resolveCampaignAssetPath = (filename: string): string | null => {
  if (!/^[a-f0-9-]+\.(png|jpg|jpeg|webp|gif)$/i.test(filename)) {
    return null;
  }
  const candidates = [
    path.join(getUploadRoot(), "campaign-assets", filename),
    path.resolve(__dirname, `../../uploads/campaign-assets/${filename}`),
    path.resolve(process.cwd(), `uploads/campaign-assets/${filename}`),
    path.resolve(process.cwd(), `backend/uploads/campaign-assets/${filename}`)
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      return p;
    }
  }
  return null;
};

export const getCampaignEmailLogoAttachments = (renderedHtml: string): EmailInlineAttachment[] | undefined => {
  if (!renderedHtml) return undefined;
  const attachments: EmailInlineAttachment[] = [];
  const seenCids = new Set<string>();

  if (renderedHtml.includes(`cid:${FACE_LOGO_CID}`)) {
    const p = resolvePublicAssetPath("face-logo.png") || resolvePublicAssetPath("face-logo.jpg");
    if (p) {
      attachments.push({ filename: path.basename(p), path: p, cid: FACE_LOGO_CID });
      seenCids.add(FACE_LOGO_CID);
    }
  }

  if (renderedHtml.includes(`cid:${FACE_LOGO_DARK_CID}`)) {
    const p = resolvePublicAssetPath("face-logo-dark.png") || resolvePublicAssetPath("face-logo.png");
    if (p) {
      attachments.push({ filename: path.basename(p), path: p, cid: FACE_LOGO_DARK_CID });
      seenCids.add(FACE_LOGO_DARK_CID);
    }
  }

  const assetCidRegex = /cid:(asset-([a-f0-9-]+\.(?:png|jpg|jpeg|webp|gif))@nexus)/gi;
  let match: RegExpExecArray | null;
  while ((match = assetCidRegex.exec(renderedHtml)) !== null) {
    const fullCid = match[1];
    const filename = match[2];
    if (seenCids.has(fullCid)) continue;
    const assetPath = resolveCampaignAssetPath(filename);
    if (assetPath) {
      attachments.push({ filename, path: assetPath, cid: fullCid });
      seenCids.add(fullCid);
    }
  }

  return attachments.length > 0 ? attachments : undefined;
};

export const buildCampaignUnsubscribeUrl = (baseUrl: string, lead: any): string => {
  const cleanBase = baseUrl.replace(/\/+$/, "");
  if (lead?.id) {
    return `${cleanBase}/api/v1/leads/unsubscribe/${encodeURIComponent(String(lead.id))}`;
  }
  const email = lead?.email ? String(lead.email).trim() : "";
  if (email && isValidEmail(email)) {
    return `${cleanBase}/api/v1/leads/unsubscribe/${encodeURIComponent(createSignedOptOutToken(email))}`;
  }
  return `${cleanBase}/api/v1/leads/unsubscribe/preview`;
};

export const renderEmailForLead = (
  bodyHtml: string,
  lead: any,
  campaignName: string,
  recipientId: string,
  options?: {
    baseUrlOverride?: string;
    frontendUrlOverride?: string;
    campaignCode?: string;
    storefrontUrl?: string;
  }
): string => {
  const rawBaseUrl =
    options?.baseUrlOverride ||
    process.env.BASE_URL ||
    process.env.RENDER_EXTERNAL_URL ||
    "http://localhost:5506";
  const baseUrl = rawBaseUrl.replace(/\/+$/, "");
  const isLocalhost = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i.test(baseUrl);
  // Keep inline CID attachments for raster brand logos even when Render/tunnel is used? Actually keep public URL on Render & CID on localhost/LAN so external Gmail doesn't have to fetch LAN HTTP images!
  const isLanHost = /^https?:\/\/(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/i.test(baseUrl);
  const useCidAssets = isLocalhost || isLanHost;
  const faceLogoLightUrl = useCidAssets ? `cid:${FACE_LOGO_CID}` : `${baseUrl}/static/face-logo.png`;
  const faceLogoDarkUrl = useCidAssets ? `cid:${FACE_LOGO_DARK_CID}` : `${baseUrl}/static/face-logo-dark.png`;
  const unsubscribeUrl = buildCampaignUnsubscribeUrl(baseUrl, lead);
  const targetFrontendBase =
    options?.frontendUrlOverride ||
    process.env.FRONTEND_URL ||
    process.env.PUBLIC_URL ||
    (!isLocalhost ? baseUrl : undefined);
  const resolvedCampaignCode = String(options?.campaignCode || lead?.campaignCode || "").trim();
  const resolvedStorefrontUrl =
    options?.storefrontUrl ||
    buildCampaignStorefrontPublicUrl(resolvedCampaignCode || undefined, targetFrontendBase);

  const dataObj = {
    firstName: escapeHtml(lead?.firstName || ""),
    lastName: escapeHtml(lead?.lastName || ""),
    company: escapeHtml(lead?.company || ""),
    campaignName: escapeHtml(campaignName || ""),
    campaignCode: escapeHtml(resolvedCampaignCode),
    storefrontUrl: escapeHtml(resolvedStorefrontUrl),
    faceLogoUrl: faceLogoLightUrl,
    faceLogoLightUrl,
    faceLogoDarkUrl,
    unsubscribeUrl
  };

  // Strip embedded visual builder metadata comment & empty poster placeholder blocks before delivery
  let cleanedSource = String(bodyHtml || "")
    .replace(/<!--\s*NEXUS_EMAIL_BUILDER_V1:[\s\S]*?-->/g, "")
    .replace(/<!--\s*NEXUS_EMPTY_POSTER_START\s*-->[\s\S]*?<!--\s*NEXUS_EMPTY_POSTER_END\s*-->/g, "")
    .replace(/<tr[^>]*>[\s\S]*?Upload a Canva poster or paste an image URL to preview it here[\s\S]*?<\/tr>/gi, "");

  // When poster assets point to localhost (or relative /api/v1/campaign-assets/...), embed via inline CID
  // so external email clients (Gmail, Outlook, Apple Mail) render the poster image cleanly instead of broken localhost URLs
  cleanedSource = cleanedSource.replace(
    /\bsrc=(["'])(?:https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?)?\/api\/v1\/campaign-assets\/([a-f0-9-]+\.(?:png|jpg|jpeg|webp|gif))\1/gi,
    (fullMatch, quote, filename) => {
      const assetPath = resolveCampaignAssetPath(filename);
      if (assetPath) {
        return `src=${quote}cid:asset-${filename}@nexus${quote}`;
      }
      return fullMatch;
    }
  );

  // Rewrite any localhost <a href="..."> links to reachable public/LAN frontend/backend URLs when active
  if (targetFrontendBase || !isLocalhost) {
    cleanedSource = cleanedSource.replace(
      /\bhref=(["'])(https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?[^"']*)\1/gi,
      (_m, quote, urlStr) => `href=${quote}${rewriteLocalhostUrl(urlStr, targetFrontendBase, baseUrl)}${quote}`
    );
  }

  let renderedBody = renderTemplatePlaceholders(cleanedSource, dataObj);
  // Clean up unknown placeholders in body as well to ensure no leftover braces
  renderedBody = renderedBody.replace(/{{\s*[^}]*\s*}}/g, "");

  // Full-bleed visual builder HTML renders directly without legacy white-card wrapper
  const isFullVisualDocument =
    /data-nexus-visual=["']true["']/i.test(renderedBody) ||
    /^\s*<!doctype\s+html/i.test(renderedBody);

  let finalHtml = isFullVisualDocument
    ? renderedBody
    : getBaseHtmlTemplate(renderedBody, lead?.id);

  // Rewrite clickable poster & button links for click tracking
  if (recipientId) {
    finalHtml = rewriteLinksForClickTracking(finalHtml, recipientId, baseUrl);
    const trackingPixel = `<img src="${baseUrl}/api/v1/campaign-messages/track/${recipientId}" width="1" height="1" alt="" style="display:none;" />`;
    if (finalHtml.includes("</body>")) {
      finalHtml = finalHtml.replace("</body>", `${trackingPixel}</body>`);
    } else {
      finalHtml = finalHtml + trackingPixel;
    }
  }

  return finalHtml;
};

export const filterLeadsForAudience = (
  allLeads: any[],
  filter?: AudienceFilter | string | null
): AudiencePreviewResult => {
  let parsedFilter: AudienceFilter = {};
  if (typeof filter === "string") {
    try {
      parsedFilter = JSON.parse(filter);
    } catch {
      parsedFilter = {};
    }
  } else if (filter && typeof filter === "object") {
    parsedFilter = filter;
  }

  const excludedByReason: ExcludedBreakdown = {
    optedOut: 0,
    invalidEmail: 0,
    duplicate: 0,
    closedStatus: 0
  };

  const eligibleLeads: any[] = [];
  const seenEmails = new Set<string>();

  const filterStatuses = parsedFilter.leadStatus && Array.isArray(parsedFilter.leadStatus)
    ? parsedFilter.leadStatus.map((s) => s.toUpperCase())
    : [];

  const explicitlyIncludesClosed =
    filterStatuses.includes("CONVERTED") || filterStatuses.includes("CLOSED_LOST");

  for (const lead of allLeads) {
    const l = lead as any;
    const email = l.email ? String(l.email).trim() : "";
    const statusUpper = (l.status || "").toUpperCase();

    // Check filter criteria first (status, scores, industry, country/territory)
    if (filterStatuses.length > 0 && !filterStatuses.includes(statusUpper)) {
      continue;
    }

    if (parsedFilter.minScore !== undefined && parsedFilter.minScore !== null) {
      if ((l.leadScore ?? 0) < Number(parsedFilter.minScore)) {
        continue;
      }
    }

    if (parsedFilter.maxScore !== undefined && parsedFilter.maxScore !== null) {
      if ((l.leadScore ?? 0) > Number(parsedFilter.maxScore)) {
        continue;
      }
    }

    if (parsedFilter.industry) {
      const targetIndustries = Array.isArray(parsedFilter.industry)
        ? parsedFilter.industry.map((i) => i.toLowerCase().trim())
        : [parsedFilter.industry.toLowerCase().trim()];
      const leadInd = (l.industry || "").toLowerCase().trim();
      if (!targetIndustries.includes(leadInd)) {
        continue;
      }
    }

    if (parsedFilter.country || parsedFilter.territory) {
      const targetLocations = [
        ...(Array.isArray(parsedFilter.country) ? parsedFilter.country : [parsedFilter.country].filter(Boolean)),
        ...(Array.isArray(parsedFilter.territory) ? parsedFilter.territory : [parsedFilter.territory].filter(Boolean))
      ].map((loc) => String(loc).toLowerCase().trim());

      const leadCountry = (l.country || "").toLowerCase().trim();
      const leadTerritory = (l.territory || "").toLowerCase().trim();
      if (!targetLocations.includes(leadCountry) && !targetLocations.includes(leadTerritory)) {
        continue;
      }
    }

    // MANDATORY EXCLUSION 1: Proper Email Validation
    if (!isValidEmail(email)) {
      excludedByReason.invalidEmail++;
      continue;
    }

    // MANDATORY EXCLUSION 2: Opted out
    if (l.optedOutEmail === true) {
      excludedByReason.optedOut++;
      continue;
    }

    // MANDATORY EXCLUSION 3: Duplicate email in audience
    const emailKey = email.toLowerCase();
    if (seenEmails.has(emailKey)) {
      excludedByReason.duplicate++;
      continue;
    }

    // MANDATORY EXCLUSION 4: Closed status (CONVERTED or CLOSED_LOST unless explicitly included)
    if (!explicitlyIncludesClosed && (statusUpper === "CONVERTED" || statusUpper === "CLOSED_LOST")) {
      excludedByReason.closedStatus++;
      continue;
    }

    seenEmails.add(emailKey);
    eligibleLeads.push(l);
  }

  const excludedCount =
    excludedByReason.optedOut +
    excludedByReason.invalidEmail +
    excludedByReason.duplicate +
    excludedByReason.closedStatus;

  return { eligibleLeads, excludedCount, excludedByReason };
};

const getSuppressedEmailSet = async (includeOptedOutLeads = false): Promise<Set<string>> => {
  const suppressed = new Set<string>();
  try {
    if (sequelize.models.EmailSuppression) {
      const rows = (await sequelize.models.EmailSuppression.findAll({
        attributes: ["email"]
      })) as any[];
      for (const r of rows) {
        const em = String(r.email || "").trim().toLowerCase();
        if (em) suppressed.add(em);
      }
    }
  } catch {}
  if (includeOptedOutLeads) {
    try {
      if (sequelize.models.Lead) {
        const optedOutLeads = (await sequelize.models.Lead.findAll({
          where: { optedOutEmail: true },
          attributes: ["email", "optedOutEmail"]
        })) as any[];
        for (const l of optedOutLeads) {
          if (l.optedOutEmail !== true) continue;
          const em = String(l.email || "").trim().toLowerCase();
          if (em) suppressed.add(em);
        }
      }
    } catch {}
  }
  return suppressed;
};

const applyGlobalSuppressionFilter = (
  result: AudiencePreviewResult,
  suppressedEmails: Set<string>
): AudiencePreviewResult => {
  if (suppressedEmails.size === 0) return result;
  const kept: any[] = [];
  let extraOptedOut = 0;
  for (const l of result.eligibleLeads) {
    const em = String(l.email || "").trim().toLowerCase();
    if (em && suppressedEmails.has(em)) {
      extraOptedOut++;
      continue;
    }
    kept.push(l);
  }
  if (extraOptedOut === 0) return result;
  return {
    eligibleLeads: kept,
    excludedCount: result.excludedCount + extraOptedOut,
    excludedByReason: {
      ...result.excludedByReason,
      optedOut: result.excludedByReason.optedOut + extraOptedOut
    }
  };
};

const loadExistingCustomerRecords = async (
  parsedFilter: AudienceFilter,
  suppressedEmails: Set<string>,
  seedSeenEmails?: Set<string>
): Promise<{
  customers: any[];
  excludedByReason: ExcludedBreakdown;
}> => {
  const excludedByReason: ExcludedBreakdown = {
    optedOut: 0,
    invalidEmail: 0,
    duplicate: 0,
    closedStatus: 0
  };
  const seenEmails = seedSeenEmails ? new Set(seedSeenEmails) : new Set<string>();
  const customers: any[] = [];

  const targetIndustries = parsedFilter.industry
    ? (Array.isArray(parsedFilter.industry)
        ? parsedFilter.industry
        : [parsedFilter.industry]
      )
        .map((i) => String(i).toLowerCase().trim())
        .filter(Boolean)
    : [];

  const matchesIndustry = (ind?: string | null) => {
    if (targetIndustries.length === 0) return true;
    const lower = String(ind || "").toLowerCase().trim();
    return targetIndustries.includes(lower);
  };

  const accountsMap = new Map<string, any>();
  const allAccounts = sequelize.models.Account
    ? ((await sequelize.models.Account.findAll({
        order: [["createdAt", "DESC"]]
      }).catch(() => [])) as any[])
    : [];
  for (const acc of allAccounts) {
    accountsMap.set(acc.id, acc);
  }

  // 1. Converted / Won CRM Leads (keep real leadId so open/click/unsubscribe ties to Lead)
  const customerLeads = sequelize.models.Lead
    ? ((await sequelize.models.Lead.findAll({
        where: { status: { [Op.in]: ["CONVERTED", "WON", "Converted", "Won"] } },
        order: [["createdAt", "DESC"]]
      }).catch(() => [])) as any[])
    : [];

  for (const l of customerLeads) {
    if (!matchesIndustry(l.industry)) continue;
    const em = String(l.email || "").trim();
    if (!isValidEmail(em)) {
      excludedByReason.invalidEmail++;
      continue;
    }
    const key = em.toLowerCase();
    if (l.optedOutEmail || suppressedEmails.has(key)) {
      excludedByReason.optedOut++;
      continue;
    }
    if (seenEmails.has(key)) {
      excludedByReason.duplicate++;
      continue;
    }
    seenEmails.add(key);
    customers.push(l);
  }

  // 2. CRM Contacts (linked to customer Accounts)
  const allContacts = sequelize.models.Contact
    ? ((await sequelize.models.Contact.findAll({
        order: [["createdAt", "DESC"]]
      }).catch(() => [])) as any[])
    : [];

  for (const c of allContacts) {
    const acc = c.accountId ? accountsMap.get(c.accountId) : null;
    if (!matchesIndustry(acc?.industry)) continue;
    const em = String(c.email || "").trim();
    if (!isValidEmail(em)) {
      if (em) excludedByReason.invalidEmail++;
      continue;
    }
    const key = em.toLowerCase();
    if (suppressedEmails.has(key)) {
      excludedByReason.optedOut++;
      continue;
    }
    if (seenEmails.has(key)) {
      excludedByReason.duplicate++;
      continue;
    }
    seenEmails.add(key);
    customers.push({
      id: null,
      contactId: c.id,
      accountId: c.accountId || null,
      firstName: c.firstName || "",
      lastName: c.lastName || "",
      company: acc?.name || "",
      email: em,
      phone: c.phone || c.whatsappNumber || "",
      industry: acc?.industry || "",
      leadScore: 80,
      status: "CUSTOMER",
      optedOutEmail: false
    });
  }

  // 3. CRM Accounts with a direct email (primary customer contact fallback)
  for (const acc of allAccounts) {
    if (!matchesIndustry(acc.industry)) continue;
    const em = String(acc.email || "").trim();
    if (!isValidEmail(em)) {
      if (em) excludedByReason.invalidEmail++;
      continue;
    }
    const key = em.toLowerCase();
    if (suppressedEmails.has(key)) {
      excludedByReason.optedOut++;
      continue;
    }
    if (seenEmails.has(key)) {
      excludedByReason.duplicate++;
      continue;
    }
    seenEmails.add(key);
    const contactName = String(acc.primaryContactName || "").trim();
    const [firstPart, ...restParts] = contactName ? contactName.split(/\s+/) : [""];
    customers.push({
      id: null,
      accountId: acc.id,
      firstName: firstPart || "",
      lastName: restParts.join(" ") || "",
      company: acc.name || "",
      email: em,
      phone: acc.phone || "",
      industry: acc.industry || "",
      leadScore: 80,
      status: "CUSTOMER",
      optedOutEmail: false
    });
  }

  return { customers, excludedByReason };
};

export const computeAudience = async (
  campaignId: string,
  filter?: AudienceFilter | string | null
): Promise<AudiencePreviewResult> => {
  let parsedFilter: AudienceFilter = {};
  if (typeof filter === "string") {
    try {
      parsedFilter = JSON.parse(filter);
    } catch {
      parsedFilter = {};
    }
  } else if (filter && typeof filter === "object") {
    parsedFilter = filter;
  }

  const scope: AudienceScope = parsedFilter.audienceScope || "CAMPAIGN";
  const suppressedEmails = await getSuppressedEmailSet(
    scope === "EXISTING_CUSTOMERS" || scope === "MANUAL_EMAILS"
  );

  // SCOPE 0A: EXISTING CUSTOMERS (CX = Converted/Won Leads + Contacts + Accounts)
  if (scope === "EXISTING_CUSTOMERS") {
    const { customers, excludedByReason } = await loadExistingCustomerRecords(
      parsedFilter,
      suppressedEmails
    );
    return {
      eligibleLeads: customers,
      excludedCount:
        excludedByReason.optedOut +
        excludedByReason.invalidEmail +
        excludedByReason.duplicate +
        excludedByReason.closedStatus,
      excludedByReason
    };
  }

  // SCOPE 0B: EVERYONE IN CRM (All matching Leads + All Existing Customers, deduplicated)
  if (scope === "ALL_CRM") {
    const allLeads = await sequelize.models.Lead.findAll({
      order: [["createdAt", "DESC"]]
    });
    // Seed opted-out Lead emails into suppressedEmails so matching Contacts/Accounts are also suppressed
    for (const l of allLeads as any[]) {
      if (l.optedOutEmail) {
        const em = String(l.email || "").trim().toLowerCase();
        if (em) suppressedEmails.add(em);
      }
    }
    // In Everyone mode, if statuses weren't restricted, include Converted/Won alongside active leads
    const effectiveFilter: AudienceFilter =
      parsedFilter.leadStatus && parsedFilter.leadStatus.length > 0
        ? parsedFilter
        : {
            ...parsedFilter,
            leadStatus: ["NEW", "CONTACTED", "QUALIFIED", "IN_NEGOTIATION", "WON", "CONVERTED"]
          };
    const leadsRes = applyGlobalSuppressionFilter(
      filterLeadsForAudience(allLeads, effectiveFilter),
      suppressedEmails
    );
    const seenFromLeads = new Set<string>(
      leadsRes.eligibleLeads.map((l: any) => String(l.email || "").trim().toLowerCase()).filter(Boolean)
    );
    const { customers, excludedByReason: cxExcl } = await loadExistingCustomerRecords(
      parsedFilter,
      suppressedEmails,
      seenFromLeads
    );
    const combinedExcluded: ExcludedBreakdown = {
      optedOut: leadsRes.excludedByReason.optedOut + cxExcl.optedOut,
      invalidEmail: leadsRes.excludedByReason.invalidEmail + cxExcl.invalidEmail,
      duplicate: leadsRes.excludedByReason.duplicate + cxExcl.duplicate,
      closedStatus: leadsRes.excludedByReason.closedStatus + cxExcl.closedStatus
    };
    return {
      eligibleLeads: [...leadsRes.eligibleLeads, ...customers],
      excludedCount:
        combinedExcluded.optedOut +
        combinedExcluded.invalidEmail +
        combinedExcluded.duplicate +
        combinedExcluded.closedStatus,
      excludedByReason: combinedExcluded
    };
  }

  // SCOPE 1: ALL CRM LEADS (filtered by status/score/industry/country)
  if (scope === "ALL_LEADS") {
    const allLeads = await sequelize.models.Lead.findAll({
      order: [["createdAt", "DESC"]]
    });
    return applyGlobalSuppressionFilter(
      filterLeadsForAudience(allLeads, parsedFilter),
      suppressedEmails
    );
  }

  // SCOPE 2: SPECIFIC PICKED LEADS (honors opt-outs, valid emails, dedup)
  if (scope === "SPECIFIC_LEADS") {
    const ids = Array.isArray(parsedFilter.leadIds)
      ? Array.from(new Set(parsedFilter.leadIds.map((id) => String(id).trim()).filter(Boolean)))
      : [];
    if (ids.length === 0) {
      return {
        eligibleLeads: [],
        excludedCount: 0,
        excludedByReason: { optedOut: 0, invalidEmail: 0, duplicate: 0, closedStatus: 0 }
      };
    }
    const pickedLeads = await sequelize.models.Lead.findAll({
      where: { id: { [Op.in]: ids } },
      order: [["createdAt", "DESC"]]
    });
    return applyGlobalSuppressionFilter(
      filterLeadsForAudience(pickedLeads, {
        leadStatus: ["NEW", "CONTACTED", "QUALIFIED", "IN_NEGOTIATION", "WON", "CONVERTED", "CLOSED_LOST"]
      }),
      suppressedEmails
    );
  }

  // SCOPE 3: MANUAL / CSV EMAIL LIST (dedup + opt-out check + CRM lead enrichment)
  if (scope === "MANUAL_EMAILS") {
    const rawList = Array.isArray(parsedFilter.manualEmails) ? parsedFilter.manualEmails : [];
    const excludedByReason: ExcludedBreakdown = {
      optedOut: 0,
      invalidEmail: 0,
      duplicate: 0,
      closedStatus: 0
    };
    const seen = new Set<string>();
    const validNormalized: string[] = [];

    for (const raw of rawList) {
      const cleaned = String(raw || "").trim();
      if (!cleaned) continue;
      if (!isValidEmail(cleaned)) {
        excludedByReason.invalidEmail++;
        continue;
      }
      const lower = cleaned.toLowerCase();
      if (seen.has(lower)) {
        excludedByReason.duplicate++;
        continue;
      }
      seen.add(lower);
      validNormalized.push(cleaned);
    }

    if (validNormalized.length === 0) {
      return {
        eligibleLeads: [],
        excludedCount: excludedByReason.invalidEmail + excludedByReason.duplicate,
        excludedByReason
      };
    }

    const allLeadsWithEmail = (await sequelize.models.Lead.findAll({
      attributes: ["id", "firstName", "lastName", "company", "email", "status", "optedOutEmail"]
    })) as any[];
    const leadByEmail = new Map<string, any>();
    for (const l of allLeadsWithEmail) {
      const em = String(l.email || "").trim().toLowerCase();
      if (em && !leadByEmail.has(em)) {
        leadByEmail.set(em, l);
      }
    }

    const eligibleLeads: any[] = [];
    const manualNamesMap = parsedFilter.manualNames && typeof parsedFilter.manualNames === "object" ? parsedFilter.manualNames : {};
    for (const email of validNormalized) {
      const lower = email.toLowerCase();
      const matched = leadByEmail.get(lower);
      if ((matched && matched.optedOutEmail) || suppressedEmails.has(lower)) {
        excludedByReason.optedOut++;
        continue;
      }
      if (matched) {
        eligibleLeads.push(matched);
      } else {
        const parsedName = splitDisplayName(manualNamesMap[lower] || manualNamesMap[email]);
        eligibleLeads.push({
          id: null,
          firstName: parsedName.firstName,
          lastName: parsedName.lastName,
          company: "",
          email,
          status: "MANUAL",
          optedOutEmail: false
        });
      }
    }

    return {
      eligibleLeads,
      excludedCount:
        excludedByReason.optedOut +
        excludedByReason.invalidEmail +
        excludedByReason.duplicate +
        excludedByReason.closedStatus,
      excludedByReason
    };
  }

  // SCOPE 4 (DEFAULT / LEGACY): THIS CAMPAIGN (+ optional includeFromCampaignIds)
  const targetCampaignIds = [campaignId];
  if (Array.isArray(parsedFilter.includeFromCampaignIds)) {
    for (const cId of parsedFilter.includeFromCampaignIds) {
      if (cId && typeof cId === "string" && !targetCampaignIds.includes(cId)) {
        targetCampaignIds.push(cId);
      }
    }
  }

  // 1. Find leads matching the campaigns directly or through LeadAttribution
  const attributions = await sequelize.models.LeadAttribution.findAll({
    where: { campaignId: { [Op.in]: targetCampaignIds } },
    attributes: ["leadId"]
  });
  const attributedLeadIds = attributions.map((a: any) => a.leadId).filter(Boolean);

  const orConditions: any[] = [{ campaignId: { [Op.in]: targetCampaignIds } }];
  if (attributedLeadIds.length > 0) {
    orConditions.push({ id: { [Op.in]: attributedLeadIds } });
  }

  const allLeads = await sequelize.models.Lead.findAll({
    where: { [Op.or]: orConditions },
    order: [["createdAt", "ASC"]]
  });

  return applyGlobalSuppressionFilter(
    filterLeadsForAudience(allLeads, filter),
    suppressedEmails
  );
};

export const filterLeadsForWhatsAppAudience = (
  allLeads: any[],
  filter?: AudienceFilter | string | null
): WhatsAppAudiencePreviewResult => {
  let parsedFilter: AudienceFilter = {};
  if (typeof filter === "string") {
    try {
      parsedFilter = JSON.parse(filter);
    } catch {
      parsedFilter = {};
    }
  } else if (filter && typeof filter === "object") {
    parsedFilter = filter;
  }

  const excludedByReason: WhatsAppExcludedBreakdown = {
    noPhone: 0,
    invalidPhone: 0,
    noConsent: 0,
    optedOut: 0,
    duplicate: 0,
    closedStatus: 0
  };

  const eligibleLeads: any[] = [];
  const seenPhones = new Set<string>();

  const filterStatuses = parsedFilter.leadStatus && Array.isArray(parsedFilter.leadStatus)
    ? parsedFilter.leadStatus.map((s) => s.toUpperCase())
    : [];

  const explicitlyIncludesClosed =
    filterStatuses.includes("CONVERTED") || filterStatuses.includes("CLOSED_LOST");

  for (const lead of allLeads) {
    const l = lead as any;
    const rawPhone = l.phone ? String(l.phone).trim() : "";
    const statusUpper = (l.status || "").toUpperCase();

    // 1. Audience Filter Criteria (status, score, industry, territory)
    if (filterStatuses.length > 0 && !filterStatuses.includes(statusUpper)) {
      continue;
    }

    if (parsedFilter.minScore !== undefined && parsedFilter.minScore !== null) {
      if ((l.leadScore ?? 0) < Number(parsedFilter.minScore)) {
        continue;
      }
    }

    if (parsedFilter.maxScore !== undefined && parsedFilter.maxScore !== null) {
      if ((l.leadScore ?? 0) > Number(parsedFilter.maxScore)) {
        continue;
      }
    }

    if (parsedFilter.industry) {
      const targetIndustries = Array.isArray(parsedFilter.industry)
        ? parsedFilter.industry.map((i) => i.toLowerCase().trim())
        : [parsedFilter.industry.toLowerCase().trim()];
      const leadInd = (l.industry || "").toLowerCase().trim();
      if (!targetIndustries.includes(leadInd)) {
        continue;
      }
    }

    if (parsedFilter.country || parsedFilter.territory) {
      const targetLocations = [
        ...(Array.isArray(parsedFilter.country) ? parsedFilter.country : [parsedFilter.country].filter(Boolean)),
        ...(Array.isArray(parsedFilter.territory) ? parsedFilter.territory : [parsedFilter.territory].filter(Boolean))
      ].map((loc) => String(loc).toLowerCase().trim());

      const leadCountry = (l.country || "").toLowerCase().trim();
      const leadTerritory = (l.territory || "").toLowerCase().trim();
      if (!targetLocations.includes(leadCountry) && !targetLocations.includes(leadTerritory)) {
        continue;
      }
    }

    // 2. Closed Status Exclusion
    if (!explicitlyIncludesClosed && (statusUpper === "CONVERTED" || statusUpper === "CLOSED_LOST")) {
      excludedByReason.closedStatus++;
      continue;
    }

    // 3. MANDATORY EXCLUSION: No phone
    if (!rawPhone) {
      excludedByReason.noPhone++;
      continue;
    }

    // 4. MANDATORY EXCLUSION: Invalid phone (must normalize to digits, minimum 8 digits)
    const digits = normalizePhone(rawPhone);
    if (digits.length < 8) {
      excludedByReason.invalidPhone++;
      continue;
    }

    // 5. MANDATORY EXCLUSION: Opted out (optedOutWhatsapp === true or status OPTED_OUT)
    if (l.optedOutWhatsapp === true || l.whatsappConsentStatus === "OPTED_OUT") {
      excludedByReason.optedOut++;
      continue;
    }

    // 6. MANDATORY EXCLUSION: No WhatsApp Consent (must be OPTED_IN, covers UNSPECIFIED)
    if (l.whatsappConsentStatus !== "OPTED_IN") {
      excludedByReason.noConsent++;
      continue;
    }

    // 7. MANDATORY EXCLUSION: Duplicate phone in audience
    if (seenPhones.has(digits)) {
      excludedByReason.duplicate++;
      continue;
    }

    seenPhones.add(digits);
    eligibleLeads.push(l);
  }

  const excludedCount =
    excludedByReason.noPhone +
    excludedByReason.invalidPhone +
    excludedByReason.noConsent +
    excludedByReason.optedOut +
    excludedByReason.duplicate +
    excludedByReason.closedStatus;

  return { eligibleLeads, excludedCount, excludedByReason };
};

export const computeWhatsAppAudience = async (
  campaignId: string,
  filter?: AudienceFilter | string | null
): Promise<WhatsAppAudiencePreviewResult> => {
  let parsedFilter: AudienceFilter = {};
  if (typeof filter === "string") {
    try {
      parsedFilter = JSON.parse(filter);
    } catch {
      parsedFilter = {};
    }
  } else if (filter && typeof filter === "object") {
    parsedFilter = filter;
  }

  const scope: AudienceScope = parsedFilter.audienceScope || "CAMPAIGN";

  if (scope === "MANUAL_PHONES") {
    const rawList = Array.isArray(parsedFilter.manualPhones) ? parsedFilter.manualPhones : [];
    const excludedByReason: WhatsAppExcludedBreakdown = {
      noPhone: 0,
      invalidPhone: 0,
      noConsent: 0,
      optedOut: 0,
      duplicate: 0,
      closedStatus: 0
    };
    const seen = new Set<string>();
    const normalizedPhones: string[] = [];
    for (const raw of rawList) {
      const cleaned = String(raw || "").trim();
      if (!cleaned) continue;
      const digits = normalizePhone(cleaned);
      if (!isValidPhone(digits)) {
        excludedByReason.invalidPhone++;
        continue;
      }
      if (seen.has(digits)) {
        excludedByReason.duplicate++;
        continue;
      }
      seen.add(digits);
      normalizedPhones.push(digits);
    }
    if (normalizedPhones.length === 0) {
      return {
        eligibleLeads: [],
        excludedCount: excludedByReason.invalidPhone + excludedByReason.duplicate,
        excludedByReason
      };
    }

    const allLeadsWithPhone = sequelize.models.Lead
      ? ((await sequelize.models.Lead.findAll({
          attributes: ["id", "firstName", "lastName", "company", "phone", "optedOutWhatsapp", "whatsappConsentStatus"]
        }).catch(() => [])) as any[])
      : [];
    const leadByDigits = new Map<string, any>();
    for (const l of allLeadsWithPhone) {
      const d = normalizePhone(l.phone || "");
      if (d && !leadByDigits.has(d)) leadByDigits.set(d, l);
    }

    const eligibleLeads: any[] = [];
    const manualNamesMap = parsedFilter.manualNames && typeof parsedFilter.manualNames === "object" ? parsedFilter.manualNames : {};
    for (const digits of normalizedPhones) {
      const matched = leadByDigits.get(digits);
      if (matched && (matched.optedOutWhatsapp === true || matched.whatsappConsentStatus === "OPTED_OUT")) {
        excludedByReason.optedOut++;
        continue;
      }
      // Preserve leadId only if the Lead already opted in; otherwise enrich name/company without triggering lead consent skip during manual send.
      const useMatchedLeadId = Boolean(matched && matched.whatsappConsentStatus === "OPTED_IN");
      const manualName = splitDisplayName(manualNamesMap[digits] || manualNamesMap[`+${digits}`]);
      eligibleLeads.push(
        matched && useMatchedLeadId
          ? matched
          : {
              id: null,
              firstName: matched?.firstName || manualName.firstName,
              lastName: matched?.lastName || manualName.lastName,
              company: matched?.company || "",
              phone: matched?.phone || `+${digits}`,
              status: "MANUAL",
              whatsappConsentStatus: "OPTED_IN",
              optedOutWhatsapp: false
            }
      );
    }
    return {
      eligibleLeads,
      excludedCount:
        excludedByReason.optedOut +
        excludedByReason.invalidPhone +
        excludedByReason.duplicate +
        excludedByReason.noConsent +
        excludedByReason.noPhone +
        excludedByReason.closedStatus,
      excludedByReason
    };
  }

  if (scope === "EXISTING_CUSTOMERS") {
    const excludedByReason: WhatsAppExcludedBreakdown = {
      noPhone: 0,
      invalidPhone: 0,
      noConsent: 0,
      optedOut: 0,
      duplicate: 0,
      closedStatus: 0
    };
    const seen = new Set<string>();
    const eligibleLeads: any[] = [];

    const allLeads = sequelize.models.Lead
      ? ((await sequelize.models.Lead.findAll({
          attributes: ["id", "firstName", "lastName", "company", "phone", "status", "optedOutWhatsapp", "whatsappConsentStatus"]
        }).catch(() => [])) as any[])
      : [];
    const optedOutDigits = new Set<string>();
    for (const l of allLeads) {
      const d = normalizePhone(l.phone || "");
      if (d && (l.optedOutWhatsapp === true || l.whatsappConsentStatus === "OPTED_OUT")) {
        optedOutDigits.add(d);
      }
      const st = String(l.status || "").toUpperCase();
      if ((st === "CONVERTED" || st === "WON") && l.whatsappConsentStatus === "OPTED_IN" && !l.optedOutWhatsapp) {
        if (!d) {
          excludedByReason.noPhone++;
          continue;
        }
        if (!isValidPhone(d)) {
          excludedByReason.invalidPhone++;
          continue;
        }
        if (seen.has(d)) {
          excludedByReason.duplicate++;
          continue;
        }
        seen.add(d);
        eligibleLeads.push(l);
      }
    }

    const accounts = sequelize.models.Account
      ? ((await sequelize.models.Account.findAll({ order: [["createdAt", "DESC"]] }).catch(() => [])) as any[])
      : [];
    const accMap = new Map<string, any>(accounts.map((a) => [a.id, a]));
    const contacts = sequelize.models.Contact
      ? ((await sequelize.models.Contact.findAll({ order: [["createdAt", "DESC"]] }).catch(() => [])) as any[])
      : [];
    for (const c of contacts) {
      const rawPhone = String(c.whatsappNumber || c.phone || "").trim();
      if (!rawPhone) continue;
      const d = normalizePhone(rawPhone);
      if (!isValidPhone(d)) {
        excludedByReason.invalidPhone++;
        continue;
      }
      if (optedOutDigits.has(d)) {
        excludedByReason.optedOut++;
        continue;
      }
      if (seen.has(d)) {
        excludedByReason.duplicate++;
        continue;
      }
      seen.add(d);
      const acc = c.accountId ? accMap.get(c.accountId) : null;
      eligibleLeads.push({
        id: null,
        contactId: c.id,
        accountId: c.accountId || null,
        firstName: c.firstName || "",
        lastName: c.lastName || "",
        company: acc?.name || "",
        phone: `+${d}`,
        whatsappConsentStatus: "OPTED_IN",
        optedOutWhatsapp: false
      });
    }
    for (const acc of accounts) {
      const rawPhone = String(acc.phone || "").trim();
      if (!rawPhone) continue;
      const d = normalizePhone(rawPhone);
      if (!isValidPhone(d)) continue;
      if (optedOutDigits.has(d)) {
        excludedByReason.optedOut++;
        continue;
      }
      if (seen.has(d)) {
        excludedByReason.duplicate++;
        continue;
      }
      seen.add(d);
      const parts = String(acc.primaryContactName || "").trim().split(/\s+/).filter(Boolean);
      eligibleLeads.push({
        id: null,
        accountId: acc.id,
        firstName: parts[0] || "",
        lastName: parts.slice(1).join(" ") || "",
        company: acc.name || "",
        phone: `+${d}`,
        whatsappConsentStatus: "OPTED_IN",
        optedOutWhatsapp: false
      });
    }

    return {
      eligibleLeads,
      excludedCount:
        excludedByReason.noPhone +
        excludedByReason.invalidPhone +
        excludedByReason.noConsent +
        excludedByReason.optedOut +
        excludedByReason.duplicate +
        excludedByReason.closedStatus,
      excludedByReason
    };
  }

  if (scope === "ALL_LEADS") {
    const allLeads = await sequelize.models.Lead.findAll({
      order: [["createdAt", "DESC"]]
    });
    return filterLeadsForWhatsAppAudience(allLeads, filter);
  }

  if (scope === "SPECIFIC_LEADS") {
    const ids = Array.isArray(parsedFilter.leadIds)
      ? Array.from(new Set(parsedFilter.leadIds.map((id) => String(id).trim()).filter(Boolean)))
      : [];
    if (ids.length === 0) {
      return {
        eligibleLeads: [],
        excludedCount: 0,
        excludedByReason: { noPhone: 0, invalidPhone: 0, noConsent: 0, optedOut: 0, duplicate: 0, closedStatus: 0 }
      };
    }
    const pickedLeads = await sequelize.models.Lead.findAll({
      where: { id: { [Op.in]: ids } },
      order: [["createdAt", "DESC"]]
    });
    return filterLeadsForWhatsAppAudience(pickedLeads, {
      ...parsedFilter,
      leadStatus: ["NEW", "CONTACTED", "QUALIFIED", "IN_NEGOTIATION", "WON", "CONVERTED", "CLOSED_LOST"]
    });
  }

  const targetCampaignIds = [campaignId];
  if (Array.isArray(parsedFilter.includeFromCampaignIds)) {
    for (const cId of parsedFilter.includeFromCampaignIds) {
      if (cId && typeof cId === "string" && !targetCampaignIds.includes(cId)) {
        targetCampaignIds.push(cId);
      }
    }
  }

  const attributions = await sequelize.models.LeadAttribution.findAll({
    where: { campaignId: { [Op.in]: targetCampaignIds } },
    attributes: ["leadId"]
  });
  const attributedLeadIds = attributions.map((a: any) => a.leadId).filter(Boolean);

  const orConditions: any[] = [{ campaignId: { [Op.in]: targetCampaignIds } }];
  if (attributedLeadIds.length > 0) {
    orConditions.push({ id: { [Op.in]: attributedLeadIds } });
  }

  const allLeads = await sequelize.models.Lead.findAll({
    where: { [Op.or]: orConditions },
    order: [["createdAt", "ASC"]]
  });

  return filterLeadsForWhatsAppAudience(allLeads, filter);
};


export const handleTrackingPixel = async (recipientId: string): Promise<boolean> => {
  const recipient = (await sequelize.models.CampaignRecipient.findByPk(recipientId, {
    include: [{ model: sequelize.models.CampaignMessage, as: "message" }]
  })) as any;

  if (!recipient) return false;

  // Idempotent: only record first open
  if (!recipient.openedAt) {
    recipient.openedAt = new Date();
    await recipient.save();

    const campaignId = recipient.message?.campaignId || null;
    await sequelize.models.AttributionEvent.create({
      id: crypto.randomUUID(),
      leadId: recipient.leadId || null,
      opportunityId: null,
      channel: "EMAIL",
      sourceType: "CAMPAIGN_MESSAGE",
      sourceName: recipient.message?.name || "Email Campaign",
      campaignId: campaignId,
      adId: null,
      timestamp: new Date(),
      metadata: JSON.stringify({
        event: "EMAIL_OPENED",
        messageId: recipient.campaignMessageId,
        recipientId
      })
    });
  }

  return true;
};

export const buildPersonalizedRedirectUrl = (
  rawSafeUrl: string,
  lead?: any,
  recipient?: any,
  campaign?: any,
  interestTag?: string
): string => {
  let parsed: URL;
  try {
    parsed = new URL(rawSafeUrl);
  } catch {
    return rawSafeUrl;
  }

  const hostLower = parsed.hostname.toLowerCase();
  const pathLower = parsed.pathname.toLowerCase();
  const isMediaFile = /\.(pdf|jpg|jpeg|png|webp|gif|svg|mp4|zip)$/i.test(pathLower);

  // WhatsApp click-to-chat enrichment
  if (hostLower === "wa.me" || hostLower.endsWith("whatsapp.com")) {
    if (!parsed.searchParams.has("text")) {
      const parts: string[] = ["Hi FACE team,"];
      if (interestTag) parts.push(`I'm interested in ${interestTag}`);
      else if (campaign?.name) parts.push(`I saw your ${campaign.name} campaign`);
      else parts.push("I saw your email campaign");
      if (lead?.company) parts.push(`(${lead.company})`);
      parts.push("and would like a quote.");
      parsed.searchParams.set("text", parts.join(" "));
    }
    return parsed.toString();
  }

  if (isMediaFile) {
    return parsed.toString();
  }

  // 1. Auto-UTM tags for attribution
  const campaignSlug = (campaign?.code || campaign?.name || "").trim();
  if (campaignSlug && !parsed.searchParams.has("utm_campaign")) {
    parsed.searchParams.set("utm_campaign", campaignSlug);
  }
  if (!parsed.searchParams.has("utm_source")) {
    parsed.searchParams.set("utm_source", "email");
  }
  if (!parsed.searchParams.has("utm_medium")) {
    parsed.searchParams.set("utm_medium", "newsletter");
  }
  if (interestTag && !parsed.searchParams.has("interest")) {
    parsed.searchParams.set("interest", interestTag);
  }

  // 2. Smart Form Pre-fill for quote/landing/lead pages
  const looksLikeQuoteOrForm =
    hostLower.includes("face-website") ||
    pathLower.includes("quote") ||
    pathLower.includes("contact") ||
    pathLower.includes("enquir") ||
    pathLower.includes("inquir") ||
    pathLower.includes("lead");

  if (looksLikeQuoteOrForm && (lead || recipient)) {
    const first = String(lead?.firstName || "").trim();
    const last = String(lead?.lastName || "").trim();
    const fullName = [first, last].filter(Boolean).join(" ").trim();
    const email = String(lead?.email || recipient?.email || "").trim();
    const phone = String(lead?.phone || recipient?.phone || "").trim();
    const company = String(lead?.company || "").trim();

    if (first && !parsed.searchParams.has("firstName")) parsed.searchParams.set("firstName", first);
    if (last && !parsed.searchParams.has("lastName")) parsed.searchParams.set("lastName", last);
    if (fullName && !parsed.searchParams.has("name")) parsed.searchParams.set("name", fullName);
    if (email && !parsed.searchParams.has("email")) parsed.searchParams.set("email", email);
    if (phone && !parsed.searchParams.has("phone")) parsed.searchParams.set("phone", phone);
    if (company && !parsed.searchParams.has("company")) parsed.searchParams.set("company", company);
  }

  return parsed.toString();
};

interface ResolvedCxProfile {
  isCx: boolean;
  leadId?: string | null;
  accountId?: string | null;
  contactId?: string | null;
  ownerId?: string | null;
  firstName: string;
  lastName: string;
  company: string;
  email: string;
  phone: string;
}

const resolveAccountOwnerId = async (accountId?: string | null): Promise<string | null> => {
  if (!accountId) return null;
  try {
    if (sequelize.models.Deal) {
      const deal = (await sequelize.models.Deal.findOne({
        where: { accountId },
        order: [["createdAt", "DESC"]]
      }).catch(() => null)) as any;
      if (deal?.ownerId) return String(deal.ownerId);
    }
    if (sequelize.models.Lead) {
      const linkedLead = (await sequelize.models.Lead.findOne({
        where: { customerId: accountId },
        order: [["createdAt", "DESC"]]
      }).catch(() => null)) as any;
      if (linkedLead?.assignedToId) return String(linkedLead.assignedToId);
    }
  } catch {}
  return null;
};

const resolveCxProfileForRecipient = async (
  recipient: any,
  lead: any
): Promise<ResolvedCxProfile | null> => {
  const cleanEmail = String(lead?.email || recipient?.email || "").trim();

  if (lead) {
    const statusUpper = String(lead.status || "").toUpperCase();
    const isCxLead =
      statusUpper === "CONVERTED" ||
      statusUpper === "WON" ||
      Boolean(lead.customerId);
    if (!isCxLead) return null;

    let ownerId = lead.assignedToId ? String(lead.assignedToId) : null;
    if (!ownerId && lead.customerId) {
      ownerId = await resolveAccountOwnerId(lead.customerId);
    }
    return {
      isCx: true,
      leadId: lead.id || null,
      accountId: lead.customerId || null,
      ownerId,
      firstName: String(lead.firstName || "").trim(),
      lastName: String(lead.lastName || "").trim(),
      company: String(lead.company || "").trim(),
      email: cleanEmail,
      phone: String(lead.phone || recipient?.phone || "").trim()
    };
  }

  if (!cleanEmail) return null;

  try {
    if (sequelize.models.Contact) {
      const contact = (await sequelize.models.Contact.findOne({
        where: { email: cleanEmail }
      }).catch(() => null)) as any;
      if (contact) {
        let acc: any = null;
        if (contact.accountId && sequelize.models.Account) {
          acc = await sequelize.models.Account.findByPk(contact.accountId).catch(() => null);
        }
        const ownerId = contact.accountId ? await resolveAccountOwnerId(contact.accountId) : null;
        return {
          isCx: true,
          accountId: contact.accountId || null,
          contactId: contact.id || null,
          ownerId,
          firstName: String(contact.firstName || "").trim(),
          lastName: String(contact.lastName || "").trim(),
          company: String(acc?.name || "").trim(),
          email: cleanEmail,
          phone: String(contact.phone || contact.whatsappNumber || recipient?.phone || "").trim()
        };
      }
    }

    if (sequelize.models.Account) {
      const acc = (await sequelize.models.Account.findOne({
        where: { email: cleanEmail }
      }).catch(() => null)) as any;
      if (acc) {
        const contactName = String(acc.primaryContactName || "").trim();
        const [firstPart, ...restParts] = contactName ? contactName.split(/\s+/) : [""];
        const ownerId = await resolveAccountOwnerId(acc.id);
        return {
          isCx: true,
          accountId: acc.id || null,
          ownerId,
          firstName: firstPart || "",
          lastName: restParts.join(" ") || "",
          company: String(acc.name || "").trim(),
          email: cleanEmail,
          phone: String(acc.phone || recipient?.phone || "").trim()
        };
      }
    }
  } catch {}

  return null;
};

export const handleClickTracking = async (
  recipientId: string,
  rawTargetUrl: string,
  rawTag?: string,
  options?: { frontendUrlOverride?: string; baseUrlOverride?: string }
): Promise<{ redirectUrl: string | null }> => {
  let safeUrl: string | null = null;
  try {
    const parsed = new URL(String(rawTargetUrl || "").trim());
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      safeUrl = parsed.toString();
    }
  } catch {
    safeUrl = null;
  }

  if (!safeUrl) {
    return { redirectUrl: null };
  }

  if (options?.frontendUrlOverride || options?.baseUrlOverride) {
    safeUrl = rewriteLocalhostUrl(safeUrl, options.frontendUrlOverride, options.baseUrlOverride);
  }

  const cleanTag = String(rawTag || "").trim().slice(0, 80);

  if (!recipientId) {
    return { redirectUrl: safeUrl };
  }

  const recipient = (await sequelize.models.CampaignRecipient.findByPk(recipientId, {
    include: [{ model: sequelize.models.CampaignMessage, as: "message" }]
  })) as any;

  if (!recipient) {
    return { redirectUrl: safeUrl };
  }

  const now = new Date();
  const wasAlreadyClicked = Boolean(recipient.clickedAt);
  let changed = false;
  if (!recipient.openedAt) {
    recipient.openedAt = now;
    changed = true;
  }
  if (!recipient.clickedAt) {
    recipient.clickedAt = now;
    changed = true;
  }
  if (changed) {
    await recipient.save();
  }

  const campaignId = recipient.message?.campaignId || null;
  const campaign = campaignId && sequelize.models.Campaign
    ? ((await sequelize.models.Campaign.findByPk(campaignId)) as any)
    : null;
  const lead = recipient.leadId && sequelize.models.Lead
    ? ((await sequelize.models.Lead.findByPk(recipient.leadId)) as any)
    : null;
  const cxProfile = await resolveCxProfileForRecipient(recipient, lead);
  const effectivePerson = lead || cxProfile || null;

  const campaignName = campaign?.name || recipient.message?.name || "Email Campaign";

  await sequelize.models.AttributionEvent.create({
    id: crypto.randomUUID(),
    leadId: recipient.leadId || null,
    opportunityId: null,
    channel: "EMAIL",
    sourceType: "CAMPAIGN_MESSAGE",
    sourceName: recipient.message?.name || "Email Campaign",
    campaignId,
    adId: null,
    timestamp: now,
    metadata: JSON.stringify({
      event: "EMAIL_CLICKED",
      messageId: recipient.campaignMessageId,
      recipientId,
      url: safeUrl,
      ...(cxProfile?.accountId ? { accountId: cxProfile.accountId } : {}),
      ...(cleanTag ? { tag: cleanTag } : {})
    })
  }).catch((err: any) => {
    console.warn("[CampaignMessageService] Click attribution log warn:", err?.message || err);
  });

  // Hot Intent Trigger + Activity + Sales Rep Alert for Lead recipients
  if (lead) {
    const leadDisplayName =
      [lead.firstName, lead.lastName].filter(Boolean).join(" ").trim() ||
      lead.company ||
      lead.email ||
      "Lead";
    const clickTargetLabel = cleanTag || "Campaign Poster";

    if (sequelize.models.Activity) {
      await sequelize.models.Activity.create({
        id: crypto.randomUUID(),
        leadId: lead.id,
        type: "EMAIL_CLICKED",
        title: `Clicked "${clickTargetLabel}" in ${campaignName}`,
        notes: `Tapped campaign link (${clickTargetLabel}): ${safeUrl}`,
        direction: "inbound",
        isCompleted: true,
        createdById: lead.assignedToId || null
      } as any).catch((err: any) => {
        console.warn("[CampaignMessageService] Click activity log warn:", err?.message || err);
      });
    }

    if (!wasAlreadyClicked) {
      const currentScore = Number(lead.leadScore) || 50;
      lead.leadScore = Math.min(100, currentScore + 15);
      if (!lead.temperatureOverride) {
        lead.temperature = "Hot";
      }
      await lead.save().catch((err: any) => {
        console.warn("[CampaignMessageService] Lead hot intent update warn:", err?.message || err);
      });

      if (sequelize.models.Notification && lead.assignedToId) {
        const companySuffix = lead.company ? ` (${lead.company})` : "";
        await sequelize.models.Notification.create({
          id: crypto.randomUUID(),
          userId: lead.assignedToId,
          type: "campaign_click",
          severity: "ACTION_REQUIRED",
          title: `🔥 Hot Click: ${leadDisplayName} tapped ${clickTargetLabel}`,
          message: `${leadDisplayName}${companySuffix} clicked "${clickTargetLabel}" in campaign "${campaignName}". Call now while intent is hot!`,
          link: `/leads/${lead.id}`,
          entityType: "Lead",
          entityId: lead.id,
          source: "CAMPAIGN",
          isRead: false
        } as any).catch((err: any) => {
          console.warn("[CampaignMessageService] Click notification warn:", err?.message || err);
        });
      }
    }
  } else if (cxProfile && !wasAlreadyClicked) {
    // Non-Lead Existing Customer (Contact / Account): log activity & alert Account Owner
    const cxDisplayName =
      [cxProfile.firstName, cxProfile.lastName].filter(Boolean).join(" ").trim() ||
      cxProfile.company ||
      cxProfile.email ||
      "Customer";
    const clickTargetLabel = cleanTag || "Campaign Poster";

    if (sequelize.models.Activity && cxProfile.accountId) {
      await sequelize.models.Activity.create({
        id: crypto.randomUUID(),
        customerId: cxProfile.accountId,
        type: "EMAIL_CLICKED",
        title: `CX Clicked "${clickTargetLabel}" in ${campaignName}`,
        notes: `Customer ${cxDisplayName} tapped campaign link (${clickTargetLabel}): ${safeUrl}`,
        direction: "inbound",
        isCompleted: true,
        createdById: cxProfile.ownerId || null
      } as any).catch(() => {});
    }

    if (sequelize.models.Notification && cxProfile.ownerId) {
      const companySuffix = cxProfile.company ? ` (${cxProfile.company})` : "";
      await sequelize.models.Notification.create({
        id: crypto.randomUUID(),
        userId: cxProfile.ownerId,
        type: "campaign_click",
        severity: "ACTION_REQUIRED",
        title: `🔥 Hot CX Click: ${cxDisplayName} tapped ${clickTargetLabel}`,
        message: `${cxDisplayName}${companySuffix} clicked "${clickTargetLabel}" in campaign "${campaignName}". Reach out while interest is active!`,
        link: cxProfile.accountId ? `/accounts/${cxProfile.accountId}` : "/campaigns",
        entityType: cxProfile.accountId ? "Account" : "Campaign",
        entityId: cxProfile.accountId || campaignId,
        source: "CAMPAIGN",
        isRead: false
      } as any).catch(() => {});
    }
  }

  let finalRedirectUrl = buildPersonalizedRedirectUrl(
    safeUrl,
    effectivePerson,
    recipient,
    campaign,
    cleanTag || undefined
  );

  // Zero-friction CX Offer / Campaign Product Showcase redirect:
  // If destination is /offer or /c/:code, OR campaign/message has featured products, OR an Existing Customer (CX) clicks CRM /quote -> /offer/:token
  let featuredProducts = extractFeaturedProductsFromMessage(
    recipient.message?.bodyHtml,
    recipient.message?.audienceFilter
  );
  if (featuredProducts.length === 0 && campaignId) {
    const campCfg = await getCampaignOfferConfig(String(campaignId));
    if (campCfg.enabled && campCfg.featuredProducts.length > 0) {
      featuredProducts = campCfg.featuredProducts;
    }
  }
  try {
    const parsedFinal = new URL(finalRedirectUrl);
    const cleanPath = parsedFinal.pathname.replace(/\/+$/, "");
    const shouldUseCxOffer =
      cleanPath === "/offer" ||
      cleanPath.startsWith("/c/") ||
      ((Boolean(cxProfile?.isCx) || featuredProducts.length > 0) && cleanPath === "/quote");

    if (shouldUseCxOffer) {
      const effectiveTag = cleanTag || parsedFinal.searchParams.get("interest") || undefined;
      const offerToken = createSignedOfferToken({
        r: String(recipientId),
        m: recipient.campaignMessageId ? String(recipient.campaignMessageId) : undefined,
        c: campaignId ? String(campaignId) : undefined,
        cn: campaign?.name ? String(campaign.name) : undefined,
        cc: campaign?.code ? String(campaign.code) : undefined,
        l: effectivePerson?.id ? String(effectivePerson.id) : cxProfile?.leadId || undefined,
        a: cxProfile?.accountId || effectivePerson?.customerId || undefined,
        k: cxProfile?.contactId || undefined,
        e: String(effectivePerson?.email || recipient?.email || "").trim(),
        fn: String(effectivePerson?.firstName || "").trim() || undefined,
        ln: String(effectivePerson?.lastName || "").trim() || undefined,
        co: String(effectivePerson?.company || "").trim() || undefined,
        p: String(effectivePerson?.phone || recipient?.phone || "").trim() || undefined,
        t: effectiveTag,
        ...(featuredProducts.length > 0 ? { fp: featuredProducts.slice(0, 12) } : {})
      });
      parsedFinal.pathname = `/offer/${offerToken}`;
      parsedFinal.search = effectiveTag ? `?interest=${encodeURIComponent(effectiveTag)}` : "";
      finalRedirectUrl = parsedFinal.toString();
    }
  } catch {}

  return { redirectUrl: finalRedirectUrl };
};

const hasExistingOfferConfirmEvent = async (recipientId?: string | null, campaignId?: string | null) => {
  if (!recipientId || !sequelize.models.AttributionEvent) return false;
  try {
    const direct = await sequelize.models.AttributionEvent.findOne({
      where: {
        channel: "EMAIL",
        sourceType: "CAMPAIGN_OFFER_CONFIRM",
        sourceEntityId: String(recipientId)
      }
    });
    return Boolean(direct);
  } catch {
    try {
      const candidates = (await sequelize.models.AttributionEvent.findAll({
        where: {
          channel: "EMAIL",
          sourceType: "CAMPAIGN_OFFER_CONFIRM",
          ...(campaignId ? { campaignId } : {})
        }
      })) as any[];
      return candidates.some((row) => {
        try {
          const meta = typeof row.metadata === "string" ? JSON.parse(row.metadata) : row.metadata;
          return String(meta?.recipientId || "") === String(recipientId);
        } catch {
          return false;
        }
      });
    } catch {
      return false;
    }
  }
};

const recordOfferConfirmEvent = async (attrs: {
  leadId: string | null;
  campaignId: string | null;
  campaignName: string;
  recipientId: string | null;
  timestamp: Date;
  metadataObj: Record<string, any>;
}) => {
  if (!sequelize.models.AttributionEvent) return;
  const basePayload: Record<string, any> = {
    id: crypto.randomUUID(),
    leadId: attrs.leadId,
    opportunityId: null,
    channel: "EMAIL",
    sourceType: "CAMPAIGN_OFFER_CONFIRM",
    sourceName: attrs.campaignName,
    campaignId: attrs.campaignId,
    adId: null,
    timestamp: attrs.timestamp,
    metadata: JSON.stringify({
      ...attrs.metadataObj,
      recipientId: attrs.recipientId
    })
  };
  try {
    await sequelize.models.AttributionEvent.create({
      ...basePayload,
      sourceEntityId: attrs.recipientId
    } as any);
  } catch {
    await sequelize.models.AttributionEvent.create(basePayload as any).catch(() => {});
  }
};

export const getPublicOfferDetails = async (token: string) => {
  const payload = verifySignedOfferToken(token);
  if (!payload) {
    return null;
  }

  let campaign: any = null;
  let message: any = null;
  let account: any = null;
  let lead: any = null;
  let alreadyConfirmed = false;

  try {
    if (payload.c && sequelize.models.Campaign) {
      campaign = await sequelize.models.Campaign.findByPk(payload.c).catch(() => null);
    }
    if (payload.m && sequelize.models.CampaignMessage) {
      message = await sequelize.models.CampaignMessage.findByPk(payload.m).catch(() => null);
    }
    if (payload.a && sequelize.models.Account) {
      account = await sequelize.models.Account.findByPk(payload.a).catch(() => null);
    }
    if (payload.l && sequelize.models.Lead) {
      lead = await sequelize.models.Lead.findByPk(payload.l).catch(() => null);
    }
    if (await hasExistingOfferConfirmEvent(payload.r, payload.c)) {
      alreadyConfirmed = true;
    }
  } catch {}

  const firstName = String(lead?.firstName || payload.fn || "").trim();
  const lastName = String(lead?.lastName || payload.ln || "").trim();
  const fullName = [firstName, lastName].filter(Boolean).join(" ").trim();
  const company = String(account?.name || lead?.company || payload.co || "").trim();
  const phone = String(lead?.phone || account?.phone || payload.p || "").trim();
  const resolvedCampaignName = String(campaign?.name || payload.cn || "Special Offer");

  const offerState = evaluateCampaignOfferState(campaign);
  const campaignOfferConfig = payload.c ? await getCampaignOfferConfig(payload.c) : null;
  const presentation = extractOfferPresentationFromMessage(message?.bodyHtml, {
    firstName: firstName || undefined,
    company: company || undefined,
    campaignName: resolvedCampaignName
  });
  const msgConfigs = message
    ? extractFeaturedProductsFromMessage(message.bodyHtml, message.audienceFilter)
    : payload.fp || [];
  const baseConfigs = msgConfigs.length > 0 ? msgConfigs : payload.fp || [];
  const effectiveConfigs =
    baseConfigs.length > 0
      ? baseConfigs
      : campaignOfferConfig?.enabled
      ? campaignOfferConfig.featuredProducts
      : [];
  const promotedMap = new Map<string, PromotedProductConfig>(
    effectiveConfigs.map((cfg) => [cfg.productId, cfg])
  );
  const products = offerState.isExpired
    ? []
    : await loadPublicCatalogProducts(effectiveConfigs, { forceStandardPrices: false });
  const fullCatalog = await loadAllPublicCatalogItems(promotedMap, offerState.isExpired);

  const waDigits = String(process.env.TWILIO_WHATSAPP_NUMBER || "").replace(/\D/g, "");
  const defaultHero = await getStorefrontDefaultHeroConfig();
  const effectiveBanner =
    campaignOfferConfig?.overrideHeroBanner && campaignOfferConfig?.heroBannerUrl
      ? campaignOfferConfig.heroBannerUrl
      : defaultHero.mediaUrl || null;
  const effectiveHeroTitle = campaignOfferConfig?.heroTitle || presentation.heroTitle;
  const effectiveHeroSubtitle = campaignOfferConfig?.heroSubtitle || presentation.heroSubtitle;

  return {
    valid: true,
    isPreview: Boolean(payload.pr),
    alreadyConfirmed,
    isExpired: offerState.isExpired,
    expiredReason: offerState.expiredReason,
    expiredBehavior: campaignOfferConfig?.expiredBehavior || "catalog_fallback",
    expiredRedirectUrl: campaignOfferConfig?.expiredRedirectUrl || null,
    endsAt: offerState.endsAt,
    campaignId: payload.c || null,
    campaignName: resolvedCampaignName,
    campaignCode: String(campaign?.code || payload.cc || ""),
    currency: String(campaign?.currency || process.env.DEFAULT_CURRENCY || "SAR"),
    heroBannerUrl: effectiveBanner,
    heroPosterUrl: defaultHero.posterUrl || "/storefront-hero.jpg",
    heroTitle: effectiveHeroTitle,
    heroSubtitle: effectiveHeroSubtitle,
    interestTag: payload.t || "",
    isExistingCustomer: Boolean(payload.a || payload.k || (lead && ["CONVERTED", "WON"].includes(String(lead.status || "").toUpperCase()))),
    whatsappBusinessNumber: waDigits || undefined,
    products,
    catalogProducts: fullCatalog.products,
    categories: fullCatalog.categories,
    categoryImages: fullCatalog.categoryImages,
    customer: {
      firstName,
      lastName,
      fullName: fullName || company || payload.e,
      company,
      email: payload.e,
      phone
    }
  };
};

const findCampaignByCodeOrId = async (codeOrId: string) => {
  if (!codeOrId || !sequelize.models.Campaign) return null;
  const clean = String(codeOrId).trim();
  const byId = await sequelize.models.Campaign.findByPk(clean).catch(() => null);
  if (byId) return byId;
  return await sequelize.models.Campaign.findOne({
    where: sequelize.where(sequelize.fn("LOWER", sequelize.col("code")), clean.toLowerCase())
  }).catch(() => null);
};

export const getPublicCampaignStorefront = async (codeOrId: string) => {
  const campaign = (await findCampaignByCodeOrId(codeOrId)) as any;
  if (!campaign) return null;

  const campaignId = String(campaign.id);
  const config = await getCampaignOfferConfig(campaignId);
  const offerState = evaluateCampaignOfferState(campaign);
  const effectiveExpired = offerState.isExpired || !config.enabled;

  const promotedMap = new Map<string, PromotedProductConfig>(
    config.featuredProducts.map((cfg) => [cfg.productId, cfg])
  );
  const products = effectiveExpired
    ? []
    : await loadPublicCatalogProducts(config.featuredProducts, { forceStandardPrices: false });
  const fullCatalog = await loadAllPublicCatalogItems(promotedMap, effectiveExpired);
  const waDigits = String(process.env.TWILIO_WHATSAPP_NUMBER || "").replace(/\D/g, "");
  const defaultHero = await getStorefrontDefaultHeroConfig();

  return {
    valid: true,
    isPreview: false,
    alreadyConfirmed: false,
    isExpired: effectiveExpired,
    expiredReason:
      offerState.expiredReason || (!config.enabled ? "This promotional offer has closed." : null),
    expiredBehavior: config.expiredBehavior || "catalog_fallback",
    expiredRedirectUrl: config.expiredRedirectUrl || null,
    endsAt: offerState.endsAt,
    campaignId,
    campaignName: String(campaign.name || "Special Offer"),
    campaignCode: String(campaign.code || ""),
    currency: String(campaign.currency || "SAR"),
    heroBannerUrl:
      config.overrideHeroBanner && config.heroBannerUrl
        ? config.heroBannerUrl
        : defaultHero.mediaUrl || null,
    heroPosterUrl: defaultHero.posterUrl || "/storefront-hero.jpg",
    heroTitle: config.heroTitle || String(campaign.name || "Exclusive Campaign Offer"),
    heroSubtitle:
      config.heroSubtitle ||
      (campaign.description ? String(campaign.description) : null),
    interestTag: String(campaign.name || ""),
    isExistingCustomer: false,
    whatsappBusinessNumber: waDigits || undefined,
    products,
    catalogProducts: fullCatalog.products,
    categories: fullCatalog.categories,
    categoryImages: fullCatalog.categoryImages,
    customer: {
      firstName: "",
      lastName: "",
      fullName: "",
      company: "",
      email: "",
      phone: ""
    }
  };
};

export const getPublicStorefrontCatalog = async () => {
  const fullCatalog = await loadAllPublicCatalogItems(undefined, true);
  const waDigits = String(process.env.TWILIO_WHATSAPP_NUMBER || "").replace(/\D/g, "");
  const defaultHero = await getStorefrontDefaultHeroConfig();
  return {
    brandName: process.env.COMPANY_NAME || "FACE",
    currency: process.env.DEFAULT_CURRENCY || "SAR",
    heroBannerUrl: defaultHero.mediaUrl || null,
    heroPosterUrl: defaultHero.posterUrl || "/storefront-hero.jpg",
    whatsappBusinessNumber: waDigits || undefined,
    categories: fullCatalog.categories,
    categoryImages: fullCatalog.categoryImages,
    products: fullCatalog.products
  };
};

export interface SelectedOfferItemInput {
  productId: string;
  quantity: number;
}

type ResolvedOfferLineItem = {
  productId: string;
  sku: string;
  name: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
};

const resolveSelectedCatalogLineItems = async (
  rawRequested: SelectedOfferItemInput[],
  configByProductId?: Map<string, PromotedProductConfig>,
  forceStandardPrices = false
): Promise<ResolvedOfferLineItem[]> => {
  const out: ResolvedOfferLineItem[] = [];
  if (!Array.isArray(rawRequested) || rawRequested.length === 0 || !sequelize.models.PriceBookEntry) {
    return out;
  }
  const requestedIds = rawRequested.map((i) => String(i?.productId || "").trim()).filter(Boolean);
  if (requestedIds.length === 0) return out;

  const dbEntries = (await sequelize.models.PriceBookEntry.findAll({
    where: { id: { [Op.in]: requestedIds } }
  }).catch(() => [])) as any[];
  const entryMap = new Map<string, any>();
  for (const e of dbEntries) {
    const plain = typeof e.toJSON === "function" ? e.toJSON() : e;
    if (plain.isActive === false) continue;
    entryMap.set(String(plain.id), plain);
  }
  const consolidatedQty = new Map<string, number>();
  for (const reqItem of rawRequested) {
    const pid = String(reqItem?.productId || "").trim();
    if (!pid || !entryMap.has(pid)) continue;
    const rawNum = Number(reqItem.quantity);
    const stepQty = Number.isFinite(rawNum) && rawNum >= 1 ? Math.floor(rawNum) : 1;
    consolidatedQty.set(pid, Math.min(10000, (consolidatedQty.get(pid) || 0) + stepQty));
  }
  for (const [pid, qty] of consolidatedQty.entries()) {
    const entry = entryMap.get(pid);
    if (!entry) continue;
    const cfg = configByProductId?.get(pid);
    // Server-side guard: never honor promoPrice unless actively promoted and unexpired
    const unitPrice =
      !forceStandardPrices && cfg?.promoPrice !== null && cfg?.promoPrice !== undefined
        ? Number(cfg.promoPrice)
        : Number(entry.unitPrice) || 0;
    out.push({
      productId: pid,
      sku: String(entry.sku || ""),
      name: String(entry.name || "Product"),
      quantity: qty,
      unitPrice,
      totalPrice: Number((qty * unitPrice).toFixed(2))
    });
  }
  return out;
};

const resolveCampaignChannelCode = (
  campaignChannel?: string | null,
  utmSource?: string | null,
  fallback = "EMAIL"
): string => {
  const mapToken = (raw?: string | null): string | null => {
    const low = String(raw || "").trim().toLowerCase();
    if (!low) return null;
    if (low.includes("instagram") || low === "ig") return "INSTAGRAM";
    if (low.includes("whatsapp") || low === "wa") return "WHATSAPP";
    if (low.includes("facebook") || low.includes("meta")) return "FACEBOOK";
    if (low.includes("google")) return "GOOGLE";
    if (low.includes("linkedin")) return "LINKEDIN";
    if (low.includes("email")) return "EMAIL";
    if (low.includes("website") || low.includes("web") || low.includes("catalog")) return "WEBSITE";
    return null;
  };

  const utmMatch = mapToken(utmSource);
  if (utmMatch) return utmMatch;
  if (String(utmSource || "").trim()) return "WEBSITE";

  const campMatch = mapToken(campaignChannel);
  if (campMatch) return campMatch;

  return fallback;
};

const persistPublicQuoteOutcome = async (params: {
  now: Date;
  lead: any;
  account: any;
  accountId?: string | null;
  campaignId?: string | null;
  campaignName: string;
  currencyCode: string;
  ownerId: string | null;
  displayName: string;
  companyLabel: string;
  email: string;
  phone?: string;
  topicLabel: string;
  preferredContact: string;
  notes: string;
  resolvedLineItems: ResolvedOfferLineItem[];
  sourceType: "CAMPAIGN_MESSAGE" | "PUBLIC_CATALOG";
  activityPrefix: string;
  adId?: string | null;
  adName?: string | null;
  sourceChannelOverride?: string | null;
}) => {
  const {
    now,
    lead,
    account,
    accountId,
    campaignId,
    campaignName,
    currencyCode,
    ownerId,
    displayName,
    companyLabel,
    email,
    phone,
    topicLabel,
    preferredContact,
    notes,
    resolvedLineItems,
    sourceType,
    activityPrefix,
    adId,
    adName,
    sourceChannelOverride
  } = params;

  const estimatedTotal = Number(
    resolvedLineItems.reduce((sum, item) => sum + item.totalPrice, 0).toFixed(2)
  );
  const itemizedSummary = resolvedLineItems.map((i) => `${i.quantity}x ${i.name}`).join(", ");
  const targetAccountId = account?.id || accountId || null;

  const resolveChannelFallback = () => {
    const ov = String(sourceChannelOverride || "").trim().toUpperCase();
    if (ov) return ov;
    return sourceType === "PUBLIC_CATALOG" ? "WEBSITE" : "EMAIL";
  };
  const resolvedSourceChannel = resolveChannelFallback();

  if (sequelize.models.Activity && (lead?.id || targetAccountId)) {
    await sequelize.models.Activity.create({
      id: crypto.randomUUID(),
      leadId: lead?.id || null,
      customerId: targetAccountId,
      type: "EMAIL_CLICKED",
      title: `${activityPrefix}: ${topicLabel.slice(0, 120)}`,
      notes: `${displayName} (${companyLabel}) requested quote/follow-up via ${
        sourceType === "PUBLIC_CATALOG" ? "public storefront catalog" : "campaign showcase"
      }. Preferred follow-up: ${preferredContact}.${
        itemizedSummary ? ` Items: ${itemizedSummary} (Est. Total: ${estimatedTotal}).` : ""
      }${notes ? ` Customer note: "${notes}"` : ""}`,
      direction: "inbound",
      isCompleted: true,
      createdById: ownerId
    } as any).catch(() => {});
  }

  let taskCreated = false;
  if (sequelize.models.Task) {
    const due = new Date(now.getTime() + 4 * 60 * 60 * 1000);
    await sequelize.models.Task.create({
      id: crypto.randomUUID(),
      title: `Offer Confirmed: ${companyLabel} — ${topicLabel}`.slice(0, 240),
      description: `${displayName} (${email}${phone ? ` / ${phone}` : ""}) submitted interest on "${campaignName}". Preferred channel: ${preferredContact}.${
        itemizedSummary ? `\nSelected Products: ${itemizedSummary}\nEstimated Total: ${estimatedTotal}` : ""
      }${notes ? `\nCustomer Note: ${notes}` : ""}`,
      priority: "High",
      dueDate: due,
      status: "Pending",
      ownerId,
      leadId: lead?.id || null,
      customerId: targetAccountId
    } as any)
      .then(() => {
        taskCreated = true;
      })
      .catch(() => {});
  }

  let dealCreated = false;
  let quoteCreated = false;
  let createdDealId: string | null = null;
  let quoteNumber: string | null = null;
  if (sequelize.models.Deal && (targetAccountId || lead?.id)) {
    let stageId: string | null = null;
    if (sequelize.models.PipelineStage) {
      const firstStage = (await sequelize.models.PipelineStage.findOne({
        order: [["order", "ASC"]]
      }).catch(() => null)) as any;
      if (firstStage?.id) stageId = String(firstStage.id);
    }
    const dealId = crypto.randomUUID();
    await sequelize.models.Deal.create({
      id: dealId,
      name: `${companyLabel} — ${topicLabel}`.slice(0, 240),
      amount: estimatedTotal,
      status: "OPEN",
      stageId,
      leadId: lead?.id || null,
      accountId: targetAccountId,
      customerId: targetAccountId,
      ownerId,
      originalOwnerId: ownerId,
      campaignId: campaignId || null,
      adId: adId || null,
      adName: adName || null,
      sourceType,
      sourceChannel: resolvedSourceChannel,
      sourceName: campaignName,
      currentActivity: itemizedSummary
        ? `Showcase Selected: ${itemizedSummary.slice(0, 180)}`
        : `1-Click Offer Confirmed (${topicLabel.slice(0, 180)})`,
      nextAction: `Contact ${displayName} via ${preferredContact}`,
      nextActionDue: new Date(now.getTime() + 24 * 60 * 60 * 1000)
    } as any)
      .then(() => {
        dealCreated = true;
        createdDealId = dealId;
      })
      .catch(() => {});
  }

  if (dealCreated && lead) {
    try {
      const currentStatus = String(lead.status || "").toUpperCase();
      if (currentStatus !== "WON" && currentStatus !== "CONVERTED") {
        lead.status = "CONVERTED";
      }
      if (!lead.company && companyLabel && companyLabel !== displayName) {
        lead.company = companyLabel;
      }
      if (!lead.phone && phone) {
        lead.phone = phone;
      }
      const reqSummary = itemizedSummary || topicLabel;
      if (!lead.body && reqSummary) {
        lead.body = `Storefront Quote (${campaignName}): ${reqSummary}${notes ? ` | Note: ${notes}` : ""}`;
      }
      if ((!lead.budgetRange || String(lead.budgetRange) === "0") && estimatedTotal > 0) {
        lead.budgetRange = String(estimatedTotal);
      }
      const existingQual =
        lead.qualificationData && typeof lead.qualificationData === "object"
          ? lead.qualificationData
          : {};
      lead.qualificationData = {
        ...existingQual,
        ...(reqSummary ? { requirement: reqSummary } : {}),
        ...(estimatedTotal > 0 ? { estimatedValue: estimatedTotal } : {}),
        ...(notes ? { notes } : {})
      };
      lead.lastInboundAt = now;
      if (typeof lead.save === "function") await lead.save().catch(() => {});
    } catch {}
  }

  if (
    resolvedLineItems.length > 0 &&
    createdDealId &&
    sequelize.models.Quote &&
    sequelize.models.QuoteLineItem
  ) {
    try {
      const quoteId = crypto.randomUUID();
      const generatedQuoteNumber = `Q-CMP-${Date.now().toString().slice(-6)}`;
      await sequelize.models.Quote.create({
        id: quoteId,
        dealId: createdDealId,
        quoteNumber: generatedQuoteNumber,
        status: "Draft",
        totalAmount: estimatedTotal,
        version: 1
      } as any);
      for (let idx = 0; idx < resolvedLineItems.length; idx++) {
        const li = resolvedLineItems[idx];
        await sequelize.models.QuoteLineItem.create({
          id: crypto.randomUUID(),
          quoteId,
          productId: li.productId,
          catalogItemId: li.productId,
          quantity: li.quantity,
          unitPrice: li.unitPrice,
          totalPrice: li.totalPrice,
          totalAmount: li.totalPrice,
          description: li.name,
          sortOrder: idx + 1
        } as any);
      }
      quoteCreated = true;
      quoteNumber = generatedQuoteNumber;
    } catch {}
  }

  if (sequelize.models.Notification && ownerId) {
    await sequelize.models.Notification.create({
      id: crypto.randomUUID(),
      userId: ownerId,
      type: "campaign_click",
      severity: "ACTION_REQUIRED",
      title: `🤝 Offer Confirmed: ${displayName} (${companyLabel})`,
      message: `${displayName} requested ${
        itemizedSummary ? `${itemizedSummary} (${currencyCode} ${estimatedTotal.toLocaleString()})` : `"${topicLabel}"`
      } via ${preferredContact}.${notes ? ` Note: "${notes}"` : ""} Follow up right away!`,
      link: targetAccountId ? `/accounts/${targetAccountId}` : lead?.id ? `/leads/${lead.id}` : "/opportunities",
      entityType: targetAccountId ? "Account" : lead?.id ? "Lead" : "Campaign",
      entityId: targetAccountId || lead?.id || campaignId || null,
      source: sourceType === "PUBLIC_CATALOG" ? "STOREFRONT" : "CAMPAIGN",
      isRead: false
    } as any).catch(() => {});
  }

  const receiptEmailSent = await sendCustomerQuoteReceiptEmail({
    toEmail: email,
    displayName,
    campaignName,
    quoteNumber,
    currencyCode,
    preferredContact,
    notes,
    resolvedLineItems,
    estimatedTotal
  });

  return {
    dealCreated,
    quoteCreated,
    quoteNumber,
    receiptEmailSent,
    taskCreated,
    estimatedTotal,
    selectedCount: resolvedLineItems.reduce((sum, i) => sum + i.quantity, 0)
  };
};

const sendCustomerQuoteReceiptEmail = async (params: {
  toEmail?: string | null;
  displayName: string;
  campaignName: string;
  quoteNumber: string | null;
  currencyCode: string;
  preferredContact: string;
  notes?: string;
  resolvedLineItems: ResolvedOfferLineItem[];
  estimatedTotal: number;
}): Promise<boolean> => {
  const to = String(params.toEmail || "").trim();
  if (!to || !to.includes("@")) return false;
  // Never fire real network email traffic when running unit tests with synthetic addresses
  if (process.env.NODE_ENV === "test") return true;

  try {
    const safeName = escapeHtml(params.displayName || "Valued Customer");
    const safeCampaign = escapeHtml(params.campaignName || "FACE Solutions");
    const safeRef = params.quoteNumber ? escapeHtml(params.quoteNumber) : null;
    const safeCurrency = escapeHtml(params.currencyCode || "SAR");
    const safeContact = escapeHtml(params.preferredContact || "phone");
    const rowsHtml = params.resolvedLineItems
      .map(
        (li) => `
          <tr>
            <td style="padding:10px 12px;border-bottom:1px solid #e5e7eb;font-size:13px;color:#111827;">
              <div style="font-weight:600;">${escapeHtml(li.name)}</div>
              ${li.sku ? `<div style="font-size:11px;color:#6b7280;">SKU: ${escapeHtml(li.sku)}</div>` : ""}
            </td>
            <td style="padding:10px 12px;border-bottom:1px solid #e5e7eb;font-size:13px;text-align:center;color:#111827;">${li.quantity}</td>
            <td style="padding:10px 12px;border-bottom:1px solid #e5e7eb;font-size:13px;text-align:right;color:#111827;">${safeCurrency} ${Number(li.unitPrice || 0).toLocaleString()}</td>
            <td style="padding:10px 12px;border-bottom:1px solid #e5e7eb;font-size:13px;text-align:right;font-weight:600;color:#111827;">${safeCurrency} ${Number(li.totalPrice || 0).toLocaleString()}</td>
          </tr>`
      )
      .join("");

    const bodyHtml = `
      <h2 style="margin:0 0 8px 0;color:#111827;font-size:20px;">We&apos;ve Received Your Quote Request</h2>
      <p style="margin:0 0 16px 0;color:#4b5563;font-size:14px;">
        Hi ${safeName}, thank you for submitting your request for <strong>${safeCampaign}</strong>.
        Our engineering &amp; sales team has received your inquiry and will follow up via <strong>${safeContact}</strong> within 4 business hours.
      </p>
      ${
        safeRef
          ? `<div style="display:inline-block;padding:8px 14px;background:#ecfdf5;border:1px solid #a7f3d0;border-radius:6px;color:#065f46;font-size:13px;font-weight:700;margin-bottom:18px;">Reference #: ${safeRef}</div>`
          : ""
      }
      ${
        params.resolvedLineItems.length > 0
          ? `<table style="width:100%;border-collapse:collapse;border:1px solid #e5e7eb;margin-bottom:16px;">
              <thead>
                <tr style="background:#f9fafb;">
                  <th style="padding:10px 12px;text-align:left;font-size:11px;text-transform:uppercase;letter-spacing:0.06em;color:#6b7280;border-bottom:1px solid #e5e7eb;">Item</th>
                  <th style="padding:10px 12px;text-align:center;font-size:11px;text-transform:uppercase;letter-spacing:0.06em;color:#6b7280;border-bottom:1px solid #e5e7eb;">Qty</th>
                  <th style="padding:10px 12px;text-align:right;font-size:11px;text-transform:uppercase;letter-spacing:0.06em;color:#6b7280;border-bottom:1px solid #e5e7eb;">Rate</th>
                  <th style="padding:10px 12px;text-align:right;font-size:11px;text-transform:uppercase;letter-spacing:0.06em;color:#6b7280;border-bottom:1px solid #e5e7eb;">Subtotal</th>
                </tr>
              </thead>
              <tbody>${rowsHtml}</tbody>
              <tfoot>
                <tr style="background:#f9fafb;">
                  <td colspan="3" style="padding:10px 12px;text-align:right;font-size:13px;font-weight:700;color:#111827;">Estimated Total</td>
                  <td style="padding:10px 12px;text-align:right;font-size:14px;font-weight:800;color:#065f46;">${safeCurrency} ${Number(params.estimatedTotal || 0).toLocaleString()}</td>
                </tr>
              </tfoot>
            </table>`
          : ""
      }
      ${
        params.notes
          ? `<p style="margin:0 0 12px 0;font-size:13px;color:#4b5563;"><strong>Your Notes:</strong> ${escapeHtml(params.notes)}</p>`
          : ""
      }
      <p style="margin:0;font-size:12px;color:#6b7280;">Final commercial quotation and site specifications will follow once reviewed by our sales engineer.</p>
    `;

    const subject = `Quote Request Received${params.quoteNumber ? ` (${params.quoteNumber})` : ""} — ${params.campaignName || "FACE Solutions"}`;
    const html = getBaseHtmlTemplate(bodyHtml);
    await sendEmail(to, subject, html);
    return true;
  } catch (err: any) {
    console.warn("[CampaignMessageService] Auto confirmation email skipped:", err?.message || err);
    return false;
  }
};

const findOrCreateFallbackLead = async (input: {
  email: string;
  firstName?: string;
  lastName?: string;
  company?: string;
  phone?: string;
  source: string;
  campaignId?: string | null;
}): Promise<any> => {
  if (!sequelize.models.Lead) return null;
  const emailClean = String(input.email || "").trim().toLowerCase();
  if (!emailClean) return null;
  let lead = await sequelize.models.Lead.findOne({ where: { email: emailClean } }).catch(() => null);
  if (!lead) {
    const first = String(input.firstName || emailClean.split("@")[0] || "Customer").trim().slice(0, 80);
    const last = String(input.lastName || "Inquiry").trim().slice(0, 80);
    lead = await sequelize.models.Lead.create({
      id: crypto.randomUUID(),
      firstName: first,
      lastName: last,
      email: emailClean,
      company: input.company ? String(input.company).trim() : null,
      phone: input.phone ? String(input.phone).trim() : null,
      status: "QUALIFIED",
      source: input.source,
      campaignId: input.campaignId || null,
      leadScore: 85,
      temperature: "Hot"
    } as any).catch(() => null);
  }
  return lead;
};

const resolveDefaultOwnerId = async (lead?: any, accountId?: string | null): Promise<string | null> => {
  let ownerId: string | null =
    (lead?.assignedToId ? String(lead.assignedToId) : null) ||
    (await resolveAccountOwnerId(accountId || undefined)) ||
    null;
  if (!ownerId && sequelize.models.User) {
    const fallbackManager = (await sequelize.models.User.findOne({
      where: { role: { [Op.in]: ["sales_manager", "admin", "manager"] } },
      order: [["createdAt", "ASC"]]
    }).catch(() => null)) as any;
    if (fallbackManager?.id) ownerId = String(fallbackManager.id);
  }
  return ownerId;
};

export const confirmPublicOfferInterest = async (
  token: string,
  options?: {
    notes?: string;
    preferredContact?: string;
    whatsappConsent?: boolean;
    selectedItems?: SelectedOfferItemInput[];
  }
) => {
  const payload = verifySignedOfferToken(token);
  if (!payload) {
    throw new Error("Invalid or expired offer link.");
  }

  if (payload.pr) {
    const previewQty = Array.isArray(options?.selectedItems)
      ? options.selectedItems.reduce((acc, i) => acc + Math.max(1, Number(i?.quantity) || 1), 0)
      : 0;
    return {
      success: true,
      isPreview: true,
      alreadyConfirmed: false,
      dealCreated: false,
      quoteCreated: false,
      taskCreated: false,
      estimatedTotal: 0,
      selectedCount: previewQty,
      message:
        previewQty > 0
          ? `Preview verified (${previewQty} unit(s) selected)! In live broadcasts, this creates a Deal, Draft Quote, Follow-up Task & rep alert automatically.`
          : "Preview verified! In live sends, this notifies your account manager and logs a follow-up automatically."
    };
  }

  const notes = String(options?.notes || "").trim();
  const preferredContact = String(options?.preferredContact || "phone").trim();
  const now = new Date();

  let campaign: any = null;
  let message: any = null;
  let account: any = null;
  let lead: any = null;

  if (payload.c && sequelize.models.Campaign) {
    campaign = await sequelize.models.Campaign.findByPk(payload.c).catch(() => null);
  }
  if (payload.m && sequelize.models.CampaignMessage) {
    message = await sequelize.models.CampaignMessage.findByPk(payload.m).catch(() => null);
  }
  if (payload.a && sequelize.models.Account) {
    account = await sequelize.models.Account.findByPk(payload.a).catch(() => null);
  }
  if (payload.l && sequelize.models.Lead) {
    lead = await sequelize.models.Lead.findByPk(payload.l).catch(() => null);
  }

  const offerState = evaluateCampaignOfferState(campaign);

  // If sent via Manual Emails / external list with no linked Lead or Account yet, find or create Lead so Deal & Quote work
  if (!lead && !account && !payload.a && payload.e) {
    lead = await findOrCreateFallbackLead({
      email: payload.e,
      firstName: payload.fn,
      lastName: payload.ln,
      company: payload.co,
      phone: payload.p,
      source: "Campaign Offer",
      campaignId: payload.c || null
    });
  }

  // Idempotency guard: avoid duplicate Deals/Quotes/Tasks on double clicks
  if (await hasExistingOfferConfirmEvent(payload.r, payload.c)) {
    return {
      success: true,
      alreadyConfirmed: true,
      dealCreated: false,
      quoteCreated: false,
      taskCreated: false,
      message: "Your interest is already confirmed! Our team will reach out shortly."
    };
  }

  const rawRequested = Array.isArray(options?.selectedItems) ? options.selectedItems : [];
  const promoConfigs = message
    ? extractFeaturedProductsFromMessage(message.bodyHtml, message.audienceFilter)
    : payload.fp || [];
  let effectiveConfigs = promoConfigs.length > 0 ? promoConfigs : payload.fp || [];
  if (effectiveConfigs.length === 0 && payload.c) {
    const campCfg = await getCampaignOfferConfig(payload.c);
    if (campCfg.enabled && campCfg.featuredProducts.length > 0) {
      effectiveConfigs = campCfg.featuredProducts;
    }
  }
  const configByProductId = new Map<string, PromotedProductConfig>(
    effectiveConfigs.map((c) => [c.productId, c])
  );
  const resolvedLineItems = await resolveSelectedCatalogLineItems(
    rawRequested,
    configByProductId,
    offerState.isExpired
  );
  const estimatedTotal = Number(
    resolvedLineItems.reduce((sum, item) => sum + item.totalPrice, 0).toFixed(2)
  );
  const itemizedSummary = resolvedLineItems.map((i) => `${i.quantity}x ${i.name}`).join(", ");

  // Mark recipient clicked if not yet stamped
  if (payload.r && sequelize.models.CampaignRecipient) {
    const rec = (await sequelize.models.CampaignRecipient.findByPk(payload.r).catch(() => null)) as any;
    if (rec) {
      if (!rec.openedAt) rec.openedAt = now;
      if (!rec.clickedAt) rec.clickedAt = now;
      await rec.save().catch(() => {});
    }
  }

  const ownerId = await resolveDefaultOwnerId(lead, payload.a);
  const campaignName = String(campaign?.name || payload.cn || "Campaign Offer");
  const topicLabel = itemizedSummary || payload.t || campaignName;
  const displayName =
    [lead?.firstName || payload.fn, lead?.lastName || payload.ln].filter(Boolean).join(" ").trim() ||
    account?.name ||
    payload.co ||
    payload.e;
  const companyLabel = String(account?.name || lead?.company || payload.co || displayName).trim();

  // Log AttributionEvent for idempotency & campaign ROI reporting
  await recordOfferConfirmEvent({
    leadId: lead?.id || null,
    campaignId: payload.c || null,
    campaignName,
    recipientId: payload.r || null,
    timestamp: now,
    metadataObj: {
      event: "EMAIL_OFFER_CONFIRMED",
      email: payload.e,
      accountId: payload.a || null,
      tag: payload.t || null,
      preferredContact,
      notes: notes || null,
      selectedItems: resolvedLineItems,
      estimatedTotal,
      expiredFallback: offerState.isExpired
    }
  });

  // Update Lead hot intent & optional WhatsApp consent
  if (lead) {
    lead.leadScore = Math.min(100, Math.max(Number(lead.leadScore) || 50, 85));
    if (!lead.temperatureOverride) lead.temperature = "Hot";
    if (options?.whatsappConsent === true) {
      lead.whatsappConsentStatus = "OPTED_IN";
      lead.whatsappConsentSource = "campaign_offer_confirm";
      lead.whatsappConsentAt = now;
    }
    if (typeof lead.save === "function") await lead.save().catch(() => {});
  }

  const outcome = await persistPublicQuoteOutcome({
    now,
    lead,
    account,
    accountId: payload.a || null,
    campaignId: payload.c || null,
    campaignName,
    currencyCode: String(campaign?.currency || process.env.DEFAULT_CURRENCY || "SAR"),
    ownerId,
    displayName,
    companyLabel,
    email: payload.e,
    phone: payload.p,
    topicLabel,
    preferredContact,
    notes,
    resolvedLineItems,
    sourceType: "CAMPAIGN_MESSAGE",
    activityPrefix: "Campaign Offer Confirmed",
    sourceChannelOverride: resolveCampaignChannelCode(campaign?.channel, null, "EMAIL")
  });

  return {
    success: true,
    alreadyConfirmed: false,
    dealCreated: outcome.dealCreated,
    quoteCreated: outcome.quoteCreated,
    quoteNumber: outcome.quoteNumber,
    receiptEmailSent: outcome.receiptEmailSent,
    taskCreated: outcome.taskCreated,
    estimatedTotal: outcome.estimatedTotal,
    selectedCount: outcome.selectedCount,
    message:
      resolvedLineItems.length > 0
        ? "Thank you! Your selected items have been sent to your FACE representative to finalize your quote."
        : "Interest confirmed! Your dedicated FACE representative has been notified."
  };
};

export const submitPublicCatalogQuote = async (
  input: {
    firstName?: string;
    lastName?: string;
    fullName?: string;
    email: string;
    company?: string;
    phone?: string;
    notes?: string;
    preferredContact?: string;
    utmSource?: string;
    utmMedium?: string;
    utmContent?: string;
    selectedItems?: SelectedOfferItemInput[];
  },
  campaignContext?: {
    campaign: any;
    config: CampaignOfferConfig;
  }
) => {
  const emailClean = String(input?.email || "").trim().toLowerCase();
  if (!emailClean || !emailClean.includes("@")) {
    throw new Error("Please enter a valid work email address.");
  }
  const rawRequested = Array.isArray(input?.selectedItems) ? input.selectedItems : [];

  const camp = campaignContext?.campaign || null;
  const offerState = evaluateCampaignOfferState(camp);
  const campaignExpired = camp ? offerState.isExpired || !campaignContext?.config?.enabled : true;
  const configByProductId = campaignContext?.config?.featuredProducts?.length
    ? new Map<string, PromotedProductConfig>(
        campaignContext.config.featuredProducts.map((c) => [c.productId, c])
      )
    : undefined;

  const resolvedLineItems = await resolveSelectedCatalogLineItems(
    rawRequested,
    configByProductId,
    campaignExpired
  );
  if (resolvedLineItems.length === 0) {
    throw new Error("Please select at least one product before requesting a quote.");
  }

  const nameTokens = String(input?.fullName || "").trim().split(/\s+/).filter(Boolean);
  const firstName = String(input?.firstName || nameTokens[0] || emailClean.split("@")[0] || "Customer").trim();
  const explicitLastName = String(input?.lastName || nameTokens.slice(1).join(" ")).trim();
  const lastName = explicitLastName || "Inquiry";
  const company = String(input?.company || "").trim();
  const phone = String(input?.phone || "").trim();
  const notes = String(input?.notes || "").trim();
  const preferredContact = String(input?.preferredContact || "phone").trim();
  const now = new Date();

  const lead = await findOrCreateFallbackLead({
    email: emailClean,
    firstName,
    lastName,
    company,
    phone,
    source: camp ? "Campaign Storefront" : "Public Catalog",
    campaignId: camp ? String(camp.id) : null
  });
  if (lead) {
    lead.leadScore = Math.min(100, Math.max(Number(lead.leadScore) || 50, 80));
    if (!lead.temperatureOverride) lead.temperature = "Hot";
    if (typeof lead.save === "function") await lead.save().catch(() => {});
  }

  let resolvedAdId: string | null = null;
  const cleanUtmSource = String(input?.utmSource || "").trim();
  const cleanUtmMedium = String(input?.utmMedium || "").trim();
  const cleanUtmContent = String(input?.utmContent || "").trim();
  const resolvedSourceChannel = resolveCampaignChannelCode(
    camp?.channel,
    cleanUtmSource,
    camp ? "EMAIL" : "WEBSITE"
  );

  if (camp || cleanUtmSource || cleanUtmContent) {
    try {
      const resolvedTouch = await resolveCampaignAndAd({
        campaignId: camp ? String(camp.id) : undefined,
        campaignCode: camp?.code ? String(camp.code) : undefined,
        utmCampaign: camp?.code ? String(camp.code) : undefined,
        utmSource: cleanUtmSource || undefined,
        utmMedium: cleanUtmMedium || undefined,
        utmContent: cleanUtmContent || undefined
      });
      resolvedAdId = resolvedTouch?.adId || null;
      if (lead?.id) {
        await recordLeadTouch({
          leadId: String(lead.id),
          channel: resolvedSourceChannel,
          source: camp ? "Campaign Storefront" : "Public Catalog",
          sourceType: "CAMPAIGN_STOREFRONT",
          campaignId: camp ? String(camp.id) : undefined,
          campaignCode: camp?.code ? String(camp.code) : undefined,
          adId: resolvedAdId || undefined,
          adName: cleanUtmContent || undefined,
          utmSource: cleanUtmSource || undefined,
          utmMedium: cleanUtmMedium || undefined,
          utmCampaign: camp?.code ? String(camp.code) : undefined,
          utmContent: cleanUtmContent || undefined
        });
      }
    } catch {}
  }

  const ownerId = await resolveDefaultOwnerId(lead, null);
  const itemizedSummary = resolvedLineItems.map((i) => `${i.quantity}x ${i.name}`).join(", ");
  const displayName = [firstName, explicitLastName].filter(Boolean).join(" ").trim() || emailClean;
  const companyLabel = company || displayName;

  const outcome = await persistPublicQuoteOutcome({
    now,
    lead,
    account: null,
    accountId: null,
    campaignId: camp ? String(camp.id) : null,
    campaignName: camp ? String(camp.name || "Campaign Storefront") : "Public Storefront Catalog",
    currencyCode: camp?.currency ? String(camp.currency) : process.env.DEFAULT_CURRENCY || "SAR",
    ownerId,
    displayName,
    companyLabel,
    email: emailClean,
    phone,
    topicLabel: itemizedSummary,
    preferredContact,
    notes,
    resolvedLineItems,
    sourceType: camp ? "CAMPAIGN_MESSAGE" : "PUBLIC_CATALOG",
    activityPrefix: camp ? "Campaign Storefront Quote" : "Storefront Quote Request",
    adId: resolvedAdId,
    adName: cleanUtmContent || null,
    sourceChannelOverride: resolvedSourceChannel
  });

  return {
    success: true,
    alreadyConfirmed: false,
    dealCreated: outcome.dealCreated,
    quoteCreated: outcome.quoteCreated,
    quoteNumber: outcome.quoteNumber,
    receiptEmailSent: outcome.receiptEmailSent,
    taskCreated: outcome.taskCreated,
    estimatedTotal: outcome.estimatedTotal,
    selectedCount: outcome.selectedCount,
    message: "Thank you! Your selected items have been submitted and a quote request is now open with our sales team."
  };
};

export const submitPublicCampaignStorefrontQuote = async (
  codeOrId: string,
  input: Parameters<typeof submitPublicCatalogQuote>[0]
) => {
  const campaign = (await findCampaignByCodeOrId(codeOrId)) as any;
  if (!campaign) {
    throw new Error("Campaign storefront not found.");
  }
  const config = await getCampaignOfferConfig(String(campaign.id));
  return submitPublicCatalogQuote(input, { campaign, config });
};

export const getMessageStats = async (messageId: string) => {
  const recipients = (await sequelize.models.CampaignRecipient.findAll({
    where: { campaignMessageId: messageId }
  })) as any[];

  let queued = 0;
  let sent = 0;
  let failed = 0;
  let skipped = 0;
  let opened = 0;
  let clicked = 0;
  let unsubscribed = 0;
  let delivered = 0;
  let read = 0;

  for (const r of recipients) {
    if (r.status === "QUEUED" || r.status === "SENDING") queued++;
    if (r.status === "SENT") sent++;
    if (r.status === "FAILED") failed++;
    if (r.status === "SKIPPED") skipped++;
    if (r.openedAt) opened++;
    if (r.clickedAt) clicked++;
    if (r.unsubscribedAt) unsubscribed++;
    if (r.deliveredAt) delivered++;
    if (r.readAt) read++;
  }

  const total = recipients.length;
  const openRatePct = sent > 0 ? Number(((opened / sent) * 100).toFixed(1)) : 0;
  const clickRatePct = sent > 0 ? Number(((clicked / sent) * 100).toFixed(1)) : 0;
  const deliveryRatePct = sent > 0 ? Number(((delivered / sent) * 100).toFixed(1)) : 0;
  const readRatePct = sent > 0 ? Number(((read / sent) * 100).toFixed(1)) : 0;

  return {
    total,
    queued,
    sent,
    failed,
    skipped,
    opened,
    clicked,
    unsubscribed,
    delivered,
    read,
    openRatePct,
    clickRatePct,
    deliveryRatePct,
    readRatePct
  };
};

export const executeMessageSend = async (
  campaignId: string,
  messageId: string,
  options?: {
    confirm?: boolean;
    isAlreadyClaimed?: boolean;
    baseUrlOverride?: string;
    frontendUrlOverride?: string;
  }
) => {
  // CHECK 1: Require explicit confirm
  if (options?.confirm !== true) {
    throw new Error("Explicit confirmation (confirm: true) is required to send campaign messages");
  }

  const message = (await sequelize.models.CampaignMessage.findOne({
    where: { id: messageId, campaignId }
  })) as any;

  if (!message) {
    throw new Error("Message not found");
  }

  // Strict check: only DRAFT or SCHEDULED
  if (message.status !== "DRAFT" && message.status !== "SCHEDULED") {
    throw new Error(`Only messages in DRAFT or SCHEDULED status can be sent (current: ${message.status})`);
  }

  const campaign = (await sequelize.models.Campaign.findByPk(campaignId)) as any;
  if (!campaign) {
    throw new Error("Campaign not found");
  }

  const channel = (message.channel || "EMAIL").toUpperCase();
  const parsedFilter = parseAudienceFilterObject(message.audienceFilter);
  const runtimeUrls = parsedFilter._runtimeUrls;

  if (channel === "WHATSAPP") {
    if (!message.templateSid) {
      throw new Error("WhatsApp campaign messages require an approved templateSid");
    }

    const waConfig = getCampaignWhatsAppConfig();
    const audience = await computeWhatsAppAudience(campaignId, message.audienceFilter);

    // CHECK 2: Cap enforcement
    if (audience.eligibleLeads.length > waConfig.maxRecipients) {
      throw new Error(
        `Eligible audience (${audience.eligibleLeads.length}) exceeds maximum allowable recipients (${waConfig.maxRecipients})`
      );
    }

    if (audience.eligibleLeads.length === 0) {
      throw new Error("No eligible recipients found for this message");
    }

    // Clear any existing recipient records for this message before re-populating
    await sequelize.models.CampaignRecipient.destroy({
      where: { campaignMessageId: messageId }
    });

    const recipientsData = audience.eligibleLeads.map((lead: any) => ({
      id: crypto.randomUUID(),
      campaignMessageId: messageId,
      leadId: lead.id || null,
      email: lead.email || null,
      phone: normalizePhone(lead.phone),
      status: "QUEUED",
      createdAt: new Date()
    }));

    await sequelize.models.CampaignRecipient.bulkCreate(recipientsData);

    message.status = "SENDING";
    await message.save();

    setImmediate(async () => {
      try {
        await processAsyncWhatsAppDelivery(campaignId, messageId, campaign.name, {
          frontendUrlOverride: options?.frontendUrlOverride
        });
      } catch (err) {
        console.error("[CampaignMessageService] Error during async WhatsApp delivery:", err);
      }
    });

    return {
      recipientCount: audience.eligibleLeads.length,
      status: "SENDING"
    };
  }

  // Channel: EMAIL
  const config = getCampaignMessageConfig();

  // Fresh send: compute audience
  const audience = await computeAudience(campaignId, message.audienceFilter);

  // CHECK 2: Cap enforcement
  if (audience.eligibleLeads.length > config.maxRecipients) {
    throw new Error(
      `Eligible audience (${audience.eligibleLeads.length}) exceeds maximum allowable recipients (${config.maxRecipients})`
    );
  }

  if (audience.eligibleLeads.length === 0) {
    throw new Error("No eligible recipients found for this message");
  }

  // Clear any existing recipient records for this message before re-populating
  await sequelize.models.CampaignRecipient.destroy({
    where: { campaignMessageId: messageId }
  });

  // Create recipients in bulk with status QUEUED
  const recipientsData = audience.eligibleLeads.map((lead: any) => ({
    id: crypto.randomUUID(),
    campaignMessageId: messageId,
    leadId: lead.id || null,
    email: lead.email,
    status: "QUEUED",
    createdAt: new Date()
  }));

  await sequelize.models.CampaignRecipient.bulkCreate(recipientsData);

  message.status = "SENDING";
  await message.save();

  // Trigger non-blocking async delivery loop
  setImmediate(async () => {
    try {
      await processAsyncDelivery(campaignId, messageId, campaign.name, {
        baseUrlOverride: options?.baseUrlOverride,
        frontendUrlOverride: options?.frontendUrlOverride
      });
    } catch (err) {
      console.error("[CampaignMessageService] Error during async delivery:", err);
    }
  });

  return {
    recipientCount: audience.eligibleLeads.length,
    status: "SENDING"
  };
};

/**
 * Executes a previously claimed message (status SENDING).
 * Called by the scheduler after an atomic claim (SCHEDULED -> SENDING),
 * skipping the DRAFT/SCHEDULED validation while retaining audience computation, cap enforcement, and delivery.
 */
export const runClaimedMessage = async (
  campaignId: string,
  messageId: string
) => {
  const message = (await sequelize.models.CampaignMessage.findOne({
    where: { id: messageId, campaignId }
  })) as any;

  if (!message) {
    throw new Error("Message not found");
  }

  const campaign = (await sequelize.models.Campaign.findByPk(campaignId)) as any;
  if (!campaign) {
    throw new Error("Campaign not found");
  }

  const channel = (message.channel || "EMAIL").toUpperCase();
  const parsedFilter = parseAudienceFilterObject(message.audienceFilter);
  const runtimeUrls = parsedFilter._runtimeUrls;

  if (channel === "WHATSAPP") {
    if (!message.templateSid) {
      throw new Error("WhatsApp campaign messages require an approved templateSid");
    }

    const waConfig = getCampaignWhatsAppConfig();
    const audience = await computeWhatsAppAudience(campaignId, message.audienceFilter);

    if (audience.eligibleLeads.length > waConfig.maxRecipients) {
      throw new Error(
        `Eligible audience (${audience.eligibleLeads.length}) exceeds maximum allowable recipients (${waConfig.maxRecipients})`
      );
    }

    if (audience.eligibleLeads.length === 0) {
      throw new Error("No eligible recipients found for this message");
    }

    await sequelize.models.CampaignRecipient.destroy({
      where: { campaignMessageId: messageId }
    });

    const recipientsData = audience.eligibleLeads.map((lead: any) => ({
      id: crypto.randomUUID(),
      campaignMessageId: messageId,
      leadId: lead.id || null,
      email: lead.email || null,
      phone: normalizePhone(lead.phone),
      status: "QUEUED",
      createdAt: new Date()
    }));

    await sequelize.models.CampaignRecipient.bulkCreate(recipientsData);

    message.status = "SENDING";
    await message.save();

    await processAsyncWhatsAppDelivery(campaignId, messageId, campaign.name, {
      frontendUrlOverride: runtimeUrls?.frontendUrl
    });

    return {
      recipientCount: audience.eligibleLeads.length,
      status: "SENDING"
    };
  }

  // EMAIL
  const config = getCampaignMessageConfig();

  // Fresh send: compute audience at send time
  const audience = await computeAudience(campaignId, message.audienceFilter);

  if (audience.eligibleLeads.length > config.maxRecipients) {
    throw new Error(
      `Eligible audience (${audience.eligibleLeads.length}) exceeds maximum allowable recipients (${config.maxRecipients})`
    );
  }

  if (audience.eligibleLeads.length === 0) {
    throw new Error("No eligible recipients found for this message");
  }

  // Clear any existing recipient records for this message before re-populating
  await sequelize.models.CampaignRecipient.destroy({
    where: { campaignMessageId: messageId }
  });

  // Create recipients in bulk with status QUEUED
  const recipientsData = audience.eligibleLeads.map((lead: any) => ({
    id: crypto.randomUUID(),
    campaignMessageId: messageId,
    leadId: lead.id || null,
    email: lead.email,
    status: "QUEUED",
    createdAt: new Date()
  }));

  await sequelize.models.CampaignRecipient.bulkCreate(recipientsData);

  message.status = "SENDING";
  await message.save();

  // Process delivery
  await processAsyncDelivery(campaignId, messageId, campaign.name, {
    baseUrlOverride: runtimeUrls?.baseUrl,
    frontendUrlOverride: runtimeUrls?.frontendUrl
  });

  return {
    recipientCount: audience.eligibleLeads.length,
    status: "SENDING"
  };
};

export const resumeMessageSend = async (
  campaignId: string,
  messageId: string,
  options?: {
    confirm?: boolean;
    retryFailed?: boolean;
    baseUrlOverride?: string;
    frontendUrlOverride?: string;
  }
) => {
  if (options?.confirm !== true) {
    throw new Error("Explicit confirmation (confirm: true) is required to resume campaign messages");
  }

  const message = (await sequelize.models.CampaignMessage.findOne({
    where: { id: messageId, campaignId }
  })) as any;

  if (!message) {
    throw new Error("Message not found");
  }

  // Strict check: only PAUSED, PARTIAL, FAILED — or SENT when explicitly retrying failed rows
  const canRetryFailedOnSent = message.status === "SENT" && options?.retryFailed === true;
  if (
    message.status !== "PAUSED" &&
    message.status !== "PARTIAL" &&
    message.status !== "FAILED" &&
    !canRetryFailedOnSent
  ) {
    throw new Error(`Only messages in PAUSED, PARTIAL, or FAILED status can be resumed (current: ${message.status})`);
  }

  const campaign = (await sequelize.models.Campaign.findByPk(campaignId)) as any;
  if (!campaign) {
    throw new Error("Campaign not found");
  }

  // Reset any transient 'SENDING' recipients back to 'QUEUED'
  await sequelize.models.CampaignRecipient.update(
    { status: "QUEUED" },
    { where: { campaignMessageId: messageId, status: "SENDING" } }
  );

  // Optionally retry explicitly failed recipients when requested
  if (options?.retryFailed === true) {
    await sequelize.models.CampaignRecipient.update(
      { status: "QUEUED", error: null },
      { where: { campaignMessageId: messageId, status: "FAILED" } }
    );
  }

  // Resume NEVER creates new recipient rows; only counts remaining QUEUED rows
  const remainingCount = await sequelize.models.CampaignRecipient.count({
    where: { campaignMessageId: messageId, status: "QUEUED" }
  });

  if (remainingCount === 0) {
    message.status = "SENT";
    message.sentAt = new Date();
    await message.save();
    return { recipientCount: 0, status: "SENT" };
  }

  message.status = "SENDING";
  await message.save();

  const channel = (message.channel || "EMAIL").toUpperCase();
  const parsedFilter = parseAudienceFilterObject(message.audienceFilter);
  const runtimeUrls = parsedFilter._runtimeUrls;
  const effectiveFrontendUrl = options?.frontendUrlOverride || runtimeUrls?.frontendUrl;
  const effectiveBaseUrl = options?.baseUrlOverride || runtimeUrls?.baseUrl;

  setImmediate(async () => {
    try {
      if (channel === "WHATSAPP") {
        await processAsyncWhatsAppDelivery(campaignId, messageId, campaign.name, {
          frontendUrlOverride: effectiveFrontendUrl
        });
      } else {
        await processAsyncDelivery(campaignId, messageId, campaign.name, {
          baseUrlOverride: effectiveBaseUrl,
          frontendUrlOverride: effectiveFrontendUrl
        });
      }
    } catch (err) {
      console.error("[CampaignMessageService] Error during async delivery resume:", err);
    }
  });

  return {
    recipientCount: remainingCount,
    status: "SENDING"
  };
};

export const processAsyncDelivery = async (
  campaignId: string,
  messageId: string,
  campaignName: string,
  deliveryOptions?: { baseUrlOverride?: string; frontendUrlOverride?: string }
) => {
  const config = await getEffectiveEmailMessageConfig();
  const allowlist = (process.env.CAMPAIGN_EMAIL_TEST_ALLOWLIST || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  const message = (await sequelize.models.CampaignMessage.findByPk(messageId)) as any;
  if (!message) return;
  const manualNamesMap = parseAudienceFilterObject(message.audienceFilter).manualNames || {};

  let campaignRecord: any = null;
  try {
    if (typeof sequelize.models.Campaign?.findByPk === "function") {
      campaignRecord = await sequelize.models.Campaign.findByPk(campaignId);
    }
  } catch {}
  const campaignCode = String(campaignRecord?.code || "").trim() || undefined;
  const storefrontUrl = buildCampaignStorefrontPublicUrl(
    campaignCode || campaignId,
    deliveryOptions?.frontendUrlOverride
  );

  // Query only pending QUEUED recipients
  const pendingRecipients = (await sequelize.models.CampaignRecipient.findAll({
    where: { campaignMessageId: messageId, status: "QUEUED" },
    order: [["createdAt", "ASC"]]
  })) as any[];

  if (pendingRecipients.length === 0) {
    message.status = "SENT";
    message.sentAt = new Date();
    await message.save();
    return;
  }

  // Fetch lead information
  const leadIds = pendingRecipients.map((r) => r.leadId).filter(Boolean);
  const leads = await sequelize.models.Lead.findAll({
    where: { id: { [Op.in]: leadIds } }
  });
  const leadMap = new Map<string, any>();
  for (const l of leads) {
    leadMap.set((l as any).id, l);
  }

  const BATCH_SIZE = 20;
  for (let i = 0; i < pendingRecipients.length; i += BATCH_SIZE) {
    // Check if message was cancelled or paused
    const currentMsg = (await sequelize.models.CampaignMessage.findByPk(messageId)) as any;
    if (currentMsg && (currentMsg.status === "CANCELLED" || currentMsg.status === "PAUSED")) {
      console.log(`[CampaignMessageService] Message ${messageId} was ${currentMsg.status.toLowerCase()} during delivery`);
      break;
    }

    const batch = pendingRecipients.slice(i, i + BATCH_SIZE);

    await Promise.all(
      batch.map(async (recipient) => {
        // DOUBLE-SENDING PREVENTION: Claim row atomically from QUEUED -> SENDING
        const [claimedRows] = await sequelize.models.CampaignRecipient.update(
          { status: "SENDING" },
          { where: { id: recipient.id, status: "QUEUED" } }
        );

        if (claimedRows === 0) {
          // Already claimed or sent by another process
          return;
        }

        // Re-check at delivery time: reload lead from DB immediately before sending
        let lead = recipient.leadId
          ? ((await sequelize.models.Lead.findByPk(recipient.leadId)) as any)
          : null;

        if (recipient.leadId) {
          // CRM Lead recipient: skip if deleted, opted out, or globally suppressed
          const leadEmailLower = String(lead?.email || recipient.email || "").trim().toLowerCase();
          const suppressedRow =
            leadEmailLower && sequelize.models.EmailSuppression
              ? await Promise.resolve(
                  sequelize.models.EmailSuppression.findOne({ where: { email: leadEmailLower } })
                ).catch(() => null)
              : null;
          if (!lead || lead.optedOutEmail || suppressedRow) {
            recipient.status = "SKIPPED";
            recipient.skipReason = "unsubscribed";
            await recipient.save();
            return;
          }
        } else {
          // Existing Customer (Contact / Account) or Manual/CSV email recipient
          const manualEmail = (recipient.email || "").trim();
          const manualEmailLower = manualEmail.toLowerCase();
          const [optedOutMatch, suppressedRow] = await Promise.all([
            manualEmail
              ? sequelize.models.Lead.findOne({
                  where: { email: manualEmail, optedOutEmail: true }
                }).catch(() => null)
              : null,
            manualEmailLower && sequelize.models.EmailSuppression
              ? sequelize.models.EmailSuppression.findOne({
                  where: { email: manualEmailLower }
                }).catch(() => null)
              : null
          ]);
          if (optedOutMatch || suppressedRow) {
            recipient.status = "SKIPPED";
            recipient.skipReason = "unsubscribed";
            await recipient.save();
            return;
          }

          // Enrich personalization from Contact / Account so {{firstName}} & {{company}} populate cleanly for CX
          let firstName = "";
          let lastName = "";
          let company = "";
          let phone = "";
          if (manualEmail && sequelize.models.Contact) {
            const contact = (await sequelize.models.Contact.findOne({
              where: { email: manualEmail }
            }).catch(() => null)) as any;
            if (contact) {
              firstName = contact.firstName || "";
              lastName = contact.lastName || "";
              phone = contact.phone || contact.whatsappNumber || "";
              if (contact.accountId && sequelize.models.Account) {
                const acc = (await sequelize.models.Account.findByPk(contact.accountId).catch(() => null)) as any;
                if (acc?.name) company = acc.name;
              }
            }
          }
          if ((!company || !firstName) && manualEmail && sequelize.models.Account) {
            const acc = (await sequelize.models.Account.findOne({
              where: { email: manualEmail }
            }).catch(() => null)) as any;
            if (acc) {
              if (!company) company = acc.name || "";
              if (!phone) phone = acc.phone || "";
              if (!firstName && acc.primaryContactName) {
                const parts = String(acc.primaryContactName).trim().split(/\s+/);
                firstName = parts[0] || "";
                lastName = parts.slice(1).join(" ") || "";
              }
            }
          }

          if (!firstName && (manualNamesMap[manualEmailLower] || manualNamesMap[manualEmail])) {
            const parsedName = splitDisplayName(manualNamesMap[manualEmailLower] || manualNamesMap[manualEmail]);
            firstName = parsedName.firstName;
            if (!lastName) lastName = parsedName.lastName;
          }

          lead = { id: null, email: manualEmail, firstName, lastName, company, phone };
        }

        const email = (recipient.email || lead.email || "").trim();
        if (!isValidEmail(email)) {
          recipient.status = "SKIPPED";
          recipient.skipReason = "invalid email";
          await recipient.save();
          return;
        }

        const emailLower = email.toLowerCase();
        // Check test allowlist
        if (allowlist.length > 0 && !allowlist.includes(emailLower)) {
          recipient.status = "SKIPPED";
          recipient.skipReason = "not in test allowlist";
          await recipient.save();
          return;
        }

        const renderedHtml = renderEmailForLead(message.bodyHtml, lead, campaignName, recipient.id, {
          baseUrlOverride: deliveryOptions?.baseUrlOverride,
          frontendUrlOverride: deliveryOptions?.frontendUrlOverride,
          campaignCode,
          storefrontUrl
        });
        const renderedSubject = renderEmailSubjectForLead(
          message.subject,
          lead,
          campaignName,
          MAX_SUBJECT_LENGTH,
          { campaignCode }
        );

        if (config.dryRun) {
          // Logging ONLY when dry run is active
          console.log(`[CAMPAIGN EMAIL DRY RUN] Rendered email for ${recipient.email} (Subject: "${renderedSubject}"):\n${renderedHtml}`);
          recipient.status = "SENT";
          recipient.sentAt = new Date();
          recipient.skipReason = "dry run (not delivered)";
          await recipient.save();
          return;
        }

        try {
          const rawBaseUrl =
            deliveryOptions?.baseUrlOverride ||
            process.env.BASE_URL ||
            process.env.RENDER_EXTERNAL_URL ||
            "http://localhost:5506";
          const baseUrl = rawBaseUrl.replace(/\/+$/, "");
          const unsubscribeUrl = buildCampaignUnsubscribeUrl(baseUrl, lead);
          const headers: Record<string, string> | undefined = unsubscribeUrl && !unsubscribeUrl.endsWith("/preview")
            ? {
                "List-Unsubscribe": `<${unsubscribeUrl}>`,
                "List-Unsubscribe-Post": "List-Unsubscribe=One-Click"
              }
            : undefined;
          const attachments = getCampaignEmailLogoAttachments(renderedHtml);
          const sendResult = await sendEmail(
            recipient.email,
            renderedSubject,
            renderedHtml,
            undefined,
            headers,
            attachments
          );
          recipient.status = "SENT";
          recipient.sentAt = new Date();
          if (sendResult && (sendResult as any).id) {
            recipient.providerMessageId = String((sendResult as any).id).slice(0, 255);
          }
          await recipient.save();
        } catch (err: any) {
          recipient.status = "FAILED";
          recipient.error = err.message || "Send failed";
          await recipient.save();
        }
      })
    );

    if (i + BATCH_SIZE < pendingRecipients.length) {
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }

  // Update final status if not cancelled (preserving PARTIAL/FAILED when failures exist)
  await finalizeBroadcastDeliveryStatus(messageId);
};

export const processAsyncWhatsAppDelivery = async (
  campaignId: string,
  messageId: string,
  campaignName: string,
  deliveryOptions?: { frontendUrlOverride?: string }
) => {
  const config = getCampaignWhatsAppConfig();

  const message = (await sequelize.models.CampaignMessage.findByPk(messageId)) as any;
  if (!message) return;
  const manualNamesMap = parseAudienceFilterObject(message.audienceFilter).manualNames || {};

  const pendingRecipients = (await sequelize.models.CampaignRecipient.findAll({
    where: { campaignMessageId: messageId, status: "QUEUED" },
    order: [["createdAt", "ASC"]]
  })) as any[];

  if (pendingRecipients.length === 0) {
    message.status = "SENT";
    message.sentAt = new Date();
    await message.save();
    return;
  }

  let campaignRecord: any = null;
  try {
    if (typeof sequelize.models.Campaign?.findByPk === "function") {
      campaignRecord = await sequelize.models.Campaign.findByPk(campaignId);
    }
  } catch {}
  const storefrontUrl = buildCampaignStorefrontPublicUrl(
    campaignRecord?.code || campaignId,
    deliveryOptions?.frontendUrlOverride
  );

  const batchSize = config.batchSize || 10;
  const batchDelayMs = config.batchDelayMs || 3000;

  for (let i = 0; i < pendingRecipients.length; i += batchSize) {
    // Check if message was cancelled or paused
    const currentMsg = (await sequelize.models.CampaignMessage.findByPk(messageId)) as any;
    if (currentMsg && (currentMsg.status === "CANCELLED" || currentMsg.status === "PAUSED")) {
      console.log(`[CampaignMessageService] WhatsApp message ${messageId} was ${currentMsg.status.toLowerCase()} during delivery`);
      break;
    }

    const batch = pendingRecipients.slice(i, i + batchSize);

    await Promise.all(
      batch.map(async (recipient) => {
        // DOUBLE-SENDING PREVENTION: Claim row atomically from QUEUED -> SENDING
        const [claimedRows] = await sequelize.models.CampaignRecipient.update(
          { status: "SENDING" },
          { where: { id: recipient.id, status: "QUEUED" } }
        );

        if (claimedRows === 0) {
          // Already claimed or sent by another process
          return;
        }

        // Re-check at delivery time: reload lead from DB immediately before sending (if linked)
        let lead = recipient.leadId
          ? ((await sequelize.models.Lead.findByPk(recipient.leadId)) as any)
          : null;

        if (recipient.leadId && !lead) {
          recipient.status = "SKIPPED";
          recipient.skipReason = "lead not found";
          await recipient.save();
          return;
        }

        if (lead) {
          // RE-CHECK CONSENT AND OPT-OUT
          if (lead.whatsappConsentStatus !== "OPTED_IN" || lead.optedOutWhatsapp === true) {
            recipient.status = "SKIPPED";
            recipient.skipReason = lead.optedOutWhatsapp ? "opted out" : "no WhatsApp consent";
            await recipient.save();
            return;
          }
        } else {
          // Customer / manual WhatsApp recipient without Lead row: check opt-out by phone & enrich from Contact/Account
          const manualPhone = String(recipient.phone || "").trim();
          const digits = normalizePhone(manualPhone);
          const optedOutLead =
            digits && sequelize.models.Lead
              ? await sequelize.models.Lead.findOne({
                  where: {
                    phone: { [Op.like]: `%${digits.slice(-9)}` },
                    optedOutWhatsapp: true
                  }
                }).catch(() => null)
              : null;
          if (optedOutLead) {
            recipient.status = "SKIPPED";
            recipient.skipReason = "opted out";
            await recipient.save();
            return;
          }
          let firstName = "";
          let lastName = "";
          let company = "";
          if (digits && sequelize.models.Contact) {
            const c = (await sequelize.models.Contact.findOne({
              where: {
                [Op.or]: [
                  { phone: { [Op.like]: `%${digits.slice(-9)}` } },
                  { whatsappNumber: { [Op.like]: `%${digits.slice(-9)}` } }
                ]
              }
            }).catch(() => null)) as any;
            if (c) {
              firstName = c.firstName || "";
              lastName = c.lastName || "";
              if (c.accountId && sequelize.models.Account) {
                const acc = (await sequelize.models.Account.findByPk(c.accountId).catch(() => null)) as any;
                if (acc?.name) company = acc.name;
              }
            }
          }
          if (!firstName && (manualNamesMap[digits] || manualNamesMap[`+${digits}`])) {
            const parsedName = splitDisplayName(manualNamesMap[digits] || manualNamesMap[`+${digits}`]);
            firstName = parsedName.firstName;
            if (!lastName) lastName = parsedName.lastName;
          }
          lead = { id: null, phone: manualPhone, firstName, lastName, company };
        }

        const phone = normalizePhone(recipient.phone || lead.phone || "");
        if (!isValidPhone(phone)) {
          recipient.status = "SKIPPED";
          recipient.skipReason = "invalid phone";
          await recipient.save();
          return;
        }

        // Check test allowlist
        if (config.allowlist.length > 0 && !config.allowlist.includes(phone)) {
          recipient.status = "SKIPPED";
          recipient.skipReason = "not in test allowlist";
          await recipient.save();
          return;
        }

        const renderedVars = renderWhatsAppTemplateVariables(
          message.templateVariables,
          lead,
          campaignName,
          storefrontUrl,
          campaignRecord?.code || campaignId
        );

        if (config.dryRun) {
          // Logging ONLY when dry run is active, masking phone for safety
          const masked = maskPhone(phone);
          console.log(`[CAMPAIGN WHATSAPP DRY RUN] Rendered template variables for recipient ${recipient.id} (phone: ${masked}):`, JSON.stringify(renderedVars));
          recipient.status = "SENT";
          recipient.sentAt = new Date();
          recipient.skipReason = "dry run (not delivered)";
          await recipient.save();
          return;
        }

        // Absolute safety guard: ensure no real send if dryRun is true
        if (config.dryRun) {
          throw new Error("SAFETY VIOLATION: sendWhatsAppTemplateMessage attempted while dryRun is true");
        }

        try {
          const apiResult = await sendWhatsAppTemplateMessage(
            phone,
            message.templateSid,
            renderedVars
          );
          recipient.status = "SENT";
          recipient.sentAt = new Date();
          recipient.providerMessageId = apiResult.sid || apiResult.messages?.[0]?.id || null;
          await recipient.save();
        } catch (err: any) {
          recipient.status = "FAILED";
          recipient.error = err.message || "WhatsApp send failed";
          await recipient.save();
        }
      })
    );

    if (i + batchSize < pendingRecipients.length) {
      await new Promise((resolve) => setTimeout(resolve, batchDelayMs));
    }
  }

  // Update final status if not cancelled (preserving PARTIAL/FAILED when failures exist)
  await finalizeBroadcastDeliveryStatus(messageId);
};

/**
 * Computes final broadcast message status from its CampaignRecipient rows.
 * Marks PARTIAL whenever SENT and FAILED (or remaining QUEUED/SENDING) rows exist,
 * and FAILED when every attempted recipient failed (`sent === 0 && failed > 0`).
 */
export const finalizeBroadcastDeliveryStatus = async (messageId: string) => {
  const finalMsg = (await sequelize.models.CampaignMessage.findByPk(messageId)) as any;
  if (!finalMsg || finalMsg.status !== "SENDING") {
    return finalMsg;
  }

  const [remainingUnsent, sentCount, failedCount] = await Promise.all([
    sequelize.models.CampaignRecipient.count({
      where: {
        campaignMessageId: messageId,
        status: { [Op.in]: ["QUEUED", "SENDING"] }
      }
    }),
    sequelize.models.CampaignRecipient.count({
      where: {
        campaignMessageId: messageId,
        status: "SENT"
      }
    }),
    sequelize.models.CampaignRecipient.count({
      where: {
        campaignMessageId: messageId,
        status: "FAILED"
      }
    })
  ]);

  if (remainingUnsent > 0) {
    finalMsg.status = "PARTIAL";
  } else if (failedCount > 0 && sentCount === 0) {
    finalMsg.status = "FAILED";
  } else if (failedCount > 0 && sentCount > 0) {
    finalMsg.status = "PARTIAL";
  } else {
    finalMsg.status = "SENT";
  }
  finalMsg.sentAt = new Date();
  await finalMsg.save();
  return finalMsg;
};

/**
 * Startup Recovery for Stuck Campaign Sends
 * Finds messages stuck in SENDING status on server restart,
 * resets in-flight SENDING recipients back to QUEUED,
 * and sets message status to PARTIAL so it can be cleanly resumed.
 */
export const recoverStuckCampaignSends = async () => {
  try {
    if (!sequelize.models.CampaignMessage || !sequelize.models.CampaignRecipient) return;

    const stuckMessages = (await sequelize.models.CampaignMessage.findAll({
      where: { status: "SENDING" }
    })) as any[];

    if (stuckMessages.length === 0) return;

    console.log(`[CampaignMessageService] Recovering ${stuckMessages.length} stuck campaign send(s)...`);

    for (const msg of stuckMessages) {
      // Reset any recipients stuck in intermediate 'SENDING' back to 'QUEUED'
      await sequelize.models.CampaignRecipient.update(
        { status: "QUEUED" },
        { where: { campaignMessageId: msg.id, status: "SENDING" } }
      );

      // Check if any recipients are QUEUED
      const queuedCount = await sequelize.models.CampaignRecipient.count({
        where: { campaignMessageId: msg.id, status: "QUEUED" }
      });

      const sentCount = await sequelize.models.CampaignRecipient.count({
        where: { campaignMessageId: msg.id, status: "SENT" }
      });

      if (queuedCount === 0 && sentCount > 0) {
        msg.status = "SENT";
      } else {
        msg.status = "PARTIAL";
      }
      await msg.save();
    }
    console.log("[CampaignMessageService] Stuck campaign send recovery complete.");
  } catch (err) {
    console.error("[CampaignMessageService] Error recovering stuck campaign sends:", err);
  }
};

export const pauseMessage = async (campaignId: string, messageId: string) => {
  const message = (await sequelize.models.CampaignMessage.findOne({
    where: { id: messageId, campaignId }
  })) as any;

  if (!message) {
    throw new Error("Message not found");
  }

  if (message.status !== "SENDING") {
    throw new Error(`Only actively SENDING messages can be paused (current: ${message.status})`);
  }

  message.status = "PAUSED";
  await message.save();

  // Reset any in-flight SENDING rows not yet dispatched back to QUEUED so resume picks them up
  await sequelize.models.CampaignRecipient.update(
    { status: "QUEUED" },
    { where: { campaignMessageId: messageId, status: "SENDING" } }
  );

  return message;
};

export const cancelMessage = async (campaignId: string, messageId: string) => {
  const message = (await sequelize.models.CampaignMessage.findOne({
    where: { id: messageId, campaignId }
  })) as any;

  if (!message) {
    throw new Error("Message not found");
  }

  if (message.status === "SENT") {
    throw new Error("Cannot cancel a message that has already been sent");
  }

  message.status = "CANCELLED";
  await message.save();

  // Mark any QUEUED or SENDING recipients as SKIPPED
  await sequelize.models.CampaignRecipient.update(
    { status: "SKIPPED", skipReason: "Message cancelled" },
    { where: { campaignMessageId: messageId, status: { [Op.in]: ["QUEUED", "SENDING"] } } }
  );

  return message;
};

export const unscheduleMessage = async (campaignId: string, messageId: string) => {
  const message = (await sequelize.models.CampaignMessage.findOne({
    where: { id: messageId, campaignId }
  })) as any;

  if (!message) {
    throw new Error("Message not found in this campaign");
  }

  if (message.status !== "SCHEDULED") {
    throw new Error(`Only SCHEDULED messages can be unscheduled (current: ${message.status})`);
  }

  message.status = "DRAFT";
  message.scheduledAt = null;
  await message.save();

  const stats = await getMessageStats(message.id);
  return {
    ...message.toJSON(),
    stats
  };
};

