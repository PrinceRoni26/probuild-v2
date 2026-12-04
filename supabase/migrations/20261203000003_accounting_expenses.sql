-- Accounting: project expenses and company overhead, approved by the CEO (D-045, D-046).
--
-- Expense (Accounting adds it with a proof file; it counts only once the CEO approves)
--   submitted -> approved | returned (CEO, reason required)
--   returned  -> submitted (Accounting revises and resubmits)
--   submitted/returned -> voided (Accounting cancels its own entry, reason required)
--   approved  -> voided (CEO only, reason required). Never deleted.
--
-- Project expenses are tied to the approved estimate so the Costs tab compares planned vs
-- actual per line:
--   labor          one total per payroll period, split across the estimate's labor lines
--                  (the split must add up to the total)
--   subcontractor  one subcontract line
--   equipment / permits_misc  one estimate line, or a whole BOQ scope when no line fits
-- Company overhead has no project and no estimate link.
-- Allocation rows of an expense that is not yet approved are rewritten when it is revised
-- (the audit row keeps the previous split); approved allocations never change.

create type public.expense_category as enum (
  'labor', 'subcontractor', 'equipment', 'permits_misc',
  'office_rent', 'admin_salaries', 'utilities', 'office_supplies', 'other_overhead'
);
create type public.expense_status as enum ('submitted', 'returned', 'approved', 'voided');

create sequence public.expense_number_seq;

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  expense_no bigint not null default nextval('public.expense_number_seq') unique,
  project_id uuid references public.projects(id),
  category public.expense_category not null,
  period_start date,
  period_end date,
  amount numeric(14,2) not null check (amount > 0),
  expense_date date not null,
  payee text check (payee is null or char_length(payee) <= 200),
  reference_no text check (reference_no is null or char_length(reference_no) <= 100),
  description text check (description is null or char_length(description) <= 300),
  notes text check (notes is null or char_length(notes) <= 1000),
  proof_path text not null unique,
  proof_file_name text not null check (char_length(proof_file_name) between 1 and 255),
  proof_mime_type text not null,
  status public.expense_status not null default 'submitted',
  submitted_at timestamptz not null default now(),
  created_by uuid not null references public.profiles(id),
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  return_reason text check (return_reason is null or char_length(return_reason) <= 1000),
  voided_by uuid references public.profiles(id),
  voided_at timestamptz,
  void_reason text check (void_reason is null or char_length(void_reason) <= 1000),
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint expenses_scope check (
    (project_id is null) = (category in ('office_rent', 'admin_salaries', 'utilities', 'office_supplies', 'other_overhead'))
  ),
  constraint expenses_labor_period check (category <> 'labor' or (period_start is not null and period_end is not null)),
  constraint expenses_period_order check (period_start is null or period_end is null or period_end >= period_start),
  constraint expenses_other_described check (category <> 'other_overhead' or description is not null),
  constraint expenses_returned_reason check (status <> 'returned' or return_reason is not null),
  constraint expenses_void check ((status = 'voided') = (voided_at is not null and voided_by is not null and void_reason is not null))
);

create index expenses_project_idx on public.expenses (project_id, status, expense_date desc);
create index expenses_status_idx on public.expenses (status, submitted_at desc);
create trigger expenses_set_updated_at before update on public.expenses
  for each row execute function public.set_updated_at();

create table public.expense_allocations (
  id uuid primary key default gen_random_uuid(),
  expense_id uuid not null references public.expenses(id),
  boq_item_id uuid not null references public.estimate_boq_items(id),
  estimate_item_id uuid references public.estimate_items(id),
  amount numeric(14,2) not null check (amount > 0)
);

create index expense_allocations_expense_idx on public.expense_allocations (expense_id);
create index expense_allocations_item_idx on public.expense_allocations (estimate_item_id);
create unique index expense_allocations_line_uidx on public.expense_allocations (expense_id, estimate_item_id)
  where estimate_item_id is not null;

alter table public.expenses enable row level security;
alter table public.expense_allocations enable row level security;

-- What engineers and foremen see of approved expenses is still open (D-045): CEO and
-- Accounting only for now.
create policy "expenses readable by ceo and accounting" on public.expenses
  for select to authenticated using (public.has_role('ceo', 'accounting'));
create policy "expense allocations readable by ceo and accounting" on public.expense_allocations
  for select to authenticated using (public.has_role('ceo', 'accounting'));

-- Helpers ----------------------------------------------------------------------------------

create or replace function public.is_overhead_category(p_category public.expense_category)
returns boolean language sql immutable as $$
  select p_category in ('office_rent', 'admin_salaries', 'utilities', 'office_supplies', 'other_overhead')
$$;

-- Checks the estimate split and writes the allocation rows. Caller holds the expense lock.
create or replace function public.write_expense_allocations(
  p_expense public.expenses, p_project public.projects, p_allocations jsonb
) returns void language plpgsql security definer set search_path = public as $$
declare
  entry jsonb;
  item public.estimate_items;
  boq public.estimate_boq_items;
  entry_amount numeric;
  total numeric := 0;
  rows_ integer := coalesce(jsonb_array_length(p_allocations), 0);
begin
  delete from public.expense_allocations where expense_id = p_expense.id;
  if p_expense.project_id is null then
    if rows_ > 0 then raise exception 'Company overhead is not tied to an estimate line.'; end if;
    return;
  end if;
  if p_project.approved_estimate_id is null then
    raise exception 'This project has no approved estimate to tie the expense to.';
  end if;
  if rows_ = 0 then
    raise exception '%', case when p_expense.category = 'labor'
      then 'Choose the labor line(s) this payroll is for.' else 'Choose the estimate line or scope this expense is for.' end;
  end if;
  if p_expense.category <> 'labor' and rows_ <> 1 then
    raise exception 'Tie this expense to one estimate line or scope.';
  end if;

  for entry in select * from jsonb_array_elements(p_allocations) loop
    item := null;
    boq := null;
    entry_amount := case when p_expense.category = 'labor' then round((entry->>'amount')::numeric, 2) else p_expense.amount end;
    if entry_amount is null or entry_amount <= 0 then raise exception 'Each labor line needs an amount more than zero.'; end if;

    if nullif(entry->>'estimate_item_id', '') is not null then
      select i.* into item from public.estimate_items i
      where i.id = (entry->>'estimate_item_id')::uuid and i.estimate_id = p_project.approved_estimate_id;
      if item.id is null then raise exception 'That line is not part of the approved estimate.'; end if;
      select * into boq from public.estimate_boq_items where id = item.boq_item_id;
    elsif nullif(entry->>'boq_item_id', '') is not null then
      select * into boq from public.estimate_boq_items
      where id = (entry->>'boq_item_id')::uuid and estimate_id = p_project.approved_estimate_id;
      if boq.id is null then raise exception 'That scope is not part of the approved estimate.'; end if;
    else
      raise exception 'Choose the estimate line or scope this expense is for.';
    end if;

    if p_expense.category = 'labor' and (item.id is null or item.category <> 'labor') then
      raise exception 'Labor is tied to the estimate''s labor lines.';
    end if;
    if p_expense.category = 'subcontractor' and (item.id is null or item.category <> 'subcontract') then
      raise exception 'Subcontractor payments are tied to a subcontract line of the estimate.';
    end if;
    if p_expense.category in ('equipment', 'permits_misc') and item.id is not null and item.category in ('labor', 'subcontract') then
      raise exception 'Use a labor or subcontractor expense for that line.';
    end if;

    insert into public.expense_allocations (expense_id, boq_item_id, estimate_item_id, amount)
    values (p_expense.id, boq.id, item.id, entry_amount);
    total := total + entry_amount;
  end loop;

  if total <> p_expense.amount then
    raise exception 'The labor lines add up to ₱%, but the total is ₱%. Make them match.',
      to_char(total, 'FM999,999,999,990.00'), to_char(p_expense.amount, 'FM999,999,999,990.00');
  end if;
exception
  when unique_violation then raise exception 'Each labor line can be used only once.';
end $$;

-- RPCs (Accounting) -------------------------------------------------------------------------

-- Creates (p_version null) or revises an expense. Either way it goes to the CEO.
create or replace function public.save_expense(
  p_id uuid, p_version integer, p_project_id uuid, p_category public.expense_category,
  p_period_start date, p_period_end date, p_amount numeric, p_expense_date date,
  p_payee text, p_reference_no text, p_description text, p_notes text, p_allocations jsonb,
  p_proof_path text, p_proof_file_name text, p_proof_mime_type text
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
      proof_path, proof_file_name, proof_mime_type, created_by
    ) values (
      p_id, p_project_id, p_category,
      case when p_category = 'labor' or public.is_overhead_category(p_category) then p_period_start end,
      case when p_category = 'labor' or public.is_overhead_category(p_category) then p_period_end end,
      round(p_amount, 2), p_expense_date, nullif(trim(p_payee), ''), nullif(trim(p_reference_no), ''),
      nullif(trim(p_description), ''), nullif(trim(p_notes), ''),
      p_proof_path, left(p_proof_file_name, 255), p_proof_mime_type, actor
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
    jsonb_build_object('category', p_category, 'amount', round(p_amount, 2), 'allocations', p_allocations));
  return row_.id;
end $$;

-- CEO approves, or returns with a reason.
create or replace function public.review_expense(p_id uuid, p_version integer, p_decision text, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('ceo');
  row_ public.expenses;
begin
  select * into row_ from public.expenses where id = p_id for update;
  if row_.id is null then raise exception 'Expense not found.'; end if;
  if row_.version <> p_version then perform public.raise_version_conflict(); end if;
  if row_.status <> 'submitted' then raise exception 'This expense is not waiting for approval.'; end if;
  if p_decision = 'approve' then
    update public.expenses set status = 'approved', reviewed_by = actor, reviewed_at = now(), return_reason = null,
      version = version + 1 where id = p_id;
  elsif p_decision = 'return' then
    if nullif(trim(p_reason), '') is null then raise exception 'Add a reason for returning the expense.'; end if;
    update public.expenses set status = 'returned', reviewed_by = actor, reviewed_at = now(), return_reason = trim(p_reason),
      version = version + 1 where id = p_id;
  else
    raise exception 'Unknown decision.';
  end if;
  perform public.write_audit(case when p_decision = 'approve' then 'expense_approved' else 'expense_returned' end,
    'expense', p_id, row_.project_id, jsonb_build_object('amount', row_.amount, 'reason', nullif(trim(p_reason), '')));
end $$;

-- Approved expenses: CEO only. Not yet approved: Accounting may cancel its entry.
create or replace function public.void_expense(p_id uuid, p_version integer, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('ceo', 'accounting');
  row_ public.expenses;
begin
  select * into row_ from public.expenses where id = p_id for update;
  if row_.id is null then raise exception 'Expense not found.'; end if;
  if row_.version <> p_version then perform public.raise_version_conflict(); end if;
  if row_.status = 'voided' then raise exception 'This expense is already voided.'; end if;
  if row_.status = 'approved' and not public.has_role('ceo') then
    raise exception 'Only the CEO can void an approved expense.';
  end if;
  if row_.status <> 'approved' and not public.has_role('accounting') then
    raise exception 'Return it to Accounting instead.';
  end if;
  if nullif(trim(p_reason), '') is null then raise exception 'Add a reason.'; end if;
  update public.expenses set status = 'voided', voided_by = actor, voided_at = now(), void_reason = trim(p_reason),
    version = version + 1 where id = p_id;
  perform public.write_audit('expense_voided', 'expense', p_id, row_.project_id,
    jsonb_build_object('from', row_.status, 'amount', row_.amount, 'reason', trim(p_reason)));
end $$;

-- Notifications ----------------------------------------------------------------------------

create or replace function public.on_expense_change()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  head text;
  where_ text;
begin
  if tg_op = 'UPDATE' and new.status = old.status and new.version = old.version then return new; end if;
  select coalesce((select name from public.projects where id = new.project_id), 'Company overhead') into where_;
  head := 'Expense #' || new.expense_no || ' · ₱' || to_char(new.amount, 'FM999,999,999,990.00') || ' · ' || where_;
  if new.status = 'submitted' then
    perform public.notify_ceos(new.project_id, null, 'expense_submitted', 'warning', 'Expense to approve', head, '/dashboard');
  elsif new.status = 'returned' and (tg_op = 'INSERT' or old.status <> 'returned') then
    perform public.notify_user(new.created_by, new.project_id, null, 'expense_returned', 'danger', 'Expense returned — fix it',
      head || ' · ' || coalesce(new.return_reason, ''), '/accounting');
  elsif new.status = 'approved' and old.status <> 'approved' then
    perform public.notify_user(new.created_by, new.project_id, null, 'expense_approved', 'success', 'Expense approved', head, '/accounting');
  elsif new.status = 'voided' and old.status = 'approved' then
    perform public.notify_user(new.created_by, new.project_id, null, 'expense_voided', 'muted', 'Approved expense voided',
      head || ' · ' || coalesce(new.void_reason, ''), '/accounting');
  end if;
  return new;
end $$;

create trigger expenses_notify after insert or update of status, version on public.expenses
  for each row execute function public.on_expense_change();

-- Storage: proof files (same rules as receipts). Written and signed by the server only. -------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('expense-proofs', 'expense-proofs', false, 10485760, array['application/pdf', 'image/png', 'image/jpeg'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Privileges -------------------------------------------------------------------------------

revoke all on public.expenses, public.expense_allocations from anon;
revoke insert, update, delete, truncate on public.expenses, public.expense_allocations from authenticated;
grant select on public.expenses, public.expense_allocations to authenticated;
grant all on public.expenses, public.expense_allocations to service_role;
revoke all on sequence public.expense_number_seq from anon, authenticated;

revoke execute on function public.is_overhead_category(public.expense_category) from public, anon, authenticated;
revoke execute on function public.write_expense_allocations(public.expenses, public.projects, jsonb) from public, anon, authenticated;
revoke execute on function public.on_expense_change() from public, anon, authenticated;
grant execute on function public.save_expense(uuid, integer, uuid, public.expense_category, date, date, numeric, date, text, text, text, text, jsonb, text, text, text) to authenticated;
grant execute on function public.review_expense(uuid, integer, text, text) to authenticated;
grant execute on function public.void_expense(uuid, integer, text) to authenticated;
