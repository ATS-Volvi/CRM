import crypto from "crypto";
import { Request, Response } from "express";
import { Op } from "sequelize";
import { sequelize } from "@nexus-crm/database";

export const verifyMailgunWebhookSignature = (
  timestamp: string | undefined,
  token: string | undefined,
  signature: string | undefined,
  signingKey: string
): boolean => {
  if (!timestamp || !token || !signature || !signingKey) return false;
  if (!/^[0-9a-fA-F]{64}$/.test(signature)) return false;
  try {
    const expected = crypto
      .createHmac("sha256", signingKey)
      .update(`${timestamp}${token}`)
      .digest("hex");
    const sigBuf = Buffer.from(signature, "hex");
    const expBuf = Buffer.from(expected, "hex");
    return sigBuf.length === expBuf.length && crypto.timingSafeEqual(sigBuf, expBuf);
  } catch {
    return false;
  }
};

const normalizeMessageIdCandidates = (rawId?: string | null): string[] => {
  const trimmed = String(rawId || "").trim();
  if (!trimmed) return [];
  const bare = trimmed.replace(/^<|>$/g, "");
  return Array.from(new Set([trimmed, bare, `<${bare}>`].filter(Boolean)));
};

export const receiveMailgunWebhook = async (req: Request, res: Response) => {
  try {
    const signingKey = String(process.env.MAILGUN_WEBHOOK_SIGNING_KEY || "").trim();
    const sigBlock = req.body?.signature || {};
    const timestamp = sigBlock.timestamp ?? req.body?.timestamp;
    const token = sigBlock.token ?? req.body?.token;
    const signature = sigBlock.signature ?? req.body?.signature;

    if (!signingKey) {
      return res.status(401).json({ error: "Unauthorized: MAILGUN_WEBHOOK_SIGNING_KEY is not configured" });
    }

    const valid = verifyMailgunWebhookSignature(
      timestamp !== undefined ? String(timestamp) : undefined,
      token !== undefined ? String(token) : undefined,
      typeof signature === "string" ? signature : undefined,
      signingKey
    );
    if (!valid) {
      return res.status(401).json({ error: "Invalid Mailgun webhook signature" });
    }

    const eventData = req.body?.["event-data"] || req.body || {};
    const eventType = String(eventData.event || req.body?.event || "")
      .trim()
      .toLowerCase();
    const severity = String(eventData.severity || "").trim().toLowerCase();
    const recipientEmail = String(eventData.recipient || req.body?.recipient || "")
      .trim()
      .toLowerCase();
    const rawMsgId =
      eventData?.message?.headers?.["message-id"] ||
      req.body?.["Message-Id"] ||
      req.body?.["message-id"];
    const eventTs = eventData.timestamp
      ? new Date(Number(eventData.timestamp) * 1000)
      : new Date();
    const deliveryStatus = eventData["delivery-status"] || {};
    const errorDescription = String(
      deliveryStatus.description ||
        deliveryStatus.message ||
        eventData.reason ||
        req.body?.description ||
        req.body?.error ||
        ""
    ).trim();

    if (!eventType) {
      return res.status(400).json({ error: "Missing Mailgun event payload" });
    }

    const msgIdCandidates = normalizeMessageIdCandidates(rawMsgId);
    let recipientRecord: any = null;
    if (msgIdCandidates.length > 0 && sequelize.models.CampaignRecipient) {
      recipientRecord = (await sequelize.models.CampaignRecipient.findOne({
        where: { providerMessageId: { [Op.in]: msgIdCandidates } }
      }).catch(() => null)) as any;
    }

    if (eventType === "delivered") {
      if (recipientRecord) {
        recipientRecord.deliveredAt = recipientRecord.deliveredAt || eventTs;
        await recipientRecord.save().catch(() => {});
      }
      return res.json({ ok: true, event: eventType, matched: Boolean(recipientRecord) });
    }

    const isPermanentFailure =
      eventType === "complained" ||
      eventType === "bounced" ||
      (eventType === "failed" && (severity === "permanent" || !severity));

    if (isPermanentFailure) {
      const reasonCode = eventType === "complained" ? "spam_complaint" : "hard_bounce";
      if (recipientRecord) {
        recipientRecord.status = "FAILED";
        recipientRecord.error = (errorDescription || reasonCode).slice(0, 500);
        await recipientRecord.save().catch(() => {});
      }

      if (recipientEmail && recipientEmail.includes("@")) {
        if (sequelize.models.EmailSuppression) {
          const existing = await sequelize.models.EmailSuppression.findOne({
            where: { email: recipientEmail }
          }).catch(() => null);
          if (!existing) {
            await sequelize.models.EmailSuppression.create({
              id: crypto.randomUUID(),
              email: recipientEmail,
              reason: reasonCode,
              source: "mailgun_webhook"
            } as any).catch(() => {});
          }
        }

        if (sequelize.models.Lead) {
          const lead = (await sequelize.models.Lead.findOne({
            where: { email: recipientEmail }
          }).catch(() => null)) as any;
          if (lead && !lead.optedOutEmail) {
            lead.optedOutEmail = true;
            await lead.save().catch(() => {});
            if (sequelize.models.Activity) {
              await sequelize.models.Activity.create({
                id: crypto.randomUUID(),
                leadId: lead.id,
                type: "email",
                title: `Email suppressed (${reasonCode})`,
                notes: `Automatic email suppression triggered by Mailgun ${eventType}: ${errorDescription || reasonCode}`,
                direction: "internal",
                isCompleted: true
              } as any).catch(() => {});
            }
          }
        }
      }

      return res.json({
        ok: true,
        event: eventType,
        suppressed: Boolean(recipientEmail),
        matched: Boolean(recipientRecord)
      });
    }

    if (eventType === "failed" && severity === "temporary" && recipientRecord && errorDescription) {
      recipientRecord.error = errorDescription.slice(0, 500);
      await recipientRecord.save().catch(() => {});
    }

    return res.json({ ok: true, event: eventType, matched: Boolean(recipientRecord) });
  } catch (error: any) {
    console.error("[EmailWebhookController] Mailgun webhook error:", error?.message || error);
    return res.status(500).json({ error: error?.message || "Webhook processing failed" });
  }
};
