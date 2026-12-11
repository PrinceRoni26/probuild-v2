-- D-150: saved client formats. An estimator uploads a client's own BOQ Excel once (e.g. Limketkai);
-- it is saved by name and offered in "Generate PDF" for any estimate, which prints its BOQ in
-- that layout. Formats can be deleted.
--
-- Safe to run whether or not an earlier version of this file was run: those versions attached the
-- client file to one estimate (estimates.client_boq_file_id, estimate_files.client_map) or kept
-- formats in client_boq_templates; all of that is removed here.

drop function if exists public.save_client_boq_template(text, text[], jsonb);
drop table if exists public.client_boq_templates;
drop function if exists public.record_client_boq_file(uuid, text, text, text, bigint, jsonb);
drop function if exists public.remove_client_boq_file(uuid);
alter table public.estimates drop column if exists client_boq_file_id;
alter table public.estimate_files drop column if exists client_map;

create table if not exists public.client_formats (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 120),
  file_name text not null check (char_length(trim(file_name)) between 1 and 255),
  storage_path text not null unique,
  mime_type text not null,
  file_size bigint not null check (file_size > 0 and file_size <= 10485760),
  -- Where the client's table, totals and signatures are, and the "Subject: …" lines (D-150).
  layout jsonb not null,
  is_active boolean not null default true,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  deleted_by uuid references public.profiles(id)
);

create unique index if not exists client_formats_name_uidx on public.client_formats (lower(trim(name))) where is_active;

-- Reads go through RLS; writes only through the RPCs below.
grant select on public.client_formats to authenticated;
alter table public.client_formats enable row level security;
drop policy if exists "client formats readable by ceo and engineers" on public.client_formats;
create policy "client formats readable by ceo and engineers" on public.client_formats
  for select to authenticated using (is_active and public.has_role('ceo', 'engineer'));

create or replace function public.save_client_format(
  p_name text, p_file_name text, p_storage_path text, p_mime_type text, p_file_size bigint, p_layout jsonb
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('ceo', 'engineer');
  name_ text := trim(coalesce(p_name, ''));
  new_id uuid;
begin
  if char_length(name_) not between 1 and 120 then raise exception 'Give the format a name (120 characters at most).'; end if;
  if p_storage_path not like 'client-formats/%' then raise exception 'File path is invalid.'; end if;
  if p_layout is null or jsonb_typeof(p_layout) <> 'object' or p_layout->'columns' is null then
    raise exception 'The column mapping is missing.';
  end if;
  if exists (select 1 from public.client_formats where is_active and lower(trim(name)) = lower(name_)) then
    raise exception 'A format named "%" already exists. Use another name, or delete that one first.', name_;
  end if;
  insert into public.client_formats (name, file_name, storage_path, mime_type, file_size, layout, created_by)
  values (name_, trim(p_file_name), p_storage_path, p_mime_type, p_file_size, p_layout, actor)
  returning id into new_id;
  perform public.write_audit('client_format_saved', 'client_format', new_id, null, jsonb_build_object('name', name_));
  return new_id;
end $$;

revoke execute on function public.save_client_format(text, text, text, text, bigint, jsonb) from public, anon;
grant execute on function public.save_client_format(text, text, text, text, bigint, jsonb) to authenticated;

-- Deletes a format; returns its stored path so the action can remove the file.
create or replace function public.delete_client_format(p_id uuid)
returns text language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('ceo', 'engineer');
  format_ public.client_formats;
begin
  select * into format_ from public.client_formats where id = p_id and is_active for update;
  if format_.id is null then raise exception 'Format not found.'; end if;
  update public.client_formats set is_active = false, deleted_at = now(), deleted_by = actor where id = p_id;
  perform public.write_audit('client_format_deleted', 'client_format', p_id, null, jsonb_build_object('name', format_.name));
  return format_.storage_path;
end $$;

revoke execute on function public.delete_client_format(uuid) from public, anon;
grant execute on function public.delete_client_format(uuid) to authenticated;
