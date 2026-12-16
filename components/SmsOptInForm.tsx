'use client';

import { useEffect, useRef, useState } from 'react';
import { SITE } from '@/lib/site';
import { DISCLOSURE_VERSION } from '@/lib/sms';
import { IconCheck } from './Icons';
import SmsConsent from './SmsConsent';

/* ============================================================================
   SMS ENROLLMENT FORM  —  /sms-opt-in
   ----------------------------------------------------------------------------
   For customers who reached us by phone and never had a chance to opt in.

   The box is unchecked here too. On this page checking it is the point, so an
   unchecked submit is refused — but it is refused with a message, not by
   pre-ticking it or by marking the input `required`. Consent has to be an act
   the person takes, and a browser-enforced `required` on a consent box reads
   to a reviewer like a forced opt-in.

   This page never writes a revocation. Somebody arriving here and submitting
   without ticking has simply not granted consent today.
   ========================================================================== */

export default function SmsOptInForm() {
  const [state, setState] = useState<'idle' | 'sending' | 'done' | 'error'>('idle');
  const [error, setError] = useState('');
  const t0 = useRef(0);

  useEffect(() => {
    t0.current = Date.now();
  }, []);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (state === 'sending') return;

    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form).entries());

    if (data.sms_consent !== 'yes') {
      setError(
        'Please tick the box to confirm you agree to receive text messages. ' +
          'We cannot sign you up without it.'
      );
      setState('error');
      return;
    }

    setState('sending');
    setError('');

    try {
      const res = await fetch('/api/sms-consent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...data,
          sms_disclosure_version: DISCLOSURE_VERSION,
          t0: t0.current,
          page: typeof window !== 'undefined' ? window.location.pathname : '',
        }),
      });
      const json = await res.json().catch(() => ({ ok: false }));
      if (!res.ok || !json.ok) {
        setError(json.error || `Something went wrong. Please call us at ${SITE.phone}.`);
        setState('error');
        return;
      }
      setState('done');
    } catch {
      setError(`We could not reach the server. Please call us at ${SITE.phone}.`);
      setState('error');
    }
  }

  if (state === 'done') {
    return (
      <div className="card card--accent-top" role="status" style={{ gap: '1rem' }}>
        <div className="card__icon">
          <IconCheck />
        </div>
        <h3>You are signed up.</h3>
        <p>
          We will text you about your project inquiry, estimate appointments, scheduling and
          related service updates — nothing else.
        </p>
        <p>
          You can stop at any time by replying <b>STOP</b> to any message from us, or reply{' '}
          <b>HELP</b> if you need a hand. Message frequency varies, and message and data rates may
          apply.
        </p>
        <p>
          Need something now?{' '}
          <a href={SITE.phoneHref} style={{ fontWeight: 700, textDecoration: 'underline' }}>
            {SITE.phone}
          </a>
        </p>
      </div>
    );
  }

  return (
    <form className="form" onSubmit={onSubmit} noValidate>
      <div aria-live="polite">
        {state === 'error' && <div className="form__status form__status--err">{error}</div>}
      </div>

      <div className="field--2">
        <div className="field">
          <label htmlFor="first_name">First name *</label>
          <input id="first_name" name="first_name" required autoComplete="given-name" />
        </div>
        <div className="field">
          <label htmlFor="last_name">Last name</label>
          <input id="last_name" name="last_name" autoComplete="family-name" />
        </div>
      </div>

      <div className="field">
        <label htmlFor="phone">Mobile number *</label>
        <input
          id="phone"
          name="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder="(404) 555-0123"
          required
        />
        <span className="hint">
          A mobile number that can receive text messages. We will not call this number more than we
          already would.
        </span>
      </div>

      <SmsConsent />

      {/* honeypot — hidden from people, irresistible to bots */}
      <div aria-hidden style={{ position: 'absolute', left: '-9999px', opacity: 0 }}>
        <label htmlFor="company_website">Website</label>
        <input id="company_website" name="company_website" tabIndex={-1} autoComplete="off" />
      </div>

      <button className="btn btn--accent btn--block" type="submit" disabled={state === 'sending'}>
        {state === 'sending' ? 'Signing you up…' : 'Sign up for text updates'}
      </button>

      <p className="form__note">
        This signs you up for text messages only. It is not a request for an estimate — if that is
        what you are after,{' '}
        <a href="/contact" style={{ fontWeight: 700, textDecoration: 'underline' }}>
          use the estimate form
        </a>{' '}
        or call{' '}
        <a href={SITE.phoneHref} style={{ fontWeight: 700, textDecoration: 'underline' }}>
          {SITE.phone}
        </a>
        .
      </p>
    </form>
  );
}
