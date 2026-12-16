import type { Metadata } from 'next';
import Link from 'next/link';
import Hero from '@/components/Hero';
import Crumbs from '@/components/Crumbs';
import JsonLd from '@/components/JsonLd';
import SmsOptInForm from '@/components/SmsOptInForm';
import { IconCheck } from '@/components/Icons';
import { SITE } from '@/lib/site';
import { SMS_PROGRAM } from '@/lib/sms';
import { graph, breadcrumbs, webPage } from '@/lib/schema';

export const metadata: Metadata = {
  title: `Text Message Signup | ${SITE.name}`,
  description: `Sign up to receive text messages from ${SITE.name} about your project inquiry, estimate appointments, scheduling and related service updates.`,
  alternates: { canonical: '/sms-opt-in' },
  // Useful to customers and to carrier reviewers, not a page we want ranking
  // against the service pages.
  robots: { index: false, follow: true },
};

export default function SmsOptInPage() {
  return (
    <>
      <Hero
        imageKey="sms-opt-in"
        kicker="Text messages"
        title="Stay Connected With Campione Home Services"
        lead="Sign up to receive text messages regarding your project inquiries, estimate appointments, scheduling and related service updates."
        align="center"
      />

      <Crumbs items={[{ label: 'Text message signup' }]} />

      <section className="section">
        <div className="wrap wrap--narrow stack-lg">
          <div className="stack">
            <p>
              If you called us and would like updates by text, sign up here. If you have already
              ticked the text message box on our estimate form, you are set and do not need to do
              this again.
            </p>
          </div>

          <SmsOptInForm />

          <div className="stack">
            <h2>What you are signing up for</h2>
            <p>
              <b>Program:</b> {SMS_PROGRAM.name}
            </p>
            <p>{SMS_PROGRAM.description}</p>
            <ul className="ticks ticks--yes">
              <li>
                <IconCheck />
                <span>{SMS_PROGRAM.eligibility}</span>
              </li>
              <li>
                <IconCheck />
                <span>{SMS_PROGRAM.frequency}</span>
              </li>
              <li>
                <IconCheck />
                <span>{SMS_PROGRAM.rates}</span>
              </li>
              <li>
                <IconCheck />
                <span>
                  <b>{SMS_PROGRAM.optOut}</b> You can do this at any time, and we will send one
                  confirmation and nothing after it.
                </span>
              </li>
              <li>
                <IconCheck />
                <span>{SMS_PROGRAM.help}</span>
              </li>
              <li>
                <IconCheck />
                <span>{SMS_PROGRAM.carrierDisclaimer}</span>
              </li>
              <li>
                <IconCheck />
                <span>{SMS_PROGRAM.voluntary}</span>
              </li>
            </ul>
            <p className="muted">{SMS_PROGRAM.mobileDataClause}</p>
            <p>
              Full details are in our{' '}
              <Link href="/terms" style={{ textDecoration: 'underline' }}>
                Terms and Conditions
              </Link>{' '}
              and{' '}
              <Link href="/privacy" style={{ textDecoration: 'underline' }}>
                Privacy Policy
              </Link>
              . Questions? Call{' '}
              <a href={SITE.phoneHref} style={{ fontWeight: 700 }}>
                {SITE.phone}
              </a>{' '}
              or email{' '}
              <a href={`mailto:${SITE.email}`}>{SITE.email}</a>.
            </p>
          </div>
        </div>
      </section>

      <JsonLd
        data={graph([
          webPage({
            path: '/sms-opt-in',
            name: `Text Message Signup | ${SITE.name}`,
            description: `Sign up to receive text messages from ${SITE.name} about your project inquiry, estimate appointments, scheduling and related service updates.`,
          }),
          breadcrumbs([{ name: 'Text message signup', path: '/sms-opt-in' }]),
        ])}
      />
    </>
  );
}
