-- Search suggestions for the public foreman page (D-036). Names and units only, no prices:
-- active cost-catalog materials plus items already requested outside the estimate.

create or replace function public.public_material_suggestions()
returns table (name text, unit text) language sql stable security definer set search_path = public as $$
  select distinct on (lower(s.name), lower(s.unit)) s.name, s.unit
  from (
    select trim(c.name) as name, trim(c.unit) as unit
    from public.cost_catalog_items c
    where c.is_active and c.category in ('materials', 'equipment', 'miscellaneous')
    union all
    select trim(r.item_name), trim(r.unit)
    from public.purchase_requests r
    where r.estimate_item_id is null and r.status <> 'cancelled'
  ) s
  order by lower(s.name), lower(s.unit)
  limit 2000
$$;

revoke execute on function public.public_material_suggestions() from public;
grant execute on function public.public_material_suggestions() to anon, authenticated;
