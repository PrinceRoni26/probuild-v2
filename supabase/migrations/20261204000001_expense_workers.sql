-- Labor entries record the number of workers; Accounting sees work done % (D-045, D-048).
--
-- - expenses.worker_count: required on labor entries (owner, 2026-12-04). Existing demo
--   labor rows have no count, so the check is NOT VALID (applies to new and changed rows).
-- - save_expense gains p_worker_count and rejects a labor period that overlaps another
--   labor entry on the same project (one entry per payroll period, D-045). The old
--   16-argument signature is dropped so callers cannot skip the worker count.
-- - project_work_done(): latest progress % per project for CEO, Accounting and the
--   project's engineers, without giving Accounting the Progress tab (D-046).

alter table public.expenses
  add column worker_count integer check (worker_count is null or worker_count between 1 and 999);
alter table public.expenses
  add constraint expenses_labor_workers check (category <> 'labor' or worker_count is not null) not valid;

drop function public.save_expense(uuid, integer, uuid, public.expense_category, date, date, numeric, date, text, text, text, text, jsonb, text, text, text);

-- Creates (p_version null) or revises an expense. Either way it goes to the CEO.
create or replace function public.save_expense(
  p_id uuid, p_version integer, p_project_id uuid, p_category public.expense_category,
  p_period_start date, p_period_end date, p_amount numeric, p_expense_date date,
  p_payee text, p_reference_no text, p_description text, p_notes text, p_allocations jsonb,
  p_proof_path text, p_proof_file_name text, p_proof_mime_type text, p_worker_count integer
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('accounting');
  row_ public.expenses;
  project_ public.projects;
  prefix text;
  is_new boolean := p_version is null;
begin
  if p_id is null then raise exception 'A record reference is missing.'; end if;
  if p_category is null then raise exception 'Choose a category.'; end if;
  if public.is_overhead_category(p_category) <> (p_project_id is null) then
    raise exception '%', case when p_project_id is null
      then 'Choose the project this expense is for.' else 'Company overhead is not tied to a project.' end;
  end if;
  if p_project_id is not null then
    project_ := public.require_project_status(p_project_id, 'active', 'on_hold', 'completed');
  end if;
  if p_amount is null or round(p_amount, 2) <= 0 then raise exception 'The amount must be more than zero.'; end if;
  if p_expense_date is null or p_expense_date > public.manila_today() then
    raise exception 'The expense date cannot be in the future.';
  end if;
  if p_category = 'labor' then
    if p_period_start is null or p_period_end is null then raise exception 'Enter the payroll period (from and to).'; end if;
    if p_period_end < p_period_start then raise exception 'The payroll period ends before it starts.'; end if;
    if p_period_end - p_period_start > 31 then raise exception 'A payroll period can be at most one month.'; end if;
    if p_worker_count is null or p_worker_count < 1 or p_worker_count > 999 then
      raise exception 'Enter the number of workers paid in this period (1 to 999).';
    end if;
    -- One labor entry per payroll period per project: periods may not overlap.
    if exists (
      select 1 from public.expenses e
      where e.project_id = p_project_id and e.category = 'labor' and e.status <> 'voided' and e.id <> p_id
        and daterange(e.period_start, e.period_end, '[]') && daterange(p_period_start, p_period_end, '[]')
    ) then
      raise exception 'Labor for part of this period is already entered on this project. Check the dates, or fix the existing entry.';
    end if;
  end if;
  if p_category = 'other_overhead' and nullif(trim(p_description), '') is null then
    raise exception 'Describe what this overhead expense is.';
  end if;

  prefix := coalesce(p_project_id::text, 'overhead') || '/' || p_id::text || '/';
  if p_proof_path is not null and p_proof_path not like prefix || '%' then
    raise exception 'The proof file is missing or invalid.';
  end if;

  if is_new then
    if p_proof_path is null then raise exception 'Attach the proof (receipt, invoice or payroll summary).'; end if;
    if exists (select 1 from public.expenses where id = p_id) then raise exception 'This expense was already saved. Reload.'; end if;
    insert into public.expenses (
      id, project_id, category, period_start, period_end, amount, expense_date, payee, reference_no, description, notes,
      proof_path, proof_file_name, proof_mime_type, created_by, worker_count
    ) values (
      p_id, p_project_id, p_category,
      case when p_category = 'labor' or public.is_overhead_category(p_category) then p_period_start end,
      case when p_category = 'labor' or public.is_overhead_category(p_category) then p_period_end end,
      round(p_amount, 2), p_expense_date, nullif(trim(p_payee), ''), nullif(trim(p_reference_no), ''),
      nullif(trim(p_description), ''), nullif(trim(p_notes), ''),
      p_proof_path, left(p_proof_file_name, 255), p_proof_mime_type, actor,
      case when p_category = 'labor' then p_worker_count end
    ) returning * into row_;
  else
    select * into row_ from public.expenses where id = p_id for update;
    if row_.id is null then raise exception 'Expense not found.'; end if;
    if row_.version <> p_version then perform public.raise_version_conflict(); end if;
    if row_.status not in ('submitted', 'returned') then
      raise exception 'Only expenses waiting for the CEO or returned can be changed.';
    end if;
    if row_.project_id is distinct from p_project_id then
      raise exception 'The project of an expense cannot change. Cancel it and add a new one.';
    end if;
    update public.expenses set
      category = p_category,
      period_start = case when p_category = 'labor' or public.is_overhead_category(p_category) then p_period_start end,
      period_end = case when p_category = 'labor' or public.is_overhead_category(p_category) then p_period_end end,
      amount = round(p_amount, 2), expense_date = p_expense_date,
      worker_count = case when p_category = 'labor' then p_worker_count end,
      payee = nullif(trim(p_payee), ''), reference_no = nullif(trim(p_reference_no), ''),
      description = nullif(trim(p_description), ''), notes = nullif(trim(p_notes), ''),
      proof_path = coalesce(p_proof_path, proof_path),
      proof_file_name = case when p_proof_path is null then proof_file_name else left(p_proof_file_name, 255) end,
      proof_mime_type = case when p_proof_path is null then proof_mime_type else p_proof_mime_type end,
      status = 'submitted', submitted_at = now(), reviewed_by = null, reviewed_at = null,
      return_reason = null, version = version + 1
    where id = p_id returning * into row_;
  end if;

  perform public.write_expense_allocations(row_, project_, p_allocations);
  perform public.write_audit(case when is_new then 'expense_submitted' else 'expense_resubmitted' end,
    'expense', row_.id, row_.project_id,
    jsonb_build_object('category', p_category, 'amount', round(p_amount, 2), 'workers', p_worker_count,
      'allocations', p_allocations));
  return row_.id;
end $$;

-- Latest work done per project (non-voided progress updates). ------------------------------

create or replace function public.project_work_done(p_project_ids uuid[])
returns table (project_id uuid, overall_percent numeric, progress_date date)
language sql stable security definer set search_path = public as $$
  select distinct on (p.project_id) p.project_id, p.overall_percent, p.progress_date
  from public.progress_updates p
  where p.project_id = any(p_project_ids)
    and p.voided_at is null
    and public.has_role('ceo', 'accounting', 'engineer')
    and public.can_read_project(p.project_id)
  order by p.project_id, p.progress_date desc, p.created_at desc
$$;

-- Privileges -------------------------------------------------------------------------------

revoke execute on function public.save_expense(uuid, integer, uuid, public.expense_category, date, date, numeric, date, text, text, text, text, jsonb, text, text, text, integer) from public, anon;
grant execute on function public.save_expense(uuid, integer, uuid, public.expense_category, date, date, numeric, date, text, text, text, text, jsonb, text, text, text, integer) to authenticated;
revoke execute on function public.project_work_done(uuid[]) from public, anon;
grant execute on function public.project_work_done(uuid[]) to authenticated;
