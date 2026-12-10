-- D-146: a hand-drawn sketch in each material notepad (pen, finger or mouse). Stored as strokes (JSON)
-- with the notes, so it redraws sharp at any size and needs no file storage. Only its owner sees it.

alter table public.material_notes
  add column sketch jsonb check (sketch is null or octet_length(sketch::text) <= 800000);

drop function if exists public.save_material_note(uuid, integer, text);

-- Saves the notes and the sketch together. p_version null = first save.
create or replace function public.save_material_note(
  p_catalog_item_id uuid, p_version integer, p_body text, p_sketch jsonb default null
) returns integer language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('ceo', 'estimator');
  row_ public.material_notes;
begin
  if char_length(coalesce(p_body, '')) > 20000 then raise exception 'The notepad is too long (20,000 characters at most).'; end if;
  if p_sketch is not null and octet_length(p_sketch::text) > 800000 then
    raise exception 'The sketch is too big. Clear part of it and save again.';
  end if;
  select * into row_ from public.material_notes where owner_id = actor and catalog_item_id = p_catalog_item_id for update;
  if row_.id is null then
    if p_version is not null then perform public.raise_version_conflict(); end if;
    if not exists (select 1 from public.cost_catalog_items where id = p_catalog_item_id) then
      raise exception 'Catalog item not found.';
    end if;
    insert into public.material_notes (owner_id, catalog_item_id, body, sketch)
    values (actor, p_catalog_item_id, coalesce(p_body, ''), p_sketch);
    return 1;
  end if;
  if p_version is distinct from row_.version then perform public.raise_version_conflict(); end if;
  update public.material_notes set body = coalesce(p_body, ''), sketch = p_sketch, version = version + 1 where id = row_.id;
  return row_.version + 1;
end $$;

revoke execute on function public.save_material_note(uuid, integer, text, jsonb) from public, anon;
grant execute on function public.save_material_note(uuid, integer, text, jsonb) to authenticated;
