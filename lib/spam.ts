/* ============================================================================
   LEAD SCREENING
   ----------------------------------------------------------------------------
   The honeypot and the timing trap in the lead route catch bots. They do not
   catch a human sales rep who fills the form out properly once a week, which is
   the actual problem here: a real person pitching AI receptionist services,
   asked by email to stop, still submitting.

   WHAT THIS DOES NOT DO: it does not reject anything. A screened submission is
   still captured in web_submissions with the reason attached. What it skips is
   the part that costs attention — the contact row, the lead row, the email and
   the push. Nothing is deleted and nothing is lost.

   THE ASYMMETRY THAT SET THE THRESHOLD. A false positive is a lost job, worth
   thousands. A false negative is one junk row and one push notification. So
   this is deliberately tuned to UNDER-block: no single signal is enough on its
   own except an explicit blocklist hit. Check v_web_spam now and then to see
   what it held.
   ========================================================================== */

/* --- tier 1: explicit blocklist -------------------------------------------
   Exact matches. Zero false positives, so these bypass scoring entirely.
   Add the repeat offender's details here. Domains match the whole domain and
   any subdomain of it. Phones are compared as digits only, last 10.

   LEAD_BLOCKLIST in the environment is appended to these at runtime, comma
   separated, so an entry can be added in Vercel without a code change. Note
   that Vercel needs a redeploy for a changed variable to take effect. */
const BLOCKED_EMAILS: string[] = [
  // 'rep@example-agency.com',
];

const BLOCKED_DOMAINS: string[] = [
  // 'example-agency.com',
];

const BLOCKED_PHONES: string[] = [
  // '5551234567',
];

/* IP hashes are sha256(ip) truncated to 32 chars — the same value the lead
   route stores. Copy one straight out of web_submissions.ip_hash to block a
   persistent source whose address and phone keep changing. */
const BLOCKED_IP_HASHES: string[] = [
  // 'a1b2c3...',
];

/* --- tier 2: scored signals -------------------------------------------------
   Nothing here is conclusive alone. SCORE_THRESHOLD is what it takes to hold a
   submission, and it takes at least two independent signals to get there. */
const SCORE_THRESHOLD = 4;

/** Phrases that open a business-to-business pitch and essentially never open a
    request for an estimate on a house. */
const PITCH_PHRASES: [RegExp, number][] = [
  [/\b(reaching out|reached out)\b/i, 2],
  [/\bcame across your\b/i, 3],
  [/\b(noticed|saw) your (website|site|business|company|listing|page)\b/i, 3],
  [/\bi (help|work with) (businesses|companies|contractors|local)\b/i, 3],
  [/\bwe (help|work with|partner with) (businesses|companies|contractors)\b/i, 3],
  [/\b(partnership|collaborat)/i, 2],
  [/\b(book|schedule|hop on|jump on) a (quick )?(call|demo|chat)\b/i, 3],
  [/\b(15|20|30) minutes?\b/i, 2],
  [/\bfree (demo|trial|audit|consultation|sample)\b/i, 3],
  [/\bno obligation\b/i, 2],
  [/\b(increase|grow|boost|double) your (revenue|sales|leads|business)\b/i, 3],
  [/\b(generate|get) (you )?more (leads|customers|clients|calls)\b/i, 3],
  [/\bunsubscribe\b/i, 3],
  [/\bnot interested,? (just )?(reply|let me know)\b/i, 3],
];

/** Vocabulary from the trades that get pitched AT a contractor. A homeowner
    asking for a painting estimate does not write any of these. */
const VENDOR_VOCAB: [RegExp, number][] = [
  [/\b(ai|virtual|automated) (receptionist|agent|assistant|answering)\b/i, 4],
  [/\banswering service\b/i, 3],
  [/\bmissed[- ]call[- ]text\b/i, 4],
  [/\bnever miss a (call|lead)\b/i, 4],
  [/\b(chat ?bot|voice ?bot)\b/i, 3],
  [/\b(seo|search engine optimi)/i, 3],
  [/\b(backlink|guest post|link building|domain authority)\b/i, 4],
  [/\b(web ?design|website redesign|app development)\b/i, 3],
  [/\bwhite[- ]label\b/i, 3],
  [/\bappointment setter\b/i, 4],
  [/\blead gen(eration)?\b/i, 3],
  [/\b(outsourc|offshore|bpo|virtual assistant)/i, 3],
  [/\bgo ?high ?level\b/i, 3],
  [/\b(crm|pipeline) (software|system|solution)\b/i, 3],
  [/\b(cold call|cold email|email campaign)\b/i, 3],
  [/\bper (month|mo) (for|only)\b/i, 2],
];

/** Free-mail and disposable domains. Only a mild signal — plenty of real
    customers use Gmail — so this never contributes much on its own. */
const THROWAWAY = /@(mailinator|guerrillamail|10minutemail|tempmail|yopmail|trashmail|sharklasers|dispostable)\./i;

export type Screen = {
  blocked: boolean;
  score: number;
  reason: string;
};

type Input = {
  first_name?: string;
  last_name?: string;
  email?: string;
  phone?: string;
  address?: string;
  city?: string;
  zip?: string;
  service?: string;
  message?: string;
  ip_hash?: string;
};

const digits10 = (s: string) => s.replace(/\D/g, '').slice(-10);

function envList(name: string): string[] {
  return (process.env[name] || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

export function screenLead(input: Input): Screen {
  const email = (input.email || '').toLowerCase().trim();
  const phone = digits10(input.phone || '');
  const hash = (input.ip_hash || '').toLowerCase();

  // message and service are where a pitch lives; the name fields are not, and
  // scanning them invites false positives on surnames.
  const text = [input.message, input.service].filter(Boolean).join(' \n ');

  /* --- tier 1 ------------------------------------------------------------- */
  const extra = envList('LEAD_BLOCKLIST');
  const emails = [...BLOCKED_EMAILS.map((s) => s.toLowerCase()), ...extra];
  const domains = [...BLOCKED_DOMAINS.map((s) => s.toLowerCase()), ...extra];
  const phones = [...BLOCKED_PHONES, ...extra].map(digits10).filter((s) => s.length === 10);
  const hashes = [...BLOCKED_IP_HASHES.map((s) => s.toLowerCase()), ...extra];

  if (email && emails.includes(email)) {
    return { blocked: true, score: 99, reason: `blocklist: email ${email}` };
  }
  const at = email.lastIndexOf('@');
  const domain = at >= 0 ? email.slice(at + 1) : '';
  if (domain && domains.some((d) => domain === d || domain.endsWith('.' + d))) {
    return { blocked: true, score: 99, reason: `blocklist: domain ${domain}` };
  }
  if (phone && phones.includes(phone)) {
    return { blocked: true, score: 99, reason: `blocklist: phone ${phone}` };
  }
  if (hash && hashes.includes(hash)) {
    return { blocked: true, score: 99, reason: `blocklist: ip_hash ${hash}` };
  }

  /* --- tier 2 ------------------------------------------------------------- */
  let score = 0;
  const why: string[] = [];
  const add = (n: number, label: string) => {
    score += n;
    why.push(`${label}+${n}`);
  };

  for (const [re, w] of PITCH_PHRASES) {
    const m = text.match(re);
    if (m) add(w, `pitch:"${m[0].slice(0, 28)}"`);
  }
  for (const [re, w] of VENDOR_VOCAB) {
    const m = text.match(re);
    if (m) add(w, `vendor:"${m[0].slice(0, 28)}"`);
  }

  /* A link in the body. Worth only 2: a homeowner may well paste a photo of a
     color they want, which is a perfectly good reason to send a link to a
     PAINTING company. It takes a second signal to hold on this. */
  if (/\b(https?:\/\/|www\.)\S+/i.test(text)) add(2, 'url-in-message');

  // A second email address inside the body is a signature block, not a customer.
  if (/[^\s@]+@[^\s@]+\.[a-z]{2,}/i.test(text)) add(2, 'email-in-message');

  if (THROWAWAY.test(email)) add(3, 'throwaway-domain');

  // Someone who wants work done on a building usually says where it is.
  if (!input.address && !input.city && !input.zip) add(1, 'no-location');

  // Estimate requests are short. Pitches are not.
  if (text.length > 600) add(1, 'long-message');

  const blocked = score >= SCORE_THRESHOLD;
  return {
    blocked,
    score,
    reason: blocked ? `score ${score}: ${why.join(' ')}` : '',
  };
}
