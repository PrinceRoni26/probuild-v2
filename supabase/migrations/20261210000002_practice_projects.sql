-- D-139: practice projects for the estimator tutorial.
--
-- An estimator can create a practice project from the guided tour. Only that estimator sees it:
-- can_read_project hides it from the CEO, Accounting, purchasers and every other role, so it never
-- shows in dashboards, decision lists, cost tracking or any total. Its estimate can be submitted, but
-- the CEO is not notified (and cannot read it); the estimator can then "pretend the CEO returned it"
-- to practise fixing and resubmitting. A practice project can never be activated or approved.
-- "Start over" archives the estimator's practice projects (nothing is deleted).

alter table public.projects add column is_practice boolean not null default false;
create index projects_practice_idx on public.projects (estimate_engineer_id) where is_practice;

-- Visibility -----------------------------------------------------------------------------------

create or replace function public.can_read_project(p_project_id uuid)
returns boolean language plpgsql stable security definer set search_path = public as $$
begin
  -- Practice projects (D-139): their estimator only.
  if exists (select 1 from public.projects where id = p_project_id and is_practice) then
    return exists (
      select 1 from public.projects where id = p_project_id and estimate_engineer_id = auth.uid()
    ) and public.has_role('estimator');
  end if;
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

-- Creating -------------------------------------------------------------------------------------

drop function if exists public.create_project(text, text, text, text, date, date);

create or replace function public.create_project(
  p_name text, p_location text, p_client_name text, p_description text,
  p_start_date date, p_end_date date, p_is_practice boolean default false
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
    estimate_engineer_id, created_by, is_practice
  ) values (
    trim(p_name), trim(p_location), nullif(trim(p_client_name), ''), nullif(trim(p_description), ''),
    null, p_start_date, p_end_date, actor, actor, coalesce(p_is_practice, false)
  ) returning id into new_id;
  perform public.write_audit(
    case when coalesce(p_is_practice, false) then 'practice_project_created' else 'project_created' end,
    'project', new_id, new_id,
    jsonb_build_object('name', trim(p_name), 'start_date', p_start_date, 'end_date', p_end_date));
  return new_id;
end $$;

revoke execute on function public.create_project(text, text, text, text, date, date, boolean) from public, anon;
grant execute on function public.create_project(text, text, text, text, date, date, boolean) to authenticated;

-- Guards: a practice project stays in planning (or archived); its estimate is never approved. ----

create or replace function public.guard_practice_project()
returns trigger language plpgsql set search_path = public as $$
begin
  if old.is_practice and new.status is distinct from old.status and new.status not in ('planning', 'archived') then
    raise exception 'A practice project cannot be activated.';
  end if;
  if new.is_practice is distinct from old.is_practice then
    raise exception 'A project cannot be changed to or from practice.';
  end if;
  return new;
end $$;

create trigger projects_guard_practice before update on public.projects
  for each row execute function public.guard_practice_project();

create or replace function public.guard_practice_estimate()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.status = 'approved' and new.status is distinct from old.status
     and exists (select 1 from public.projects where id = new.project_id and is_practice) then
    raise exception 'A practice estimate cannot be approved.';
  end if;
  return new;
end $$;

create trigger estimates_guard_practice before update of status on public.estimates
  for each row execute function public.guard_practice_estimate();

revoke execute on function public.guard_practice_project() from public, anon, authenticated;
revoke execute on function public.guard_practice_estimate() from public, anon, authenticated;

-- Notifications: a submitted practice estimate does not reach the CEO. --------------------------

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
    if proj.is_practice then return new; end if;
    perform public.notify_ceos(new.project_id, null, 'estimate_submitted', 'warning', 'Estimate submitted',
      proj.name || ' · ₱' || to_char(new.total, 'FM999,999,999,990.00'), href);
  elsif new.status = 'approved' then
    perform public.notify_user(new.created_by, new.project_id, null, 'estimate_approved', 'success', 'Estimate approved', proj.name, href);
  elsif new.status = 'returned' then
    perform public.notify_user(new.created_by, new.project_id, null, 'estimate_returned', 'danger',
      case when proj.is_practice then 'Practice: estimate returned — fix it' else 'Estimate returned — fix it' end,
      proj.name || ' · ' || coalesce(new.return_reason, ''), href);
  end if;
  return new;
end $$;

-- Practice actions -----------------------------------------------------------------------------

-- "Pretend the CEO returned it": the estimator returns their own submitted practice estimate.
create or replace function public.practice_return_estimate(p_id uuid, p_version integer)
returns void language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('estimator');
  est public.estimates;
  project_ public.projects;
begin
  select * into est from public.estimates where id = p_id for update;
  if est.id is null then raise exception 'Estimate not found.'; end if;
  select * into project_ from public.projects where id = est.project_id;
  if not project_.is_practice or project_.estimate_engineer_id <> actor then
    raise exception 'Only your own practice estimate can be returned this way.';
  end if;
  if est.version <> p_version then perform public.raise_version_conflict(); end if;
  if est.status <> 'submitted' then raise exception 'Submit the practice estimate first.'; end if;
  update public.estimates set
    status = 'returned', reviewed_by = null, reviewed_at = now(),
    return_reason = 'Practice: please check the labor man-days (in the Excel: DE sheet, B. LABOR) and submit again.',
    version = version + 1
  where id = p_id;
  perform public.write_audit('practice_estimate_returned', 'estimate', p_id, est.project_id, '{}'::jsonb);
end $$;

-- "Start over": archive the estimator's practice projects so the tour can make a fresh one.
create or replace function public.restart_practice()
returns integer language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('estimator');
  archived integer;
begin
  update public.projects set status = 'archived', version = version + 1
  where is_practice and estimate_engineer_id = actor and status <> 'archived';
  get diagnostics archived = row_count;
  perform public.write_audit('practice_restarted', 'project', null, null, jsonb_build_object('archived', archived));
  return archived;
end $$;

revoke execute on function public.practice_return_estimate(uuid, integer) from public, anon;
revoke execute on function public.restart_practice() from public, anon;
grant execute on function public.practice_return_estimate(uuid, integer) to authenticated;
grant execute on function public.restart_practice() to authenticated;
