-- Purchasing v2: request -> orders (buying rounds) -> deliveries. D-022 to D-027.
--
-- Request (site engineer creates, CEO approves once; holds the approved quantity)
--   submitted -> approved | returned ; returned -> submitted (engineer revises)
--   approved -> completed (everything received) | closed (engineer: rest not needed)
--   submitted/returned/approved (no orders) -> cancelled
-- Order (purchaser buys part or all of the open balance)
--   needs CEO price approval when: first price on the request, unit price above the
--   last CEO-approved price, or quantity above the open balance. Otherwise it goes
--   straight to ready_to_pay.
--   price_pending -> ready_to_pay | price_returned ; price_returned -> (revise) re-evaluated
--   ready_to_pay -> paid (receipt required) -> received (deliveries add up, or closed short)
--   price_pending/price_returned/ready_to_pay -> cancelled
-- Delivery (site engineer records each drop on a paid order)
--
-- The old one-record purchase table held demo data only and is replaced.

do $$
declare
  f record;
begin
  for f in
    select p.oid::regprocedure as signature
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in (
      'create_purchase_request', 'resubmit_purchase_request', 'review_purchase_request',
      'submit_purchase_quote', 'review_purchase_price', 'record_purchase_payment',
      'mark_purchase_delivered', 'confirm_purchase_delivery', 'cancel_purchase_request',
      'lock_purchase_request', 'planned_quantity_remaining'
    )
  loop
    execute 'drop function ' || f.signature;
  end loop;
end $$;

drop table public.purchase_requests cascade;
drop type public.purchase_status;
drop type public.delivery_condition;

create type public.purchase_request_status as enum ('submitted', 'returned', 'approved', 'completed', 'closed', 'cancelled');
create type public.purchase_order_status as enum ('price_pending', 'price_returned', 'ready_to_pay', 'paid', 'received', 'cancelled');
create type public.delivery_condition as enum ('good', 'partly_damaged', 'damaged');

create table public.purchase_requests (
  id uuid primary key default gen_random_uuid(),
  request_no bigint not null default nextval('public.purchase_request_number_seq') unique,
  project_id uuid not null references public.projects(id),
  estimate_item_id uuid references public.estimate_items(id),
  item_name text not null check (char_length(trim(item_name)) between 1 and 200),
  unit text not null check (char_length(trim(unit)) between 1 and 40),
  quantity numeric(14,2) not null check (quantity > 0),
  needed_by date not null,
  priority public.purchase_priority not null default 'medium',
  notes text check (notes is null or char_length(notes) <= 1000),
  estimated_unit_cost numeric(14,2) check (estimated_unit_cost is null or estimated_unit_cost >= 0),
  above_estimate boolean not null default false,
  above_estimate_reason text check (above_estimate_reason is null or char_length(above_estimate_reason) <= 1000),
  status public.purchase_request_status not null default 'submitted',
  requested_by uuid not null references public.profiles(id),
  purchaser_id uuid not null references public.profiles(id),
  return_reason text,
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  closed_by uuid references public.profiles(id),
  closed_at timestamptz,
  close_reason text,
  cancelled_by uuid references public.profiles(id),
  cancelled_at timestamptz,
  cancel_reason text,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint purchase_requests_above_needs_reason check (not above_estimate or above_estimate_reason is not null)
);

create index purchase_requests_project_idx on public.purchase_requests (project_id, created_at desc);
create index purchase_requests_purchaser_idx on public.purchase_requests (purchaser_id, status);
create index purchase_requests_estimate_item_idx on public.purchase_requests (estimate_item_id);
create trigger purchase_requests_set_updated_at before update on public.purchase_requests
  for each row execute function public.set_updated_at();

create sequence public.purchase_order_number_seq;

create table public.purchase_orders (
  id uuid primary key default gen_random_uuid(),
  order_no bigint not null default nextval('public.purchase_order_number_seq') unique,
  request_id uuid not null references public.purchase_requests(id),
  project_id uuid not null references public.projects(id),
  purchaser_id uuid not null references public.profiles(id),
  quantity numeric(14,2) not null check (quantity > 0),
  supplier_name text not null check (char_length(trim(supplier_name)) between 1 and 200),
  quotation_ref text not null check (char_length(trim(quotation_ref)) between 1 and 100),
  unit_price numeric(14,2) not null check (unit_price > 0),
  total_price numeric(14,2) not null check (total_price > 0),
  notes text check (notes is null or char_length(notes) <= 1000),
  status public.purchase_order_status not null,
  -- Why CEO approval was needed: first_price, higher_price, over_balance. Empty = auto-approved.
  approval_reasons text[] not null default '{}',
  ceo_approved_by uuid references public.profiles(id),
  ceo_approved_at timestamptz,
  return_reason text,
  payment_ref text check (payment_ref is null or char_length(payment_ref) <= 100),
  receipt_path text unique,
  receipt_file_name text,
  receipt_mime_type text,
  paid_at timestamptz,
  closed_short boolean not null default false,
  close_reason text,
  cancelled_by uuid references public.profiles(id),
  cancelled_at timestamptz,
  cancel_reason text,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint purchase_orders_paid_has_receipt check (status not in ('paid', 'received') or receipt_path is not null)
);

create index purchase_orders_request_idx on public.purchase_orders (request_id, created_at);
create index purchase_orders_project_idx on public.purchase_orders (project_id, status);
create index purchase_orders_purchaser_idx on public.purchase_orders (purchaser_id, status);
create trigger purchase_orders_set_updated_at before update on public.purchase_orders
  for each row execute function public.set_updated_at();

create table public.purchase_deliveries (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.purchase_orders(id),
  project_id uuid not null references public.projects(id),
  delivery_date date not null,
  quantity numeric(14,2) not null check (quantity > 0),
  condition public.delivery_condition not null,
  notes text check (notes is null or char_length(notes) <= 1000),
  received_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

create index purchase_deliveries_order_idx on public.purchase_deliveries (order_id, delivery_date);

alter table public.purchase_requests enable row level security;
alter table public.purchase_orders enable row level security;
alter table public.purchase_deliveries enable row level security;

create policy "requests readable by ceo, project engineers, assigned purchaser" on public.purchase_requests
  for select to authenticated using (
    public.has_role('ceo')
    or (public.has_role('purchaser') and purchaser_id = auth.uid())
    or (public.has_role('engineer') and public.can_read_project(project_id))
  );
create policy "orders readable by ceo, project engineers, assigned purchaser" on public.purchase_orders
  for select to authenticated using (
    public.has_role('ceo')
    or (public.has_role('purchaser') and purchaser_id = auth.uid())
    or (public.has_role('engineer') and public.can_read_project(project_id))
  );
create policy "deliveries readable with their order" on public.purchase_deliveries
  for select to authenticated using (
    exists (
      select 1 from public.purchase_orders o
      where o.id = order_id and (
        public.has_role('ceo')
        or (public.has_role('purchaser') and o.purchaser_id = auth.uid())
        or (public.has_role('engineer') and public.can_read_project(o.project_id))
      )
    )
  );

-- Helpers ------------------------------------------------------------------------------

create or replace function public.request_ordered_quantity(p_request_id uuid, p_exclude_order uuid)
returns numeric language sql stable security definer set search_path = public as $$
  select coalesce(sum(quantity), 0) from public.purchase_orders
  where request_id = p_request_id and status <> 'cancelled'
    and (p_exclude_order is null or id <> p_exclude_order)
$$;

create or replace function public.order_delivered_quantity(p_order_id uuid)
returns numeric language sql stable security definer set search_path = public as $$
  select coalesce(sum(quantity), 0) from public.purchase_deliveries where order_id = p_order_id
$$;

-- Estimate quantity already taken by other requests on the same line.
-- Closed requests only count what was actually ordered; their unordered rest is freed.
create or replace function public.planned_quantity_used(p_estimate_item_id uuid, p_exclude_request uuid)
returns numeric language sql stable security definer set search_path = public as $$
  select coalesce(sum(
    case when r.status = 'closed' then public.request_ordered_quantity(r.id, null) else r.quantity end
  ), 0)
  from public.purchase_requests r
  where r.estimate_item_id = p_estimate_item_id and r.status <> 'cancelled'
    and (p_exclude_request is null or r.id <> p_exclude_request)
$$;

create or replace function public.last_ceo_approved_price(p_request_id uuid)
returns numeric language sql stable security definer set search_path = public as $$
  select unit_price from public.purchase_orders
  where request_id = p_request_id and ceo_approved_at is not null
  order by ceo_approved_at desc limit 1
$$;

-- Marks an approved request completed once everything is received and nothing is open.
create or replace function public.refresh_request_completion(p_request_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  req public.purchase_requests;
  received numeric;
begin
  select * into req from public.purchase_requests where id = p_request_id for update;
  if req.status <> 'approved' then return; end if;
  if exists (
    select 1 from public.purchase_orders
    where request_id = p_request_id and status in ('price_pending', 'price_returned', 'ready_to_pay', 'paid')
  ) then return; end if;
  select coalesce(sum(d.quantity), 0) into received
  from public.purchase_deliveries d join public.purchase_orders o on o.id = d.order_id
  where o.request_id = p_request_id;
  if received >= req.quantity then
    update public.purchase_requests set status = 'completed', version = version + 1 where id = p_request_id;
    perform public.write_audit('purchase_request_completed', 'purchase_request', p_request_id, req.project_id, '{}'::jsonb);
  end if;
end $$;

create or replace function public.lock_request(p_id uuid, p_version integer)
returns public.purchase_requests language plpgsql security definer set search_path = public as $$
declare
  row_ public.purchase_requests;
begin
  select * into row_ from public.purchase_requests where id = p_id for update;
  if row_.id is null then raise exception 'Purchase request not found.'; end if;
  if p_version is not null and row_.version <> p_version then perform public.raise_version_conflict(); end if;
  return row_;
end $$;

create or replace function public.lock_order(p_id uuid, p_version integer)
returns public.purchase_orders language plpgsql security definer set search_path = public as $$
declare
  row_ public.purchase_orders;
begin
  select * into row_ from public.purchase_orders where id = p_id for update;
  if row_.id is null then raise exception 'Order not found.'; end if;
  if row_.version <> p_version then perform public.raise_version_conflict(); end if;
  return row_;
end $$;

-- Validates request fields and works out the estimate link; shared by create and resubmit.
create or replace function public.check_request_fields(
  p_project public.projects, p_estimate_item_id uuid, p_quantity numeric, p_needed_by date,
  p_purchaser_id uuid, p_above_reason text, p_exclude_request uuid,
  out above_estimate boolean, out item public.estimate_items
) language plpgsql stable security definer set search_path = public as $$
declare
  remaining numeric;
begin
  above_estimate := false;
  if not public.is_active_role(p_purchaser_id, 'purchaser') then raise exception 'Choose an active purchaser.'; end if;
  if p_needed_by < public.manila_today() then raise exception 'The needed-by date cannot be in the past.'; end if;
  if p_quantity is null or round(p_quantity, 2) <= 0 then raise exception 'Quantity must be greater than zero.'; end if;
  if p_estimate_item_id is null then return; end if;
  select * into item from public.estimate_items
  where id = p_estimate_item_id and estimate_id = p_project.approved_estimate_id;
  if item.id is null then raise exception 'That line is not part of the approved estimate.'; end if;
  if item.category in ('labor', 'subcontract') then
    raise exception 'Labor and subcontract lines are not bought through purchasing.';
  end if;
  remaining := item.quantity - public.planned_quantity_used(item.id, p_exclude_request);
  if round(p_quantity, 2) > remaining then
    if nullif(trim(p_above_reason), '') is null then
      raise exception 'Only % % of % are left in the estimate. Add a reason so the CEO can approve the extra.',
        greatest(remaining, 0), item.unit, item.description;
    end if;
    above_estimate := true;
  end if;
end $$;

-- Request RPCs -------------------------------------------------------------------------

create or replace function public.create_purchase_request(
  p_project_id uuid, p_estimate_item_id uuid, p_item_name text, p_unit text, p_quantity numeric,
  p_needed_by date, p_priority public.purchase_priority, p_purchaser_id uuid, p_notes text, p_above_reason text
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('engineer');
  project_ public.projects := public.require_project_status(p_project_id, 'active');
  checked record;
  new_id uuid;
begin
  if project_.site_engineer_id <> actor then
    raise exception 'Only the site engineer can request purchases for this project.';
  end if;
  checked := public.check_request_fields(project_, p_estimate_item_id, p_quantity, p_needed_by, p_purchaser_id, p_above_reason, null);
  if p_estimate_item_id is null and (nullif(trim(p_item_name), '') is null or nullif(trim(p_unit), '') is null) then
    raise exception 'Enter the item name and unit.';
  end if;
  insert into public.purchase_requests (
    project_id, estimate_item_id, item_name, unit, quantity, needed_by, priority, notes,
    estimated_unit_cost, above_estimate, above_estimate_reason, requested_by, purchaser_id
  ) values (
    p_project_id, p_estimate_item_id,
    coalesce((checked.item).description, trim(p_item_name)), coalesce((checked.item).unit, trim(p_unit)),
    round(p_quantity, 2), p_needed_by, p_priority, nullif(trim(p_notes), ''),
    (checked.item).unit_cost, checked.above_estimate,
    case when checked.above_estimate then trim(p_above_reason) end, actor, p_purchaser_id
  ) returning id into new_id;
  perform public.write_audit('purchase_requested', 'purchase_request', new_id, p_project_id,
    jsonb_build_object('quantity', p_quantity, 'above_estimate', checked.above_estimate));
  return new_id;
end $$;

create or replace function public.resubmit_purchase_request(
  p_id uuid, p_version integer, p_item_name text, p_unit text, p_quantity numeric, p_needed_by date,
  p_priority public.purchase_priority, p_purchaser_id uuid, p_notes text, p_above_reason text
) returns void language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('engineer');
  row_ public.purchase_requests := public.lock_request(p_id, p_version);
  project_ public.projects := public.require_project_status(row_.project_id, 'active');
  checked record;
begin
  if project_.site_engineer_id <> actor then raise exception 'Only the site engineer can edit this request.'; end if;
  if row_.status <> 'returned' then raise exception 'Only returned requests can be revised.'; end if;
  checked := public.check_request_fields(project_, row_.estimate_item_id, p_quantity, p_needed_by, p_purchaser_id, p_above_reason, row_.id);
  update public.purchase_requests set
    item_name = case when estimate_item_id is null then coalesce(nullif(trim(p_item_name), ''), item_name) else item_name end,
    unit = case when estimate_item_id is null then coalesce(nullif(trim(p_unit), ''), unit) else unit end,
    quantity = round(p_quantity, 2), needed_by = p_needed_by, priority = p_priority,
    purchaser_id = p_purchaser_id, notes = nullif(trim(p_notes), ''),
    above_estimate = checked.above_estimate,
    above_estimate_reason = case when checked.above_estimate then trim(p_above_reason) end,
    status = 'submitted', version = version + 1
  where id = p_id;
  perform public.write_audit('purchase_resubmitted', 'purchase_request', p_id, row_.project_id,
    jsonb_build_object('quantity', p_quantity));
end $$;

create or replace function public.review_purchase_request(p_id uuid, p_version integer, p_decision text, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('ceo');
  row_ public.purchase_requests := public.lock_request(p_id, p_version);
  project_ public.projects := public.require_project_status(row_.project_id, 'active');
begin
  if row_.status <> 'submitted' then raise exception 'This request is not waiting for approval.'; end if;
  if p_decision = 'approve' then
    update public.purchase_requests set status = 'approved', reviewed_by = actor, reviewed_at = now(),
      return_reason = null, version = version + 1 where id = p_id;
  elsif p_decision = 'return' then
    if nullif(trim(p_reason), '') is null then raise exception 'Add a reason for returning the request.'; end if;
    update public.purchase_requests set status = 'returned', reviewed_by = actor, reviewed_at = now(),
      return_reason = trim(p_reason), version = version + 1 where id = p_id;
  else
    raise exception 'Unknown decision.';
  end if;
  perform public.write_audit(case when p_decision = 'approve' then 'purchase_request_approved' else 'purchase_request_returned' end,
    'purchase_request', p_id, row_.project_id, jsonb_build_object('reason', nullif(trim(p_reason), '')));
end $$;

create or replace function public.cancel_purchase_request(p_id uuid, p_version integer, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('ceo', 'engineer');
  row_ public.purchase_requests := public.lock_request(p_id, p_version);
  project_ public.projects;
begin
  select * into project_ from public.projects where id = row_.project_id;
  if nullif(trim(p_reason), '') is null then raise exception 'Add a reason for cancelling.'; end if;
  if exists (select 1 from public.purchase_orders where request_id = p_id and status <> 'cancelled') then
    raise exception 'This request already has orders. Close it instead.';
  end if;
  if public.has_role('ceo') then
    if row_.status not in ('submitted', 'returned', 'approved') then raise exception 'This request cannot be cancelled.'; end if;
  else
    if project_.site_engineer_id <> actor then raise exception 'Only the site engineer can cancel this request.'; end if;
    if row_.status not in ('submitted', 'returned') then
      raise exception 'You can cancel only before the CEO approves. Close the request instead.';
    end if;
  end if;
  update public.purchase_requests set status = 'cancelled', cancelled_by = actor, cancelled_at = now(),
    cancel_reason = trim(p_reason), version = version + 1 where id = p_id;
  perform public.write_audit('purchase_request_cancelled', 'purchase_request', p_id, row_.project_id,
    jsonb_build_object('reason', trim(p_reason)));
end $$;

-- Site engineer: the remaining balance is not needed. Paid orders still deliver.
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
  if exists (select 1 from public.purchase_orders where request_id = p_id and status in ('price_pending', 'price_returned', 'ready_to_pay')) then
    raise exception 'Cancel or pay the open orders first.';
  end if;
  update public.purchase_requests set status = 'closed', closed_by = actor, closed_at = now(),
    close_reason = trim(p_reason), version = version + 1 where id = p_id;
  perform public.write_audit('purchase_request_closed', 'purchase_request', p_id, row_.project_id,
    jsonb_build_object('reason', trim(p_reason), 'ordered', public.request_ordered_quantity(p_id, null)));
end $$;

-- Order RPCs ----------------------------------------------------------------------------

-- Decides whether an order needs CEO approval (D-025).
create or replace function public.order_approval_reasons(p_request public.purchase_requests, p_quantity numeric, p_unit_price numeric, p_exclude_order uuid)
returns text[] language plpgsql stable security definer set search_path = public as $$
declare
  reasons text[] := '{}';
  approved_price numeric := public.last_ceo_approved_price(p_request.id);
  balance numeric := p_request.quantity - public.request_ordered_quantity(p_request.id, p_exclude_order);
begin
  if approved_price is null then reasons := reasons || 'first_price';
  elsif round(p_unit_price, 2) > approved_price then reasons := reasons || 'higher_price';
  end if;
  if round(p_quantity, 2) > balance then reasons := reasons || 'over_balance'; end if;
  return reasons;
end $$;

create or replace function public.check_order_fields(p_supplier text, p_quote_ref text, p_quantity numeric, p_unit_price numeric)
returns void language plpgsql as $$
begin
  if nullif(trim(p_supplier), '') is null then raise exception 'Supplier is required.'; end if;
  if nullif(trim(p_quote_ref), '') is null then raise exception 'Quotation reference is required.'; end if;
  if p_quantity is null or round(p_quantity, 2) <= 0 then raise exception 'Quantity must be greater than zero.'; end if;
  if p_unit_price is null or round(p_unit_price, 2) <= 0 then raise exception 'Unit price must be greater than zero.'; end if;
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
    case when cardinality(reasons) > 0 then 'price_pending'::public.purchase_order_status else 'ready_to_pay' end, reasons
  ) returning id into new_id;
  perform public.write_audit('purchase_order_created', 'purchase_order', new_id, req.project_id,
    jsonb_build_object('request_id', req.id, 'quantity', p_quantity, 'unit_price', p_unit_price, 'approval_reasons', reasons));
  return new_id;
end $$;

-- Purchaser changes an order before payment; approval rules are re-checked.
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
  if ord.status not in ('price_pending', 'price_returned', 'ready_to_pay') then
    raise exception 'Paid or cancelled orders cannot be changed.';
  end if;
  perform public.check_order_fields(p_supplier_name, p_quotation_ref, p_quantity, p_unit_price);
  reasons := public.order_approval_reasons(req, p_quantity, p_unit_price, ord.id);
  update public.purchase_orders set
    quantity = round(p_quantity, 2), supplier_name = trim(p_supplier_name), quotation_ref = trim(p_quotation_ref),
    unit_price = round(p_unit_price, 2), total_price = round(round(p_quantity, 2) * round(p_unit_price, 2), 2),
    notes = nullif(trim(p_notes), ''), approval_reasons = reasons,
    status = case when cardinality(reasons) > 0 then 'price_pending'::public.purchase_order_status else 'ready_to_pay' end,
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
    update public.purchase_orders set status = 'ready_to_pay', ceo_approved_by = actor, ceo_approved_at = now(),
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
  if ord.status not in ('price_pending', 'price_returned', 'ready_to_pay') then
    raise exception 'Paid orders cannot be cancelled.';
  end if;
  if nullif(trim(p_reason), '') is null then raise exception 'Add a reason for cancelling.'; end if;
  update public.purchase_orders set status = 'cancelled', cancelled_by = actor, cancelled_at = now(),
    cancel_reason = trim(p_reason), version = version + 1 where id = p_id;
  perform public.refresh_request_completion(ord.request_id);
  perform public.write_audit('purchase_order_cancelled', 'purchase_order', p_id, ord.project_id,
    jsonb_build_object('reason', trim(p_reason)));
end $$;

create or replace function public.record_order_payment(
  p_id uuid, p_version integer, p_payment_ref text, p_receipt_path text, p_receipt_file_name text, p_receipt_mime_type text
) returns void language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('purchaser');
  ord public.purchase_orders := public.lock_order(p_id, p_version);
  project_ public.projects := public.require_project_status(ord.project_id, 'active', 'on_hold');
begin
  if ord.purchaser_id <> actor then raise exception 'This order belongs to another purchaser.'; end if;
  if ord.status <> 'ready_to_pay' then raise exception 'This order is not ready to pay.'; end if;
  if p_receipt_path is null or p_receipt_path not like ord.project_id::text || '/' || ord.id::text || '/%' then
    raise exception 'Receipt file is missing or invalid.';
  end if;
  update public.purchase_orders set
    payment_ref = nullif(trim(p_payment_ref), ''), receipt_path = p_receipt_path,
    receipt_file_name = p_receipt_file_name, receipt_mime_type = p_receipt_mime_type,
    paid_at = now(), status = 'paid', version = version + 1
  where id = p_id;
  perform public.write_audit('purchase_order_paid', 'purchase_order', p_id, ord.project_id,
    jsonb_build_object('total_price', ord.total_price));
end $$;

-- Delivery RPCs -------------------------------------------------------------------------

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
  if ord.status <> 'paid' then raise exception 'Deliveries can only be recorded on paid orders.'; end if;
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
  if round(p_quantity, 2) = outstanding then
    update public.purchase_orders set status = 'received', version = version + 1 where id = ord.id;
    perform public.refresh_request_completion(ord.request_id);
  else
    update public.purchase_orders set version = version + 1 where id = ord.id;
  end if;
  perform public.write_audit('delivery_recorded', 'purchase_delivery', new_id, ord.project_id,
    jsonb_build_object('order_id', ord.id, 'quantity', p_quantity, 'condition', p_condition));
  return new_id;
end $$;

-- Site engineer: the rest of a paid order will not arrive.
create or replace function public.close_order_short(p_id uuid, p_version integer, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('engineer');
  ord public.purchase_orders := public.lock_order(p_id, p_version);
  project_ public.projects := public.require_project_status(ord.project_id, 'active', 'on_hold');
begin
  if project_.site_engineer_id <> actor then raise exception 'Only the site engineer can close deliveries.'; end if;
  if ord.status <> 'paid' then raise exception 'Only paid orders awaiting delivery can be closed.'; end if;
  if nullif(trim(p_reason), '') is null then raise exception 'Explain why the rest will not arrive.'; end if;
  update public.purchase_orders set status = 'received', closed_short = true, close_reason = trim(p_reason),
    version = version + 1 where id = p_id;
  perform public.refresh_request_completion(ord.request_id);
  perform public.write_audit('purchase_order_closed_short', 'purchase_order', p_id, ord.project_id,
    jsonb_build_object('reason', trim(p_reason), 'delivered', public.order_delivered_quantity(p_id)));
end $$;

-- Project completion now checks requests and orders --------------------------------------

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
    or exists (select 1 from public.purchase_orders where project_id = p_id and status in ('price_pending', 'price_returned', 'ready_to_pay', 'paid'))
  ) then
    raise exception 'Finish, close, or cancel the open purchases before completing the project.';
  end if;
  update public.projects set
    status = p_status,
    completed_at = case when p_status = 'completed' then now() else completed_at end,
    version = version + 1
  where id = p_id;
  perform public.write_audit('project_status_changed', 'project', p_id, p_id,
    jsonb_build_object('from', row_.status, 'to', p_status));
end $$;

-- Privileges -------------------------------------------------------------------------------

revoke all on all tables in schema public from anon;
revoke insert, update, delete, truncate on all tables in schema public from authenticated;
grant select on all tables in schema public to authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
