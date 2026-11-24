-- Live notifications (D-038). Database triggers decide who hears about each status change,
-- so every path (any RPC, any screen) notifies the same way.
--
--   notifications        one row per staff member (recipient_user) or foreman phone
--                        (recipient_phone, push only). Staff read their own via RLS and get
--                        them live through Supabase Realtime.
--   public_site_events   status changes of no-login site requests, readable by anyone (the
--                        same facts the public tracker already shows; no phones, no prices).
--                        Foreman pages listen per project and toast their own request numbers.
--   push_subscriptions   browser push endpoints; sent by the server (service role) after writes.
--
-- Who hears what ("only what concerns them"; the person acting is never notified):
--   CEO          new/resent requests, prices to approve, estimates submitted, cancellations of
--                requests waiting for them
--   Site eng.    foreman requests on their site (FYI), approvals/returns of their requests,
--                payments (delivery coming), cancelled orders
--   Requester    approved / returned / delivered / completed (engineer by account, foreman by phone)
--   Purchaser    request approved (order it), price approved/returned, deliveries, closed requests
--   Estimate eng. estimate approved / returned

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_user uuid references public.profiles(id),
  recipient_phone text,
  project_id uuid references public.projects(id),
  request_id uuid,
  kind text not null,
  tone text not null default 'info',
  title text not null,
  body text,
  href text,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  pushed_at timestamptz,
  constraint notifications_has_recipient check (recipient_user is not null or recipient_phone is not null)
);
create index notifications_user_idx on public.notifications (recipient_user, created_at desc);
create index notifications_unpushed_idx on public.notifications (created_at) where pushed_at is null;

create table public.public_site_events (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id),
  request_id uuid not null,
  request_no bigint not null,
  kind text not null,
  tone text not null default 'info',
  title text not null,
  body text,
  created_at timestamptz not null default now()
);
create index public_site_events_project_idx on public.public_site_events (project_id, created_at desc);

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  endpoint text not null unique check (char_length(endpoint) between 10 and 1000),
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100),
  user_id uuid references public.profiles(id),
  phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint push_subscriptions_owner check (user_id is not null or phone is not null)
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id);
create index push_subscriptions_phone_idx on public.push_subscriptions (phone);

alter table public.notifications enable row level security;
alter table public.public_site_events enable row level security;
alter table public.push_subscriptions enable row level security;

create policy "own notifications" on public.notifications
  for select to authenticated using (recipient_user = auth.uid());
create policy "site events are public" on public.public_site_events
  for select to anon, authenticated using (true);
create policy "own push subscriptions" on public.push_subscriptions
  for select to authenticated using (user_id = auth.uid());

revoke all on public.notifications, public.public_site_events, public.push_subscriptions from anon, authenticated;
grant select on public.notifications, public.push_subscriptions to authenticated;
grant select on public.public_site_events to anon, authenticated;

-- Live delivery over Supabase Realtime (RLS applies to each listener).
alter publication supabase_realtime add table public.notifications, public.public_site_events;

-- Helpers ------------------------------------------------------------------------------

create or replace function public.qty_text(p_quantity numeric, p_unit text)
returns text language sql immutable as $$
  select trim(trailing '.' from trim(trailing '0' from to_char(p_quantity, 'FM999999999990.99'))) || ' ' || p_unit
$$;

create or replace function public.notify_user(
  p_user uuid, p_project uuid, p_request uuid, p_kind text, p_tone text, p_title text, p_body text, p_href text
) returns void language plpgsql security definer set search_path = public as $$
begin
  if p_user is null or p_user = auth.uid() then return; end if;
  if not exists (select 1 from public.profiles where id = p_user and is_active) then return; end if;
  insert into public.notifications (recipient_user, project_id, request_id, kind, tone, title, body, href)
  values (p_user, p_project, p_request, p_kind, p_tone, left(p_title, 200), left(p_body, 500), p_href);
end $$;

create or replace function public.notify_ceos(
  p_project uuid, p_request uuid, p_kind text, p_tone text, p_title text, p_body text, p_href text
) returns void language plpgsql security definer set search_path = public as $$
declare ceo uuid;
begin
  for ceo in select id from public.profiles where role = 'ceo' and is_active loop
    perform public.notify_user(ceo, p_project, p_request, p_kind, p_tone, p_title, p_body, p_href);
  end loop;
end $$;

-- Site (no-login) request: public event for live trackers, plus a phone push for the foreman.
create or replace function public.notify_site(
  p_request public.purchase_requests, p_kind text, p_tone text, p_title text, p_body text, p_push boolean
) returns void language plpgsql security definer set search_path = public as $$
begin
  if p_request.source <> 'site' then return; end if;
  insert into public.public_site_events (project_id, request_id, request_no, kind, tone, title, body)
  values (p_request.project_id, p_request.id, p_request.request_no, p_kind, p_tone, left(p_title, 200), left(p_body, 500));
  if p_push and p_request.requester_phone is not null then
    insert into public.notifications (recipient_phone, project_id, request_id, kind, tone, title, body, href)
    values (p_request.requester_phone, p_request.project_id, p_request.id, p_kind, p_tone, left(p_title, 200), left(p_body, 500),
      '/request?project=' || p_request.project_id || '&tab=status');
  end if;
end $$;

-- Who asked: engineer account, or nobody (site requests reach the foreman via notify_site).
create or replace function public.notify_requester(
  p_request public.purchase_requests, p_kind text, p_tone text, p_title text, p_body text
) returns void language plpgsql security definer set search_path = public as $$
begin
  if p_request.source = 'site' then
    perform public.notify_site(p_request, p_kind, p_tone, p_title, p_body, true);
  else
    perform public.notify_user(p_request.requested_by, p_request.project_id, p_request.id, p_kind, p_tone, p_title, p_body,
      '/projects/' || p_request.project_id || '?tab=purchases');
  end if;
end $$;

-- Triggers -----------------------------------------------------------------------------

create or replace function public.on_purchase_request_change()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  proj public.projects;
  who text;
  what text;
  head text;
  purchases text;
begin
  if tg_op = 'UPDATE' and new.status = old.status then return new; end if;
  select * into proj from public.projects where id = new.project_id;
  who := coalesce(new.requester_name || ' (site)', (select full_name from public.profiles where id = new.requested_by), 'Engineer');
  what := new.item_name || ' · ' || public.qty_text(new.quantity, new.unit);
  head := '#' || new.request_no || ' ' || what;
  purchases := '/projects/' || new.project_id || '?tab=purchases';

  if new.status = 'submitted' then
    perform public.notify_ceos(new.project_id, new.id, 'request_submitted', 'warning',
      case when tg_op = 'INSERT' then 'New purchase request' else 'Request resent' end,
      head || ' · ' || who || ' · ' || proj.name, '/dashboard');
    if new.source = 'site' then
      perform public.notify_user(proj.site_engineer_id, new.project_id, new.id, 'site_request', 'info',
        'Foreman request sent to the CEO', head || ' · ' || who, purchases);
      perform public.notify_site(new, 'submitted', 'warning', 'Sent to the CEO', head, false);
    end if;
  elsif new.status = 'approved' then
    perform public.notify_requester(new, 'request_approved', 'success', 'Request approved', head || ' · ' || proj.name);
    perform public.notify_user(new.purchaser_id, new.project_id, new.id, 'to_order', 'warning',
      'Approved — ready to order', head || ' · ' || proj.name, '/purchasing');
    if new.source = 'site' then
      perform public.notify_user(proj.site_engineer_id, new.project_id, new.id, 'request_approved', 'success',
        'Foreman request approved', head || ' · ' || who, purchases);
    end if;
  elsif new.status = 'returned' and new.return_reason is not null then
    perform public.notify_requester(new, 'request_returned', 'danger', 'Returned by the CEO — fix it',
      head || ' · ' || new.return_reason);
    if new.source = 'site' then
      perform public.notify_user(proj.site_engineer_id, new.project_id, new.id, 'request_returned', 'danger',
        'Foreman request returned', head || ' · ' || new.return_reason, purchases);
    end if;
  elsif new.status = 'cancelled' then
    if tg_op = 'UPDATE' and old.status = 'submitted' then
      perform public.notify_ceos(new.project_id, new.id, 'request_cancelled', 'muted', 'Request cancelled',
        head || ' · ' || coalesce(new.cancel_reason, ''), '/dashboard');
    end if;
    if tg_op = 'UPDATE' and old.status = 'approved' then
      perform public.notify_user(new.purchaser_id, new.project_id, new.id, 'request_cancelled', 'muted', 'Request cancelled',
        head || ' · ' || coalesce(new.cancel_reason, ''), '/purchasing');
    end if;
    perform public.notify_requester(new, 'request_cancelled', 'muted', 'Request cancelled', head || ' · ' || coalesce(new.cancel_reason, ''));
  elsif new.status = 'completed' then
    perform public.notify_requester(new, 'request_completed', 'success', 'All delivered', head || ' · ' || proj.name);
  elsif new.status = 'closed' then
    perform public.notify_user(new.purchaser_id, new.project_id, new.id, 'request_closed', 'muted',
      'Request closed — rest not needed', head || ' · ' || coalesce(new.close_reason, ''), '/purchasing');
    perform public.notify_site(new, 'request_closed', 'muted', 'Closed — rest not needed', head, true);
  end if;
  return new;
end $$;

create trigger purchase_requests_notify after insert or update of status on public.purchase_requests
  for each row execute function public.on_purchase_request_change();

create or replace function public.on_purchase_order_change()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  req public.purchase_requests;
  proj public.projects;
  head text;
  purchases text;
begin
  if tg_op = 'UPDATE' and new.status = old.status then return new; end if;
  select * into req from public.purchase_requests where id = new.request_id;
  select * into proj from public.projects where id = new.project_id;
  head := '#' || req.request_no || ' ' || req.item_name || ' · ' || public.qty_text(new.quantity, req.unit);
  purchases := '/projects/' || new.project_id || '?tab=purchases';

  if new.status = 'price_pending' then
    perform public.notify_ceos(new.project_id, req.id, 'price_pending', 'warning', 'Price needs approval',
      head || ' · ₱' || to_char(new.total_price, 'FM999,999,999,990.00') || ' · ' || new.supplier_name || ' · ' || proj.name, '/dashboard');
  elsif new.status = 'ready_to_pay' and tg_op = 'UPDATE' and old.status = 'price_pending' then
    perform public.notify_user(new.purchaser_id, new.project_id, req.id, 'price_approved', 'success', 'Price approved — pay now',
      head || ' · ' || proj.name, '/purchasing');
  elsif new.status = 'price_returned' then
    perform public.notify_user(new.purchaser_id, new.project_id, req.id, 'price_returned', 'danger', 'Price returned by the CEO',
      head || ' · ' || coalesce(new.return_reason, ''), '/purchasing');
  elsif new.status = 'paid' then
    perform public.notify_user(proj.site_engineer_id, new.project_id, req.id, 'paid', 'info', 'Paid — delivery coming',
      head || ' · record it when it arrives', purchases);
    if req.source = 'engineer' and req.requested_by is distinct from proj.site_engineer_id then
      perform public.notify_requester(req, 'paid', 'info', 'Paid — delivery coming', head);
    end if;
    perform public.notify_site(req, 'paid', 'info', 'Paid — on the way', head, true);
  elsif new.status = 'cancelled' and tg_op = 'UPDATE' then
    perform public.notify_user(proj.site_engineer_id, new.project_id, req.id, 'order_cancelled', 'muted', 'Order cancelled',
      head || ' · ' || coalesce(new.cancel_reason, ''), purchases);
    perform public.notify_site(req, 'order_cancelled', 'muted', 'Order cancelled', head, true);
  end if;
  return new;
end $$;

create trigger purchase_orders_notify after insert or update of status on public.purchase_orders
  for each row execute function public.on_purchase_order_change();

create or replace function public.on_purchase_delivery()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  ord public.purchase_orders;
  req public.purchase_requests;
  head text;
begin
  select * into ord from public.purchase_orders where id = new.order_id;
  select * into req from public.purchase_requests where id = ord.request_id;
  head := '#' || req.request_no || ' ' || req.item_name || ' · ' || public.qty_text(new.quantity, req.unit) || ' arrived';
  perform public.notify_user(ord.purchaser_id, new.project_id, req.id, 'delivered', 'success', 'Delivery recorded', head, '/purchasing');
  if req.source = 'engineer' then
    perform public.notify_requester(req, 'delivered', 'success', 'Delivery recorded', head);
  else
    perform public.notify_site(req, 'delivered', 'success', 'Delivered to site', head, true);
  end if;
  return new;
end $$;

create trigger purchase_deliveries_notify after insert on public.purchase_deliveries
  for each row execute function public.on_purchase_delivery();

create or replace function public.on_estimate_change()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  proj public.projects;
  href text;
begin
  if new.status = old.status then return new; end if;
  select * into proj from public.projects where id = new.project_id;
  href := '/projects/' || new.project_id || '?tab=estimate';
  if new.status = 'submitted' then
    perform public.notify_ceos(new.project_id, null, 'estimate_submitted', 'warning', 'Estimate submitted',
      proj.name || ' · ₱' || to_char(new.total, 'FM999,999,999,990.00'), href);
  elsif new.status = 'approved' then
    perform public.notify_user(new.created_by, new.project_id, null, 'estimate_approved', 'success', 'Estimate approved', proj.name, href);
  elsif new.status = 'returned' then
    perform public.notify_user(new.created_by, new.project_id, null, 'estimate_returned', 'danger', 'Estimate returned — fix it',
      proj.name || ' · ' || coalesce(new.return_reason, ''), href);
  end if;
  return new;
end $$;

create trigger estimates_notify after update of status on public.estimates
  for each row execute function public.on_estimate_change();

-- Reader actions -------------------------------------------------------------------------

-- Marks the caller's notifications read (all when p_ids is null).
create or replace function public.mark_notifications_read(p_ids uuid[])
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'You are not signed in.' using errcode = '28000'; end if;
  update public.notifications set read_at = now()
  where recipient_user = auth.uid() and read_at is null and (p_ids is null or id = any(p_ids));
end $$;

-- Browser push subscriptions -------------------------------------------------------------

create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_phone text)
returns void language plpgsql security definer set search_path = public as $$
declare
  phone text := nullif(regexp_replace(coalesce(p_phone, ''), '[^0-9+]', '', 'g'), '');
begin
  if p_endpoint !~ '^https://' then raise exception 'Invalid push subscription.'; end if;
  if auth.uid() is null and (phone is null or phone !~ '^\+?[0-9]{7,15}$') then
    raise exception 'Add your phone number first.';
  end if;
  insert into public.push_subscriptions (endpoint, p256dh, auth, user_id, phone)
  values (p_endpoint, p_p256dh, p_auth, auth.uid(), case when auth.uid() is null then phone end)
  on conflict (endpoint) do update set
    p256dh = excluded.p256dh, auth = excluded.auth, user_id = excluded.user_id, phone = excluded.phone, updated_at = now();
end $$;

create or replace function public.delete_push_subscription(p_endpoint text)
returns void language sql security definer set search_path = public as $$
  delete from public.push_subscriptions where endpoint = p_endpoint
$$;

-- Server only (service role): take unsent notifications with their devices, mark them sent.
create or replace function public.claim_pending_pushes(p_limit integer default 100)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  result jsonb;
begin
  with batch as (
    select n.* from public.notifications n
    where n.pushed_at is null and n.created_at > now() - interval '30 minutes'
    order by n.created_at limit greatest(1, least(p_limit, 500))
    for update skip locked
  ), marked as (
    update public.notifications n set pushed_at = now() from batch where n.id = batch.id returning n.id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', b.id, 'title', b.title, 'body', b.body, 'href', b.href, 'tag', coalesce(b.request_id::text, b.id::text),
    'subs', coalesce((
      select jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth))
      from public.push_subscriptions s
      where (b.recipient_user is not null and s.user_id = b.recipient_user)
         or (b.recipient_phone is not null and s.phone = b.recipient_phone)
    ), '[]'::jsonb)
  )), '[]'::jsonb) into result
  from batch b where b.id in (select id from marked);
  return result;
end $$;

-- Privileges ---------------------------------------------------------------------------

revoke execute on function public.qty_text(numeric, text) from public, anon, authenticated;
revoke execute on function public.notify_user(uuid, uuid, uuid, text, text, text, text, text) from public, anon, authenticated;
revoke execute on function public.notify_ceos(uuid, uuid, text, text, text, text, text) from public, anon, authenticated;
revoke execute on function public.notify_site(public.purchase_requests, text, text, text, text, boolean) from public, anon, authenticated;
revoke execute on function public.notify_requester(public.purchase_requests, text, text, text, text) from public, anon, authenticated;
revoke execute on function public.on_purchase_request_change() from public, anon, authenticated;
revoke execute on function public.on_purchase_order_change() from public, anon, authenticated;
revoke execute on function public.on_purchase_delivery() from public, anon, authenticated;
revoke execute on function public.on_estimate_change() from public, anon, authenticated;
revoke execute on function public.mark_notifications_read(uuid[]) from public, anon;
revoke execute on function public.save_push_subscription(text, text, text, text) from public;
revoke execute on function public.delete_push_subscription(text) from public;
revoke execute on function public.claim_pending_pushes(integer) from public, anon, authenticated;

grant execute on function public.mark_notifications_read(uuid[]) to authenticated;
grant execute on function public.save_push_subscription(text, text, text, text) to anon, authenticated;
grant execute on function public.delete_push_subscription(text) to anon, authenticated;
grant execute on function public.claim_pending_pushes(integer) to service_role;
