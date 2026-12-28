/**
 * Stage 4: Deterministic spam/junk rules — catches the bulk of low-effort
 * junk cheaply, before spending an LLM call on it.
 */

import { Lead, sequelize } from '@nexus-crm/database';
import { Op } from 'sequelize';
import { checkSenderRuleStatus } from './intentFilter/senderContext';

// Keep this list updated periodically — this is exactly what HubSpot's
// "domain blocklist" feature does under the hood.
const DISPOSABLE_EMAIL_DOMAINS = new Set([
  'mailinator.com',
  'guerrillamail.com',
  '10minutemail.com',
  'tempmail.com',
  'yopmail.com',
]);

const GIBBERISH_RE = /^(.)\1{4,}$/; // "aaaaaa", "xxxxxxx" style junk

export interface SpamVerdict {
  isSpam: boolean;
  reason?: string;
}

export async function spamRules(lead: Record<string, any>, meta?: Record<string, any>): Promise<SpamVerdict> {
  // WhatsApp AI Intake already verified this customer interactively (asked & collected required details) — never reject them.
  if (lead?.rawPayload?.whatsappIntakeVerified === true) {
    return { isSpam: false };
  }

  // Accepts either raw inbound payloads (name/message) or the Lead schema's
  // own fields (firstName/lastName, body) so this works for both public form
  // submissions and internal Lead objects without breaking either.
  const fullName = lead.name || `${lead.firstName || ''} ${lead.lastName || ''}`.trim();
  const bodyText = lead.message || lead.body || '';

  const emailDomain = lead.email?.split('@')[1]?.toLowerCase();
  if (emailDomain && DISPOSABLE_EMAIL_DOMAINS.has(emailDomain)) {
    return { isSpam: true, reason: 'disposable_email' };
  }

  if (lead.email) {
    const ruleStatus = await checkSenderRuleStatus(lead.email);
    if (ruleStatus.isBlocklisted) {
      return { isSpam: true, reason: 'sender_blocklist' };
    }
  }

  if (fullName && GIBBERISH_RE.test(fullName.replace(/\s/g, ''))) {
    return { isSpam: true, reason: 'gibberish_name' };
  }

  // Link-stuffing is one of the strongest spam signals in an open-text field.
  const linkCount = (bodyText.match(/https?:\/\//g) || []).length;
  if (linkCount >= 3) {
    return { isSpam: true, reason: 'link_stuffing' };
  }

  // Duplicate submission from the same email in a short window —
  // covers accidental double-submits and simple retry-bots alike.
  // Exception: In enforce mode, skip duplicate-window check for email channel when sender has an open lead (fall through to remaining rules).
  if (lead.email) {
    const isEnforce = (process.env.INTENT_FILTER_MODE || 'off').toLowerCase() === 'enforce';
    let skipDuplicateWindowCheck = false;

    if (isEnforce) {
      const isEmailChannel = (meta?.source || lead.source || '').toLowerCase().includes('email');
      if (isEmailChannel) {
        const normalizedEmail = String(lead.email).toLowerCase().trim();
        const openLead = await Lead.findOne({
          where: {
            [Op.and]: [
              sequelize.where(sequelize.fn('LOWER', sequelize.col('email')), normalizedEmail),
              {
                status: {
                  [Op.notIn]: ['Won', 'Lost', 'Closed', 'Closed Won', 'Closed Lost', 'Not Converted', 'Archived'],
                },
              },
            ],
          },
        });
        if (openLead) {
          skipDuplicateWindowCheck = true;
        }
      }
    }

    if (!skipDuplicateWindowCheck && !lead?.rawPayload?.allowMultiServiceRepeat) {
      const sourceStr = `${meta?.source || ''} ${lead.source || ''} ${lead.sourceChannel || ''}`.toLowerCase();
      const isWebForm = sourceStr.includes('web') || sourceStr.includes('form') || sourceStr.includes('faceweb') || sourceStr.includes('rfq');
      
      // For public website forms, allow multiple plant quotes and testing while suppressing accidental double-clicks (5-second debounce).
      // For general non-form channels, throttle duplicates within 30 seconds.
      const duplicateWindowMs = isWebForm ? 5 * 1000 : 30 * 1000;

      const normalizedEmail = String(lead.email).toLowerCase().trim();
      const recentDuplicate = await Lead.findOne({
        where: {
          [Op.and]: [
            sequelize.where(sequelize.fn('LOWER', sequelize.col('email')), normalizedEmail),
            { createdAt: { [Op.gte]: new Date(Date.now() - duplicateWindowMs) } },
          ],
        },
      });
      if (recentDuplicate) {
        return { isSpam: true, reason: 'duplicate_submission' };
      }
    }
  }

  return { isSpam: false };
}
