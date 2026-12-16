'use client';

import Script from 'next/script';

/* ============================================================================
   CONVERSATIONAL AI CHAT WIDGET  (HighLevel / LeadConnector — "Jessica")
   ----------------------------------------------------------------------------
   Reproduces the vendor's installation snippet:

     <script
       src="https://widgets.leadconnectorhq.com/loader.js"
       data-resources-url="https://widgets.leadconnectorhq.com/chat-widget/loader.js"
       data-widget-id="..."></script>

   All three are separate values. The loader and the resources URL are
   DIFFERENT files — pointing data-resources-url at the loader leaves the
   bubble permanently stuck on its loading state, so they get their own
   variables rather than being derived from one another.

   LOADS ONCE, SITE-WIDE. Mounted in app/layout.tsx, which does not remount
   between client-side navigations, and next/script dedupes on `id`. One
   instance for the life of the tab, on every page, and never a second widget.

   NEXT_PUBLIC_ IS CORRECT HERE, and these are the only such values on this
   site. A widget loader URL and widget id are served to every visitor in the
   page source by definition — they are public, not secret. The Supabase
   service role key is secret and must never carry this prefix. Do not copy
   this pattern for anything else.

   WHAT THIS DELIBERATELY DOES NOT DO:
     - It does not touch the estimate form. That still posts to /api/lead.
     - It does not enroll anybody in SMS. Talking to the assistant is not
       consent; consent comes from the checkbox or /sms-opt-in and nowhere
       else. If the widget is later configured to collect a phone number, that
       number must NOT be treated as an opt-in.
     - It does not add a second messaging widget, which is also what carriers
       expect to see during A2P review.

   POSITIONING. The mobile call bar is fixed to the bottom at 72px. Without the
   offset in globals.css the bubble lands on top of it and covers "Call now",
   the single most valuable control on the site for a contractor. See
   `--chat-offset` and the widget selector block there.
   ========================================================================== */

export default function Chatbot() {
  const src = process.env.NEXT_PUBLIC_CHAT_WIDGET_SRC;
  const resourcesUrl = process.env.NEXT_PUBLIC_CHAT_WIDGET_RESOURCES_URL;
  const widgetId = process.env.NEXT_PUBLIC_CHAT_WIDGET_ID;

  // All three or nothing. A partial config is worse than no widget: the
  // loader runs, finds no widget id, and either does nothing or leaves a dead
  // bubble sitting on the page. Fail silent and whole instead.
  if (!src || !resourcesUrl || !widgetId) return null;

  return (
    <Script
      id="chat-widget-loader"
      src={src}
      data-resources-url={resourcesUrl}
      data-widget-id={widgetId}
      strategy="lazyOnload"
    />
  );
}
