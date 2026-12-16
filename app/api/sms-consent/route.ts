import { NextResponse } from 'next/server';
import { createHash } from 'crypto';
import { SITE } from '@/lib/site';
import { rateLimit, LEAD_PER_IP, LEAD_GLOBAL } from '@/lib/ratelimit';
import { toE164, DISCLOSURE_VERSION, CONSENT_PURPOSE } from '@/lib/sms';

/* ============================================================================
   SMS CONSENT ENDPOINT  —  POST /api/sms-consent
   ----------------------------------------------------------------------------
   Backs /sms-opt-in, the enrollment path for customers who called in.

   This endpoint only ever GRANTS. There is no revocation path here, by design:
   opting out happens by replying STOP to a message, which the messaging
   platform handles, or by asking us directly. A web form that could revoke by
   phone number alone would let anyone unsubscribe anyone.

   Service-role credentials stay on the server. The browser never sees them,
   and the private ventrivo_sync schema is never exposed — the only way in is
   the security-definer RPC below.
   ========================================================================== */

const MAX_BODY = 8 * 1024;

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const clean = (v: unknown, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

export async function POST(req: Request) {
  const ip =
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    req.headers.get('x-real-ip') ||
    'unknown';

  const perIp = rateLimit(`consent:${ip}`, LEAD_PER_IP);
  const global = rateLimit('consent:all', LEAD_GLOBAL);
  if (!perIp.ok || !global.ok) {
    const retryAfter = Math.max(perIp.retryAfter, global.retryAfter);
    return NextResponse.json(
      { ok: false, error: `That is more requests than we can take right now. Please call ${SITE.phone}.` },
      { status: 429, headers: { 'Retry-After': String(retryAfter) } }
    );
  }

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

  // Same two traps as the lead form.
  if (clean(input.company_website)) return NextResponse.json({ ok: true, trapped: true });
  const started = Number(input.t0);
  if (Number.isFinite(started) && Date.now() - started < 2000) {
    return NextResponse.json({ ok: true, trapped: true });
  }

  // --- the consent gate -----------------------------------------------------
  // Belt and braces with the client check. An unticked box reaching here is a
  // refusal, never a silent success and never a revocation.
  if (input.sms_consent !== 'yes' && input.sms_consent !== true && input.sms_consent !== 'on') {
    return NextResponse.json(
      { ok: false, error: 'Please tick the box to confirm you agree to receive text messages.' },
      { status: 422 }
    );
  }

  const first = clean(input.first_name);
  if (!first) {
    return NextResponse.json({ ok: false, error: 'Please tell us your name.' }, { status: 422 });
  }

  const phone = toE164(clean(input.phone));
  if (!phone) {
    return NextResponse.json(
      { ok: false, error: 'That does not look like a 10-digit US mobile number.' },
      { status: 422 }
    );
  }

  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    console.error('[sms-consent] supabase not configured — consent NOT recorded', { phone });
    return NextResponse.json(
      {
        ok: false,
        error: `We could not complete the signup. Please call ${SITE.phone} and we will add you.`,
      },
      { status: 503 }
    );
  }

  const payload = {
    first_name: first,
    last_name: clean(input.last_name),
    phone,
    consent_source: 'web_sms_opt_in_page',
    consent_purpose: CONSENT_PURPOSE,
    disclosure_version: clean(input.sms_disclosure_version, 40) || DISCLOSURE_VERSION,
    page: clean(input.page, 200),
    user_agent: clean(req.headers.get('user-agent'), 300),
    ip_hash:
      ip && ip !== 'unknown' ? createHash('sha256').update(ip).digest('hex').slice(0, 32) : '',
  };

  try {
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

    if (!res.ok) {
      // Log the number, never the key. Somebody has to be able to add this
      // person by hand, so the identifier has to survive into the logs.
      console.error('[sms-consent] rpc rejected', { phone, detail: await res.text() });
      return NextResponse.json(
        {
          ok: false,
          error: `We could not complete the signup. Please call ${SITE.phone} and we will add you.`,
        },
        { status: 502 }
      );
    }
  } catch (err) {
    console.error('[sms-consent] rpc unreachable', { phone, err });
    return NextResponse.json(
      {
        ok: false,
        error: `We could not reach our system. Please call ${SITE.phone} and we will add you.`,
      },
      { status: 502 }
    );
  }

  return NextResponse.json({ ok: true });
}
