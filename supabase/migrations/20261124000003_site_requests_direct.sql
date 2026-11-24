-- Foreman requests go straight to the CEO; public material plan and status tracker (D-035).
-- Supersedes the site-engineer intake of D-034 (20261124000002): those tables and
-- functions are dropped here. They only held unforwarded intake rows, never purchases.
--
-- Public /request page (no sign-in, open to anyone with the link):
--   public_request_projects()          active project names
--   public_site_snapshot(project)      material plan (quantities only, no prices) + every
--                                      request of the project with stage, deliveries, reasons
--   submit_site_purchase_request(...)  creates a normal purchase_request (source 'site'),
--                                      status submitted -> CEO queue; purchaser = the active purchaser
--   resubmit_site_purchase_request     returned site request -> submitted (anyone on the page)
--   cancel_site_purchase_request       site request submitted/returned, no orders -> cancelled
-- Everything after submission (CEO approval, orders, deliveries) is unchanged.

drop function if exists public.dismiss_site_request(uuid, integer, text);
drop function if exists public.dismiss_site_request_line(uuid, text);
drop function if exists public.forward_site_request_line(uuid, uuid, text, text, numeric, date, public.purchase_priority, uuid, text, text);
drop function if exists public.refresh_site_request(uuid);
drop function if exists public.lock_site_line(uuid);
drop function if exists public.submit_site_request(uuid, text, text, date, text, jsonb, jsonb);
drop function if exists public.public_request_projects();
drop table if exists public.site_request_photos;
drop table if exists public.site_request_lines;
drop table if exists public.site_requests;
drop type if exists public.site_request_line_status;
drop type if exists public.site_request_status;

-- Purchase requests can come from a foreman without an account -------------------------

alter table public.purchase_requests
  alter column requested_by drop not null,
  add column source text not null default 'engineer' check (source in ('engineer', 'site')),
  add column requester_name text check (requester_name is null or char_length(requester_name) between 2 and 100),
  add column requester_phone text check (requester_phone is null or requester_phone ~ '^\+?[0-9]{7,15}$'),
  add column photo_count integer not null default 0 check (photo_count between 0 and 3),
  add constraint purchase_requests_requester_present check (
    (source = 'engineer' and requested_by is not null)
    or (source = 'site' and requester_name is not null and requester_phone is not null)
  );

create index purchase_requests_site_phone_idx on public.purchase_requests (requester_phone, created_at desc)
  where source = 'site';

create table public.purchase_request_photos (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.purchase_requests(id),
  storage_path text not null unique,
  file_name text not null,
  mime_type text not null,
  size_bytes integer not null check (size_bytes > 0 and size_bytes <= 5242880),
  created_at timestamptz not null default now()
);
create index purchase_request_photos_request_idx on public.purchase_request_photos (request_id);

alter table public.purchase_request_photos enable row level security;
create policy "request photos readable with their request" on public.purchase_request_photos
  for select to authenticated using (exists (select 1 from public.purchase_requests r where r.id = request_id));
revoke all on public.purchase_request_photos from anon;
revoke insert, update, delete, truncate on public.purchase_request_photos from authenticated;
grant select on public.purchase_request_photos to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('site-request-photos', 'site-request-photos', false, 5242880, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update set
  public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Helpers ------------------------------------------------------------------------------

-- The purchaser for site requests: the company's active purchaser (oldest if several).
create or replace function public.default_purchaser_id()
returns uuid language sql stable security definer set search_path = public as $$
  select id from public.profiles where role = 'purchaser' and is_active order by created_at limit 1
$$;

create or replace function public.check_site_sender(p_name text, p_phone text)
returns text language plpgsql stable security definer set search_path = public as $$
declare
  phone text := regexp_replace(coalesce(p_phone, ''), '[^0-9+]', '', 'g');
begin
  if char_length(trim(coalesce(p_name, ''))) < 2 then raise exception 'Enter your name.'; end if;
  if char_length(trim(p_name)) > 100 then raise exception 'Name is too long.'; end if;
  if phone !~ '^\+?[0-9]{7,15}$' then raise exception 'Enter a valid phone number.'; end if;
  return phone;
end $$;

-- Public reads -------------------------------------------------------------------------

create or replace function public.public_request_projects()
returns table (id uuid, name text) language sql stable security definer set search_path = public as $$
  select p.id, p.name from public.projects p where p.status = 'active' order by p.name
$$;

-- Quantities and stages only: no prices, suppliers, quotation refs, receipts or phone numbers.
create or replace function public.public_site_snapshot(p_project_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select case when p.id is null then null else jsonb_build_object(
    'project', jsonb_build_object('id', p.id, 'name', p.name),
    'boq', coalesce((
      select jsonb_agg(jsonb_build_object(
        'item_no', b.item_no, 'scope', b.scope,
        'lines', coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', i.id, 'description', i.description, 'unit', i.unit, 'quantity', i.quantity, 'category', i.category
          ) order by i.sort_order)
          from public.estimate_items i where i.boq_item_id = b.id
        ), '[]'::jsonb)
      ) order by b.sort_order)
      from public.estimate_boq_items b where b.estimate_id = p.approved_estimate_id
    ), '[]'::jsonb),
    'requests', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', r.id, 'version', r.version, 'request_no', r.request_no, 'estimate_item_id', r.estimate_item_id,
        'item_name', r.item_name, 'unit', r.unit, 'quantity', r.quantity, 'needed_by', r.needed_by,
        'priority', r.priority, 'notes', r.notes, 'status', r.status, 'source', r.source,
        'above_estimate', r.above_estimate, 'above_estimate_reason', r.above_estimate_reason,
        'requested_by_name', coalesce(r.requester_name, (select full_name from public.profiles where id = r.requested_by)),
        'created_at', r.created_at, 'reviewed_at', r.reviewed_at,
        'return_reason', r.return_reason, 'cancel_reason', r.cancel_reason, 'close_reason', r.close_reason,
        'orders', coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', o.id, 'status', o.status, 'quantity', o.quantity, 'created_at', o.created_at,
            'ceo_approved_at', o.ceo_approved_at, 'paid_at', o.paid_at,
            'deliveries', coalesce((
              select jsonb_agg(jsonb_build_object('quantity', d.quantity, 'delivery_date', d.delivery_date) order by d.delivery_date)
              from public.purchase_deliveries d where d.order_id = o.id
            ), '[]'::jsonb)
          ) order by o.created_at)
          from public.purchase_orders o where o.request_id = r.id
        ), '[]'::jsonb)
      ) order by r.created_at desc)
      from public.purchase_requests r where r.project_id = p.id
    ), '[]'::jsonb)
  ) end
  from (select 1) one
  left join public.projects p on p.id = p_project_id and p.status = 'active'
$$;

-- Public writes ------------------------------------------------------------------------

create or replace function public.check_site_rate(p_phone text)
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if (select count(*) from public.purchase_requests where source = 'site' and requester_phone = p_phone
      and created_at > now() - interval '1 hour') >= 15 then
    raise exception 'Too many requests from this number. Try again in an hour or call the site engineer.';
  end if;
  if (select count(*) from public.purchase_requests where source = 'site' and created_at > now() - interval '10 minutes') >= 60 then
    raise exception 'The request form is busy. Try again in a few minutes.';
  end if;
end $$;

-- p_photos: [{path, file_name, mime_type, size_bytes}]
create or replace function public.submit_site_purchase_request(
  p_project_id uuid, p_name text, p_phone text, p_estimate_item_id uuid, p_item_name text, p_unit text,
  p_quantity numeric, p_needed_by date, p_priority public.purchase_priority, p_notes text, p_above_reason text,
  p_photos jsonb
) returns bigint language plpgsql security definer set search_path = public as $$
declare
  project_ public.projects;
  phone text := public.check_site_sender(p_name, p_phone);
  purchaser uuid := public.default_purchaser_id();
  checked record;
  photo jsonb;
  photos jsonb := coalesce(p_photos, '[]'::jsonb);
  new_id uuid;
  new_no bigint;
begin
  select * into project_ from public.projects where id = p_project_id;
  if project_.id is null or project_.status <> 'active' then raise exception 'Choose a project that is currently active.'; end if;
  if purchaser is null then raise exception 'No purchaser is set up yet. Call the site engineer.'; end if;
  if p_needed_by is null or p_needed_by > public.manila_today() + 365 then raise exception 'Choose a needed-by date within the next year.'; end if;
  if jsonb_typeof(photos) <> 'array' or jsonb_array_length(photos) > 3 then raise exception 'Attach at most 3 photos.'; end if;
  perform public.check_site_rate(phone);
  checked := public.check_request_fields(project_, p_estimate_item_id, p_quantity, p_needed_by, purchaser, p_above_reason, null);
  if p_estimate_item_id is null and (nullif(trim(p_item_name), '') is null or nullif(trim(p_unit), '') is null) then
    raise exception 'Enter the item name and unit.';
  end if;

  insert into public.purchase_requests (
    project_id, estimate_item_id, item_name, unit, quantity, needed_by, priority, notes,
    estimated_unit_cost, above_estimate, above_estimate_reason, requested_by, purchaser_id,
    source, requester_name, requester_phone, photo_count
  ) values (
    p_project_id, p_estimate_item_id,
    coalesce((checked.item).description, left(trim(p_item_name), 200)), coalesce((checked.item).unit, left(trim(p_unit), 40)),
    round(p_quantity, 2), p_needed_by, coalesce(p_priority, 'medium'), nullif(left(trim(coalesce(p_notes, '')), 1000), ''),
    (checked.item).unit_cost, checked.above_estimate,
    case when checked.above_estimate then left(trim(p_above_reason), 1000) end, null, purchaser,
    'site', trim(p_name), phone, jsonb_array_length(photos)
  ) returning id, request_no into new_id, new_no;

  for photo in select * from jsonb_array_elements(photos) loop
    if coalesce(photo->>'path', '') !~ ('^site-requests/' || p_project_id::text || '/[0-9a-f-]{36}/') then
      raise exception 'Photo upload is not valid. Try again.';
    end if;
    insert into public.purchase_request_photos (request_id, storage_path, file_name, mime_type, size_bytes)
    values (new_id, photo->>'path', left(coalesce(photo->>'file_name', 'photo'), 120), photo->>'mime_type', (photo->>'size_bytes')::integer);
  end loop;

  perform public.write_audit('purchase_requested', 'purchase_request', new_id, p_project_id,
    jsonb_build_object('source', 'site', 'name', trim(p_name), 'phone', phone, 'quantity', p_quantity,
      'above_estimate', checked.above_estimate));
  return new_no;
end $$;

create or replace function public.resubmit_site_purchase_request(
  p_id uuid, p_version integer, p_name text, p_phone text, p_quantity numeric, p_needed_by date,
  p_priority public.purchase_priority, p_notes text, p_above_reason text
) returns void language plpgsql security definer set search_path = public as $$
declare
  phone text := public.check_site_sender(p_name, p_phone);
  row_ public.purchase_requests;
  project_ public.projects;
  checked record;
begin
  select * into row_ from public.purchase_requests where id = p_id for update;
  if row_.id is null or row_.source <> 'site' then raise exception 'Request not found.'; end if;
  if row_.version <> p_version then perform public.raise_version_conflict(); end if;
  if row_.status <> 'returned' then raise exception 'Only returned requests can be edited and resent.'; end if;
  select * into project_ from public.projects where id = row_.project_id;
  if project_.status <> 'active' then raise exception 'This project is not active.'; end if;
  perform public.check_site_rate(phone);
  checked := public.check_request_fields(project_, row_.estimate_item_id, p_quantity, p_needed_by, row_.purchaser_id, p_above_reason, row_.id);
  update public.purchase_requests set
    quantity = round(p_quantity, 2), needed_by = p_needed_by, priority = coalesce(p_priority, priority),
    notes = nullif(left(trim(coalesce(p_notes, '')), 1000), ''),
    above_estimate = checked.above_estimate,
    above_estimate_reason = case when checked.above_estimate then left(trim(p_above_reason), 1000) end,
    status = 'submitted', version = version + 1
  where id = p_id;
  perform public.write_audit('purchase_resubmitted', 'purchase_request', p_id, row_.project_id,
    jsonb_build_object('source', 'site', 'by_name', trim(p_name), 'by_phone', phone, 'quantity', p_quantity));
end $$;

create or replace function public.cancel_site_purchase_request(
  p_id uuid, p_version integer, p_name text, p_phone text, p_reason text
) returns void language plpgsql security definer set search_path = public as $$
declare
  phone text := public.check_site_sender(p_name, p_phone);
  row_ public.purchase_requests;
begin
  select * into row_ from public.purchase_requests where id = p_id for update;
  if row_.id is null or row_.source <> 'site' then raise exception 'Request not found.'; end if;
  if row_.version <> p_version then perform public.raise_version_conflict(); end if;
  if row_.status not in ('submitted', 'returned') then
    raise exception 'The CEO has already approved this request. Ask the site engineer to close it instead.';
  end if;
  if exists (select 1 from public.purchase_orders where request_id = p_id and status <> 'cancelled') then
    raise exception 'This request already has orders. Ask the site engineer.';
  end if;
  if nullif(trim(p_reason), '') is null then raise exception 'Add a reason for cancelling.'; end if;
  update public.purchase_requests set status = 'cancelled', cancelled_at = now(),
    cancel_reason = left(trim(p_reason), 900) || ' — ' || trim(p_name), version = version + 1
  where id = p_id;
  perform public.write_audit('purchase_request_cancelled', 'purchase_request', p_id, row_.project_id,
    jsonb_build_object('source', 'site', 'by_name', trim(p_name), 'by_phone', phone, 'reason', trim(p_reason)));
end $$;

-- Privileges ---------------------------------------------------------------------------

revoke execute on function public.default_purchaser_id() from public, anon, authenticated;
revoke execute on function public.check_site_sender(text, text) from public, anon, authenticated;
revoke execute on function public.check_site_rate(text) from public, anon, authenticated;
revoke execute on function public.public_request_projects() from public;
revoke execute on function public.public_site_snapshot(uuid) from public;
revoke execute on function public.submit_site_purchase_request(uuid, text, text, uuid, text, text, numeric, date, public.purchase_priority, text, text, jsonb) from public;
revoke execute on function public.resubmit_site_purchase_request(uuid, integer, text, text, numeric, date, public.purchase_priority, text, text) from public;
revoke execute on function public.cancel_site_purchase_request(uuid, integer, text, text, text) from public;

grant execute on function public.public_request_projects() to anon, authenticated;
grant execute on function public.public_site_snapshot(uuid) to anon, authenticated;
grant execute on function public.submit_site_purchase_request(uuid, text, text, uuid, text, text, numeric, date, public.purchase_priority, text, text, jsonb) to anon, authenticated;
grant execute on function public.resubmit_site_purchase_request(uuid, integer, text, text, numeric, date, public.purchase_priority, text, text) to anon, authenticated;
grant execute on function public.cancel_site_purchase_request(uuid, integer, text, text, text) to anon, authenticated;
