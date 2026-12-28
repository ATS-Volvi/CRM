import { sequelize } from '@nexus-crm/database';
import { Op } from 'sequelize';
import { getIntakeSettings } from '../../services/intakeSettingsService';

function extractPhoneCandidates(text?: string): string[] {
  if (!text) return [];
  const matches = text.match(/(?:\+?\d[\d\s\-().]{7,18}\d)/g) || [];
  const keys = new Set<string>();
  for (const m of matches) {
    const digits = m.replace(/\D/g, '');
    if (digits.length >= 9 && digits.length <= 15) {
      keys.add(digits.length > 10 ? digits.slice(-10) : digits);
    }
  }
  return Array.from(keys).slice(0, 5);
}

export interface SenderContextResult {
  senderEmail: string;
  senderDomain: string;
  knownContact: any | null;
  openLeadId: string | null;
  lastInboundAt: Date | null;
  isAllowlisted: boolean;
  isBlocklisted: boolean;
  pendingClarificationId: string | null;
}

const TERMINAL_LEAD_STATUSES = [
  'Won',
  'WON',
  'Lost',
  'LOST',
  'Closed',
  'CLOSED',
  'Closed Won',
  'Closed Lost',
  'Converted',
  'CONVERTED',
  'Not Converted',
  'NOT_CONVERTED',
  'Archived',
  'ARCHIVED',
];

export interface SenderRuleStatus {
  senderEmail: string;
  senderDomain: string;
  isAllowlisted: boolean;
  isBlocklisted: boolean;
}

/**
 * Shared exact case-insensitive SenderRule evaluator.
 * Rejects SQL LIKE wildcard ambiguity (`_`, `%`) and enforces strict precedence: block overrides allow.
 */
export async function checkSenderRuleStatus(email?: string | null): Promise<SenderRuleStatus> {
  const senderEmail = (email || '').trim().toLowerCase();
  const senderDomain = senderEmail.includes('@') ? senderEmail.split('@')[1] : '';
  const { SenderRule } = sequelize.models;

  if (!SenderRule || (!senderEmail && !senderDomain)) {
    return { senderEmail, senderDomain, isAllowlisted: false, isBlocklisted: false };
  }

  let isAllowlisted = false;
  let isBlocklisted = false;

  try {
    const conditions: any[] = [];
    if (senderEmail) {
      conditions.push({
        [Op.and]: [
          { matchType: 'email' },
          sequelize.where(sequelize.fn('LOWER', sequelize.col('value')), senderEmail),
        ],
      });
    }
    if (senderDomain) {
      conditions.push({
        [Op.and]: [
          { matchType: 'domain' },
          sequelize.where(sequelize.fn('LOWER', sequelize.col('value')), senderDomain),
        ],
      });
    }

    const matchingRules = await (SenderRule as any).findAll({
      where: { [Op.or]: conditions },
    });

    for (const rule of matchingRules) {
      if (rule.type === 'block') {
        isBlocklisted = true;
      } else if (rule.type === 'allow') {
        isAllowlisted = true;
      }
    }
  } catch {
    // SenderRule table might not be synced in isolated unit contexts
  }

  if (isBlocklisted) {
    isAllowlisted = false;
  }

  return { senderEmail, senderDomain, isAllowlisted, isBlocklisted };
}

/**
 * Looks up sender in Contact, Lead, FlaggedLeads, and SenderRules.
 */
export async function getSenderContext(
  email: string,
  rawText?: string
): Promise<SenderContextResult> {
  const { senderEmail, senderDomain, isAllowlisted, isBlocklisted } = await checkSenderRuleStatus(email);

  const { Contact, Lead, FlaggedLead } = sequelize.models;

  let knownContact: any = null;
  let openLeadId: string | null = null;
  let lastInboundAt: Date | null = null;
  let pendingClarificationId: string | null = null;

  // 2. Check Contact
  if (Contact && senderEmail) {
    try {
      knownContact = await Contact.findOne({
        where: sequelize.where(sequelize.fn('LOWER', sequelize.col('email')), senderEmail),
      });
    } catch (e: any) {
      console.warn('[senderContext] Contact lookup error:', e.message);
    }
  }

  // 3. Check Open Lead
  if (Lead && senderEmail) {
    try {
      const isSqlite = typeof (sequelize as any).getDialect === 'function' && (sequelize as any).getDialect() === 'sqlite';
      const likeOp = isSqlite ? Op.like : Op.iLike;
      const openLead = await Lead.findOne({
        where: {
          email: { [likeOp]: senderEmail },
          status: {
            [Op.notIn]: TERMINAL_LEAD_STATUSES,
          },
        },
        order: [['updatedAt', 'DESC'], ['createdAt', 'DESC']],
      });

      if (openLead) {
        openLeadId = (openLead as any).id;
        lastInboundAt = (openLead as any).lastInboundAt || (openLead as any).createdAt;
      }
    } catch (e: any) {
      console.warn('[senderContext] Open Lead lookup error:', e.message);
    }
  }

  // 3b. Cross-Channel Dedup (Email -> Open WhatsApp Lead via phone number in email body/signature)
  if (!openLeadId && Lead && rawText) {
    try {
      const settings = await getIntakeSettings();
      if (settings.crossChannelDedupEnabled) {
        const phoneKeys = extractPhoneCandidates(rawText);
        for (const pKey of phoneKeys) {
          const tail = pKey.slice(-7);
          const candidates: any[] = (await Lead.findAll({
            where: {
              status: { [Op.notIn]: TERMINAL_LEAD_STATUSES },
              [Op.or]: [
                { phone: { [Op.like]: `%${tail}%` } },
                { whatsappPhone: { [Op.like]: `%${tail}%` } },
              ],
            },
            order: [['updatedAt', 'DESC'], ['createdAt', 'DESC']],
            limit: 10,
          })) as any[];

          for (const cand of candidates) {
            const cPhone = String(cand.phone || '').replace(/\D/g, '');
            const cWa = String(cand.whatsappPhone || '').replace(/\D/g, '');
            const cPhoneKey = cPhone.length > 10 ? cPhone.slice(-10) : cPhone;
            const cWaKey = cWa.length > 10 ? cWa.slice(-10) : cWa;
            if ((cPhoneKey && cPhoneKey === pKey) || (cWaKey && cWaKey === pKey)) {
              openLeadId = cand.id;
              lastInboundAt = cand.lastInboundAt || cand.createdAt;
              // Backfill real email if the WhatsApp Lead still has a @whatsapp.local placeholder
              if (senderEmail && (!cand.email || String(cand.email).endsWith('@whatsapp.local'))) {
                await Lead.update({ email: senderEmail }, { where: { id: cand.id } }).catch(() => {});
              }
              break;
            }
          }
          if (openLeadId) break;
        }
      }
    } catch (e: any) {
      console.warn('[senderContext] Cross-channel phone lookup error:', e.message);
    }
  }

  // 4. Check for existing pending clarification in FlaggedLeads
  if (FlaggedLead && senderEmail) {
    try {
      const cooldownDays = parseInt(process.env.INTENT_AUTOREPLY_COOLDOWN_DAYS || '7', 10);
      const cooldownDate = new Date(Date.now() - cooldownDays * 24 * 60 * 60 * 1000);

      const pendingRow = await FlaggedLead.findOne({
        where: {
          senderEmail: { [Op.like]: senderEmail },
          disposition: 'pending_clarification',
          createdAt: { [Op.gte]: cooldownDate },
        },
        order: [['createdAt', 'DESC']],
      });

      if (pendingRow) {
        pendingClarificationId = (pendingRow as any).id;
      }
    } catch (e: any) {
      // FlaggedLeads columns may be added in Phase 3 migration
    }
  }

  return {
    senderEmail,
    senderDomain,
    knownContact,
    openLeadId,
    lastInboundAt,
    isAllowlisted,
    isBlocklisted,
    pendingClarificationId,
  };
}
