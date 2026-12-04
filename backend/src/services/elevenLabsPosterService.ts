import crypto from "crypto";
import sharp from "sharp";
import { getFileStorage } from "./fileStorage";

export type PosterStylePreset =
  | "dark_promo"
  | "clean_corporate"
  | "festival_sale"
  | "product_showcase";

export type PosterAspectRatio = "3:4" | "1:1" | "16:9" | "4:5";

const ELEVENLABS_API_BASE = "https://api.elevenlabs.io/v1/flows/image";
const DEFAULT_ELEVENLABS_MODEL_ID = "gemini-3-pro-image";
const DEFAULT_GEMINI_IMAGE_MODELS = [
  "gemini-2.5-flash-image",
  "gemini-2.0-flash-exp-image-generation"
];
const ALLOWED_ASPECT_RATIOS = new Set<PosterAspectRatio>(["3:4", "1:1", "16:9", "4:5"]);

const STYLE_DIRECTIVES: Record<PosterStylePreset, string> = {
  dark_promo:
    "High-impact dark luxury promotional email poster on deep charcoal/black background, dramatic studio lighting, bold clean sans-serif headline typography, vibrant red and gold highlights, crisp contrast, mobile-friendly vertical layout.",
  clean_corporate:
    "Clean modern B2B corporate promotional poster on crisp light studio background, subtle navy blue and emerald green brand accents, sharp professional typography, balanced whitespace, executive aesthetic.",
  festival_sale:
    "Festive celebratory sale promotional poster, rich glowing gradients, bold eye-catching offer typography, high-energy commercial graphic design, clean legible hierarchy.",
  product_showcase:
    "Commercial studio product showcase poster, hero product centered with crisp rim lighting, sleek modern advertising layout, minimal uncluttered headline typography."
};

export const buildPosterPrompt = (
  userPrompt: string,
  style: PosterStylePreset = "dark_promo",
  brandName: string = "FACE"
): string => {
  const cleanPrompt = String(userPrompt || "").trim();
  const styleGuide = STYLE_DIRECTIVES[style] || STYLE_DIRECTIVES.dark_promo;
  const cleanBrand = String(brandName || "FACE").trim();
  return [
    `Create a polished commercial marketing email poster for brand "${cleanBrand}".`,
    `Campaign brief: ${cleanPrompt}.`,
    styleGuide,
    "Ensure all text is spelled accurately, large, centered, and easy to read on a mobile phone screen. Do not include watermarks, UI chrome, or browser borders."
  ].join(" ");
};

const mimeToExt = (mime: string): string => {
  const lower = String(mime || "").toLowerCase();
  if (lower.includes("jpeg") || lower.includes("jpg")) return "jpg";
  if (lower.includes("webp")) return "webp";
  if (lower.includes("gif")) return "gif";
  return "png";
};

export interface GenerateElevenLabsPosterInput {
  prompt: string;
  style?: PosterStylePreset;
  aspectRatio?: PosterAspectRatio;
  brandName?: string;
  modelId?: string;
}

export interface GenerateElevenLabsPosterResult {
  filename: string;
  relativeUrl: string;
  sourceUrl: string;
  modelId: string;
  generationId: string;
  contentType: string;
  size: number;
}

export const generateElevenLabsPoster = async (
  input: GenerateElevenLabsPosterInput
): Promise<GenerateElevenLabsPosterResult> => {
  const apiKey = (process.env.ELEVENLABS_API_KEY || "").trim().replace(/^["']|["']$/g, "");
  if (!apiKey) {
    throw new Error(
      "ELEVENLABS_API_KEY is not configured. Add your ElevenLabs API key to backend/.env (and Render Environment) to generate posters."
    );
  }

  const rawPrompt = String(input.prompt || "").trim();
  if (!rawPrompt || rawPrompt.length < 3) {
    throw new Error("Please enter a short description for your poster.");
  }

  const style: PosterStylePreset = input.style || "dark_promo";
  const aspectRatio: PosterAspectRatio = ALLOWED_ASPECT_RATIOS.has(input.aspectRatio as PosterAspectRatio)
    ? (input.aspectRatio as PosterAspectRatio)
    : "3:4";
  const modelId =
    (input.modelId || process.env.ELEVENLABS_IMAGE_MODEL || DEFAULT_ELEVENLABS_MODEL_ID).trim() ||
    DEFAULT_ELEVENLABS_MODEL_ID;

  const enhancedPrompt = buildPosterPrompt(rawPrompt, style, input.brandName || "FACE");

  // 1. Submit async image generation job to ElevenLabs Flows Image API
  const createRes = await fetch(ELEVENLABS_API_BASE, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "xi-api-key": apiKey
    },
    body: JSON.stringify({
      model_id: modelId,
      prompt: enhancedPrompt,
      aspect_ratio: aspectRatio
    })
  });

  if (!createRes.ok) {
    let detail = `ElevenLabs API error (${createRes.status})`;
    try {
      const errJson: any = await createRes.json();
      detail =
        errJson?.detail?.message ||
        (typeof errJson?.detail === "string" ? errJson.detail : "") ||
        errJson?.message ||
        errJson?.error ||
        detail;
    } catch {
      const txt = await createRes.text().catch(() => "");
      if (txt) detail = `${detail}: ${txt.slice(0, 200)}`;
    }
    throw new Error(detail);
  }

  const created: any = await createRes.json();
  const generationId: string = created?.id;
  if (!generationId) {
    throw new Error("ElevenLabs did not return a generation ID.");
  }

  // 2. Poll until completed or failed (every 2s, up to 60s)
  let finalData: any = created;
  const MAX_POLLS = 30;
  for (let attempt = 0; attempt < MAX_POLLS; attempt++) {
    const status = String(finalData?.status || "").toLowerCase();
    if (status === "completed" && finalData?.content_url) {
      break;
    }
    if (status === "failed" || status === "error") {
      throw new Error(finalData?.error || "ElevenLabs poster generation failed. Please try a different prompt.");
    }

    await new Promise((resolve) => setTimeout(resolve, 2000));

    const pollRes = await fetch(`${ELEVENLABS_API_BASE}/${encodeURIComponent(generationId)}`, {
      method: "GET",
      headers: { "xi-api-key": apiKey }
    });
    if (!pollRes.ok) {
      throw new Error(`Failed to check ElevenLabs generation status (${pollRes.status})`);
    }
    finalData = await pollRes.json();
  }

  const finalStatus = String(finalData?.status || "").toLowerCase();
  const contentUrl = String(finalData?.content_url || "").trim();
  if (finalStatus !== "completed" || !contentUrl) {
    throw new Error("Poster generation timed out. Please try again.");
  }

  // 3. Download generated image and persist in CRM campaign-assets storage so URL never expires
  const contentType = String(finalData?.content_mime_type || "image/png");
  const imgRes = await fetch(contentUrl);
  if (!imgRes.ok) {
    throw new Error(`Generated poster could not be downloaded (${imgRes.status})`);
  }
  const arrayBuf = await imgRes.arrayBuffer();
  const buffer = Buffer.from(arrayBuf);
  const ext = mimeToExt(imgRes.headers.get("content-type") || contentType);
  const filename = `${crypto.randomUUID()}.${ext}`;
  const storageKey = `campaign-assets/${filename}`;

  const storage = getFileStorage();
  await storage.putObject(storageKey, buffer, { contentType });

  return {
    filename,
    relativeUrl: `/api/v1/campaign-assets/${filename}`,
    sourceUrl: contentUrl,
    modelId,
    generationId,
    contentType,
    size: buffer.length
  };
};

export const generateGeminiPoster = async (
  input: GenerateElevenLabsPosterInput
): Promise<GenerateElevenLabsPosterResult> => {
  const apiKey = (process.env.GEMINI_API_KEY || "").trim().replace(/^["']|["']$/g, "");
  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY is not configured. Add your Google Gemini API key to backend/.env to generate posters."
    );
  }

  const rawPrompt = String(input.prompt || "").trim();
  if (!rawPrompt || rawPrompt.length < 3) {
    throw new Error("Please enter a short description for your poster.");
  }

  const style: PosterStylePreset = input.style || "dark_promo";
  const aspectRatio: PosterAspectRatio = ALLOWED_ASPECT_RATIOS.has(input.aspectRatio as PosterAspectRatio)
    ? (input.aspectRatio as PosterAspectRatio)
    : "3:4";
  const enhancedPrompt = buildPosterPrompt(rawPrompt, style, input.brandName || "FACE");

  const configuredModel = (input.modelId || process.env.GEMINI_IMAGE_MODEL || "").trim();
  const modelsToTry = configuredModel
    ? [configuredModel, ...DEFAULT_GEMINI_IMAGE_MODELS.filter((m) => m !== configuredModel)]
    : DEFAULT_GEMINI_IMAGE_MODELS;

  let lastError = "Gemini image generation failed.";

  for (const modelId of modelsToTry) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelId)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const bodyPayload: any = {
      contents: [{ parts: [{ text: `${enhancedPrompt} Aspect ratio: ${aspectRatio}.` }] }],
      generationConfig: {
        responseModalities: ["TEXT", "IMAGE"]
      }
    };

    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(bodyPayload)
    });

    if (!res.ok) {
      let detail = `Gemini API error (${res.status})`;
      try {
        const errJson: any = await res.json();
        detail = errJson?.error?.message || detail;
      } catch {}
      lastError = detail;
      // If model not found (404), try next candidate model
      if (res.status === 404) {
        continue;
      }
      throw new Error(detail);
    }

    const data: any = await res.json();
    const parts = data?.candidates?.[0]?.content?.parts || [];
    const imagePart = parts.find((p: any) => p?.inlineData?.data || p?.inline_data?.data);
    const inline = imagePart?.inlineData || imagePart?.inline_data;

    if (!inline?.data) {
      lastError = "Gemini did not return an image for this prompt. Try describing the visual scene more clearly.";
      continue;
    }

    const contentType = String(inline.mimeType || inline.mime_type || "image/png");
    const buffer = Buffer.from(inline.data, "base64");
    const ext = mimeToExt(contentType);
    const filename = `${crypto.randomUUID()}.${ext}`;
    const storageKey = `campaign-assets/${filename}`;

    const storage = getFileStorage();
    await storage.putObject(storageKey, buffer, { contentType });

    return {
      filename,
      relativeUrl: `/api/v1/campaign-assets/${filename}`,
      sourceUrl: "",
      modelId,
      generationId: `gemini-${filename.slice(0, 8)}`,
      contentType,
      size: buffer.length
    };
  }

  throw new Error(lastError);
};

export const generateCloudflareFluxPoster = async (
  input: GenerateElevenLabsPosterInput
): Promise<GenerateElevenLabsPosterResult> => {
  const accountId = (process.env.CLOUDFLARE_ACCOUNT_ID || "").trim();
  const apiToken = (process.env.CLOUDFLARE_API_TOKEN || "").trim();
  if (!accountId || !apiToken) {
    throw new Error("CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN are not configured.");
  }

  const style: PosterStylePreset = input.style || "dark_promo";
  const enhancedPrompt = buildPosterPrompt(input.prompt, style, input.brandName || "FACE");
  const modelId = "@cf/black-forest-labs/flux-1-schnell";
  const url = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${modelId}`;

  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ prompt: enhancedPrompt, num_steps: 4 })
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Cloudflare Workers AI error (${res.status}): ${errText.slice(0, 180)}`);
  }

  const data: any = await res.json();
  const b64 = data?.result?.image;
  if (!b64) {
    throw new Error("Cloudflare Workers AI did not return an image.");
  }

  const buffer = Buffer.from(b64, "base64");
  const filename = `${crypto.randomUUID()}.jpg`;
  const storageKey = `campaign-assets/${filename}`;
  const storage = getFileStorage();
  await storage.putObject(storageKey, buffer, { contentType: "image/jpeg" });

  return {
    filename,
    relativeUrl: `/api/v1/campaign-assets/${filename}`,
    sourceUrl: "",
    modelId,
    generationId: `cf-${filename.slice(0, 8)}`,
    contentType: "image/jpeg",
    size: buffer.length
  };
};

interface GraphicPosterCopy {
  eyebrow: string;
  headlineLine1: string;
  headlineLine2: string;
  badgeText: string;
  subheadline: string;
  ctaText: string;
}

const escapeXml = (str: string): string =>
  String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

const synthesizePosterCopy = async (
  rawPrompt: string,
  brandName: string
): Promise<GraphicPosterCopy> => {
  const cleanPrompt = String(rawPrompt || "").trim();
  const apiKey = (process.env.GEMINI_API_KEY || "").trim().replace(/^["']|["']$/g, "");

  if (apiKey) {
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: `Turn this marketing poster request for brand "${brandName}" into punchy short poster copy. Return ONLY valid JSON with keys: eyebrow (max 28 chars, uppercase), headlineLine1 (max 16 chars, uppercase), headlineLine2 (max 16 chars, uppercase), badgeText (max 22 chars, uppercase), subheadline (max 56 chars), ctaText (max 20 chars, uppercase). Request: "${cleanPrompt}"`
                }
              ]
            }
          ],
          generationConfig: { responseMimeType: "application/json", temperature: 0.7 }
        })
      });
      if (res.ok) {
        const json: any = await res.json();
        const text = json?.candidates?.[0]?.content?.parts?.[0]?.text || "";
        const parsed = JSON.parse(text);
        if (parsed && (parsed.headlineLine1 || parsed.subheadline)) {
          return {
            eyebrow: String(parsed.eyebrow || `${brandName} EXCLUSIVE OFFER`).toUpperCase().slice(0, 32),
            headlineLine1: String(parsed.headlineLine1 || "SPECIAL").toUpperCase().slice(0, 18),
            headlineLine2: String(parsed.headlineLine2 || "OFFER").toUpperCase().slice(0, 18),
            badgeText: String(parsed.badgeText || "LIMITED TIME").toUpperCase().slice(0, 26),
            subheadline: String(parsed.subheadline || cleanPrompt).slice(0, 64),
            ctaText: String(parsed.ctaText || "EXPLORE NOW").toUpperCase().slice(0, 22)
          };
        }
      }
    } catch {
      // Fall back to deterministic copy extraction below
    }
  }

  // Deterministic smart fallback if AI text is unavailable
  const words = cleanPrompt.replace(/[^\w\s%₹$€£&!-]/g, " ").split(/\s+/).filter(Boolean);
  const line1 = words.slice(0, 2).join(" ").toUpperCase().slice(0, 16) || "EXCLUSIVE";
  const line2 = words.slice(2, 4).join(" ").toUpperCase().slice(0, 16) || "OFFER";
  const pctMatch = cleanPrompt.match(/(\d+\s*%\s*off|flat\s*\d+%|save\s*\d+%)/i);

  return {
    eyebrow: `${brandName.toUpperCase()} SPECIAL CAMPAIGN`,
    headlineLine1: line1,
    headlineLine2: line2,
    badgeText: pctMatch ? pctMatch[0].toUpperCase() : "LIMITED TIME OFFER",
    subheadline: cleanPrompt.slice(0, 62),
    ctaText: "TAP TO EXPLORE"
  };
};

const GRAPHIC_PALETTES: Record<
  PosterStylePreset,
  {
    bg1: string;
    bg2: string;
    glow1: string;
    glow2: string;
    eyebrow: string;
    headline1: string;
    headline2: string;
    badgeBg: string;
    badgeText: string;
    subtext: string;
    ctaBg: string;
    ctaText: string;
    border: string;
  }
> = {
  dark_promo: {
    bg1: "#07090e",
    bg2: "#160a10",
    glow1: "#ef4444",
    glow2: "#f59e0b",
    eyebrow: "#f87171",
    headline1: "#ffffff",
    headline2: "#ef4444",
    badgeBg: "#f59e0b",
    badgeText: "#111827",
    subtext: "#e2e8f0",
    ctaBg: "#ef4444",
    ctaText: "#ffffff",
    border: "#334155"
  },
  clean_corporate: {
    bg1: "#0f172a",
    bg2: "#1e3a8a",
    glow1: "#3b82f6",
    glow2: "#10b981",
    eyebrow: "#6ee7b7",
    headline1: "#ffffff",
    headline2: "#93c5fd",
    badgeBg: "#10b981",
    badgeText: "#ffffff",
    subtext: "#e2e8f0",
    ctaBg: "#ffffff",
    ctaText: "#0f172a",
    border: "#334155"
  },
  festival_sale: {
    bg1: "#1f0a24",
    bg2: "#4c0519",
    glow1: "#f59e0b",
    glow2: "#ec4899",
    eyebrow: "#fde047",
    headline1: "#ffffff",
    headline2: "#fbbf24",
    badgeBg: "#ec4899",
    badgeText: "#ffffff",
    subtext: "#fce7f3",
    ctaBg: "#fbbf24",
    ctaText: "#111827",
    border: "#831843"
  },
  product_showcase: {
    bg1: "#042f2e",
    bg2: "#0f172a",
    glow1: "#10b981",
    glow2: "#06b6d4",
    eyebrow: "#5eead4",
    headline1: "#ffffff",
    headline2: "#34d399",
    badgeBg: "#059669",
    badgeText: "#ffffff",
    subtext: "#d1fae5",
    ctaBg: "#10b981",
    ctaText: "#022c22",
    border: "#115e59"
  }
};

export const generateInstantGraphicPoster = async (
  input: GenerateElevenLabsPosterInput
): Promise<GenerateElevenLabsPosterResult> => {
  const style: PosterStylePreset = input.style || "dark_promo";
  const aspectRatio: PosterAspectRatio = ALLOWED_ASPECT_RATIOS.has(input.aspectRatio as PosterAspectRatio)
    ? (input.aspectRatio as PosterAspectRatio)
    : "3:4";
  const brandName = String(input.brandName || "FACE").trim() || "FACE";
  const copy = await synthesizePosterCopy(input.prompt, brandName);
  const p = GRAPHIC_PALETTES[style] || GRAPHIC_PALETTES.dark_promo;

  const dims =
    aspectRatio === "16:9"
      ? { w: 1200, h: 675 }
      : aspectRatio === "1:1"
      ? { w: 1000, h: 1000 }
      : { w: 900, h: 1200 };

  const cx = dims.w / 2;
  const isWide = aspectRatio === "16:9";
  const yEyebrow = isWide ? 115 : Math.round(dims.h * 0.16);
  const yLine1 = isWide ? 245 : Math.round(dims.h * 0.34);
  const yLine2 = isWide ? 355 : Math.round(dims.h * 0.46);
  const yBadge = isWide ? 415 : Math.round(dims.h * 0.56);
  const ySub = isWide ? 515 : Math.round(dims.h * 0.70);
  const yCta = isWide ? 565 : Math.round(dims.h * 0.79);

  // Split subheadline into 2 balanced lines if long
  const subWords = copy.subheadline.split(/\s+/);
  let sub1 = copy.subheadline;
  let sub2 = "";
  if (copy.subheadline.length > 34 && subWords.length > 3) {
    const mid = Math.ceil(subWords.length / 2);
    sub1 = subWords.slice(0, mid).join(" ");
    sub2 = subWords.slice(mid).join(" ");
  }

  const h1Size = isWide ? 96 : copy.headlineLine1.length > 11 ? 82 : 108;
  const h2Size = isWide ? 96 : copy.headlineLine2.length > 11 ? 82 : 108;

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${dims.w}" height="${dims.h}" viewBox="0 0 ${dims.w} ${dims.h}">
  <defs>
    <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${p.bg1}" />
      <stop offset="100%" stop-color="${p.bg2}" />
    </linearGradient>
    <radialGradient id="spot1" cx="50%" cy="32%" r="55%">
      <stop offset="0%" stop-color="${p.glow1}" stop-opacity="0.34" />
      <stop offset="100%" stop-color="${p.glow1}" stop-opacity="0" />
    </radialGradient>
    <radialGradient id="spot2" cx="80%" cy="85%" r="48%">
      <stop offset="0%" stop-color="${p.glow2}" stop-opacity="0.22" />
      <stop offset="100%" stop-color="${p.glow2}" stop-opacity="0" />
    </radialGradient>
  </defs>

  <rect width="${dims.w}" height="${dims.h}" fill="url(#bgGrad)" />
  <rect width="${dims.w}" height="${dims.h}" fill="url(#spot1)" />
  <rect width="${dims.w}" height="${dims.h}" fill="url(#spot2)" />

  <!-- Subtle architectural frame -->
  <rect x="36" y="36" width="${dims.w - 72}" height="${dims.h - 72}" rx="28" fill="none" stroke="${p.border}" stroke-opacity="0.45" stroke-width="2" />

  <!-- Eyebrow -->
  <text x="${cx}" y="${yEyebrow}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="24" font-weight="800" letter-spacing="5" fill="${p.eyebrow}">
    ${escapeXml(copy.eyebrow)}
  </text>

  <!-- Main Stacked Headline -->
  <text x="${cx}" y="${yLine1}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="${h1Size}" font-weight="900" letter-spacing="2" fill="${p.headline1}">
    ${escapeXml(copy.headlineLine1)}
  </text>
  <text x="${cx}" y="${yLine2}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="${h2Size}" font-weight="900" letter-spacing="2" fill="${p.headline2}">
    ${escapeXml(copy.headlineLine2)}
  </text>

  <!-- Offer Pill Badge -->
  <rect x="${cx - 220}" y="${yBadge}" width="440" height="58" rx="29" fill="${p.badgeBg}" />
  <text x="${cx}" y="${yBadge + 38}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="26" font-weight="900" letter-spacing="3" fill="${p.badgeText}">
    ${escapeXml(copy.badgeText)}
  </text>

  <!-- Subheadline -->
  <text x="${cx}" y="${ySub}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="30" font-weight="600" fill="${p.subtext}">
    ${escapeXml(sub1)}
  </text>
  ${
    sub2
      ? `<text x="${cx}" y="${ySub + 40}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="30" font-weight="600" fill="${p.subtext}">${escapeXml(sub2)}</text>`
      : ""
  }

  <!-- CTA Button Visual inside Poster -->
  <rect x="${cx - 190}" y="${yCta}" width="380" height="68" rx="14" fill="${p.ctaBg}" />
  <text x="${cx}" y="${yCta + 43}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="24" font-weight="800" letter-spacing="2" fill="${p.ctaText}">
    ${escapeXml(copy.ctaText)}
  </text>
</svg>`;

  const buffer = await sharp(Buffer.from(svg)).png({ compressionLevel: 8 }).toBuffer();
  const filename = `${crypto.randomUUID()}.png`;
  const storageKey = `campaign-assets/${filename}`;
  const storage = getFileStorage();
  await storage.putObject(storageKey, buffer, { contentType: "image/png" });

  return {
    filename,
    relativeUrl: `/api/v1/campaign-assets/${filename}`,
    sourceUrl: "",
    modelId: "nexus-ai-poster-studio",
    generationId: `studio-${filename.slice(0, 8)}`,
    contentType: "image/png",
    size: buffer.length
  };
};

export const generateAiCampaignPoster = async (
  input: GenerateElevenLabsPosterInput & { provider?: "gemini" | "elevenlabs" | "cloudflare" | "studio" | "auto" }
): Promise<GenerateElevenLabsPosterResult> => {
  const provider = input.provider || "auto";
  if (provider === "elevenlabs") {
    return generateElevenLabsPoster(input);
  }
  if (provider === "cloudflare") {
    return generateCloudflareFluxPoster(input);
  }
  if (provider === "studio") {
    return generateInstantGraphicPoster(input);
  }
  if (provider === "gemini") {
    return generateGeminiPoster(input);
  }

  // AUTO MODE (zero friction, never breaks):
  // 1. Free Cloudflare Workers AI FLUX if configured (~170 free/day, no credit card)
  if ((process.env.CLOUDFLARE_ACCOUNT_ID || "").trim() && (process.env.CLOUDFLARE_API_TOKEN || "").trim()) {
    try {
      return await generateCloudflareFluxPoster(input);
    } catch (err: any) {
      console.warn("[AiPoster] Cloudflare FLUX fallback:", err?.message || err);
    }
  }

  // 2. Paid Gemini Image if billing is enabled (silently falls through on free-tier quota=0)
  if ((process.env.GEMINI_API_KEY || "").trim()) {
    try {
      return await generateGeminiPoster(input);
    } catch (err: any) {
      console.warn("[AiPoster] Gemini Image unavailable (falling back to Instant AI Poster Studio):", err?.message || err);
    }
  }

  // 3. Instant Built-In AI Graphic Poster Studio (100% FREE, uses Gemini Free Text + sharp PNG)
  return generateInstantGraphicPoster(input);
};
