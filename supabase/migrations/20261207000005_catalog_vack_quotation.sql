-- D-055: cost catalog items from the VACK Phase 2 quotation (DE tab, 2026-09-11,
-- prepared by Julito Ochia). Owner-supplied (OSM) materials come in at 0.
-- An item that already exists (same name and unit) keeps its price; only its work type
-- and owner-supplied flag are set. Needs an active CEO account to own the rows.

insert into public.cost_catalog_items (name, category, work_type, unit, unit_cost, owner_supplied, created_by)
select v.name, v.category::public.cost_category, v.work_type, v.unit, v.unit_cost, v.owner_supplied, ceo.id
from (values
  ('60x60 non-slip matte tiles', 'materials', 'Flooring works', 'pcs', 0, true),
  ('60x60 matte tiles', 'materials', 'Flooring works', 'pcs', 0, true),
  ('Portland cement', 'materials', 'Flooring works', 'bag', 300, false),
  ('Fine sand', 'materials', 'Flooring works', 'cu.m', 1300, false),
  ('Tile adhesive', 'materials', 'Flooring works', 'bag', 480, false),
  ('Tile grout', 'materials', 'Flooring works', 'bag', 150, false),
  ('Tiling consumables', 'materials', 'Flooring works', 'lot', 10000, false),
  ('Waterproofing and tiling works', 'materials', 'Flooring works', 'sqm', 1500, false),
  ('PVC panel 2900mm x 250mm x 8mm, wood color', 'materials', 'Ceiling works', 'length', 0, true),
  ('PVC panel 2900mm x 250mm x 8mm, flat white', 'materials', 'Ceiling works', 'length', 0, true),
  ('Double metal furring', 'materials', 'Ceiling works', 'length', 180, false),
  ('Carrying channel', 'materials', 'Ceiling works', 'length', 150, false),
  ('Wall angle', 'materials', 'Ceiling works', 'length', 100, false),
  ('Blind rivets 1/8 x 1/2', 'materials', 'Ceiling works', 'box', 380, false),
  ('U-clip', 'materials', 'Ceiling works', 'pcs', 10, false),
  ('Ceiling hardware and accessories', 'materials', 'Ceiling works', 'lot', 10000, false),
  ('Faux concrete finish', 'materials', 'Finishing works', 'sqm', 800, false),
  ('Textured stucco finish', 'materials', 'Finishing works', 'sqm', 300, false),
  ('Faux concrete finish, light matte gray tiles', 'materials', 'Finishing works', 'sqm', 110, false),
  ('Powerflex (firewalls)', 'materials', 'Waterproofing', 'sqm', 700, false),
  ('Powerflex (roof decks)', 'materials', 'Waterproofing', 'sqm', 700, false),
  ('Powerflex and Flex O Seal (hallway near balcony)', 'materials', 'Waterproofing', 'sqm', 500, false),
  ('Powerflex and Flex O Seal (comfort rooms)', 'materials', 'Waterproofing', 'sqm', 700, false),
  ('Primer and final color for firewalls', 'materials', 'Waterproofing', 'sqm', 500, false),
  ('G.I. pipe with fixed and swivel clamp', 'materials', 'Scaffolding', 'lot', 0, false),
  ('Duralon solid sheet 4.50mm x 4'' x 100'' (plain clear)', 'materials', 'Canopy', 'lot', 0, false),
  ('Air ceiling ventilation', 'materials', 'Ventilation', 'pcs', 4000, false),
  ('Site engineer', 'labor', 'Labor', 'man-day', 2000, false),
  ('Foreman', 'labor', 'Labor', 'man-day', 1000, false),
  ('Skilled worker', 'labor', 'Labor', 'man-day', 800, false),
  ('Laborer', 'labor', 'Labor', 'man-day', 600, false),
  ('Tile setter', 'labor', 'Labor', 'man-day', 800, false),
  ('Roof installer', 'labor', 'Labor', 'man-day', 800, false),
  ('Installer', 'labor', 'Labor', 'man-day', 800, false),
  ('Truck', 'equipment', 'Equipment', 'eqp''t day', 600, false)
) as v(name, category, work_type, unit, unit_cost, owner_supplied)
cross join (
  select id from public.profiles where role = 'ceo' and is_active order by created_at limit 1
) as ceo
on conflict ((lower(name)), (lower(unit))) do update
  set work_type = excluded.work_type, owner_supplied = excluded.owner_supplied;

-- Older catalog items: put labor and equipment in their own groups.
update public.cost_catalog_items set work_type = 'Labor' where category = 'labor' and work_type = 'General';
update public.cost_catalog_items set work_type = 'Equipment' where category = 'equipment' and work_type = 'General';
