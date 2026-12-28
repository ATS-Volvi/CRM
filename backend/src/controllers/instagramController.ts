import { Request, Response } from "express";
import crypto from "crypto";
import { Activity } from "@nexus-crm/database";

interface SenderProfile {
  name: string;
  username: string;
}

// Request-scoped / in-memory sender profile lookup helper
const profileCache = new Map<string, SenderProfile>();

async function fetchInstagramSenderProfile(senderId: string): Promise<SenderProfile> {
  if (profileCache.has(senderId)) {
    return profileCache.get(senderId)!;
  }

  const accessToken = process.env.META_ACCESS_TOKEN;
  if (accessToken && !accessToken.includes("your_")) {
    try {
      const url = `https://graph.facebook.com/v18.0/${senderId}?fields=name,username&access_token=${accessToken}`;
      const response = await fetch(url);
      if (response.ok) {
        const data = await response.json();
        const profile: SenderProfile = {
          name: data.name || data.username || `IG User ${senderId}`,
          username: data.username || senderId
        };
        profileCache.set(senderId, profile);
        return profile;
      }
    } catch (err) {
      console.warn(`Failed to fetch Instagram profile for ${senderId}:`, err);
    }
  }

  const fallback: SenderProfile = {
    name: `Instagram User`,
    username: senderId
  };
  profileCache.set(senderId, fallback);
  return fallback;
}

/**
 * Webhook Verification Handler (GET /api/v1/instagram/webhook)
 */
export const verifyInstagramWebhook = async (req: Request, res: Response) => {
  const verifyToken = process.env.INSTAGRAM_VERIFY_TOKEN || "nexus_instagram_verify_secret_2026";
  const mode = req.query["hub.mode"];
  const token = req.query["hub.verify_token"];
  const challenge = req.query["hub.challenge"];

  if (mode === "subscribe" && token === verifyToken) {
    return res.status(200).send(challenge);
  } else {
    return res.status(403).send("Forbidden: Invalid verify token or mode");
  }
};

interface InstagramAttributionMeta {
  campaign?: string;
  campaignCode?: string;
  adId?: string;
  adName?: string;
  utmSource: string;
  utmMedium: string;
  utmCampaign?: string;
  utmContent?: string;
  storyId?: string;
  referralSource?: string;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Extracts campaign, ad creative, referral, and story attribution metadata
 * from Meta Instagram Messaging API webhooks (Click-to-DM Ads `referral.ad_id`,
 * `ig.me` `?ref=...`, Story Replies `reply_to.story.id`, Story Mentions) as
 * well as ManyChat / Zapier / Make gateway payloads.
 */
export function extractInstagramAttribution(raw: any): InstagramAttributionMeta {
  const referral = raw?.referral || raw?.postback?.referral || {};
  const storyReply = raw?.message?.reply_to?.story || raw?.reply_to?.story || {};
  const attachments = Array.isArray(raw?.message?.attachments)
    ? raw.message.attachments
    : Array.isArray(raw?.attachments)
    ? raw.attachments
    : [];
  const storyMention = attachments.find((a: any) => a?.type === "story_mention");

  const metaAdId = referral.ad_id || raw?.ad_id || raw?.adId || undefined;
  const storyId =
    storyReply.id ||
    storyMention?.payload?.id ||
    raw?.story_id ||
    raw?.storyId ||
    undefined;
  const rawRef = referral.ref || raw?.ref || undefined;
  let campaignCode =
    raw?.campaignCode ||
    raw?.campaign_code ||
    raw?.utm_campaign ||
    raw?.utmCampaign ||
    raw?.campaign ||
    undefined;
  let adTerm =
    raw?.utm_content ||
    raw?.utmContent ||
    raw?.adName ||
    raw?.ad_name ||
    undefined;

  // Support compact ManyChat / ig.me ref syntax like "WA-BG-SHE__CABIN_AD_1"
  if (rawRef && typeof rawRef === "string") {
    const trimmedRef = rawRef.trim();
    if (trimmedRef.includes("__") && !campaignCode && !adTerm) {
      const [cPart, ...aParts] = trimmedRef.split("__");
      campaignCode = cPart?.trim() || undefined;
      adTerm = aParts.join("__").trim() || undefined;
    } else if (!adTerm) {
      adTerm = trimmedRef;
    }
  }

  // Fallback hierarchy for ad lookup: explicit utmContent/adName -> Meta referral.ad_id -> Instagram story.id
  const resolvedAdLookup =
    (adTerm && String(adTerm).trim()) ||
    (metaAdId && String(metaAdId).trim()) ||
    (storyId && String(storyId).trim()) ||
    undefined;

  const explicitUuidAdId =
    raw?.crmAdId && UUID_REGEX.test(String(raw.crmAdId))
      ? String(raw.crmAdId)
      : raw?.adId && UUID_REGEX.test(String(raw.adId))
      ? String(raw.adId)
      : undefined;

  const referralSource = referral.source ? String(referral.source) : undefined;
  const utmMedium =
    referralSource === "ADS" || metaAdId
      ? "paid_social"
      : storyId
      ? "story"
      : "organic_social";

  return {
    ...(campaignCode ? { campaign: String(campaignCode).trim(), campaignCode: String(campaignCode).trim(), utmCampaign: String(campaignCode).trim() } : {}),
    ...(explicitUuidAdId ? { adId: explicitUuidAdId } : {}),
    ...(resolvedAdLookup ? { adName: resolvedAdLookup, utmContent: resolvedAdLookup } : {}),
    ...(storyId ? { storyId: String(storyId) } : {}),
    ...(referralSource ? { referralSource } : {}),
    utmSource: "instagram",
    utmMedium
  };
}

interface NormalizedIgMessage {
  senderId: string;
  name: string;
  username: string;
  text: string;
  raw: any;
}

/**
 * Shared lead-creation pipeline used by both the raw-Meta path and the
 * gateway (Zapier / Make / ManyChat / MessageBird) path below, so routing,
 * assignment, and activity logging stay identical regardless of source.
 */
async function processInstagramMessage(msg: NormalizedIgMessage) {
  const nameParts = msg.name.split(" ").filter(Boolean);
  const firstName = nameParts[0] || "Instagram";
  const lastName = nameParts.slice(1).join(" ") || "User";
  const attribution = extractInstagramAttribution(msg.raw);

  const { routeChannelLead } = require("../services/channelRoutingEngine");
  const routing = await routeChannelLead({
    channel: "instagram",
    text: msg.text,
    leadData: {
      firstName,
      lastName,
      email: null,
      phone: null,
      company: "Instagram User",
      source: "instagram",
    },
  });

  const { ingestLead } = require("../services/leadIngestion");

  // ingestLead creates a new Lead record and returns leadId (with campaign/ad attribution if present)
  const leadId = await ingestLead({
    firstName,
    lastName,
    email: `inbound-${msg.username || Date.now()}@instagram.local`,
    phone: "",
    company: "Instagram User",
    source: "instagram",
    sourceDetail: `@${msg.username}`,
    message: msg.text,
    assignedToId: routing.assignedToId || undefined,
    assignmentMethod: routing.assignmentMethod || "LeadIngestion",
    campaign: attribution.campaign,
    campaignCode: attribution.campaignCode,
    adId: attribution.adId,
    adName: attribution.adName,
    utmSource: attribution.utmSource,
    utmMedium: attribution.utmMedium,
    utmCampaign: attribution.utmCampaign,
    utmContent: attribution.utmContent,
    rawPayload: JSON.stringify(msg.raw)
  });

  // Create the actual Instagram DM activity record for the Communication Center
  try {
    const { sequelize } = require("@nexus-crm/database");
    const outcomeTag = attribution.adName
      ? `message received (Ad/Story: ${attribution.adName})`
      : "message received";
    await sequelize.models.Activity.create({
      id: require("crypto").randomUUID(),
      type: "instagram_dm",
      notes: msg.text,
      outcome: outcomeTag,
      leadId: leadId,
      pinned: false,
      priority: "Low",
      direction: "inbound"
    });
  } catch (err) {
    console.warn("Failed to create instagram_dm activity log:", err);
  }

  return {
    leadId: leadId,
    assignedToId: routing.assignedToId,
    assignmentMethod: routing.assignmentMethod || "LeadIngestion"
  };
}

/**
 * Verifies a raw Meta webhook POST via X-Hub-Signature-256.
 * Returns true/false; never throws.
 */
function isValidMetaSignature(req: Request): boolean {
  const appSecret = process.env.INSTAGRAM_APP_SECRET;
  if (!appSecret) return false;

  const signatureHeader = (req.headers["x-hub-signature-256"] as string) || "";
  if (!signatureHeader || !signatureHeader.startsWith("sha256=")) return false;

  const expectedHashHex = signatureHeader.substring(7);
  const rawBody = (req as any).rawBody || Buffer.from(JSON.stringify(req.body || {}));

  const hmac = crypto.createHmac("sha256", appSecret);
  hmac.update(rawBody);
  const computedHashHex = hmac.digest("hex");

  const expectedBuf = Buffer.from(expectedHashHex, "hex");
  const computedBuf = Buffer.from(computedHashHex, "hex");

  return expectedBuf.length === computedBuf.length && crypto.timingSafeEqual(expectedBuf, computedBuf);
}

/**
 * Verifies a gateway (Zapier / Make / ManyChat / MessageBird) POST via a
 * shared secret, since these platforms don't sign requests the way Meta does.
 * Accepted as either a header or a query-string token, mirroring the
 * INBOUND_EMAIL_SECRET pattern used for the Mailgun inbound-email webhook.
 */
function isValidGatewaySecret(req: Request): boolean {
  let envSecret = process.env.INSTAGRAM_GATEWAY_SECRET;
  if (envSecret) {
    envSecret = envSecret.replace(/^["']|["']$/g, "").trim();
  }
  const defaultSecret = "nexus_instagram_gateway_secret_2026";

  const tokenHeader = req.headers["x-instagram-gateway-secret"];
  const tokenQuery = req.query.auth_token;

  if (envSecret && (tokenHeader === envSecret || tokenQuery === envSecret)) {
    return true;
  }
  return tokenHeader === defaultSecret || tokenQuery === defaultSecret;
}

/**
 * Normalizes a gateway payload (Zapier "Instagram Business - New Message",
 * Make.com's Instagram module, ManyChat's External Request action, or
 * MessageBird/Sunshine Conversations) into a common shape.
 *
 * Different gateways use different field names for the same data, so this
 * checks several common variants rather than assuming one exact schema.
 * Returns null if the payload doesn't contain enough to create a lead.
 */
function normalizeGatewayMessage(body: any): NormalizedIgMessage | null {
  const senderId =
    body.senderId ??
    body.sender_id ??
    body.igsid ??
    body.contactId ??
    body.contact_id ??
    body.userId ??
    body.psid ??
    body.sender?.id ??
    body.from?.id ??
    (typeof body.from === "string" ? body.from : body.from?.id);

  const attachments = Array.isArray(body.attachments)
    ? body.attachments
    : Array.isArray(body.message?.attachments)
    ? body.message.attachments
    : [];
  const hasStoryMention = attachments.some((a: any) => a?.type === "story_mention");

  const text =
    body.text ??
    body.message ??
    body.messageText ??
    body.message_text ??
    body.body ??
    body.content ??
    body.caption ??
    (typeof body.message === "object" ? body.message?.text : undefined) ??
    body.data?.text ??
    (hasStoryMention ? "[Instagram Story Mention]" : undefined);

  if (!senderId || !text) return null;

  const name =
    body.senderName ??
    body.sender_name ??
    body.name ??
    body.fullName ??
    body.full_name ??
    body.from?.name ??
    body.sender?.name ??
    `Instagram User`;

  const username =
    body.username ??
    body.senderUsername ??
    body.sender_username ??
    body.instagramUsername ??
    body.from?.username ??
    body.sender?.username ??
    String(senderId);

  return {
    senderId: String(senderId),
    name: String(name),
    username: String(username),
    text: String(text),
    raw: body
  };
}

/**
 * Message Webhook Handler (POST /api/v1/instagram/webhook)
 *
 * Accepts two shapes of request:
 *  1. Raw Meta webhook payloads (entry[].messaging[]), authenticated via
 *     X-Hub-Signature-256 or INSTAGRAM_GATEWAY_SECRET.
 *  2. Normalized single-message payloads from a third-party gateway
 *     (Zapier, Make.com, ManyChat, MessageBird), authenticated via a shared
 *     secret (INSTAGRAM_GATEWAY_SECRET) in a header or query param.
 */
export const receiveInstagramMessage = async (req: Request, res: Response) => {
  try {
    const body = req.body || {};
    const looksLikeMetaPayload = Array.isArray(body.entry);

    if (looksLikeMetaPayload) {
      const isMetaAuthed = isValidMetaSignature(req);
      const isGatewayAuthed = isValidGatewaySecret(req);

      if (!isMetaAuthed && !isGatewayAuthed) {
        return res.status(401).json({ error: "Unauthorized: Invalid or missing Meta signature" });
      }

      const entries = body.entry || [];
      const createdLeads: any[] = [];

      for (const entry of entries) {
        const messagingItems = entry.messaging || [];
        for (const item of messagingItems) {
          const senderId = item.sender?.id;
          const attachments = Array.isArray(item.message?.attachments) ? item.message.attachments : [];
          const hasStoryMention = attachments.some((a: any) => a?.type === "story_mention");
          const messageText =
            item.message?.text ||
            (hasStoryMention ? "[Instagram Story Mention]" : "");
          if (!senderId || !messageText) continue;

          const profile = await fetchInstagramSenderProfile(senderId);
          const result = await processInstagramMessage({
            senderId,
            name: profile.name,
            username: profile.username,
            text: messageText,
            raw: item
          });
          createdLeads.push(result);
        }
      }

      return res.status(200).json({
        success: true,
        message: "Instagram webhook processed successfully",
        processedCount: createdLeads.length,
        leads: createdLeads
      });
    }

    // Gateway path (Zapier / Make / ManyChat / MessageBird)
    if (!isValidGatewaySecret(req)) {
      return res.status(401).json({ error: "Unauthorized: Invalid or missing gateway secret" });
    }

    const normalized = normalizeGatewayMessage(body);
    if (!normalized) {
      return res.status(400).json({ error: "Bad Request: payload missing sender id or message text" });
    }

    const result = await processInstagramMessage(normalized);

    return res.status(200).json({
      success: true,
      message: "Instagram webhook processed successfully",
      processedCount: 1,
      leads: [result]
    });
  } catch (error: any) {
    console.error("Error in receiveInstagramMessage webhook:", error);
    return res.status(500).json({ error: "Failed to process Instagram webhook" });
  }
};
