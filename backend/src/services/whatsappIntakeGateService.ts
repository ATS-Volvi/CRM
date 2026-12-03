import crypto from "crypto";
import { Op } from "sequelize";
import { sequelize } from "@nexus-crm/database";
import { sendWhatsAppMessage } from "./whatsappService";
import { extractLeadDetailsFromText } from "./aiLeadExtraction";
import { getIntakeSettings, IntakeSettings, pickTeamMemberRoundRobin } from "./intakeSettingsService";

export interface WhatsAppIntakeCollected {
  serviceId?: string;
  serviceName?: string;
  location?: string;
  name?: string;
  company?: string;
  email?: string;
  notes?: string;
}

export interface WhatsAppIntakeSession {
  id: string;
  phone: string;
  phoneKey: string;
  senderName?: string;
  isRepeatCustomer: boolean;
  existingContactId?: string | null;
  existingAccountId?: string | null;
  previousRepId?: string | null;
  language: "en" | "ar";
  status: "collecting" | "promoted" | "dismissed";
  collected: WhatsAppIntakeCollected;
  missingFields: string[];
  messages: { text: string; direction: "inbound" | "outbound"; timestamp: string }[];
  leadId?: string | null;
  mergedIntoExistingLead?: boolean;
  forceNewLead?: boolean;
  teamChannel?: {
    teamName: string;
    phoneNumber: string;
    defaultOwnerId?: string | null;
    memberIds?: string[];
  } | null;
  lastInboundAt?: string;
  nudgeSentAt?: string | null;
  escalatedAt?: string | null;
  escalationNote?: string | null;
  createdAt: string;
  updatedAt: string;
}

const SETTING_KEY = "whatsapp_intake_sessions";
const MAX_SESSIONS_STORED = 200;

const FACE_SERVICE_MATCHERS: { id: string; name: string; regex: RegExp }[] = [
  { id: "cat_01_portable_cabins", name: "CAT-01: Portable Cabins – Sale & Modification (FACEC)", regex: /cabin|porta\s*cabin|modular|office\s*unit|electrical\s*unit|تعديل\s*كرفان|كرفان|بركس/i },
  { id: "cat_02_portable_toilets_sale", name: "CAT-02: Portable Toilets – Sale (FACEC)", regex: /(toilet|wc|restroom|حمام|دورة\s*مياه).*(sale|buy|purchase|شراء|بيع)|(sale|buy|purchase|شراء|بيع).*(toilet|wc|حمام)/i },
  { id: "cat_03_portable_toilets_rental", name: "CAT-03: Portable Toilets – Rental & Service (FFHAT)", regex: /toilet|wc|porta\s*potty|restroom|حمام\s*متنقل|دورات\s*مياه/i },
  { id: "cat_04_equipment_rental", name: "CAT-04: Equipment & Vehicle Rental (FACEC / FFHAT)", regex: /crane|excavator|skid\s*loader|wheel\s*loader|boom\s*truck|dump\s*truck|forklift|pump|equipment\s*rent|معدات|رافعة|حفار|شيول|ونش/i },
  { id: "cat_05_fabrication_industrial", name: "CAT-05: Fabrication & Industrial Works (FACEC)", regex: /fabricat|steel\s*cut|welding|washer\s*weld|تصنيع|لحام|حديد/i },
  { id: "cat_06_camp_accommodation", name: "CAT-06: Camp Accommodation & Catering (FACEC / FTC)", regex: /camp|catering|accommodat|pax|labor\s*room|jafurah\s*camp|سكن\s*عمال|مخيم|إعاشة|تغذية/i },
  { id: "cat_08_waste_hazardous", name: "CAT-08: Waste Management – Hazardous (FFHAT)", regex: /hazmat|hazardous|mwan|ncec|chemical\s*can|paint\s*can|hvac\s*filter|e-?waste|oily\s*sludge|نفايات\s*خطرة|موان/i },
  { id: "cat_07_waste_general", name: "CAT-07: Waste Management – General / Non-Hazardous (FFHAT)", regex: /skip\s*bucket|hook\s*loader|waste|garbage|debris|10\s*yard|16\s*yard|20\s*yard|حاوية\s*نفايات|نفايات|سكيب/i },
  { id: "cat_09_sewage_vacuum", name: "CAT-09: Sewage & Vacuum Tanker Services (FFHAT)", regex: /sewage|septic|vacuum\s*tanker|super\s*sucker|صرف\s*صحي|شفط\s*بيارات|وايت\s*شفط/i },
  { id: "cat_10_water_supply", name: "CAT-10: Water Supply (FFHAT)", regex: /sweet\s*water|potable\s*water|water\s*tanker|water\s*supply|وايت\s*ماء|مياه\s*حلوة|مياه\s*شرب/i },
  { id: "cat_11_transport_mobilization", name: "CAT-11: Transportation & Mobilization (FACEC / FFHAT)", regex: /mobiliz|demobiliz|flatbed|lowbed|trailer|haulage|نقل\s*كرفان|تريلا|سطحة|تعبئة/i }
];

const SAUDI_LOCATIONS: { name: string; regex: RegExp }[] = [
  { name: "Jubail Industrial City", regex: /jubail|الجبيل/i },
  { name: "Dammam / MODON", regex: /dammam|modon|الدمام|مدن/i },
  { name: "Ras Al-Khair Industrial City", regex: /ras\s*al[\s-]*khair|رأس\s*الخير/i },
  { name: "Ras Tanura", regex: /ras\s*tanura|رأس\s*تنورة/i },
  { name: "Jafurah Gas Basin", regex: /jafurah|الجافورة/i },
  { name: "Haradh", regex: /haradh|حرض/i },
  { name: "Yanbu Industrial Complex", regex: /yanbu|ينبع/i },
  { name: "Riyadh", regex: /riyadh|الرياض/i },
  { name: "Khobar / Dhahran", regex: /khobar|dhahran|الخبر|الظهران/i },
  { name: "NEOM / Red Sea", regex: /neom|red\s*sea|نيوم|البحر\s*الأحمر/i },
  { name: "Jeddah", regex: /jeddah|جدة/i },
  { name: "Turaif / Wa'ad Al Shamal", regex: /turaif|wa'?ad|طريف|وعد\s*الشمال/i }
];

function extractDigits(val: string): string {
  return String(val || "").replace(/\D/g, "");
}

function getPhoneKey(val: string): string {
  const digits = extractDigits(val);
  return digits.length > 10 ? digits.slice(-10) : digits;
}

function isArabicText(text: string): boolean {
  return /[\u0600-\u06FF]/.test(text || "");
}

function isGreetingOnly(text: string): boolean {
  const cleaned = (text || "").trim().toLowerCase().replace(/[!.,?؟]/g, "");
  return /^(hi|hello|hey|yo|hlo|helo|hola|sup|ok|okay|yes|no|test|testing|service\s*needed|salam|assalam|assalamu\s*alaikum|marhaba|good\s*(morning|afternoon|evening)|السلام\s*عليكم|مرحبا|هلا|اهلا|صباح\s*الخير|مساء\s*الخير)$/.test(cleaned);
}

function hasSubstantiveScope(notes?: string): boolean {
  const cleaned = (notes || "").trim();
  if (cleaned.length < 30) return false;
  const words = cleaned.split(/\s+/).filter(Boolean);
  return words.length >= 5;
}

function isUrgentOrHumanRequest(text: string): boolean {
  return /\b(urgent|emergency|call\s*me|speak\s*to\s*(a\s*)?(human|agent|rep|manager)|talk\s*to\s*someone)\b|عاجل|طوارئ|اتصل\s*بي|كلمني/i.test(text || "");
}

function detectFaceService(text?: string | null): { id: string; name: string } | null {
  if (!text) return null;
  for (const svc of FACE_SERVICE_MATCHERS) {
    if (svc.regex.test(text)) {
      return { id: svc.id, name: svc.name };
    }
  }
  return null;
}

function isExplicitNewRequirement(text?: string | null): boolean {
  return /\b(new\s*(enquir|inquir|request|requirement|project|order|rfq|quote)|another\s*(project|site|request|requirement|service)|separate\s*(quote|enquir|inquir|project)|also\s*need)\b|طلب\s*جديد|مشروع\s*جديد|استفسار\s*جديد/i.test(
    text || ""
  );
}

// ─── Persist Sessions in WorkspaceSettings (zero DB migration needed) ─────────
export async function loadWhatsAppIntakeSessions(): Promise<WhatsAppIntakeSession[]> {
  try {
    const { WorkspaceSetting } = sequelize.models;
    if (!WorkspaceSetting) return [];
    const row: any = await WorkspaceSetting.findOne({ where: { key: SETTING_KEY } });
    if (!row?.value) return [];
    const parsed = JSON.parse(row.value);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err: any) {
    console.warn("[WhatsAppIntake] Failed to load sessions:", err.message);
    return [];
  }
}

export async function saveWhatsAppIntakeSessions(sessions: WhatsAppIntakeSession[]): Promise<void> {
  try {
    const { WorkspaceSetting } = sequelize.models;
    if (!WorkspaceSetting) return;
    const trimmed = sessions.slice(0, MAX_SESSIONS_STORED);
    const [row, created] = await WorkspaceSetting.findOrCreate({
      where: { key: SETTING_KEY },
      defaults: {
        id: crypto.randomUUID(),
        key: SETTING_KEY,
        value: JSON.stringify(trimmed),
        description: "WhatsApp AI Intake & Pre-Qualification Sessions"
      }
    });
    if (!created) {
      await (row as any).update({ value: JSON.stringify(trimmed) });
    }
  } catch (err: any) {
    console.warn("[WhatsAppIntake] Failed to save sessions:", err.message);
  }
}

async function extractFieldsFromMessage(
  msgBody: string,
  current: WhatsAppIntakeCollected,
  senderName?: string
): Promise<WhatsAppIntakeCollected> {
  const next: WhatsAppIntakeCollected = { ...current };

  // 1. Service matching against FACE CAT-01..CAT-11
  if (!next.serviceName) {
    for (const svc of FACE_SERVICE_MATCHERS) {
      if (svc.regex.test(msgBody)) {
        next.serviceId = svc.id;
        next.serviceName = svc.name;
        break;
      }
    }
  }

  // 2. Location matching against Saudi industrial zones
  if (!next.location) {
    for (const loc of SAUDI_LOCATIONS) {
      if (loc.regex.test(msgBody)) {
        next.location = loc.name;
        break;
      }
    }
  }

  // 3. Email regex extraction
  if (!next.email) {
    const emailMatch = msgBody.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
    if (emailMatch) {
      next.email = emailMatch[0].toLowerCase();
    }
  }

  // 4. Company / Name heuristics (explicit labels like "Company: X" or "Name: Y")
  const compMatch = msgBody.match(/(?:company|firm|org|شركة|مؤسسة)\s*[:\-–]\s*([^\n,;]+)/i);
  if (compMatch && compMatch[1].trim().length >= 2) {
    next.company = compMatch[1].trim();
  }
  const nameMatch = msgBody.match(/(?:name|i am|my name is|الاسم|اسمي)\s*[:\-–]?\s*([A-Za-z\u0600-\u06FF][A-Za-z\u0600-\u06FF\s]{1,35})/i);
  if (nameMatch && nameMatch[1].trim().length >= 2) {
    next.name = nameMatch[1].trim();
  }

  // 5. Fallback AI extractor for richer free-text messages
  if (!isGreetingOnly(msgBody) && (!next.company || !next.location || !next.name || !next.serviceName)) {
    try {
      const ai = await extractLeadDetailsFromText(msgBody);
      const isPlaceholderName = (n?: string) =>
        !n || /^(voice|unknown|inquiry|inquirer|lead|whatsapp|prospect|customer|user)$/i.test(n.trim());
      const isPlaceholderCompany = (c?: string) =>
        !c || /unknown|general\s*inquirer|inquiry'?s\s*company|whatsapp|n\/a/i.test(c.trim());

      if (!next.name && !isPlaceholderName(ai?.firstName)) {
        next.name = `${ai.firstName} ${!isPlaceholderName(ai.lastName) ? ai.lastName : ""}`.trim();
      }
      if (!next.company && !isPlaceholderCompany(ai?.company)) {
        next.company = ai.company;
      }
      if (!next.email && ai?.email && !ai.email.includes("voice.lead") && !ai.email.includes("@whatsapp.local") && !ai.email.includes("@example.com")) {
        next.email = ai.email;
      }
      if (!next.location && ai?.territory && ai.territory !== "Unknown" && ai.territory !== "General") {
        next.location = ai.territory;
      }
    } catch {
      // Non-blocking fallback
    }
  }

  // Use WhatsApp profile display name as fallback if customer didn't state a different name
  if (!next.name && senderName && senderName.trim().length >= 2 && !/^\+?\d+$/.test(senderName.trim())) {
    next.name = senderName.trim();
  }

  // Accumulate full requirement notes
  if (!isGreetingOnly(msgBody)) {
    next.notes = next.notes ? `${next.notes}\n${msgBody.trim()}` : msgBody.trim();
  }

  return next;
}

function computeMissingFields(
  collected: WhatsAppIntakeCollected,
  isRepeat: boolean,
  settings?: IntakeSettings
): string[] {
  const required = settings?.whatsappRequiredFields || ["service", "location", "name", "company", "email"];
  const missing: string[] = [];
  if (required.includes("service") && !collected.serviceName && !hasSubstantiveScope(collected.notes)) {
    missing.push("service");
  }
  if (required.includes("location") && !collected.location) {
    missing.push("location");
  }
  // Check contact/profile fields (repeat customers already have these pre-filled if present in CRM;
  // if any required field like email is still missing, ask for it too!)
  if (required.includes("name") && !collected.name) missing.push("name");
  if (required.includes("company") && !collected.company) missing.push("company");
  if (required.includes("email") && !collected.email) missing.push("email");
  return missing;
}

function buildMissingFieldsPrompt(
  collected: WhatsAppIntakeCollected,
  missing: string[],
  lang: "en" | "ar",
  isRepeat: boolean,
  settings?: IntakeSettings
): string {
  const labelsEn: Record<string, string> = {
    service: "Service Needed (e.g., Portable Cabins, Toilets, Waste, Equipment, Camp, Sewage, Water)",
    location: "Project Site Location (e.g., Jubail, Dammam, Jafurah, Yanbu)",
    name: "Your Full Name",
    company: "Company Name",
    email: "Email Address (for sending your PDF quotation)"
  };
  const labelsAr: Record<string, string> = {
    service: "الخدمة المطلوبة (كرفانات، دورات مياه، نفايات، معدات، مخيم، صرف صحي، مياه)",
    location: "موقع المشروع (الجبيل، الدمام، الجافورة، ينبع، إلخ)",
    name: "الاسم الكامل",
    company: "اسم الشركة",
    email: "البريد الإلكتروني (لإرسال عرض السعر)"
  };

  if (lang === "ar") {
    const greeting = isRepeat && collected.name
      ? `أهلاً بعودتك ${collected.name}${collected.company ? ` (${collected.company})` : ""}!`
      : (settings?.whatsappGreetingAr || "أهلاً بك في FACE! شكراً لتواصلك معنا.");
    const notedParts = [
      collected.serviceName ? `• الخدمة: ${collected.serviceName}` : "",
      collected.location ? `• الموقع: ${collected.location}` : ""
    ].filter(Boolean);
    const notedBlock = notedParts.length > 0 ? `\nتم تسجيل:\n${notedParts.join("\n")}\n` : "\n";
    const missingList = missing.map((m, i) => `${i + 1}. ${labelsAr[m] || m}`).join("\n");
    return `${greeting}${notedBlock}\nلإعداد عرض السعر بسرعة، يرجى تزويدنا بالتفاصيل التالية:\n${missingList}`;
  }

  const greeting = isRepeat && collected.name
    ? `Welcome back ${collected.name}${collected.company ? ` (${collected.company})` : ""}!`
    : (settings?.whatsappGreetingEn || "Thank you for contacting FACE!");
  const notedParts = [
    collected.serviceName ? `• Service: ${collected.serviceName}` : "",
    collected.location ? `• Site Location: ${collected.location}` : ""
  ].filter(Boolean);
  const notedBlock = notedParts.length > 0 ? `\nWe noted:\n${notedParts.join("\n")}\n` : "\n";
  const missingList = missing.map((m, i) => `${i + 1}. ${labelsEn[m] || m}`).join("\n");
  return `${greeting}${notedBlock}\nTo qualify your request and prepare your quotation, please also share:\n${missingList}`;
}

function buildNudgePrompt(
  collected: WhatsAppIntakeCollected,
  missing: string[],
  lang: "en" | "ar"
): string {
  const labelsEn: Record<string, string> = {
    service: "Service Needed",
    location: "Project Site Location",
    name: "Your Full Name",
    company: "Company Name",
    email: "Email Address"
  };
  const labelsAr: Record<string, string> = {
    service: "الخدمة المطلوبة",
    location: "موقع المشروع",
    name: "الاسم الكامل",
    company: "اسم الشركة",
    email: "البريد الإلكتروني"
  };

  if (lang === "ar") {
    const list = missing.map((m, i) => `${i + 1}. ${labelsAr[m] || m}`).join("\n");
    return `تذكير لطيف من FACE — ما زلنا جاهزين لإعداد عرض السعر لطلبك${collected.serviceName ? ` (${collected.serviceName})` : ""}.\nيرجى مشاركة التالي لنتمكن من البدء فوراً:\n${list}`;
  }

  const list = missing.map((m, i) => `${i + 1}. ${labelsEn[m] || m}`).join("\n");
  return `Quick follow-up from FACE — we're ready to prepare your quotation${collected.serviceName ? ` for ${collected.serviceName}` : ""}.\nJust reply with the remaining details below and our team will get right on it:\n${list}`;
}

const TERMINAL_LEAD_STATUSES = [
  "CONVERTED", "Converted",
  "WON", "Won", "Closed Won",
  "LOST", "Lost", "Closed Lost",
  "NOT_CONVERTED", "Not Converted",
  "CLOSED", "Closed",
  "ARCHIVED", "Archived"
];

async function findExistingOpenLeadForCrossChannel(
  email?: string,
  phoneKey?: string
): Promise<any | null> {
  const { Lead } = sequelize.models;
  if (!Lead) return null;

  const isSqlite =
    typeof (sequelize as any).getDialect === "function" &&
    (sequelize as any).getDialect() === "sqlite";
  const likeOp = isSqlite ? Op.like : Op.iLike;

  // 1. Match by real email address (highest precision for Email <-> WhatsApp cross-channel merge)
  const cleanEmail = (email || "").trim().toLowerCase();
  if (cleanEmail && !cleanEmail.endsWith("@whatsapp.local")) {
    const emailMatch = await Lead.findOne({
      where: {
        email: { [likeOp]: cleanEmail },
        status: { [Op.notIn]: TERMINAL_LEAD_STATUSES }
      },
      order: [["updatedAt", "DESC"], ["createdAt", "DESC"]]
    }).catch(() => null);
    if (emailMatch) return emailMatch;
  }

  // 2. Fallback: match by phone / whatsappPhone last 7+ digits on an open Lead
  if (phoneKey && phoneKey.length >= 7) {
    const tail = phoneKey.slice(-7);
    const candidates: any[] = (await Lead.findAll({
      where: {
        status: { [Op.notIn]: TERMINAL_LEAD_STATUSES },
        [Op.or]: [
          { phone: { [Op.like]: `%${tail}%` } },
          { whatsappPhone: { [Op.like]: `%${tail}%` } }
        ]
      },
      order: [["updatedAt", "DESC"], ["createdAt", "DESC"]],
      limit: 10
    }).catch(() => [])) as any[];

    for (const c of candidates) {
      const p1 = getPhoneKey(c.phone || "");
      const p2 = getPhoneKey(c.whatsappPhone || "");
      if ((p1 && p1 === phoneKey) || (p2 && p2 === phoneKey)) {
        return c;
      }
    }
  }

  return null;
}

export async function promoteIntakeSessionToLead(
  session: WhatsAppIntakeSession,
  options?: { overrideStatus?: "QUALIFIED" | "NEW"; notifyCustomer?: boolean }
): Promise<string> {
  const { ingestLead } = require("./leadIngestion");
  const settings = await getIntakeSettings();
  const nameTokens = (session.collected.name || session.senderName || "WhatsApp Customer").trim().split(/\s+/);
  const firstName = nameTokens[0] || "WhatsApp";
  const lastName = nameTokens.slice(1).join(" ") || `User ${session.phoneKey.slice(-4)}`;
  const email = session.collected.email || `inbound-${session.phoneKey}@whatsapp.local`;
  const company = session.collected.company || "WhatsApp Enquiry";

  const transcript = session.messages
    .map((m) => `[${m.direction === "inbound" ? "Customer" : "Auto-Bot"}] ${m.text}`)
    .join("\n");

  const structuredSummary = [
    session.collected.serviceName ? `Service Division: ${session.collected.serviceName}` : "",
    session.collected.location ? `Project Site Location: ${session.collected.location}` : "",
    session.collected.notes ? `Customer Request:\n${session.collected.notes}` : ""
  ]
    .filter(Boolean)
    .join("\n");

  const { Lead, Activity, Notification, User } = sequelize.models;
  const targetStatus = options?.overrideStatus || "QUALIFIED";

  // Cross-Channel Deduplication: If this buyer already has an OPEN Lead (e.g., via Email) for the SAME need, merge instead of duplicating!
  // Skip merge when forceNewLead is true OR when the incoming WhatsApp request is for a DIFFERENT FACE service than the existing open Lead.
  if (settings.crossChannelDedupEnabled && !session.forceNewLead && Lead) {
    const existingOpenLead = await findExistingOpenLeadForCrossChannel(session.collected.email, session.phoneKey);
    const existingSvcId = existingOpenLead
      ? existingOpenLead?.qualificationData?.discoveryCall?.serviceId ||
        detectFaceService(
          [existingOpenLead?.industry, existingOpenLead?.requirements, existingOpenLead?.body]
            .filter(Boolean)
            .join(" ")
        )?.id ||
        null
      : null;
    const isDifferentServiceFromExisting = Boolean(
      session.collected.serviceId && existingSvcId && session.collected.serviceId !== existingSvcId
    );

    if (existingOpenLead && !isDifferentServiceFromExisting) {
      const existingId: string = existingOpenLead.id;
      session.mergedIntoExistingLead = true;

      const existingQual =
        existingOpenLead.qualificationData && typeof existingOpenLead.qualificationData === "object"
          ? existingOpenLead.qualificationData
          : {};

      const mergedRequirements = [existingOpenLead.requirements || "", structuredSummary ? `[WhatsApp Follow-Up]\n${structuredSummary}` : ""]
        .filter(Boolean)
        .join("\n\n");

      const updateFields: any = {
        whatsappPhone: existingOpenLead.whatsappPhone || session.phone,
        phone: existingOpenLead.phone || session.phone,
        city: existingOpenLead.city || session.collected.location || undefined,
        requirements: mergedRequirements || existingOpenLead.requirements
      };
      if ((existingOpenLead.status || "").toUpperCase() === "NEW" && targetStatus === "QUALIFIED") {
        updateFields.status = "QUALIFIED";
      }
      if (!existingQual.discoveryCall && (session.collected.serviceName || session.collected.location)) {
        updateFields.qualificationData = {
          ...existingQual,
          discoveryCall: {
            serviceId: session.collected.serviceId || "cat_01_portable_cabins",
            serviceName: session.collected.serviceName || "General FACE Service",
            location: session.collected.location || "",
            facility: "To be confirmed",
            urgency: "To be confirmed",
            sowVerified: false,
            utilitiesVerified: false,
            selectedSpecs: [],
            customNotes: session.collected.notes || "",
            capturedAt: new Date().toISOString()
          }
        };
      }

      await Lead.update(updateFields, { where: { id: existingId } }).catch((err: any) =>
        console.warn("[WhatsAppIntake] Cross-channel merge update warn:", err.message)
      );

      if (Activity && transcript) {
        let creatorId = existingOpenLead.assignedToId || session.previousRepId;
        if (!creatorId && User) {
          const admin: any = await User.findOne({ where: { role: "admin" } });
          creatorId = admin?.id || null;
        }
        await Activity.create({
          id: crypto.randomUUID(),
          leadId: existingId,
          type: "whatsapp_sms",
          outcome: "Cross-Channel Linked: WhatsApp Intake Merged into Existing Lead",
          notes: transcript,
          direction: "inbound",
          isCompleted: true,
          createdById: creatorId
        } as any).catch(() => {});
      }

      if (Notification && existingOpenLead.assignedToId) {
        await Notification.create({
          id: crypto.randomUUID(),
          userId: existingOpenLead.assignedToId,
          type: "whatsapp_inbound",
          title: `🔗 Cross-Channel WhatsApp Linked: ${firstName} (${company})`,
          message: `Matched existing open Lead (${existingOpenLead.leadNumber || "Lead"}) — WhatsApp details attached.`,
          link: `/leads/${existingId}`,
          isRead: false
        } as any).catch(() => {});
      }

      if (options?.notifyCustomer !== false) {
        const refTag = existingOpenLead.leadNumber ? ` (Ref: ${existingOpenLead.leadNumber})` : "";
        const confirmMsg =
          session.language === "ar"
            ? `شكراً ${firstName}! تم ربط رسالتك بملف طلبك الحالي${refTag} لدى فريق المبيعات وسنتواصل معك قريباً.`
            : `Thank you ${firstName}! We've linked your WhatsApp message directly to your active enquiry${refTag} with our commercial team and will be in touch shortly.`;
        await sendWhatsAppMessage(session.phone, confirmMsg).catch(() => {});
      }

      return existingId;
    }
  }

  const teamTag = session.teamChannel
    ? session.teamChannel.teamName === "All Teams (Company-Wide)"
      ? `[All Teams · ${session.teamChannel.phoneNumber}] `
      : `[Team: ${session.teamChannel.teamName} · ${session.teamChannel.phoneNumber}] `
    : "";

  const leadId = await ingestLead({
    firstName,
    lastName,
    email,
    phone: session.phone,
    whatsappPhone: session.phone,
    company,
    source: "WhatsApp",
    sourceDetail: `${teamTag}${
      session.isRepeatCustomer
        ? "Repeat Customer (WhatsApp Auto-Qualified)"
        : "WhatsApp AI Intake (Qualified)"
    }`,
    industry: session.collected.serviceName || "Industrial Services",
    territory: session.collected.location || undefined,
    message: structuredSummary || transcript,
    rawPayload: {
      intakeSessionId: session.id,
      isRepeatCustomer: session.isRepeatCustomer,
      allowMultiServiceRepeat: Boolean(session.forceNewLead),
      whatsappIntakeVerified: true,
      teamChannel: session.teamChannel || null,
      collected: session.collected,
      transcript
    }
  });

  // Update the newly created lead with QUALIFIED status, previous rep (if repeat), city, and structured discoveryCall

  if (Lead && leadId) {
    const updatePayload: any = {
      status: targetStatus,
      city: session.collected.location || undefined,
      requirements: structuredSummary || session.collected.notes || "",
      qualificationData: {
        requirement: structuredSummary || session.collected.notes || "",
        timeline: "Within 30 Days",
        decisionMaker: `${firstName} ${lastName}`.trim(),
        isRepeatCustomer: session.isRepeatCustomer,
        discoveryCall: {
          serviceId: session.collected.serviceId || "cat_01_portable_cabins",
          serviceName: session.collected.serviceName || "General FACE Service",
          location: session.collected.location || "",
          facility: "To be confirmed",
          urgency: "To be confirmed",
          sowVerified: false,
          utilitiesVerified: false,
          selectedSpecs: [],
          customNotes: session.collected.notes || "",
          capturedAt: new Date().toISOString()
        }
      }
    };
    if (session.previousRepId) {
      updatePayload.assignedToId = session.previousRepId;
    } else if (session.teamChannel?.memberIds && session.teamChannel.memberIds.length > 0) {
      const pickedRepId = await pickTeamMemberRoundRobin(session.teamChannel.memberIds);
      if (pickedRepId) {
        updatePayload.assignedToId = pickedRepId;
      } else if (session.teamChannel.defaultOwnerId) {
        updatePayload.assignedToId = session.teamChannel.defaultOwnerId;
      }
    } else if (session.teamChannel?.defaultOwnerId) {
      updatePayload.assignedToId = session.teamChannel.defaultOwnerId;
    }
    if (session.existingAccountId) {
      updatePayload.customerId = session.existingAccountId;
    }
    await Lead.update(updatePayload, { where: { id: leadId } }).catch((err: any) =>
      console.warn("[WhatsAppIntake] Lead post-update warn:", err.message)
    );

    // Log full WhatsApp transcript as Activity
    if (Activity && transcript) {
      let creatorId = session.previousRepId;
      if (!creatorId && User) {
        const admin: any = await User.findOne({ where: { role: "admin" } });
        creatorId = admin?.id || null;
      }
      await Activity.create({
        id: crypto.randomUUID(),
        leadId,
        type: "whatsapp_sms",
        outcome: session.isRepeatCustomer
          ? "Repeat Customer WhatsApp Enquiry (Auto-Qualified)"
          : "WhatsApp AI Intake Completed (Qualified)",
        notes: transcript,
        direction: "inbound",
        isCompleted: true,
        createdById: creatorId
      } as any).catch(() => {});
    }

    // Notify assigned rep
    if (Notification) {
      const updatedLead: any = await Lead.findByPk(leadId).catch(() => null);
      const notifyUserId = updatedLead?.assignedToId || session.previousRepId;
      if (notifyUserId) {
        await Notification.create({
          id: crypto.randomUUID(),
          userId: notifyUserId,
          type: "whatsapp_inbound",
          title: session.isRepeatCustomer
            ? `🔁 Repeat Customer WhatsApp RFQ: ${firstName} (${company})`
            : `✅ Qualified WhatsApp Lead: ${firstName} (${company})`,
          message: `${session.collected.serviceName || "New enquiry"} — ${session.collected.location || "Location noted"}`,
          link: `/leads/${leadId}`,
          isRead: false
        } as any).catch(() => {});
      }
    }
  }

  // Send polite confirmation to customer with their unique CRM Reference Number
  if (options?.notifyCustomer !== false) {
    let refNumber = "";
    if (Lead && leadId) {
      const createdLead: any = await Lead.findByPk(leadId, { attributes: ["leadNumber"] }).catch(() => null);
      if (createdLead?.leadNumber) refNumber = createdLead.leadNumber;
    }
    const confirmMsg =
      session.language === "ar"
        ? `شكراً ${firstName}! تم استلام جميع تفاصيل طلبك وتسجيله${refNumber ? ` برقم مرجعي: ${refNumber}` : ""} وتحويله مباشرة لفريق المبيعات. سنتواصل معك قريباً بعرض السعر.`
        : `Thank you ${firstName}! We have all your details and registered your enquiry${refNumber ? ` under Ref: ${refNumber}` : ""}. Please share this reference if you or a colleague follow up with our team — we will contact you shortly with your quotation.`;
    await sendWhatsAppMessage(session.phone, confirmMsg, undefined, session.teamChannel?.phoneNumber).catch((err: any) =>
      console.warn("[WhatsAppIntake] Could not send confirmation reply:", err.message)
    );
  }

  return leadId;
}

/**
 * Main WhatsApp AI Intake & Repeat-Customer Fast-Track Gate.
 * Returns { handled: true } when the gate intercepted the message (either asking for missing details
 * or auto-qualifying & promoting a new/repeat lead), OR { handled: false } when the sender already
 * has an active open Lead/Deal and should flow into normal live chat!
 */
export async function evaluateWhatsAppIntakeGate(params: {
  from: string;
  senderName?: string;
  msgBody: string;
  mediaUrl?: string | null;
  matchingLead: any | null;
  matchingContact: any | null;
  matchingDeal: any | null;
  teamChannel?: {
    teamName: string;
    phoneNumber: string;
    defaultOwnerId?: string | null;
    memberIds?: string[];
  } | null;
}): Promise<{ handled: boolean; leadId?: string | null; action?: string }> {
  const { from, senderName, msgBody, mediaUrl, matchingLead, matchingContact, matchingDeal, teamChannel } = params;
  const pKey = getPhoneKey(from);
  if (pKey.length < 7) return { handled: false };

  // 0. Check Admin Intake Settings — if WhatsApp Intake Gate is disabled, bypass cleanly
  const settings = await getIntakeSettings();
  if (!settings.whatsappIntakeEnabled) {
    return { handled: false };
  }

  // Load any active 'collecting' session first (e.g. mid-flow on a newly split requirement)
  const sessions = await loadWhatsAppIntakeSessions();
  let session = sessions.find((s) => s.phoneKey === pKey && s.status === "collecting");

  // 1. Check if there is already an OPEN Lead or OPEN Deal
  const leadStatus = (matchingLead?.status || "").toUpperCase();
  const isLeadOpen =
    Boolean(matchingLead) &&
    !["CONVERTED", "WON", "LOST", "NOT_CONVERTED", "CLOSED"].includes(leadStatus);
  const dealStatus = (matchingDeal?.status || "").toUpperCase();
  const isDealOpen = Boolean(matchingDeal) && !["WON", "LOST", "CLOSED"].includes(dealStatus);

  let autoSplitNewLead = false;

  if ((isLeadOpen || isDealOpen) && !session) {
    // Option A — Auto-Split on Different FACE Service, Explicit New Requirement, or 14-Day Dormant Open Lead:
    // Normal follow-ups ("When is delivery?", "Send revised quote") bypass straight into live chat.
    const incomingSvc = detectFaceService(msgBody);
    const existingSvcId =
      matchingLead?.qualificationData?.discoveryCall?.serviceId ||
      detectFaceService(
        [
          matchingLead?.industry,
          matchingLead?.requirements,
          matchingLead?.body,
          matchingDeal?.name
        ]
          .filter(Boolean)
          .join(" ")
      )?.id ||
      null;

    const isDifferentService = Boolean(incomingSvc && existingSvcId && incomingSvc.id !== existingSvcId);
    const explicitNew = isExplicitNewRequirement(msgBody) && !isGreetingOnly(msgBody);

    const lastTouchRaw =
      matchingLead?.lastInboundAt || matchingLead?.updatedAt || matchingDeal?.updatedAt || null;
    const daysSinceTouch = lastTouchRaw
      ? (Date.now() - new Date(lastTouchRaw).getTime()) / (24 * 60 * 60 * 1000)
      : 0;
    const isDormantNewNeed = daysSinceTouch >= 14 && Boolean(incomingSvc);

    if (isDifferentService || explicitNew || isDormantNewNeed) {
      autoSplitNewLead = true;
      console.log(
        `[WhatsApp Intake Gate] Auto-splitting NEW Lead for active customer ${from} ` +
        `(reason=${isDifferentService ? `different_service:${existingSvcId}->${incomingSvc?.id}` : explicitNew ? "explicit_new_requirement" : "dormant_14d"})`
      );
    } else {
      // Normal follow-up on current open Lead/Deal -> let live chat handle it!
      return { handled: false };
    }
  }

  // 2. Detect Repeat Customer (existing Contact OR past/active Lead)
  const isRepeatCustomer = Boolean(matchingContact || matchingLead);

  const nowIso = new Date().toISOString();
  const detectedLang: "en" | "ar" = isArabicText(msgBody) ? "ar" : (session?.language || "en");

  if (!session) {
    // Pre-fill CRM profile if Repeat Customer
    let repeatAccountName: string | undefined = matchingLead?.company || undefined;
    let previousRepId: string | null = matchingLead?.assignedToId || matchingDeal?.ownerId || null;

    if (matchingContact?.accountId && sequelize.models.Account) {
      const acc: any = await sequelize.models.Account.findByPk(matchingContact.accountId).catch(() => null);
      if (acc?.name) repeatAccountName = acc.name;
      if (!previousRepId && acc?.ownerId) previousRepId = acc.ownerId;
    }

    const repeatName = matchingContact
      ? `${matchingContact.firstName || ""} ${matchingContact.lastName || ""}`.trim()
      : matchingLead
      ? `${matchingLead.firstName || ""} ${matchingLead.lastName || ""}`.trim()
      : undefined;

    const repeatEmail = matchingContact?.email || (matchingLead?.email && !matchingLead.email.includes("@whatsapp.local") ? matchingLead.email : undefined);

    session = {
      id: crypto.randomUUID(),
      phone: from,
      phoneKey: pKey,
      senderName: senderName || repeatName,
      isRepeatCustomer,
      existingContactId: matchingContact?.id || null,
      existingAccountId: matchingContact?.accountId || matchingLead?.customerId || null,
      previousRepId,
      forceNewLead: autoSplitNewLead,
      teamChannel: teamChannel || null,
      language: detectedLang,
      status: "collecting",
      collected: isRepeatCustomer
        ? {
            name: repeatName || senderName,
            company: repeatAccountName,
            email: repeatEmail
          }
        : {},
      missingFields: [],
      messages: [],
      lastInboundAt: nowIso,
      nudgeSentAt: null,
      escalatedAt: null,
      escalationNote: null,
      createdAt: nowIso,
      updatedAt: nowIso
    };
    sessions.unshift(session);
  } else {
    session.language = detectedLang;
    session.lastInboundAt = nowIso;
    session.updatedAt = nowIso;
  }

  session.messages.push({
    text: mediaUrl ? `${msgBody || "[Attachment]"} (${mediaUrl})` : msgBody,
    direction: "inbound",
    timestamp: nowIso
  });

  // Extract details from this message
  session.collected = await extractFieldsFromMessage(msgBody, session.collected, senderName);
  session.missingFields = computeMissingFields(session.collected, session.isRepeatCustomer, settings);

  // Safety Net / Escape Hatch: attachment (BOQ/PDF/Image) or explicit urgent/human request -> fast-track immediately!
  // Otherwise, ALWAYS require all missingFields (Service, Location, Name/Company/Email) to be collected first.
  const shouldFastTrack =
    Boolean(mediaUrl) ||
    isUrgentOrHumanRequest(msgBody);

  if (session.missingFields.length === 0 || shouldFastTrack) {
    const newLeadId = await promoteIntakeSessionToLead(session, {
      overrideStatus: "QUALIFIED",
      notifyCustomer: true
    });
    session.status = "promoted";
    session.leadId = newLeadId;
    session.updatedAt = new Date().toISOString();
    await saveWhatsAppIntakeSessions(sessions);
    return {
      handled: true,
      leadId: newLeadId,
      action: session.mergedIntoExistingLead
        ? "cross_channel_merged"
        : session.isRepeatCustomer
        ? "repeat_auto_qualified"
        : "intake_qualified"
    };
  }

  // Otherwise: send automated prompt asking ONLY for missing details!
  const followUpText = buildMissingFieldsPrompt(
    session.collected,
    session.missingFields,
    session.language,
    session.isRepeatCustomer,
    settings
  );
  session.messages.push({
    text: followUpText,
    direction: "outbound",
    timestamp: new Date().toISOString()
  });
  session.updatedAt = new Date().toISOString();
  await saveWhatsAppIntakeSessions(sessions);

  await sendWhatsAppMessage(from, followUpText, undefined, session.teamChannel?.phoneNumber).catch((err: any) =>
    console.warn("[WhatsAppIntake] Failed to send missing-details prompt:", err.message)
  );

  return { handled: true, leadId: null, action: "asked_missing_details" };
}

/**
 * Abandoned WhatsApp Auto-Nudge & Escalation Sweep.
 * Checks all 'collecting' sessions:
 * - After whatsappNudgeAfterMinutes (default 30m): sends 1 polite EN/AR reminder for remaining fields.
 * - After whatsappEscalateAfterMinutes (default 120m): auto-promotes warm enquiries as NEW (or alerts managers)
 *   so no real buyer dies silently in the queue. Pure "hi" greetings are skipped from auto-promotion.
 */
export async function runWhatsAppIntakeSweep(nowMs: number = Date.now()): Promise<{
  checked: number;
  nudged: number;
  escalated: number;
  autoPromoted: number;
}> {
  const settings = await getIntakeSettings();
  if (!settings.whatsappIntakeEnabled || !settings.whatsappNudgeEnabled) {
    return { checked: 0, nudged: 0, escalated: 0, autoPromoted: 0 };
  }

  const sessions = await loadWhatsAppIntakeSessions();
  const collecting = sessions.filter((s) => s.status === "collecting");
  if (collecting.length === 0) {
    return { checked: 0, nudged: 0, escalated: 0, autoPromoted: 0 };
  }

  let nudged = 0;
  let escalated = 0;
  let autoPromoted = 0;
  let dirty = false;
  const nowIso = new Date(nowMs).toISOString();

  for (const session of collecting) {
    const refTime = session.lastInboundAt || session.updatedAt || session.createdAt;
    const idleMinutes = (nowMs - new Date(refTime).getTime()) / 60_000;
    if (!Number.isFinite(idleMinutes) || idleMinutes < 0) continue;

    const hasWarmContent = Boolean(
      session.collected?.serviceName ||
      session.collected?.location ||
      (session.collected?.notes && session.collected.notes.trim().length >= 10)
    );

    // 1. Escalation threshold reached
    if (idleMinutes >= settings.whatsappEscalateAfterMinutes && !session.escalatedAt) {
      if (!hasWarmContent) {
        session.escalatedAt = nowIso;
        session.escalationNote = "Idle greeting only (not auto-promoted)";
        dirty = true;
        continue;
      }

      if (settings.whatsappEscalateAction === "auto_promote") {
        try {
          const leadId = await promoteIntakeSessionToLead(session, {
            overrideStatus: "NEW",
            notifyCustomer: false
          });
          session.status = "promoted";
          session.leadId = leadId;
          session.escalatedAt = nowIso;
          session.escalationNote = `Auto-promoted after ${Math.round(idleMinutes)}m idle`;
          session.updatedAt = nowIso;
          escalated++;
          autoPromoted++;
          dirty = true;
        } catch (err: any) {
          console.warn("[WhatsAppIntake] Auto-promote escalation failed:", err?.message);
        }
      } else {
        // Notify managers/admins without promoting
        try {
          const { Notification, User } = sequelize.models;
          if (Notification && User) {
            const managers: any[] = (await User.findAll({
              where: { role: { [Op.in]: ["admin", "director", "sales_director", "sales_manager", "manager"] } },
              attributes: ["id"],
              limit: 5
            })) as any[];
            for (const mgr of managers) {
              await Notification.create({
                id: crypto.randomUUID(),
                userId: mgr.id,
                type: "whatsapp_inbound",
                title: `⏰ Abandoned WhatsApp Enquiry: ${session.collected.name || session.senderName || session.phone}`,
                message: `${session.collected.serviceName || "Warm enquiry"} (${session.collected.location || "Location pending"}) has been idle for ${Math.round(idleMinutes)} mins.`,
                link: "/held-emails",
                isRead: false
              } as any).catch(() => {});
            }
          }
          session.escalatedAt = nowIso;
          session.escalationNote = `Managers alerted after ${Math.round(idleMinutes)}m idle`;
          dirty = true;
          escalated++;
        } catch (err: any) {
          console.warn("[WhatsAppIntake] Manager alert escalation failed:", err?.message);
        }
      }
      continue;
    }

    // 2. Nudge threshold reached (send 1 polite reminder if not yet nudged)
    if (idleMinutes >= settings.whatsappNudgeAfterMinutes && !session.nudgeSentAt && !session.escalatedAt) {
      const missing = session.missingFields?.length
        ? session.missingFields
        : computeMissingFields(session.collected, session.isRepeatCustomer, settings);
      if (missing.length > 0) {
        const nudgeText = buildNudgePrompt(session.collected, missing, session.language);
        session.messages.push({
          text: nudgeText,
          direction: "outbound",
          timestamp: nowIso
        });
        session.nudgeSentAt = nowIso;
        dirty = true;
        nudged++;

        await sendWhatsAppMessage(session.phone, nudgeText).catch((err: any) =>
          console.warn("[WhatsAppIntake] Failed to send auto-nudge:", err?.message)
        );
      }
    }
  }

  if (dirty) {
    await saveWhatsAppIntakeSessions(sessions);
  }

  return { checked: collecting.length, nudged, escalated, autoPromoted };
}

let intakeSchedulerHandle: NodeJS.Timeout | null = null;

export function startWhatsAppIntakeScheduler(): void {
  if (intakeSchedulerHandle) return;
  const intervalMs = 5 * 60 * 1000; // Every 5 minutes
  intakeSchedulerHandle = setInterval(() => {
    runWhatsAppIntakeSweep().catch((err: any) =>
      console.warn("[WhatsAppIntake] Scheduled sweep error:", err?.message)
    );
  }, intervalMs);
  if (intakeSchedulerHandle.unref) {
    intakeSchedulerHandle.unref();
  }
  console.log("🤖 WhatsApp Abandoned Intake Auto-Nudge & Escalation Scheduler active (5m interval).");
}
