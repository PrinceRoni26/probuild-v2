-- Two-level estimate (BOQ items -> detailed lines), estimate files (Excel
-- workbook, subcontractor quotes), and per-project VAT. D-016, D-018, D-020.

-- VAT per project --------------------------------------------------------------

create type public.vat_mode as enum ('none', 'exclusive', 'inclusive');

alter table public.projects
  add column vat_mode public.vat_mode not null default 'exclusive',
  add column vat_rate numeric(5,2) not null default 12 check (vat_rate between 0 and 100);

-- BOQ items ------------------------------------------------------------------------

create table public.estimate_boq_items (
  id uuid primary key default gen_random_uuid(),
  estimate_id uuid not null references public.estimates(id) on delete cascade,
  item_no text not null check (char_length(trim(item_no)) between 1 and 20),
  scope text not null check (char_length(trim(scope)) between 1 and 300),
  quantity numeric(14,2) not null check (quantity > 0),
  unit text not null check (char_length(trim(unit)) between 1 and 40),
  notes text check (notes is null or char_length(notes) <= 500),
  sort_order integer not null default 0
);

create index estimate_boq_items_estimate_idx on public.estimate_boq_items (estimate_id, sort_order);

-- Existing lines were grouped by a free-text section: turn each section into a
-- BOQ item of 1 lot so no line is lost.
insert into public.estimate_boq_items (estimate_id, item_no, scope, quantity, unit, sort_order)
select estimate_id, (row_number() over w)::text, section, 1, 'lot', (row_number() over w) - 1
from (
  select estimate_id, section, min(sort_order) as first_line
  from public.estimate_items group by estimate_id, section
) sections
window w as (partition by estimate_id order by first_line);

alter table public.estimate_items
  add column boq_item_id uuid references public.estimate_boq_items(id) on delete cascade,
  add column subcontractor_name text check (subcontractor_name is null or char_length(subcontractor_name) <= 200),
  add column quote_ref text check (quote_ref is null or char_length(quote_ref) <= 100);

update public.estimate_items i set boq_item_id = b.id
from public.estimate_boq_items b
where b.estimate_id = i.estimate_id and b.scope = i.section;

alter table public.estimate_items alter column boq_item_id set not null;
alter table public.estimate_items drop column section;
alter table public.estimate_items
  add constraint estimate_items_subcontract_quote check (
    category <> 'subcontract' or (subcontractor_name is not null and quote_ref is not null)
  );
create index estimate_items_boq_idx on public.estimate_items (boq_item_id, sort_order);

alter table public.estimate_boq_items enable row level security;
create policy "boq items readable with their estimate" on public.estimate_boq_items
  for select to authenticated using (
    exists (
      select 1 from public.estimates e
      where e.id = estimate_id and public.has_role('ceo', 'engineer') and public.can_read_project(e.project_id)
    )
  );

-- Estimate files ---------------------------------------------------------------------

create type public.estimate_file_kind as enum ('workbook', 'subcontract_quote', 'other');

create table public.estimate_files (
  id uuid primary key default gen_random_uuid(),
  estimate_id uuid not null references public.estimates(id),
  kind public.estimate_file_kind not null,
  file_name text not null check (char_length(trim(file_name)) between 1 and 255),
  storage_path text not null unique,
  mime_type text not null,
  file_size bigint not null check (file_size > 0 and file_size <= 10485760),
  detected_total numeric(14,2),
  total_label text,
  uploaded_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  removed_at timestamptz,
  removed_by uuid references public.profiles(id)
);

create index estimate_files_estimate_idx on public.estimate_files (estimate_id, created_at desc);
create unique index estimate_files_one_workbook_uidx on public.estimate_files (estimate_id)
  where kind = 'workbook' and removed_at is null;

alter table public.estimate_files enable row level security;
create policy "estimate files readable with their estimate" on public.estimate_files
  for select to authenticated using (
    exists (
      select 1 from public.estimates e
      where e.id = estimate_id and public.has_role('ceo', 'engineer') and public.can_read_project(e.project_id)
    )
  );

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('estimate-files', 'estimate-files', false, 10485760, array[
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/pdf', 'image/png', 'image/jpeg'
  ])
on conflict (id) do update set
  public = excluded.public, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Project RPCs gain VAT ----------------------------------------------------------------

drop function public.create_project(text, text, text, text, numeric, date, date, uuid);
drop function public.update_project(uuid, integer, text, text, text, text, numeric, date, date, uuid);

create or replace function public.create_project(
  p_name text, p_location text, p_client_name text, p_description text,
  p_budget_ceiling numeric, p_start_date date, p_end_date date, p_estimate_engineer_id uuid,
  p_vat_mode public.vat_mode, p_vat_rate numeric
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
    if not public.is_active_role(p_estimate_engineer_id, 'engineer') then
      raise exception 'Choose an active engineer for the cost estimate.';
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

-- Estimate RPCs ----------------------------------------------------------------------

-- Locks the estimate for an edit by its estimate engineer (draft/returned, project planning).
create or replace function public.lock_editable_estimate(p_estimate_id uuid)
returns public.estimates language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('engineer');
  est public.estimates;
  project_ public.projects;
begin
  select * into est from public.estimates where id = p_estimate_id for update;
  if est.id is null then raise exception 'Estimate not found.'; end if;
  select * into project_ from public.projects where id = est.project_id;
  if project_.estimate_engineer_id <> actor then
    raise exception 'Only the assigned estimate engineer can change this estimate.';
  end if;
  if project_.status <> 'planning' then
    raise exception 'Estimates can only be changed while the project is in planning.';
  end if;
  if est.status not in ('draft', 'returned') then
    raise exception 'Only draft or returned estimates can be changed.';
  end if;
  return est;
end $$;

drop function public.save_estimate(uuid, uuid, integer, text, jsonb);

-- p_boq: [{item_no, scope, quantity, unit, notes, lines: [{description, category,
--   unit, quantity, unit_cost, catalog_item_id, subcontractor_name, quote_ref, notes}]}]
create or replace function public.save_estimate(
  p_project_id uuid, p_estimate_id uuid, p_version integer, p_notes text, p_boq jsonb
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('engineer');
  project_ public.projects;
  est public.estimates;
  est_id uuid;
  boq jsonb;
  line jsonb;
  boq_id uuid;
  boq_idx integer := 0;
  line_idx integer;
  line_count integer := 0;
  qty numeric;
  cost numeric;
  category_ public.cost_category;
begin
  select * into project_ from public.projects where id = p_project_id for update;
  if project_.id is null then raise exception 'Project not found.'; end if;
  if project_.estimate_engineer_id <> actor then
    raise exception 'Only the assigned estimate engineer can edit this estimate.';
  end if;
  if project_.status <> 'planning' then
    raise exception 'Estimates can only be edited while the project is in planning.';
  end if;
  if jsonb_typeof(coalesce(p_boq, '[]'::jsonb)) <> 'array' then raise exception 'BOQ items are invalid.'; end if;
  if jsonb_array_length(coalesce(p_boq, '[]'::jsonb)) > 200 then
    raise exception 'An estimate can have at most 200 BOQ items.';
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
    est := public.lock_editable_estimate(p_estimate_id);
    if est.project_id <> p_project_id then raise exception 'Estimate not found.'; end if;
    if est.version <> p_version then perform public.raise_version_conflict(); end if;
    est_id := est.id;
    update public.estimates set status = 'draft', notes = nullif(trim(p_notes), ''), version = version + 1
    where id = est_id;
    delete from public.estimate_boq_items where estimate_id = est_id;
  end if;

  for boq in select value from jsonb_array_elements(coalesce(p_boq, '[]'::jsonb)) loop
    boq_idx := boq_idx + 1;
    qty := (boq->>'quantity')::numeric;
    if nullif(trim(boq->>'scope'), '') is null then raise exception 'BOQ item %: scope of work is required.', boq_idx; end if;
    if qty is null or qty <= 0 then raise exception 'BOQ item %: quantity must be greater than zero.', boq_idx; end if;
    if nullif(trim(boq->>'unit'), '') is null then raise exception 'BOQ item %: unit is required.', boq_idx; end if;
    insert into public.estimate_boq_items (estimate_id, item_no, scope, quantity, unit, notes, sort_order)
    values (
      est_id, coalesce(nullif(trim(boq->>'item_no'), ''), boq_idx::text), trim(boq->>'scope'),
      round(qty, 2), trim(boq->>'unit'), nullif(trim(boq->>'notes'), ''), boq_idx - 1
    ) returning id into boq_id;

    line_idx := 0;
    if jsonb_array_length(coalesce(boq->'lines', '[]'::jsonb)) > 300 then
      raise exception 'BOQ item %: at most 300 detailed lines.', boq_idx;
    end if;
    for line in select value from jsonb_array_elements(coalesce(boq->'lines', '[]'::jsonb)) loop
      line_idx := line_idx + 1;
      line_count := line_count + 1;
      qty := (line->>'quantity')::numeric;
      cost := (line->>'unit_cost')::numeric;
      category_ := (line->>'category')::public.cost_category;
      if nullif(trim(line->>'description'), '') is null then
        raise exception 'BOQ item %, line %: description is required.', boq_idx, line_idx;
      end if;
      if qty is null or qty <= 0 then raise exception 'BOQ item %, line %: quantity must be greater than zero.', boq_idx, line_idx; end if;
      if cost is null or cost < 0 then raise exception 'BOQ item %, line %: unit cost cannot be negative.', boq_idx, line_idx; end if;
      if category_ = 'subcontract' and (nullif(trim(line->>'subcontractor_name'), '') is null or nullif(trim(line->>'quote_ref'), '') is null) then
        raise exception 'BOQ item %, line %: subcontract lines need the subcontractor and quote reference.', boq_idx, line_idx;
      end if;
      insert into public.estimate_items (
        estimate_id, boq_item_id, description, category, unit, quantity, unit_cost, line_total,
        catalog_item_id, subcontractor_name, quote_ref, notes, sort_order
      ) values (
        est_id, boq_id, trim(line->>'description'), category_, coalesce(nullif(trim(line->>'unit'), ''), 'lot'),
        round(qty, 2), round(cost, 2), round(round(qty, 2) * round(cost, 2), 2),
        nullif(line->>'catalog_item_id', '')::uuid,
        case when category_ = 'subcontract' then trim(line->>'subcontractor_name') end,
        case when category_ = 'subcontract' then trim(line->>'quote_ref') end,
        nullif(trim(line->>'notes'), ''), line_idx - 1
      );
    end loop;
  end loop;

  update public.estimates set
    total = (select coalesce(sum(line_total), 0) from public.estimate_items where estimate_id = est_id)
  where id = est_id;
  perform public.write_audit('estimate_saved', 'estimate', est_id, p_project_id,
    jsonb_build_object('boq_items', boq_idx, 'lines', line_count));
  return est_id;
end $$;

create or replace function public.submit_estimate(p_id uuid, p_version integer)
returns void language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('engineer');
  est public.estimates;
  project_ public.projects;
  empty_item text;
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
  if not exists (select 1 from public.estimate_boq_items where estimate_id = p_id) then
    raise exception 'Add at least one BOQ item before submitting.';
  end if;
  select b.item_no into empty_item from public.estimate_boq_items b
  where b.estimate_id = p_id and not exists (select 1 from public.estimate_items i where i.boq_item_id = b.id)
  order by b.sort_order limit 1;
  if empty_item is not null then
    raise exception 'BOQ item % has no detailed lines yet.', empty_item;
  end if;
  if not exists (
    select 1 from public.estimate_files where estimate_id = p_id and kind = 'workbook' and removed_at is null
  ) then
    raise exception 'Upload the Excel estimate before submitting.';
  end if;
  update public.estimates set
    status = 'submitted', submitted_at = now(), return_reason = null,
    reviewed_by = null, reviewed_at = null, version = version + 1
  where id = p_id;
  perform public.write_audit('estimate_submitted', 'estimate', p_id, est.project_id,
    jsonb_build_object('total', est.total));
end $$;

create or replace function public.record_estimate_file(
  p_estimate_id uuid, p_kind public.estimate_file_kind, p_file_name text, p_storage_path text,
  p_mime_type text, p_file_size bigint, p_detected_total numeric, p_total_label text
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  est public.estimates := public.lock_editable_estimate(p_estimate_id);
  new_id uuid;
begin
  if p_storage_path not like est.project_id::text || '/' || est.id::text || '/%' then
    raise exception 'File path is invalid.';
  end if;
  if p_kind = 'workbook' then
    update public.estimate_files set removed_at = now(), removed_by = auth.uid()
    where estimate_id = est.id and kind = 'workbook' and removed_at is null;
  end if;
  insert into public.estimate_files (
    estimate_id, kind, file_name, storage_path, mime_type, file_size, detected_total, total_label, uploaded_by
  ) values (
    est.id, p_kind, trim(p_file_name), p_storage_path, p_mime_type, p_file_size,
    p_detected_total, nullif(trim(p_total_label), ''), auth.uid()
  ) returning id into new_id;
  perform public.write_audit('estimate_file_uploaded', 'estimate_file', new_id, est.project_id,
    jsonb_build_object('kind', p_kind, 'file_name', trim(p_file_name), 'detected_total', p_detected_total));
  return new_id;
end $$;

create or replace function public.remove_estimate_file(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  file_ public.estimate_files;
  est public.estimates;
begin
  select * into file_ from public.estimate_files where id = p_id for update;
  if file_.id is null or file_.removed_at is not null then raise exception 'File not found.'; end if;
  est := public.lock_editable_estimate(file_.estimate_id);
  update public.estimate_files set removed_at = now(), removed_by = auth.uid() where id = p_id;
  perform public.write_audit('estimate_file_removed', 'estimate_file', p_id, est.project_id, '{}'::jsonb);
end $$;
