import crypto from "crypto";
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

export const generateAiCampaignPoster = async (
  input: GenerateElevenLabsPosterInput & { provider?: "gemini" | "elevenlabs" | "auto" }
): Promise<GenerateElevenLabsPosterResult> => {
  const provider = input.provider || "auto";
  if (provider === "elevenlabs") {
    return generateElevenLabsPoster(input);
  }
  if (provider === "gemini") {
    return generateGeminiPoster(input);
  }
  // Auto: prefer Gemini (uses existing GEMINI_API_KEY, no $99/mo Pro lock-in), fallback to ElevenLabs
  if ((process.env.GEMINI_API_KEY || "").trim()) {
    return generateGeminiPoster(input);
  }
  return generateElevenLabsPoster(input);
};
