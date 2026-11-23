-- `text[] || 'literal'` parses the literal as an array; use array_append.
create or replace function public.order_approval_reasons(
  p_request public.purchase_requests, p_quantity numeric, p_unit_price numeric, p_exclude_order uuid
) returns text[] language plpgsql stable security definer set search_path = public as $$
declare
  reasons text[] := '{}';
  approved_price numeric := public.last_ceo_approved_price(p_request.id);
  balance numeric := p_request.quantity - public.request_ordered_quantity(p_request.id, p_exclude_order);
begin
  if approved_price is null then
    reasons := array_append(reasons, 'first_price');
  elsif round(p_unit_price, 2) > approved_price then
    reasons := array_append(reasons, 'higher_price');
  end if;
  if round(p_quantity, 2) > balance then
    reasons := array_append(reasons, 'over_balance');
  end if;
  return reasons;
end $$;
