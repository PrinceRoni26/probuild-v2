-- Foundation: roles, profiles, helpers, audit log, privileges.

-- New functions are not executable by anon/public unless granted explicitly.
alter default privileges in schema public revoke execute on functions from public, anon;

create type public.app_role as enum (
  'admin', 'ceo', 'payroll_manager', 'engineer', 'purchaser', 'gmea', 'employee'
);

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

create or replace function public.manila_today()
returns date language sql stable as $$
  select (now() at time zone 'Asia/Manila')::date
$$;

-- Profiles -------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_.-]{3,40}$'),
  full_name text not null check (char_length(trim(full_name)) between 1 and 120),
  role public.app_role not null default 'employee',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_set_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- Creates the profile from the auth user's metadata (set by admin tooling).
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, username, full_name, role)
  values (
    new.id,
    lower(coalesce(new.raw_user_meta_data->>'username', split_part(new.email, '@', 1))),
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    coalesce((new.raw_user_meta_data->>'role')::public.app_role, 'employee')
  );
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Role helpers -----------------------------------------------------------------

create or replace function public.current_app_role()
returns public.app_role language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid() and is_active
$$;

create or replace function public.has_role(variadic roles public.app_role[])
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.current_app_role() = any(roles), false)
$$;

-- Raises unless the caller is signed in, active, and holds one of the roles.
-- Returns the caller's id. Every write RPC starts with this.
create or replace function public.require_role(variadic roles public.app_role[])
returns uuid language plpgsql stable security definer set search_path = public as $$
declare
  actor_role public.app_role;
begin
  if auth.uid() is null then
    raise exception 'You are not signed in.' using errcode = '28000';
  end if;
  select role into actor_role from public.profiles where id = auth.uid() and is_active;
  if actor_role is null or not (actor_role = any(roles)) then
    raise exception 'You are not allowed to do this.' using errcode = '42501';
  end if;
  return auth.uid();
end $$;

create or replace function public.raise_version_conflict()
returns void language plpgsql as $$
begin
  raise exception 'This record was changed by someone else. Reload and try again.'
    using errcode = '40001';
end $$;

create or replace function public.is_active_role(p_user uuid, p_role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = p_user and role = p_role and is_active)
$$;

-- Audit log --------------------------------------------------------------------

create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles(id),
  action text not null,
  entity_type text not null,
  entity_id uuid,
  project_id uuid,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index audit_logs_project_idx on public.audit_logs (project_id, created_at desc);
create index audit_logs_entity_idx on public.audit_logs (entity_type, entity_id, created_at desc);

create or replace function public.write_audit(
  p_action text, p_entity_type text, p_entity_id uuid, p_project_id uuid,
  p_payload jsonb default '{}'::jsonb
) returns void language sql security definer set search_path = public as $$
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, project_id, payload)
  values (auth.uid(), p_action, p_entity_type, p_entity_id, p_project_id, coalesce(p_payload, '{}'::jsonb))
$$;

-- RLS --------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.audit_logs enable row level security;

create policy "profiles readable by signed-in users" on public.profiles
  for select to authenticated using (true);

create policy "audit logs readable by ceo" on public.audit_logs
  for select to authenticated using (public.has_role('ceo'));
