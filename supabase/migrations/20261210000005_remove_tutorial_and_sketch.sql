-- D-147: the owner removed the estimator tutorial (D-139) and the notepad sketch (D-146).
-- Undoes 20261210000002_practice_projects.sql and 20261210000004_material_sketch.sql.
-- Practice projects were tutorial test data that only their estimator could see; they are erased here
-- (they never had purchases, payments, expenses or progress, which need an active project).

-- Practice projects and what they held.
delete from public.notifications where project_id in (select id from public.projects where is_practice);
delete from public.public_site_events where project_id in (select id from public.projects where is_practice);
delete from public.project_documents where project_id in (select id from public.projects where is_practice);
delete from public.estimate_files where estimate_id in (
  select e.id from public.estimates e join public.projects p on p.id = e.project_id where p.is_practice);
update public.projects set approved_estimate_id = null where is_practice;
delete from public.estimates where project_id in (select id from public.projects where is_practice);
delete from public.projects where is_practice;

drop trigger if exists projects_guard_practice on public.projects;
drop trigger if exists estimates_guard_practice on public.estimates;
drop function if exists public.guard_practice_project();
drop function if exists public.guard_practice_estimate();
drop function if exists public.practice_return_estimate(uuid, integer);
drop function if exists public.restart_practice();

-- Visibility as before the tutorial.
create or replace function public.can_read_project(p_project_id uuid)
returns boolean language plpgsql stable security definer set search_path = public as $$
begin
  if public.has_role('ceo', 'accounting') then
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

-- create_project without the practice flag (as in 20261210000001, D-128).
drop function if exists public.create_project(text, text, text, text, date, date, boolean);

create or replace function public.create_project(
  p_name text, p_location text, p_client_name text, p_description text,
  p_start_date date, p_end_date date
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('estimator');
  new_id uuid;
begin
  if nullif(trim(p_name), '') is null then raise exception 'Enter the project name.'; end if;
  if nullif(trim(p_location), '') is null then raise exception 'Enter the location.'; end if;
  if p_start_date is not null and p_end_date is not null and p_end_date < p_start_date then
    raise exception 'End date cannot be before the start date.';
  end if;
  insert into public.projects (
    name, location, client_name, description, budget_ceiling, start_date, end_date,
    estimate_engineer_id, created_by
  ) values (
    trim(p_name), trim(p_location), nullif(trim(p_client_name), ''), nullif(trim(p_description), ''),
    null, p_start_date, p_end_date, actor, actor
  ) returning id into new_id;
  perform public.write_audit('project_created', 'project', new_id, new_id,
    jsonb_build_object('name', trim(p_name), 'start_date', p_start_date, 'end_date', p_end_date));
  return new_id;
end $$;

revoke execute on function public.create_project(text, text, text, text, date, date) from public, anon;
grant execute on function public.create_project(text, text, text, text, date, date) to authenticated;

-- Estimate notifications as before the tutorial.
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

drop index if exists public.projects_practice_idx;
alter table public.projects drop column if exists is_practice;

-- Notepad without the sketch (as in 20261210000003, D-141).
drop function if exists public.save_material_note(uuid, integer, text, jsonb);

create or replace function public.save_material_note(p_catalog_item_id uuid, p_version integer, p_body text)
returns integer language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('ceo', 'estimator');
  row_ public.material_notes;
begin
  if char_length(coalesce(p_body, '')) > 20000 then raise exception 'The notepad is too long (20,000 characters at most).'; end if;
  select * into row_ from public.material_notes where owner_id = actor and catalog_item_id = p_catalog_item_id for update;
  if row_.id is null then
    if p_version is not null then perform public.raise_version_conflict(); end if;
    if not exists (select 1 from public.cost_catalog_items where id = p_catalog_item_id) then
      raise exception 'Catalog item not found.';
    end if;
    insert into public.material_notes (owner_id, catalog_item_id, body) values (actor, p_catalog_item_id, coalesce(p_body, ''));
    return 1;
  end if;
  if p_version is distinct from row_.version then perform public.raise_version_conflict(); end if;
  update public.material_notes set body = coalesce(p_body, ''), version = version + 1 where id = row_.id;
  return row_.version + 1;
end $$;

revoke execute on function public.save_material_note(uuid, integer, text) from public, anon;
grant execute on function public.save_material_note(uuid, integer, text) to authenticated;

alter table public.material_notes drop column if exists sketch;
