/* ============================================================================
   CONVERSATIONAL AI CHAT WIDGET  (HighLevel / LeadConnector — "Jessica")
   ----------------------------------------------------------------------------
   Reproduces the vendor's installation snippet as a real tag in the HTML:

     <script
       src="https://widgets.leadconnectorhq.com/loader.js"
       data-resources-url="https://widgets.leadconnectorhq.com/chat-widget/loader.js"
       data-widget-id="..."></script>

   WHY A PLAIN <script> AND NOT next/script.
   The first version of this used next/script with strategy="lazyOnload". The
   attributes were all correct and the tag appeared in the DOM, but the widget
   never rendered. Measured cause:

     strategy          readyState at execution   DOMContentLoaded already fired
     lazyOnload        complete                  YES  <- init never runs
     plain defer       interactive               no
     plain async       loading / interactive     no

   next/script injects the tag client-side after hydration; lazyOnload waits
   for browser idle after the load event. A loader written for a parser-
   inserted tag — which is what the vendor ships — binds its init to
   DOMContentLoaded. By the time lazyOnload fires, that event is long gone, so
   the listener is registered against an event that will never come again and
   the bubble never mounts. Neither lazyOnload nor afterInteractive puts
   anything in the server-rendered HTML at all.

   WHY defer RATHER THAN async. The vendor's own snippet is parser-blocking,
   which guarantees it runs before DOMContentLoaded but stalls rendering.
   `defer` keeps that guarantee — the spec requires deferred scripts to run
   before DOMContentLoaded — without blocking the parser. `async` happens to
   work today but is a race: it executes whenever it finishes downloading,
   which on a slower connection or a heavier page can land after
   DOMContentLoaded and reintroduce exactly this bug. defer cannot lose that
   race.

   This is a Server Component on purpose. It renders into the HTML the browser
   parses, which is the whole point.

   LOADS ONCE, SITE-WIDE. Rendered by app/layout.tsx, which is server-rendered
   once per document and does not re-render on client-side navigation.

   NEXT_PUBLIC_ IS CORRECT HERE, and these are the only such values on this
   site. A widget loader URL and widget id are served to every visitor in the
   page source by definition — they are public, not secret. The Supabase
   service role key is secret and must never carry this prefix.

   WHAT THIS DELIBERATELY DOES NOT DO:
     - It does not touch the estimate form, which still posts to /api/lead.
     - It does not enroll anybody in SMS. Talking to the assistant is not
       consent; consent comes from the checkbox or /sms-opt-in and nowhere
       else. If the widget is later configured to collect a phone number, that
       number must NOT be treated as an opt-in.
     - It does not add a second messaging widget, which is also what carriers
       expect to see during A2P review.
   ========================================================================== */

export default function Chatbot() {
  const src = process.env.NEXT_PUBLIC_CHAT_WIDGET_SRC;
  const resourcesUrl = process.env.NEXT_PUBLIC_CHAT_WIDGET_RESOURCES_URL;
  const widgetId = process.env.NEXT_PUBLIC_CHAT_WIDGET_ID;

  // All three or nothing. A partial config is worse than no widget: the
  // loader runs, finds no widget to load, and may leave a dead bubble.
  //
  // But do not fail SILENTLY. NEXT_PUBLIC_ values are inlined at build time,
  // so a variable that is missing, misspelled, or not ticked for Production
  // when the build runs produces a page with no widget, no error and no
  // trace — indistinguishable from the code not being deployed at all. That
  // ambiguity cost a long afternoon once. The marker below turns it into a
  // one-second answer: view source and search for chat-widget-config.
  const missing = [
    !src && 'NEXT_PUBLIC_CHAT_WIDGET_SRC',
    !resourcesUrl && 'NEXT_PUBLIC_CHAT_WIDGET_RESOURCES_URL',
    !widgetId && 'NEXT_PUBLIC_CHAT_WIDGET_ID',
  ].filter(Boolean);

  if (missing.length) {
    // Renders nothing a visitor can see. Only the markup carries it.
    return (
      <div
        hidden
        data-chat-widget-config="not-rendered"
        data-chat-widget-missing={missing.join(' ')}
      />
    );
  }

  return (
    <script
      id="chat-widget-loader"
      src={src}
      data-resources-url={resourcesUrl}
      data-widget-id={widgetId}
      defer
    />
  );
}
