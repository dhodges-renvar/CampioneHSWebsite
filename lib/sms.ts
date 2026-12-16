/* ============================================================================
   SMS MESSAGING PROGRAM — single source of truth
   ----------------------------------------------------------------------------
   Every place consent is collected reads its wording from here, and every
   consent record stores DISCLOSURE_VERSION alongside it.

   WHY THE VERSION MATTERS. If somebody later disputes a message, the question
   is not "did they consent" but "what exactly were they shown when they did".
   A consent record that cannot name its disclosure is not evidence. So:

     - Never edit CONSENT_DISCLOSURE without also bumping DISCLOSURE_VERSION.
     - Never reuse a version number.
     - Keep old versions in the table below. They are the receipts.

   The wording itself is fixed by carrier requirements (A2P 10DLC). It must
   name the business, the message types, that frequency varies, that rates may
   apply, STOP and HELP, and that consent is not a condition of purchase.
   Removing any one of those is grounds for the campaign being rejected.
   ========================================================================== */

import { SITE } from './site';

/** Bump this whenever CONSENT_DISCLOSURE changes. Format: YYYY-MM-DD-vN. */
export const DISCLOSURE_VERSION = '2026-12-15-v1';

export const CONSENT_DISCLOSURE =
  'I agree to receive text messages from Campione Home Services regarding my project ' +
  'inquiry, appointment scheduling, estimates and related service updates. Message ' +
  'frequency varies. Message and data rates may apply. Reply STOP to opt out or HELP ' +
  'for assistance. Consent is not a condition of purchase.';

/** Earlier wording, kept so a historic consent record can be read back. */
export const DISCLOSURE_HISTORY: Record<string, string> = {
  '2026-12-15-v1': CONSENT_DISCLOSURE,
};

/** Where a consent event came from. Mirrors the enum used in the database. */
export type ConsentSource =
  | 'web_inquiry_form'
  | 'web_sms_opt_in_page'
  | 'voice_verbal'
  | 'sms_keyword';

/** The messaging purpose this consent covers. Service updates, not marketing. */
export const CONSENT_PURPOSE = 'customer_care' as const;

export const SMS_PROGRAM = {
  name: 'Campione Home Services Customer Communications',
  description:
    'Customers who opt in may receive text messages regarding project inquiries, ' +
    'appointment confirmations, reminders, estimates, scheduling changes and related ' +
    'customer service communications.',
  frequency: 'Message frequency varies depending on customer interactions and project activity.',
  rates: 'Message and data rates may apply.',
  optOut: 'Reply STOP to unsubscribe from text messages.',
  help: `Reply HELP for assistance, or contact ${SITE.name} using the contact information provided on this website.`,
  carrierDisclaimer: 'Carriers are not liable for delayed or undelivered messages.',
  voluntary: 'SMS participation is voluntary and is not a condition of purchasing services.',
  /** Required verbatim by most carriers. Do not paraphrase. */
  mobileDataClause:
    'Mobile information will not be shared with third parties or affiliates for their own ' +
    'marketing or promotional purposes. Text messaging originator opt-in data and consent ' +
    'will not be shared with third parties except with service providers necessary to ' +
    'facilitate the messaging program.',
} as const;

/**
 * US mobile number to E.164, or null if it cannot be one.
 *
 * Consent records key on the number, and a number stored two ways is two
 * records with two different consent states. One format, decided here, used
 * by every path.
 */
export function toE164(input: string | undefined | null): string | null {
  const d = (input || '').replace(/\D/g, '');
  if (d.length === 10) return `+1${d}`;
  if (d.length === 11 && d.startsWith('1')) return `+${d}`;
  return null;
}
