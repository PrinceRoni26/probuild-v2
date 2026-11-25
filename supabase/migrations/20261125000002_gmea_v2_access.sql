-- GMEA on V2 access rules (D-043).
-- The old GMEA RPCs take p_actor and were called with the service-role key. In V2
-- (D-015 / Q-2) RPCs identify the actor with auth.uid() and are called with the user's
-- session client. So:
--   1. The old p_actor RPCs become internal: no role may execute them directly.
--   2. Each gets a gmea_* wrapper without p_actor that passes auth.uid(), writes an
--      audit row, and is granted to authenticated only.
--   3. Writes the old app made straight to tables get their own gmea_* RPCs.
-- GMEA keeps hard delete (owner decision, D-043), unlike other V2 financial records.

-- Helpers --------------------------------------------------------------------------

create or replace function public.gmea_require_actor(p_write boolean default true)
returns uuid language plpgsql stable security definer set search_path = public as $$
declare v_actor uuid := auth.uid();
begin
  if v_actor is null then
    raise exception 'Sign in again to continue.' using errcode = '28000';
  end if;
  if not exists (
    select 1 from public.profiles
    where id = v_actor and is_active
      and role::text = any (case when p_write then array['gmea'] else array['gmea','ceo'] end)
  ) then
    raise exception 'Only an active GMEA account can change GMEA records.' using errcode = '42501';
  end if;
  return v_actor;
end $$;

create or replace function public.gmea_audit(p_action text, p_entity text, p_id uuid, p_payload jsonb default '{}'::jsonb)
returns void language sql security definer set search_path = public as $$
  -- GMEA ids are not construction project ids, so project_id stays null.
  select public.write_audit(p_action, p_entity, p_id, null, coalesce(p_payload, '{}'::jsonb));
$$;

-- Lock down the old p_actor RPCs --------------------------------------------------

do $$
declare f text;
begin
  foreach f in array array[
    'public.mutate_gmea_project(uuid,uuid,integer,jsonb)',
    'public.mutate_gmea_project_core(uuid,uuid,integer,jsonb)',
    'public.mutate_gmea_project_without_status(uuid,uuid,integer,jsonb)',
    'public.mutate_gmea_project_without_tax(uuid,uuid,integer,jsonb)',
    'public.mark_gmea_expense_viewed(uuid,uuid,uuid)',
    'public.mutate_gmea_rental(uuid,uuid,integer,jsonb)',
    'public.mutate_gmea_rental_assignment(uuid,uuid,integer,jsonb)',
    'public.mutate_gmea_rental_collection(uuid,uuid,integer,jsonb)',
    'public.mutate_gmea_rental_equipment(uuid,uuid,integer,jsonb)',
    'public.mutate_gmea_rental_expense(uuid,uuid,integer,jsonb)',
    'public.mutate_gmea_rental_worker(uuid,uuid,integer,jsonb)',
    'public.mark_gmea_rental_expense_viewed(uuid,uuid)',
    'public.import_gmea_rental_history_record(uuid,jsonb)',
    'public.import_gmea_customer_income(uuid,jsonb)',
    'public.save_gmea_customer_income(uuid,jsonb)',
    'public.create_gmea_customer_expense(uuid,text,jsonb)',
    'public.notify_ceos_of_gmea_rental_expense()'
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;

-- Wrappers for the old RPCs (actor = auth.uid()) ------------------------------------

create or replace function public.gmea_mutate_project(p_project uuid, p_version integer, p_command jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  v_id := public.mutate_gmea_project(public.gmea_require_actor(), p_project, p_version, p_command);
  perform public.gmea_audit('gmea.project.' || coalesce(p_command->>'kind', 'change'), 'gmea_project', v_id,
    jsonb_build_object('version', p_version, 'entity_id', p_command->'value'->>'id'));
  return v_id;
end $$;

create or replace function public.gmea_mark_expense_viewed(p_project uuid, p_expense uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  -- The old RPC checks that the actor is an active CEO.
  perform public.mark_gmea_expense_viewed(auth.uid(), p_project, p_expense);
end $$;

create or replace function public.gmea_mutate_rental(p_rental uuid, p_version integer, p_command jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  v_id := public.mutate_gmea_rental(public.gmea_require_actor(), p_rental, p_version, p_command);
  perform public.gmea_audit('gmea.rental.' || coalesce(p_command->>'kind', 'change'), 'gmea_rental', v_id,
    jsonb_build_object('version', p_version));
  return v_id;
end $$;

create or replace function public.gmea_mutate_rental_assignment(p_rental uuid, p_version integer, p_command jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  v_id := public.mutate_gmea_rental_assignment(public.gmea_require_actor(), p_rental, p_version, p_command);
  perform public.gmea_audit('gmea.rental_assignment.' || coalesce(p_command->>'kind', 'change'), 'gmea_rental', p_rental,
    jsonb_build_object('version', p_version, 'assignment_id', p_command->>'assignment_id'));
  return v_id;
end $$;

create or replace function public.gmea_mutate_rental_collection(p_rental uuid, p_version integer, p_command jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  v_id := public.mutate_gmea_rental_collection(public.gmea_require_actor(), p_rental, p_version, p_command);
  perform public.gmea_audit('gmea.rental_collection.' || coalesce(p_command->>'kind', 'change'), 'gmea_rental', p_rental,
    jsonb_build_object('version', p_version, 'payment_id', p_command->>'payment_id', 'reason', p_command->>'reason'));
  return v_id;
end $$;

create or replace function public.gmea_mutate_rental_equipment(p_equipment uuid, p_version integer, p_command jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  v_id := public.mutate_gmea_rental_equipment(public.gmea_require_actor(), p_equipment, p_version, p_command);
  perform public.gmea_audit('gmea.equipment.' || coalesce(p_command->>'kind', 'change'), 'gmea_rental_equipment', v_id,
    jsonb_build_object('version', p_version));
  return v_id;
end $$;

create or replace function public.gmea_mutate_rental_expense(p_expense uuid, p_version integer, p_command jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  v_id := public.mutate_gmea_rental_expense(public.gmea_require_actor(), p_expense, p_version, p_command);
  perform public.gmea_audit('gmea.rental_expense.' || coalesce(p_command->>'kind', 'change'), 'gmea_rental_expense',
    coalesce(v_id, p_expense), jsonb_build_object('version', p_version, 'reason', p_command->>'reason'));
  return v_id;
end $$;

create or replace function public.gmea_mutate_rental_worker(p_worker uuid, p_version integer, p_command jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  v_id := public.mutate_gmea_rental_worker(public.gmea_require_actor(), p_worker, p_version, p_command);
  perform public.gmea_audit('gmea.rental_worker.' || coalesce(p_command->>'kind', 'change'), 'gmea_rental_worker', v_id,
    jsonb_build_object('version', p_version));
  return v_id;
end $$;

create or replace function public.gmea_mark_rental_expense_viewed(p_expense uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  -- The old RPC checks that the actor is an active CEO.
  perform public.mark_gmea_rental_expense_viewed(auth.uid(), p_expense);
end $$;

create or replace function public.gmea_import_rental_history_record(p_record jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  v_id := public.import_gmea_rental_history_record(public.gmea_require_actor(), p_record);
  perform public.gmea_audit('gmea.rental_history.import', 'gmea_rental_historical_income', v_id, '{}'::jsonb);
  return v_id;
end $$;

create or replace function public.gmea_import_customer_income(p_batch jsonb)
returns text language plpgsql security definer set search_path = public as $$
declare v_hash text;
begin
  v_hash := public.import_gmea_customer_income(public.gmea_require_actor(), p_batch);
  perform public.gmea_audit('gmea.customer_income.import', 'gmea_rental_income_import', null,
    jsonb_build_object('source_hash', v_hash, 'source_name', p_batch->>'source_name'));
  return v_hash;
end $$;

create or replace function public.gmea_save_customer_income(p_input jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  v_id := public.save_gmea_customer_income(public.gmea_require_actor(), p_input);
  perform public.gmea_audit('gmea.customer_income.save', 'gmea_rental_customer_income', v_id, '{}'::jsonb);
  return v_id;
end $$;

create or replace function public.gmea_create_customer_expense(p_record text, p_command jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  v_id := public.create_gmea_customer_expense(public.gmea_require_actor(), p_record, p_command);
  perform public.gmea_audit('gmea.customer_expense.create', 'gmea_rental_expense', v_id,
    jsonb_build_object('income_record_id', p_record));
  return v_id;
end $$;

-- New RPCs for writes the old app made directly on tables ---------------------------

-- Reusable supplier / method / invoice-name suggestions. p_options: [{field, value}].
create or replace function public.gmea_remember_input_options(p_options jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare v_option jsonb;
begin
  perform public.gmea_require_actor();
  if jsonb_typeof(p_options) <> 'array' or jsonb_array_length(p_options) > 10 then
    raise exception 'Invalid input suggestions.' using errcode = '22023';
  end if;
  for v_option in select * from jsonb_array_elements(p_options) loop
    insert into public.gmea_expense_options (field, value)
    values (v_option->>'field', btrim(v_option->>'value'))
    on conflict do nothing; -- the unique index ignores letter case
  end loop;
end $$;

-- Create (p_version null) or update an operation expense. The client generates the id,
-- so a retried create returns the saved row with already_added = true.
create or replace function public.gmea_save_operation_expense(p_version integer, p_value jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_actor uuid := public.gmea_require_actor();
  v_id uuid := (p_value->>'id')::uuid;
  v_row public.gmea_operation_expenses;
  v_already boolean := false;
begin
  if p_version is null then
    select * into v_row from public.gmea_operation_expenses where id = v_id for update;
    if found then
      if v_row.created_by = v_actor and v_row.date = (p_value->>'date')::date
        and v_row.category = p_value->>'category' and v_row.description = p_value->>'description'
        and v_row.amount = (p_value->>'amount')::numeric and v_row.payee = p_value->>'payee'
        and v_row.method = p_value->>'method' and v_row.reference = p_value->>'reference'
        and v_row.notes = p_value->>'notes' then
        v_already := true;
      else
        raise exception 'This operation expense changed. Reload before saving.' using errcode = '40001';
      end if;
    else
      insert into public.gmea_operation_expenses
        (id, date, category, description, amount, payee, method, reference, notes, created_by, updated_by)
      values (v_id, (p_value->>'date')::date, p_value->>'category', p_value->>'description',
        (p_value->>'amount')::numeric, coalesce(p_value->>'payee', ''), coalesce(p_value->>'method', ''),
        coalesce(p_value->>'reference', ''), coalesce(p_value->>'notes', ''), v_actor, v_actor)
      returning * into v_row;
      perform public.gmea_audit('gmea.operation_expense.create', 'gmea_operation_expense', v_id, '{}'::jsonb);
    end if;
  else
    update public.gmea_operation_expenses set
      date = (p_value->>'date')::date, category = p_value->>'category', description = p_value->>'description',
      amount = (p_value->>'amount')::numeric, payee = coalesce(p_value->>'payee', ''),
      method = coalesce(p_value->>'method', ''), reference = coalesce(p_value->>'reference', ''),
      notes = coalesce(p_value->>'notes', ''), version = version + 1, updated_by = v_actor, updated_at = now()
    where id = v_id and version = p_version
    returning * into v_row;
    if not found then
      raise exception 'This operation expense changed. Reload before saving.' using errcode = '40001';
    end if;
    perform public.gmea_audit('gmea.operation_expense.update', 'gmea_operation_expense', v_id,
      jsonb_build_object('version', p_version));
  end if;
  return to_jsonb(v_row) || jsonb_build_object('alreadyAdded', v_already);
end $$;

create or replace function public.gmea_delete_operation_expense(p_id uuid, p_version integer)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_row public.gmea_operation_expenses;
begin
  perform public.gmea_require_actor();
  delete from public.gmea_operation_expenses where id = p_id and version = p_version returning * into v_row;
  if not found then
    raise exception 'This operation expense changed or was already deleted. Reload before trying again.' using errcode = '40001';
  end if;
  perform public.gmea_audit('gmea.operation_expense.delete', 'gmea_operation_expense', p_id, to_jsonb(v_row));
  return p_id;
end $$;

-- Hard delete of a rental or an equipment record (old behaviour, kept by decision D-043).
create or replace function public.gmea_delete_rental_record(p_kind text, p_id uuid, p_version integer)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_row jsonb;
begin
  perform public.gmea_require_actor();
  if p_kind = 'rental' then
    delete from public.gmea_rentals r where r.id = p_id and r.version = p_version returning to_jsonb(r) into v_row;
  elsif p_kind = 'equipment' then
    begin
      delete from public.gmea_rental_equipment e where e.id = p_id and e.version = p_version returning to_jsonb(e) into v_row;
    exception when foreign_key_violation then
      raise exception 'This equipment is linked to rental or expense records. Deactivate it instead, or remove its linked records first.'
        using errcode = '23503';
    end;
  else
    raise exception 'Invalid record type.' using errcode = '22023';
  end if;
  if v_row is null then
    raise exception 'This record changed or was already deleted. Reload before trying again.' using errcode = '40001';
  end if;
  perform public.gmea_audit('gmea.' || p_kind || '.delete', 'gmea_' || p_kind, p_id, v_row);
  return p_id;
end $$;

-- Edit the client/location shown for a rental in the income list.
create or replace function public.gmea_update_rental_customer(p_id uuid, p_version integer, p_client text, p_location text)
returns uuid language plpgsql security definer set search_path = public as $$
begin
  perform public.gmea_require_actor();
  update public.gmea_rentals set customer_name = btrim(p_client), site_location = btrim(p_location),
    version = version + 1, updated_at = now()
  where id = p_id and version = p_version;
  if not found then
    raise exception 'This rental changed. Reload before saving.' using errcode = '40001';
  end if;
  perform public.gmea_audit('gmea.rental.update_customer', 'gmea_rental', p_id, jsonb_build_object('version', p_version));
  return p_id;
end $$;

-- Edit or delete a customer-entered income record. The amount may not drop below
-- the payments already posted on it.
create or replace function public.gmea_edit_customer_income(
  p_id uuid, p_version integer, p_remove boolean,
  p_client text, p_location text, p_service text, p_charge numeric
) returns uuid language plpgsql security definer set search_path = public as $$
declare v_row public.gmea_rental_customer_income; v_collected numeric;
begin
  perform public.gmea_require_actor();
  select * into v_row from public.gmea_rental_customer_income where id = p_id for update;
  if not found or v_row.version <> p_version then
    raise exception 'This income record changed or was deleted. Reload before trying again.' using errcode = '40001';
  end if;
  if p_remove then
    delete from public.gmea_rental_customer_income where id = p_id;
    perform public.gmea_audit('gmea.customer_income.delete', 'gmea_rental_customer_income', p_id, to_jsonb(v_row));
    return p_id;
  end if;
  select coalesce(sum((p->>'amount')::numeric), 0) into v_collected
  from jsonb_array_elements(v_row.payments) p where p->>'status' = 'posted';
  if p_charge is null or round(p_charge, 2) < v_collected then
    raise exception 'The rental amount cannot be less than received payments.' using errcode = '22023';
  end if;
  update public.gmea_rental_customer_income set client = btrim(p_client), location = btrim(p_location),
    service = btrim(coalesce(p_service, '')), total_amount = round(p_charge, 2),
    version = version + 1, updated_at = now()
  where id = p_id;
  perform public.gmea_audit('gmea.customer_income.update', 'gmea_rental_customer_income', p_id,
    jsonb_build_object('version', p_version));
  return p_id;
end $$;

-- Replace the records of an imported income workbook (edit/delete of a historical row).
-- Compare-and-swap on records[0].importRevision so concurrent edits cannot overwrite
-- each other; the row set (ids and order) must stay the same.
create or replace function public.gmea_replace_income_import_records(
  p_source_hash text, p_expected_revision text, p_records jsonb
) returns text language plpgsql security definer set search_path = public as $$
declare v_old jsonb;
begin
  perform public.gmea_require_actor();
  select records into v_old from public.gmea_rental_income_imports where source_hash = p_source_hash for update;
  if not found or (v_old->0->>'importRevision') is distinct from p_expected_revision then
    raise exception 'This income import changed. Reload before trying again.' using errcode = '40001';
  end if;
  if jsonb_typeof(p_records) <> 'array' or jsonb_array_length(p_records) <> jsonb_array_length(v_old)
    or exists (
      select 1 from jsonb_array_elements(v_old) with ordinality o(r, i)
      join jsonb_array_elements(p_records) with ordinality n(r, i) using (i)
      where o.r->>'id' is distinct from n.r->>'id'
    ) then
    raise exception 'Invalid income import update.' using errcode = '22023';
  end if;
  update public.gmea_rental_income_imports set records = p_records where source_hash = p_source_hash;
  perform public.gmea_audit('gmea.income_import.update', 'gmea_rental_income_import', null,
    jsonb_build_object('source_hash', p_source_hash));
  return p_source_hash;
end $$;

-- After a historical workbook import, its expense notifications are marked read.
create or replace function public.gmea_mark_rental_expense_notifications_read(p_expense_ids uuid[])
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.gmea_require_actor();
  if coalesce(array_length(p_expense_ids, 1), 0) > 5000 then
    raise exception 'Too many records at once.' using errcode = '22023';
  end if;
  update public.gmea_rental_expense_notifications set read_at = now()
  where expense_id = any (p_expense_ids) and read_at is null;
end $$;

-- Grants: wrappers and new RPCs only to signed-in users -----------------------------

do $$
declare f text;
begin
  foreach f in array array[
    'public.gmea_require_actor(boolean)',
    'public.gmea_audit(text,text,uuid,jsonb)'
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
  foreach f in array array[
    'public.gmea_mutate_project(uuid,integer,jsonb)',
    'public.gmea_mark_expense_viewed(uuid,uuid)',
    'public.gmea_mutate_rental(uuid,integer,jsonb)',
    'public.gmea_mutate_rental_assignment(uuid,integer,jsonb)',
    'public.gmea_mutate_rental_collection(uuid,integer,jsonb)',
    'public.gmea_mutate_rental_equipment(uuid,integer,jsonb)',
    'public.gmea_mutate_rental_expense(uuid,integer,jsonb)',
    'public.gmea_mutate_rental_worker(uuid,integer,jsonb)',
    'public.gmea_mark_rental_expense_viewed(uuid)',
    'public.gmea_import_rental_history_record(jsonb)',
    'public.gmea_import_customer_income(jsonb)',
    'public.gmea_save_customer_income(jsonb)',
    'public.gmea_create_customer_expense(text,jsonb)',
    'public.gmea_remember_input_options(jsonb)',
    'public.gmea_save_operation_expense(integer,jsonb)',
    'public.gmea_delete_operation_expense(uuid,integer)',
    'public.gmea_delete_rental_record(text,uuid,integer)',
    'public.gmea_update_rental_customer(uuid,integer,text,text)',
    'public.gmea_edit_customer_income(uuid,integer,boolean,text,text,text,numeric)',
    'public.gmea_replace_income_import_records(text,text,jsonb)',
    'public.gmea_mark_rental_expense_notifications_read(uuid[])'
  ] loop
    execute format('revoke all on function %s from public, anon, service_role', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

-- Tables: no direct writes for signed-in users (old grants were select-only already).
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' and tablename like 'gmea\_%' loop
    execute format('revoke insert, update, delete, truncate on public.%I from anon, authenticated', t);
  end loop;
end $$;
