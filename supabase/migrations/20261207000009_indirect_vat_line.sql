-- D-068: the third indirect line of the VACK DE tab, "2% VAT". The Excel multiplies it by 0, so it
-- is stored at 2% but off by default; the estimator can switch it on. Total indirect cost =
-- (E+F+G) = CP + OCM + VAT (when on).

alter table public.estimates
  add column indirect3_label text not null default 'VAT' check (char_length(indirect3_label) between 1 and 60),
  add column indirect3_pct numeric(5,2) not null default 2 check (indirect3_pct between 0 and 100),
  add column indirect3_applied boolean not null default false;

create or replace function public.save_estimate(
  p_project_id uuid, p_estimate_id uuid, p_version integer, p_notes text, p_boq jsonb, p_quote jsonb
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
  q jsonb;
  pct1 numeric;
  pct2 numeric;
  pct3 numeric;
  discount_ numeric;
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

  -- Quotation details (D-059): indirect cost %, discount, exclusions, terms.
  q := coalesce(p_quote, '{}'::jsonb);
  pct1 := coalesce((q->>'indirect1_pct')::numeric, 10);
  pct2 := coalesce((q->>'indirect2_pct')::numeric, 10);
  pct3 := coalesce((q->>'indirect3_pct')::numeric, 2);
  discount_ := coalesce((q->>'discount')::numeric, 0);
  if pct1 < 0 or pct1 > 100 or pct2 < 0 or pct2 > 100 or pct3 < 0 or pct3 > 100 then raise exception 'Indirect cost must be between 0%% and 100%%.'; end if;
  if discount_ < 0 then raise exception 'Discount cannot be negative.'; end if;
  update public.estimates set
    total = (select coalesce(sum(line_total), 0) from public.estimate_items where estimate_id = est_id),
    indirect1_label = coalesce(nullif(left(trim(q->>'indirect1_label'), 60), ''), 'CP'),
    indirect1_pct = round(pct1, 2),
    indirect2_label = coalesce(nullif(left(trim(q->>'indirect2_label'), 60), ''), 'OCM'),
    indirect2_pct = round(pct2, 2),
    indirect3_label = coalesce(nullif(left(trim(q->>'indirect3_label'), 60), ''), 'VAT'),
    indirect3_pct = round(pct3, 2),
    indirect3_applied = coalesce((q->>'indirect3_applied')::boolean, false),
    discount = round(discount_, 2),
    exclusions = nullif(left(trim(q->>'exclusions'), 4000), ''),
    terms = nullif(left(trim(q->>'terms'), 4000), '')
  where id = est_id;
  perform public.write_audit('estimate_saved', 'estimate', est_id, p_project_id,
    jsonb_build_object('boq_items', boq_idx, 'lines', line_count));
  return est_id;
end $$;
