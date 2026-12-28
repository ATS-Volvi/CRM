import crypto from "crypto";
import { sequelize } from "@nexus-crm/database";

export type IntakeRequiredField = "service" | "location" | "name" | "company" | "email";
export type EmailFilterMode = "enforce" | "shadow" | "off";
export type WhatsAppEscalateAction = "auto_promote" | "notify_manager";

export interface IntakeSettings {
  // Email AI Intent Filter
  emailFilterMode: EmailFilterMode;
  // WhatsApp AI Intake Gate
  whatsappIntakeEnabled: boolean;
  whatsappRequiredFields: IntakeRequiredField[];
  whatsappRepeatFastTrack: boolean;
  whatsappGreetingEn: string;
  whatsappGreetingAr: string;
  // Abandoned WhatsApp Auto-Nudge & Escalation
  whatsappNudgeEnabled: boolean;
  whatsappNudgeAfterMinutes: number;
  whatsappEscalateAfterMinutes: number;
  whatsappEscalateAction: WhatsAppEscalateAction;
  // Cross-Channel Deduplication (Email <-> WhatsApp)
  crossChannelDedupEnabled: boolean;
}

const SETTING_KEY = "ai_intake_settings";
const CACHE_TTL_MS = 15_000;

let cachedSettings: IntakeSettings | null = null;
let cacheExpiresAt = 0;

export function getDefaultIntakeSettings(): IntakeSettings {
  const envMode = (process.env.INTENT_FILTER_MODE || "enforce").trim().toLowerCase();
  const emailFilterMode: EmailFilterMode =
    envMode === "off" || envMode === "shadow" || envMode === "enforce" ? envMode : "enforce";

  return {
    emailFilterMode,
    whatsappIntakeEnabled: true,
    whatsappRequiredFields: ["service", "location", "name", "company", "email"],
    whatsappRepeatFastTrack: true,
    whatsappGreetingEn: "Thank you for contacting FACE!",
    whatsappGreetingAr: "أهلاً بك في FACE! شكراً لتواصلك معنا.",
    whatsappNudgeEnabled: true,
    whatsappNudgeAfterMinutes: 30,
    whatsappEscalateAfterMinutes: 120,
    whatsappEscalateAction: "auto_promote",
    crossChannelDedupEnabled: true
  };
}

function sanitizeSettings(raw: any): IntakeSettings {
  const defaults = getDefaultIntakeSettings();
  if (!raw || typeof raw !== "object") return defaults;

  const allowedModes: EmailFilterMode[] = ["enforce", "shadow", "off"];
  const allowedFields: IntakeRequiredField[] = ["service", "location", "name", "company", "email"];
  const allowedActions: WhatsAppEscalateAction[] = ["auto_promote", "notify_manager"];

  const emailFilterMode: EmailFilterMode = allowedModes.includes(raw.emailFilterMode)
    ? raw.emailFilterMode
    : defaults.emailFilterMode;

  const whatsappRequiredFields: IntakeRequiredField[] = Array.isArray(raw.whatsappRequiredFields)
    ? raw.whatsappRequiredFields.filter((f: any) => allowedFields.includes(f))
    : defaults.whatsappRequiredFields;

  const nudgeMins = Number(raw.whatsappNudgeAfterMinutes);
  const escalateMins = Number(raw.whatsappEscalateAfterMinutes);

  const whatsappNudgeAfterMinutes =
    Number.isFinite(nudgeMins) && nudgeMins >= 5 && nudgeMins <= 1440
      ? Math.round(nudgeMins)
      : defaults.whatsappNudgeAfterMinutes;

  const whatsappEscalateAfterMinutes =
    Number.isFinite(escalateMins) && escalateMins >= whatsappNudgeAfterMinutes + 5 && escalateMins <= 4320
      ? Math.round(escalateMins)
      : Math.max(defaults.whatsappEscalateAfterMinutes, whatsappNudgeAfterMinutes + 30);

  return {
    emailFilterMode,
    whatsappIntakeEnabled:
      typeof raw.whatsappIntakeEnabled === "boolean"
        ? raw.whatsappIntakeEnabled
        : defaults.whatsappIntakeEnabled,
    whatsappRequiredFields:
      whatsappRequiredFields.length > 0 ? whatsappRequiredFields : ["service"],
    whatsappRepeatFastTrack:
      typeof raw.whatsappRepeatFastTrack === "boolean"
        ? raw.whatsappRepeatFastTrack
        : defaults.whatsappRepeatFastTrack,
    whatsappGreetingEn:
      typeof raw.whatsappGreetingEn === "string" && raw.whatsappGreetingEn.trim().length > 0
        ? raw.whatsappGreetingEn.trim().slice(0, 300)
        : defaults.whatsappGreetingEn,
    whatsappGreetingAr:
      typeof raw.whatsappGreetingAr === "string" && raw.whatsappGreetingAr.trim().length > 0
        ? raw.whatsappGreetingAr.trim().slice(0, 300)
        : defaults.whatsappGreetingAr,
    whatsappNudgeEnabled:
      typeof raw.whatsappNudgeEnabled === "boolean"
        ? raw.whatsappNudgeEnabled
        : defaults.whatsappNudgeEnabled,
    whatsappNudgeAfterMinutes,
    whatsappEscalateAfterMinutes,
    whatsappEscalateAction: allowedActions.includes(raw.whatsappEscalateAction)
      ? raw.whatsappEscalateAction
      : defaults.whatsappEscalateAction,
    crossChannelDedupEnabled:
      typeof raw.crossChannelDedupEnabled === "boolean"
        ? raw.crossChannelDedupEnabled
        : defaults.crossChannelDedupEnabled
  };
}

export function clearIntakeSettingsCache(): void {
  cachedSettings = null;
  cacheExpiresAt = 0;
}

export async function getIntakeSettings(forceRefresh = false): Promise<IntakeSettings> {
  const now = Date.now();
  if (process.env.NODE_ENV !== "test" && !forceRefresh && cachedSettings && now < cacheExpiresAt) {
    return cachedSettings;
  }

  try {
    const { WorkspaceSetting } = sequelize.models;
    if (!WorkspaceSetting) {
      return getDefaultIntakeSettings();
    }
    const row: any = await WorkspaceSetting.findOne({ where: { key: SETTING_KEY } });
    if (!row?.value) {
      const defaults = getDefaultIntakeSettings();
      cachedSettings = defaults;
      cacheExpiresAt = now + CACHE_TTL_MS;
      return defaults;
    }
    const parsed = JSON.parse(row.value);
    const sanitized = sanitizeSettings(parsed);
    cachedSettings = sanitized;
    cacheExpiresAt = now + CACHE_TTL_MS;
    return sanitized;
  } catch (err: any) {
    console.warn("[IntakeSettings] Failed to load settings, using defaults:", err?.message);
    return getDefaultIntakeSettings();
  }
}

export async function saveIntakeSettings(patch: Partial<IntakeSettings>): Promise<IntakeSettings> {
  const current = await getIntakeSettings(true);
  const merged = sanitizeSettings({ ...current, ...patch });

  const { WorkspaceSetting } = sequelize.models;
  if (WorkspaceSetting) {
    const [row, created] = await WorkspaceSetting.findOrCreate({
      where: { key: SETTING_KEY },
      defaults: {
        id: crypto.randomUUID(),
        key: SETTING_KEY,
        value: JSON.stringify(merged),
        description: "AI Lead Intake Gate Settings (Email Filter, WhatsApp Intake, Auto-Nudge, Cross-Channel Dedup)"
      }
    });
    if (!created) {
      await (row as any).update({ value: JSON.stringify(merged) });
    }
  }

  cachedSettings = merged;
  cacheExpiresAt = Date.now() + CACHE_TTL_MS;
  return merged;
}

// ─── Multi-Team WhatsApp Numbers Registry (stored in WorkspaceSettings) ──────

export interface TeamWhatsAppNumber {
  id: string;
  scope?: "all_teams" | "specific_team";
  teamName: string;
  phoneNumber: string;
  defaultOwnerId?: string | null;
  defaultOwnerName?: string | null;
  memberIds?: string[];
  memberNames?: string[];
  isActive: boolean;
  isDefault?: boolean;
}

const TEAM_NUMBERS_KEY = "whatsapp_team_numbers";

function normalizeTeamNumberDigits(val?: string | null): string {
  const digits = String(val || "").replace(/\D/g, "");
  return digits.length > 10 ? digits.slice(-10) : digits;
}

function getDefaultTeamNumbers(): TeamWhatsAppNumber[] {
  const envNum = (
    process.env.TWILIO_WHATSAPP_NUMBER ||
    process.env.TWILIO_PHONE_NUMBER ||
    "+14155238886"
  )
    .trim()
    .replace(/^whatsapp:/i, "");

  return [
    {
      id: "default-primary-team",
      scope: "all_teams",
      teamName: "All Teams (Company-Wide)",
      phoneNumber: envNum || "+14155238886",
      defaultOwnerId: null,
      defaultOwnerName: "Auto-Assign (Assignment Engine)",
      isActive: true,
      isDefault: true
    }
  ];
}

export async function getTeamWhatsAppNumbers(): Promise<TeamWhatsAppNumber[]> {
  try {
    const { WorkspaceSetting } = sequelize.models;
    if (!WorkspaceSetting) return getDefaultTeamNumbers();
    const row: any = await WorkspaceSetting.findOne({ where: { key: TEAM_NUMBERS_KEY } });
    if (!row?.value) return getDefaultTeamNumbers();
    const parsed = JSON.parse(row.value);
    if (!Array.isArray(parsed) || parsed.length === 0) return getDefaultTeamNumbers();
    return parsed;
  } catch (err: any) {
    console.warn("[IntakeSettings] Failed to load team WhatsApp numbers:", err?.message);
    return getDefaultTeamNumbers();
  }
}

export async function saveTeamWhatsAppNumbers(rawList: any[]): Promise<TeamWhatsAppNumber[]> {
  const cleaned: TeamWhatsAppNumber[] = (Array.isArray(rawList) ? rawList : [])
    .filter((item) => item && typeof item.phoneNumber === "string" && item.phoneNumber.trim())
    .map((item, idx) => {
      const scope: "all_teams" | "specific_team" =
        item.scope === "all_teams" ? "all_teams" : "specific_team";
      const teamName =
        scope === "all_teams"
          ? "All Teams (Company-Wide)"
          : String(item.teamName || "Sales Team").trim().slice(0, 120);
      return {
        id: typeof item.id === "string" && item.id.trim() ? item.id.trim() : crypto.randomUUID(),
        scope,
        teamName,
        phoneNumber: item.phoneNumber.trim().replace(/^whatsapp:/i, "").slice(0, 32),
        defaultOwnerId: item.defaultOwnerId ? String(item.defaultOwnerId) : null,
        defaultOwnerName: item.defaultOwnerName ? String(item.defaultOwnerName).trim().slice(0, 120) : null,
        memberIds:
          scope === "all_teams"
            ? []
            : Array.isArray(item.memberIds)
              ? item.memberIds.map((m: any) => String(m).trim()).filter(Boolean)
              : [],
        memberNames:
          scope === "all_teams"
            ? []
            : Array.isArray(item.memberNames)
              ? item.memberNames.map((n: any) => String(n).trim()).filter(Boolean)
              : [],
        isActive: typeof item.isActive === "boolean" ? item.isActive : true,
        isDefault: Boolean(item.isDefault) || idx === 0
      };
    });

  const finalList = cleaned.length > 0 ? cleaned : getDefaultTeamNumbers();

  const { WorkspaceSetting } = sequelize.models;
  if (WorkspaceSetting) {
    const [row, created] = await WorkspaceSetting.findOrCreate({
      where: { key: TEAM_NUMBERS_KEY },
      defaults: {
        id: crypto.randomUUID(),
        key: TEAM_NUMBERS_KEY,
        value: JSON.stringify(finalList),
        description: "Multi-Team WhatsApp Business Number Routing Registry"
      }
    });
    if (!created) {
      await (row as any).update({ value: JSON.stringify(finalList) });
    }
  }

  return finalList;
}

export async function findTeamByInboundNumber(toNumber?: string | null): Promise<TeamWhatsAppNumber | null> {
  const targetKey = normalizeTeamNumberDigits(toNumber);
  if (targetKey.length < 7) return null;
  const list = await getTeamWhatsAppNumbers();
  const match = list.find(
    (t) => t.isActive && normalizeTeamNumberDigits(t.phoneNumber) === targetKey
  );
  return match || null;
}

// ─── Multi-Team Email Inboxes Registry (stored in WorkspaceSettings) ─────────

export interface TeamEmailInbox {
  id: string;
  emailAddress: string;
  scope: "all_teams" | "specific_team";
  teamName: string;
  memberIds?: string[];
  memberNames?: string[];
  isActive: boolean;
  isDefault?: boolean;
}

const TEAM_EMAILS_KEY = "email_team_inboxes";

function getDefaultTeamEmails(): TeamEmailInbox[] {
  const envEmail = (process.env.SALES_INBOX_EMAIL || process.env.SMTP_USER || "").trim().toLowerCase();
  if (!envEmail || envEmail.includes("your_") || envEmail.includes("example.com")) {
    return [];
  }
  return [
    {
      id: "default-primary-email",
      emailAddress: envEmail,
      scope: "all_teams",
      teamName: "All Teams (Company-Wide)",
      isActive: true,
      isDefault: true
    }
  ];
}

export async function getTeamEmailInboxes(): Promise<TeamEmailInbox[]> {
  try {
    const { WorkspaceSetting } = sequelize.models;
    if (!WorkspaceSetting) return getDefaultTeamEmails();
    const row: any = await WorkspaceSetting.findOne({ where: { key: TEAM_EMAILS_KEY } });
    if (!row?.value) return getDefaultTeamEmails();
    const parsed = JSON.parse(row.value);
    return Array.isArray(parsed) ? parsed : getDefaultTeamEmails();
  } catch (err: any) {
    console.warn("[IntakeSettings] Failed to load team email inboxes:", err?.message);
    return getDefaultTeamEmails();
  }
}

export async function saveTeamEmailInboxes(rawList: any[]): Promise<TeamEmailInbox[]> {
  const cleaned: TeamEmailInbox[] = (Array.isArray(rawList) ? rawList : [])
    .filter((item) => item && typeof item.emailAddress === "string" && item.emailAddress.includes("@"))
    .map((item, idx) => {
      const scope: "all_teams" | "specific_team" =
        item.scope === "all_teams" ? "all_teams" : "specific_team";
      const teamName =
        scope === "all_teams"
          ? "All Teams (Company-Wide)"
          : String(item.teamName || "Sales Team").trim().slice(0, 120);
      return {
        id: typeof item.id === "string" && item.id.trim() ? item.id.trim() : crypto.randomUUID(),
        emailAddress: item.emailAddress.trim().toLowerCase().slice(0, 160),
        scope,
        teamName,
        memberIds:
          scope === "all_teams"
            ? []
            : Array.isArray(item.memberIds)
              ? item.memberIds.map((m: any) => String(m).trim()).filter(Boolean)
              : [],
        memberNames:
          scope === "all_teams"
            ? []
            : Array.isArray(item.memberNames)
              ? item.memberNames.map((n: any) => String(n).trim()).filter(Boolean)
              : [],
        isActive: typeof item.isActive === "boolean" ? item.isActive : true,
        isDefault: Boolean(item.isDefault) || idx === 0
      };
    });

  const { WorkspaceSetting } = sequelize.models;
  if (WorkspaceSetting) {
    const [row, created] = await WorkspaceSetting.findOrCreate({
      where: { key: TEAM_EMAILS_KEY },
      defaults: {
        id: crypto.randomUUID(),
        key: TEAM_EMAILS_KEY,
        value: JSON.stringify(cleaned),
        description: "Multi-Team Email Inbox Routing Registry"
      }
    });
    if (!created) {
      await (row as any).update({ value: JSON.stringify(cleaned) });
    }
  }

  return cleaned;
}

export async function findTeamByRecipientEmail(toEmail?: string | null): Promise<TeamEmailInbox | null> {
  const target = String(toEmail || "").trim().toLowerCase();
  if (!target || !target.includes("@")) return null;
  const list = await getTeamEmailInboxes();
  return list.find((e) => e.isActive && e.emailAddress.toLowerCase() === target) || null;
}

/**
 * Picks the least-loaded active CRM user from a team's configured memberIds
 * (fair round-robin / load-balanced assignment strictly within that team).
 * Returns null if memberIds is empty or no active user matches, allowing
 * safe fallback to the standard Assignment Engine.
 */
export async function pickTeamMemberRoundRobin(memberIds?: string[] | null): Promise<string | null> {
  try {
    const cleanIds = Array.isArray(memberIds)
      ? Array.from(new Set(memberIds.map((id) => String(id).trim()).filter(Boolean)))
      : [];
    if (cleanIds.length === 0) return null;

    const { User, Lead } = sequelize.models;
    if (!User) return cleanIds[0];

    const activeUsers: any[] = await User.findAll({
      where: { id: cleanIds },
      attributes: ["id"]
    });
    const eligibleIds = activeUsers
      .filter((u) => u && u.id)
      .map((u) => String(u.id));

    if (eligibleIds.length === 0) return null;
    if (eligibleIds.length === 1 || !Lead) return eligibleIds[0];

    let bestId = eligibleIds[0];
    let lowestCount = Number.MAX_SAFE_INTEGER;
    for (const uid of eligibleIds) {
      const openCount = await Lead.count({
        where: { assignedToId: uid }
      }).catch(() => 0);
      if (openCount < lowestCount) {
        lowestCount = openCount;
        bestId = uid;
      }
    }
    return bestId;
  } catch (err: any) {
    console.warn("[IntakeSettings] pickTeamMemberRoundRobin fallback:", err?.message);
    return null;
  }
}
