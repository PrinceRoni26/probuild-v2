-- D-055: cost catalog grouped by work type, owner-supplied materials, and a location
-- (area such as "Comfort rooms") on each estimate line.

alter table public.cost_catalog_items
  add column work_type text not null default 'General'
    check (char_length(trim(work_type)) between 1 and 60),
  add column owner_supplied boolean not null default false;

create index cost_catalog_items_work_type_idx on public.cost_catalog_items (work_type, name);

alter table public.estimate_items
  add column location text check (location is null or char_length(location) <= 120);

-- save_catalog_item gains the work type and owner-supplied flag.
drop function if exists public.save_catalog_item(uuid, integer, text, public.cost_category, text, numeric, boolean);

create or replace function public.save_catalog_item(
  p_id uuid, p_version integer, p_name text, p_category public.cost_category,
  p_unit text, p_unit_cost numeric, p_is_active boolean, p_work_type text, p_owner_supplied boolean
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('ceo', 'estimator');
  row_ public.cost_catalog_items;
  item_id uuid;
  work_type_ text := coalesce(nullif(trim(p_work_type), ''), 'General');
begin
  if char_length(work_type_) > 60 then raise exception 'Work type is too long (60 characters at most).'; end if;
  if p_unit_cost is null or p_unit_cost < 0 then raise exception 'Unit cost cannot be negative.'; end if;
  if p_id is null then
    insert into public.cost_catalog_items (name, category, unit, unit_cost, is_active, work_type, owner_supplied, created_by)
    values (trim(p_name), p_category, trim(p_unit), round(p_unit_cost, 2), coalesce(p_is_active, true),
      work_type_, coalesce(p_owner_supplied, false), actor)
    returning id into item_id;
  else
    select * into row_ from public.cost_catalog_items where id = p_id for update;
    if row_.id is null then raise exception 'Catalog item not found.'; end if;
    if row_.version <> p_version then perform public.raise_version_conflict(); end if;
    update public.cost_catalog_items set
      name = trim(p_name), category = p_category, unit = trim(p_unit),
      unit_cost = round(p_unit_cost, 2), is_active = coalesce(p_is_active, true),
      work_type = work_type_, owner_supplied = coalesce(p_owner_supplied, false), version = version + 1
    where id = p_id returning id into item_id;
  end if;
  perform public.write_audit('catalog_item_saved', 'cost_catalog_item', item_id, null,
    jsonb_build_object('name', trim(p_name), 'unit_cost', p_unit_cost, 'work_type', work_type_));
  return item_id;
exception when unique_violation then
  raise exception 'A catalog item with this name and unit already exists.';
end $$;

revoke execute on function public.save_catalog_item(uuid, integer, text, public.cost_category, text, numeric, boolean, text, boolean) from public, anon;
grant execute on function public.save_catalog_item(uuid, integer, text, public.cost_category, text, numeric, boolean, text, boolean) to authenticated;

-- save_estimate stores each line's location. Only estimators edit estimates (D-054).
create or replace function public.save_estimate(
  p_project_id uuid, p_estimate_id uuid, p_version integer, p_notes text, p_boq jsonb
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('estimator');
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
        catalog_item_id, subcontractor_name, quote_ref, notes, location, sort_order
      ) values (
        est_id, boq_id, trim(line->>'description'), category_, coalesce(nullif(trim(line->>'unit'), ''), 'lot'),
        round(qty, 2), round(cost, 2), round(round(qty, 2) * round(cost, 2), 2),
        nullif(line->>'catalog_item_id', '')::uuid,
        case when category_ = 'subcontract' then trim(line->>'subcontractor_name') end,
        case when category_ = 'subcontract' then trim(line->>'quote_ref') end,
        nullif(trim(line->>'notes'), ''), left(nullif(trim(line->>'location'), ''), 120), line_idx - 1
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
