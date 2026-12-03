import { Request, Response } from "express";
import { randomUUID } from "crypto";
import { getAuthUrl, exchangeCodeForTokens, encryptToken, decryptToken, fetchUnreadEmails } from "../services/gmailService";
import { ingestLead, processGmailConnector } from "../services/leadIngestion";
import { GmailConfig, FlaggedLead, sequelize } from "@nexus-crm/database";
import { evaluateInboundEmail } from "../lead-security-layer/intentFilter";
import { extractEmailMetadata } from "../lead-security-layer/intentFilter/headerParser";
import { handlePromoteOnReply } from "../lead-security-layer/intentFilter/autoReplyService";
import { attachEmailToLeadActivity } from "../lead-security-layer/intentFilter/attachActivity";
import { getSenderContext } from "../lead-security-layer/intentFilter/senderContext";
import { getIntakeSettings, findTeamByRecipientEmail, pickTeamMemberRoundRobin } from "../services/intakeSettingsService";

async function assignLeadToTeamMembersIfConfigured(leadId: string | null | undefined, teamChannel: any): Promise<void> {
  if (!leadId || !teamChannel || teamChannel.scope !== "specific_team") return;
  const memberIds = Array.isArray(teamChannel.memberIds) ? teamChannel.memberIds : [];
  if (memberIds.length === 0) return;
  const pickedRepId = await pickTeamMemberRoundRobin(memberIds);
  if (!pickedRepId) return;
  const LeadModel = sequelize.models.Lead;
  if (LeadModel) {
    await LeadModel.update({ assignedToId: pickedRepId }, { where: { id: leadId } }).catch((err: any) =>
      console.warn("[gmailController] Team member assignment warn:", err?.message)
    );
  }
}

const EMAIL_SERVICE_PATTERNS: { key: string; re: RegExp }[] = [
  { key: "portable_cabins", re: /\b(cabin|cabins|porta\s?cabin|portable\s?office|porta\s?toilet|portable\s?toilet|container|prefab|modular)\b/i },
  { key: "fire_safety", re: /\b(fire\s?fighting|fire\s?alarm|sprinkler|extinguisher|fm200|civil\s?defense|hse|safety\s?system)\b/i },
  { key: "civil_construction", re: /\b(civil|excavation|concrete|foundation|asphalt|fencing|road\s?work|warehouse\s?build)\b/i },
  { key: "mep_hvac", re: /\b(hvac|chiller|air\s?condition|electrical|plumbing|mep|switchgear|transformer)\b/i },
  { key: "power_generators", re: /\b(generator|genset|kva|power\s?rental|diesel\s?generator|light\s?tower)\b/i },
  { key: "equipment_rental", re: /\b(crane|forklift|boom\s?lift|manlift|scaffolding|heavy\s?equipment)\b/i },
  { key: "security_cctv", re: /\b(cctv|access\s?control|boom\s?barrier|security\s?system|gate\s?barrier)\b/i }
];

function detectEmailServiceCategory(text: string): string | null {
  const s = String(text || "");
  for (const p of EMAIL_SERVICE_PATTERNS) {
    if (p.re.test(s)) return p.key;
  }
  return null;
}

export function shouldAutoSplitEmailIntoNewLead(email: { subject?: string; body?: string; rawPayload?: any }, existingLead: any): boolean {
  if (!existingLead) return false;
  const subject = String(email.subject || "").trim();
  const headers: any[] = email.rawPayload?.payload?.headers || [];
  const hasReplyHeader = headers.some(
    (h: any) => ["in-reply-to", "references"].includes(String(h?.name || "").toLowerCase()) && String(h?.value || "").trim()
  );

  // True replies (Re: or In-Reply-To header) always stay on the existing Lead
  if (/^(re|fwd):/i.test(subject) || hasReplyHeader) {
    return false;
  }

  // Brand-new email thread while existing Lead is already Converted or in Site Inspection -> Auto-Split
  const statusUpper = String(existingLead.status || "").toUpperCase();
  const siUpper = String(existingLead.siteInspectionStatus || "").toUpperCase();
  if (
    statusUpper === "CONVERTED" ||
    ["REQUESTED", "SCHEDULED", "IN_PROGRESS", "COMPLETED"].includes(siUpper)
  ) {
    return true;
  }

  // Brand-new email thread asking for a DIFFERENT service division -> Auto-Split
  const newCategory = detectEmailServiceCategory(`${subject} ${email.body || ""}`);
  const oldCategory = detectEmailServiceCategory(
    `${existingLead.industry || ""} ${existingLead.sourceDetail || ""} ${existingLead.requirements || ""}`
  );
  if (newCategory && oldCategory && newCategory !== oldCategory) {
    return true;
  }

  return false;
}

async function resolveEmailTeamTag(email: any, fallbackEmail?: string | null): Promise<{ tag: string; teamChannel: any }> {
  const candidates = [email?.recipientEmail, fallbackEmail].filter((v): v is string => Boolean(v && String(v).includes("@")));
  for (const addr of candidates) {
    const matched = await findTeamByRecipientEmail(addr).catch(() => null);
    if (matched) {
      const label =
        matched.scope === "all_teams"
          ? `[All Teams · ${matched.emailAddress}]`
          : `[Team: ${matched.teamName} · ${matched.emailAddress}]`;
      return { tag: label, teamChannel: matched };
    }
  }
  return { tag: "", teamChannel: null };
}

// Concurrency-capped queue for background shadow evaluations
class ShadowEvaluationQueue {
  private running = 0;
  private queue: (() => Promise<void>)[] = [];
  private concurrency: number;

  constructor(concurrency = 3) {
    this.concurrency = concurrency;
  }

  enqueue(task: () => Promise<void>) {
    this.queue.push(task);
    this.processNext();
  }

  private processNext() {
    if (this.running >= this.concurrency || this.queue.length === 0) {
      return;
    }
    const task = this.queue.shift();
    if (!task) return;
    this.running++;
    task()
      .catch((err) => {
        console.warn("[gmailController] Shadow evaluation task error:", err?.message || err);
      })
      .finally(() => {
        this.running--;
        this.processNext();
      });
  }
}

export const shadowQueue = new ShadowEvaluationQueue(3);

export const getGmailAuthUrl = async (req: Request, res: Response) => {
  try {
    const clientId = process.env.GMAIL_CLIENT_ID;
    const clientSecret = process.env.GMAIL_CLIENT_SECRET;

    if (!clientId || !clientSecret || clientId.includes("your_") || clientSecret.includes("your_")) {
      // In demo mode with placeholder keys, return MOCK_CLIENT_ID URL so frontend mock flow triggers seamlessly
      return res.json({ url: "https://accounts.google.com/o/oauth2/v2/auth?client_id=MOCK_CLIENT_ID" });
    }

    const url = getAuthUrl();
    res.json({ url });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

export const connectGmail = async (req: Request, res: Response) => {
  try {
    const { code } = req.body;
    if (!code) {
      return res.status(400).json({ error: "Code is required" });
    }

    const { email, refreshToken } = await exchangeCodeForTokens(code);
    if (!refreshToken) {
      return res.status(400).json({ error: "Consent not completed (no refresh token returned). Re-authenticate and check permissions." });
    }

    const encrypted = encryptToken(refreshToken);

    // Save configuration
    await GmailConfig.destroy({ where: {} }); // only support single Gmail integration for simplicity
    await GmailConfig.create({
      id: randomUUID(),
      connectedEmail: email,
      encryptedRefreshToken: encrypted,
      lastSyncedAt: new Date()
    });

    res.json({ success: true, email });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

export const getGmailStatus = async (req: Request, res: Response) => {
  try {
    const config = await GmailConfig.findOne();
    if (!config) {
      return res.json({ connected: false });
    }
    res.json({
      connected: true,
      email: config.connectedEmail,
      lastSyncedAt: config.lastSyncedAt
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

export const disconnectGmail = async (req: Request, res: Response) => {
  try {
    await GmailConfig.destroy({ where: {} });
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

const PROCESSED_GMAIL_IDS_KEY = "gmail_processed_message_ids";

async function loadProcessedGmailIds(): Promise<Set<string>> {
  try {
    const WorkspaceSetting = sequelize.models.WorkspaceSetting;
    if (!WorkspaceSetting) return new Set();
    const row: any = await WorkspaceSetting.findOne({ where: { key: PROCESSED_GMAIL_IDS_KEY } });
    if (!row?.value) return new Set();
    const parsed = JSON.parse(row.value);
    return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

async function saveProcessedGmailIds(ids: Set<string>): Promise<void> {
  try {
    const WorkspaceSetting = sequelize.models.WorkspaceSetting;
    if (!WorkspaceSetting) return;
    const trimmed = Array.from(ids).slice(-500);
    const [row, created] = await WorkspaceSetting.findOrCreate({
      where: { key: PROCESSED_GMAIL_IDS_KEY },
      defaults: {
        id: randomUUID(),
        key: PROCESSED_GMAIL_IDS_KEY,
        value: JSON.stringify(trimmed),
        description: "Processed Gmail message IDs for deduplicated auto-sync"
      }
    });
    if (!created) {
      await (row as any).update({ value: JSON.stringify(trimmed) });
    }
  } catch (err: any) {
    console.warn("[gmailController] Could not persist processed Gmail IDs:", err?.message);
  }
}

let gmailSyncInFlight = false;

export const runGmailSyncForActiveConfig = async (options?: { isBackground?: boolean }): Promise<{
  connected: boolean;
  ingestedCount: number;
  heldCount: number;
  skippedCount: number;
}> => {
  if (gmailSyncInFlight) {
    return { connected: true, ingestedCount: 0, heldCount: 0, skippedCount: 0 };
  }
  const config = await GmailConfig.findOne();
  if (!config) {
    return { connected: false, ingestedCount: 0, heldCount: 0, skippedCount: 0 };
  }
  if (options?.isBackground && config.encryptedRefreshToken.includes("mock_")) {
    // Do not auto-generate mock demo leads in background every 2 minutes
    return { connected: true, ingestedCount: 0, heldCount: 0, skippedCount: 0 };
  }

  gmailSyncInFlight = true;
  try {
    let ingestedCount = 0;
    let heldCount = 0;
    let skippedCount = 0;

    if (config.encryptedRefreshToken.includes("mock_")) {
      // In Demo mode (manual button click): run simulated lead ingestion
      const leadId = await processGmailConnector();
      ingestedCount = leadId ? 1 : 0;
    } else {
      const decrypted = decryptToken(config.encryptedRefreshToken);
      const processedIds = await loadProcessedGmailIds();
      const sinceDate = (config as any).createdAt ? new Date((config as any).createdAt) : null;
      const emails = await fetchUnreadEmails(decrypted, { sinceDate, processedIds });
      const intakeSettings = await getIntakeSettings().catch(() => null);
      const mode = (intakeSettings?.emailFilterMode || process.env.INTENT_FILTER_MODE || "enforce").toLowerCase();

      if (mode === "off") {
        for (const email of emails) {
          const { tag, teamChannel } = await resolveEmailTeamTag(email, config.connectedEmail);
          const leadId = await ingestLead({
            firstName: email.senderName.split(" ")[0] || "Unknown",
            lastName: email.senderName.split(" ").slice(1).join(" ") || "Sender",
            email: email.senderEmail,
            phone: email.phone,
            company: email.senderName + " Org",
            source: "Gmail Connector",
            sourceDetail: tag ? `${tag} Email Subject: ${email.subject}` : `Email Subject: ${email.subject}`,
            message: email.body,
            rawPayload: { ...email.rawPayload, teamChannel }
          });
          await assignLeadToTeamMembersIfConfigured(leadId, teamChannel);
          if (email.id) processedIds.add(email.id);
          ingestedCount++;
        }
      } else if (mode === "shadow") {
        for (const email of emails) {
          const { tag, teamChannel } = await resolveEmailTeamTag(email, config.connectedEmail);
          const leadId = await ingestLead({
            firstName: email.senderName.split(" ")[0] || "Unknown",
            lastName: email.senderName.split(" ").slice(1).join(" ") || "Sender",
            email: email.senderEmail,
            phone: email.phone,
            company: email.senderName + " Org",
            source: "Gmail Connector",
            sourceDetail: tag ? `${tag} Email Subject: ${email.subject}` : `Email Subject: ${email.subject}`,
            message: email.body,
            rawPayload: { ...email.rawPayload, teamChannel }
          });
          await assignLeadToTeamMembersIfConfigured(leadId, teamChannel);
          if (email.id) processedIds.add(email.id);
          ingestedCount++;

          setImmediate(() => {
            try {
              shadowQueue.enqueue(async () => {
                try {
                  const emailMeta = email.emailMeta || extractEmailMetadata(email.rawPayload);
                  const timeoutMs = parseInt(process.env.SHADOW_GATE_TIMEOUT_MS || process.env.INTENT_FILTER_TIMEOUT_MS || "10000", 10);
                  let timer: NodeJS.Timeout;
                  const timeoutPromise = new Promise((_, reject) => {
                    timer = setTimeout(() => reject(new Error("Shadow gate evaluation timeout")), timeoutMs);
                    if (timer.unref) timer.unref();
                  });
                  try {
                    await Promise.race([
                      evaluateInboundEmail("email", emailMeta, email.body, leadId),
                      timeoutPromise
                    ]);
                  } finally {
                    clearTimeout(timer!);
                  }
                } catch (gateErr: any) {
                  console.warn("[gmailController] Shadow gate error:", gateErr.message);
                }
              });
            } catch (err: any) {
              console.warn("[gmailController] Failed to schedule shadow evaluation:", err.message);
            }
          });
        }
      } else {
        // Mode ENFORCE: Gate runs before ingestion
        for (const email of emails) {
          let intentVerdict: any = null;
          try {
            const emailMeta = email.emailMeta || extractEmailMetadata(email.rawPayload);
            intentVerdict = await evaluateInboundEmail("email", emailMeta, email.body);
          } catch (err: any) {
            console.error("[gmailController] Intent Filter evaluation error:", err.message);
            intentVerdict = { action: "REVIEW", label: "too_vague", score: 50, reason: err.message };
          }

          if (intentVerdict && intentVerdict.action === "ATTACH_EXISTING") {
            let targetLeadId = intentVerdict.openLeadId;
            if (!targetLeadId) {
              try {
                const ctx = await getSenderContext(email.senderEmail);
                targetLeadId = ctx.openLeadId;
              } catch (ctxErr: any) {
                console.warn("[gmailController] Failed to get sender context fallback:", ctxErr?.message);
              }
            }

            let attachedSuccessfully = false;
            if (targetLeadId) {
              // Smart mid-cycle check: if this is a brand-new email thread for a different service
              // or while the existing Lead is already in Site Inspection / Converted, auto-split into a new Lead!
              const existingLead = sequelize.models.Lead
                ? await sequelize.models.Lead.findByPk(targetLeadId).catch(() => null)
                : null;
              const shouldSplit = existingLead ? shouldAutoSplitEmailIntoNewLead(email, existingLead) : false;

              if (shouldSplit) {
                console.log(
                  `[gmailController] Auto-splitting new RFQ email ("${email.subject}") from existing Lead ${targetLeadId} into a brand-new Lead.`
                );
              } else {
                try {
                  await attachEmailToLeadActivity({
                    leadId: targetLeadId,
                    subject: email.subject || "Email Received",
                    body: email.body,
                    createdById: null,
                    channelSource: "gmail"
                  });
                  attachedSuccessfully = true;
                } catch (actErr: any) {
                  console.warn("[gmailController] Activity attach error:", actErr.message);
                }
              }
            }

            if (attachedSuccessfully) {
              if (email.id) processedIds.add(email.id);
              skippedCount++;
              continue;
            }
          }

          if (intentVerdict && ["PENDING_CLARIFY", "REVIEW", "ARCHIVE"].includes(intentVerdict.action)) {
            let holdWritten = false;
            if (FlaggedLead) {
              try {
                await FlaggedLead.create({
                  id: randomUUID(),
                  payload: email.rawPayload,
                  source: "Gmail Connector",
                  channel: "email",
                  reason: intentVerdict.reason,
                  disposition: intentVerdict.action === "PENDING_CLARIFY"
                    ? "pending_clarification"
                    : intentVerdict.action === "ARCHIVE"
                    ? "archived"
                    : "review",
                  intentLabel: intentVerdict.label,
                  intentScore: intentVerdict.score,
                  explanation: intentVerdict.reason,
                  senderEmail: email.senderEmail,
                  subject: email.subject,
                  reviewed: false
                });
                holdWritten = true;
              } catch (flagErr: any) {
                console.warn("[gmailController] FlaggedLead create error:", flagErr.message);
              }
            }

            if (email.id) processedIds.add(email.id);
            if (holdWritten || intentVerdict.action === "ARCHIVE") {
              heldCount++;
              continue;
            }
          }

          const { tag, teamChannel } = await resolveEmailTeamTag(email, config.connectedEmail);
          const newLeadId = await ingestLead({
            firstName: email.senderName.split(" ")[0] || "Unknown",
            lastName: email.senderName.split(" ").slice(1).join(" ") || "Sender",
            email: email.senderEmail,
            phone: email.phone,
            company: email.senderName + " Org",
            source: "Gmail Connector",
            sourceDetail: tag ? `${tag} Email Subject: ${email.subject}` : `Email Subject: ${email.subject}`,
            message: email.body,
            rawPayload: { ...email.rawPayload, teamChannel }
          });
          await assignLeadToTeamMembersIfConfigured(newLeadId, teamChannel);
          if (email.id) processedIds.add(email.id);

          ingestedCount++;

          if (newLeadId) {
            try {
              await handlePromoteOnReply(email.senderEmail, newLeadId);
            } catch (e) {}
          }
        }
      }

      await saveProcessedGmailIds(processedIds);
    }

    config.lastSyncedAt = new Date();
    await config.save();

    return { connected: true, ingestedCount, heldCount, skippedCount };
  } finally {
    gmailSyncInFlight = false;
  }
};

export const startGmailAutoSyncScheduler = () => {
  const intervalMs = parseInt(process.env.GMAIL_AUTO_SYNC_INTERVAL_MS || "120000", 10);
  const timer = setInterval(async () => {
    try {
      const res = await runGmailSyncForActiveConfig({ isBackground: true });
      if (res.ingestedCount > 0 || res.heldCount > 0) {
        console.log(
          `[Gmail Auto-Sync] Ingested ${res.ingestedCount} lead(s), held ${res.heldCount} non-RFQ email(s) in AI Intake Queue.`
        );
      }
    } catch (err: any) {
      console.warn("[Gmail Auto-Sync] Background poll warning:", err?.message || err);
    }
  }, intervalMs);
  if (timer.unref) timer.unref();
  console.log(`[Gmail Auto-Sync] Scheduler started (polling every ${Math.round(intervalMs / 1000)}s).`);
};

export const syncGmail = async (req: Request, res: Response) => {
  try {
    const result = await runGmailSyncForActiveConfig({ isBackground: false });
    if (!result.connected) {
      return res.status(400).json({ error: "Gmail is not connected" });
    }

    const parts: string[] = [];
    if (result.ingestedCount > 0) parts.push(`${result.ingestedCount} new lead(s) ingested`);
    if (result.heldCount > 0) parts.push(`${result.heldCount} non-RFQ email(s) held in AI Intake Queue`);
    const summary = parts.length > 0 ? `Gmail synced: ${parts.join(", ")}.` : "Gmail synced: inbox is up to date.";

    res.json({
      success: true,
      ingestedCount: result.ingestedCount,
      heldCount: result.heldCount,
      message: summary
    });
  } catch (error: any) {
    console.error("[gmailController] syncGmail error:", error?.message || error);
    res.status(500).json({ error: error.message });
  }
};
