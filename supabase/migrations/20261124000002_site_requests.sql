-- No-login material requests from the site (D-034).
--
-- Anyone with the public /request page sends: project (active, with a site engineer),
-- name, phone, needed-by date, 1-20 free-text lines, up to 3 photos.
-- Nothing reaches the CEO directly. The site engineer reviews each line and either
-- forwards it as a normal purchase request (create_purchase_request, unchanged rules)
-- or dismisses it with a reason.
--
--   site request: new -> done (every line forwarded or dismissed) | dismissed (whole request)
--   line:         open -> forwarded (linked purchase_request_id) | dismissed
--
-- Only two functions are callable without signing in (anon): public_request_projects
-- (active project names only) and submit_site_request (validated, rate limited).

create type public.site_request_status as enum ('new', 'done', 'dismissed');
create type public.site_request_line_status as enum ('open', 'forwarded', 'dismissed');

create table public.site_requests (
  id uuid primary key default gen_random_uuid(),
  request_no integer generated always as identity unique,
  project_id uuid not null references public.projects(id),
  requester_name text not null check (char_length(requester_name) between 2 and 100),
  requester_phone text not null check (requester_phone ~ '^\+?[0-9]{7,15}$'),
  needed_by date not null,
  notes text check (char_length(notes) <= 1000),
  status public.site_request_status not null default 'new',
  dismissed_by uuid references public.profiles(id),
  dismissed_at timestamptz,
  dismiss_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1
);

create index site_requests_project_idx on public.site_requests (project_id, status, created_at desc);
create index site_requests_phone_idx on public.site_requests (requester_phone, created_at desc);
create trigger site_requests_updated_at before update on public.site_requests
  for each row execute function public.set_updated_at();

create table public.site_request_lines (
  id uuid primary key default gen_random_uuid(),
  site_request_id uuid not null references public.site_requests(id),
  sort_order integer not null default 0,
  item_name text not null check (char_length(item_name) between 1 and 200),
  quantity numeric(14,2) not null check (quantity > 0),
  unit text not null check (char_length(unit) between 1 and 40),
  status public.site_request_line_status not null default 'open',
  purchase_request_id uuid references public.purchase_requests(id),
  handled_by uuid references public.profiles(id),
  handled_at timestamptz,
  dismiss_reason text
);

create index site_request_lines_request_idx on public.site_request_lines (site_request_id, sort_order);

create table public.site_request_photos (
  id uuid primary key default gen_random_uuid(),
  site_request_id uuid not null references public.site_requests(id),
  storage_path text not null unique,
  file_name text not null,
  mime_type text not null,
  size_bytes integer not null check (size_bytes > 0 and size_bytes <= 5242880),
  created_at timestamptz not null default now()
);

alter table public.site_requests enable row level security;
alter table public.site_request_lines enable row level security;
alter table public.site_request_photos enable row level security;

create policy "site requests readable by ceo and project engineers" on public.site_requests
  for select to authenticated using (public.can_read_project(project_id));
create policy "site request lines readable with their request" on public.site_request_lines
  for select to authenticated using (exists (
    select 1 from public.site_requests r where r.id = site_request_id and public.can_read_project(r.project_id)));
create policy "site request photos readable with their request" on public.site_request_photos
  for select to authenticated using (exists (
    select 1 from public.site_requests r where r.id = site_request_id and public.can_read_project(r.project_id)));

revoke all on public.site_requests, public.site_request_lines, public.site_request_photos from anon;
revoke insert, update, delete, truncate on public.site_requests, public.site_request_lines, public.site_request_photos from authenticated;
grant select on public.site_requests, public.site_request_lines, public.site_request_photos to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('site-request-photos', 'site-request-photos', false, 5242880, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Public (anon) -----------------------------------------------------------------------

-- Only what the public form needs: names of active projects that have a site engineer.
create or replace function public.public_request_projects()
returns table (id uuid, name text) language sql stable security definer set search_path = public as $$
  select p.id, p.name from public.projects p
  where p.status = 'active' and p.site_engineer_id is not null
  order by p.name
$$;

-- p_lines: [{item_name, quantity, unit}]  p_photos: [{path, file_name, mime_type, size_bytes}]
create or replace function public.submit_site_request(
  p_project_id uuid, p_name text, p_phone text, p_needed_by date, p_notes text,
  p_lines jsonb, p_photos jsonb
) returns table (request_no integer, engineer_name text)
language plpgsql security definer set search_path = public as $$
declare
  project_ public.projects;
  phone text := regexp_replace(coalesce(p_phone, ''), '[^0-9+]', '', 'g');
  today date := public.manila_today();
  line jsonb;
  photo jsonb;
  qty numeric;
  new_id uuid;
  new_no integer;
  i integer := 0;
begin
  select * into project_ from public.projects where id = p_project_id;
  if project_.id is null or project_.status <> 'active' or project_.site_engineer_id is null then
    raise exception 'Choose a project that is currently active.';
  end if;
  if char_length(trim(coalesce(p_name, ''))) < 2 then raise exception 'Enter your name.'; end if;
  if phone !~ '^\+?[0-9]{7,15}$' then raise exception 'Enter a valid phone number.'; end if;
  if p_needed_by is null or p_needed_by < today or p_needed_by > today + 365 then
    raise exception 'Choose a needed-by date from today onwards.';
  end if;
  if jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'Add at least one item.';
  end if;
  if jsonb_array_length(p_lines) > 20 then raise exception 'Send at most 20 items at a time.'; end if;
  if jsonb_typeof(coalesce(p_photos, '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(p_photos, '[]'::jsonb)) > 3 then
    raise exception 'Attach at most 3 photos.';
  end if;

  -- Rate limits: per phone, and a global ceiling against floods.
  if (select count(*) from public.site_requests s where s.requester_phone = phone and s.created_at > now() - interval '1 hour') >= 5 then
    raise exception 'Too many requests from this number. Try again in an hour or call the site engineer.';
  end if;
  if (select count(*) from public.site_requests s where s.created_at > now() - interval '10 minutes') >= 60 then
    raise exception 'The request form is busy. Try again in a few minutes.';
  end if;

  insert into public.site_requests (project_id, requester_name, requester_phone, needed_by, notes)
  values (p_project_id, trim(p_name), phone, p_needed_by, nullif(trim(coalesce(p_notes, '')), ''))
  returning id, site_requests.request_no into new_id, new_no;

  for line in select * from jsonb_array_elements(p_lines) loop
    i := i + 1;
    begin
      qty := round((line->>'quantity')::numeric, 2);
    exception when others then
      raise exception 'Item % needs a valid quantity.', i;
    end;
    if qty is null or qty <= 0 or qty > 999999999 then raise exception 'Item % needs a quantity above zero.', i; end if;
    if nullif(trim(coalesce(line->>'item_name', '')), '') is null then raise exception 'Item % needs a name.', i; end if;
    if nullif(trim(coalesce(line->>'unit', '')), '') is null then raise exception 'Item % needs a unit (e.g. bags, pcs).', i; end if;
    insert into public.site_request_lines (site_request_id, sort_order, item_name, quantity, unit)
    values (new_id, i, left(trim(line->>'item_name'), 200), qty, left(trim(line->>'unit'), 40));
  end loop;

  for photo in select * from jsonb_array_elements(coalesce(p_photos, '[]'::jsonb)) loop
    if coalesce(photo->>'path', '') !~ ('^site-requests/' || p_project_id::text || '/[0-9a-f-]{36}/') then
      raise exception 'Photo upload is not valid. Try again.';
    end if;
    insert into public.site_request_photos (site_request_id, storage_path, file_name, mime_type, size_bytes)
    values (new_id, photo->>'path', left(coalesce(photo->>'file_name', 'photo'), 120),
      photo->>'mime_type', (photo->>'size_bytes')::integer);
  end loop;

  perform public.write_audit('site_request_submitted', 'site_request', new_id, p_project_id,
    jsonb_build_object('lines', jsonb_array_length(p_lines), 'name', trim(p_name)));

  return query select new_no, (select full_name from public.profiles where id = project_.site_engineer_id);
end $$;

-- Site engineer -----------------------------------------------------------------------

-- Locks an open line and its request for the site engineer; returns the request.
create or replace function public.lock_site_line(p_line_id uuid)
returns public.site_requests language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('engineer');
  line_ public.site_request_lines;
  req public.site_requests;
  project_ public.projects;
begin
  select * into line_ from public.site_request_lines where id = p_line_id for update;
  if line_.id is null then raise exception 'Item not found.'; end if;
  select * into req from public.site_requests where id = line_.site_request_id for update;
  select * into project_ from public.projects where id = req.project_id;
  if project_.site_engineer_id <> actor then raise exception 'Only the site engineer can handle site requests.'; end if;
  if req.status <> 'new' or line_.status <> 'open' then raise exception 'This item was already handled. Reload the page.'; end if;
  return req;
end $$;

create or replace function public.refresh_site_request(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.site_request_lines where site_request_id = p_id and status = 'open') then
    update public.site_requests set
      status = case when exists (select 1 from public.site_request_lines where site_request_id = p_id and status = 'forwarded')
        then 'done'::public.site_request_status else 'dismissed'::public.site_request_status end,
      version = version + 1
    where id = p_id and status = 'new';
  end if;
end $$;

create or replace function public.forward_site_request_line(
  p_line_id uuid, p_estimate_item_id uuid, p_item_name text, p_unit text, p_quantity numeric,
  p_needed_by date, p_priority public.purchase_priority, p_purchaser_id uuid, p_notes text, p_above_reason text
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  req public.site_requests := public.lock_site_line(p_line_id);
  new_id uuid;
begin
  -- Same checks as a request the engineer types in (role, site engineer, active project, estimate).
  new_id := public.create_purchase_request(
    req.project_id, p_estimate_item_id, p_item_name, p_unit, p_quantity,
    p_needed_by, p_priority, p_purchaser_id, p_notes, p_above_reason);
  update public.site_request_lines set
    status = 'forwarded', purchase_request_id = new_id, handled_by = auth.uid(), handled_at = now()
  where id = p_line_id;
  perform public.refresh_site_request(req.id);
  perform public.write_audit('site_request_line_forwarded', 'site_request', req.id, req.project_id,
    jsonb_build_object('line_id', p_line_id, 'purchase_request_id', new_id));
  return new_id;
end $$;

create or replace function public.dismiss_site_request_line(p_line_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare
  req public.site_requests := public.lock_site_line(p_line_id);
begin
  if nullif(trim(p_reason), '') is null then raise exception 'Add a reason for dismissing.'; end if;
  update public.site_request_lines set
    status = 'dismissed', dismiss_reason = trim(p_reason), handled_by = auth.uid(), handled_at = now()
  where id = p_line_id;
  perform public.refresh_site_request(req.id);
  perform public.write_audit('site_request_line_dismissed', 'site_request', req.id, req.project_id,
    jsonb_build_object('line_id', p_line_id, 'reason', trim(p_reason)));
end $$;

create or replace function public.dismiss_site_request(p_id uuid, p_version integer, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('engineer');
  req public.site_requests;
  project_ public.projects;
begin
  select * into req from public.site_requests where id = p_id for update;
  if req.id is null then raise exception 'Request not found.'; end if;
  if req.version <> p_version then perform public.raise_version_conflict(); end if;
  select * into project_ from public.projects where id = req.project_id;
  if project_.site_engineer_id <> actor then raise exception 'Only the site engineer can handle site requests.'; end if;
  if req.status <> 'new' then raise exception 'This request was already handled.'; end if;
  if nullif(trim(p_reason), '') is null then raise exception 'Add a reason for dismissing.'; end if;
  update public.site_request_lines set
    status = 'dismissed', dismiss_reason = trim(p_reason), handled_by = actor, handled_at = now()
  where site_request_id = p_id and status = 'open';
  update public.site_requests set
    status = case when exists (select 1 from public.site_request_lines where site_request_id = p_id and status = 'forwarded')
      then 'done'::public.site_request_status else 'dismissed'::public.site_request_status end,
    dismissed_by = actor, dismissed_at = now(), dismiss_reason = trim(p_reason), version = version + 1
  where id = p_id;
  perform public.write_audit('site_request_dismissed', 'site_request', p_id, req.project_id,
    jsonb_build_object('reason', trim(p_reason)));
end $$;

-- Privileges ----------------------------------------------------------------------------

revoke execute on function public.public_request_projects() from public;
revoke execute on function public.submit_site_request(uuid, text, text, date, text, jsonb, jsonb) from public;
revoke execute on function public.lock_site_line(uuid) from public, anon, authenticated;
revoke execute on function public.refresh_site_request(uuid) from public, anon, authenticated;
revoke execute on function public.forward_site_request_line(uuid, uuid, text, text, numeric, date, public.purchase_priority, uuid, text, text) from public, anon;
revoke execute on function public.dismiss_site_request_line(uuid, text) from public, anon;
revoke execute on function public.dismiss_site_request(uuid, integer, text) from public, anon;

grant execute on function public.public_request_projects() to anon, authenticated;
grant execute on function public.submit_site_request(uuid, text, text, date, text, jsonb, jsonb) to anon, authenticated;
grant execute on function public.forward_site_request_line(uuid, uuid, text, text, numeric, date, public.purchase_priority, uuid, text, text) to authenticated;
grant execute on function public.dismiss_site_request_line(uuid, text) to authenticated;
grant execute on function public.dismiss_site_request(uuid, integer, text) to authenticated;
