-- ============================================================================
-- CAMPIONE — SMS CONSENT RECORDING FROM THE WEBSITE
--
-- Run AFTER campione_website_leads.sql. Safe to re-run.
--
-- What this does: gives the website one server-side RPC that records an SMS
-- consent event in the private ventrivo_sync.sms_consent_events ledger, and
-- resolves or creates the contact it belongs to. The website calls it with the
-- service role from the server. The browser never touches it and the private
-- schema is never exposed.
--
-- It deliberately does NOT modify intake_web_lead. Lead submission and the
-- push notification keep working exactly as they do today, untouched.
-- ============================================================================


-- ============================================================================
-- STEP 0 — READ THIS FIRST. Confirm the column names.
-- ----------------------------------------------------------------------------
-- CONFIRMED against the live schema on 16 December 2026. Spec field ->
-- actual column:
--
--   contact identifier     -> contact_id          uuid         not null
--   normalized phone       -> phone_e164          text         not null
--   consent decision       -> decision            text         not null
--   consent source         -> source              text         not null
--   date and time          -> occurred_at         timestamptz  not null
--   disclosure version     -> disclosure_version  text         NULLABLE
--   evidence reference     -> evidence_ref        text         not null
--   messaging purpose      -> purpose             text         not null, default 'customer_care'
--
--   id                     -> bigint, not null, no default (identity)
--   recorded_at            -> timestamptz, not null, default now() — not set here
--
-- Two notes that shaped the code below:
--
--   occurred_at vs recorded_at. recorded_at defaults to now() and is when the
--   row was written. occurred_at is when the person actually consented, and it
--   is set explicitly. On a web submission they are the same instant, but for
--   verbal consent logged later from a call they are not, and the evidentiary
--   one is occurred_at. Never let them drift by leaving occurred_at to a
--   default.
--
--   evidence_ref is NOT NULL. There is no such thing as a consent event with
--   nothing behind it, which is the right call. The function below always
--   produces a non-empty value.
-- ============================================================================


-- ============================================================================
-- STEP 1 — fail loudly now rather than silently at 2am
-- ============================================================================
do $$
declare
  v_missing text;
  v_actual  text;
begin
  if to_regclass('ventrivo_sync.sms_consent_events') is null then
    raise exception
      'ventrivo_sync.sms_consent_events does not exist. Create the consent ledger before installing this.';
  end if;

  select string_agg(c.col, ', ')
    into v_missing
    from (values
            ('contact_id'), ('phone_e164'), ('decision'), ('source'),
            ('occurred_at'), ('disclosure_version'), ('evidence_ref'), ('purpose')
         ) as c(col)
   where not exists (
     select 1 from information_schema.columns
      where table_schema = 'ventrivo_sync'
        and table_name   = 'sms_consent_events'
        and column_name  = c.col
   );

  if v_missing is not null then
    select string_agg(column_name, ', ' order by ordinal_position)
      into v_actual
      from information_schema.columns
     where table_schema = 'ventrivo_sync' and table_name = 'sms_consent_events';

    raise exception
      E'Column mismatch in ventrivo_sync.sms_consent_events.\n'
      '  Missing: %\n'
      '  Actual columns: %\n'
      '  Fix the INSERT in step 2 of this file to match, then re-run.',
      v_missing, v_actual;
  end if;

  -- id is bigint, not null, with no default, which means it must be an
  -- identity column. If it is not, every insert here fails on a null id, so
  -- say so now rather than at the first real signup.
  if not exists (
    select 1 from information_schema.columns
     where table_schema = 'ventrivo_sync'
       and table_name   = 'sms_consent_events'
       and column_name  = 'id'
       and (is_identity = 'YES' or column_default is not null)
  ) then
    raise exception
      'ventrivo_sync.sms_consent_events.id has no identity and no default, so inserts will fail. Make it GENERATED ALWAYS AS IDENTITY.';
  end if;

  -- Surface any CHECK constraints so the allowed values for decision, source
  -- and purpose can be eyeballed against what this file writes:
  --   'granted' | 'web_inquiry_form' / 'web_sms_opt_in_page' | 'customer_care'
  for v_actual in
    select pg_get_constraintdef(c.oid)
      from pg_constraint c
      join pg_class t on t.oid = c.conrelid
      join pg_namespace n on n.oid = t.relnamespace
     where n.nspname = 'ventrivo_sync'
       and t.relname = 'sms_consent_events'
       and c.contype = 'c'
  loop
    raise notice 'CHECK constraint on sms_consent_events: %', v_actual;
  end loop;
end $$;


-- ============================================================================
-- STEP 2 — record a consent event
-- ----------------------------------------------------------------------------
-- GRANT ONLY. There is no revocation path from the website, on purpose: a web
-- form that could revoke by phone number alone would let anybody unsubscribe
-- anybody. Opt-out happens by STOP reply at the messaging platform, or by a
-- person asking us directly.
--
-- APPEND ONLY. Never updates a prior row. Current consent state for a number
-- is the most recent event for that number — see v_sms_consent_current below.
-- An overwritten consent history is worthless as evidence, which is the entire
-- reason for keeping one.
-- ============================================================================
create or replace function record_web_sms_consent(p jsonb)
returns bigint
language plpgsql
security definer
set search_path = public, ventrivo_sync
as $$
declare
  v_contact  uuid;
  v_event    bigint;   -- id is bigint, not uuid
  v_phone    text := nullif(btrim(p->>'phone'), '');          -- already E.164 from the server
  v_digits   text := nullif(regexp_replace(coalesce(p->>'phone',''), '[^0-9]', '', 'g'), '');
  v_first    text := nullif(btrim(p->>'first_name'), '');
  v_last     text := nullif(btrim(p->>'last_name'), '');
  v_email    text := nullif(btrim(p->>'email'), '');
  v_evidence text;
begin
  if v_phone is null or v_phone !~ '^\+1[0-9]{10}$' then
    raise exception 'record_web_sms_consent: phone must be E.164 (+1XXXXXXXXXX), got %', coalesce(v_phone, 'null');
  end if;

  -- Reuse an existing contact before creating one, on the same precedence the
  -- lead intake uses: email first, then phone digits. Keeps one person as one
  -- contact however they arrived.
  if v_email is not null then
    select id into v_contact from contacts
     where lower(email) = lower(v_email) order by created_at limit 1;
  end if;

  if v_contact is null and v_digits is not null then
    select id into v_contact from contacts
     where regexp_replace(coalesce(phone,''), '[^0-9]', '', 'g') = right(v_digits, 10)
     order by created_at limit 1;
  end if;

  if v_contact is null then
    insert into contacts (first_name, last_name, email, phone, notes)
    values (coalesce(v_first, 'SMS signup'), v_last, v_email, v_phone,
            'Created from website SMS opt-in')
    returning id into v_contact;
  else
    update contacts set
      first_name = coalesce(first_name, v_first),
      last_name  = coalesce(last_name,  v_last),
      email      = coalesce(email,      v_email),
      phone      = coalesce(phone,      v_phone),
      updated_at = now()
    where id = v_contact;
  end if;

  -- What we hand over if a message is ever challenged. Page, user agent and a
  -- hashed IP, carried from the server. Not personal data, but enough to tie
  -- the event to a specific submission.
  --
  -- evidence_ref is NOT NULL, and an empty string would satisfy the constraint
  -- while being worthless as evidence. The source is always prepended so the
  -- value is never empty even when every optional part is missing.
  v_evidence := concat_ws(' | ',
    coalesce(nullif(btrim(p->>'consent_source'), ''), 'web'),
    nullif(btrim(p->>'page'), ''),
    nullif(btrim(p->>'ip_hash'), ''),
    nullif(left(btrim(coalesce(p->>'user_agent', '')), 120), '')
  );

  insert into ventrivo_sync.sms_consent_events (
    contact_id,
    phone_e164,
    decision,
    source,
    occurred_at,
    disclosure_version,
    evidence_ref,
    purpose
  ) values (
    v_contact,
    v_phone,
    'granted',
    coalesce(nullif(btrim(p->>'consent_source'), ''), 'web_sms_opt_in_page'),
    now(),
    nullif(btrim(p->>'disclosure_version'), ''),
    v_evidence,
    coalesce(nullif(btrim(p->>'consent_purpose'), ''), 'customer_care')
  )
  returning id into v_event;

  return v_event;
end $$;

-- Service role only. Same posture as intake_web_lead.
revoke all on function record_web_sms_consent(jsonb) from public, anon, authenticated;


-- ============================================================================
-- STEP 3 — current consent state, one row per number
-- ----------------------------------------------------------------------------
-- THIS IS THE VIEW ANY OUTBOUND SEND MUST CHECK. Not the events table, and not
-- a flag cached on the contact. The most recent event wins.
-- ============================================================================
create or replace view v_sms_consent_current with (security_invoker = on) as
select distinct on (e.phone_e164)
       e.phone_e164,
       e.contact_id,
       e.decision,
       e.source,
       e.occurred_at,
       e.disclosure_version,
       e.purpose,
       (e.decision = 'granted') as may_text
  from ventrivo_sync.sms_consent_events e
 order by e.phone_e164, e.occurred_at desc, e.id desc;  -- id breaks same-instant ties


-- ============================================================================
-- STEP 4 — the send gate
-- ----------------------------------------------------------------------------
-- Call this immediately before sending any outbound SMS, and send nothing if
-- it returns false.
--
-- WHY THIS EXISTS. The two-way sync means a customer captured by the voice
-- assistant lands in the messaging platform as a contact with a valid mobile
-- number and no consent event beside it. Any workflow there that texts on an
-- event — appointment booked, estimate sent, stage changed — will text that
-- person, because the platform knows the number and does not know this ledger.
-- That is the mechanism behind most 10DLC suspensions and it is per-message
-- TCPA exposure. Gating at the platform depends on nobody ever building a
-- workflow that forgets the condition. Gating here does not.
-- ============================================================================
create or replace function may_text(p_phone text)
returns boolean
language sql
stable
security definer
set search_path = public, ventrivo_sync
as $$
  select coalesce(
    (select c.decision = 'granted'
       from v_sms_consent_current c
      where c.phone_e164 = p_phone),
    false   -- no record at all means no consent. Never default to true.
  )
$$;

revoke all on function may_text(text) from public, anon;
grant execute on function may_text(text) to authenticated;


-- ============================================================================
-- STEP 5 — audit trail, newest first
-- ============================================================================
create or replace view v_sms_consent_audit with (security_invoker = on) as
select e.occurred_at,
       e.recorded_at,
       e.phone_e164,
       e.decision,
       e.source,
       e.disclosure_version,
       e.purpose,
       e.evidence_ref,
       c.first_name || ' ' || coalesce(c.last_name, '') as customer,
       c.email
  from ventrivo_sync.sms_consent_events e
  left join contacts c on c.id = e.contact_id
 order by e.occurred_at desc;


-- ============================================================================
-- VERIFY
-- ============================================================================
-- select * from v_sms_consent_audit limit 20;
-- select * from v_sms_consent_current limit 20;
-- select may_text('+14043414382');     -- false until a grant exists
