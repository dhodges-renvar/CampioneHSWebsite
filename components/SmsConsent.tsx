import Link from 'next/link';
import { CONSENT_DISCLOSURE } from '@/lib/sms';

/* ============================================================================
   THE SMS CONSENT CHECKBOX
   ----------------------------------------------------------------------------
   Used on the estimate form and on /sms-opt-in, so the wording a carrier
   reviews is the same wording in both places and there is one thing to change.

   Four rules this component exists to enforce, all of them A2P requirements:
     1. Unchecked by default — no defaultChecked, ever.
     2. Never `required` — consent cannot gate the form.
     3. The disclosure is visible next to the box, not behind a link.
     4. Privacy and Terms are reachable from beside the box.

   A phone number alone is not consent. This box is the only thing on the site
   that grants it.
   ========================================================================== */

export default function SmsConsent({
  name = 'sms_consent',
  id = 'sms_consent',
}: {
  name?: string;
  id?: string;
}) {
  return (
    <div className="consent">
      <input className="consent__box" type="checkbox" id={id} name={name} value="yes" />
      <label className="consent__text" htmlFor={id}>
        {CONSENT_DISCLOSURE}{' '}
        <span className="consent__links">
          See our{' '}
          <Link href="/privacy" prefetch={false}>
            Privacy Policy
          </Link>{' '}
          and{' '}
          <Link href="/terms" prefetch={false}>
            Terms and Conditions
          </Link>
          .
        </span>
      </label>
    </div>
  );
}
