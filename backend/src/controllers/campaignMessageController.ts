import { Request, Response } from "express";
import { sequelize } from "@nexus-crm/database";
import { Op } from "sequelize";
import crypto from "crypto";
import {
  computeAudience,
  computeWhatsAppAudience,
  getCampaignMessageConfig,
  getEffectiveEmailMessageConfig,
  setCampaignEmailLiveMode,
  getCampaignWhatsAppConfig,
  maskPhone,
  handleTrackingPixel,
  handleClickTracking,
  renderEmailForLead,
  renderEmailSubjectForLead,
  personalizePreviewLinksForTestEmail,
  getCampaignEmailLogoAttachments,
  resolveEffectivePublicUrls,
  rewriteLocalhostUrl,
  buildCampaignStorefrontPublicUrl,
  getPublicOfferDetails,
  confirmPublicOfferInterest,
  getPublicStorefrontCatalog,
  submitPublicCatalogQuote,
  getCampaignOfferConfig,
  saveCampaignOfferConfig,
  getStorefrontDefaultHeroConfig,
  saveStorefrontDefaultHeroConfig,
  getStorefrontCategoryImages,
  saveStorefrontCategoryImages,
  getPublicCampaignStorefront,
  submitPublicCampaignStorefrontQuote,
  getMessageStats,
  executeMessageSend,
  pauseMessage,
  cancelMessage
} from "../services/campaignMessageService";
import { sendEmail } from "../services/emailService";
import { getFileStorage } from "../services/fileStorage";
import { generateAiCampaignPoster } from "../services/elevenLabsPosterService";
import { listWhatsAppTemplates } from "../services/whatsappTemplateService";

const validateAudienceFilterCampaigns = async (
  filterInput: any,
  currentCampaignId?: string
): Promise<{ valid: boolean; error?: string }> => {
  if (!filterInput) return { valid: true };

  let filter: any = filterInput;
  if (typeof filter === "string") {
    try {
      filter = JSON.parse(filter);
    } catch {
      return { valid: true };
    }
  }

  if (filter && typeof filter === "object" && "includeFromCampaignIds" in filter) {
    if (!Array.isArray(filter.includeFromCampaignIds)) {
      return { valid: false, error: "includeFromCampaignIds must be an array of campaign IDs" };
    }
    const ids: string[] = filter.includeFromCampaignIds;
    for (const id of ids) {
      if (typeof id !== "string" || !id.trim()) {
        return { valid: false, error: "All campaign IDs in includeFromCampaignIds must be non-empty strings" };
      }
    }
    const uniqueIds = Array.from(new Set(ids.map((id) => id.trim())));
    if (uniqueIds.length > 0) {
      const existingCampaigns = await sequelize.models.Campaign.findAll({
        where: { id: { [Op.in]: uniqueIds } },
        attributes: ["id"]
      });
      const foundIds = new Set(existingCampaigns.map((c: any) => c.id));
      if (currentCampaignId) {
        foundIds.add(currentCampaignId);
      }
      const missingIds = uniqueIds.filter((id) => !foundIds.has(id));
      if (missingIds.length > 0) {
        return {
          valid: false,
          error: `Campaign not found in includeFromCampaignIds: ${missingIds.join(", ")}`
        };
      }
    }
  }

  return { valid: true };
};

const TRANSPARENT_GIF_BUFFER = Buffer.from(
  "R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7",
  "base64"
);

export const getCampaignMessageConfigHandler = async (req: Request, res: Response) => {
  try {
    const emailConfig = await getEffectiveEmailMessageConfig();
    const whatsappConfig = getCampaignWhatsAppConfig();
    res.json({
      dryRun: emailConfig.dryRun,
      maxRecipients: emailConfig.maxRecipients,
      allowlistActive: emailConfig.allowlistActive,
      allowlistCount: emailConfig.allowlistCount ?? 0,
      email: {
        dryRun: emailConfig.dryRun,
        maxRecipients: emailConfig.maxRecipients,
        allowlistActive: emailConfig.allowlistActive,
        allowlistCount: emailConfig.allowlistCount ?? 0
      },
      whatsapp: {
        dryRun: whatsappConfig.dryRun,
        maxRecipients: whatsappConfig.maxRecipients,
        allowlistActive: whatsappConfig.allowlistActive,
        allowlistCount: whatsappConfig.allowlist?.length || 0,
        batchSize: whatsappConfig.batchSize,
        batchDelayMs: whatsappConfig.batchDelayMs
      }
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

/**
 * Read-only authenticated endpoint returning strictly send-mode visibility per channel:
 * { dryRun: boolean, allowlistActive: boolean, allowlistCount: number, maxRecipients: number }
 * Never exposes allowlist entries, secrets, or tokens.
 */
export const getCampaignSendModeHandler = async (req: Request, res: Response) => {
  try {
    const emailConfig = await getEffectiveEmailMessageConfig();
    const whatsappConfig = getCampaignWhatsAppConfig();

    const waDigits = String(process.env.TWILIO_WHATSAPP_NUMBER || "").replace(/\D/g, "");
    res.json({
      whatsapp: {
        dryRun: Boolean(whatsappConfig.dryRun),
        allowlistActive: Boolean(whatsappConfig.allowlistActive),
        allowlistCount: Number(whatsappConfig.allowlist?.length || 0),
        maxRecipients: Number(whatsappConfig.maxRecipients)
      },
      email: {
        dryRun: Boolean(emailConfig.dryRun),
        allowlistActive: Boolean(emailConfig.allowlistActive),
        allowlistCount: Number(emailConfig.allowlistCount ?? 0),
        maxRecipients: Number(emailConfig.maxRecipients)
      },
      ...(waDigits ? { whatsappBusinessNumber: waDigits } : {})
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || "Failed to retrieve campaign send mode" });
  }
};

export const updateCampaignSendModeHandler = async (req: Request, res: Response) => {
  try {
    const { emailLive } = req.body || {};
    if (typeof emailLive !== "boolean") {
      return res.status(400).json({ error: "emailLive (boolean) is required" });
    }
    const userId = (req as any).user?.id;
    const emailConfig = await setCampaignEmailLiveMode(emailLive, userId);
    const whatsappConfig = getCampaignWhatsAppConfig();
    return res.json({
      whatsapp: {
        dryRun: Boolean(whatsappConfig.dryRun),
        allowlistActive: Boolean(whatsappConfig.allowlistActive),
        allowlistCount: Number(whatsappConfig.allowlist?.length || 0),
        maxRecipients: Number(whatsappConfig.maxRecipients)
      },
      email: {
        dryRun: Boolean(emailConfig.dryRun),
        allowlistActive: Boolean(emailConfig.allowlistActive),
        allowlistCount: Number(emailConfig.allowlistCount ?? 0),
        maxRecipients: Number(emailConfig.maxRecipients)
      }
    });
  } catch (error: any) {
    return res.status(500).json({ error: error.message || "Failed to update campaign send mode" });
  }
};

export const getCampaignMessages = async (req: Request, res: Response) => {
  try {
    const campaignId = String(req.params.id);

    // Validate campaign existence
    const campaign = await sequelize.models.Campaign.findByPk(campaignId);
    if (!campaign) {
      return res.status(404).json({ error: "Campaign not found" });
    }

    const messages = (await sequelize.models.CampaignMessage.findAll({
      where: { campaignId },
      order: [["createdAt", "DESC"]]
    })) as any[];

    const results = await Promise.all(
      messages.map(async (msg) => {
        const stats = await getMessageStats(msg.id);
        return {
          ...msg.toJSON(),
          stats
        };
      })
    );

    res.json(results);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

export const getCampaignMessageById = async (req: Request, res: Response) => {
  try {
    const campaignId = String(req.params.id);
    const messageId = String(req.params.messageId);

    const message = (await sequelize.models.CampaignMessage.findOne({
      where: { id: messageId, campaignId }
    })) as any;

    if (!message) {
      return res.status(404).json({ error: "Message not found in this campaign" });
    }

    const stats = await getMessageStats(message.id);
    res.json({
      ...message.toJSON(),
      stats
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

export const getCampaignMessageStatsHandler = async (req: Request, res: Response) => {
  try {
    const campaignId = String(req.params.id);
    const messageId = String(req.params.messageId);

    const message = await sequelize.models.CampaignMessage.findOne({
      where: { id: messageId, campaignId }
    });

    if (!message) {
      return res.status(404).json({ error: "Message not found in this campaign" });
    }

    const stats = await getMessageStats(messageId);
    res.json(stats);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

const attachRuntimeUrlsToAudienceFilter = (
  rawFilter: unknown,
  req: Request
): string | null => {
  const { backendBaseUrl, frontendBaseUrl } = resolveEffectivePublicUrls(req);
  let parsed: Record<string, any> = {};
  if (rawFilter) {
    try {
      parsed = typeof rawFilter === "string" ? JSON.parse(rawFilter) : (rawFilter as Record<string, any>);
    } catch {}
  }
  if (!parsed || typeof parsed !== "object") parsed = {};
  parsed._runtimeUrls = {
    baseUrl: backendBaseUrl,
    frontendUrl: frontendBaseUrl
  };
  return JSON.stringify(parsed);
};

export const createCampaignMessage = async (req: Request, res: Response) => {
  try {
    const campaignId = String(req.params.id);
    const {
      name,
      subject,
      bodyHtml,
      audienceFilter,
      scheduledAt,
      channel = "EMAIL",
      templateSid,
      templateVariables
    } = req.body;
    const caller = (req as any).user;

    const normalizedChannel = String(channel).toUpperCase();
    if (normalizedChannel !== "EMAIL" && normalizedChannel !== "WHATSAPP") {
      return res.status(400).json({ error: "Channel must be EMAIL or WHATSAPP" });
    }

    if (!name) {
      return res.status(400).json({ error: "Message name is required" });
    }

    if (normalizedChannel === "WHATSAPP") {
      if (!templateSid) {
        return res.status(400).json({ error: "WhatsApp campaign messages require an approved templateSid" });
      }
    } else {
      if (!subject || !bodyHtml) {
        return res.status(400).json({ error: "Name, subject, and body HTML are required for Email messages" });
      }
    }

    const campaign = await sequelize.models.Campaign.findByPk(campaignId);
    if (!campaign) {
      return res.status(404).json({ error: "Campaign not found" });
    }

    const validation = await validateAudienceFilterCampaigns(audienceFilter, campaignId);
    if (!validation.valid) {
      return res.status(400).json({ error: validation.error });
    }

    const baseFilterString =
      typeof audienceFilter === "object" ? JSON.stringify(audienceFilter) : audienceFilter || null;
    const filterString = scheduledAt
      ? attachRuntimeUrlsToAudienceFilter(baseFilterString, req)
      : baseFilterString;

    const templateVarsString =
      typeof templateVariables === "object"
        ? JSON.stringify(templateVariables)
        : templateVariables || null;

    const message: any = await sequelize.models.CampaignMessage.create({
      id: crypto.randomUUID(),
      campaignId,
      name,
      channel: normalizedChannel,
      templateSid: normalizedChannel === "WHATSAPP" ? templateSid : null,
      templateVariables: normalizedChannel === "WHATSAPP" ? templateVarsString : null,
      subject: subject || (normalizedChannel === "WHATSAPP" ? templateSid : ""),
      bodyHtml: bodyHtml || "",
      audienceFilter: filterString,
      status: scheduledAt ? "SCHEDULED" : "DRAFT",
      scheduledAt: scheduledAt ? new Date(scheduledAt) : null,
      createdBy: caller?.id || null
    });

    const stats = await getMessageStats(message.id);
    res.status(201).json({
      ...message.toJSON(),
      stats
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

export const updateCampaignMessage = async (req: Request, res: Response) => {
  try {
    const campaignId = String(req.params.id);
    const messageId = String(req.params.messageId);
    const { name, subject, bodyHtml, audienceFilter, scheduledAt, templateSid, templateVariables } = req.body;

    const message = (await sequelize.models.CampaignMessage.findOne({
      where: { id: messageId, campaignId }
    })) as any;

    if (!message) {
      return res.status(404).json({ error: "Message not found in this campaign" });
    }

    const editableStatuses = ["DRAFT", "SCHEDULED", "PARTIAL", "FAILED"];
    if (!editableStatuses.includes(message.status)) {
      return res.status(400).json({ error: `Cannot edit message in ${message.status} status` });
    }

    if (name !== undefined) message.name = name;
    if (subject !== undefined) message.subject = subject;
    if (bodyHtml !== undefined) message.bodyHtml = bodyHtml;
    if (templateSid !== undefined) message.templateSid = templateSid;
    if (templateVariables !== undefined) {
      message.templateVariables =
        typeof templateVariables === "object" ? JSON.stringify(templateVariables) : templateVariables;
    }
    if (audienceFilter !== undefined) {
      const validation = await validateAudienceFilterCampaigns(audienceFilter, campaignId);
      if (!validation.valid) {
        return res.status(400).json({ error: validation.error });
      }
      message.audienceFilter =
        typeof audienceFilter === "object" ? JSON.stringify(audienceFilter) : audienceFilter;
    }
    if (scheduledAt !== undefined) {
      message.scheduledAt = scheduledAt ? new Date(scheduledAt) : null;
      message.status = scheduledAt ? "SCHEDULED" : "DRAFT";
    }
    if (message.status === "SCHEDULED") {
      message.audienceFilter = attachRuntimeUrlsToAudienceFilter(message.audienceFilter, req);
    }

    await message.save();

    const stats = await getMessageStats(message.id);
    res.json({
      ...message.toJSON(),
      stats
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

export const deleteCampaignMessage = async (req: Request, res: Response) => {
  try {
    const campaignId = String(req.params.id);
    const messageId = String(req.params.messageId);

    const message = (await sequelize.models.CampaignMessage.findOne({
      where: { id: messageId, campaignId }
    })) as any;

    if (!message) {
      return res.status(404).json({ error: "Message not found in this campaign" });
    }

    if (message.status !== "DRAFT" && message.status !== "CANCELLED") {
      return res.status(400).json({ error: "Only DRAFT or CANCELLED messages can be deleted" });
    }

    await message.destroy();
    res.status(204).send();
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

export const previewAudience = async (req: Request, res: Response) => {
  try {
    const campaignId = String(req.params.id);
    const messageId = req.params.messageId ? String(req.params.messageId) : undefined;
    let filter = req.body?.audienceFilter;
    let channel = req.body?.channel ? String(req.body.channel).toUpperCase() : undefined;

    // Validate campaign exists
    const campaign = await sequelize.models.Campaign.findByPk(campaignId);
    if (!campaign) {
      return res.status(404).json({ error: "Campaign not found" });
    }

    if (messageId && messageId !== "draft") {
      const message = (await sequelize.models.CampaignMessage.findOne({
        where: { id: messageId, campaignId }
      })) as any;
      if (!message) {
        return res.status(404).json({ error: "Message not found in this campaign" });
      }
      if (!channel) {
        channel = (message.channel || "EMAIL").toUpperCase();
      }
      if (!filter && message.audienceFilter) {
        try {
          filter = JSON.parse(message.audienceFilter);
        } catch {
          filter = message.audienceFilter;
        }
      }
    }

    const validation = await validateAudienceFilterCampaigns(filter, campaignId);
    if (!validation.valid) {
      return res.status(400).json({ error: validation.error });
    }

    channel = channel || "EMAIL";

    if (channel === "WHATSAPP") {
      const { eligibleLeads, excludedCount, excludedByReason } = await computeWhatsAppAudience(
        campaignId,
        filter
      );

      const sample = eligibleLeads.slice(0, 10).map((l: any) => ({
        id: l.id,
        firstName: l.firstName,
        lastName: l.lastName,
        email: l.email,
        phone: maskPhone(l.phone),
        company: l.company,
        leadScore: l.leadScore,
        status: l.status,
        country: l.country || l.territory || null,
        industry: l.industry || null
      }));

      return res.json({
        channel: "WHATSAPP",
        eligibleCount: eligibleLeads.length,
        excludedCount,
        excludedByReason,
        sample
      });
    }

    // Default: EMAIL
    const { eligibleLeads, excludedCount, excludedByReason } = await computeAudience(
      campaignId,
      filter
    );

    const sample = eligibleLeads.slice(0, 10).map((l: any) => ({
      id: l.id,
      firstName: l.firstName,
      lastName: l.lastName,
      email: l.email,
      company: l.company,
      leadScore: l.leadScore,
      status: l.status,
      country: l.country || l.territory || null,
      industry: l.industry || null
    }));

    return res.json({
      channel: "EMAIL",
      eligibleCount: eligibleLeads.length,
      excludedCount,
      excludedByReason,
      sample
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

export const sendCampaignMessage = async (req: Request, res: Response) => {
  try {
    const campaignId = String(req.params.id);
    const messageId = String(req.params.messageId);
    const { confirm } = req.body;

    // Strict validation: reject unless confirm === true
    if (confirm !== true) {
      return res.status(400).json({ error: "Explicit confirmation (confirm: true) is required to send campaign emails" });
    }

    const message = (await sequelize.models.CampaignMessage.findOne({
      where: { id: messageId, campaignId }
    })) as any;

    if (!message) {
      return res.status(404).json({ error: "Message not found in this campaign" });
    }

    const allowedStatuses = ["DRAFT", "SCHEDULED"];
    if (!allowedStatuses.includes(message.status)) {
      return res.status(400).json({ error: `Only messages in DRAFT or SCHEDULED status can be sent (current: ${message.status})` });
    }

    const { scheduledAt } = req.body;
    if (scheduledAt !== undefined && scheduledAt !== null && scheduledAt !== "") {
      const scheduledDate = new Date(scheduledAt);
      if (isNaN(scheduledDate.getTime())) {
        return res.status(400).json({ error: "Invalid scheduled date format" });
      }

      const now = new Date();
      if (scheduledDate.getTime() <= now.getTime()) {
        return res.status(400).json({ error: "Scheduled time must be in the future" });
      }

      const maxFutureDate = new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000);
      if (scheduledDate.getTime() > maxFutureDate.getTime()) {
        return res.status(400).json({ error: "Scheduled time cannot be more than 90 days in the future" });
      }

      message.audienceFilter = attachRuntimeUrlsToAudienceFilter(message.audienceFilter, req);

      message.scheduledAt = scheduledDate;
      message.status = "SCHEDULED";
      await message.save();

      const stats = await getMessageStats(message.id);
      return res.status(200).json({
        message: "Message scheduled successfully",
        ...message.toJSON(),
        stats
      });
    }

    const { backendBaseUrl, frontendBaseUrl } = resolveEffectivePublicUrls(req);
    const result = await executeMessageSend(campaignId, messageId, {
      confirm: true,
      baseUrlOverride: backendBaseUrl,
      frontendUrlOverride: frontendBaseUrl
    });
    res.status(202).json({
      message: "Sending started",
      ...result
    });
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
};

export const unscheduleCampaignMessageHandler = async (req: Request, res: Response) => {
  try {
    const campaignId = String(req.params.id);
    const messageId = String(req.params.messageId);

    const { unscheduleMessage } = require("../services/campaignMessageService");
    const result = await unscheduleMessage(campaignId, messageId);

    res.json({
      message: "Message unscheduled successfully",
      campaignMessage: result
    });
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
};

export const resumeCampaignMessage = async (req: Request, res: Response) => {
  try {
    const campaignId = String(req.params.id);
    const messageId = String(req.params.messageId);
    const { confirm } = req.body;

    if (confirm !== true) {
      return res.status(400).json({ error: "Explicit confirmation (confirm: true) is required to resume campaign emails" });
    }

    const message = (await sequelize.models.CampaignMessage.findOne({
      where: { id: messageId, campaignId }
    })) as any;

    if (!message) {
      return res.status(404).json({ error: "Message not found in this campaign" });
    }

    const allowedStatuses = ["PAUSED", "PARTIAL", "FAILED"];
    const canRetrySent = message.status === "SENT" && Boolean(req.body?.retryFailed);
    if (!allowedStatuses.includes(message.status) && !canRetrySent) {
      return res.status(400).json({ error: `Only messages in PAUSED, PARTIAL, or FAILED status can be resumed (current: ${message.status})` });
    }

    const { resumeMessageSend } = require("../services/campaignMessageService");
    const { backendBaseUrl, frontendBaseUrl } = resolveEffectivePublicUrls(req);
    const result = await resumeMessageSend(campaignId, messageId, {
      confirm: true,
      retryFailed: Boolean(req.body?.retryFailed),
      baseUrlOverride: backendBaseUrl,
      frontendUrlOverride: frontendBaseUrl
    });
    res.status(202).json({
      message: "Resuming send delivery",
      ...result
    });
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
};


const escapeCsvCell = (raw: unknown): string => {
  const str = raw === null || raw === undefined ? "" : String(raw);
  const safe = /^[=+\-@]/.test(str) ? `'${str}` : str;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
};

export const getCampaignMessageRecipients = async (req: Request, res: Response) => {
  try {
    const campaignId = String(req.params.id);
    const messageId = String(req.params.messageId);
    const { page = 1, limit = 50, status, search, format } = req.query;
    const offset = (Number(page) - 1) * Number(limit);

    // Validate message belongs to campaign
    const message = await sequelize.models.CampaignMessage.findOne({
      where: { id: messageId, campaignId }
    });
    if (!message) {
      return res.status(404).json({ error: "Message not found in this campaign" });
    }

    const where: any = { campaignMessageId: messageId };
    const normalizedStatus = status ? String(status).trim().toUpperCase() : "ALL";
    if (normalizedStatus && normalizedStatus !== "ALL") {
      where.status = normalizedStatus;
    }
    const cleanSearch = search ? String(search).trim() : "";
    if (cleanSearch) {
      where[Op.or] = [
        { email: { [Op.like]: `%${cleanSearch}%` } },
        { phone: { [Op.like]: `%${cleanSearch}%` } },
        { error: { [Op.like]: `%${cleanSearch}%` } }
      ];
    }

    if (String(format || "").trim().toLowerCase() === "csv") {
      const allRows = (await sequelize.models.CampaignRecipient.findAll({
        where,
        order: [["createdAt", "ASC"]]
      })) as any[];
      const headers = [
        "Email",
        "Phone",
        "Status",
        "Sent At",
        "Delivered At",
        "Read At",
        "Opened At",
        "Clicked At",
        "Unsubscribed At",
        "Skip Reason",
        "Error"
      ];
      const csvLines = [headers.join(",")];
      for (const r of allRows) {
        csvLines.push(
          [
            r.email || "",
            r.phone || "",
            r.status || "",
            r.sentAt ? new Date(r.sentAt).toISOString() : "",
            r.deliveredAt ? new Date(r.deliveredAt).toISOString() : "",
            r.readAt ? new Date(r.readAt).toISOString() : "",
            r.openedAt ? new Date(r.openedAt).toISOString() : "",
            r.clickedAt ? new Date(r.clickedAt).toISOString() : "",
            r.unsubscribedAt ? new Date(r.unsubscribedAt).toISOString() : "",
            r.skipReason || "",
            r.error || ""
          ]
            .map(escapeCsvCell)
            .join(",")
        );
      }
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="campaign-recipients-${messageId.slice(0, 8)}.csv"`
      );
      return res.status(200).send(csvLines.join("\r\n"));
    }

    const { count, rows } = await sequelize.models.CampaignRecipient.findAndCountAll({
      where,
      limit: Number(limit),
      offset,
      order: [["createdAt", "ASC"]]
    });

    res.json({
      total: count,
      page: Number(page),
      limit: Number(limit),
      recipients: rows
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

export const pauseCampaignMessageHandler = async (req: Request, res: Response) => {
  try {
    const campaignId = String(req.params.id);
    const messageId = String(req.params.messageId);
    const message = await pauseMessage(campaignId, messageId);
    res.json({
      message: "Message paused",
      campaignMessage: message
    });
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
};

export const cancelCampaignMessageHandler = async (req: Request, res: Response) => {
  try {
    const campaignId = String(req.params.id);
    const messageId = String(req.params.messageId);
    const message = await cancelMessage(campaignId, messageId);
    res.json({
      message: "Message cancelled",
      campaignMessage: message
    });
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
};

export const trackPixel = async (req: Request, res: Response) => {
  try {
    const recipientId = req.params.recipientId ? String(req.params.recipientId) : "";
    if (recipientId) {
      await handleTrackingPixel(recipientId);
    }
  } catch (error) {
    console.error("[CampaignMessageController] Error handling tracking pixel:", error);
  } finally {
    res.setHeader("Content-Type", "image/gif");
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");
    res.status(200).send(TRANSPARENT_GIF_BUFFER);
  }
};

export const trackClick = async (req: Request, res: Response) => {
  try {
    const recipientId = req.params.recipientId ? String(req.params.recipientId) : "";
    const targetUrl = typeof req.query.url === "string" ? req.query.url : "";
    const rawTag = typeof req.query.tag === "string" ? req.query.tag : "";
    const { backendBaseUrl, frontendBaseUrl } = resolveEffectivePublicUrls(req);
    const { redirectUrl } = await handleClickTracking(recipientId, targetUrl, rawTag, {
      baseUrlOverride: backendBaseUrl,
      frontendUrlOverride: frontendBaseUrl
    });
    if (!redirectUrl) {
      return res.status(400).send("Invalid destination URL");
    }
    return res.redirect(302, redirectUrl);
  } catch (error) {
    console.error("[CampaignMessageController] Error handling click tracking:", error);
    const fallbackUrl = typeof req.query.url === "string" ? req.query.url : "";
    if (/^https?:\/\//i.test(fallbackUrl)) {
      const { backendBaseUrl, frontendBaseUrl } = resolveEffectivePublicUrls(req);
      return res.redirect(302, rewriteLocalhostUrl(fallbackUrl, frontendBaseUrl, backendBaseUrl));
    }
    return res.status(400).send("Invalid destination URL");
  }
};

const ALLOWED_IMAGE_MIMES: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif"
};

const ALLOWED_VIDEO_MIMES: Record<string, string> = {
  "video/mp4": "mp4",
  "video/x-m4v": "mp4",
  "video/mp4v-es": "mp4",
  "video/webm": "webm",
  "video/quicktime": "mov"
};

const ALLOWED_ASSET_MIMES: Record<string, string> = {
  ...ALLOWED_IMAGE_MIMES,
  ...ALLOWED_VIDEO_MIMES
};

const EXT_TO_MIME: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  mp4: "video/mp4",
  m4v: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime"
};

const resolveAssetExtAndMime = (
  rawMime?: string,
  originalName?: string
): { ext: string; mime: string; isVideo: boolean } | null => {
  const cleanMime = String(rawMime || "").trim().toLowerCase();
  let ext = ALLOWED_ASSET_MIMES[cleanMime];
  if (!ext) {
    const rawExt = String(originalName || "").split(".").pop()?.trim().toLowerCase() || "";
    if (EXT_TO_MIME[rawExt]) {
      ext = rawExt === "m4v" ? "mp4" : rawExt === "jpeg" ? "jpg" : rawExt;
    }
  }
  if (!ext) return null;
  const normalizedMime = EXT_TO_MIME[ext] || cleanMime || "application/octet-stream";
  const isVideo = normalizedMime.startsWith("video/");
  return { ext, mime: normalizedMime, isVideo };
};

export const uploadCampaignAsset = async (req: Request, res: Response) => {
  try {
    const file = (req as any).file;
    if (!file || !file.buffer) {
      return res.status(400).json({ error: "No media file provided" });
    }
    const resolved = resolveAssetExtAndMime(file.mimetype, file.originalname);
    if (!resolved) {
      return res.status(400).json({
        error: "Only PNG, JPG, WEBP, GIF images and MP4, WEBM, MOV, M4V videos are supported"
      });
    }
    const { ext, mime, isVideo } = resolved;
    const maxBytes = isVideo ? 100 * 1024 * 1024 : 10 * 1024 * 1024;
    if (file.size > maxBytes) {
      return res.status(400).json({
        error: isVideo ? "Video must be 100 MB or smaller" : "Image must be 10 MB or smaller"
      });
    }

    const filename = `${crypto.randomUUID()}.${ext}`;
    const storageKey = `campaign-assets/${filename}`;
    const storage = getFileStorage();
    await storage.putObject(storageKey, file.buffer, { contentType: mime });

    const { backendBaseUrl: publicBase } = resolveEffectivePublicUrls(req);
    const relativeUrl = `/api/v1/campaign-assets/${filename}`;
    const fullUrl = `${publicBase}${relativeUrl}`;
    const isLocalhost = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i.test(fullUrl);

    return res.status(201).json({
      filename,
      url: fullUrl,
      relativeUrl,
      isLocalhost,
      size: file.size,
      contentType: mime
    });
  } catch (error: any) {
    console.error("[uploadCampaignAsset] Error:", error?.message || error);
    return res.status(500).json({ error: error?.message || "Failed to upload campaign image" });
  }
};

export const serveCampaignAsset = async (req: Request, res: Response) => {
  try {
    const filename = String(req.params.filename || "").trim();
    if (!/^[a-f0-9-]+\.(png|jpg|jpeg|webp|gif|mp4|m4v|webm|mov)$/i.test(filename)) {
      return res.status(400).json({ error: "Invalid asset filename" });
    }
    const ext = filename.split(".").pop()?.toLowerCase() || "png";
    const contentType = EXT_TO_MIME[ext] || "application/octet-stream";
    const storageKey = `campaign-assets/${filename}`;
    const storage = getFileStorage();

    if (typeof storage.createReadStream === "function") {
      try {
        const rangeHeader = typeof req.headers.range === "string" ? req.headers.range : "";
        const head = await storage.getObjectHead(storageKey, 0);
        const total = head.contentLength;

        if (rangeHeader) {
          const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
          if (match && total > 0) {
            if (!match[1] && !match[2]) {
              res.setHeader("Content-Range", `bytes */${total}`);
              return res.status(416).end();
            }
            let start: number;
            let end: number;
            if (!match[1] && match[2]) {
              const suffixLen = parseInt(match[2], 10);
              if (suffixLen <= 0) {
                res.setHeader("Content-Range", `bytes */${total}`);
                return res.status(416).end();
              }
              start = Math.max(0, total - suffixLen);
              end = total - 1;
            } else {
              start = parseInt(match[1], 10);
              end = match[2] ? Math.min(parseInt(match[2], 10), total - 1) : total - 1;
            }
            if (start >= total || start < 0 || start > end) {
              res.setHeader("Content-Range", `bytes */${total}`);
              return res.status(416).end();
            }
            const chunkSize = end - start + 1;
            const rangeStream = storage.createReadStream(storageKey, { start, end });
            res.status(206);
            res.setHeader("Content-Range", `bytes ${start}-${end}/${total}`);
            res.setHeader("Accept-Ranges", "bytes");
            res.setHeader("Content-Length", String(chunkSize));
            res.setHeader("Content-Type", contentType);
            res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
            res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
            rangeStream.on("error", () => {
              if (!res.headersSent) res.status(404).end();
            });
            return rangeStream.pipe(res);
          }
        }

        const stream = storage.createReadStream(storageKey);
        res.setHeader("Content-Type", contentType);
        if (total > 0) {
          res.setHeader("Content-Length", String(total));
        }
        res.setHeader("Accept-Ranges", "bytes");
        res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
        res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
        stream.on("error", () => {
          if (!res.headersSent) res.status(404).end();
        });
        return stream.pipe(res);
      } catch {
        return res.status(404).json({ error: "Asset not found" });
      }
    }

    const signedUrl = await storage.getSignedDownloadUrl(storageKey, { expiresInSeconds: 3600 });
    return res.redirect(302, signedUrl);
  } catch (error: any) {
    return res.status(404).json({ error: "Asset not found" });
  }
};

export const sendTestCampaignEmail = async (req: Request, res: Response) => {
  try {
    const campaignId = String(req.params.id);
    const { toEmail, subject, bodyHtml } = req.body || {};
    const cleanEmail = String(toEmail || "").trim();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({ error: "Please enter a valid test email address" });
    }
    if (!subject || !String(subject).trim()) {
      return res.status(400).json({ error: "Subject line is required to send a test email" });
    }
    if (!bodyHtml || !String(bodyHtml).trim()) {
      return res.status(400).json({ error: "Email body is required to send a test email" });
    }

    const campaign = (await sequelize.models.Campaign.findByPk(campaignId)) as any;
    const campaignName = campaign?.name || "Campaign Preview";
    const campaignCode = campaign?.code ? String(campaign.code).trim() : undefined;
    const sampleLead = {
      id: "preview",
      firstName: "Alex",
      lastName: "Morgan",
      company: "Acme Corp",
      email: cleanEmail
    };

    const { backendBaseUrl, frontendBaseUrl } = resolveEffectivePublicUrls(req);
    const storefrontUrl = buildCampaignStorefrontPublicUrl(campaignCode || campaignId, frontendBaseUrl);
    const renderedSubject = `[TEST] ${renderEmailSubjectForLead(
      String(subject),
      sampleLead,
      campaignName,
      undefined,
      { campaignCode }
    )}`;
    let renderedHtml = renderEmailForLead(String(bodyHtml), sampleLead, campaignName, "", {
      baseUrlOverride: backendBaseUrl,
      frontendUrlOverride: frontendBaseUrl,
      campaignCode,
      storefrontUrl
    });
    renderedHtml = personalizePreviewLinksForTestEmail(
      renderedHtml,
      sampleLead,
      cleanEmail,
      campaign || { id: campaignId, name: campaignName },
      { baseUrlOverride: backendBaseUrl, frontendUrlOverride: frontendBaseUrl }
    );
    const rawBaseUrl = backendBaseUrl.replace(/\/+$/, "");
    const unsubscribeUrl = `${rawBaseUrl}/api/v1/leads/unsubscribe/preview`;

    const attachments = getCampaignEmailLogoAttachments(renderedHtml);
    const isPublicHttpsUnsub = /^https:\/\//i.test(unsubscribeUrl);
    const result = await sendEmail(
      cleanEmail,
      renderedSubject,
      renderedHtml,
      undefined,
      isPublicHttpsUnsub
        ? {
            "List-Unsubscribe": `<${unsubscribeUrl}>`,
            "List-Unsubscribe-Post": "List-Unsubscribe=One-Click"
          }
        : undefined,
      attachments
    );

    return res.json({
      success: true,
      toEmail: cleanEmail,
      subject: renderedSubject,
      provider: (result as any)?.provider || "smtp"
    });
  } catch (error: any) {
    console.error("[sendTestCampaignEmail] Error:", error?.message || error);
    return res.status(500).json({ error: error?.message || "Failed to send test email" });
  }
};

export const generateCampaignPosterHandler = async (req: Request, res: Response) => {
  try {
    const { prompt, style, aspectRatio, brandName, provider } = req.body || {};
    const result = await generateAiCampaignPoster({
      prompt: String(prompt || ""),
      style,
      aspectRatio,
      brandName: brandName ? String(brandName) : "FACE",
      provider: provider === "elevenlabs" || provider === "gemini" ? provider : "auto"
    });

    const { backendBaseUrl: publicBase } = resolveEffectivePublicUrls(req);
    const fullUrl = `${publicBase}${result.relativeUrl}`;
    const isLocalhost = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i.test(fullUrl);

    return res.status(201).json({
      filename: result.filename,
      url: fullUrl,
      relativeUrl: result.relativeUrl,
      isLocalhost,
      modelId: result.modelId,
      generationId: result.generationId,
      contentType: result.contentType,
      size: result.size,
      usedStudioFallback: Boolean(result.usedStudioFallback),
      fallbackHint: result.fallbackHint
    });
  } catch (error: any) {
    const msg = error?.message || "Failed to generate poster with ElevenLabs";
    const status = msg.includes("ELEVENLABS_API_KEY") || msg.includes("short description") ? 400 : 502;
    console.error("[generateCampaignPosterHandler] Error:", msg);
    return res.status(status).json({ error: msg });
  }
};

export const getWhatsAppTemplatesHandler = async (req: Request, res: Response) => {
  try {
    const forceRefresh = req.query.refresh === "1" || req.query.refresh === "true";
    const result = await listWhatsAppTemplates(forceRefresh);
    res.json(result);
  } catch (error: any) {
    console.error("[getWhatsAppTemplatesHandler] Error fetching WhatsApp templates:", error?.message || error);
    res.status(502).json({
      error: "Unable to retrieve WhatsApp templates from Twilio. You can still enter your Content Template SID manually.",
      details: error?.message || String(error)
    });
  }
};

export const getPublicOfferHandler = async (req: Request, res: Response) => {
  try {
    const token = String(req.params.token || "").trim();
    const details = await getPublicOfferDetails(token);
    if (!details) {
      return res.status(404).json({ error: "Offer link is invalid or has expired." });
    }
    return res.json(details);
  } catch (error: any) {
    console.error("[getPublicOfferHandler] Error:", error?.message || error);
    return res.status(500).json({ error: "Failed to load offer details." });
  }
};

export const confirmPublicOfferHandler = async (req: Request, res: Response) => {
  try {
    const token = String(req.params.token || "").trim();
    const { notes, preferredContact, whatsappConsent, selectedItems } = req.body || {};
    const result = await confirmPublicOfferInterest(token, {
      notes,
      preferredContact,
      whatsappConsent: Boolean(whatsappConsent),
      selectedItems: Array.isArray(selectedItems) ? selectedItems : undefined
    });
    return res.json(result);
  } catch (error: any) {
    const msg = error?.message || "Failed to confirm offer interest.";
    const status = msg.includes("Invalid or expired") ? 404 : 400;
    return res.status(status).json({ error: msg });
  }
};

export const getPublicCatalogHandler = async (_req: Request, res: Response) => {
  try {
    const catalog = await getPublicStorefrontCatalog();
    return res.json(catalog);
  } catch (error: any) {
    console.error("[getPublicCatalogHandler] Error:", error?.message || error);
    return res.status(500).json({ error: "Failed to load catalog." });
  }
};

export const submitPublicCatalogQuoteHandler = async (req: Request, res: Response) => {
  try {
    const result = await submitPublicCatalogQuote(req.body || {});
    return res.json(result);
  } catch (error: any) {
    const msg = error?.message || "Failed to submit quote request.";
    return res.status(400).json({ error: msg });
  }
};

export const getCampaignOfferConfigHandler = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const campaign = (await sequelize.models.Campaign.findByPk(String(id))) as any;
    if (!campaign) return res.status(404).json({ error: "Campaign not found" });
    const config = await getCampaignOfferConfig(String(id));
    const { lanFrontendOrigin } = resolveEffectivePublicUrls(req);
    return res.json({
      campaignId: String(campaign.id),
      campaignName: campaign.name,
      campaignCode: campaign.code,
      currency: campaign.currency || "SAR",
      status: campaign.status,
      endDate: campaign.endDate || null,
      storefrontPath: `/c/${encodeURIComponent(String(campaign.code || campaign.id))}`,
      lanAppOrigin: lanFrontendOrigin,
      config
    });
  } catch (error: any) {
    return res.status(500).json({ error: error?.message || "Failed to load campaign offer config" });
  }
};

export const updateCampaignOfferConfigHandler = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const campaign = (await sequelize.models.Campaign.findByPk(String(id))) as any;
    if (!campaign) return res.status(404).json({ error: "Campaign not found" });
    const userId = (req as any).user?.id || null;
    const config = await saveCampaignOfferConfig(String(id), req.body || {}, userId);
    return res.json({
      campaignId: String(campaign.id),
      storefrontPath: `/c/${encodeURIComponent(String(campaign.code || campaign.id))}`,
      config
    });
  } catch (error: any) {
    return res.status(500).json({ error: error?.message || "Failed to save campaign offer config" });
  }
};

export const getStorefrontDefaultHeroHandler = async (_req: Request, res: Response) => {
  try {
    const config = await getStorefrontDefaultHeroConfig();
    return res.json(config);
  } catch (error: any) {
    return res.status(500).json({ error: error?.message || "Failed to load default hero settings" });
  }
};

export const updateStorefrontDefaultHeroHandler = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.id || null;
    const config = await saveStorefrontDefaultHeroConfig(req.body || {}, userId);
    return res.json(config);
  } catch (error: any) {
    return res.status(500).json({ error: error?.message || "Failed to save default hero settings" });
  }
};

export const getStorefrontCategoryImagesHandler = async (_req: Request, res: Response) => {
  try {
    const categoryImages = await getStorefrontCategoryImages();
    return res.json({ categoryImages });
  } catch (error: any) {
    return res.status(500).json({ error: error?.message || "Failed to load category default images" });
  }
};

export const updateStorefrontCategoryImagesHandler = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.id || null;
    const categoryImages = await saveStorefrontCategoryImages(req.body || {}, userId);
    return res.json({ categoryImages });
  } catch (error: any) {
    return res.status(500).json({ error: error?.message || "Failed to save category default images" });
  }
};

export const getPublicCampaignStorefrontHandler = async (req: Request, res: Response) => {
  try {
    const code = String(req.params.code || "").trim();
    const details = await getPublicCampaignStorefront(code);
    if (!details) {
      return res.status(404).json({ error: "Campaign storefront not found." });
    }
    return res.json(details);
  } catch (error: any) {
    console.error("[getPublicCampaignStorefrontHandler] Error:", error?.message || error);
    return res.status(500).json({ error: "Failed to load campaign storefront." });
  }
};

export const submitPublicCampaignStorefrontQuoteHandler = async (req: Request, res: Response) => {
  try {
    const code = String(req.params.code || "").trim();
    const result = await submitPublicCampaignStorefrontQuote(code, req.body || {});
    return res.json(result);
  } catch (error: any) {
    const msg = error?.message || "Failed to submit campaign quote request.";
    const status = msg.includes("not found") ? 404 : 400;
    return res.status(status).json({ error: msg });
  }
};
