-- Owner revisions of 2026-12-10, afternoon.
--
-- D-140  An estimator can ERASE a project they created, at any time, with everything in it: estimates,
--        purchase requests, orders, POs, deliveries, payments, expenses, progress, documents and their
--        notifications. Owner's decision, replacing "never hard-delete financial records" for this case.
--        Erasing needs the exact project name typed. One audit row is written (who, when, what was
--        erased); overtime requests are kept and only unlinked from the project (they are the workers').
-- D-141  Material formulas (D-133, D-136, D-137) are replaced by a notepad per material, per estimator:
--        free text where calculation lines show their answer. Existing formulas are copied into notes.

-- D-140 ----------------------------------------------------------------------------------------

-- What erasing would remove, for the confirm dialog. Only the project's creator (an estimator).
create or replace function public.project_erase_summary(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  actor uuid := public.require_role('estimator');
  project_ public.projects;
begin
  select * into project_ from public.projects where id = p_id;
  if project_.id is null or project_.created_by <> actor then
    raise exception 'Only the estimator who created this project can delete it.';
  end if;
  return jsonb_build_object(
    'name', project_.name,
    'status', project_.status,
    'estimates', (select count(*) from public.estimates where project_id = p_id),
    'lines', (select count(*) from public.estimate_items i join public.estimates e on e.id = i.estimate_id where e.project_id = p_id),
    'requests', (select count(*) from public.purchase_requests where project_id = p_id),
    'orders', (select count(*) from public.purchase_orders where project_id = p_id),
    'deliveries', (select count(*) from public.purchase_deliveries where project_id = p_id),
    'payments', (select count(*) from public.purchase_payments where project_id = p_id),
    'paid', (select coalesce(sum(amount), 0) from public.purchase_payments where project_id = p_id),
    'expenses', (select count(*) from public.expenses where project_id = p_id),
    'expense_total', (select coalesce(sum(amount), 0) from public.expenses where project_id = p_id),
    'progress', (select count(*) from public.progress_updates where project_id = p_id),
    'documents', (select count(*) from public.project_documents where project_id = p_id)
  );
end $$;

-- Erases the project and everything in it. Returns the stored files to remove, by bucket.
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
    jsonb_build_object('name', project_.name, 'status', project_.status, 'practice', project_.is_practice, 'erased', summary));
  return files;
end $$;

revoke execute on function public.project_erase_summary(uuid) from public, anon;
revoke execute on function public.erase_project(uuid, text) from public, anon;
grant execute on function public.project_erase_summary(uuid) to authenticated;
grant execute on function public.erase_project(uuid, text) to authenticated;

-- D-141 ----------------------------------------------------------------------------------------

create table public.material_notes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id),
  catalog_item_id uuid not null references public.cost_catalog_items (id),
  body text not null default '' check (char_length(body) <= 20000),
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, catalog_item_id)
);

create trigger material_notes_set_updated_at before update on public.material_notes
  for each row execute function public.set_updated_at();

alter table public.material_notes enable row level security;
create policy "notes readable by their owner" on public.material_notes
  for select to authenticated using (owner_id = auth.uid());
revoke all on public.material_notes from anon;
revoke insert, update, delete, truncate on public.material_notes from authenticated;
grant select on public.material_notes to authenticated;

-- Existing formulas become the first lines of the notepad.
insert into public.material_notes (owner_id, catalog_item_id, body)
select owner_id, catalog_item_id,
  'Formula (inputs: ' || array_to_string(inputs, ', ') || E')\n' || array_to_string(
    array(select i || ' = 0' from unnest(inputs) as i), E'\n') || E'\nquantity = ' || expression
from public.material_formulas
on conflict (owner_id, catalog_item_id) do nothing;

drop function if exists public.save_material_formula(uuid, integer, uuid, text[], text);
drop function if exists public.delete_material_formula(uuid, integer);
drop table if exists public.material_formulas;

-- Saves the estimator's (or CEO's) own notepad for a material. p_version null = first save.
create or replace function public.save_material_note(p_catalog_item_id uuid, p_version integer, p_body text)
returns integer language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('ceo', 'estimator');
  row_ public.material_notes;
begin
  if char_length(coalesce(p_body, '')) > 20000 then raise exception 'The notepad is too long (20,000 characters at most).'; end if;
  select * into row_ from public.material_notes where owner_id = actor and catalog_item_id = p_catalog_item_id for update;
  if row_.id is null then
    if p_version is not null then perform public.raise_version_conflict(); end if;
    if not exists (select 1 from public.cost_catalog_items where id = p_catalog_item_id) then
      raise exception 'Catalog item not found.';
    end if;
    insert into public.material_notes (owner_id, catalog_item_id, body) values (actor, p_catalog_item_id, coalesce(p_body, ''));
    return 1;
  end if;
  if p_version is distinct from row_.version then perform public.raise_version_conflict(); end if;
  update public.material_notes set body = coalesce(p_body, ''), version = version + 1 where id = row_.id;
  return row_.version + 1;
end $$;

revoke execute on function public.save_material_note(uuid, integer, text) from public, anon;
grant execute on function public.save_material_note(uuid, integer, text) to authenticated;
