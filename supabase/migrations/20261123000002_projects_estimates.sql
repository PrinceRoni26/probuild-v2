-- Projects, cost catalog, estimates.

create type public.project_status as enum ('planning', 'active', 'on_hold', 'completed', 'archived');
create type public.cost_category as enum (
  'materials', 'labor', 'equipment', 'permits', 'services', 'utilities', 'transportation', 'miscellaneous'
);
create type public.estimate_status as enum ('draft', 'submitted', 'approved', 'returned', 'superseded', 'voided');

-- Projects ---------------------------------------------------------------------

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 200),
  location text not null check (char_length(trim(location)) between 1 and 300),
  client_name text check (client_name is null or char_length(client_name) <= 200),
  description text check (description is null or char_length(description) <= 2000),
  budget_ceiling numeric(14,2) not null check (budget_ceiling > 0),
  start_date date not null,
  end_date date not null,
  status public.project_status not null default 'planning',
  estimate_engineer_id uuid not null references public.profiles(id),
  site_engineer_id uuid references public.profiles(id),
  approved_estimate_id uuid,
  activated_at timestamptz,
  completed_at timestamptz,
  version integer not null default 1,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint projects_date_order check (end_date >= start_date),
  constraint projects_active_needs_site_engineer
    check (status = 'planning' or site_engineer_id is not null)
);

create index projects_status_idx on public.projects (status, created_at desc);
create index projects_estimate_engineer_idx on public.projects (estimate_engineer_id);
create index projects_site_engineer_idx on public.projects (site_engineer_id);
create trigger projects_set_updated_at before update on public.projects
  for each row execute function public.set_updated_at();

-- Cost catalog -----------------------------------------------------------------

create table public.cost_catalog_items (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 200),
  category public.cost_category not null,
  unit text not null check (char_length(trim(unit)) between 1 and 40),
  unit_cost numeric(14,2) not null check (unit_cost >= 0),
  is_active boolean not null default true,
  version integer not null default 1,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index cost_catalog_items_name_unit_uidx
  on public.cost_catalog_items (lower(name), lower(unit));
create trigger cost_catalog_items_set_updated_at before update on public.cost_catalog_items
  for each row execute function public.set_updated_at();

-- Estimates --------------------------------------------------------------------

create table public.estimates (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id),
  status public.estimate_status not null default 'draft',
  notes text check (notes is null or char_length(notes) <= 2000),
  total numeric(14,2) not null default 0 check (total >= 0),
  created_by uuid not null references public.profiles(id),
  submitted_at timestamptz,
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  return_reason text,
  superseded_at timestamptz,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- At most one estimate being worked on, and one approved baseline, per project.
create unique index estimates_one_open_uidx on public.estimates (project_id)
  where status in ('draft', 'submitted', 'returned');
create unique index estimates_one_approved_uidx on public.estimates (project_id)
  where status = 'approved';
create trigger estimates_set_updated_at before update on public.estimates
  for each row execute function public.set_updated_at();

alter table public.projects
  add constraint projects_approved_estimate_fk
  foreign key (approved_estimate_id) references public.estimates(id);

create table public.estimate_items (
  id uuid primary key default gen_random_uuid(),
  estimate_id uuid not null references public.estimates(id) on delete cascade,
  section text not null default 'General Works' check (char_length(section) between 1 and 120),
  item_no text check (item_no is null or char_length(item_no) <= 40),
  description text not null check (char_length(trim(description)) between 1 and 300),
  category public.cost_category not null,
  unit text not null check (char_length(trim(unit)) between 1 and 40),
  quantity numeric(14,2) not null check (quantity > 0),
  unit_cost numeric(14,2) not null check (unit_cost >= 0),
  line_total numeric(14,2) not null check (line_total >= 0),
  catalog_item_id uuid references public.cost_catalog_items(id),
  notes text check (notes is null or char_length(notes) <= 500),
  sort_order integer not null default 0
);

create index estimate_items_estimate_idx on public.estimate_items (estimate_id, sort_order);

-- Read access helper (plpgsql so it may reference tables created later).
create or replace function public.can_read_project(p_project_id uuid)
returns boolean language plpgsql stable security definer set search_path = public as $$
begin
  if public.has_role('ceo') then
    return exists (select 1 from public.projects where id = p_project_id);
  end if;
  if public.has_role('engineer') then
    return exists (
      select 1 from public.projects
      where id = p_project_id
        and (estimate_engineer_id = auth.uid() or site_engineer_id = auth.uid())
    );
  end if;
  if public.has_role('purchaser') then
    return exists (
      select 1 from public.purchase_requests
      where project_id = p_project_id and purchaser_id = auth.uid()
    );
  end if;
  return false;
end $$;

alter table public.projects enable row level security;
alter table public.cost_catalog_items enable row level security;
alter table public.estimates enable row level security;
alter table public.estimate_items enable row level security;

create policy "projects readable by members" on public.projects
  for select to authenticated using (public.can_read_project(id));
create policy "catalog readable by ceo and engineers" on public.cost_catalog_items
  for select to authenticated using (public.has_role('ceo', 'engineer'));
create policy "estimates readable by ceo and project engineers" on public.estimates
  for select to authenticated
  using (public.has_role('ceo', 'engineer') and public.can_read_project(project_id));
create policy "estimate items readable with their estimate" on public.estimate_items
  for select to authenticated using (
    exists (
      select 1 from public.estimates e
      where e.id = estimate_id and public.has_role('ceo', 'engineer') and public.can_read_project(e.project_id)
    )
  );

-- RPCs: projects -----------------------------------------------------------------

create or replace function public.create_project(
  p_name text, p_location text, p_client_name text, p_description text,
  p_budget_ceiling numeric, p_start_date date, p_end_date date, p_estimate_engineer_id uuid
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('ceo');
  new_id uuid;
begin
  if not public.is_active_role(p_estimate_engineer_id, 'engineer') then
    raise exception 'Choose an active engineer for the cost estimate.';
  end if;
  insert into public.projects (
    name, location, client_name, description, budget_ceiling, start_date, end_date,
    estimate_engineer_id, created_by
  ) values (
    trim(p_name), trim(p_location), nullif(trim(p_client_name), ''), nullif(trim(p_description), ''),
    round(p_budget_ceiling, 2), p_start_date, p_end_date, p_estimate_engineer_id, actor
  ) returning id into new_id;
  perform public.write_audit('project_created', 'project', new_id, new_id,
    jsonb_build_object('name', trim(p_name), 'budget_ceiling', p_budget_ceiling));
  return new_id;
end $$;

create or replace function public.update_project(
  p_id uuid, p_version integer, p_name text, p_location text, p_client_name text,
  p_description text, p_budget_ceiling numeric, p_start_date date, p_end_date date,
  p_estimate_engineer_id uuid
) returns integer language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('ceo');
  row_ public.projects;
begin
  select * into row_ from public.projects where id = p_id for update;
  if row_.id is null then raise exception 'Project not found.'; end if;
  if row_.version <> p_version then perform public.raise_version_conflict(); end if;
  if row_.status in ('completed', 'archived') then
    raise exception 'Completed or archived projects cannot be edited.';
  end if;
  if p_estimate_engineer_id <> row_.estimate_engineer_id then
    if row_.status <> 'planning' then
      raise exception 'The estimate engineer can only change while the project is in planning.';
    end if;
    if not public.is_active_role(p_estimate_engineer_id, 'engineer') then
      raise exception 'Choose an active engineer for the cost estimate.';
    end if;
  end if;
  update public.projects set
    name = trim(p_name), location = trim(p_location),
    client_name = nullif(trim(p_client_name), ''), description = nullif(trim(p_description), ''),
    budget_ceiling = round(p_budget_ceiling, 2), start_date = p_start_date, end_date = p_end_date,
    estimate_engineer_id = p_estimate_engineer_id, version = version + 1
  where id = p_id;
  perform public.write_audit('project_updated', 'project', p_id, p_id,
    jsonb_build_object('before', to_jsonb(row_)));
  return row_.version + 1;
end $$;

create or replace function public.activate_project(
  p_id uuid, p_version integer, p_site_engineer_id uuid
) returns void language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('ceo');
  row_ public.projects;
begin
  select * into row_ from public.projects where id = p_id for update;
  if row_.id is null then raise exception 'Project not found.'; end if;
  if row_.version <> p_version then perform public.raise_version_conflict(); end if;
  if row_.status <> 'planning' then raise exception 'Only projects in planning can be activated.'; end if;
  if row_.approved_estimate_id is null then
    raise exception 'Approve the cost estimate before activating the project.';
  end if;
  if not public.is_active_role(p_site_engineer_id, 'engineer') then
    raise exception 'Choose an active engineer as site engineer.';
  end if;
  update public.projects set
    status = 'active', site_engineer_id = p_site_engineer_id, activated_at = now(), version = version + 1
  where id = p_id;
  perform public.write_audit('project_activated', 'project', p_id, p_id,
    jsonb_build_object('site_engineer_id', p_site_engineer_id));
end $$;

create or replace function public.set_project_status(
  p_id uuid, p_version integer, p_status public.project_status
) returns void language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('ceo');
  row_ public.projects;
  allowed boolean;
begin
  select * into row_ from public.projects where id = p_id for update;
  if row_.id is null then raise exception 'Project not found.'; end if;
  if row_.version <> p_version then perform public.raise_version_conflict(); end if;
  allowed := (row_.status, p_status) in (
    ('active'::public.project_status, 'on_hold'::public.project_status),
    ('on_hold', 'active'),
    ('active', 'completed'),
    ('on_hold', 'completed'),
    ('completed', 'archived')
  );
  if not allowed then
    raise exception 'A project cannot move from % to %.', row_.status, p_status;
  end if;
  if p_status = 'completed' and exists (
    select 1 from public.purchase_requests
    where project_id = p_id and status not in ('received', 'cancelled')
  ) then
    raise exception 'Finish or cancel the open purchases before completing the project.';
  end if;
  update public.projects set
    status = p_status,
    completed_at = case when p_status = 'completed' then now() else completed_at end,
    version = version + 1
  where id = p_id;
  perform public.write_audit('project_status_changed', 'project', p_id, p_id,
    jsonb_build_object('from', row_.status, 'to', p_status));
end $$;

-- RPCs: catalog --------------------------------------------------------------------

create or replace function public.save_catalog_item(
  p_id uuid, p_version integer, p_name text, p_category public.cost_category,
  p_unit text, p_unit_cost numeric, p_is_active boolean
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('ceo', 'engineer');
  row_ public.cost_catalog_items;
  item_id uuid;
begin
  if p_id is null then
    insert into public.cost_catalog_items (name, category, unit, unit_cost, is_active, created_by)
    values (trim(p_name), p_category, trim(p_unit), round(p_unit_cost, 2), coalesce(p_is_active, true), actor)
    returning id into item_id;
  else
    select * into row_ from public.cost_catalog_items where id = p_id for update;
    if row_.id is null then raise exception 'Catalog item not found.'; end if;
    if row_.version <> p_version then perform public.raise_version_conflict(); end if;
    update public.cost_catalog_items set
      name = trim(p_name), category = p_category, unit = trim(p_unit),
      unit_cost = round(p_unit_cost, 2), is_active = coalesce(p_is_active, true), version = version + 1
    where id = p_id returning id into item_id;
  end if;
  perform public.write_audit('catalog_item_saved', 'cost_catalog_item', item_id, null,
    jsonb_build_object('name', trim(p_name), 'unit_cost', p_unit_cost));
  return item_id;
exception when unique_violation then
  raise exception 'A catalog item with this name and unit already exists.';
end $$;

-- RPCs: estimates ------------------------------------------------------------------

-- Saves the estimate engineer's draft. p_items is an array of
-- {section, item_no, description, category, unit, quantity, unit_cost, catalog_item_id, notes}.
create or replace function public.save_estimate(
  p_project_id uuid, p_estimate_id uuid, p_version integer, p_notes text, p_items jsonb
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('engineer');
  project_ public.projects;
  est public.estimates;
  est_id uuid;
  item jsonb;
  idx integer := 0;
  qty numeric;
  cost numeric;
begin
  select * into project_ from public.projects where id = p_project_id for update;
  if project_.id is null then raise exception 'Project not found.'; end if;
  if project_.estimate_engineer_id <> actor then
    raise exception 'Only the assigned estimate engineer can edit this estimate.';
  end if;
  if project_.status <> 'planning' then
    raise exception 'Estimates can only be edited while the project is in planning.';
  end if;
  if jsonb_typeof(coalesce(p_items, '[]'::jsonb)) <> 'array' then
    raise exception 'Estimate lines are invalid.';
  end if;
  if jsonb_array_length(coalesce(p_items, '[]'::jsonb)) > 500 then
    raise exception 'An estimate can have at most 500 lines.';
  end if;

  if p_estimate_id is null then
    begin
      insert into public.estimates (project_id, notes, created_by)
      values (p_project_id, nullif(trim(p_notes), ''), actor)
      returning id into est_id;
    exception when unique_violation then
      raise exception 'This project already has an estimate in progress. Reload to open it.';
    end;
  else
    select * into est from public.estimates where id = p_estimate_id and project_id = p_project_id for update;
    if est.id is null then raise exception 'Estimate not found.'; end if;
    if est.version <> p_version then perform public.raise_version_conflict(); end if;
    if est.status not in ('draft', 'returned') then
      raise exception 'Only draft or returned estimates can be edited.';
    end if;
    est_id := est.id;
    update public.estimates set
      status = 'draft', notes = nullif(trim(p_notes), ''), version = version + 1
    where id = est_id;
    delete from public.estimate_items where estimate_id = est_id;
  end if;

  for item in select value from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) loop
    qty := (item->>'quantity')::numeric;
    cost := (item->>'unit_cost')::numeric;
    if qty is null or qty <= 0 then raise exception 'Line %: quantity must be greater than zero.', idx + 1; end if;
    if cost is null or cost < 0 then raise exception 'Line %: unit cost cannot be negative.', idx + 1; end if;
    insert into public.estimate_items (
      estimate_id, section, item_no, description, category, unit, quantity, unit_cost,
      line_total, catalog_item_id, notes, sort_order
    ) values (
      est_id,
      coalesce(nullif(trim(item->>'section'), ''), 'General Works'),
      nullif(trim(item->>'item_no'), ''),
      trim(item->>'description'),
      (item->>'category')::public.cost_category,
      trim(item->>'unit'),
      round(qty, 2), round(cost, 2), round(round(qty, 2) * round(cost, 2), 2),
      nullif(item->>'catalog_item_id', '')::uuid,
      nullif(trim(item->>'notes'), ''),
      idx
    );
    idx := idx + 1;
  end loop;

  update public.estimates set
    total = (select coalesce(sum(line_total), 0) from public.estimate_items where estimate_id = est_id)
  where id = est_id;

  perform public.write_audit('estimate_saved', 'estimate', est_id, p_project_id,
    jsonb_build_object('lines', idx));
  return est_id;
end $$;

create or replace function public.submit_estimate(p_id uuid, p_version integer)
returns void language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('engineer');
  est public.estimates;
  project_ public.projects;
begin
  select * into est from public.estimates where id = p_id for update;
  if est.id is null then raise exception 'Estimate not found.'; end if;
  if est.version <> p_version then perform public.raise_version_conflict(); end if;
  select * into project_ from public.projects where id = est.project_id;
  if project_.estimate_engineer_id <> actor then
    raise exception 'Only the assigned estimate engineer can submit this estimate.';
  end if;
  if project_.status <> 'planning' then raise exception 'The project is no longer in planning.'; end if;
  if est.status <> 'draft' then raise exception 'Only draft estimates can be submitted.'; end if;
  if not exists (select 1 from public.estimate_items where estimate_id = p_id) then
    raise exception 'Add at least one line before submitting.';
  end if;
  update public.estimates set
    status = 'submitted', submitted_at = now(), return_reason = null,
    reviewed_by = null, reviewed_at = null, version = version + 1
  where id = p_id;
  perform public.write_audit('estimate_submitted', 'estimate', p_id, est.project_id,
    jsonb_build_object('total', est.total));
end $$;

create or replace function public.review_estimate(
  p_id uuid, p_version integer, p_decision text, p_reason text
) returns void language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('ceo');
  est public.estimates;
  project_ public.projects;
begin
  select * into est from public.estimates where id = p_id for update;
  if est.id is null then raise exception 'Estimate not found.'; end if;
  if est.version <> p_version then perform public.raise_version_conflict(); end if;
  if est.status <> 'submitted' then raise exception 'Only submitted estimates can be reviewed.'; end if;
  select * into project_ from public.projects where id = est.project_id for update;
  if project_.status <> 'planning' then raise exception 'The project is no longer in planning.'; end if;

  if p_decision = 'approve' then
    update public.estimates set status = 'superseded', superseded_at = now(), version = version + 1
    where project_id = est.project_id and status = 'approved';
    update public.estimates set
      status = 'approved', reviewed_by = actor, reviewed_at = now(), return_reason = null,
      version = version + 1
    where id = p_id;
    update public.projects set approved_estimate_id = p_id, version = version + 1
    where id = est.project_id;
    perform public.write_audit('estimate_approved', 'estimate', p_id, est.project_id,
      jsonb_build_object('total', est.total, 'previous_estimate_id', project_.approved_estimate_id));
  elsif p_decision = 'return' then
    if nullif(trim(p_reason), '') is null then
      raise exception 'Add a reason so the engineer knows what to fix.';
    end if;
    update public.estimates set
      status = 'returned', reviewed_by = actor, reviewed_at = now(),
      return_reason = trim(p_reason), version = version + 1
    where id = p_id;
    perform public.write_audit('estimate_returned', 'estimate', p_id, est.project_id,
      jsonb_build_object('reason', trim(p_reason)));
  else
    raise exception 'Unknown decision.';
  end if;
end $$;

create or replace function public.discard_estimate(p_id uuid, p_version integer)
returns void language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('engineer');
  est public.estimates;
begin
  select * into est from public.estimates where id = p_id for update;
  if est.id is null then raise exception 'Estimate not found.'; end if;
  if est.version <> p_version then perform public.raise_version_conflict(); end if;
  if est.created_by <> actor then raise exception 'You can only discard your own estimate.'; end if;
  if est.status not in ('draft', 'returned') then
    raise exception 'Only draft or returned estimates can be discarded.';
  end if;
  update public.estimates set status = 'voided', version = version + 1 where id = p_id;
  perform public.write_audit('estimate_discarded', 'estimate', p_id, est.project_id, '{}'::jsonb);
end $$;
