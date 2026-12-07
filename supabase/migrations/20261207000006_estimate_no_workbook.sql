-- D-056: the Excel estimate upload is removed. Estimators build the estimate in the app
-- (D-055), so submitting no longer needs a workbook. Existing workbooks stay viewable.

create or replace function public.submit_estimate(p_id uuid, p_version integer)
returns void language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('estimator');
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
  update public.estimates set
    status = 'submitted', submitted_at = now(), return_reason = null,
    reviewed_by = null, reviewed_at = null, version = version + 1
  where id = p_id;
  perform public.write_audit('estimate_submitted', 'estimate', p_id, est.project_id,
    jsonb_build_object('total', est.total));
end $$;
