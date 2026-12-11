-- Fix: deleting a project failed with 'record "project_" has no field "is_practice"'.
-- erase_project (20261210000003) wrote the practice flag in its audit row; that column was removed with
-- the tutorial (20261210000005, D-147). Same function, without that field.

create or replace function public.erase_project(p_id uuid, p_confirm_name text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('estimator');
  project_ public.projects;
  summary jsonb;
  files jsonb;
begin
  select * into project_ from public.projects where id = p_id for update;
  if project_.id is null or project_.created_by <> actor then
    raise exception 'Only the estimator who created this project can delete it.';
  end if;
  if trim(coalesce(p_confirm_name, '')) <> trim(project_.name) then
    raise exception 'Type the project name exactly to delete it.';
  end if;
  summary := public.project_erase_summary(p_id);

  files := jsonb_build_object(
    'project-documents', coalesce((select jsonb_agg(storage_path) from public.project_documents where project_id = p_id), '[]'::jsonb),
    'estimate-files', coalesce((select jsonb_agg(f.storage_path) from public.estimate_files f
      join public.estimates e on e.id = f.estimate_id where e.project_id = p_id), '[]'::jsonb),
    'site-request-photos', coalesce((select jsonb_agg(ph.storage_path) from public.purchase_request_photos ph
      join public.purchase_requests r on r.id = ph.request_id where r.project_id = p_id), '[]'::jsonb),
    'purchase-receipts', coalesce((select jsonb_agg(path) from (
        select file_path as path from public.purchase_order_pos where project_id = p_id
        union all select receipt_path from public.purchase_payments where project_id = p_id
      ) paths), '[]'::jsonb),
    'expense-proofs', coalesce((select jsonb_agg(proof_path) from public.expenses where project_id = p_id and proof_path is not null), '[]'::jsonb)
  );

  -- Children before parents (as in scripts/clear-data.mjs).
  delete from public.public_site_events where project_id = p_id;
  delete from public.notifications where project_id = p_id;
  delete from public.expense_allocations
  where expense_id in (select id from public.expenses where project_id = p_id)
     or boq_item_id in (select b.id from public.estimate_boq_items b join public.estimates e on e.id = b.estimate_id where e.project_id = p_id);
  delete from public.expenses where project_id = p_id;
  delete from public.purchase_payments where project_id = p_id;
  delete from public.purchase_order_pos where project_id = p_id;
  delete from public.purchase_deliveries where project_id = p_id;
  delete from public.purchase_orders where project_id = p_id;
  delete from public.purchase_request_photos where request_id in (select id from public.purchase_requests where project_id = p_id);
  delete from public.purchase_requests where project_id = p_id;
  update public.overtime_requests set project_id = null where project_id = p_id;
  delete from public.progress_updates where project_id = p_id;
  delete from public.project_documents where project_id = p_id;
  delete from public.estimate_files where estimate_id in (select id from public.estimates where project_id = p_id);
  update public.projects set approved_estimate_id = null where id = p_id;
  delete from public.estimates where project_id = p_id; -- BOQ items and lines go with it (on delete cascade)
  delete from public.projects where id = p_id;

  perform public.write_audit('project_erased', 'project', p_id, null,
    jsonb_build_object('name', project_.name, 'status', project_.status, 'erased', summary));
  return files;
end $$;

revoke execute on function public.erase_project(uuid, text) from public, anon;
grant execute on function public.erase_project(uuid, text) to authenticated;
