-- Purchase requests: one record from the engineer's request to the confirmed delivery.
--
--   submitted ──CEO──▶ request_approved ──purchaser quote──▶ quoted ──CEO──▶ price_approved
--      │  ▲               (CEO return)          ▲                │ (CEO return)
--      ▼  │                                     └── price_returned
--   request_returned (engineer edits & resubmits)
--   price_approved ──purchaser pays + receipt──▶ paid ──purchaser──▶ delivered
--   delivered ──site engineer confirms──▶ received
--   cancelled: engineer (before CEO approval) or CEO (before payment)

create type public.purchase_status as enum (
  'submitted', 'request_returned', 'request_approved', 'quoted', 'price_returned',
  'price_approved', 'paid', 'delivered', 'received', 'cancelled'
);
create type public.purchase_priority as enum ('low', 'medium', 'high', 'urgent');
create type public.delivery_condition as enum ('complete', 'short', 'damaged', 'short_and_damaged');

create sequence public.purchase_request_number_seq;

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
  status public.purchase_status not null default 'submitted',
  requested_by uuid not null references public.profiles(id),
  purchaser_id uuid not null references public.profiles(id),
  return_reason text,
  request_reviewed_by uuid references public.profiles(id),
  request_reviewed_at timestamptz,
  supplier_name text check (supplier_name is null or char_length(supplier_name) <= 200),
  quotation_ref text check (quotation_ref is null or char_length(quotation_ref) <= 100),
  unit_price numeric(14,2) check (unit_price is null or unit_price > 0),
  total_price numeric(14,2) check (total_price is null or total_price > 0),
  quote_notes text check (quote_notes is null or char_length(quote_notes) <= 1000),
  quoted_at timestamptz,
  price_reviewed_by uuid references public.profiles(id),
  price_reviewed_at timestamptz,
  payment_ref text check (payment_ref is null or char_length(payment_ref) <= 100),
  receipt_path text unique,
  receipt_file_name text,
  receipt_mime_type text,
  paid_at timestamptz,
  delivered_at timestamptz,
  received_by uuid references public.profiles(id),
  received_at timestamptz,
  received_quantity numeric(14,2) check (received_quantity is null or received_quantity >= 0),
  delivery_condition public.delivery_condition,
  delivery_notes text check (delivery_notes is null or char_length(delivery_notes) <= 1000),
  cancelled_by uuid references public.profiles(id),
  cancelled_at timestamptz,
  cancel_reason text,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint purchase_paid_has_receipt check (
    status not in ('paid', 'delivered', 'received') or (receipt_path is not null and total_price is not null)
  )
);

create index purchase_requests_project_idx on public.purchase_requests (project_id, created_at desc);
create index purchase_requests_purchaser_idx on public.purchase_requests (purchaser_id, status);
create index purchase_requests_status_idx on public.purchase_requests (status);
create index purchase_requests_estimate_item_idx on public.purchase_requests (estimate_item_id);
create trigger purchase_requests_set_updated_at before update on public.purchase_requests
  for each row execute function public.set_updated_at();

alter table public.purchase_requests enable row level security;

create policy "purchase requests readable by ceo, project engineers, assigned purchaser"
  on public.purchase_requests for select to authenticated using (
    public.has_role('ceo')
    or (public.has_role('purchaser') and purchaser_id = auth.uid())
    or (public.has_role('engineer') and public.can_read_project(project_id))
  );

-- Helpers ----------------------------------------------------------------------

create or replace function public.lock_purchase_request(p_id uuid, p_version integer)
returns public.purchase_requests language plpgsql security definer set search_path = public as $$
declare
  row_ public.purchase_requests;
begin
  select * into row_ from public.purchase_requests where id = p_id for update;
  if row_.id is null then raise exception 'Purchase request not found.'; end if;
  if row_.version <> p_version then perform public.raise_version_conflict(); end if;
  return row_;
end $$;

create or replace function public.require_project_status(
  p_project_id uuid, variadic p_statuses public.project_status[]
) returns public.projects language plpgsql security definer set search_path = public as $$
declare
  project_ public.projects;
begin
  select * into project_ from public.projects where id = p_project_id;
  if project_.id is null then raise exception 'Project not found.'; end if;
  if not (project_.status = any(p_statuses)) then
    raise exception 'This is not allowed while the project is %.', replace(project_.status::text, '_', ' ');
  end if;
  return project_;
end $$;

-- Remaining planned quantity on an approved estimate line (excluding one request).
create or replace function public.planned_quantity_remaining(p_estimate_item_id uuid, p_exclude uuid)
returns numeric language sql stable security definer set search_path = public as $$
  select i.quantity - coalesce((
    select sum(r.quantity) from public.purchase_requests r
    where r.estimate_item_id = i.id and r.status <> 'cancelled'
      and (p_exclude is null or r.id <> p_exclude)
  ), 0)
  from public.estimate_items i where i.id = p_estimate_item_id
$$;

-- RPCs -------------------------------------------------------------------------

create or replace function public.create_purchase_request(
  p_project_id uuid, p_estimate_item_id uuid, p_item_name text, p_unit text,
  p_quantity numeric, p_needed_by date, p_priority public.purchase_priority,
  p_purchaser_id uuid, p_notes text
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('engineer');
  project_ public.projects := public.require_project_status(p_project_id, 'active');
  item public.estimate_items;
  new_id uuid;
  name_ text := trim(p_item_name);
  unit_ text := trim(p_unit);
  est_cost numeric;
begin
  if project_.site_engineer_id <> actor then
    raise exception 'Only the site engineer can request purchases for this project.';
  end if;
  if not public.is_active_role(p_purchaser_id, 'purchaser') then
    raise exception 'Choose an active purchaser.';
  end if;
  if p_needed_by < public.manila_today() then
    raise exception 'The needed-by date cannot be in the past.';
  end if;
  if p_estimate_item_id is not null then
    select * into item from public.estimate_items
    where id = p_estimate_item_id and estimate_id = project_.approved_estimate_id;
    if item.id is null then
      raise exception 'That line is not part of the approved estimate.';
    end if;
    if round(p_quantity, 2) > public.planned_quantity_remaining(item.id, null) then
      raise exception 'Only % % of % remain in the approved estimate.',
        public.planned_quantity_remaining(item.id, null), item.unit, item.description;
    end if;
    name_ := item.description;
    unit_ := item.unit;
    est_cost := item.unit_cost;
  end if;
  insert into public.purchase_requests (
    project_id, estimate_item_id, item_name, unit, quantity, needed_by, priority, notes,
    estimated_unit_cost, requested_by, purchaser_id
  ) values (
    p_project_id, p_estimate_item_id, name_, unit_, round(p_quantity, 2), p_needed_by, p_priority,
    nullif(trim(p_notes), ''), est_cost, actor, p_purchaser_id
  ) returning id into new_id;
  perform public.write_audit('purchase_requested', 'purchase_request', new_id, p_project_id,
    jsonb_build_object('item', name_, 'quantity', p_quantity, 'purchaser_id', p_purchaser_id));
  return new_id;
end $$;

-- Engineer edits a returned request and sends it back to the CEO.
create or replace function public.resubmit_purchase_request(
  p_id uuid, p_version integer, p_item_name text, p_unit text, p_quantity numeric,
  p_needed_by date, p_priority public.purchase_priority, p_purchaser_id uuid, p_notes text
) returns void language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('engineer');
  row_ public.purchase_requests := public.lock_purchase_request(p_id, p_version);
  project_ public.projects := public.require_project_status(row_.project_id, 'active');
begin
  if project_.site_engineer_id <> actor then
    raise exception 'Only the site engineer can edit this request.';
  end if;
  if row_.status <> 'request_returned' then
    raise exception 'Only returned requests can be edited and resubmitted.';
  end if;
  if not public.is_active_role(p_purchaser_id, 'purchaser') then
    raise exception 'Choose an active purchaser.';
  end if;
  if p_needed_by < public.manila_today() then
    raise exception 'The needed-by date cannot be in the past.';
  end if;
  if row_.estimate_item_id is not null
     and round(p_quantity, 2) > public.planned_quantity_remaining(row_.estimate_item_id, row_.id) then
    raise exception 'Only % % remain in the approved estimate.',
      public.planned_quantity_remaining(row_.estimate_item_id, row_.id), row_.unit;
  end if;
  update public.purchase_requests set
    item_name = case when estimate_item_id is null then trim(p_item_name) else item_name end,
    unit = case when estimate_item_id is null then trim(p_unit) else unit end,
    quantity = round(p_quantity, 2), needed_by = p_needed_by, priority = p_priority,
    purchaser_id = p_purchaser_id, notes = nullif(trim(p_notes), ''),
    status = 'submitted', version = version + 1
  where id = p_id;
  perform public.write_audit('purchase_resubmitted', 'purchase_request', p_id, row_.project_id,
    jsonb_build_object('quantity', p_quantity));
end $$;

-- CEO approval #1: the request itself.
create or replace function public.review_purchase_request(
  p_id uuid, p_version integer, p_decision text, p_reason text
) returns void language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('ceo');
  row_ public.purchase_requests := public.lock_purchase_request(p_id, p_version);
  project_ public.projects := public.require_project_status(row_.project_id, 'active');
begin
  if row_.status <> 'submitted' then raise exception 'This request is not waiting for approval.'; end if;
  if p_decision = 'approve' then
    update public.purchase_requests set
      status = 'request_approved', request_reviewed_by = actor, request_reviewed_at = now(),
      return_reason = null, version = version + 1
    where id = p_id;
  elsif p_decision = 'return' then
    if nullif(trim(p_reason), '') is null then raise exception 'Add a reason for returning the request.'; end if;
    update public.purchase_requests set
      status = 'request_returned', request_reviewed_by = actor, request_reviewed_at = now(),
      return_reason = trim(p_reason), version = version + 1
    where id = p_id;
  else
    raise exception 'Unknown decision.';
  end if;
  perform public.write_audit(case when p_decision = 'approve' then 'purchase_request_approved' else 'purchase_request_returned' end, 'purchase_request', p_id,
    row_.project_id, jsonb_build_object('reason', nullif(trim(p_reason), '')));
end $$;

-- Purchaser submits supplier quote and price for CEO approval #2.
create or replace function public.submit_purchase_quote(
  p_id uuid, p_version integer, p_supplier_name text, p_quotation_ref text,
  p_unit_price numeric, p_quote_notes text
) returns void language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('purchaser');
  row_ public.purchase_requests := public.lock_purchase_request(p_id, p_version);
  project_ public.projects := public.require_project_status(row_.project_id, 'active', 'on_hold');
begin
  if row_.purchaser_id <> actor then raise exception 'This purchase is assigned to another purchaser.'; end if;
  if row_.status not in ('request_approved', 'price_returned') then
    raise exception 'A quote can only be entered after the CEO approves the request.';
  end if;
  if nullif(trim(p_supplier_name), '') is null then raise exception 'Supplier is required.'; end if;
  if nullif(trim(p_quotation_ref), '') is null then raise exception 'Quotation reference is required.'; end if;
  if p_unit_price is null or round(p_unit_price, 2) <= 0 then raise exception 'Unit price must be greater than zero.'; end if;
  update public.purchase_requests set
    supplier_name = trim(p_supplier_name), quotation_ref = trim(p_quotation_ref),
    unit_price = round(p_unit_price, 2), total_price = round(quantity * round(p_unit_price, 2), 2),
    quote_notes = nullif(trim(p_quote_notes), ''), quoted_at = now(),
    status = 'quoted', version = version + 1
  where id = p_id;
  perform public.write_audit('purchase_quoted', 'purchase_request', p_id, row_.project_id,
    jsonb_build_object('supplier', trim(p_supplier_name), 'unit_price', p_unit_price));
end $$;

-- CEO approval #2: the price.
create or replace function public.review_purchase_price(
  p_id uuid, p_version integer, p_decision text, p_reason text
) returns void language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('ceo');
  row_ public.purchase_requests := public.lock_purchase_request(p_id, p_version);
  project_ public.projects := public.require_project_status(row_.project_id, 'active');
begin
  if row_.status <> 'quoted' then raise exception 'This price is not waiting for approval.'; end if;
  if p_decision = 'approve' then
    update public.purchase_requests set
      status = 'price_approved', price_reviewed_by = actor, price_reviewed_at = now(),
      return_reason = null, version = version + 1
    where id = p_id;
  elsif p_decision = 'return' then
    if nullif(trim(p_reason), '') is null then raise exception 'Add a reason for returning the price.'; end if;
    update public.purchase_requests set
      status = 'price_returned', price_reviewed_by = actor, price_reviewed_at = now(),
      return_reason = trim(p_reason), version = version + 1
    where id = p_id;
  else
    raise exception 'Unknown decision.';
  end if;
  perform public.write_audit(case when p_decision = 'approve' then 'purchase_price_approved' else 'purchase_price_returned' end, 'purchase_request', p_id,
    row_.project_id, jsonb_build_object('total_price', row_.total_price, 'reason', nullif(trim(p_reason), '')));
end $$;

-- Purchaser records payment. The receipt file is uploaded by the server action first.
create or replace function public.record_purchase_payment(
  p_id uuid, p_version integer, p_payment_ref text, p_receipt_path text,
  p_receipt_file_name text, p_receipt_mime_type text
) returns void language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('purchaser');
  row_ public.purchase_requests := public.lock_purchase_request(p_id, p_version);
  project_ public.projects := public.require_project_status(row_.project_id, 'active', 'on_hold');
begin
  if row_.purchaser_id <> actor then raise exception 'This purchase is assigned to another purchaser.'; end if;
  if row_.status <> 'price_approved' then raise exception 'Pay only after the CEO approves the price.'; end if;
  if p_receipt_path is null or p_receipt_path not like row_.project_id::text || '/' || row_.id::text || '/%' then
    raise exception 'Receipt file is missing or invalid.';
  end if;
  update public.purchase_requests set
    payment_ref = nullif(trim(p_payment_ref), ''), receipt_path = p_receipt_path,
    receipt_file_name = p_receipt_file_name, receipt_mime_type = p_receipt_mime_type,
    paid_at = now(), status = 'paid', version = version + 1
  where id = p_id;
  perform public.write_audit('purchase_paid', 'purchase_request', p_id, row_.project_id,
    jsonb_build_object('total_price', row_.total_price, 'payment_ref', nullif(trim(p_payment_ref), '')));
end $$;

create or replace function public.mark_purchase_delivered(p_id uuid, p_version integer)
returns void language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('purchaser');
  row_ public.purchase_requests := public.lock_purchase_request(p_id, p_version);
  project_ public.projects := public.require_project_status(row_.project_id, 'active', 'on_hold');
begin
  if row_.purchaser_id <> actor then raise exception 'This purchase is assigned to another purchaser.'; end if;
  if row_.status <> 'paid' then raise exception 'Only paid purchases can be marked delivered.'; end if;
  update public.purchase_requests set status = 'delivered', delivered_at = now(), version = version + 1
  where id = p_id;
  perform public.write_audit('purchase_delivered', 'purchase_request', p_id, row_.project_id, '{}'::jsonb);
end $$;

-- Site engineer confirms what actually arrived.
create or replace function public.confirm_purchase_delivery(
  p_id uuid, p_version integer, p_received_quantity numeric,
  p_condition public.delivery_condition, p_notes text
) returns void language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('engineer');
  row_ public.purchase_requests := public.lock_purchase_request(p_id, p_version);
  project_ public.projects := public.require_project_status(row_.project_id, 'active', 'on_hold');
begin
  if project_.site_engineer_id <> actor then
    raise exception 'Only the site engineer can confirm deliveries.';
  end if;
  if row_.status <> 'delivered' then raise exception 'This purchase has not been delivered yet.'; end if;
  if p_received_quantity is null or p_received_quantity < 0 or round(p_received_quantity, 2) > row_.quantity then
    raise exception 'Received quantity must be between 0 and %.', row_.quantity;
  end if;
  if p_condition = 'complete' and round(p_received_quantity, 2) <> row_.quantity then
    raise exception 'Choose "short" if less than the ordered quantity arrived.';
  end if;
  if p_condition <> 'complete' and nullif(trim(p_notes), '') is null then
    raise exception 'Describe what was short or damaged.';
  end if;
  update public.purchase_requests set
    status = 'received', received_by = actor, received_at = now(),
    received_quantity = round(p_received_quantity, 2), delivery_condition = p_condition,
    delivery_notes = nullif(trim(p_notes), ''), version = version + 1
  where id = p_id;
  perform public.write_audit('purchase_received', 'purchase_request', p_id, row_.project_id,
    jsonb_build_object('received_quantity', p_received_quantity, 'condition', p_condition));
end $$;

create or replace function public.cancel_purchase_request(p_id uuid, p_version integer, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('ceo', 'engineer');
  row_ public.purchase_requests := public.lock_purchase_request(p_id, p_version);
  project_ public.projects;
begin
  select * into project_ from public.projects where id = row_.project_id;
  if nullif(trim(p_reason), '') is null then raise exception 'Add a reason for cancelling.'; end if;
  if public.has_role('ceo') then
    if row_.status in ('paid', 'delivered', 'received', 'cancelled') then
      raise exception 'Paid purchases cannot be cancelled.';
    end if;
  else
    if project_.site_engineer_id <> actor then
      raise exception 'Only the site engineer can cancel this request.';
    end if;
    if row_.status not in ('submitted', 'request_returned') then
      raise exception 'You can cancel only before the CEO approves the request.';
    end if;
  end if;
  update public.purchase_requests set
    status = 'cancelled', cancelled_by = actor, cancelled_at = now(),
    cancel_reason = trim(p_reason), version = version + 1
  where id = p_id;
  perform public.write_audit('purchase_cancelled', 'purchase_request', p_id, row_.project_id,
    jsonb_build_object('reason', trim(p_reason), 'from_status', row_.status));
end $$;
