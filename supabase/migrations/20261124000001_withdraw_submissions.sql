-- Engineers can take back what they sent to the CEO by mistake (D-032).
--
-- Estimates:          submitted -> draft      (withdraw_estimate, estimate engineer)
--                     submitted -> voided     (discard_estimate now also allows submitted)
-- Purchase requests:  submitted -> returned   (withdraw_purchase_request, site engineer)
--   A withdrawn request is "returned" with no CEO return_reason, so the existing
--   revise-and-resubmit and cancel paths apply unchanged. The UI labels it "Withdrawn".
-- Only allowed while the CEO has not acted (status still submitted). The row lock and
-- version check make a withdraw and a CEO decision mutually exclusive.

create or replace function public.withdraw_estimate(p_id uuid, p_version integer)
returns void language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('engineer');
  est public.estimates;
  project_ public.projects;
begin
  select * into est from public.estimates where id = p_id for update;
  if est.id is null then raise exception 'Estimate not found.'; end if;
  if est.version <> p_version then perform public.raise_version_conflict(); end if;
  select * into project_ from public.projects where id = est.project_id;
  if project_.estimate_engineer_id <> actor then
    raise exception 'Only the assigned estimate engineer can withdraw this estimate.';
  end if;
  if project_.status <> 'planning' then raise exception 'The project is no longer in planning.'; end if;
  if est.status <> 'submitted' then
    raise exception 'The CEO has already reviewed this estimate, so it can no longer be withdrawn.';
  end if;
  update public.estimates set
    status = 'draft', submitted_at = null, version = version + 1
  where id = p_id;
  perform public.write_audit('estimate_withdrawn', 'estimate', p_id, est.project_id,
    jsonb_build_object('total', est.total));
end $$;

create or replace function public.discard_estimate(p_id uuid, p_version integer)
returns void language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('engineer');
  est public.estimates;
  project_ public.projects;
begin
  select * into est from public.estimates where id = p_id for update;
  if est.id is null then raise exception 'Estimate not found.'; end if;
  if est.version <> p_version then perform public.raise_version_conflict(); end if;
  if est.created_by <> actor then raise exception 'You can only discard your own estimate.'; end if;
  if est.status not in ('draft', 'returned', 'submitted') then
    raise exception 'Only draft, returned or unreviewed estimates can be discarded.';
  end if;
  if est.status = 'submitted' then
    select * into project_ from public.projects where id = est.project_id;
    if project_.estimate_engineer_id <> actor then
      raise exception 'Only the assigned estimate engineer can cancel this estimate.';
    end if;
  end if;
  update public.estimates set status = 'voided', version = version + 1 where id = p_id;
  perform public.write_audit('estimate_discarded', 'estimate', p_id, est.project_id,
    jsonb_build_object('from_status', est.status));
end $$;

create or replace function public.withdraw_purchase_request(p_id uuid, p_version integer)
returns void language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('engineer');
  row_ public.purchase_requests := public.lock_request(p_id, p_version);
  project_ public.projects;
begin
  select * into project_ from public.projects where id = row_.project_id;
  if project_.site_engineer_id <> actor then raise exception 'Only the site engineer can withdraw this request.'; end if;
  if row_.status <> 'submitted' then
    raise exception 'The CEO has already reviewed this request, so it can no longer be withdrawn.';
  end if;
  update public.purchase_requests set
    status = 'returned', return_reason = null, reviewed_by = null, reviewed_at = null, version = version + 1
  where id = p_id;
  perform public.write_audit('purchase_request_withdrawn', 'purchase_request', p_id, row_.project_id, '{}'::jsonb);
end $$;

revoke execute on function public.withdraw_estimate(uuid, integer) from public, anon;
revoke execute on function public.discard_estimate(uuid, integer) from public, anon;
revoke execute on function public.withdraw_purchase_request(uuid, integer) from public, anon;
grant execute on function public.withdraw_estimate(uuid, integer) to authenticated;
grant execute on function public.discard_estimate(uuid, integer) to authenticated;
grant execute on function public.withdraw_purchase_request(uuid, integer) to authenticated;
