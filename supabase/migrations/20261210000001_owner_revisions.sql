-- Owner revisions of 2026-12-10 (D-128 to D-134).
--
-- D-128  The estimator creates the project (no longer the CEO) and becomes its estimate engineer.
--        Start and end dates are optional; the estimator and the CEO can change them later.
-- D-129  No budget ceiling anywhere. The column stays (old values kept) but is nullable and unused.
-- D-130  VAT is chosen per estimate in "Edit pricing", not on the project. Existing estimates copy
--        their project's VAT setting.
-- D-131  The CEO can edit a submitted estimate before approving it (lines, quantities, unit costs,
--        pricing). It stays submitted; the edit is audited with the total before and after.
-- D-132  Only the project's site engineer posts, edits and voids progress updates.
-- D-133  Material formulas: each estimator (or the CEO) keeps their own formula per catalog item,
--        with inputs they name themselves. The app evaluates it only when they press "Use formula".

-- D-128, D-129 ---------------------------------------------------------------------------------

alter table public.projects
  alter column budget_ceiling drop not null,
  alter column start_date drop not null,
  alter column end_date drop not null;
-- The existing checks (budget_ceiling > 0, end_date >= start_date) pass when a value is null.

drop function if exists public.create_project(text, text, text, text, numeric, date, date, uuid, public.vat_mode, numeric);
drop function if exists public.update_project(uuid, integer, text, text, text, text, numeric, date, date, uuid, public.vat_mode, numeric);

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

-- The CEO may also change the estimate engineer (planning only); the estimator edits only their own project.
create or replace function public.update_project(
  p_id uuid, p_version integer, p_name text, p_location text, p_client_name text,
  p_description text, p_start_date date, p_end_date date, p_estimate_engineer_id uuid
) returns integer language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('ceo', 'estimator');
  is_ceo boolean := public.has_role('ceo');
  row_ public.projects;
begin
  select * into row_ from public.projects where id = p_id for update;
  if row_.id is null then raise exception 'Project not found.'; end if;
  if not is_ceo and row_.estimate_engineer_id <> actor then
    raise exception 'Only the CEO or the project''s estimator can edit this project.';
  end if;
  if row_.version <> p_version then perform public.raise_version_conflict(); end if;
  if row_.status in ('completed', 'archived') then
    raise exception 'Completed or archived projects cannot be edited.';
  end if;
  if nullif(trim(p_name), '') is null then raise exception 'Enter the project name.'; end if;
  if nullif(trim(p_location), '') is null then raise exception 'Enter the location.'; end if;
  if p_start_date is not null and p_end_date is not null and p_end_date < p_start_date then
    raise exception 'End date cannot be before the start date.';
  end if;
  if coalesce(p_estimate_engineer_id, row_.estimate_engineer_id) <> row_.estimate_engineer_id then
    if not is_ceo then raise exception 'Only the CEO can change the estimator.'; end if;
    if row_.status <> 'planning' then
      raise exception 'The estimator can only change while the project is in planning.';
    end if;
    if not public.is_active_role(p_estimate_engineer_id, 'estimator') then
      raise exception 'Choose an active estimator for the cost estimate.';
    end if;
  end if;
  update public.projects set
    name = trim(p_name), location = trim(p_location),
    client_name = nullif(trim(p_client_name), ''), description = nullif(trim(p_description), ''),
    start_date = p_start_date, end_date = p_end_date,
    estimate_engineer_id = coalesce(p_estimate_engineer_id, row_.estimate_engineer_id),
    version = version + 1
  where id = p_id;
  perform public.write_audit('project_updated', 'project', p_id, p_id,
    jsonb_build_object('before', to_jsonb(row_)));
  return row_.version + 1;
end $$;

revoke execute on function public.create_project(text, text, text, text, date, date) from public, anon;
revoke execute on function public.update_project(uuid, integer, text, text, text, text, date, date, uuid) from public, anon;
grant execute on function public.create_project(text, text, text, text, date, date) to authenticated;
grant execute on function public.update_project(uuid, integer, text, text, text, text, date, date, uuid) to authenticated;

-- D-130 -----------------------------------------------------------------------------------------

alter table public.estimates
  add column vat_mode public.vat_mode not null default 'exclusive',
  add column vat_rate numeric(5,2) not null default 12 check (vat_rate between 0 and 100);

update public.estimates e set vat_mode = p.vat_mode, vat_rate = p.vat_rate
from public.projects p where p.id = e.project_id;

-- D-130, D-131: save_estimate stores VAT and lets the CEO edit a submitted estimate. ------------

create or replace function public.save_estimate(
  p_project_id uuid, p_estimate_id uuid, p_version integer, p_notes text, p_boq jsonb, p_quote jsonb
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('estimator', 'ceo');
  is_ceo boolean := public.has_role('ceo');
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
  q jsonb;
  pct1 numeric;
  pct2 numeric;
  pct3 numeric;
  discount_ numeric;
  vat_mode_ public.vat_mode;
  vat_rate_ numeric;
  new_total numeric;
begin
  select * into project_ from public.projects where id = p_project_id for update;
  if project_.id is null then raise exception 'Project not found.'; end if;
  if project_.status <> 'planning' then
    raise exception 'Estimates can only be edited while the project is in planning.';
  end if;
  if jsonb_typeof(coalesce(p_boq, '[]'::jsonb)) <> 'array' then raise exception 'BOQ items are invalid.'; end if;
  if jsonb_array_length(coalesce(p_boq, '[]'::jsonb)) > 200 then
    raise exception 'An estimate can have at most 200 BOQ items.';
  end if;

  if is_ceo then
    -- D-131: the CEO edits a submitted estimate in place; it stays submitted.
    if p_estimate_id is null then raise exception 'Open a submitted estimate to edit it.'; end if;
    select * into est from public.estimates where id = p_estimate_id for update;
    if est.id is null or est.project_id <> p_project_id then raise exception 'Estimate not found.'; end if;
    if est.status <> 'submitted' then raise exception 'The CEO can only edit an estimate that is waiting for review.'; end if;
    if est.version <> p_version then perform public.raise_version_conflict(); end if;
    est_id := est.id;
    update public.estimates set notes = nullif(trim(p_notes), ''), version = version + 1 where id = est_id;
    delete from public.estimate_boq_items where estimate_id = est_id;
  else
    if project_.estimate_engineer_id <> actor then
      raise exception 'Only the assigned estimate engineer can edit this estimate.';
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

  -- Quotation details (D-059, D-068) and VAT (D-130).
  q := coalesce(p_quote, '{}'::jsonb);
  pct1 := coalesce((q->>'indirect1_pct')::numeric, 10);
  pct2 := coalesce((q->>'indirect2_pct')::numeric, 10);
  pct3 := coalesce((q->>'indirect3_pct')::numeric, 2);
  discount_ := coalesce((q->>'discount')::numeric, 0);
  vat_mode_ := coalesce(nullif(q->>'vat_mode', '')::public.vat_mode, 'exclusive');
  vat_rate_ := coalesce((q->>'vat_rate')::numeric, 12);
  if pct1 < 0 or pct1 > 100 or pct2 < 0 or pct2 > 100 or pct3 < 0 or pct3 > 100 then raise exception 'Indirect cost must be between 0%% and 100%%.'; end if;
  if discount_ < 0 then raise exception 'Discount cannot be negative.'; end if;
  if vat_rate_ < 0 or vat_rate_ > 100 then raise exception 'VAT rate must be between 0%% and 100%%.'; end if;
  new_total := (select coalesce(sum(line_total), 0) from public.estimate_items where estimate_id = est_id);
  update public.estimates set
    total = new_total,
    indirect1_label = coalesce(nullif(left(trim(q->>'indirect1_label'), 60), ''), 'CP'),
    indirect1_pct = round(pct1, 2),
    indirect2_label = coalesce(nullif(left(trim(q->>'indirect2_label'), 60), ''), 'OCM'),
    indirect2_pct = round(pct2, 2),
    indirect3_label = coalesce(nullif(left(trim(q->>'indirect3_label'), 60), ''), 'VAT'),
    indirect3_pct = round(pct3, 2),
    indirect3_applied = coalesce((q->>'indirect3_applied')::boolean, false),
    discount = round(discount_, 2),
    exclusions = nullif(left(trim(q->>'exclusions'), 4000), ''),
    terms = nullif(left(trim(q->>'terms'), 4000), ''),
    vat_mode = vat_mode_,
    vat_rate = case when vat_mode_ = 'none' then 0 else round(vat_rate_, 2) end
  where id = est_id;
  if is_ceo then
    perform public.write_audit('estimate_edited_by_ceo', 'estimate', est_id, p_project_id,
      jsonb_build_object('total_before', est.total, 'total_after', new_total, 'boq_items', boq_idx, 'lines', line_count));
  else
    perform public.write_audit('estimate_saved', 'estimate', est_id, p_project_id,
      jsonb_build_object('boq_items', boq_idx, 'lines', line_count));
  end if;
  return est_id;
end $$;

revoke execute on function public.save_estimate(uuid, uuid, integer, text, jsonb, jsonb) from public, anon;
grant execute on function public.save_estimate(uuid, uuid, integer, text, jsonb, jsonb) to authenticated;

-- D-132 -----------------------------------------------------------------------------------------

create or replace function public.require_site_engineer(p_project_id uuid)
returns public.projects language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('site_engineer');
  project_ public.projects := public.require_project_status(p_project_id, 'active', 'on_hold');
begin
  if project_.site_engineer_id is distinct from actor then
    raise exception 'Only the project''s site engineer can update progress.';
  end if;
  return project_;
end $$;

-- D-133 -----------------------------------------------------------------------------------------

create table public.material_formulas (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id),
  catalog_item_id uuid not null references public.cost_catalog_items (id),
  inputs text[] not null check (cardinality(inputs) between 1 and 12),
  expression text not null check (char_length(expression) between 1 and 500),
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, catalog_item_id)
);

create trigger material_formulas_set_updated_at before update on public.material_formulas
  for each row execute function public.set_updated_at();

alter table public.material_formulas enable row level security;
create policy "formulas readable by their owner" on public.material_formulas
  for select to authenticated using (owner_id = auth.uid());
revoke all on public.material_formulas from anon;
revoke insert, update, delete, truncate on public.material_formulas from authenticated;
grant select on public.material_formulas to authenticated;

create or replace function public.save_material_formula(
  p_id uuid, p_version integer, p_catalog_item_id uuid, p_inputs text[], p_expression text
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('ceo', 'estimator');
  row_ public.material_formulas;
  input_ text;
  formula_id uuid;
begin
  if p_inputs is null or cardinality(p_inputs) = 0 then raise exception 'Add at least one input, e.g. area.'; end if;
  if cardinality(p_inputs) > 12 then raise exception 'A formula can have at most 12 inputs.'; end if;
  foreach input_ in array p_inputs loop
    if input_ !~ '^[A-Za-z_][A-Za-z0-9_]{0,29}$' then
      raise exception 'Input "%" must start with a letter and use only letters, numbers and _.', input_;
    end if;
  end loop;
  if (select count(distinct lower(i)) from unnest(p_inputs) as i) <> cardinality(p_inputs) then
    raise exception 'Each input needs a different name.';
  end if;
  if nullif(trim(p_expression), '') is null then raise exception 'Write the formula.'; end if;
  if char_length(trim(p_expression)) > 500 then raise exception 'The formula is too long (500 characters at most).'; end if;

  if p_id is null then
    if not exists (select 1 from public.cost_catalog_items where id = p_catalog_item_id) then
      raise exception 'Catalog item not found.';
    end if;
    begin
      insert into public.material_formulas (owner_id, catalog_item_id, inputs, expression)
      values (actor, p_catalog_item_id, p_inputs, trim(p_expression))
      returning id into formula_id;
    exception when unique_violation then
      raise exception 'You already have a formula for this item. Reload to edit it.';
    end;
  else
    select * into row_ from public.material_formulas where id = p_id for update;
    if row_.id is null or row_.owner_id <> actor then raise exception 'Formula not found.'; end if;
    if row_.version <> p_version then perform public.raise_version_conflict(); end if;
    update public.material_formulas set inputs = p_inputs, expression = trim(p_expression), version = version + 1
    where id = p_id returning id into formula_id;
  end if;
  perform public.write_audit('material_formula_saved', 'material_formula', formula_id, null,
    jsonb_build_object('catalog_item_id', p_catalog_item_id, 'inputs', p_inputs, 'expression', trim(p_expression)));
  return formula_id;
end $$;

-- A formula is a personal working aid, not a financial record: its owner may delete it.
create or replace function public.delete_material_formula(p_id uuid, p_version integer)
returns void language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('ceo', 'estimator');
  row_ public.material_formulas;
begin
  select * into row_ from public.material_formulas where id = p_id for update;
  if row_.id is null or row_.owner_id <> actor then raise exception 'Formula not found.'; end if;
  if row_.version <> p_version then perform public.raise_version_conflict(); end if;
  delete from public.material_formulas where id = p_id;
  perform public.write_audit('material_formula_deleted', 'material_formula', p_id, null,
    jsonb_build_object('catalog_item_id', row_.catalog_item_id, 'expression', row_.expression));
end $$;

revoke execute on function public.save_material_formula(uuid, integer, uuid, text[], text) from public, anon;
revoke execute on function public.delete_material_formula(uuid, integer) from public, anon;
grant execute on function public.save_material_formula(uuid, integer, uuid, text[], text) to authenticated;
grant execute on function public.delete_material_formula(uuid, integer) to authenticated;
