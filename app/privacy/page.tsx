import type { Metadata } from 'next';
import Link from 'next/link';
import Hero from '@/components/Hero';
import Crumbs from '@/components/Crumbs';
import JsonLd from '@/components/JsonLd';
import { SITE } from '@/lib/site';
import { SMS_PROGRAM } from '@/lib/sms';
import { graph, breadcrumbs, webPage } from '@/lib/schema';

export const metadata: Metadata = {
  title: `Privacy Policy | ${SITE.name}`,
  description: `How ${SITE.name} handles the information you send through this website — what is collected, where it goes, how long it is kept, and how to have it deleted.`,
  alternates: { canonical: '/privacy' },
};

const UPDATED = 'December 15, 2026';

export default function PrivacyPage() {
  return (
    <>
      <Hero
        imageKey="privacy"
        kicker="Legal"
        title="Privacy Policy"
        lead="What we collect when you fill in the form, call us or use the chat, where it goes, and how to get it removed. Written to describe what actually happens, not to cover every eventuality in language nobody reads."
        align="center"
      />

      <Crumbs items={[{ label: 'Privacy Policy' }]} />

      <section className="section">
        <div className="wrap wrap--narrow stack-lg">
          <p className="muted">Last updated {UPDATED}</p>

          <div className="stack">
            <h2>The short version</h2>
            <p>
              We collect what you type into the estimate form, what you tell us on the phone or in
              the chat, and basic technical information every web server receives. We use it to
              quote your job and contact you about it. We do not sell it, rent it, or share it with
              anyone who is not helping us run the business. We only text you if you have ticked a
              box asking us to — giving us your phone number is not the same thing. If you want
              your information deleted, ask and we will delete it.
            </p>
          </div>

          <div className="stack">
            <h2>Who we are</h2>
            <p>
              {SITE.legal}, {SITE.street}, {SITE.city}, {SITE.state} {SITE.zip}. You can reach us
              at{' '}
              <a href={SITE.phoneHref}>{SITE.phone}</a> or{' '}
              <a href={`mailto:${SITE.email}`}>{SITE.email}</a>.
            </p>
          </div>

          <div className="stack">
            <h2>What we collect</h2>
            <p>
              <b>What you give us.</b> When you submit the estimate form we receive your name,
              phone number, email address, the property address, city and ZIP, which division and
              service you are asking about, whether you are a homeowner or a trade customer, and
              anything you write in the message field.
            </p>
            <p>
              <b>What you tell us on the phone.</b> Calls to our business line are answered by an
              automated voice assistant working on our behalf. It can answer questions about our
              services, take details about your project and book appointments. We collect what you
              give it — your name, contact details, the property address, a description of the work
              and any appointment you arrange. The assistant processes the audio of the call in
              order to understand and respond, and we keep a transcript or written summary in our
              records so whoever follows up can see what you have already said. Calls may also be
              recorded. Georgia law allows recording a conversation with the consent of one party.
              If you would rather speak to a person, or would rather not be recorded, say so and we
              will accommodate it.
            </p>
            <p>
              <b>What you tell the chat assistant.</b> The chat on this site is software, not a
              person. We keep the conversation so that whoever calls you back can read it. Using
              the chat does not sign you up for text messages.
            </p>
            <p>
              <b>What arrives automatically.</b> Which page you submitted from, your browser&rsquo;s
              user-agent string, and a one-way hash of your IP address. We store the hash rather
              than the address itself — it lets us recognize repeat submissions from the same
              source without keeping information we have no use for.
            </p>
            <p>
              <b>What we do not collect.</b> This site has no accounts, no logins, and no payment
              processing. We never ask for a card number, a bank account or a Social Security
              number through this website, and you should treat any message claiming otherwise as
              fraudulent.
            </p>
          </div>

          <div className="stack">
            <h2>Cookies and tracking</h2>
            <p>
              This site sets no advertising or tracking cookies. Page-view measurement is
              aggregate and cookieless, which means we can see that a page was viewed but cannot
              follow an individual person across the internet. There are no third-party
              advertising pixels on the site at the time of writing. If that changes — for example
              if we add conversion tracking for Google Ads — this page will be updated before it
              goes live.
            </p>
          </div>

          <div className="stack">
            <h2>Text messages</h2>
            <p>
              If you tick the box on our estimate form or sign up at{' '}
              <Link href="/sms-opt-in">our text message signup page</Link>, we use your mobile
              number to text you about your project inquiry, appointment scheduling, estimates and
              related service updates. Consent is always optional and is never a condition of
              buying anything from us.
            </p>
            <p>
              <b>Giving us your number is not consent to text you.</b> We treat that as a separate
              choice and record it separately. You can ask for a callback without agreeing to
              receive texts, and we do not infer consent from an existing customer relationship.
            </p>
            <p>{SMS_PROGRAM.mobileDataClause}</p>
            <p>
              Stop at any time by replying <b>STOP</b> to any message from us. Reply <b>HELP</b> for
              assistance, or call <a href={SITE.phoneHref}>{SITE.phone}</a>. Program details,
              including message frequency and rates, are in our{' '}
              <Link href="/terms">Terms and Conditions</Link>.
            </p>
            <p>
              We keep a dated record of when consent was given or withdrawn, the number it applied
              to, how it was collected and the exact wording you were shown at the time. We keep
              those records so we can show that any message we sent was authorized.
            </p>
          </div>

          <div className="stack">
            <h2>Where it goes</h2>
            <p>
              Form submissions are stored in our customer database, hosted by Supabase on servers
              in the United States, and a copy is emailed to our office through Resend so somebody
              sees it the same day. The website itself is hosted by Vercel. These three companies
              process the information on our behalf and under contract; they are not permitted to
              use it for their own purposes.
            </p>
            <p>
              <b>How your record moves between our systems.</b> However you reach us — the form
              here, the chat, or a call answered by our voice assistant — we build one customer
              record, so nothing is lost between channels and you are not asked the same questions
              twice. Your contact details, project description and appointment are synchronized
              between our own operations database and the communications platform our provider uses
              to answer calls and send messages. Your text messaging consent, or the absence of it,
              travels with that record, and we do not send service or marketing texts to anyone
              whose record does not carry consent, whichever system it came from.
            </p>
            <p>
              We do not sell personal information, and we do not share it with anyone else except
              where we are legally required to, or where a subcontractor needs the property address
              to do work you have hired us for.
            </p>
          </div>

          <div className="stack">
            <h2>Data Security</h2>
            <p>
              We protect the information you give us against unauthorized access, disclosure,
              alteration and destruction using a combination of administrative, technical and
              organizational safeguards. What follows describes what we actually do, not a
              statement of intent.
            </p>
            <p>
              <b>Technical safeguards.</b> This website is served only over an encrypted TLS
              connection, enforced for the site and its subdomains by a preloaded HTTP Strict
              Transport Security policy, so a browser will not connect to it unencrypted. Form
              submissions travel over that encrypted connection to a server-side endpoint; the
              credentials used to write to our database exist only on the server and are never
              included in anything sent to your browser. Our consent records live in a private
              database schema that is not publicly reachable and can only be written through a
              single controlled database function. Your IP address is never stored as given — it
              is converted to a one-way SHA-256 hash, which lets us spot abuse without retaining
              the address itself. The site sets browser protections against content-type
              guessing, framing by other sites, and referrer leakage, and denies camera,
              microphone and location access outright. Our website host and our database provider
              both encrypt stored data at rest and maintain their own security programs.
            </p>
            <p>
              <b>Administrative safeguards.</b> Access to customer records is limited to the
              people who need it to quote, schedule or perform your work. Subcontractors receive
              the property address and scheduling details for the job they are on, and your
              contact details only when they need to reach you. Our consent records are
              append-only — an entry is never edited or overwritten, so the history of what was
              agreed and when cannot be quietly rewritten.
            </p>
            <p>
              <b>Organizational safeguards.</b> We collect as little as we can get away with, and
              that is itself a security measure: this website has no accounts, no logins and no
              payment processing, so there are no passwords and no card numbers here to steal. We
              never ask for a Social Security number, a bank account or a card number through this
              website, by text message or through the chat assistant, and you should treat any
              message claiming otherwise as fraudulent. Our forms are rate limited and screened
              for automated submission.
            </p>
            <p>
              No method of transmission or storage is completely secure, and we do not claim
              otherwise. If we become aware of a breach affecting your personal information we
              will notify you as required by {SITE.stateFull} law.
            </p>
          </div>

          <div className="stack">
            <h2>How long we keep it</h2>
            <p>
              Estimate requests stay in our records for as long as we might reasonably need them —
              to honor a quote, to handle a warranty question, or to meet record-keeping
              obligations. In practice that means several years for work we performed, and a
              shorter period for inquiries that never became jobs. When you ask us to delete your
              information we will, except where we are required to keep a record of a completed
              transaction.
            </p>
          </div>

          <div className="stack">
            <h2>Your choices</h2>
            <p>
              Ask us for a copy of what we hold about you, ask us to correct it, or ask us to
              delete it. Email <a href={`mailto:${SITE.email}`}>{SITE.email}</a> or call{' '}
              <a href={SITE.phoneHref}>{SITE.phone}</a> and we will handle it. You do not need to
              give a reason, and asking will never affect how we treat you as a customer.
            </p>
            <p>
              If you have asked us to stop contacting you, we will stop. Reply STOP to any text
              message, or tell us on the phone.
            </p>
          </div>

          <div className="stack">
            <h2>Children</h2>
            <p>
              This site is intended for adults arranging work on a property. We do not knowingly
              collect information from children.
            </p>
          </div>

          <div className="stack">
            <h2>Changes</h2>
            <p>
              If we change how any of this works, we will change this page and update the date at
              the top. Material changes to how we use information already collected will not be
              applied retroactively without telling you.
            </p>
          </div>

          <div className="stack">
            <p className="muted">
              This page describes our actual practice in plain language. It is not legal advice,
              and it is not a substitute for a policy reviewed by an attorney if your
              circumstances require one. See also our <Link href="/terms">Terms of Use</Link>.
            </p>
          </div>
        </div>
      </section>

      <JsonLd
        data={graph([
          webPage({
            path: '/privacy',
            name: `Privacy Policy | ${SITE.name}`,
            description: `How ${SITE.name} handles information submitted through this website.`,
          }),
          breadcrumbs([{ name: 'Privacy Policy', path: '/privacy' }]),
        ])}
      />
    </>
  );
}
