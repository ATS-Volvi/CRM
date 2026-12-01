import crypto from 'crypto';
import { parseAiVerdict } from '../aiModeration';
import { EmailMetadata, IntentClassifierResult, IntentLabel, IntentConfidence } from './types';
import fewShotExamples from './intentExamples.json';

// In-memory cache: hash of cleaned text -> IntentClassifierResult
const classifierCache = new Map<string, { result: IntentClassifierResult; timestamp: number }>();
const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

// Rate limiter: sender email -> { count, day }
const senderCallCounts = new Map<string, { count: number; dateStr: string }>();
const MAX_CALLS_PER_SENDER_PER_DAY = 25;

let customIntentHandler: ((emailMeta: EmailMetadata, text: string) => Promise<IntentClassifierResult>) | null = null;

const VALID_LABELS = new Set<IntentLabel>([
  'new_enquiry',
  'existing_contact_reply',
  'support_request',
  'vendor_pitch',
  'newsletter',
  'auto_reply',
  'spam',
  'irrelevant',
  'too_vague',
]);

const VALID_CONFIDENCES = new Set<IntentConfidence>(['low', 'medium', 'high']);

function getSystemPrompt(): string {
  const companyName = process.env.COMPANY_NAME || 'FACE / FFHAT / FTC Industrial & Contracting Services';
  const businessDesc =
    process.env.BUSINESS_DESCRIPTION ||
    'Saudi industrial contracting group offering 11 core commercial services: (1) Portable Cabins Sale & Modification, (2) Portable Toilets Sale, (3) Portable Toilets Rental & Servicing, (4) Heavy Equipment & Vehicle Rental (skid loaders, excavators, boom trucks, dump trucks, pumps), (5) Steel Fabrication & Welding, (6) Camp Accommodation & Catering (Jafurah Camp rooms & meals), (7) General Non-Hazardous Waste Management (10/16/20-yard skips & hook loaders), (8) Hazardous Waste Management (MWAN-licensed transport & disposal), (9) Sewage & Vacuum Tanker Services, (10) Potable & Sweet Water Supply by Tanker, and (11) Transportation & Mobilization.';

  const examplesSnippet = (fewShotExamples as any[])
    .slice(0, 10)
    .map(
      (ex) =>
        `Input:\n<email>\n${ex.input}\n</email>\nOutput:\n${JSON.stringify(ex.output)}`
    )
    .join('\n\n');

  return `You are an expert sales intent classifier for ${companyName}.
${businessDesc}

Your job is to analyze incoming inbound emails and judge whether the sender is expressing genuine commercial prospective interest (a Sales Lead) or non-lead traffic.

CRITICAL RULES:
1. A LEAD ("new_enquiry") is a person or business showing interest in buying, pricing, renting, an RFQ, BOQ, PO, quote, or any of our 11 services (including Portable Cabins, Portable Toilets, Camp Accommodation & Catering, Waste Management / Skips / MWAN HazMat, Sewage / Vacuum Tankers, Sweet / Potable Water Tankers, Heavy Equipment Rental, Fabrication, or Mobilization/Haulage). Assign leadScore between 80 and 95 with high confidence.
2. Short or terse messages asking about pricing, availability, lead times, or commercial capabilities (even in a single sentence or fragment in English, Arabic, or Hinglish) ARE VALID LEADS.
3. Greetings ("hi", "hello"), test messages, wrong numbers, personal banter, and unrelated inquiries are "too_vague" or "irrelevant" (leadScore 10-30).
4. Solicitations selling offshore dev, SEO, email lists, digital marketing, HR/payroll outsourcing, staff recruitment, web design, or asking for a call to sell THEIR services to us are "vendor_pitch" (leadScore 10-25). Note: Requests FROM clients looking FOR Camp Accommodation & Catering ARE valid leads!
5. Job applications, CVs, resumes, and candidates applying for positions (driver, safety officer, accountant, engineer) are "irrelevant" (leadScore 5-15).
6. Newsletters, bank alerts, receipts, OTPs, password resets, promotional blasts, and social media notifications are "newsletter" or "spam" (leadScore 0-15).
7. Out of office and vacation replies are "auto_reply" (leadScore 5-15).
8. Existing customer discussing active orders or issue resolution is "existing_contact_reply" or "support_request".
9. Language can be English, Arabic, or Hinglish.

OUTPUT FORMAT:
Respond with ONLY a strict JSON object (no Markdown code block, no preamble):
{
  "label": "new_enquiry" | "existing_contact_reply" | "support_request" | "vendor_pitch" | "newsletter" | "auto_reply" | "spam" | "irrelevant" | "too_vague",
  "leadScore": <number from 0 to 100>,
  "confidence": "low" | "medium" | "high",
  "language": "en" | "ar" | "hinglish" | "other",
  "reason": "<maximum 200 characters in English explaining the classification>"
}

FEW-SHOT EXAMPLES:
${examplesSnippet}`;
}

/**
 * Deterministic pre-filter & fallback classifier tailored to FACE / FFHAT / FTC
 * (handles CVs, OTPs/bank alerts, and English + Arabic commercial RFQs).
 */
function deterministicClassify(textToAnalyze: string): IntentClassifierResult | null {
  const lower = textToAnalyze.toLowerCase();
  const isAr = /[\u0600-\u06FF]/.test(textToAnalyze);
  const lang = isAr ? 'ar' : 'en';

  // 1. Job applications / CVs
  if (
    /\b(applying\s+for\s+(the\s+)?(position|role|post|job)|job\s+application|attached\s+(is\s+)?my\s+(cv|resume)|curriculum\s+vitae|seeking\s+(a\s+)?(job|employment|opportunity)|hiring\s+manager)\b|السيرة\s*الذاتية|طلب\s*توظيف|أبحث\s*عن\s*عمل/i.test(textToAnalyze) &&
    !/\b(rfq|quotation|quote|boq|purchase\s*order|عرض\s*سعر)\b/i.test(textToAnalyze)
  ) {
    return {
      label: 'irrelevant',
      leadScore: 10,
      confidence: 'high',
      language: lang,
      reason: 'Job application / CV detected (non-sales HR email)',
    };
  }

  // 2. OTPs / verification codes / bank security alerts
  if (
    /\b(one[\s-]?time\s+password|verification\s+code|security\s+code|your\s+otp\s+is|reset\s+your\s+password|bank\s+statement\s+ready)\b|رمز\s*التحقق/i.test(lower)
  ) {
    return {
      label: 'spam',
      leadScore: 5,
      confidence: 'high',
      language: lang,
      reason: 'Automated OTP / account verification / bank alert',
    };
  }

  // 3. Strong FACE commercial RFQ keywords (EN + AR)
  const hasCommercialKeyword =
    /\b(rfq|boq|quote|quotation|pricing|price|cost|rate|inquiry|enquiry|proposal|purchase\s*order|po\b|rental|rent|supply|mobiliz|cabin|porta\s*cabin|modular|toilet|skip\s*bucket|hook\s*loader|waste|hazmat|mwan|ncec|sewage|septic|vacuum\s*tanker|water\s*tanker|sweet\s*water|potable\s*water|camp|catering|pax|crane|excavator|skid\s*loader|boom\s*truck|dump\s*truck|wheel\s*loader|pump|fabricat|welding|haulage|trailer)\b|عرض\s*سعر|تسعير|كرفان|حمام|دورات\s*مياه|نفايات|صرف\s*صحي|شفط|وايت\s*ماء|مياه\s*حلوة|معدات|رافعة|مخيم|إعاشة|تصنيع|لحام|نقل/i.test(textToAnalyze);

  if (hasCommercialKeyword) {
    return {
      label: 'new_enquiry',
      leadScore: 82,
      confidence: 'medium',
      language: lang,
      reason: 'Commercial RFQ / FACE service keyword match',
    };
  }

  return null;
}

/**
 * Normalizes and validates the verdict returned by LLM.
 */
function normalizeVerdict(raw: any): IntentClassifierResult {
  const label: IntentLabel = VALID_LABELS.has(raw?.label) ? raw.label : 'too_vague';
  const confidence: IntentConfidence = VALID_CONFIDENCES.has(raw?.confidence)
    ? raw.confidence
    : 'medium';
  let leadScore = typeof raw?.leadScore === 'number' ? Math.round(raw.leadScore) : 50;
  if (leadScore < 0) leadScore = 0;
  if (leadScore > 100) leadScore = 100;

  const language = typeof raw?.language === 'string' ? raw.language : 'en';
  const reason = (raw?.reason || 'Classified by intent filter').toString().slice(0, 200);

  return {
    label,
    leadScore,
    confidence,
    language,
    reason,
  };
}

/**
 * Classifies an inbound email using OpenRouter or Anthropic.
 */
export async function classifyIntent(
  emailMeta: EmailMetadata,
  cleanedText: string
): Promise<IntentClassifierResult> {
  // Test hook for mock handlers
  if (customIntentHandler) {
    return await customIntentHandler(emailMeta, cleanedText);
  }

  const textToAnalyze = `Subject: ${emailMeta.subject || 'No Subject'}\n\n${cleanedText}`.trim();
  const cacheKey = crypto.createHash('sha256').update(textToAnalyze).digest('hex');

  // Check cache
  const cached = classifierCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return cached.result;
  }

  // Check sender rate limit cap
  const senderEmail = (emailMeta.senderEmail || '').toLowerCase();
  const todayStr = new Date().toISOString().slice(0, 10);
  const senderRecord = senderCallCounts.get(senderEmail);
  if (senderRecord && senderRecord.dateStr === todayStr) {
    if (senderRecord.count >= MAX_CALLS_PER_SENDER_PER_DAY) {
      console.warn(`[intentClassifier] Sender ${senderEmail} exceeded daily AI limit`);
      return {
        label: 'too_vague',
        leadScore: 20,
        confidence: 'medium',
        language: 'en',
        reason: 'Daily AI classification limit exceeded for sender',
      };
    }
    senderRecord.count++;
  } else {
    senderCallCounts.set(senderEmail, { count: 1, dateStr: todayStr });
  }

  // Deterministic fast-path for obvious CVs / job applications / OTPs (saves LLM calls & avoids false leads)
  const preCheck = deterministicClassify(textToAnalyze);
  if (preCheck && preCheck.confidence === 'high' && (preCheck.label === 'irrelevant' || preCheck.label === 'spam')) {
    classifierCache.set(cacheKey, { result: preCheck, timestamp: Date.now() });
    return preCheck;
  }

  const timeoutMs = parseInt(process.env.INTENT_AI_TIMEOUT_MS || '6000', 10);
  const provider = (process.env.AI_MODERATION_PROVIDER || 'openrouter').toLowerCase();

  // Try up to 2 attempts (1 initial + 1 retry)
  let lastError: any = null;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      let rawVerdict: any;
      const anthropicKey = process.env.ANTHROPIC_API_KEY;
      const hasValidAnthropicKey = !!(anthropicKey && !anthropicKey.startsWith('your_') && !anthropicKey.includes('your_anthropic'));
      const openRouterKey = process.env.OPENROUTER_API_KEY;
      const hasValidOpenRouterKey = !!(openRouterKey && !openRouterKey.startsWith('your_') && !openRouterKey.includes('your_openrouter'));

      if (provider === 'anthropic' && hasValidAnthropicKey) {
        rawVerdict = await callAnthropicWithTimeout(textToAnalyze, timeoutMs);
      } else if (hasValidOpenRouterKey) {
        rawVerdict = await callOpenRouterWithTimeout(textToAnalyze, timeoutMs);
      } else if (hasValidAnthropicKey) {
        rawVerdict = await callAnthropicWithTimeout(textToAnalyze, timeoutMs);
      } else {
        // Deterministic fallback when no external AI API key is configured
        return (
          preCheck || {
            label: 'too_vague',
            leadScore: 40,
            confidence: 'medium',
            language: /[\u0600-\u06FF]/.test(textToAnalyze) ? 'ar' : 'en',
            reason: 'Heuristic intent evaluation (no active LLM key)',
          }
        );
      }

      const normalized = normalizeVerdict(rawVerdict);
      classifierCache.set(cacheKey, { result: normalized, timestamp: Date.now() });
      return normalized;
    } catch (err: any) {
      lastError = err;
      console.warn(`[intentClassifier] Attempt ${attempt} failed: ${err.message}`);
    }
  }

  // Resilient fallback if LLM API is unreachable/timed out
  if (preCheck) {
    return preCheck;
  }

  throw lastError || new Error('Intent classification failed after retries');
}

async function callOpenRouterWithTimeout(text: string, timeoutMs: number): Promise<any> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey || apiKey.startsWith('your_')) {
    throw new Error('OPENROUTER_API_KEY is not configured or is a placeholder');
  }

  const model = process.env.INTENT_MODEL || 'meta-llama/llama-3.1-8b-instruct';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': process.env.BASE_URL || 'http://localhost:5506',
        'X-Title': process.env.COMPANY_NAME || 'Nexus Enterprise CRM',
      },
      body: JSON.stringify({
        model,
        max_tokens: 1000,
        messages: [
          { role: 'system', content: getSystemPrompt() },
          { role: 'user', content: `<email>\n${text}\n</email>` },
        ],
        response_format: { type: 'json_object' },
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const errBody = await response.text();
      throw new Error(`OpenRouter HTTP ${response.status}: ${errBody}`);
    }

    const data: any = await response.json();
    const rawContent = data.choices?.[0]?.message?.content;
    if (!rawContent) {
      throw new Error('Empty response content from OpenRouter');
    }

    return parseAiVerdict(rawContent);
  } finally {
    clearTimeout(timer);
  }
}

async function callAnthropicWithTimeout(text: string, timeoutMs: number): Promise<any> {
  const anthropicKey = process.env.ANTHROPIC_API_KEY;
  // If direct Anthropic key is present and looks valid (length > 80), attempt direct Anthropic SDK
  if (anthropicKey && anthropicKey.startsWith('sk-ant-api') && anthropicKey.length > 80) {
    try {
      const Anthropic = require('@anthropic-ai/sdk');
      const client = new Anthropic({ apiKey: anthropicKey });
      const rawModel = process.env.INTENT_MODEL || 'claude-haiku-5-5';
      const model = rawModel.replace(/^anthropic\//, '').replace(/claude-haiku-5\.5/, 'claude-haiku-5-5');

      const apiCall = client.messages.create({
        model,
        max_tokens: 1000,
        system: getSystemPrompt(),
        messages: [
          {
            role: 'user',
            content: `<email>\n${text}\n</email>`,
          },
        ],
      });

      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(() => reject(new Error(`Anthropic call timed out after ${timeoutMs}ms`)), timeoutMs)
      );

      const response: any = await Promise.race([apiCall, timeoutPromise]);
      const raw = response.content?.find((b: any) => b.type === 'text')?.text || '{}';
      return parseAiVerdict(raw);
    } catch (err: any) {
      if (!process.env.OPENROUTER_API_KEY) throw err;
      // Fall through to OpenRouter bridge
    }
  }

  // OpenRouter bridge for Anthropic models (e.g. anthropic/claude-haiku-5.5)
  if (process.env.OPENROUTER_API_KEY) {
    const origModel = process.env.INTENT_MODEL;
    let modelSlug = origModel || 'claude-haiku-5.5';
    if (!modelSlug.startsWith('anthropic/')) {
      modelSlug = `anthropic/${modelSlug.replace(/claude-haiku-5-5/g, 'claude-haiku-5.5')}`;
    }
    process.env.INTENT_MODEL = modelSlug;
    try {
      return await callOpenRouterWithTimeout(text, timeoutMs);
    } finally {
      process.env.INTENT_MODEL = origModel;
    }
  }

  throw new Error('ANTHROPIC_API_KEY is not configured or is invalid, and no fallback key is available');
}

export function _setIntentHandler(
  handler: ((emailMeta: EmailMetadata, text: string) => Promise<IntentClassifierResult>) | null
): void {
  customIntentHandler = handler;
}

export function _clearClassifierCache(): void {
  classifierCache.clear();
  senderCallCounts.clear();
}
