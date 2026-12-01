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
  if (!forceRefresh && cachedSettings && now < cacheExpiresAt) {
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
