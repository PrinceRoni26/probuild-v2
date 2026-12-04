-- PO and receipt are separate documents; one order can have many payments (D-044, D-046).
--
-- Order (purchaser buys part or all of the open balance)
--   price_pending -> approved | price_returned ; price_returned -> (revise) re-evaluated
--   approved -> issued   when the purchaser uploads the PO, or the first payment is recorded
--                        (cash with no PO)
--   issued   -> settled  when everything is delivered (or closed short) AND fully paid
--   settled  -> issued   when the CEO voids a payment
--   price_pending/price_returned/approved -> cancelled
-- Deliveries: the site engineer records them on issued orders (PO uploaded or any payment).
-- Payments: purchaser (own orders) or Accounting; never more than the unpaid balance;
--           voided by the CEO only, with a reason.
-- Cost tracking: an issued or settled order counts in full as actual cost, paid or not;
--           closing short keeps the full amount (D-046).
--
-- Why separate tables for the PO and payments (not columns on purchase_orders):
-- engineers can read purchase_orders through RLS, but PO files and payment details are
-- for the purchaser, CEO and Accounting only. purchase_orders keeps one non-sensitive
-- marker (po_issued_at) so engineers can see "PO issued" and record deliveries.

-- Types ------------------------------------------------------------------------------------

create type public.po_payment_terms as enum ('pay_before_delivery', 'cash_on_delivery', 'downpayment_credit', 'credit');
create type public.payment_method as enum ('check', 'bank_transfer', 'cash');

-- Orders: drop the single-receipt step -------------------------------------------------------

alter table public.purchase_orders drop constraint purchase_orders_paid_has_receipt;
alter table public.purchase_orders
  add column po_issued_at timestamptz,
  add column settled_at timestamptz;

-- PO documents (one active per order; a replaced PO stays as history) ------------------------

create table public.purchase_order_pos (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.purchase_orders(id),
  project_id uuid not null references public.projects(id),
  po_number text not null check (char_length(trim(po_number)) between 1 and 60),
  po_date date not null,
  payment_terms public.po_payment_terms not null,
  credit_days integer check (credit_days is null or credit_days between 1 and 365),
  downpayment numeric(14,2) check (downpayment is null or downpayment > 0),
  balance_due_date date,
  file_path text not null unique,
  file_name text not null check (char_length(file_name) between 1 and 255),
  mime_type text not null,
  uploaded_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  replaced_at timestamptz,
  replaced_by uuid references public.profiles(id),
  replace_reason text check (replace_reason is null or char_length(replace_reason) <= 1000),
  constraint purchase_order_pos_terms check (
    case payment_terms
      when 'downpayment_credit' then downpayment is not null and balance_due_date is not null
      when 'credit' then credit_days is not null and balance_due_date is not null and downpayment is null
      else downpayment is null and credit_days is null
    end
  ),
  constraint purchase_order_pos_due_after_po check (balance_due_date is null or balance_due_date >= po_date),
  constraint purchase_order_pos_replaced check ((replaced_at is null) = (replaced_by is null))
);

create unique index purchase_order_pos_one_active_uidx on public.purchase_order_pos (order_id) where replaced_at is null;
create index purchase_order_pos_project_idx on public.purchase_order_pos (project_id);

-- Payments --------------------------------------------------------------------------------

create table public.purchase_payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.purchase_orders(id),
  project_id uuid not null references public.projects(id),
  amount numeric(14,2) not null check (amount > 0),
  paid_on date not null,
  method public.payment_method not null,
  or_number text not null check (char_length(trim(or_number)) between 1 and 60),
  receipt_path text not null unique,
  receipt_file_name text not null check (char_length(receipt_file_name) between 1 and 255),
  receipt_mime_type text not null,
  notes text check (notes is null or char_length(notes) <= 1000),
  recorded_by uuid not null references public.profiles(id),
  voided_at timestamptz,
  voided_by uuid references public.profiles(id),
  void_reason text check (void_reason is null or char_length(void_reason) <= 1000),
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint purchase_payments_void check (
    (voided_at is null and voided_by is null and void_reason is null)
    or (voided_at is not null and voided_by is not null and void_reason is not null)
  )
);

create index purchase_payments_order_idx on public.purchase_payments (order_id, paid_on);
create index purchase_payments_project_idx on public.purchase_payments (project_id);
create trigger purchase_payments_set_updated_at before update on public.purchase_payments
  for each row execute function public.set_updated_at();

-- Existing single receipts become one payment each (demo data; see D-046).
insert into public.purchase_payments (
  order_id, project_id, amount, paid_on, method, or_number, receipt_path, receipt_file_name,
  receipt_mime_type, notes, recorded_by, created_at
)
select o.id, o.project_id, o.total_price, (coalesce(o.paid_at, o.updated_at) at time zone 'Asia/Manila')::date,
  'cash', coalesce(nullif(trim(o.payment_ref), ''), 'Not recorded'), o.receipt_path,
  coalesce(o.receipt_file_name, 'receipt'), coalesce(o.receipt_mime_type, 'application/pdf'),
  'Moved from the old single-receipt step.', o.purchaser_id, coalesce(o.paid_at, o.updated_at)
from public.purchase_orders o
where o.receipt_path is not null and o.status in ('issued', 'settled');

alter table public.purchase_orders
  drop column payment_ref,
  drop column receipt_path,
  drop column receipt_file_name,
  drop column receipt_mime_type,
  drop column paid_at;

-- Old "received" orders were delivered and paid in full.
update public.purchase_orders set settled_at = updated_at where status = 'settled';

-- RLS --------------------------------------------------------------------------------------

alter table public.purchase_order_pos enable row level security;
alter table public.purchase_payments enable row level security;

create policy "po files readable by ceo, accounting, purchaser" on public.purchase_order_pos
  for select to authenticated using (
    public.has_role('ceo', 'accounting')
    or (public.has_role('purchaser') and exists (
      select 1 from public.purchase_orders o where o.id = order_id and o.purchaser_id = auth.uid()
    ))
  );
create policy "payments readable by ceo, accounting, purchaser" on public.purchase_payments
  for select to authenticated using (
    public.has_role('ceo', 'accounting')
    or (public.has_role('purchaser') and exists (
      select 1 from public.purchase_orders o where o.id = order_id and o.purchaser_id = auth.uid()
    ))
  );

-- Accounting reads every project, its approved estimate, and its purchases (D-045).

create or replace function public.can_read_project(p_project_id uuid)
returns boolean language plpgsql stable security definer set search_path = public as $$
begin
  if public.has_role('ceo', 'accounting') then
    return exists (select 1 from public.projects where id = p_project_id);
  end if;
  if public.has_role('engineer') then
    return exists (
      select 1 from public.projects
      where id = p_project_id
        and (estimate_engineer_id = auth.uid() or site_engineer_id = auth.uid())
    );
  end if;
  if public.has_role('purchaser') then
    return exists (
      select 1 from public.purchase_requests
      where project_id = p_project_id and purchaser_id = auth.uid()
    );
  end if;
  return false;
end $$;

drop policy "estimates readable by ceo and project engineers" on public.estimates;
create policy "estimates readable by ceo, project engineers, accounting" on public.estimates
  for select to authenticated using (
    (public.has_role('ceo', 'engineer') and public.can_read_project(project_id))
    or (public.has_role('accounting') and status = 'approved')
  );

drop policy "estimate items readable with their estimate" on public.estimate_items;
create policy "estimate items readable with their estimate" on public.estimate_items
  for select to authenticated using (
    exists (
      select 1 from public.estimates e
      where e.id = estimate_id and (
        (public.has_role('ceo', 'engineer') and public.can_read_project(e.project_id))
        or (public.has_role('accounting') and e.status = 'approved')
      )
    )
  );

drop policy "boq items readable with their estimate" on public.estimate_boq_items;
create policy "boq items readable with their estimate" on public.estimate_boq_items
  for select to authenticated using (
    exists (
      select 1 from public.estimates e
      where e.id = estimate_id and (
        (public.has_role('ceo', 'engineer') and public.can_read_project(e.project_id))
        or (public.has_role('accounting') and e.status = 'approved')
      )
    )
  );

drop policy "requests readable by ceo, project engineers, assigned purchaser" on public.purchase_requests;
create policy "requests readable by staff on the purchase" on public.purchase_requests
  for select to authenticated using (
    public.has_role('ceo', 'accounting')
    or (public.has_role('purchaser') and purchaser_id = auth.uid())
    or (public.has_role('engineer') and public.can_read_project(project_id))
  );

drop policy "orders readable by ceo, project engineers, assigned purchaser" on public.purchase_orders;
create policy "orders readable by staff on the purchase" on public.purchase_orders
  for select to authenticated using (
    public.has_role('ceo', 'accounting')
    or (public.has_role('purchaser') and purchaser_id = auth.uid())
    or (public.has_role('engineer') and public.can_read_project(project_id))
  );

drop policy "deliveries readable with their order" on public.purchase_deliveries;
create policy "deliveries readable with their order" on public.purchase_deliveries
  for select to authenticated using (
    exists (
      select 1 from public.purchase_orders o
      where o.id = order_id and (
        public.has_role('ceo', 'accounting')
        or (public.has_role('purchaser') and o.purchaser_id = auth.uid())
        or (public.has_role('engineer') and public.can_read_project(o.project_id))
      )
    )
  );

-- Helpers ----------------------------------------------------------------------------------

create or replace function public.order_paid_amount(p_order_id uuid)
returns numeric language sql stable security definer set search_path = public as $$
  select coalesce(sum(amount), 0) from public.purchase_payments where order_id = p_order_id and voided_at is null
$$;

-- Everything arrived, or the site engineer closed the rest short.
create or replace function public.order_delivery_done(p_order public.purchase_orders)
returns boolean language sql stable security definer set search_path = public as $$
  select p_order.closed_short or public.order_delivered_quantity(p_order.id) >= p_order.quantity
$$;

-- Moves an order between approved / issued / settled from what is on file.
-- Caller must hold the order row lock.
create or replace function public.refresh_order_progress(p_order_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  ord public.purchase_orders;
  has_po boolean;
  paid numeric;
  next_status public.purchase_order_status;
begin
  select * into ord from public.purchase_orders where id = p_order_id;
  if ord.status not in ('approved', 'issued', 'settled') then return; end if;
  has_po := exists (select 1 from public.purchase_order_pos where order_id = ord.id and replaced_at is null);
  paid := public.order_paid_amount(ord.id);
  if public.order_delivery_done(ord) and paid >= ord.total_price then
    next_status := 'settled';
  elsif has_po or paid > 0 or public.order_delivered_quantity(ord.id) > 0 then
    next_status := 'issued';
  else
    next_status := 'approved';
  end if;
  if next_status <> ord.status then
    update public.purchase_orders set
      status = next_status,
      settled_at = case when next_status = 'settled' then now() end,
      version = version + 1
    where id = ord.id;
    perform public.write_audit('purchase_order_' || next_status::text, 'purchase_order', ord.id, ord.project_id,
      jsonb_build_object('from', ord.status, 'paid', paid, 'total', ord.total_price));
  end if;
  perform public.refresh_request_completion(ord.request_id);
end $$;

-- Marks an approved request completed once everything is received and no order is still
-- open for delivery. Payment is tracked per order and does not hold the request open.
create or replace function public.refresh_request_completion(p_request_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  req public.purchase_requests;
  received numeric;
begin
  select * into req from public.purchase_requests where id = p_request_id for update;
  if req.status <> 'approved' then return; end if;
  if exists (
    select 1 from public.purchase_orders o
    where o.request_id = p_request_id and (
      o.status in ('price_pending', 'price_returned', 'approved')
      or (o.status = 'issued' and not public.order_delivery_done(o))
    )
  ) then return; end if;
  select coalesce(sum(d.quantity), 0) into received
  from public.purchase_deliveries d join public.purchase_orders o on o.id = d.order_id
  where o.request_id = p_request_id;
  if received >= req.quantity then
    update public.purchase_requests set status = 'completed', version = version + 1 where id = p_request_id;
    perform public.write_audit('purchase_request_completed', 'purchase_request', p_request_id, req.project_id, '{}'::jsonb);
  end if;
end $$;

-- Who may record payments on an order: its purchaser, or Accounting.
create or replace function public.require_payment_actor(p_order public.purchase_orders)
returns uuid language plpgsql stable security definer set search_path = public as $$
declare
  actor uuid := public.require_role('purchaser', 'accounting');
begin
  if public.has_role('purchaser') and p_order.purchaser_id <> actor then
    raise exception 'This order belongs to another purchaser.';
  end if;
  return actor;
end $$;

-- Request and order RPCs that named the old statuses ------------------------------------------

create or replace function public.close_purchase_request(p_id uuid, p_version integer, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('engineer');
  row_ public.purchase_requests := public.lock_request(p_id, p_version);
  project_ public.projects := public.require_project_status(row_.project_id, 'active', 'on_hold');
begin
  if project_.site_engineer_id <> actor then raise exception 'Only the site engineer can close this request.'; end if;
  if row_.status <> 'approved' then raise exception 'Only approved requests can be closed.'; end if;
  if nullif(trim(p_reason), '') is null then raise exception 'Add a reason for closing.'; end if;
  if exists (select 1 from public.purchase_orders where request_id = p_id and status in ('price_pending', 'price_returned', 'approved')) then
    raise exception 'Some orders have no PO or payment yet. Ask the purchaser to cancel them first.';
  end if;
  update public.purchase_requests set status = 'closed', closed_by = actor, closed_at = now(),
    close_reason = trim(p_reason), version = version + 1 where id = p_id;
  perform public.write_audit('purchase_request_closed', 'purchase_request', p_id, row_.project_id,
    jsonb_build_object('reason', trim(p_reason), 'ordered', public.request_ordered_quantity(p_id, null)));
end $$;

create or replace function public.create_purchase_order(
  p_request_id uuid, p_quantity numeric, p_supplier_name text, p_quotation_ref text, p_unit_price numeric, p_notes text
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('purchaser');
  req public.purchase_requests := public.lock_request(p_request_id, null);
  project_ public.projects := public.require_project_status(req.project_id, 'active', 'on_hold');
  reasons text[];
  new_id uuid;
begin
  if req.purchaser_id <> actor then raise exception 'This request is assigned to another purchaser.'; end if;
  if req.status <> 'approved' then raise exception 'Orders can only be placed on approved, open requests.'; end if;
  perform public.check_order_fields(p_supplier_name, p_quotation_ref, p_quantity, p_unit_price);
  reasons := public.order_approval_reasons(req, p_quantity, p_unit_price, null);
  insert into public.purchase_orders (
    request_id, project_id, purchaser_id, quantity, supplier_name, quotation_ref, unit_price, total_price,
    notes, status, approval_reasons
  ) values (
    req.id, req.project_id, actor, round(p_quantity, 2), trim(p_supplier_name), trim(p_quotation_ref),
    round(p_unit_price, 2), round(round(p_quantity, 2) * round(p_unit_price, 2), 2), nullif(trim(p_notes), ''),
    case when cardinality(reasons) > 0 then 'price_pending'::public.purchase_order_status else 'approved' end, reasons
  ) returning id into new_id;
  perform public.write_audit('purchase_order_created', 'purchase_order', new_id, req.project_id,
    jsonb_build_object('request_id', req.id, 'quantity', p_quantity, 'unit_price', p_unit_price, 'approval_reasons', reasons));
  return new_id;
end $$;

-- Purchaser changes an order before any PO or payment; approval rules are re-checked.
create or replace function public.revise_purchase_order(
  p_id uuid, p_version integer, p_quantity numeric, p_supplier_name text, p_quotation_ref text, p_unit_price numeric, p_notes text
) returns void language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('purchaser');
  ord public.purchase_orders := public.lock_order(p_id, p_version);
  req public.purchase_requests := public.lock_request(ord.request_id, null);
  project_ public.projects := public.require_project_status(ord.project_id, 'active', 'on_hold');
  reasons text[];
begin
  if ord.purchaser_id <> actor then raise exception 'This order belongs to another purchaser.'; end if;
  if ord.status not in ('price_pending', 'price_returned', 'approved') then
    raise exception 'Orders with a PO or payment cannot be changed.';
  end if;
  perform public.check_order_fields(p_supplier_name, p_quotation_ref, p_quantity, p_unit_price);
  reasons := public.order_approval_reasons(req, p_quantity, p_unit_price, ord.id);
  update public.purchase_orders set
    quantity = round(p_quantity, 2), supplier_name = trim(p_supplier_name), quotation_ref = trim(p_quotation_ref),
    unit_price = round(p_unit_price, 2), total_price = round(round(p_quantity, 2) * round(p_unit_price, 2), 2),
    notes = nullif(trim(p_notes), ''), approval_reasons = reasons,
    status = case when cardinality(reasons) > 0 then 'price_pending'::public.purchase_order_status else 'approved' end,
    ceo_approved_by = null, ceo_approved_at = null, return_reason = null, version = version + 1
  where id = p_id;
  perform public.write_audit('purchase_order_revised', 'purchase_order', p_id, ord.project_id,
    jsonb_build_object('before', to_jsonb(ord), 'approval_reasons', reasons));
end $$;

create or replace function public.review_purchase_order(p_id uuid, p_version integer, p_decision text, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('ceo');
  ord public.purchase_orders := public.lock_order(p_id, p_version);
  project_ public.projects := public.require_project_status(ord.project_id, 'active');
begin
  if ord.status <> 'price_pending' then raise exception 'This order is not waiting for price approval.'; end if;
  if p_decision = 'approve' then
    update public.purchase_orders set status = 'approved', ceo_approved_by = actor, ceo_approved_at = now(),
      return_reason = null, version = version + 1 where id = p_id;
  elsif p_decision = 'return' then
    if nullif(trim(p_reason), '') is null then raise exception 'Add a reason for returning the price.'; end if;
    update public.purchase_orders set status = 'price_returned', return_reason = trim(p_reason), version = version + 1
    where id = p_id;
  else
    raise exception 'Unknown decision.';
  end if;
  perform public.write_audit(case when p_decision = 'approve' then 'purchase_order_approved' else 'purchase_order_returned' end,
    'purchase_order', p_id, ord.project_id, jsonb_build_object('total_price', ord.total_price, 'reason', nullif(trim(p_reason), '')));
end $$;

create or replace function public.cancel_purchase_order(p_id uuid, p_version integer, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('ceo', 'purchaser');
  ord public.purchase_orders := public.lock_order(p_id, p_version);
begin
  if public.has_role('purchaser') and ord.purchaser_id <> actor then
    raise exception 'This order belongs to another purchaser.';
  end if;
  if ord.status not in ('price_pending', 'price_returned', 'approved') then
    raise exception 'Orders with a PO or payment cannot be cancelled.';
  end if;
  if nullif(trim(p_reason), '') is null then raise exception 'Add a reason for cancelling.'; end if;
  update public.purchase_orders set status = 'cancelled', cancelled_by = actor, cancelled_at = now(),
    cancel_reason = trim(p_reason), version = version + 1 where id = p_id;
  perform public.refresh_request_completion(ord.request_id);
  perform public.write_audit('purchase_order_cancelled', 'purchase_order', p_id, ord.project_id,
    jsonb_build_object('reason', trim(p_reason)));
end $$;

-- PO upload (purchaser) ---------------------------------------------------------------------

create or replace function public.upload_order_po(
  p_id uuid, p_version integer, p_po_number text, p_po_date date, p_payment_terms public.po_payment_terms,
  p_credit_days integer, p_downpayment numeric, p_balance_due_date date,
  p_file_path text, p_file_name text, p_mime_type text, p_replace_reason text
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('purchaser');
  ord public.purchase_orders := public.lock_order(p_id, p_version);
  project_ public.projects := public.require_project_status(ord.project_id, 'active', 'on_hold');
  current_po public.purchase_order_pos;
  new_id uuid;
begin
  if ord.purchaser_id <> actor then raise exception 'This order belongs to another purchaser.'; end if;
  if ord.status not in ('approved', 'issued') then
    raise exception 'A PO can be uploaded only after the price is approved and before the order is settled.';
  end if;
  if nullif(trim(p_po_number), '') is null then raise exception 'Enter the PO number.'; end if;
  if p_po_date is null or p_po_date > public.manila_today() then raise exception 'The PO date cannot be in the future.'; end if;
  if p_payment_terms is null then raise exception 'Choose the payment terms on the PO.'; end if;
  if p_payment_terms = 'downpayment_credit' then
    if p_downpayment is null or round(p_downpayment, 2) <= 0 or round(p_downpayment, 2) >= ord.total_price then
      raise exception 'The downpayment must be more than zero and less than the order total of ₱%.',
        to_char(ord.total_price, 'FM999,999,999,990.00');
    end if;
  end if;
  if p_payment_terms = 'credit' and (p_credit_days is null or p_credit_days not between 1 and 365) then
    raise exception 'Enter the credit days (1 to 365).';
  end if;
  if p_payment_terms in ('downpayment_credit', 'credit') then
    if p_balance_due_date is null then raise exception 'Enter when the balance is due.'; end if;
    if p_balance_due_date < p_po_date then raise exception 'The balance due date cannot be before the PO date.'; end if;
  end if;
  if p_file_path is null or p_file_path not like ord.project_id::text || '/' || ord.id::text || '/%' then
    raise exception 'The PO file is missing or invalid.';
  end if;

  select * into current_po from public.purchase_order_pos where order_id = ord.id and replaced_at is null for update;
  if current_po.id is not null then
    if nullif(trim(p_replace_reason), '') is null then
      raise exception 'This order already has a PO. Say why you are replacing it.';
    end if;
    update public.purchase_order_pos set replaced_at = now(), replaced_by = actor, replace_reason = trim(p_replace_reason)
    where id = current_po.id;
  end if;

  insert into public.purchase_order_pos (
    order_id, project_id, po_number, po_date, payment_terms, credit_days, downpayment, balance_due_date,
    file_path, file_name, mime_type, uploaded_by
  ) values (
    ord.id, ord.project_id, trim(p_po_number), p_po_date, p_payment_terms,
    case when p_payment_terms = 'credit' then p_credit_days end,
    case when p_payment_terms = 'downpayment_credit' then round(p_downpayment, 2) end,
    case when p_payment_terms in ('downpayment_credit', 'credit') then p_balance_due_date end,
    p_file_path, left(p_file_name, 255), p_mime_type, actor
  ) returning id into new_id;

  update public.purchase_orders set
    po_issued_at = coalesce(po_issued_at, now()),
    status = case when status = 'approved' then 'issued'::public.purchase_order_status else status end,
    version = version + 1
  where id = ord.id;
  perform public.write_audit(case when current_po.id is null then 'purchase_po_uploaded' else 'purchase_po_replaced' end,
    'purchase_order', ord.id, ord.project_id,
    jsonb_build_object('po_id', new_id, 'po_number', trim(p_po_number), 'terms', p_payment_terms,
      'replaced_po_id', current_po.id, 'reason', nullif(trim(p_replace_reason), '')));
  return new_id;
end $$;

-- Payments (purchaser or Accounting) -------------------------------------------------------

drop function public.record_order_payment(uuid, integer, text, text, text, text);

create or replace function public.record_order_payment(
  p_id uuid, p_version integer, p_amount numeric, p_paid_on date, p_method public.payment_method,
  p_or_number text, p_receipt_path text, p_receipt_file_name text, p_receipt_mime_type text, p_notes text
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  ord public.purchase_orders := public.lock_order(p_id, p_version);
  actor uuid := public.require_payment_actor(ord);
  project_ public.projects := public.require_project_status(ord.project_id, 'active', 'on_hold');
  unpaid numeric := ord.total_price - public.order_paid_amount(ord.id);
  new_id uuid;
begin
  if ord.status not in ('approved', 'issued') then
    raise exception 'Payments can be recorded only on approved orders that are not settled.';
  end if;
  if p_amount is null or round(p_amount, 2) <= 0 then raise exception 'The amount paid must be more than zero.'; end if;
  if round(p_amount, 2) > unpaid then
    raise exception 'A payment cannot be more than the unpaid balance of ₱%. To pay more, the order''s price or quantity has to change first (CEO approval).',
      to_char(unpaid, 'FM999,999,999,990.00');
  end if;
  if p_paid_on is null or p_paid_on > public.manila_today() then raise exception 'The date paid cannot be in the future.'; end if;
  if p_method is null then raise exception 'Choose how it was paid.'; end if;
  if nullif(trim(p_or_number), '') is null then raise exception 'Enter the OR or invoice number.'; end if;
  if p_receipt_path is null or p_receipt_path not like ord.project_id::text || '/' || ord.id::text || '/%' then
    raise exception 'The receipt file is missing or invalid.';
  end if;

  insert into public.purchase_payments (
    order_id, project_id, amount, paid_on, method, or_number, receipt_path, receipt_file_name, receipt_mime_type,
    notes, recorded_by
  ) values (
    ord.id, ord.project_id, round(p_amount, 2), p_paid_on, p_method, trim(p_or_number), p_receipt_path,
    left(p_receipt_file_name, 255), p_receipt_mime_type, nullif(trim(p_notes), ''), actor
  ) returning id into new_id;

  update public.purchase_orders set version = version + 1 where id = ord.id;
  perform public.write_audit('purchase_payment_recorded', 'purchase_payment', new_id, ord.project_id,
    jsonb_build_object('order_id', ord.id, 'amount', round(p_amount, 2), 'method', p_method, 'unpaid_before', unpaid));
  perform public.refresh_order_progress(ord.id);
  return new_id;
end $$;

-- CEO only (D-046). Voided payments stay visible and are excluded from totals.
create or replace function public.void_order_payment(p_payment_id uuid, p_version integer, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('ceo');
  pay public.purchase_payments;
  ord public.purchase_orders;
begin
  select * into pay from public.purchase_payments where id = p_payment_id for update;
  if pay.id is null then raise exception 'Payment not found.'; end if;
  if pay.version <> p_version then perform public.raise_version_conflict(); end if;
  if pay.voided_at is not null then raise exception 'This payment is already voided.'; end if;
  if nullif(trim(p_reason), '') is null then raise exception 'Add a reason for voiding the payment.'; end if;
  select * into ord from public.purchase_orders where id = pay.order_id for update;
  update public.purchase_payments set voided_at = now(), voided_by = actor, void_reason = trim(p_reason),
    version = version + 1 where id = pay.id;
  update public.purchase_orders set version = version + 1 where id = ord.id;
  perform public.write_audit('purchase_payment_voided', 'purchase_payment', pay.id, pay.project_id,
    jsonb_build_object('order_id', ord.id, 'amount', pay.amount, 'reason', trim(p_reason)));
  perform public.refresh_order_progress(ord.id);
end $$;

-- Deliveries (site engineer) ----------------------------------------------------------------

create or replace function public.record_delivery(
  p_order_id uuid, p_order_version integer, p_delivery_date date, p_quantity numeric,
  p_condition public.delivery_condition, p_notes text
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('engineer');
  ord public.purchase_orders := public.lock_order(p_order_id, p_order_version);
  project_ public.projects := public.require_project_status(ord.project_id, 'active', 'on_hold');
  outstanding numeric := ord.quantity - public.order_delivered_quantity(ord.id);
  new_id uuid;
begin
  if project_.site_engineer_id <> actor then raise exception 'Only the site engineer can record deliveries.'; end if;
  if ord.status not in ('issued', 'settled') then
    raise exception 'Deliveries can be recorded once the purchaser uploads the PO or a payment.';
  end if;
  if ord.closed_short then raise exception 'This order was closed short. Nothing more is expected.'; end if;
  if p_delivery_date is null or p_delivery_date > public.manila_today() then
    raise exception 'Delivery date cannot be in the future.';
  end if;
  if p_quantity is null or round(p_quantity, 2) <= 0 or round(p_quantity, 2) > outstanding then
    raise exception 'Quantity received must be between 0 and % (still to arrive).', outstanding;
  end if;
  if p_condition <> 'good' and nullif(trim(p_notes), '') is null then
    raise exception 'Describe what was damaged.';
  end if;
  insert into public.purchase_deliveries (order_id, project_id, delivery_date, quantity, condition, notes, received_by)
  values (ord.id, ord.project_id, p_delivery_date, round(p_quantity, 2), p_condition, nullif(trim(p_notes), ''), actor)
  returning id into new_id;
  update public.purchase_orders set version = version + 1 where id = ord.id;
  perform public.write_audit('delivery_recorded', 'purchase_delivery', new_id, ord.project_id,
    jsonb_build_object('order_id', ord.id, 'quantity', p_quantity, 'condition', p_condition));
  perform public.refresh_order_progress(ord.id);
  return new_id;
end $$;

-- Site engineer: the rest of an issued order will not arrive. The full order amount
-- stays as cost and stays owed until the CEO changes the order (D-046).
create or replace function public.close_order_short(p_id uuid, p_version integer, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('engineer');
  ord public.purchase_orders := public.lock_order(p_id, p_version);
  project_ public.projects := public.require_project_status(ord.project_id, 'active', 'on_hold');
begin
  if project_.site_engineer_id <> actor then raise exception 'Only the site engineer can close deliveries.'; end if;
  if ord.status <> 'issued' or public.order_delivery_done(ord) then
    raise exception 'Only orders still waiting for delivery can be closed.';
  end if;
  if nullif(trim(p_reason), '') is null then raise exception 'Explain why the rest will not arrive.'; end if;
  update public.purchase_orders set closed_short = true, close_reason = trim(p_reason), version = version + 1 where id = p_id;
  perform public.write_audit('purchase_order_closed_short', 'purchase_order', p_id, ord.project_id,
    jsonb_build_object('reason', trim(p_reason), 'delivered', public.order_delivered_quantity(p_id)));
  perform public.refresh_order_progress(p_id);
end $$;

-- Project completion: every order must be settled or cancelled. ------------------------------

create or replace function public.set_project_status(p_id uuid, p_version integer, p_status public.project_status)
returns void language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('ceo');
  row_ public.projects;
begin
  select * into row_ from public.projects where id = p_id for update;
  if row_.id is null then raise exception 'Project not found.'; end if;
  if row_.version <> p_version then perform public.raise_version_conflict(); end if;
  if (row_.status, p_status) not in (
    ('active'::public.project_status, 'on_hold'::public.project_status),
    ('on_hold', 'active'), ('active', 'completed'), ('on_hold', 'completed'), ('completed', 'archived')
  ) then
    raise exception 'A project cannot move from % to %.', row_.status, p_status;
  end if;
  if p_status = 'completed' and (
    exists (select 1 from public.purchase_requests where project_id = p_id and status in ('submitted', 'returned', 'approved'))
    or exists (select 1 from public.purchase_orders where project_id = p_id and status in ('price_pending', 'price_returned', 'approved', 'issued'))
  ) then
    raise exception 'Finish, close, or cancel the open purchases (all delivered and paid) before completing the project.';
  end if;
  update public.projects set
    status = p_status,
    completed_at = case when p_status = 'completed' then now() else completed_at end,
    version = version + 1
  where id = p_id;
  perform public.write_audit('project_status_changed', 'project', p_id, p_id,
    jsonb_build_object('from', row_.status, 'to', p_status));
end $$;

-- Public site tracker: no payments; "issued" means the supplier has the order. ---------------

create or replace function public.public_site_snapshot(p_project_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select case when p.id is null then null else jsonb_build_object(
    'project', jsonb_build_object('id', p.id, 'name', p.name),
    'boq', coalesce((
      select jsonb_agg(jsonb_build_object(
        'item_no', b.item_no, 'scope', b.scope,
        'lines', coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', i.id, 'description', i.description, 'unit', i.unit, 'quantity', i.quantity, 'category', i.category
          ) order by i.sort_order)
          from public.estimate_items i where i.boq_item_id = b.id
        ), '[]'::jsonb)
      ) order by b.sort_order)
      from public.estimate_boq_items b where b.estimate_id = p.approved_estimate_id
    ), '[]'::jsonb),
    'requests', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', r.id, 'version', r.version, 'request_no', r.request_no, 'estimate_item_id', r.estimate_item_id,
        'item_name', r.item_name, 'unit', r.unit, 'quantity', r.quantity, 'needed_by', r.needed_by,
        'priority', r.priority, 'notes', r.notes, 'status', r.status, 'source', r.source,
        'above_estimate', r.above_estimate, 'above_estimate_reason', r.above_estimate_reason,
        'requested_by_name', coalesce(r.requester_name, (select full_name from public.profiles where id = r.requested_by)),
        'created_at', r.created_at, 'reviewed_at', r.reviewed_at,
        'return_reason', r.return_reason, 'cancel_reason', r.cancel_reason, 'close_reason', r.close_reason,
        'orders', coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', o.id, 'status', o.status, 'quantity', o.quantity, 'created_at', o.created_at,
            'ceo_approved_at', o.ceo_approved_at, 'issued_at', o.po_issued_at,
            'deliveries', coalesce((
              select jsonb_agg(jsonb_build_object('quantity', d.quantity, 'delivery_date', d.delivery_date) order by d.delivery_date)
              from public.purchase_deliveries d where d.order_id = o.id
            ), '[]'::jsonb)
          ) order by o.created_at)
          from public.purchase_orders o where o.request_id = r.id
        ), '[]'::jsonb)
      ) order by r.created_at desc)
      from public.purchase_requests r where r.project_id = p.id
    ), '[]'::jsonb)
  ) end
  from (select 1) one
  left join public.projects p on p.id = p_project_id and p.status = 'active'
$$;

-- Notifications ----------------------------------------------------------------------------

create or replace function public.on_purchase_order_change()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  req public.purchase_requests;
  proj public.projects;
  head text;
  purchases text;
begin
  if tg_op = 'UPDATE' and new.status = old.status then return new; end if;
  select * into req from public.purchase_requests where id = new.request_id;
  select * into proj from public.projects where id = new.project_id;
  head := '#' || req.request_no || ' ' || req.item_name || ' · ' || public.qty_text(new.quantity, req.unit);
  purchases := '/projects/' || new.project_id || '?tab=purchases';

  if new.status = 'price_pending' then
    perform public.notify_ceos(new.project_id, req.id, 'price_pending', 'warning', 'Price needs approval',
      head || ' · ₱' || to_char(new.total_price, 'FM999,999,999,990.00') || ' · ' || new.supplier_name || ' · ' || proj.name, '/dashboard');
  elsif new.status = 'approved' and tg_op = 'UPDATE' and old.status = 'price_pending' then
    perform public.notify_user(new.purchaser_id, new.project_id, req.id, 'price_approved', 'success', 'Price approved — upload the PO',
      head || ' · ' || proj.name, '/purchasing');
  elsif new.status = 'price_returned' then
    perform public.notify_user(new.purchaser_id, new.project_id, req.id, 'price_returned', 'danger', 'Price returned by the CEO',
      head || ' · ' || coalesce(new.return_reason, ''), '/purchasing');
  elsif new.status = 'issued' and tg_op = 'UPDATE' and old.status = 'approved' then
    perform public.notify_user(proj.site_engineer_id, new.project_id, req.id, 'issued', 'info', 'Ordered — delivery coming',
      head || ' · record it when it arrives', purchases);
    if req.source = 'engineer' and req.requested_by is distinct from proj.site_engineer_id then
      perform public.notify_requester(req, 'issued', 'info', 'Ordered — delivery coming', head);
    end if;
    perform public.notify_site(req, 'issued', 'info', 'Ordered — on the way', head, true);
  elsif new.status = 'cancelled' and tg_op = 'UPDATE' then
    perform public.notify_user(proj.site_engineer_id, new.project_id, req.id, 'order_cancelled', 'muted', 'Order cancelled',
      head || ' · ' || coalesce(new.cancel_reason, ''), purchases);
    perform public.notify_site(req, 'order_cancelled', 'muted', 'Order cancelled', head, true);
  end if;
  return new;
end $$;

-- Privileges -------------------------------------------------------------------------------

revoke all on public.purchase_order_pos, public.purchase_payments from anon;
revoke insert, update, delete, truncate on public.purchase_order_pos, public.purchase_payments from authenticated;
grant select on public.purchase_order_pos, public.purchase_payments to authenticated;
grant all on public.purchase_order_pos, public.purchase_payments to service_role;
-- New functions are not executable by public/anon (default privileges). Grant only the RPCs.
revoke execute on function public.order_paid_amount(uuid) from public, anon, authenticated;
revoke execute on function public.order_delivery_done(public.purchase_orders) from public, anon, authenticated;
revoke execute on function public.refresh_order_progress(uuid) from public, anon, authenticated;
revoke execute on function public.require_payment_actor(public.purchase_orders) from public, anon, authenticated;
grant execute on function public.upload_order_po(uuid, integer, text, date, public.po_payment_terms, integer, numeric, date, text, text, text, text) to authenticated;
grant execute on function public.record_order_payment(uuid, integer, numeric, date, public.payment_method, text, text, text, text, text) to authenticated;
grant execute on function public.void_order_payment(uuid, integer, text) to authenticated;
