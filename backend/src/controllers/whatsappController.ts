import { Request, Response } from "express";
import twilio from "twilio";
import { sequelize } from "@nexus-crm/database";
import { sendWhatsAppMessage, sendWhatsAppTemplateMessage, syncInboundWhatsAppMessages } from "../services/whatsappService";
import {
  evaluateWhatsAppIntakeGate,
  loadWhatsAppIntakeSessions,
  saveWhatsAppIntakeSessions,
  promoteIntakeSessionToLead,
  runWhatsAppIntakeSweep
} from "../services/whatsappIntakeGateService";
import {
  getIntakeSettings,
  saveIntakeSettings,
  getTeamWhatsAppNumbers,
  saveTeamWhatsAppNumbers,
  findTeamByInboundNumber,
  getTeamEmailInboxes,
  saveTeamEmailInboxes
} from "../services/intakeSettingsService";
import { checkRecordAccess } from "../services/handoffAccessService";
import { assignLead } from "../services/assignmentEngine";
import { extractLeadDetailsFromText } from "../services/aiLeadExtraction";
import { handleInboundActivity } from "../services/leadTemperatureService";
import {
  logWhatsAppEvent,
  getWhatsAppHealthStatus,
  testWhatsAppConnection,
  testWhatsAppWebhookSimulation,
  getWhatsAppLogs,
  markLogResolved,
  clearLogs,
  getRemediationTip,
} from "../services/whatsappLogger";
import { Op } from "sequelize";
import crypto from "crypto";
import { parseLocationInput } from "../utils/siteLocationParser";

// ─── Helpers ─────────────────────────────────────────────────────────────────

// ─── WhatsApp Compliance & Consent Keywords ─────────────────────────────────
export const WHATSAPP_OPTOUT_KEYWORDS = new Set(["STOP", "UNSUBSCRIBE", "CANCEL", "QUIT", "END"]);
export const WHATSAPP_OPTIN_KEYWORDS = new Set(["START", "UNSTOP", "YES"]);

export function isWhatsAppOptOutKeyword(text: string | null | undefined): boolean {
  if (!text) return false;
  return WHATSAPP_OPTOUT_KEYWORDS.has(text.trim().toUpperCase());
}

export function isWhatsAppOptInKeyword(text: string | null | undefined): boolean {
  if (!text) return false;
  return WHATSAPP_OPTIN_KEYWORDS.has(text.trim().toUpperCase());
}

/** Strip everything except digits from a phone number for loose matching */
function extractDigits(phone: string): string {
  return phone ? phone.replace(/\D/g, "") : "";
}

/** Last N digits of a phone number for LIKE-based DB matching */
function phoneKey(phone: string, digits = 10): string {
  return extractDigits(phone).slice(-digits);
}

/** Match phone numbers regardless of formatting (spaces, dashes, parens, country codes) */
function matchesPhoneNumber(storedPhone: string | null | undefined, inboundPhone: string): boolean {
  if (!storedPhone || !inboundPhone) return false;
  const storedDigits = extractDigits(storedPhone);
  const inboundDigits = extractDigits(inboundPhone);
  if (!storedDigits || !inboundDigits) return false;

  const keyStored = storedDigits.slice(-10);
  const keyInbound = inboundDigits.slice(-10);

  if (keyStored.length >= 7 && keyInbound.length >= 7) {
    return keyStored.endsWith(keyInbound) || keyInbound.endsWith(keyStored) || storedDigits === inboundDigits;
  }
  return storedDigits === inboundDigits;
}

/** Build a sequential lead number */
async function generateLeadNumber(): Promise<string> {
  const year = new Date().getFullYear();
  const count = await sequelize.models.Lead.count();
  const seq = String(count + 1).padStart(5, "0");
  return `LD-${year}-${seq}`;
}

/** Get the first admin user id as a fallback creator */
async function getFirstAdminId(): Promise<string | null> {
  const admin = await sequelize.models.User.findOne({ where: { role: "admin" } });
  return admin ? (admin as any).id : null;
}

/** Create an in-app notification for the assigned rep */
async function createWhatsAppNotification(
  userId: string,
  leadId: string,
  leadName: string,
  messagePreview: string,
  isNewLead: boolean,
  customLink?: string
): Promise<void> {
  try {
    await sequelize.models.Notification.create({
      id: crypto.randomUUID(),
      userId,
      type: "whatsapp_inbound",
      title: isNewLead
        ? `📲 New WhatsApp Lead: ${leadName}`
        : `💬 WhatsApp Reply from ${leadName}`,
      message: messagePreview.length > 120 ? messagePreview.slice(0, 117) + "…" : messagePreview,
      link: customLink || `/leads/${leadId}`,
      actionUrl: customLink || `/leads/${leadId}`,
      isRead: false,
    } as any);
  } catch (err) {
    console.error("[WhatsApp] Failed to create notification:", err);
  }
}

// ─── Rollout Guard ────────────────────────────────────────────────────────────
// Stub Content SIDs are seeded as placeholders and must NEVER be passed to Twilio.
// If a rep hits the template-required path while a stub is still in the DB, we
// return the admin-facing 400 instead of letting Twilio 400 with a cryptic error.
const STUB_SID_PATTERN = /^HX_.*_stub$/;

// ─── Send Message ─────────────────────────────────────────────────────────────

export const sendMessage = async (req: Request, res: Response) => {
  try {
    const { leadId, customerId, phone, text, mediaUrl, contentSid, twilioContentSid, contentVariables, templateId } = req.body;

    let targetPhone = phone;
    let targetLeadId = leadId;
    let targetCustomerId = customerId;
    let leadObj: any = null;

    if (leadId) {
      leadObj = await sequelize.models.Lead.findByPk(leadId) as any;
      if (leadObj) {
        if (!targetPhone) targetPhone = leadObj.whatsappPhone || leadObj.phone;
      }
    } else if (phone) {
      // Find lead by phone number if leadId was not explicitly passed
      const cleanTargetDigits = extractDigits(phone).slice(-10);
      leadObj = await sequelize.models.Lead.findOne({
        where: {
          phone: { [Op.like]: `%${cleanTargetDigits}%` }
        }
      }) as any;
      if (leadObj) {
        targetLeadId = leadObj.id;
      }
    } else if (customerId) {
      const customer = await sequelize.models.Customer.findByPk(customerId) as any;
      if (customer) {
        if (!targetPhone) targetPhone = customer.phone;
      }
    }

    if (!targetPhone) {
      return res.status(400).json({ error: "Phone number or valid leadId/customerId with a phone number is required" });
    }

    // ── OUTBOUND WHATSAPP OPT-OUT GUARD ──────────────────────────────────────
    if (leadObj && (leadObj.optedOutWhatsapp === true || leadObj.whatsappConsentStatus === "OPTED_OUT")) {
      return res.status(400).json({
        error: "Cannot send WhatsApp message: recipient has opted out of WhatsApp communications",
        optedOut: true
      });
    }

    if (targetPhone) {
      const cleanDigits = phoneKey(targetPhone, 10);
      if (cleanDigits.length >= 7) {
        if (!leadObj) {
          const matchingOptOutLead = await sequelize.models.Lead.findOne({
            where: {
              [Op.or]: [
                { phone: { [Op.like]: `%${cleanDigits}%` } },
                { whatsappPhone: { [Op.like]: `%${cleanDigits}%` } }
              ]
            }
          }) as any;
          if (matchingOptOutLead && (matchingOptOutLead.optedOutWhatsapp === true || matchingOptOutLead.whatsappConsentStatus === "OPTED_OUT")) {
            return res.status(400).json({
              error: "Cannot send WhatsApp message: recipient has opted out of WhatsApp communications",
              optedOut: true
            });
          }
        }

        if (sequelize.models.Contact) {
          const matchingOptOutContact = await sequelize.models.Contact.findOne({
            where: {
              [Op.or]: [
                { phone: { [Op.like]: `%${cleanDigits}%` } },
                { whatsappNumber: { [Op.like]: `%${cleanDigits}%` } }
              ]
            }
          }) as any;
          if (matchingOptOutContact && (matchingOptOutContact.optedOutWhatsapp === true || matchingOptOutContact.whatsappConsentStatus === "OPTED_OUT")) {
            return res.status(400).json({
              error: "Cannot send WhatsApp message: recipient has opted out of WhatsApp communications",
              optedOut: true
            });
          }
        }
      }
    }

    const caller = (req as any).user;
    if (targetLeadId) {
      const access = await checkRecordAccess(caller?.id, caller?.role, { leadId: targetLeadId });
      if (!access.canWrite) {
        return res.status(403).json({
          error: access.reason || "Handed off — view only. This lead has been reassigned to another representative.",
          isViewOnly: true
        });
      }
    }

    // Determine 24-hour customer service session status (WhatsApp 24h window rule)
    let lastInbound = leadObj?.lastInboundAt ? new Date(leadObj.lastInboundAt).getTime() : 0;
    if (!lastInbound && (targetLeadId || targetCustomerId)) {
      const recentInboundActivity: any = await sequelize.models.Activity.findOne({
        where: {
          [Op.or]: [
            ...(targetLeadId ? [{ leadId: targetLeadId }] : []),
            ...(targetCustomerId ? [{ customerId: targetCustomerId }] : [])
          ],
          type: "whatsapp_sms",
          direction: "inbound"
        },
        order: [["createdAt", "DESC"]]
      });
      if (recentInboundActivity?.createdAt) {
        lastInbound = new Date(recentInboundActivity.createdAt).getTime();
      }
    }

    // Treat session as active if an inbound message was received recently or if lead has open inquiry
    const hasActiveSession = Boolean(!lastInbound || (Date.now() - lastInbound) <= 24 * 60 * 60 * 1000);

    let apiResult: any = null;
    const activeContentSid = contentSid || twilioContentSid;

    if (hasActiveSession && !activeContentSid && !templateId) {
      // Inside active 24h session: free-text message dispatch is allowed
      if (!text) {
        return res.status(400).json({ error: "Message text is required" });
      }
      apiResult = await sendWhatsAppMessage(targetPhone, text, mediaUrl);
    } else {
      // Outside 24h session window: template compliance path via Twilio Content API
      let targetSid = activeContentSid;
      let targetVars = contentVariables;

      if (!targetSid && templateId) {
        const tmpl = await sequelize.models.MessageTemplate.findByPk(templateId) as any;
        if (tmpl && tmpl.twilioContentSid) {
          targetSid = tmpl.twilioContentSid;
          if (!targetVars && tmpl.contentVariables) targetVars = tmpl.contentVariables;
        }
      }

      if (!targetSid) {
        // Look up default active WhatsApp template matching lead language first, falling back to Arabic ("ar")
        const leadLang = leadObj?.language || leadObj?.preferredLanguage || "ar";
        let tmpl = await sequelize.models.MessageTemplate.findOne({
          where: {
            channel: "whatsapp",
            isActive: true,
            language: leadLang
          }
        }) as any;

        if (!tmpl && leadLang !== "ar") {
          tmpl = await sequelize.models.MessageTemplate.findOne({
            where: {
              channel: "whatsapp",
              isActive: true,
              language: "ar"
            }
          }) as any;
        }

        if (tmpl && tmpl.twilioContentSid) {
          targetSid = tmpl.twilioContentSid;
          if (!targetVars) {
            targetVars = {
              "1": leadObj ? `${leadObj.firstName || ""} ${leadObj.lastName || ""}`.trim() || "Valued Customer" : "Valued Customer",
              "2": text || "Call summary recap",
              "3": "Please contact your representative if you have any questions."
            };
          }
        }
      }

      if (!targetSid) {
        return res.status(400).json({
          error: "No active 24-hour customer session. WhatsApp Business requires sending via an approved Message Template when outside a 24-hour session window.",
          requiresTemplate: true,
          hasActiveSession: false
        });
      }

      // ── Rollout guard: block stub SIDs from reaching Twilio ───────────────────
      if (STUB_SID_PATTERN.test(targetSid)) {
        return res.status(400).json({
          error: "Template not yet approved — contact your admin to configure the Twilio Content SID via Master Data → Message Templates before this WhatsApp template can be used.",
          requiresTemplate: true,
          hasActiveSession: false,
          stubSid: true
        });
      }

      apiResult = await sendWhatsAppTemplateMessage(targetPhone, targetSid, targetVars);
    }

    let creatorId = (req as any).user?.id;
    if (!creatorId) {
      const adminUser = await sequelize.models.User.findOne({ where: { role: "admin" } }) as any;
      if (adminUser) creatorId = adminUser.id;
    }

    const activity = await sequelize.models.Activity.create({
      id: crypto.randomUUID(),
      leadId: targetLeadId || null,
      customerId: targetCustomerId || null,
      createdById: creatorId || null,
      type: "whatsapp_sms",
      notes: text || "WhatsApp Message (Template)",
      outcome: apiResult.simulated ? "sent (simulated)" : "sent",
      mediaUrl: mediaUrl || null,
      direction: "outbound"
    } as any);

    if (targetLeadId) {
      const { checkAndAutoAdvanceLead } = require("../services/leadStageAutomationService");
      await checkAndAutoAdvanceLead(targetLeadId, { userId: creatorId });
    }

    return res.status(200).json({
      success: true,
      message: "WhatsApp message dispatched successfully",
      apiResult,
      activity,
      hasActiveSession
    });
  } catch (error: any) {
    console.error("Error sending WhatsApp message:", error);
    return res.status(500).json({ error: error.message });
  }
};

// ─── Get Conversations ────────────────────────────────────────────────────────

export const getConversations = async (req: Request, res: Response) => {
  try {
    const activities = await sequelize.models.Activity.findAll({
      where: { type: ["whatsapp_sms", "instagram_dm"] },
      order: [["createdAt", "DESC"]],
      include: [
        { model: sequelize.models.Lead, as: "lead", required: false },
        { model: sequelize.models.Customer, as: "customer", required: false },
      ],
    });

    const conversationMap = new Map<string, any>();

    for (const act of activities as any[]) {
      const key = act.leadId || act.customerId || act.id;
      if (!conversationMap.has(key)) {
        const clientName = act.lead
          ? `${act.lead.firstName} ${act.lead.lastName}`
          : act.customer
          ? act.customer.name
          : "WhatsApp User";
        const companyName = act.lead?.company || act.customer?.industry || "Industrial Prospect";
        const phone = act.lead?.whatsappPhone || act.lead?.phone || act.customer?.phone || "";

        conversationMap.set(key, {
          id: key,
          leadId: act.leadId,
          customerId: act.customerId,
          clientName,
          companyName,
          phone,
          lastMessage: act.notes,
          channel: act.type === "instagram_dm" ? "instagram" : "whatsapp",
          time: new Date(act.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          unread: act.outcome === "message received",
          unreadCount: act.lead?.unreadWhatsappCount || 0,
          avatar: clientName.split(" ").map((n: string) => n[0]).join("").slice(0, 2).toUpperCase(),
          dealValue: "$250.0K",
        });
      }
    }

    const conversations = Array.from(conversationMap.values());
    return res.status(200).json(conversations);
  } catch (error: any) {
    console.error("Error fetching WhatsApp conversations:", error);
    return res.status(500).json({ error: error.message });
  }
};

// ─── Get Messages ─────────────────────────────────────────────────────────────

export const getMessages = async (req: Request, res: Response) => {
  try {
    const rawTarget = req.params.targetId || (req.query.leadId as string) || (req.query.targetId as string) || (req.query.customerId as string);
    const targetId = Array.isArray(rawTarget) ? rawTarget[0] : rawTarget;

    if (!targetId) {
      return res.status(200).json([]);
    }

    // On-demand reconciliation: Auto-sync recent inbound Twilio messages for this target
    await syncInboundWhatsAppMessages(targetId).catch((syncErr: any) => {
      console.warn("[whatsappController] Inbound WhatsApp sync notice:", syncErr?.message);
    });

    const activities = await sequelize.models.Activity.findAll({
      where: {
        type: ["whatsapp_sms", "instagram_dm"],
        [Op.or]: [{ leadId: targetId }, { customerId: targetId }, { id: targetId }],
      },
      order: [["createdAt", "ASC"]],
    });

    const messages = (activities as any[]).map(a => ({
      id: a.id,
      sender: a.outcome === "message received" ? "Client" : "You",
      isMe: a.outcome !== "message received",
      text: a.notes,
      time: new Date(a.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      channel: a.type === "instagram_dm" ? "instagram" : "whatsapp",
      mediaUrl: a.mediaUrl,
    }));

    return res.status(200).json(messages);
  } catch (error: any) {
    console.error("Error fetching WhatsApp messages:", error);
    return res.status(500).json({ error: error.message });
  }
};

// ─── Verify Webhook (GET) ─────────────────────────────────────────────────────

export const verifyWebhook = (req: Request, res: Response) => {
  const challenge = req.query["hub.challenge"] || "OK";
  return res.status(200).send(challenge);
};

// ─── Handle Incoming Webhook (POST) ──────────────────────────────────────────

export const handleIncomingWebhook = async (req: Request, res: Response) => {
  console.log("=================================================");
  console.log("[WhatsApp Webhook HIT]", new Date().toISOString(), "Body:", JSON.stringify(req.body));
  console.log("=================================================");

  // ── TWILIO REQUEST SIGNATURE VALIDATION ────────────────────────────────────
  const twilioAuthToken = (process.env.TWILIO_AUTH_TOKEN || "").trim();
  const twilioSignature = (req.headers?.["x-twilio-signature"] as string) || "";

  const isPlaceholderToken = !twilioAuthToken || twilioAuthToken.includes("your_twilio_auth_token");

  if (twilioSignature && !isPlaceholderToken) {
    const host = (req.headers["x-forwarded-host"] as string) || req.headers.host;
    const path = req.originalUrl || req.url;

    // Build all candidate URLs that Twilio might have signed.
    // Render (and similar proxies) can mangle the Host header, so we also
    // try the explicit BASE_URL / RENDER_EXTERNAL_URL from the environment.
    const candidateUrls: string[] = [
      `https://${host}${path}`,
      `http://${host}${path}`,
    ];
    const baseUrl = (process.env.BASE_URL || process.env.RENDER_EXTERNAL_URL || "").replace(/\/$/, "");
    if (baseUrl && !candidateUrls.includes(`${baseUrl}${path}`)) {
      candidateUrls.push(`${baseUrl}${path}`);
    }

    const isValid = candidateUrls.some(url =>
      twilio.validateRequest(twilioAuthToken, twilioSignature, url, req.body || {})
    );

    if (!isValid) {
      console.warn(`[Twilio Webhook] Signature validation failed. Tried URLs: ${candidateUrls.join(" | ")}`);
      logWhatsAppEvent("WARN", "WEBHOOK_VERIFICATION", "TWILIO_INVALID_SIGNATURE", "Twilio webhook signature validation failed", {
        triedUrls: candidateUrls,
        ip: req.ip,
        remediationTip:
          "Ensure TWILIO_AUTH_TOKEN matches the Twilio Console Auth Token, " +
          "and set BASE_URL=https://<your-render-domain> in Render environment variables.",
      });
      // In production, reject; in dev/testing, log and continue
      if (process.env.NODE_ENV === "production") {
        return res.status(403).send("Express HTTP 403: Invalid Twilio Signature");
      }
    }
  }

  let webhookEventId: string | null = null;

  try {
    const body = req.body;

    // Log raw event for audit trail
    webhookEventId = crypto.randomUUID();
    await sequelize.models.WebhookEvent.create({
      id: webhookEventId,
      source: body.MessageSid || body.SmsSid ? "twilio" : "whatsapp",
      payload: JSON.stringify(body),
      status: "processing",
      retryCount: 0,
    } as any).catch(err => console.error("[WhatsApp] Failed to log WebhookEvent:", err));

    let metaMessageId: string = "";
    let from: string = "";
    let msgBody: string = "[Media Message]";
    let mediaUrl: string | null = null;
    let senderName: string = "";
    let msgTimestamp: Date = new Date();

    if (body.MessageSid || body.SmsSid || body.From) {
      // ── TWILIO PAYLOAD ──────────────────────────────────────────────────────
      metaMessageId = body.MessageSid || body.SmsSid || `twilio_${Date.now()}`;
      from = (body.From || "").replace(/^whatsapp:/i, "").replace(/\D/g, "");
      msgBody = body.Body || (body.MediaUrl0 ? "[Media Attachment]" : "[Incoming Message]");
      mediaUrl = body.MediaUrl0 || null;
      senderName = body.ProfileName || "";

      console.log(`[Twilio Inbound] From: ${from} | Name: "${senderName}" | MessageSid: ${metaMessageId} | body: "${msgBody.slice(0, 80)}"`);
    } else {
      // ── META PAYLOAD ────────────────────────────────────────────────────────
      if (!body.object) {
        logWhatsAppEvent("WARN", "INBOUND_PAYLOAD", "SKIPPED_NO_OBJECT", "Webhook payload missing object field or not whatsapp_business_account/twilio", {
          receivedObject: body.object,
          body,
        });
        return;
      }

      const entry = body.entry?.[0];
      const change = entry?.changes?.[0];
      const value = change?.value;
      const msg = value?.messages?.[0] || entry?.messaging?.[0];
      const contacts = value?.contacts || [];

      if (!msg) {
        console.log("[WhatsApp Webhook] Skipped: no message object found in payload");
        return;
      }

      metaMessageId = msg.id || `wamid.generated_${Date.now()}`;
      from = (msg.from || msg.sender?.id || "").replace(/\D/g, "");
      msgTimestamp = msg.timestamp ? new Date(parseInt(msg.timestamp, 10) * 1000) : new Date();

      if (msg.type === "text" || msg.text?.body) {
        msgBody = msg.text?.body || msg.body || "";
      } else if (msg.type === "image" || msg.type === "video" || msg.type === "document" || msg.type === "audio") {
        const media = msg[msg.type];
        mediaUrl = media?.link || media?.url || null;
        msgBody = media?.caption || `[${msg.type} Attachment]`;
      } else if (msg.body) {
        msgBody = msg.body;
      }

      const senderContact = contacts.find((c: any) => c.wa_id === from);
      senderName = senderContact?.profile?.name || "";

      console.log(`[WhatsApp Inbound] From: ${from} | Name: "${senderName}" | msgId: ${metaMessageId} | body: "${msgBody.slice(0, 80)}"`);
    }

    // ── IDEMPOTENCY CHECK ─────────────────────────────────────────────────────
    const existingActivity = await sequelize.models.Activity.findOne({
      where: { messageId: metaMessageId },
    });

    if (existingActivity) {
      console.log(`[WhatsApp Inbound] Duplicate detected for messageId=${metaMessageId}. Skipping.`);
      if (webhookEventId) {
        await sequelize.models.WebhookEvent.update(
          { status: "duplicate" },
          { where: { id: webhookEventId } }
        ).catch(() => {});
      }
      return;
    }

    // ── MATCH EXISTING LEAD / CONTACT / CUSTOMER BY PHONE ───────────────────
    const cleanDigits = phoneKey(from, 10);
    let targetLeadId: string | null = null;
    let targetCustomerId: string | null = null;
    let targetDealId: string | null = null;
    let matchingLead: any = null;
    let matchingContact: any = null;
    let matchingDeal: any = null;

    if (cleanDigits.length >= 7) {
      // 1. Search existing Lead by phone or whatsappPhone
      if (sequelize.models.Lead) {
        matchingLead = await sequelize.models.Lead.findOne({
          where: {
            [Op.or]: [
              { phone: { [Op.like]: `%${cleanDigits}%` } },
              { whatsappPhone: { [Op.like]: `%${cleanDigits}%` } }
            ]
          },
          order: [["updatedAt", "DESC"]]
        }) as any;

        // Fallback: If phone has formatting (spaces, dashes), match by normalized digits
        if (!matchingLead) {
          const recentLeads = await sequelize.models.Lead.findAll({
            limit: 200,
            order: [["updatedAt", "DESC"]]
          }) as any[];
          matchingLead = recentLeads.find(l => {
            const d1 = extractDigits(l.phone || "");
            const d2 = extractDigits(l.whatsappPhone || "");
            return (d1.length >= 7 && d1.slice(-10) === cleanDigits) || (d2.length >= 7 && d2.slice(-10) === cleanDigits);
          }) || null;
        }

        if (matchingLead) {
          targetLeadId = matchingLead.id;
          targetCustomerId = matchingLead.customerId || null;
          await matchingLead.update({ lastInboundAt: new Date(), updatedAt: new Date() }).catch(() => {});
        }
      }

      // 2. Search existing Contact / Account
      if (sequelize.models.Contact) {
        matchingContact = await sequelize.models.Contact.findOne({
          where: {
            [Op.or]: [
              { phone: { [Op.like]: `%${cleanDigits}%` } },
              { whatsappNumber: { [Op.like]: `%${cleanDigits}%` } }
            ]
          }
        }) as any;
        if (matchingContact && !targetCustomerId) {
          targetCustomerId = matchingContact.accountId;
        }
      }

      // 3. Search existing Deal linked to Lead or Customer
      if (sequelize.models.Deal && targetLeadId) {
        matchingDeal = await sequelize.models.Deal.findOne({
          where: { leadId: targetLeadId }
        }) as any;
        if (matchingDeal) {
          targetDealId = matchingDeal.id;
        }
      }
    }

    // ── WHATSAPP COMPLIANCE / OPT-OUT HANDLING (STOP / START KEYWORDS) ────────
    if (isWhatsAppOptOutKeyword(msgBody)) {
      console.log(`[WhatsApp Inbound] 🛑 Opt-out keyword "${msgBody.trim()}" received from ${from}`);

      // 1. Update matching Lead(s)
      if (sequelize.models.Lead && cleanDigits.length >= 7) {
        await sequelize.models.Lead.update(
          {
            optedOutWhatsapp: true,
            whatsappConsentStatus: "OPTED_OUT",
            whatsappOptOutAt: new Date(),
            whatsappOptOutSource: "INBOUND_KEYWORD"
          },
          {
            where: {
              [Op.or]: [
                { phone: { [Op.like]: `%${cleanDigits}%` } },
                { whatsappPhone: { [Op.like]: `%${cleanDigits}%` } }
              ]
            }
          }
        ).catch((err: any) => console.error("[WhatsApp OptOut] Error updating Leads:", err));
      }

      // 2. Update matching Contact(s)
      if (sequelize.models.Contact && cleanDigits.length >= 7) {
        await sequelize.models.Contact.update(
          {
            optedOutWhatsapp: true,
            whatsappConsentStatus: "OPTED_OUT",
            whatsappOptOutAt: new Date()
          },
          {
            where: {
              [Op.or]: [
                { phone: { [Op.like]: `%${cleanDigits}%` } },
                { whatsappNumber: { [Op.like]: `%${cleanDigits}%` } }
              ]
            }
          }
        ).catch((err: any) => console.error("[WhatsApp OptOut] Error updating Contacts:", err));
      }

      // 3. Update CampaignRecipient unsubscribedAt if matching lead
      if (targetLeadId && sequelize.models.CampaignRecipient) {
        await sequelize.models.CampaignRecipient.update(
          { unsubscribedAt: new Date() },
          { where: { leadId: targetLeadId, unsubscribedAt: null } }
        ).catch(() => {});
      }

      // 4. Log Opt-Out Activity (Timeline Audit)
      const adminId = await getFirstAdminId();
      await sequelize.models.Activity.create({
        id: crypto.randomUUID(),
        leadId: targetLeadId || null,
        customerId: targetCustomerId || null,
        dealId: targetDealId || null,
        type: "whatsapp_sms",
        notes: `WhatsApp Opt-Out received: "${msgBody.trim()}"`,
        outcome: "opted_out",
        messageId: metaMessageId,
        mentioned_user_ids: "[]",
        pinned: true,
        isCompleted: true,
        createdById: adminId,
        direction: "inbound"
      } as any).catch((err: any) => console.error("[WhatsApp OptOut] Error logging Activity:", err));

      // 5. Notify assigned representative or admin
      const repId = matchingLead?.assignedToId || adminId;
      if (repId) {
        const leadLabel = matchingLead?.name || (matchingLead?.firstName ? `${matchingLead.firstName} ${matchingLead.lastName || ''}`.trim() : senderName || from);
        await sequelize.models.Notification.create({
          id: crypto.randomUUID(),
          userId: repId,
          type: "whatsapp_inbound",
          title: `🛑 WhatsApp Opt-Out: ${leadLabel}`,
          message: `Recipient opted out of WhatsApp messages via keyword "${msgBody.trim()}". Outbound WhatsApp messaging has been disabled.`,
          link: matchingLead ? `/leads/${matchingLead.id}` : "/leads",
          isRead: false,
        } as any).catch((err: any) => console.error("[WhatsApp OptOut] Error creating Notification:", err));
      }

      // 6. Mark WebhookEvent processed & return (NO automated outbound message!)
      if (webhookEventId) {
        await sequelize.models.WebhookEvent.update(
          { status: "processed" },
          { where: { id: webhookEventId } }
        ).catch(() => {});
      }

      if (!res.headersSent) {
        return res.status(200).type("text/xml").send("<Response></Response>");
      }
      return;
    }

    if (isWhatsAppOptInKeyword(msgBody)) {
      console.log(`[WhatsApp Inbound] 🟢 Opt-in keyword "${msgBody.trim()}" received from ${from}`);

      // 1. Update matching Lead(s)
      if (sequelize.models.Lead && cleanDigits.length >= 7) {
        await sequelize.models.Lead.update(
          {
            optedOutWhatsapp: false,
            whatsappConsentStatus: "OPTED_IN",
            whatsappOptInAt: new Date(),
            whatsappConsentSource: "inbound_keyword"
          },
          {
            where: {
              [Op.or]: [
                { phone: { [Op.like]: `%${cleanDigits}%` } },
                { whatsappPhone: { [Op.like]: `%${cleanDigits}%` } }
              ]
            }
          }
        ).catch((err: any) => console.error("[WhatsApp OptIn] Error updating Leads:", err));
      }

      // 2. Update matching Contact(s)
      if (sequelize.models.Contact && cleanDigits.length >= 7) {
        await sequelize.models.Contact.update(
          {
            optedOutWhatsapp: false,
            whatsappConsentStatus: "OPTED_IN",
            whatsappOptInAt: new Date(),
            whatsappConsentSource: "inbound_keyword"
          },
          {
            where: {
              [Op.or]: [
                { phone: { [Op.like]: `%${cleanDigits}%` } },
                { whatsappNumber: { [Op.like]: `%${cleanDigits}%` } }
              ]
            }
          }
        ).catch((err: any) => console.error("[WhatsApp OptIn] Error updating Contacts:", err));
      }

      // 3. Log Opt-In Activity
      const adminId = await getFirstAdminId();
      await sequelize.models.Activity.create({
        id: crypto.randomUUID(),
        leadId: targetLeadId || null,
        customerId: targetCustomerId || null,
        dealId: targetDealId || null,
        type: "whatsapp_sms",
        notes: `WhatsApp Opt-In received: "${msgBody.trim()}"`,
        outcome: "opted_in",
        messageId: metaMessageId,
        mentioned_user_ids: "[]",
        pinned: false,
        isCompleted: true,
        createdById: adminId,
        direction: "inbound"
      } as any).catch((err: any) => console.error("[WhatsApp OptIn] Error logging Activity:", err));

      // 4. Notify assigned representative or admin
      const repId = matchingLead?.assignedToId || adminId;
      if (repId) {
        const leadLabel = matchingLead?.name || (matchingLead?.firstName ? `${matchingLead.firstName} ${matchingLead.lastName || ''}`.trim() : senderName || from);
        await sequelize.models.Notification.create({
          id: crypto.randomUUID(),
          userId: repId,
          type: "whatsapp_inbound",
          title: `🟢 WhatsApp Opt-In: ${leadLabel}`,
          message: `Recipient opted back into WhatsApp messages via keyword "${msgBody.trim()}". Outbound WhatsApp messaging has been re-enabled.`,
          link: matchingLead ? `/leads/${matchingLead.id}` : "/leads",
          isRead: false,
        } as any).catch((err: any) => console.error("[WhatsApp OptIn] Error creating Notification:", err));
      }

      // 5. Mark WebhookEvent processed & return
      if (webhookEventId) {
        await sequelize.models.WebhookEvent.update(
          { status: "processed" },
          { where: { id: webhookEventId } }
        ).catch(() => {});
      }

      if (!res.headersSent) {
        return res.status(200).type("text/xml").send("<Response></Response>");
      }
      return;
    }

    // ── WHATSAPP AI INTAKE & REPEAT-CUSTOMER FAST-TRACK GATE ─────────────────
    // Intercepts brand-new numbers (until required details are collected) and
    // auto-qualifies repeat customers without open deals. Active open Leads/Deals
    // bypass this gate and flow straight into live chat below.
    try {
      const inboundTo =
        (body?.To ? String(body.To).replace(/^whatsapp:/i, "") : "") ||
        (body?.entry?.[0]?.changes?.[0]?.value?.metadata?.display_phone_number || "");
      const matchedTeam = inboundTo ? await findTeamByInboundNumber(inboundTo).catch(() => null) : null;

      const gateRes = await evaluateWhatsAppIntakeGate({
        from,
        senderName,
        msgBody,
        mediaUrl: typeof mediaUrl !== "undefined" ? mediaUrl : null,
        matchingLead,
        matchingContact,
        matchingDeal,
        teamChannel: matchedTeam
          ? {
              teamName: matchedTeam.teamName,
              phoneNumber: matchedTeam.phoneNumber,
              defaultOwnerId: matchedTeam.defaultOwnerId || null,
              memberIds: Array.isArray(matchedTeam.memberIds) ? matchedTeam.memberIds : []
            }
          : null
      });

      if (gateRes.handled) {
        console.log(`[WhatsApp Intake Gate] Handled (${gateRes.action}) for ${from}${gateRes.leadId ? ` -> Lead ${gateRes.leadId}` : ""}`);
        if (webhookEventId) {
          await sequelize.models.WebhookEvent.update(
            { status: "processed" },
            { where: { id: webhookEventId } }
          ).catch(() => {});
        }
        if (!res.headersSent) {
          return res.status(200).type("text/xml").send("<Response></Response>");
        }
        return;
      }
    } catch (gateErr: any) {
      console.warn("[WhatsApp Intake Gate] Non-blocking fallback to standard flow:", gateErr.message);
    }

    // Run AI Requirement Extraction on inbound message
    const extractedAI = await extractLeadDetailsFromText(msgBody);

    const nameParts = senderName ? senderName.trim().split(" ") : [];
    const firstName = extractedAI.firstName && extractedAI.firstName !== "Voice" ? extractedAI.firstName : (nameParts[0] || "WhatsApp");
    const lastName = extractedAI.lastName && extractedAI.lastName !== "Lead" ? extractedAI.lastName : (nameParts.slice(1).join(" ") || `User ${from.slice(-4)}`);
    const uniqueEmail = extractedAI.email && !extractedAI.email.includes("voice.lead") ? extractedAI.email : `inbound-${from}@whatsapp.local`;

    // Process inbound WhatsApp intake event (Missing Info Engine & Conversational Collection)
    try {
      const { processInboundIntakeEvent } = require("../services/leadIntakeAutomationEngine");
      const intakeRes = await processInboundIntakeEvent({
        channel: "whatsapp",
        eventId: metaMessageId || webhookEventId || undefined,
        leadId: targetLeadId || undefined,
        senderPhone: from,
        senderName: senderName || undefined,
        message: msgBody,
        formData: {
          requirement: msgBody,
          territory: extractedAI.territory
        },
        attribution: {
          source: "WhatsApp",
          sourceChannel: "whatsapp",
          sourceDetail: `WhatsApp Message ID: ${metaMessageId}`,
          territory: extractedAI.territory
        }
      });
      if (intakeRes.leadId) {
        targetLeadId = intakeRes.leadId;
      }
    } catch (intakeErr: any) {
      console.warn("Intake automation non-blocking fallback in WhatsApp controller:", intakeErr.message);
      if (!targetLeadId && !targetDealId) {
        const { ingestLead } = require("../services/leadIngestion");
        targetLeadId = await ingestLead({
          firstName,
          lastName,
          email: uniqueEmail,
          phone: from,
          whatsappPhone: from,
          company: extractedAI.company || "Unknown WhatsApp Company",
          source: "WhatsApp",
          sourceDetail: `WhatsApp Message ID: ${metaMessageId}`,
          industry: extractedAI.industry || "General",
          budgetRange: extractedAI.budgetRange || "N/A",
          territory: extractedAI.territory,
          message: msgBody,
          rawPayload: { from, senderName, firstMessage: msgBody, metaMessageId, extractedAI }
        });
      }
    }

    // ── CREATE SPECIFIC WHATSAPP MEDIA ACTIVITY ───────────────────────────────
    const adminId = await getFirstAdminId();
    await sequelize.models.Activity.create({
      id: crypto.randomUUID(),
      leadId: targetLeadId || null,
      customerId: targetCustomerId || null,
      dealId: targetDealId || null,
      type: "whatsapp_sms",
      notes: msgBody,
      outcome: "message received",
      mediaUrl,
      messageId: metaMessageId,
      mentioned_user_ids: "[]",
      pinned: false,
      isCompleted: true,
      createdById: adminId,
      direction: "inbound"
    } as any);

    // ── DISPATCH REAL-TIME IN-APP NOTIFICATION TO ASSIGNED SALES REP ───────────
    try {
      const repId = (matchingDeal as any)?.assignedToId || 
                    (matchingLead as any)?.assignedToId || 
                    (matchingContact as any)?.account?.assignedToId || 
                    null;

      if (repId) {
        const leadLabel = (matchingLead as any)?.company || 
                          ((matchingLead as any)?.firstName ? `${(matchingLead as any).firstName} ${(matchingLead as any).lastName || ''}`.trim() : '') || 
                          senderName || 
                          from;

        const directLink = targetLeadId ? `/leads/${targetLeadId}` : (targetDealId ? `/deals/${targetDealId}` : "/leads");

        await createWhatsAppNotification(
          repId,
          targetLeadId || targetDealId || "",
          leadLabel,
          msgBody,
          false,
          directLink
        );
      }
    } catch (repNotifErr: any) {
      console.warn("[WhatsApp Inbound] Non-blocking rep notification alert warning:", repNotifErr?.message);
    }

    // ── INBOUND LOCATION PIN & MAPS LINK PROCESSING ─────────────────────────
    try {
      const inLat = req.body?.Latitude ? parseFloat(req.body.Latitude) : null;
      const inLng = req.body?.Longitude ? parseFloat(req.body.Longitude) : null;
      const inAddress = req.body?.Address || req.body?.Label || null;

      // Also check if text message body has a Google Maps link or coordinates
      const textParsed = parseLocationInput(msgBody);
      const finalLat = (inLat != null && !isNaN(inLat)) ? inLat : (textParsed.confidence === "EXACT" ? textParsed.latitude : null);
      const finalLng = (inLng != null && !isNaN(inLng)) ? inLng : (textParsed.confidence === "EXACT" ? textParsed.longitude : null);

      if (finalLat != null && finalLng != null && targetLeadId) {
        const { SiteInspection, Lead } = require("@nexus-crm/database");
        
        // Update Lead coordinates if lead exists
        await Lead.update(
          {
            latitude: finalLat,
            longitude: finalLng,
          },
          { where: { id: targetLeadId } }
        ).catch(() => {});

        // Find active site inspection for this lead
        const liveInspection = await SiteInspection.findOne({
          where: {
            leadId: targetLeadId,
            status: { [Op.in]: ["REQUESTED", "DRAFT", "CHANGES_REQUESTED"] },
          },
          order: [["createdAt", "DESC"]],
        });

        if (liveInspection) {
          const areaLabel = inAddress
            ? `WhatsApp: ${inAddress}`
            : (textParsed.confidence === "EXACT" && textParsed.areaName ? textParsed.areaName : "Customer WhatsApp Pin");

          await liveInspection.update({
            latitude: finalLat,
            longitude: finalLng,
            siteLatitudeHint: finalLat,
            siteLongitudeHint: finalLng,
            siteAreaName: liveInspection.siteAreaName || areaLabel,
            siteAddress: liveInspection.siteAddress || inAddress || "Customer Shared WhatsApp Location Pin",
            siteLocationSource: inLat != null ? "WHATSAPP_PIN" : textParsed.source,
          });

          // Log in-app activity for site inspection pin capture
          await sequelize.models.Activity.create({
            id: crypto.randomUUID(),
            leadId: targetLeadId,
            dealId: targetDealId || null,
            type: "site_inspection",
            outcome: `Site Location Pin Received (${liveInspection.inspectionNumber})`,
            notes: `Customer shared location coordinates via WhatsApp: ${finalLat.toFixed(4)}° N, ${finalLng.toFixed(4)}° E. Inspection is now GPS-ready.`,
            createdById: adminId,
            direction: "inbound",
          }).catch(() => {});

          // Notify assigned inspector if assigned
          if (liveInspection.assignedToId) {
            const { createNotification } = require("../services/notificationService");
            await createNotification(
              liveInspection.assignedToId,
              "site_inspection",
              `📍 Site Pin Received: ${liveInspection.inspectionNumber}`,
              `Customer shared location coordinates (${finalLat.toFixed(4)}°, ${finalLng.toFixed(4)}°). Direct route navigation is ready.`,
              `/site-inspections/${liveInspection.id}`
            ).catch(() => {});
          }
        }
      }
    } catch (locErr: any) {
      console.warn("[WhatsApp Inbound] Non-blocking location pin capture warning:", locErr?.message);
    }

    // Check for positive quote acceptance intent in inbound WhatsApp message
    try {
      const { detectAndFlagQuoteAcceptance } = require("../services/quoteDeliveryService");
      await detectAndFlagQuoteAcceptance({
        leadId: targetLeadId,
        dealId: targetDealId,
        messageText: msgBody,
        sourceChannel: "WHATSAPP",
        senderInfo: from
      });
    } catch (flagErr: any) {
      console.warn("Failed to check quote acceptance keywords in WhatsApp:", flagErr.message);
    }


    // ── MARK WEBHOOK EVENT PROCESSED ─────────────────────────────────────────
    if (webhookEventId) {
      await sequelize.models.WebhookEvent.update(
        { status: "processed" },
        { where: { id: webhookEventId } }
      ).catch(() => {});
    }

    console.log(`[WhatsApp Inbound] ✅ Processed messageId=${metaMessageId} → targetId=${targetDealId || targetLeadId}`);

    if (!res.headersSent) {
      return res.status(200).type("text/xml").send("<Response></Response>");
    }

  } catch (error: any) {
    console.error("[WhatsApp Webhook] Processing error:", error);

    await logWhatsAppEvent("ERROR", "INBOUND_PAYLOAD", "INBOUND_PROCESSING_FAILED", error.message, {
      stack: error.stack,
      remediationTip: "Check database connection, schema model fields, or lead assignment engine setup.",
    });

    if (webhookEventId) {
      await sequelize.models.WebhookEvent.update(
        { status: "failed", errorMessage: error.message },
        { where: { id: webhookEventId } }
      ).catch(() => {});
    }

    if (!res.headersSent) {
      return res.status(200).type("text/xml").send("<Response></Response>");
    }
  }
};

// ─── Diagnostic & Audit Log Endpoints ────────────────────────────────────────

export const getHealth = async (_req: Request, res: Response) => {
  try {
    const health = await getWhatsAppHealthStatus();
    const rawNumber = (
      process.env.TWILIO_WHATSAPP_NUMBER ||
      process.env.TWILIO_PHONE_NUMBER ||
      ""
    )
      .trim()
      .replace(/^whatsapp:/i, "");
    const hasTwilio =
      Boolean(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN) &&
      !String(process.env.TWILIO_ACCOUNT_SID).includes("your_") &&
      !String(process.env.TWILIO_AUTH_TOKEN).includes("your_");
    const hasMeta =
      Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID) &&
      !String(process.env.WHATSAPP_TOKEN).includes("your_");
    const baseUrl = (process.env.BASE_URL || process.env.RENDER_EXTERNAL_URL || "").replace(/\/+$/, "");

    return res.status(200).json({
      ...health,
      channelInfo: {
        provider: hasTwilio ? "twilio" : hasMeta ? "meta" : "unconfigured",
        activeNumber: rawNumber || (hasMeta ? process.env.WHATSAPP_PHONE_NUMBER_ID : "Not configured"),
        isSandbox: rawNumber.includes("14155238886"),
        webhookUrl: baseUrl ? `${baseUrl}/api/v1/whatsapp/webhook` : "/api/v1/whatsapp/webhook",
        signatureVerificationActive: hasTwilio,
      },
    });
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
};

export const getLogs = async (req: Request, res: Response) => {
  try {
    const { level, category, search, resolved, limit, offset } = req.query;
    const result = await getWhatsAppLogs({
      level: level as string,
      category: category as string,
      search: search as string,
      resolved: resolved === "true" ? true : resolved === "false" ? false : undefined,
      limit: limit ? parseInt(limit as string, 10) : 50,
      offset: offset ? parseInt(offset as string, 10) : 0,
    });
    return res.status(200).json(result);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
};

export const runTestConnection = async (req: Request, res: Response) => {
  try {
    const result = await testWhatsAppConnection();
    return res.status(200).json(result);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
};

export const runTestWebhookSimulation = async (req: Request, res: Response) => {
  try {
    const result = await testWhatsAppWebhookSimulation(req.body);
    return res.status(200).json(result);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
};

export const resolveLogEntry = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const result = await markLogResolved(String(id));
    return res.status(200).json(result);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
};

export const clearLogHistory = async (req: Request, res: Response) => {
  try {
    const result = await clearLogs();
    return res.status(200).json(result);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
};

export const handleWhatsAppStatusCallback = async (req: Request, res: Response) => {
  // ── TWILIO REQUEST SIGNATURE VALIDATION ────────────────────────────────────
  const twilioAuthToken = (process.env.TWILIO_AUTH_TOKEN || "").trim();
  const twilioSignature = (req.headers?.["x-twilio-signature"] as string) || "";

  const isPlaceholderToken = !twilioAuthToken || twilioAuthToken.includes("your_twilio_auth_token");

  if (twilioSignature && !isPlaceholderToken) {
    const host = (req.headers?.["x-forwarded-host"] as string) || req.headers?.host;
    const path = req.originalUrl || req.url;

    const candidateUrls: string[] = [
      `https://${host}${path}`,
      `http://${host}${path}`,
    ];
    const baseUrl = (process.env.BASE_URL || process.env.RENDER_EXTERNAL_URL || "").replace(/\/$/, "");
    if (baseUrl && !candidateUrls.includes(`${baseUrl}${path}`)) {
      candidateUrls.push(`${baseUrl}${path}`);
    }

    const isValid = candidateUrls.some(url =>
      twilio.validateRequest(twilioAuthToken, twilioSignature, url, req.body || {})
    );

    if (!isValid) {
      console.warn(`[Twilio Status Callback] Signature validation failed.`);
      if (process.env.NODE_ENV === "production") {
        return res.status(403).send("Express HTTP 403: Invalid Twilio Signature");
      }
    }
  }

  try {
    const body = req.body || {};
    const messageSid = body.MessageSid || body.SmsSid;
    const rawStatus = (body.MessageStatus || body.SmsStatus || "").toLowerCase();
    const errorCode = body.ErrorCode;
    const errorMessage = body.ErrorMessage;

    if (messageSid && sequelize.models.CampaignRecipient) {
      const recipient = (await sequelize.models.CampaignRecipient.findOne({
        where: { providerMessageId: messageSid }
      })) as any;

      if (recipient) {
        if (rawStatus === "delivered") {
          recipient.deliveredAt = recipient.deliveredAt || new Date();
          await recipient.save();
        } else if (rawStatus === "read") {
          recipient.deliveredAt = recipient.deliveredAt || new Date();
          recipient.readAt = recipient.readAt || new Date();
          await recipient.save();
        } else if (rawStatus === "failed" || rawStatus === "undelivered") {
          recipient.status = "FAILED";
          recipient.error = `Twilio delivery status: ${rawStatus} (ErrorCode: ${errorCode || "N/A"}${errorMessage ? ` - ${errorMessage}` : ""})`;
          await recipient.save();
        }
      }
    }

    res.status(200).json({ received: true });
  } catch (error: any) {
    console.error("[WhatsApp Status Callback] Error:", error);
    res.status(500).json({ error: error.message });
  }
};

// ── WHATSAPP AI INTAKE SESSIONS MANAGEMENT (FOR MANAGERS / ADMINS) ────────────
export const getWhatsAppIntakeSessions = async (_req: Request, res: Response) => {
  try {
    const sessions = await loadWhatsAppIntakeSessions();
    res.json({ sessions });
  } catch (error: any) {
    console.error("[WhatsApp Intake] getWhatsAppIntakeSessions error:", error);
    res.status(500).json({ error: error.message });
  }
};

export const promoteWhatsAppIntakeSession = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const sessions = await loadWhatsAppIntakeSessions();
    const session = sessions.find((s) => s.id === id);
    if (!session) {
      return res.status(404).json({ error: "WhatsApp intake session not found" });
    }
    if (session.status === "promoted" && session.leadId) {
      return res.json({ leadId: session.leadId, session });
    }
    const leadId = await promoteIntakeSessionToLead(session, {
      overrideStatus: "QUALIFIED",
      notifyCustomer: true
    });
    session.status = "promoted";
    session.leadId = leadId;
    session.updatedAt = new Date().toISOString();
    await saveWhatsAppIntakeSessions(sessions);
    res.json({ leadId, session });
  } catch (error: any) {
    console.error("[WhatsApp Intake] promoteWhatsAppIntakeSession error:", error);
    res.status(500).json({ error: error.message });
  }
};

export const dismissWhatsAppIntakeSession = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const sessions = await loadWhatsAppIntakeSessions();
    const session = sessions.find((s) => s.id === id);
    if (!session) {
      return res.status(404).json({ error: "WhatsApp intake session not found" });
    }
    session.status = "dismissed";
    session.updatedAt = new Date().toISOString();
    await saveWhatsAppIntakeSessions(sessions);
    res.json({ dismissed: true, session });
  } catch (error: any) {
    console.error("[WhatsApp Intake] dismissWhatsAppIntakeSession error:", error);
    res.status(500).json({ error: error.message });
  }
};

export const sweepWhatsAppIntakeSessions = async (_req: Request, res: Response) => {
  try {
    const summary = await runWhatsAppIntakeSweep();
    res.json({ success: true, ...summary });
  } catch (error: any) {
    console.error("[WhatsApp Intake] sweepWhatsAppIntakeSessions error:", error);
    res.status(500).json({ error: error.message });
  }
};

export const getAiIntakeSettings = async (_req: Request, res: Response) => {
  try {
    const settings = await getIntakeSettings(true);
    res.json({ settings });
  } catch (error: any) {
    console.error("[IntakeSettings] getAiIntakeSettings error:", error);
    res.status(500).json({ error: error.message });
  }
};

export const updateAiIntakeSettings = async (req: Request, res: Response) => {
  try {
    const role = ((req as any).user?.role || "").toLowerCase();
    const allowed = ["admin", "director", "sales_director", "sales_manager", "manager", "team_lead"];
    if (role && !allowed.includes(role)) {
      return res.status(403).json({ error: "Only administrators or managers can update AI Intake settings." });
    }
    const settings = await saveIntakeSettings(req.body || {});
    res.json({ settings });
  } catch (error: any) {
    console.error("[IntakeSettings] updateAiIntakeSettings error:", error);
    res.status(500).json({ error: error.message });
  }
};

export const getWhatsAppTeamNumbers = async (_req: Request, res: Response) => {
  try {
    const teams = await getTeamWhatsAppNumbers();
    res.json({ teams });
  } catch (error: any) {
    console.error("[WhatsAppTeams] getWhatsAppTeamNumbers error:", error);
    res.status(500).json({ error: error.message });
  }
};

export const updateWhatsAppTeamNumbers = async (req: Request, res: Response) => {
  try {
    const role = ((req as any).user?.role || "").toLowerCase();
    const allowed = ["admin", "director", "sales_director", "sales_manager", "manager", "team_lead"];
    if (role && !allowed.includes(role)) {
      return res.status(403).json({ error: "Only administrators or managers can update team WhatsApp numbers." });
    }
    const list = Array.isArray(req.body?.teams) ? req.body.teams : [];
    const teams = await saveTeamWhatsAppNumbers(list);
    res.json({ teams });
  } catch (error: any) {
    console.error("[WhatsAppTeams] updateWhatsAppTeamNumbers error:", error);
    res.status(500).json({ error: error.message });
  }
};

export const getWhatsAppTeamEmails = async (_req: Request, res: Response) => {
  try {
    const emails = await getTeamEmailInboxes();
    res.json({ emails });
  } catch (error: any) {
    console.error("[TeamEmails] getWhatsAppTeamEmails error:", error);
    res.status(500).json({ error: error.message });
  }
};

export const updateWhatsAppTeamEmails = async (req: Request, res: Response) => {
  try {
    const role = ((req as any).user?.role || "").toLowerCase();
    const allowed = ["admin", "director", "sales_director", "sales_manager", "manager", "team_lead"];
    if (role && !allowed.includes(role)) {
      return res.status(403).json({ error: "Only administrators or managers can update team email inboxes." });
    }
    const list = Array.isArray(req.body?.emails) ? req.body.emails : [];
    const emails = await saveTeamEmailInboxes(list);
    res.json({ emails });
  } catch (error: any) {
    console.error("[TeamEmails] updateWhatsAppTeamEmails error:", error);
    res.status(500).json({ error: error.message });
  }
};




