import fs from "fs";
import FormData from "form-data";
import Mailgun from "mailgun.js";
import nodemailer from "nodemailer";
import { sequelize } from "@nexus-crm/database";

export const cleanEnv = (key: string, defaultVal: string): string => {
  const raw = process.env[key] || defaultVal;
  const val = raw.trim();
  if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
    return val.slice(1, -1).trim();
  }
  return val;
};

/**
 * Safely constructs an RFC 5322 From header: `display-name <addr-spec>` or `<addr-spec>`
 * - Defensively trims stray surrounding quotes from display name
 * - Quotes display name only when needed (e.g. contains special chars, quotes, commas, non-ASCII)
 * - Escapes internal quotes
 */
export const buildFromHeader = (
  rawFromOrName: string,
  explicitAddress?: string
): string => {
  let name = "";
  let address = "";

  if (explicitAddress !== undefined) {
    name = rawFromOrName || "";
    address = explicitAddress || "";
  } else {
    const raw = (rawFromOrName || "").trim();
    // Parse "Display Name" <email@example.com> or Display Name <email@example.com>
    const match = raw.match(/^(.*?)\s*<([^>]+)>\s*$/);
    if (match) {
      name = match[1];
      address = match[2];
    } else if (raw.includes("@")) {
      address = raw;
    } else {
      name = raw;
    }
  }

  let cleanName = (name || "").trim();
  // Defensively trim stray surrounding quotes from display name (e.g. Volvitech", "Volvitech", ""Volvitech"")
  cleanName = cleanName.replace(/^["'\s]+|["'\s]+$/g, "").trim();

  const cleanAddress = (address || "").replace(/[<>]/g, "").trim();
  if (!cleanName) {
    return cleanAddress ? `<${cleanAddress}>` : "";
  }

  // Normalize internal quotes: unescape existing backslash-quotes first, then escape properly
  cleanName = cleanName.replace(/\\"/g, '"');
  const hasInternalQuotes = cleanName.includes('"');
  // RFC 5322 specials requiring quotes in display name: specials are ()<>[]:;@\,."
  // Non-ASCII / unicode characters also benefit from quoting in standard headers
  const hasSpecials = /[",;:<>@\[\]\(\)\\]/.test(cleanName) || /[^\x20-\x7E]/.test(cleanName);
  const needsQuotes = hasInternalQuotes || hasSpecials;

  if (needsQuotes) {
    cleanName = cleanName.replace(/"/g, '\\"');
    return cleanAddress ? `"${cleanName}" <${cleanAddress}>` : `"${cleanName}"`;
  }

  return cleanAddress ? `${cleanName} <${cleanAddress}>` : cleanName;
};

const mailgun = new Mailgun(FormData);
export const mg = mailgun.client({
  username: 'api',
  key: cleanEnv("MAILGUN_API_KEY", "dummy-key")
});

export const renderTemplate = (templateString: string, dataObj: Record<string, string>): string => {
  let rendered = templateString;
  for (const [key, value] of Object.entries(dataObj)) {
    const regex = new RegExp(`{{${key}}}`, 'g');
    rendered = rendered.replace(regex, value);
  }
  return rendered;
};

export const getBaseHtmlTemplate = (bodyContent: string, leadId?: string): string => {
  const rawBaseUrl = process.env.BASE_URL || "http://localhost:5506";
  const baseUrl = rawBaseUrl.replace(/\/+$/, "");
  const companyName = (process.env.COMPANY_NAME || "Nexus CRM").replace(/^["']|["']$/g, "").trim();
  const brandingHeader = (process.env.COMPANY_NAME ? companyName : "NEXUS CRM").toUpperCase();
  const unsubscribeHtml = leadId 
    ? `<p style="margin-top: 10px;">Don't want to receive these emails? <a href="${baseUrl}/api/v1/leads/unsubscribe/${leadId}">Unsubscribe here</a></p>`
    : '';


  return `
<!DOCTYPE html>
<html>
<head>
  <style>
    body { font-family: 'Inter', sans-serif; background-color: #f4f7f6; margin: 0; padding: 0; }
    .container { max-width: 600px; margin: 40px auto; background-color: #ffffff; border-radius: 8px; overflow: hidden; box-shadow: 0 4px 12px rgba(0,0,0,0.05); }
    .header { background-color: #262B34; padding: 24px; text-align: center; }
    .header h1 { color: #ffffff; margin: 0; font-size: 24px; letter-spacing: 2px; }
    .content { padding: 32px; color: #333333; line-height: 1.6; }
    .footer { background-color: #f9f9f9; padding: 24px; text-align: center; color: #888888; font-size: 12px; border-top: 1px solid #eeeeee; }
    .btn { display: inline-block; padding: 12px 24px; background-color: #007bff; color: #ffffff; text-decoration: none; border-radius: 4px; font-weight: bold; margin-top: 16px; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>${brandingHeader}</h1>
    </div>
    <div class="content">
      ${bodyContent}
    </div>
    <div class="footer">
      <p>&copy; ${new Date().getFullYear()} ${companyName}. All rights reserved.</p>
      <p>123 Tech Corridor, Internet City, Dubai</p>
      ${unsubscribeHtml}
    </div>
  </div>
</body>
</html>
  `;
};

let cachedSmtpTransporter: ReturnType<typeof nodemailer.createTransport> | null = null;

export const resetSmtpTransporter = () => {
  cachedSmtpTransporter = null;
};

export const getSmtpTransporter = () => {
  if (cachedSmtpTransporter) {
    return cachedSmtpTransporter;
  }

  // Never open real SMTP connections during automated tests unless nodemailer is mocked or explicitly opted in
  const isMockedNodemailer = typeof (nodemailer.createTransport as any)?.mock === "object";
  if (
    !isMockedNodemailer &&
    (process.env.NODE_ENV === "test" || process.env.JEST_WORKER_ID) &&
    process.env.ENABLE_SMTP_IN_TESTS !== "true"
  ) {
    return null;
  }

  const host = cleanEnv("SMTP_HOST", "");
  const user = cleanEnv("SMTP_USER", "");
  const pass = cleanEnv("SMTP_PASS", "");
  const port = parseInt(cleanEnv("SMTP_PORT", "587"), 10);
  const secure = cleanEnv("SMTP_SECURE", "false") === "true" || port === 465;

  if (host && user && pass && pass !== "test_pass" && user !== "test_user") {
    cachedSmtpTransporter = nodemailer.createTransport({
      pool: true,
      maxConnections: 5,
      maxMessages: 100,
      rateDelta: 1000,
      rateLimit: 5,
      host,
      port,
      secure,
      auth: { user, pass }
    });
    return cachedSmtpTransporter;
  }
  return null;
};

export interface EmailInlineAttachment {
  filename: string;
  path: string;
  cid?: string;
}

export const sendEmail = async (
  to: string,
  subject: string,
  htmlContent: string,
  cc?: string[],
  replyToOrHeaders?: string | Record<string, string>,
  attachments?: EmailInlineAttachment[]
) => {
  const ccSuffix = cc && cc.length > 0 ? `, cc: [${cc.join(", ")}]` : "";
  const replyTo = typeof replyToOrHeaders === "string" ? replyToOrHeaders : replyToOrHeaders?.["Reply-To"];
  const replyToSuffix = replyTo ? `, reply-to: "${replyTo}"` : "";

  // 1. Primary: Deliver via real verified SMTP (e.g. Gmail SMTP)
  const smtpTransporter = getSmtpTransporter();
  if (smtpTransporter) {
    const fallbackUser = cleanEnv("SMTP_USER", "");
    const rawFrom = process.env.SMTP_FROM || (fallbackUser ? `"Nexus CRM" <${fallbackUser}>` : '"Nexus CRM" <no-reply@nexus-crm.local>');
    const from = buildFromHeader(rawFrom);
    const customHeaders: Record<string, string> = {};
    if (replyToOrHeaders && typeof replyToOrHeaders === "object") {
      for (const [k, v] of Object.entries(replyToOrHeaders)) {
        if (k.toLowerCase() !== "reply-to" && typeof v === "string" && v.trim()) {
          customHeaders[k] = v.trim();
        }
      }
    }
    try {
      const info = await smtpTransporter.sendMail({
        from,
        to,
        subject,
        html: htmlContent,
        cc: cc && cc.length > 0 ? cc : undefined,
        replyTo: replyTo || undefined,
        headers: Object.keys(customHeaders).length > 0 ? customHeaders : undefined,
        attachments: attachments && attachments.length > 0 ? attachments : undefined
      });
      console.log(
        `[Email Service - SMTP] Delivered email to ${to}: messageId=${info.messageId} response="${info.response || ""}" accepted=${JSON.stringify(info.accepted || [])} rejected=${JSON.stringify(info.rejected || [])}`
      );
      if (Array.isArray(info.rejected) && info.rejected.length > 0) {
        throw new Error(`SMTP rejected recipient(s): ${info.rejected.join(", ")}`);
      }
      return {
        id: info.messageId,
        message: "Sent via SMTP",
        status: 200,
        provider: "smtp"
      };
    } catch (smtpErr: any) {
      console.warn("[Email Service - SMTP] Send notice:", smtpErr.message || smtpErr);
    }
  }

  // 2. Secondary: Deliver via Mailgun API if API key is provided and not dummy
  const apiKey = cleanEnv("MAILGUN_API_KEY", "dummy-key");
  const isDummyKey = !apiKey || apiKey === "dummy-key" || apiKey.startsWith("your_");

  if (!isDummyKey) {
    try {
      const domain = cleanEnv("MAILGUN_DOMAIN", "inbound.volvitech.com");
      const rawFrom = process.env.MAILGUN_FROM || '"Nexus CRM" <no-reply@inbound.volvitech.com>';
      const from = buildFromHeader(rawFrom);
      const payload: any = {
        from,
        to: [to],
        subject,
        html: htmlContent,
      };
      if (cc && cc.length > 0) payload.cc = cc;
      if (attachments && attachments.length > 0) {
        const inlineFiles = attachments
          .filter((att) => att?.path && fs.existsSync(att.path))
          .map((att) => ({
            filename: att.cid || att.filename,
            data: fs.readFileSync(att.path)
          }));
        if (inlineFiles.length > 0) {
          payload.inline = inlineFiles;
        }
      }
      if (typeof replyToOrHeaders === "string") {
        if (replyToOrHeaders.trim()) {
          payload["h:Reply-To"] = replyToOrHeaders.trim();
        }
      } else if (replyToOrHeaders && typeof replyToOrHeaders === "object") {
        for (const [k, v] of Object.entries(replyToOrHeaders)) {
          payload[`h:${k}`] = v;
        }
      }
      const info = await mg.messages.create(domain, payload);
      console.log("Message sent via Mailgun:", info);
      return info;
    } catch (error: any) {
      console.warn("Mailgun API send notice:", error.message || error);
    }
  }

  // 3. Fallback (Only in local test/dev when neither real SMTP nor Mailgun is reachable)
  if (process.env.NODE_ENV !== "production") {
    const rawFrom = process.env.MAILGUN_FROM || '"Nexus CRM" <no-reply@inbound.volvitech.com>';
    const from = buildFromHeader(rawFrom);
    console.log(`[Email Service - Simulated] Dispatching email to: ${to}${ccSuffix}${replyToSuffix}, from: "${from}", subject: "${subject}"`);
    return {
      id: `<simulated_${Date.now()}@nexus-crm.local>`,
      message: "Queued (simulated/dev mode)",
      status: 200,
      simulated: true
    };
  }

  throw new Error("Failed to deliver email: No active SMTP or Mailgun transporter connection available.");
};

export const sendCustomEmail = async (to: string, subject: string, bodyContent: string, leadId?: string, replyTo?: string) => {
  const html = getBaseHtmlTemplate(bodyContent.replace(/\n/g, "<br/>"), leadId);
  return sendEmail(to, subject, html, undefined, replyTo);
};

export interface EmailSuppressionResult {
  suppressed: boolean;
  reason?: string;
}

/**
 * Shared guard checking EmailSuppression table (Mailgun bounce/spam/opt-out) and Lead.optedOutEmail.
 */
export async function isEmailSuppressed(
  email?: string | null,
  leadId?: string | null
): Promise<EmailSuppressionResult> {
  const cleanEmail = (email || "").trim().toLowerCase();

  try {
    if (cleanEmail && sequelize.models.EmailSuppression) {
      const row = (await sequelize.models.EmailSuppression.findOne({
        where: sequelize.where(sequelize.fn("LOWER", sequelize.col("email")), cleanEmail)
      }).catch(() => null)) as any;
      if (row) {
        return { suppressed: true, reason: row.reason || "email_suppressed" };
      }
    }

    if (sequelize.models.Lead) {
      if (leadId) {
        const leadById = (await sequelize.models.Lead.findByPk(leadId).catch(() => null)) as any;
        if (leadById?.optedOutEmail) {
          return { suppressed: true, reason: "lead_opted_out" };
        }
      }
      if (cleanEmail) {
        const leadByEmail = (await sequelize.models.Lead.findOne({
          where: {
            optedOutEmail: true,
            email: sequelize.where(sequelize.fn("LOWER", sequelize.col("email")), cleanEmail) as any
          }
        }).catch(() => null)) as any;
        if (leadByEmail) {
          return { suppressed: true, reason: "lead_opted_out" };
        }
      }
    }
  } catch (err) {
    console.warn("[emailService] Suppression check warning:", err);
  }

  return { suppressed: false };
}

export const triggerTemplatedEmail = async (templateName: string, to: string, dataObj: Record<string, string>, leadId?: string) => {
  try {
    const suppression = await isEmailSuppressed(to, leadId);
    if (suppression.suppressed) {
      console.warn(`[COMPLIANCE] Aborting templated email send (${suppression.reason}): to=${to}, leadId=${leadId || "none"}`);
      return;
    }

    const template = await sequelize.models.MessageTemplate.findOne({ where: { name: templateName, channel: 'email' } });
    if (!template) {
      console.warn(`Template ${templateName} not found`);
      return;
    }
    
    const t = template as any;
    let chosenSubject = t.subject || "";
    let chosenBody = t.body;
    let selectedVariant = 'A';

    // A/B Testing Logic
    if (t.isAbTest) {
      if (t.winnerVariant === 'A' || t.winnerVariant === 'B') {
        selectedVariant = t.winnerVariant;
      } else {
        selectedVariant = Math.random() < 0.5 ? 'A' : 'B';
      }

      if (selectedVariant === 'B' && t.variantBBody) {
        chosenSubject = t.variantBSubject || chosenSubject;
        chosenBody = t.variantBBody;
        if (!t.winnerVariant) {
           t.variantBSends += 1;
           await t.save();
        }
      } else {
        selectedVariant = 'A'; // fallback to A if B missing
        if (!t.winnerVariant) {
           t.variantASends += 1;
           await t.save();
        }
      }
    }

    const subject = renderTemplate(chosenSubject, dataObj);
    let bodyContent = renderTemplate(chosenBody, dataObj);
    
    // Inject Tracking Pixel for A/B Tests
    if (t.isAbTest) {
      const baseUrl = process.env.BASE_URL || "http://localhost:5505";
      const pixelUrl = `${baseUrl}/api/v1/message-templates/track/${t.id}?variant=${selectedVariant}`;
      bodyContent += `\n<img src="${pixelUrl}" width="1" height="1" style="display:none;" alt="" />`;
    }

    const html = getBaseHtmlTemplate(bodyContent, leadId);
    
    if (process.env.NODE_ENV !== 'production') {
      console.log(`\n=== RENDERED EMAIL BODY ===\n${bodyContent}\n===========================\n`);
    }

    await sendEmail(to, subject, html);
  } catch (error) {
    console.error("Error triggering templated email:", error);
  }
};

export const processScheduledEmails = async () => {
  try {
    const { Op } = require("sequelize");
    const now = new Date();
    
    // Find scheduled emails where sendAfter has passed and sentAt is null
    const pendingEmails = await sequelize.models.ScheduledEmail.findAll({
      where: {
        sentAt: null,
        sendAfter: { [Op.lte]: now }
      },
      include: [{ model: sequelize.models.Lead, as: 'lead' }]
    });

    for (const record of pendingEmails) {
      const emailRecord = record as any;
      const lead = emailRecord.lead;
      if (lead && lead.email) {
        await triggerTemplatedEmail(emailRecord.templateName, lead.email, {
          lead_name: lead.firstName || 'there',
          sender_company_name: process.env.COMPANY_NAME || "Our Company"
        }, lead.id).catch(err => console.error("Scheduled email send failed:", err));
        
        emailRecord.sentAt = new Date();
        await emailRecord.save();
        console.log(`Sent scheduled email ${emailRecord.templateName} to ${lead.email}`);
      } else {
        // Mark as sent anyway so it doesn't get stuck in a retry loop if there's no email
        emailRecord.sentAt = new Date();
        await emailRecord.save();
      }
    }

    // Also process scheduled 1:1 EmailMessage records whose scheduledAt time has arrived
    if (sequelize.models.EmailMessage) {
      const scheduledMsgs = await sequelize.models.EmailMessage.findAll({
        where: {
          status: "Scheduled",
          scheduledAt: { [Op.lte]: now }
        }
      });

      for (const msg of scheduledMsgs) {
        const em = msg as any;
        if (!em.toEmail) {
          await em.update({ status: "Failed" }).catch(() => {});
          continue;
        }
        const sup = await isEmailSuppressed(em.toEmail, em.leadId);
        if (sup.suppressed) {
          await em.update({ status: "Suppressed" }).catch(() => {});
          continue;
        }
        try {
          const html = getBaseHtmlTemplate(String(em.body || "").replace(/\n/g, "<br/>"), em.leadId || undefined);
          await sendEmail(em.toEmail, em.subject || "Message from Nexus CRM", html);
          await em.update({ status: "Sent" });
        } catch (sendErr) {
          console.error(`Scheduled EmailMessage ${em.id} dispatch failed:`, sendErr);
          await em.update({ status: "Failed" }).catch(() => {});
        }
      }
    }
  } catch (error) {
    console.error("Error processing scheduled emails:", error);
  }
};

export const processQuoteFollowUps = async () => {
  try {
    const { Op } = require("sequelize");
    
    const followUpDays = parseInt(process.env.QUOTE_FOLLOWUP_DAYS || "5", 10);
    const staleDate = new Date();
    staleDate.setDate(staleDate.getDate() - followUpDays);

    const staleQuotes = await sequelize.models.Quote.findAll({
      where: {
        status: "Sent",
        statusChangedAt: { [Op.lte]: staleDate },
        followUpSentAt: null
      },
      include: [{ 
        model: sequelize.models.Deal, 
        as: "deal",
        include: [{ model: sequelize.models.Lead, as: "lead" }]
      }]
    });

    for (const record of staleQuotes) {
      const quote = record as any;
      const lead = quote.deal?.lead;
      if (lead && lead.email) {
        const formattedAmount = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'SAR' }).format(Number(quote.totalAmount || 0));
        
        await triggerTemplatedEmail("quote_no_response_followup", lead.email, {
          lead_name: lead.firstName || 'there',
          quote_amount: formattedAmount,
          sender_company_name: process.env.COMPANY_NAME || "Our Company"
        }, lead.id).catch(err => console.error("Quote followup email failed:", err));
        
        quote.followUpSentAt = new Date();
        await quote.save();
        console.log(`Sent quote follow-up for Quote ${quote.id} to ${lead.email}`);
      } else {
        // Mark as sent to avoid endless retries on quotes without valid lead emails
        quote.followUpSentAt = new Date();
        await quote.save();
      }
    }
  } catch (error) {
    console.error("Error processing quote follow-ups:", error);
  }
};
