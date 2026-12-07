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
  usedStudioFallback?: boolean;
  fallbackHint?: string;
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

const buildFluxDirectorPrompt = async (
  rawPrompt: string,
  style: PosterStylePreset,
  brandName: string
): Promise<string> => {
  const cleanPrompt = String(rawPrompt || "").trim();
  const styleDesc =
    style === "clean_corporate"
      ? "clean modern corporate photography, bright professional architectural lighting, crisp blue and emerald accents"
      : style === "festival_sale"
      ? "vibrant celebratory commercial photography, warm golden and magenta bokeh lighting, festive luxury mood"
      : style === "product_showcase"
      ? "sleek commercial product photography, dramatic studio rim lighting, clean modern composition"
      : "cinematic dark commercial advertising photography, dramatic moody studio spotlights, rich contrast";

  const cleanSubject = stripPromptInstructions(cleanPrompt) || cleanPrompt;
  const geminiKey = (process.env.GEMINI_API_KEY || "").trim().replace(/^["']|["']$/g, "");
  const groqKey = (process.env.GROQ_API_KEY || "").trim().replace(/^["']|["']$/g, "");

  const directorInstruction = `Convert this user poster request into an optimal FLUX.1 image generation prompt.
Rules:
1. Understand the user's intent (never copy phrases like "make a poster for" or "create an image of"). Describe the real-world visual scene, people (in appropriate PPE if industrial), objects, setting, and lighting in vivid photographic detail (${styleDesc}).
2. Extract ONLY ONE short punchy 2-to-4 word title (fix typos) and specify it in quotes like: bold clean headline text reading "TITLE HERE". If no slogan fits, keep focus purely on the scene.
3. End with: "full-bleed edge-to-edge composition, no white border, no frame, no small subtext, no gibberish letters, ultra sharp 8k commercial poster".
4. Return ONLY the final prompt string (no markdown, no explanation).

User request: "${cleanPrompt}"`;

  if (geminiKey) {
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(geminiKey)}`;
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: directorInstruction }] }],
          generationConfig: { temperature: 0.5 }
        })
      });
      if (res.ok) {
        const json: any = await res.json();
        const text = String(json?.candidates?.[0]?.content?.parts?.[0]?.text || "").trim();
        if (text.length > 20) {
          return text;
        }
      }
    } catch {
      // Try Groq next
    }
  }

  if (groqKey) {
    try {
      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${groqKey}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          model: "llama-3.1-8b-instant",
          messages: [{ role: "user", content: directorInstruction }],
          temperature: 0.5
        })
      });
      if (res.ok) {
        const json: any = await res.json();
        const text = String(json?.choices?.[0]?.message?.content || "").trim();
        if (text.length > 20) {
          return text;
        }
      }
    } catch {
      // Fallback below
    }
  }

  return `${styleDesc}, vivid realistic scene depicting ${cleanSubject}, industrial action, crisp dramatic lighting, full-bleed edge-to-edge commercial poster composition, no white border, no small subtext, ultra sharp 8k`;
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
  const aspectRatio: PosterAspectRatio = ALLOWED_ASPECT_RATIOS.has(input.aspectRatio as PosterAspectRatio)
    ? (input.aspectRatio as PosterAspectRatio)
    : "3:4";
  const directorPrompt = await buildFluxDirectorPrompt(input.prompt, style, input.brandName || "FACE");
  const modelId = "@cf/black-forest-labs/flux-1-schnell";
  const url = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${modelId}`;

  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ prompt: directorPrompt, steps: 8 })
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Cloudflare Workers AI error (${res.status}): ${errText.slice(0, 180)}`);
  }

  const respType = (res.headers.get("content-type") || "").toLowerCase();
  let rawBuffer: Buffer;

  if (respType.startsWith("image/")) {
    const ab = await res.arrayBuffer();
    rawBuffer = Buffer.from(ab);
  } else {
    const data: any = await res.json();
    const b64 = data?.result?.image;
    if (!b64) {
      throw new Error("Cloudflare Workers AI did not return an image.");
    }
    rawBuffer = Buffer.from(b64, "base64");
  }

  // Trim any stray outer border and resize cleanly to requested poster aspect ratio
  const targetDims =
    aspectRatio === "16:9"
      ? { w: 1024, h: 576 }
      : aspectRatio === "1:1"
      ? { w: 1024, h: 1024 }
      : { w: 768, h: 1024 };

  const buffer = await sharp(rawBuffer)
    .trim({ threshold: 12 })
    .resize(targetDims.w, targetDims.h, { fit: "cover", position: "attention" })
    .jpeg({ quality: 90 })
    .toBuffer()
    .catch(() => rawBuffer);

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

type VisualMotif = "clock" | "discount" | "building" | "sparkle" | "fire" | "waterjet" | "none";

interface GraphicPosterCopy {
  eyebrow: string;
  headlineLine1: string;
  headlineLine2: string;
  badgeText: string;
  subheadline: string;
  ctaText: string;
  visualMotif: VisualMotif;
}

const escapeXml = (str: string): string =>
  String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

const detectVisualMotif = (prompt: string): VisualMotif => {
  const lower = String(prompt || "").toLowerCase();
  if (/(hydro[\s-]?jet|water[\s-]?jet|jetting|pressure\s*wash|water\s*blast|nozzle|hose)/i.test(lower)) {
    return "waterjet";
  }
  if (/(clock|time|timer|countdown|hurry|running out|ending|ends|last chance|midnight|deadline|hour)/i.test(lower)) {
    return "clock";
  }
  if (/(cabin|office|building|site|modular|container|porta|industrial|factory|warehouse|steel|yard|training)/i.test(lower)) {
    return "building";
  }
  if (/(fire|hot|flash|mega|black friday|boom|deal)/i.test(lower)) {
    return "fire";
  }
  if (/(%|off|discount|sale|offer|save|price|deal)/i.test(lower)) {
    return "discount";
  }
  if (/(festiv|diwali|eid|christmas|new year|celebrat|launch|grand|gift)/i.test(lower)) {
    return "sparkle";
  }
  return "sparkle";
};

export const stripPromptInstructions = (rawPrompt: string): string => {
  return String(rawPrompt || "")
    // Strip leading conversational commands like "make a poster for", "create a flyer about", "design an ad of"
    .replace(
      /^(?:please\s+|can you\s+)?(?:make|create|generate|design|build|draw|give me|prepare|draft)\s+(?:a|an|the)?\s*(?:promo|promotional|marketing|email|campaign|commercial|nice|professional)?\s*(?:poster|flyer|banner|ad|image|graphic|visual)\s*(?:for|of|about|on|showing|regarding|with)?\s+/i,
      ""
    )
    // Strip shorthand leading phrases like "poster for ..." or "banner for ..."
    .replace(/^(?:poster|flyer|banner|ad)\s+(?:for|of|about|on)\s+/i, "")
    // Remove parenthetical stage directions like "(in the poster show time clock)"
    .replace(/\([^)]*\)/g, " ")
    // Remove trailing visual instructions like "in the poster show ...", "show a clock..."
    .replace(/\b(?:in the poster|on the poster|poster should|show a|show an|show me|add a|add an|make it)\b[\s\S]*$/i, " ")
    .replace(/\s+/g, " ")
    .trim();
};

const STOP_WORDS = new Set([
  "a", "an", "the", "for", "of", "in", "on", "at", "to", "with", "and", "or",
  "by", "from", "about", "into", "our", "your", "poster", "flyer", "banner",
  "image", "make", "create", "generate", "design", "show"
]);

const toTitleCase = (str: string): string =>
  str
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");

export const synthesizePosterCopy = async (
  rawPrompt: string,
  brandName: string
): Promise<GraphicPosterCopy> => {
  const cleanPrompt = String(rawPrompt || "").trim();
  const detectedMotif = detectVisualMotif(cleanPrompt);
  const geminiKey = (process.env.GEMINI_API_KEY || "").trim().replace(/^["']|["']$/g, "");
  const groqKey = (process.env.GROQ_API_KEY || "").trim().replace(/^["']|["']$/g, "");

  const copyInstruction = `You are an expert ad copywriter for brand "${brandName}". Read the user's request and write ONLY clean, polished customer-facing poster copy.
CRITICAL RULE: NEVER repeat command words or instructions like "make a poster for", "create a flyer", "show a clock", "in the poster", or verbatim prompt text! Transform the request into crisp advertising/campaign headlines.
Return ONLY valid JSON with keys:
- eyebrow (max 26 chars, uppercase, e.g. "SAFETY & OPERATIONS" or "FINAL HOURS")
- headlineLine1 (max 15 chars, uppercase, e.g. "HYDROJETTING")
- headlineLine2 (max 15 chars, uppercase, e.g. "YARD TRAINING")
- badgeText (max 22 chars, uppercase, e.g. "HANDS-ON CERTIFICATION" or "LIMITED TIME OFFER")
- subheadline (max 56 chars, polished customer-facing summary — NEVER raw command phrasing!)
- ctaText (max 20 chars, uppercase, e.g. "REGISTER NOW" or "CLAIM OFFER NOW")
- visualMotif (one of: "waterjet", "clock", "discount", "building", "fire", "sparkle", "none")

User request: "${cleanPrompt}"`;

  const parseAiCopyJson = (rawText: string): GraphicPosterCopy | null => {
    try {
      const cleaned = rawText.replace(/^```json\s*|\s*```$/gi, "").trim();
      const parsed = JSON.parse(cleaned);
      if (parsed && parsed.headlineLine1) {
        const validMotifs: VisualMotif[] = ["waterjet", "clock", "discount", "building", "fire", "sparkle", "none"];
        const motif: VisualMotif = validMotifs.includes(parsed.visualMotif)
          ? parsed.visualMotif
          : detectedMotif;
        return {
          eyebrow: String(parsed.eyebrow || `${brandName} EXCLUSIVE`).toUpperCase().slice(0, 28),
          headlineLine1: String(parsed.headlineLine1 || "SPECIAL").toUpperCase().slice(0, 16),
          headlineLine2: String(parsed.headlineLine2 || "OFFER").toUpperCase().slice(0, 16),
          badgeText: String(parsed.badgeText || "LIMITED TIME").toUpperCase().slice(0, 24),
          subheadline: String(parsed.subheadline || "Don't miss out on this exclusive offer.").slice(0, 58),
          ctaText: String(parsed.ctaText || "EXPLORE NOW").toUpperCase().slice(0, 20),
          visualMotif: motif
        };
      }
    } catch {}
    return null;
  };

  if (geminiKey) {
    for (const textModel of ["gemini-2.5-flash", "gemini-2.0-flash"]) {
      try {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${textModel}:generateContent?key=${encodeURIComponent(geminiKey)}`;
        const res = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: copyInstruction }] }],
            generationConfig: { responseMimeType: "application/json", temperature: 0.6 }
          })
        });
        if (res.ok) {
          const json: any = await res.json();
          const text = json?.candidates?.[0]?.content?.parts?.[0]?.text || "";
          const out = parseAiCopyJson(text);
          if (out) return out;
        }
      } catch {}
    }
  }

  if (groqKey) {
    try {
      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${groqKey}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          model: "llama-3.1-8b-instant",
          messages: [{ role: "user", content: copyInstruction }],
          response_format: { type: "json_object" },
          temperature: 0.5
        })
      });
      if (res.ok) {
        const json: any = await res.json();
        const text = json?.choices?.[0]?.message?.content || "";
        const out = parseAiCopyJson(text);
        if (out) return out;
      }
    } catch {}
  }

  // Deterministic smart copywriter fallback (strips command verbs & filler words cleanly!)
  const stripped = stripPromptInstructions(cleanPrompt);
  const rawWords = stripped.replace(/[^\w\s%₹$€£&!'-]/g, " ").split(/\s+/).filter(Boolean);
  const topicWords = rawWords.filter((w) => !STOP_WORDS.has(w.toLowerCase()));
  const usableWords = topicWords.length >= 2 ? topicWords : rawWords;

  const isTraining = /(training|workshop|course|safety|drill|session|certification|seminar|yard)/i.test(cleanPrompt);
  const pctMatch = cleanPrompt.match(/(\d+\s*%\s*off|flat\s*\d+%|save\s*\d+%)/i);

  const line1 = (usableWords[0] || "SPECIAL").toUpperCase().slice(0, 15);
  let line2 = "";
  if (usableWords.length >= 3) {
    // Combine shorter trailing keywords like "YARD TRAINING" or "CABIN OFFERS"
    const candidate2 = `${usableWords[2]} ${usableWords[1]}`.toUpperCase();
    line2 = candidate2.length <= 15 ? candidate2 : usableWords[1].toUpperCase().slice(0, 15);
  } else {
    line2 =
      usableWords[1]?.toUpperCase().slice(0, 15) ||
      (isTraining ? "TRAINING" : detectedMotif === "clock" ? "ENDING SOON" : "SPECIAL OFFER");
  }

  const titleTopic = toTitleCase(stripped);
  const cleanSub = isTraining
    ? `Hands-on ${titleTopic || "Industrial Training"} — Book Your Session`
    : detectedMotif === "clock"
    ? "Final chance to grab this exclusive offer before it ends."
    : titleTopic.length >= 6
    ? `${titleTopic} — Request Details & Pricing`
    : `Exclusive solutions and offers from ${brandName}.`;

  return {
    eyebrow: isTraining
      ? `${brandName.toUpperCase()} SAFETY & TRAINING`
      : detectedMotif === "clock"
      ? "FINAL HOURS — ACT FAST"
      : `${brandName.toUpperCase()} EXCLUSIVE`,
    headlineLine1: line1,
    headlineLine2: line2,
    badgeText: pctMatch
      ? pctMatch[0].toUpperCase()
      : isTraining
      ? "ON-SITE CERTIFICATION"
      : "LIMITED TIME OFFER",
    subheadline: cleanSub.slice(0, 56),
    ctaText: isTraining ? "BOOK TRAINING SLOT" : "CLAIM OFFER NOW",
    visualMotif: detectedMotif
  };
};

const renderMotifSvg = (motif: VisualMotif, cx: number, cy: number, accent: string, accent2: string): string => {
  if (motif === "waterjet") {
    return `
    <g opacity="0.24" stroke="${accent2}" fill="none" stroke-linecap="round">
      <!-- Industrial Lance / Nozzle -->
      <line x1="${cx - 190}" y1="${cy + 70}" x2="${cx - 55}" y2="${cy + 10}" stroke="${accent}" stroke-width="14" />
      <rect x="${cx - 58}" y="${cy + 1}" width="26" height="16" rx="3" transform="rotate(-24 ${cx - 58} ${cy + 1})" fill="${accent2}" stroke="none" />
      <!-- High-Pressure Water Jet Fan Streams -->
      <path d="M ${cx - 30} ${cy} Q ${cx + 90} ${cy - 45} ${cx + 235} ${cy - 95}" stroke-width="5" />
      <path d="M ${cx - 30} ${cy + 2} Q ${cx + 95} ${cy - 15} ${cx + 250} ${cy - 30}" stroke="${accent}" stroke-width="4" stroke-dasharray="18 10" />
      <path d="M ${cx - 30} ${cy + 5} Q ${cx + 95} ${cy + 15} ${cx + 240} ${cy + 40}" stroke-width="4" />
      <path d="M ${cx - 30} ${cy + 8} Q ${cx + 80} ${cy + 45} ${cx + 210} ${cy + 95}" stroke="${accent}" stroke-width="3" stroke-dasharray="12 10" />
      <!-- Mist Droplets -->
      <circle cx="${cx + 155}" cy="${cy - 48}" r="5" fill="${accent2}" stroke="none" />
      <circle cx="${cx + 195}" cy="${cy + 18}" r="6" fill="${accent}" stroke="none" />
      <circle cx="${cx + 125}" cy="${cy + 45}" r="4" fill="${accent2}" stroke="none" />
    </g>`;
  }
  if (motif === "clock") {
    return `
    <g opacity="0.22">
      <circle cx="${cx}" cy="${cy}" r="165" fill="none" stroke="${accent}" stroke-width="5" />
      <circle cx="${cx}" cy="${cy}" r="145" fill="none" stroke="${accent2}" stroke-width="2" stroke-dasharray="6 10" />
      <line x1="${cx}" y1="${cy}" x2="${cx}" y2="${cy - 92}" stroke="${accent}" stroke-width="7" stroke-linecap="round" />
      <line x1="${cx}" y1="${cy}" x2="${cx + 68}" y2="${cy + 36}" stroke="${accent2}" stroke-width="6" stroke-linecap="round" />
      <circle cx="${cx}" cy="${cy}" r="10" fill="${accent}" />
      <line x1="${cx}" y1="${cy - 165}" x2="${cx}" y2="${cy - 188}" stroke="${accent}" stroke-width="8" stroke-linecap="round" />
      <line x1="${cx - 28}" y1="${cy - 190}" x2="${cx + 28}" y2="${cy - 190}" stroke="${accent}" stroke-width="8" stroke-linecap="round" />
    </g>`;
  }
  if (motif === "building") {
    return `
    <g opacity="0.18" stroke="${accent}" fill="none" stroke-width="3">
      <rect x="${cx - 170}" y="${cy - 80}" width="110" height="190" rx="6" />
      <rect x="${cx - 45}" y="${cy - 135}" width="120" height="245" rx="6" stroke="${accent2}" />
      <rect x="${cx + 90}" y="${cy - 50}" width="85" height="160" rx="6" />
      <line x1="${cx - 210}" y1="${cy + 110}" x2="${cx + 210}" y2="${cy + 110}" stroke-width="4" />
    </g>`;
  }
  if (motif === "fire" || motif === "discount") {
    return `
    <g opacity="0.16">
      <circle cx="${cx}" cy="${cy}" r="175" fill="none" stroke="${accent}" stroke-width="3" stroke-dasharray="14 10" />
      <circle cx="${cx}" cy="${cy}" r="130" fill="none" stroke="${accent2}" stroke-width="2" />
    </g>`;
  }
  if (motif === "sparkle") {
    return `
    <g opacity="0.22" fill="${accent2}">
      <polygon points="${cx - 260},${cy - 160} ${cx - 252},${cy - 136} ${cx - 228},${cy - 128} ${cx - 252},${cy - 120} ${cx - 260},${cy - 96} ${cx - 268},${cy - 120} ${cx - 292},${cy - 128} ${cx - 268},${cy - 136}" />
      <polygon points="${cx + 250},${cy - 120} ${cx + 256},${cy - 102} ${cx + 274},${cy - 96} ${cx + 256},${cy - 90} ${cx + 250},${cy - 72} ${cx + 244},${cy - 90} ${cx + 226},${cy - 96} ${cx + 244},${cy - 102}" />
    </g>`;
  }
  return "";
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

  <!-- Visual Motif Illustration -->
  ${renderMotifSvg(copy.visualMotif, cx, Math.round(dims.h * 0.42), p.glow1, p.glow2)}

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

  // 3. Instant Built-In AI Graphic Poster Studio (100% FREE, uses Gemini/Groq Text + sharp PNG)
  const studioResult = await generateInstantGraphicPoster(input);
  const hasCf = Boolean((process.env.CLOUDFLARE_ACCOUNT_ID || "").trim() && (process.env.CLOUDFLARE_API_TOKEN || "").trim());
  return {
    ...studioResult,
    usedStudioFallback: true,
    fallbackHint: hasCf
      ? "Generated with Instant Graphic Studio (AI image provider fell back)."
      : "Generated with Instant Graphic Studio. Add CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN to Render Environment for photorealistic AI scenes."
  };
};
