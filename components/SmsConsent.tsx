import Link from 'next/link';
import { CONSENT_DISCLOSURE } from '@/lib/sms';

/* ============================================================================
   THE SMS CONSENT CHECKBOX
   ----------------------------------------------------------------------------
   Used on the estimate form and on /sms-opt-in, so the wording a carrier
   reviews is identical in both places and there is one thing to change.

   WHAT AN AUTOMATED A2P SCAN NEEDS, and why this markup is shaped this way:

     - The disclosure is ONE continuous text node inside a standard
       <label for="..."> bound to the checkbox by id. A scanner that reads
       rendered HTML will not reassemble a disclosure broken across elements,
       and will not credit text that is merely near the checkbox rather than
       labelling it.
     - It is server-rendered, always present, and never behind a tooltip, an
       accordion, a "read more", or anything else requiring interaction. If a
       human has to click to see it, a scanner never sees it at all.
     - The five things the scan looks for — legal business name, message type,
       frequency, rates, opt-out/help — all live inside CONSENT_DISCLOSURE in
       lib/sms.ts. Do not move any of them out here for layout reasons.

   AND WHAT THE RULES REQUIRE, independent of any scanner:
     - Unchecked by default. No defaultChecked, ever.
     - Never `required`. Consent cannot gate the form.
     - Privacy and Terms reachable from beside the box.

   The policy links sit OUTSIDE the label on purpose. Nested inside it, a
   click on "Privacy Policy" also toggles the checkbox — so a person reading
   the terms silently opts themselves in, or back out, on the way. They stay
   directly beneath the disclosure and remain plainly visible.

   A phone number alone is not consent. This box is the only thing on the
   site that grants it.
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
        {CONSENT_DISCLOSURE}
      </label>
      <p className="consent__links">
        See our{' '}
        <Link href="/privacy" prefetch={false}>
          Privacy Policy
        </Link>{' '}
        and{' '}
        <Link href="/terms" prefetch={false}>
          Terms and Conditions
        </Link>
        .
      </p>
    </div>
  );
}
