-- Progress updates, project documents, storage buckets, final privileges.

create table public.progress_updates (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id),
  progress_date date not null,
  overall_percent numeric(5,2) not null check (overall_percent between 0 and 100),
  summary text not null check (char_length(trim(summary)) between 1 and 1000),
  remarks text check (remarks is null or char_length(remarks) <= 600),
  submitted_by uuid not null references public.profiles(id),
  voided_at timestamptz,
  voided_by uuid references public.profiles(id),
  void_reason text,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index progress_updates_project_idx on public.progress_updates (project_id, progress_date desc, created_at desc);
create trigger progress_updates_set_updated_at before update on public.progress_updates
  for each row execute function public.set_updated_at();

create type public.document_category as enum (
  'plans', 'reports', 'permits', 'contracts', 'photos', 'forms', 'other'
);

create table public.project_documents (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id),
  category public.document_category not null default 'other',
  file_name text not null check (char_length(trim(file_name)) between 1 and 255),
  storage_path text not null unique,
  mime_type text not null,
  file_size bigint not null check (file_size > 0 and file_size <= 10485760),
  uploaded_by uuid not null references public.profiles(id),
  removed_at timestamptz,
  removed_by uuid references public.profiles(id),
  remove_reason text,
  created_at timestamptz not null default now()
);

create index project_documents_project_idx on public.project_documents (project_id, created_at desc);

alter table public.progress_updates enable row level security;
alter table public.project_documents enable row level security;

create policy "progress readable by ceo and project engineers" on public.progress_updates
  for select to authenticated
  using (public.has_role('ceo', 'engineer') and public.can_read_project(project_id));
create policy "documents readable by ceo and project engineers" on public.project_documents
  for select to authenticated
  using (public.has_role('ceo', 'engineer') and public.can_read_project(project_id));

-- Progress RPCs -------------------------------------------------------------------

create or replace function public.require_site_engineer(p_project_id uuid)
returns public.projects language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('engineer');
  project_ public.projects := public.require_project_status(p_project_id, 'active', 'on_hold');
begin
  if project_.site_engineer_id <> actor then
    raise exception 'Only the site engineer can update progress.';
  end if;
  return project_;
end $$;

create or replace function public.validate_progress(p_date date, p_percent numeric, p_summary text)
returns void language plpgsql as $$
begin
  if p_date is null or p_date > public.manila_today() then
    raise exception 'Progress date cannot be in the future.';
  end if;
  if p_percent is null or p_percent < 0 or p_percent > 100 then
    raise exception 'Progress must be between 0 and 100%%.';
  end if;
  if nullif(trim(p_summary), '') is null then raise exception 'Describe the work completed.'; end if;
end $$;

create or replace function public.create_progress_update(
  p_project_id uuid, p_progress_date date, p_overall_percent numeric, p_summary text, p_remarks text
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  project_ public.projects := public.require_site_engineer(p_project_id);
  new_id uuid;
begin
  perform public.validate_progress(p_progress_date, p_overall_percent, p_summary);
  insert into public.progress_updates (project_id, progress_date, overall_percent, summary, remarks, submitted_by)
  values (p_project_id, p_progress_date, round(p_overall_percent, 2), trim(p_summary), nullif(trim(p_remarks), ''), auth.uid())
  returning id into new_id;
  perform public.write_audit('progress_created', 'progress_update', new_id, p_project_id,
    jsonb_build_object('percent', p_overall_percent));
  return new_id;
end $$;

create or replace function public.update_progress_update(
  p_id uuid, p_version integer, p_progress_date date, p_overall_percent numeric, p_summary text, p_remarks text
) returns void language plpgsql security definer set search_path = public as $$
declare
  row_ public.progress_updates;
  project_ public.projects;
begin
  select * into row_ from public.progress_updates where id = p_id for update;
  if row_.id is null then raise exception 'Progress update not found.'; end if;
  project_ := public.require_site_engineer(row_.project_id);
  if row_.version <> p_version then perform public.raise_version_conflict(); end if;
  if row_.voided_at is not null then raise exception 'Voided updates cannot be edited.'; end if;
  perform public.validate_progress(p_progress_date, p_overall_percent, p_summary);
  update public.progress_updates set
    progress_date = p_progress_date, overall_percent = round(p_overall_percent, 2),
    summary = trim(p_summary), remarks = nullif(trim(p_remarks), ''), version = version + 1
  where id = p_id;
  perform public.write_audit('progress_updated', 'progress_update', p_id, row_.project_id,
    jsonb_build_object('before', to_jsonb(row_)));
end $$;

create or replace function public.void_progress_update(p_id uuid, p_version integer, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare
  row_ public.progress_updates;
  project_ public.projects;
begin
  select * into row_ from public.progress_updates where id = p_id for update;
  if row_.id is null then raise exception 'Progress update not found.'; end if;
  project_ := public.require_site_engineer(row_.project_id);
  if row_.version <> p_version then perform public.raise_version_conflict(); end if;
  if row_.voided_at is not null then raise exception 'This update is already voided.'; end if;
  if nullif(trim(p_reason), '') is null then raise exception 'Add a reason for voiding.'; end if;
  update public.progress_updates set
    voided_at = now(), voided_by = auth.uid(), void_reason = trim(p_reason), version = version + 1
  where id = p_id;
  perform public.write_audit('progress_voided', 'progress_update', p_id, row_.project_id,
    jsonb_build_object('reason', trim(p_reason)));
end $$;

-- Document RPCs -------------------------------------------------------------------

create or replace function public.can_upload_project_document(p_project_id uuid)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare
  project_ public.projects;
begin
  select * into project_ from public.projects where id = p_project_id;
  if project_.id is null or project_.status = 'archived' then return false; end if;
  return public.has_role('ceo')
    or (public.has_role('engineer')
        and auth.uid() in (project_.estimate_engineer_id, project_.site_engineer_id));
end $$;

create or replace function public.record_project_document(
  p_project_id uuid, p_category public.document_category, p_file_name text,
  p_storage_path text, p_mime_type text, p_file_size bigint
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('ceo', 'engineer');
  new_id uuid;
begin
  if not public.can_upload_project_document(p_project_id) then
    raise exception 'You cannot upload documents to this project.';
  end if;
  if p_storage_path not like p_project_id::text || '/%' then
    raise exception 'Document path is invalid.';
  end if;
  insert into public.project_documents (project_id, category, file_name, storage_path, mime_type, file_size, uploaded_by)
  values (p_project_id, p_category, trim(p_file_name), p_storage_path, p_mime_type, p_file_size, actor)
  returning id into new_id;
  perform public.write_audit('document_uploaded', 'project_document', new_id, p_project_id,
    jsonb_build_object('file_name', trim(p_file_name), 'category', p_category));
  return new_id;
end $$;

create or replace function public.remove_project_document(p_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('ceo', 'engineer');
  doc public.project_documents;
begin
  select * into doc from public.project_documents where id = p_id for update;
  if doc.id is null then raise exception 'Document not found.'; end if;
  if doc.removed_at is not null then raise exception 'This document was already removed.'; end if;
  if not (public.has_role('ceo') or doc.uploaded_by = actor) then
    raise exception 'Only the uploader or the CEO can remove this document.';
  end if;
  update public.project_documents set
    removed_at = now(), removed_by = actor, remove_reason = nullif(trim(p_reason), '')
  where id = p_id;
  perform public.write_audit('document_removed', 'project_document', p_id, doc.project_id,
    jsonb_build_object('reason', nullif(trim(p_reason), '')));
end $$;

-- Storage ----------------------------------------------------------------------------
-- Private buckets. Files are written and signed by the server only (service role),
-- after the RLS-checked read or RPC above confirms access. No storage.objects
-- policies are granted to signed-in users.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('project-documents', 'project-documents', false, 10485760, array[
    'application/pdf', 'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'image/png', 'image/jpeg'
  ]),
  ('purchase-receipts', 'purchase-receipts', false, 10485760, array[
    'application/pdf', 'image/png', 'image/jpeg'
  ])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Privileges -------------------------------------------------------------------------
-- Signed-in users read through RLS and write only through RPCs.

revoke all on all tables in schema public from anon;
revoke insert, update, delete, truncate on all tables in schema public from authenticated;
grant select on all tables in schema public to authenticated;
revoke all on all sequences in schema public from anon, authenticated;

alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke insert, update, delete, truncate on tables from authenticated;

revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
