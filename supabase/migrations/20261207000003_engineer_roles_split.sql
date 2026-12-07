-- D-054: the engineer role splits into estimator (builds estimates) and site engineer
-- (requests items, records deliveries). Both post progress and upload documents.
--
-- 'engineer' becomes a group name in the role helpers: an RPC that asks for 'engineer'
-- accepts estimator, site_engineer and legacy engineer accounts. Who does which job on a
-- project is still decided by the project's estimate_engineer_id / site_engineer_id, and
-- those can now only point at an estimator / site engineer (or a legacy engineer).

create or replace function public.role_satisfies(p_actual public.app_role, p_wanted public.app_role)
returns boolean language sql immutable set search_path = public as $$
  select p_actual = p_wanted
    or (p_wanted = 'engineer' and p_actual in ('estimator', 'site_engineer'))
    or (p_actual = 'engineer' and p_wanted in ('estimator', 'site_engineer'))
$$;

create or replace function public.has_role(variadic roles public.app_role[])
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(exists (
    select 1 from unnest(roles) as r where public.role_satisfies(public.current_app_role(), r)
  ), false)
$$;

create or replace function public.require_role(variadic roles public.app_role[])
returns uuid language plpgsql stable security definer set search_path = public as $$
declare
  actor_role public.app_role;
begin
  if auth.uid() is null then
    raise exception 'You are not signed in.' using errcode = '28000';
  end if;
  select role into actor_role from public.profiles where id = auth.uid() and is_active;
  if actor_role is null
     or not exists (select 1 from unnest(roles) as r where public.role_satisfies(actor_role, r)) then
    raise exception 'You are not allowed to do this.' using errcode = '42501';
  end if;
  return auth.uid();
end $$;

create or replace function public.is_active_role(p_user uuid, p_role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles
    where id = p_user and is_active and public.role_satisfies(role, p_role)
  )
$$;

-- The estimate engineer must be an estimator.

create or replace function public.create_project(
  p_name text, p_location text, p_client_name text, p_description text,
  p_budget_ceiling numeric, p_start_date date, p_end_date date, p_estimate_engineer_id uuid,
  p_vat_mode public.vat_mode, p_vat_rate numeric
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('ceo');
  new_id uuid;
begin
  if not public.is_active_role(p_estimate_engineer_id, 'estimator') then
    raise exception 'Choose an active estimator for the cost estimate.';
  end if;
  insert into public.projects (
    name, location, client_name, description, budget_ceiling, start_date, end_date,
    estimate_engineer_id, vat_mode, vat_rate, created_by
  ) values (
    trim(p_name), trim(p_location), nullif(trim(p_client_name), ''), nullif(trim(p_description), ''),
    round(p_budget_ceiling, 2), p_start_date, p_end_date, p_estimate_engineer_id,
    p_vat_mode, case when p_vat_mode = 'none' then 0 else round(p_vat_rate, 2) end, actor
  ) returning id into new_id;
  perform public.write_audit('project_created', 'project', new_id, new_id,
    jsonb_build_object('name', trim(p_name), 'budget_ceiling', p_budget_ceiling));
  return new_id;
end $$;
create or replace function public.update_project(
  p_id uuid, p_version integer, p_name text, p_location text, p_client_name text,
  p_description text, p_budget_ceiling numeric, p_start_date date, p_end_date date,
  p_estimate_engineer_id uuid, p_vat_mode public.vat_mode, p_vat_rate numeric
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
    if not public.is_active_role(p_estimate_engineer_id, 'estimator') then
      raise exception 'Choose an active estimator for the cost estimate.';
    end if;
  end if;
  update public.projects set
    name = trim(p_name), location = trim(p_location),
    client_name = nullif(trim(p_client_name), ''), description = nullif(trim(p_description), ''),
    budget_ceiling = round(p_budget_ceiling, 2), start_date = p_start_date, end_date = p_end_date,
    estimate_engineer_id = p_estimate_engineer_id, vat_mode = p_vat_mode,
    vat_rate = case when p_vat_mode = 'none' then 0 else round(p_vat_rate, 2) end,
    version = version + 1
  where id = p_id;
  perform public.write_audit('project_updated', 'project', p_id, p_id,
    jsonb_build_object('before', to_jsonb(row_)));
  return row_.version + 1;
end $$;

-- The site engineer must be a site engineer.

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
  if not public.is_active_role(p_site_engineer_id, 'site_engineer') then
    raise exception 'Choose an active site engineer.';
  end if;
  update public.projects set
    status = 'active', site_engineer_id = p_site_engineer_id, activated_at = now(), version = version + 1
  where id = p_id;
  perform public.write_audit('project_activated', 'project', p_id, p_id,
    jsonb_build_object('site_engineer_id', p_site_engineer_id));
end $$;

-- Only the CEO and estimators maintain the cost catalog.

create or replace function public.save_catalog_item(
  p_id uuid, p_version integer, p_name text, p_category public.cost_category,
  p_unit text, p_unit_cost numeric, p_is_active boolean
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('ceo', 'estimator');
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

-- Progress updates: the site engineer or the estimate engineer of a running project.

create or replace function public.require_site_engineer(p_project_id uuid)
returns public.projects language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('engineer');
  project_ public.projects := public.require_project_status(p_project_id, 'active', 'on_hold');
begin
  if actor not in (project_.site_engineer_id, project_.estimate_engineer_id) then
    raise exception 'Only the project''s engineers can update progress.';
  end if;
  return project_;
end $$;

drop policy "catalog readable by ceo and engineers" on public.cost_catalog_items;
create policy "catalog readable by ceo and estimators" on public.cost_catalog_items
  for select to authenticated using (public.has_role('ceo', 'estimator'));

-- Existing demo engineers KC Lim and Julito Ochia become estimators.
-- Any other engineer account keeps the legacy role (both jobs) until an admin changes it.
update public.profiles set role = 'estimator' where username = 'demo_engineer' and role = 'engineer';
update public.profiles set role = 'estimator' where username = 'demo_engineer2' and role = 'engineer';
