-- D-091: admin user management, D-092: overtime requests.
-- Paste into the Supabase SQL Editor and run once.

-- =====================================================================================
-- 1. User management (admin)
-- =====================================================================================

-- Editable record rule: profiles get a version for stale-save protection.
alter table public.profiles add column if not exists version integer not null default 1;

-- Change a person's name, role, or active status. Admin only. An admin cannot lock themselves out.
create or replace function public.admin_update_user(
  p_id uuid, p_version integer, p_full_name text, p_role public.app_role, p_is_active boolean
) returns void language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('admin');
  row_ public.profiles;
begin
  select * into row_ from public.profiles where id = p_id for update;
  if row_.id is null then raise exception 'Account not found.'; end if;
  if row_.version <> p_version then perform public.raise_version_conflict(); end if;
  if nullif(trim(p_full_name), '') is null then raise exception 'Enter the person''s full name.'; end if;
  if length(trim(p_full_name)) > 120 then raise exception 'The name is too long.'; end if;
  if p_id = actor and (p_role <> row_.role or not p_is_active) then
    raise exception 'You cannot change your own role or deactivate your own account.';
  end if;
  update public.profiles
     set full_name = trim(p_full_name), role = p_role, is_active = p_is_active, version = version + 1
   where id = p_id;
  perform public.write_audit('user_updated', 'profile', p_id, null, jsonb_build_object(
    'from', jsonb_build_object('full_name', row_.full_name, 'role', row_.role, 'is_active', row_.is_active),
    'to', jsonb_build_object('full_name', trim(p_full_name), 'role', p_role, 'is_active', p_is_active)));
end $$;

-- Called right after the server action creates the sign-in account (Auth admin API).
-- Checks the actor is an admin, confirms the profile the sign-up trigger made, and audits it.
create or replace function public.admin_record_user_created(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('admin');
  row_ public.profiles;
begin
  select * into row_ from public.profiles where id = p_id;
  if row_.id is null then raise exception 'The account was not created. Try again.'; end if;
  perform public.write_audit('user_created', 'profile', p_id, null,
    jsonb_build_object('username', row_.username, 'full_name', row_.full_name, 'role', row_.role));
end $$;

-- Checks and audits a password reset before the server action sets the new password.
create or replace function public.admin_record_password_reset(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('admin');
begin
  if not exists (select 1 from public.profiles where id = p_id) then raise exception 'Account not found.'; end if;
  perform public.write_audit('user_password_reset', 'profile', p_id, null, '{}'::jsonb);
end $$;

revoke execute on function public.admin_update_user(uuid, integer, text, public.app_role, boolean) from public, anon;
revoke execute on function public.admin_record_user_created(uuid) from public, anon;
revoke execute on function public.admin_record_password_reset(uuid) from public, anon;
grant execute on function public.admin_update_user(uuid, integer, text, public.app_role, boolean) to authenticated;
grant execute on function public.admin_record_user_created(uuid) to authenticated;
grant execute on function public.admin_record_password_reset(uuid) to authenticated;

-- =====================================================================================
-- 2. Overtime requests
-- =====================================================================================

create sequence if not exists public.overtime_number_seq;

create table if not exists public.overtime_requests (
  id uuid primary key default gen_random_uuid(),
  request_no bigint not null default nextval('public.overtime_number_seq') unique,
  requester_id uuid not null references public.profiles (id),
  project_id uuid references public.projects (id),
  work_date date not null,
  start_time time not null,
  end_time time not null,
  hours numeric(5,2) not null check (hours > 0 and hours <= 16),
  reason text not null check (length(trim(reason)) between 1 and 1000),
  status text not null default 'submitted' check (status in ('submitted', 'approved', 'returned', 'cancelled')),
  reviewed_by uuid references public.profiles (id),
  reviewed_at timestamptz,
  return_reason text,
  cancelled_at timestamptz,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists overtime_requests_requester_idx on public.overtime_requests (requester_id, work_date desc);
create index if not exists overtime_requests_status_idx on public.overtime_requests (status, work_date desc);

drop trigger if exists overtime_requests_set_updated_at on public.overtime_requests;
create trigger overtime_requests_set_updated_at before update on public.overtime_requests
  for each row execute function public.set_updated_at();

-- Reads: your own requests; the CEO (approves), Accounting and the payroll manager (records) see all.
alter table public.overtime_requests enable row level security;
drop policy if exists "overtime readable by owner and reviewers" on public.overtime_requests;
create policy "overtime readable by owner and reviewers" on public.overtime_requests
  for select to authenticated
  using (requester_id = auth.uid() or public.has_role('ceo', 'accounting', 'payroll_manager'));

revoke all on public.overtime_requests from anon;
revoke insert, update, delete, truncate on public.overtime_requests from authenticated;
grant select on public.overtime_requests to authenticated;

-- Hours from the start and end time (an end before the start means it ran past midnight).
create or replace function public.overtime_hours(p_start time, p_end time)
returns numeric language sql immutable as $$
  select round((extract(epoch from (case when p_end > p_start then p_end - p_start else p_end - p_start + interval '24 hours' end)) / 3600)::numeric, 2)
$$;

-- File a new request (p_id null) or fix and resend your own submitted / returned one.
-- Everyone files overtime except the CEO and the admin (D-092).
create or replace function public.save_overtime_request(
  p_id uuid, p_version integer, p_project_id uuid, p_work_date date, p_start time, p_end time, p_reason text
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('estimator', 'site_engineer', 'engineer', 'purchaser', 'accounting',
                                    'payroll_manager', 'gmea', 'employee');
  today date := (now() at time zone 'Asia/Manila')::date;
  v_hours numeric := public.overtime_hours(p_start, p_end);
  row_ public.overtime_requests;
  new_id uuid;
begin
  if p_work_date is null or p_start is null or p_end is null then raise exception 'Enter the date, start and end time.'; end if;
  if p_start = p_end then raise exception 'The end time must be different from the start time.'; end if;
  if v_hours > 16 then raise exception 'Overtime cannot be longer than 16 hours.'; end if;
  if p_work_date < today - 60 then raise exception 'Overtime older than 60 days cannot be filed.'; end if;
  if p_work_date > today + 31 then raise exception 'Overtime can be filed at most 31 days ahead.'; end if;
  if nullif(trim(p_reason), '') is null then raise exception 'Say what the overtime is for.'; end if;
  if p_project_id is not null and not exists (
    select 1 from public.projects where id = p_project_id and status in ('planning', 'active', 'on_hold')
  ) then
    raise exception 'Choose a project that is still running.';
  end if;

  if p_id is null then
    insert into public.overtime_requests (requester_id, project_id, work_date, start_time, end_time, hours, reason)
    values (actor, p_project_id, p_work_date, p_start, p_end, v_hours, trim(p_reason))
    returning id into new_id;
    perform public.write_audit('overtime_submitted', 'overtime_request', new_id, p_project_id,
      jsonb_build_object('date', p_work_date, 'hours', v_hours));
    return new_id;
  end if;

  select * into row_ from public.overtime_requests where id = p_id for update;
  if row_.id is null or row_.requester_id <> actor then raise exception 'Overtime request not found.'; end if;
  if row_.version <> p_version then perform public.raise_version_conflict(); end if;
  if row_.status not in ('submitted', 'returned') then raise exception 'This request can no longer be changed.'; end if;
  update public.overtime_requests
     set project_id = p_project_id, work_date = p_work_date, start_time = p_start, end_time = p_end, hours = v_hours,
         reason = trim(p_reason), status = 'submitted', return_reason = null, reviewed_by = null, reviewed_at = null,
         version = version + 1
   where id = p_id;
  perform public.write_audit('overtime_resubmitted', 'overtime_request', p_id, p_project_id,
    jsonb_build_object('date', p_work_date, 'hours', v_hours));
  return p_id;
end $$;

-- Withdraw your own request before it is approved.
create or replace function public.cancel_overtime_request(p_id uuid, p_version integer)
returns void language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('estimator', 'site_engineer', 'engineer', 'purchaser', 'accounting',
                                    'payroll_manager', 'gmea', 'employee');
  row_ public.overtime_requests;
begin
  select * into row_ from public.overtime_requests where id = p_id for update;
  if row_.id is null or row_.requester_id <> actor then raise exception 'Overtime request not found.'; end if;
  if row_.version <> p_version then perform public.raise_version_conflict(); end if;
  if row_.status not in ('submitted', 'returned') then raise exception 'Only a waiting or returned request can be cancelled.'; end if;
  update public.overtime_requests set status = 'cancelled', cancelled_at = now(), version = version + 1 where id = p_id;
  perform public.write_audit('overtime_cancelled', 'overtime_request', p_id, row_.project_id, '{}'::jsonb);
end $$;

-- CEO approves or returns (with a reason). Only the CEO decides overtime (D-092).
create or replace function public.review_overtime_request(p_id uuid, p_version integer, p_decision text, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('ceo');
  row_ public.overtime_requests;
begin
  select * into row_ from public.overtime_requests where id = p_id for update;
  if row_.id is null then raise exception 'Overtime request not found.'; end if;
  if row_.version <> p_version then perform public.raise_version_conflict(); end if;
  if row_.status <> 'submitted' then raise exception 'This request is not waiting for approval.'; end if;
  if p_decision = 'approve' then
    update public.overtime_requests set status = 'approved', reviewed_by = actor, reviewed_at = now(), return_reason = null,
      version = version + 1 where id = p_id;
  elsif p_decision = 'return' then
    if nullif(trim(p_reason), '') is null then raise exception 'Add a reason for returning the request.'; end if;
    update public.overtime_requests set status = 'returned', reviewed_by = actor, reviewed_at = now(),
      return_reason = trim(p_reason), version = version + 1 where id = p_id;
  else
    raise exception 'Unknown decision.';
  end if;
  perform public.write_audit(case when p_decision = 'approve' then 'overtime_approved' else 'overtime_returned' end,
    'overtime_request', p_id, row_.project_id, jsonb_build_object('hours', row_.hours, 'reason', nullif(trim(p_reason), '')));
end $$;

revoke execute on function public.overtime_hours(time, time) from public, anon;
revoke execute on function public.save_overtime_request(uuid, integer, uuid, date, time, time, text) from public, anon;
revoke execute on function public.cancel_overtime_request(uuid, integer) from public, anon;
revoke execute on function public.review_overtime_request(uuid, integer, text, text) from public, anon;
grant execute on function public.overtime_hours(time, time) to authenticated;
grant execute on function public.save_overtime_request(uuid, integer, uuid, date, time, time, text) to authenticated;
grant execute on function public.cancel_overtime_request(uuid, integer) to authenticated;
grant execute on function public.review_overtime_request(uuid, integer, text, text) to authenticated;

-- Notifications: the CEO hears about new requests; the requester hears the decision.
create or replace function public.on_overtime_change()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  head text;
begin
  if tg_op = 'UPDATE' and new.status = old.status and new.version = old.version then return new; end if;
  head := 'Overtime #' || new.request_no || ' · ' || to_char(new.work_date, 'MM/DD') || ' · ' || new.hours || ' h · '
    || coalesce((select full_name from public.profiles where id = new.requester_id), '');
  if new.status = 'submitted' then
    perform public.notify_ceos(new.project_id, null, 'overtime_submitted', 'warning', 'Overtime to approve', head, '/overtime');
  elsif new.status = 'approved' and old.status <> 'approved' then
    perform public.notify_user(new.requester_id, new.project_id, null, 'overtime_approved', 'success', 'Overtime approved', head, '/overtime');
  elsif new.status = 'returned' and old.status <> 'returned' then
    perform public.notify_user(new.requester_id, new.project_id, null, 'overtime_returned', 'danger', 'Overtime returned — fix it',
      head || ' · ' || coalesce(new.return_reason, ''), '/overtime');
  end if;
  return new;
end $$;
revoke execute on function public.on_overtime_change() from public, anon, authenticated;

drop trigger if exists overtime_requests_notify on public.overtime_requests;
create trigger overtime_requests_notify after insert or update on public.overtime_requests
  for each row execute function public.on_overtime_change();
