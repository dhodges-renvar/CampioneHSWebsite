import { NextResponse } from 'next/server';
import { createHash } from 'crypto';
import { SITE } from '@/lib/site';
import { rateLimit, LEAD_PER_IP, LEAD_GLOBAL } from '@/lib/ratelimit';
import { toE164, DISCLOSURE_VERSION, CONSENT_PURPOSE } from '@/lib/sms';
import { screenLead } from '@/lib/spam';

/** Biggest body we will even parse. A real lead is a couple of kB. */
const MAX_BODY = 32 * 1024;

/** Values go into a notification email as HTML, so they get escaped first. */
const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) =>
    c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : c === '"' ? '&quot;' : '&#39;'
  );

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Payload = Record<string, string | undefined>;

const FIELDS = [
  'first_name',
  'last_name',
  'phone',
  'email',
  'address',
  'city',
  'zip',
  'division',
  'service',
  'message',
  'business_type',
  'page',
] as const;

/* --- SMS consent ----------------------------------------------------------
   Consent is deliberately NOT in FIELDS. Those get echoed into the
   notification email and the push, and a consent flag is noise to whoever is
   reading a lead at 7am. It travels to the database only.

   The checkbox is absent from the payload when unchecked, which is the whole
   design: a missing key means consent was not granted on this submission. It
   does NOT mean a previously granted consent was withdrawn, and nothing below
   ever writes a revocation. Only a STOP reply or a direct request does that. */
const consentGranted = (v: unknown) => v === 'yes' || v === true || v === 'on';

const clean = (v: unknown, max = 2000) =>
  typeof v === 'string' ? v.trim().slice(0, max) : '';

async function toSupabase(body: Payload) {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return { ok: false, reason: 'not_configured' as const };

  const res = await fetch(`${url.replace(/\/$/, '')}/rest/v1/rpc/intake_web_lead`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: key,
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({ p: body }),
    cache: 'no-store',
  });

  if (!res.ok) {
    return { ok: false, reason: 'rejected' as const, detail: await res.text() };
  }
  return { ok: true as const };
}

/* Captures a screened submission WITHOUT promoting it to a contact or a lead.
   Writes to the same web_submissions table intake_web_lead uses, with the
   reason in the error column and lead_id left null, so v_web_leads never shows
   it and the sync never sees it. Nothing is discarded — v_web_spam lists these
   for review, and a wrongly held one has the whole payload to recover from. */
async function quarantineLead(body: Payload, reason: string) {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return { ok: false, reason: 'not_configured' as const };

  const res = await fetch(`${url.replace(/\/$/, '')}/rest/v1/rpc/quarantine_web_lead`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: key,
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({ p: body, p_reason: reason }),
    cache: 'no-store',
  });

  if (!res.ok) return { ok: false, reason: 'rejected' as const, detail: await res.text() };
  return { ok: true as const };
}

/** Writes one append-only consent event. Grants only — see the SQL for why. */
async function recordConsent(payload: Record<string, string | undefined>) {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return { ok: false, reason: 'not_configured' as const };

  const res = await fetch(`${url.replace(/\/$/, '')}/rest/v1/rpc/record_web_sms_consent`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: key,
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({ p: payload }),
    cache: 'no-store',
  });

  if (!res.ok) return { ok: false, reason: 'rejected' as const, detail: await res.text() };
  return { ok: true as const };
}

async function toEmail(body: Payload) {
  const key = process.env.RESEND_API_KEY;
  const to = process.env.LEAD_NOTIFY_TO;
  const from = process.env.LEAD_NOTIFY_FROM;
  if (!key || !to || !from) return { ok: false, reason: 'not_configured' as const };

  const rows = FIELDS.filter((f) => body[f])
    .map(
      (f) =>
        `<tr><td style="padding:4px 12px 4px 0;color:#7a828a">${esc(f)}</td><td><b>${esc(
          body[f] as string
        )}</b></td></tr>`
    )
    .join('');

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      from,
      to: to.split(',').map((s) => s.trim()),
      subject: `New website lead — ${esc(body.first_name || 'unknown')} (${esc(
        body.division || 'general'
      )})`,
      html: `<h2 style="font-family:system-ui">New lead from ${SITE.url}</h2>
<p style="font-family:system-ui">Call them back today. Speed to lead is the whole game.</p>
<table style="font-family:system-ui;font-size:14px;border-collapse:collapse">${rows}</table>`,
    }),
    cache: 'no-store',
  });

  if (!res.ok) return { ok: false, reason: 'rejected' as const, detail: await res.text() };
  return { ok: true as const };
}

/* Push straight to a phone. Email is where leads go to be read later; this is
   where they go to be acted on now.

   PUSHOVER_PRIORITY is the one dial worth knowing about:
     1  (default) high — makes a sound and bypasses quiet hours, shown once
     2  emergency — Pushover itself re-alerts every PUSHOVER_RETRY seconds
        until somebody opens it and acknowledges, giving up after
        PUSHOVER_EXPIRE. That is a lead escalation with no cron job and no
        extra moving parts, at the cost of being genuinely hard to ignore.
   Start at 1. Move to 2 if leads are being missed. */
async function toPushover(body: Payload) {
  const token = process.env.PUSHOVER_TOKEN;
  const user = process.env.PUSHOVER_USER;
  if (!token || !user) return { ok: false, reason: 'not_configured' as const };

  const priority = Number(process.env.PUSHOVER_PRIORITY ?? 1);
  const name = [body.first_name, body.last_name].filter(Boolean).join(' ') || 'Someone';
  const where = [body.city, body.zip].filter(Boolean).join(' ');

  const lines = [
    body.phone && `📞 ${body.phone}`,
    body.email && `✉️ ${body.email}`,
    body.address && `📍 ${[body.address, where].filter(Boolean).join(', ')}`,
    body.service && `Service: ${body.service}`,
    body.message && `\n"${body.message.slice(0, 400)}"`,
  ].filter(Boolean);

  const params: Record<string, string> = {
    token,
    user,
    title: `New lead — ${body.division || 'general'}`,
    message: `${name}\n${lines.join('\n')}`,
    priority: String(priority),
    sound: 'persistent',
  };

  // Tapping the notification dials them. The number is in the body too, in
  // case the handset does not honor a tel: link from a notification.
  const digits = (body.phone || '').replace(/\D/g, '');
  if (digits.length >= 10) {
    params.url = `tel:+1${digits.slice(-10)}`;
    params.url_title = `Call ${name} now`;
  }

  if (priority >= 2) {
    params.retry = process.env.PUSHOVER_RETRY ?? '300';
    params.expire = process.env.PUSHOVER_EXPIRE ?? '3600';
  }

  const res = await fetch('https://api.pushover.net/1/messages.json', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params).toString(),
    cache: 'no-store',
  });

  if (!res.ok) return { ok: false, reason: 'rejected' as const, detail: await res.text() };
  return { ok: true as const };
}

export async function POST(req: Request) {
  const ip =
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    req.headers.get('x-real-ip') ||
    'unknown';

  // Cheapest checks first: refuse before parsing anything or touching a service.
  const perIp = rateLimit(`lead:${ip}`, LEAD_PER_IP);
  const global = rateLimit('lead:all', LEAD_GLOBAL);
  if (!perIp.ok || !global.ok) {
    const retryAfter = Math.max(perIp.retryAfter, global.retryAfter);
    return NextResponse.json(
      {
        ok: false,
        error: `That is more requests than we can take right now. Please call or text ${SITE.phone}.`,
      },
      { status: 429, headers: { 'Retry-After': String(retryAfter) } }
    );
  }

  // Cap the body before JSON.parse sees it — field length limits below only
  // apply after parsing, which is too late to matter for a 10 MB payload.
  const declared = Number(req.headers.get('content-length') || 0);
  if (declared > MAX_BODY) {
    return NextResponse.json({ ok: false, error: 'Request too large.' }, { status: 413 });
  }

  let raw: unknown;
  try {
    const text = await req.text();
    if (text.length > MAX_BODY) {
      return NextResponse.json({ ok: false, error: 'Request too large.' }, { status: 413 });
    }
    raw = JSON.parse(text);
  } catch {
    return NextResponse.json({ ok: false, error: 'Bad request.' }, { status: 400 });
  }

  const input = (raw ?? {}) as Record<string, unknown>;

  // --- spam traps -----------------------------------------------------------
  // 1. a hidden field no human ever fills in
  if (clean(input.company_website)) {
    return NextResponse.json({ ok: true, trapped: true });
  }
  // 2. nobody completes a real estimate request in under three seconds
  const started = Number(input.t0);
  if (Number.isFinite(started) && Date.now() - started < 2500) {
    return NextResponse.json({ ok: true, trapped: true });
  }

  const body: Payload = {};
  for (const f of FIELDS) body[f] = clean(input[f], f === 'message' ? 4000 : 200);

  // --- validation -----------------------------------------------------------
  if (!body.first_name) {
    return NextResponse.json({ ok: false, error: 'Please tell us your name.' }, { status: 422 });
  }
  const digits = (body.phone || '').replace(/\D/g, '');
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(body.email || '');
  if (digits.length < 10 && !emailOk) {
    return NextResponse.json(
      { ok: false, error: 'We need a phone number or an email address to reach you.' },
      { status: 422 }
    );
  }

  // The raw address is never stored — only a hash, which is enough to spot a
  // repeat submitter without keeping personal data we have no use for.
  body.ip_hash =
    ip && ip !== 'unknown' ? createHash('sha256').update(ip).digest('hex').slice(0, 32) : '';
  body.user_agent = clean(req.headers.get('user-agent'), 300);

  /* --- screening -----------------------------------------------------------
     Runs after validation, because the screen reads ip_hash, and before any
     service is touched, because the whole point is to not touch them.

     A held submission is still captured — quarantineLead writes the full
     payload and the reason to web_submissions, which is the same raw-capture
     table intake_web_lead writes to. What it does NOT do is create the contact
     row and the lead row. That matters more than the notification: the lead
     row is what the field app shows on Jorge's Today page and what the
     HighLevel sync picks up, so suppressing only the push would leave both
     databases polluted anyway.

     Consent is skipped too. A sales rep ticking the SMS box has no business in
     the A2P consent ledger, and that ledger is the evidence for the carrier
     registration — it stays clean.

     The response is a normal success. Telling a sender they were filtered just
     teaches them what to change. */
  const screen = screenLead(body);
  if (screen.blocked) {
    const q = await quarantineLead(body, screen.reason);
    console.warn('[lead] HELD', {
      reason: screen.reason,
      email: body.email,
      phone: body.phone,
      ip_hash: body.ip_hash,
      stored: q.ok,
    });
    if (!q.ok) console.error('[lead] held submission not captured', q);
    return NextResponse.json({ ok: true });
  }

  /* Consent is recorded by its own RPC, AFTER the lead lands — never folded
     into intake_web_lead. That function is working and the spec says not to
     disturb lead submission, so it is not touched.

     The failure direction matters more than atomicity here. If the consent
     write fails we have a lead with no consent, which means no messages get
     sent — fail-safe. The dangerous direction is a contact reachable by the
     messaging platform with no consent beside it, and that cannot arise from
     this path: no consent row simply means may_text() returns false.

     Only recorded when the box was ticked AND the number is dialable. Consent
     against an unusable number is not consent, it is a bad record. */
  const consentPhone = toE164(body.phone);
  const wantsSms = consentGranted(input.sms_consent) && !!consentPhone;
  const consentPayload = wantsSms
    ? {
        first_name: body.first_name,
        last_name: body.last_name,
        email: body.email,
        phone: consentPhone,
        consent_source: 'web_inquiry_form',
        consent_purpose: CONSENT_PURPOSE,
        disclosure_version: clean(input.sms_disclosure_version, 40) || DISCLOSURE_VERSION,
        page: body.page,
        ip_hash: body.ip_hash,
        user_agent: body.user_agent,
      }
    : null;

  // Three independent paths on purpose. The lead is only actually lost if the
  // database failed AND nothing reached a human, so they are judged together
  // rather than each one being treated as critical.
  const [db, mail, push] = await Promise.all([
    toSupabase(body),
    toEmail(body),
    toPushover(body),
  ]);

  const notified = mail.ok || push.ok;

  if (!db.ok && !notified) {
    console.error('[lead] not delivered', { db, mail, push, name: body.first_name });
    return NextResponse.json(
      {
        ok: false,
        error: `Something went wrong on our end and we do not want to lose your request. Please call or text ${SITE.phone}.`,
      },
      { status: 502 }
    );
  }

  /* Fire and log. A consent failure never fails the lead — the customer asked
     for a callback and that is what the form promised them. But it is logged
     loudly, because somebody consented and we did not capture it, and that has
     to be recoverable by hand. */
  if (consentPayload) {
    const consent = await recordConsent(consentPayload);
    if (!consent.ok) {
      console.error('[lead] SMS CONSENT NOT RECORDED — add by hand', {
        phone: consentPayload.phone,
        name: body.first_name,
        ...consent,
      });
    }
  }

  if (!db.ok) console.error('[lead] not stored, but a notification went out', db);
  if (db.ok && !notified) console.error('[lead] stored but nobody was told', { mail, push });
  if (mail.reason === 'rejected') console.error('[lead] email failed', mail);
  if (push.reason === 'rejected') console.error('[lead] push failed', push);

  return NextResponse.json({ ok: true });
}
