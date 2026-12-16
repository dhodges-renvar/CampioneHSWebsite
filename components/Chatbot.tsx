'use client';

import Script from 'next/script';

/* ============================================================================
   CONVERSATIONAL AI CHAT WIDGET
   ----------------------------------------------------------------------------
   Loads the HighLevel chat widget site-wide. Renders nothing at all until
   NEXT_PUBLIC_CHAT_WIDGET_SRC is set, so the site ships and runs normally with
   no widget and no console noise.

   NEXT_PUBLIC_ IS CORRECT HERE, and it is the one exception on this site. A
   widget loader URL and location id are served to every visitor by definition —
   they are public, not secret. This is not the Supabase service role key, which
   is server-only and must never carry that prefix. Do not follow this pattern
   for anything else.

   WHAT THIS DELIBERATELY DOES NOT DO:
     - It does not touch the estimate form. The form posts to /api/lead exactly
       as before.
     - It does not enroll anybody in SMS. Talking to the assistant is not
       consent; consent comes from the checkbox or /sms-opt-in and nowhere else.
       If the widget is later configured to collect a phone number, that number
       must NOT be treated as an opt-in.
     - It does not add a second messaging widget. One conversational widget on
       the site, which is also a carrier expectation.

   POSITIONING. The mobile call bar is fixed to the bottom of the viewport at
   72px. Without the offset in globals.css the chat bubble lands on top of it
   and covers "Call now", which is the single most valuable control on the
   site for a contractor. See `--chat-offset` there.
   ========================================================================== */

export default function Chatbot() {
  const src = process.env.NEXT_PUBLIC_CHAT_WIDGET_SRC;
  if (!src) return null;

  const locationId = process.env.NEXT_PUBLIC_CHAT_WIDGET_LOCATION_ID;

  return (
    <Script
      id="chat-widget"
      src={src}
      strategy="lazyOnload"
      {...(locationId ? { 'data-resources-url': src, 'data-widget-id': locationId } : {})}
    />
  );
}
