-- D-053: the CEO dashboard keeps a "Recently decided" list (approved / returned) built from
-- audit_logs. "Clear" hides everything decided before now; it only stores a time on the
-- caller's own profile, so nothing is deleted.

alter table public.profiles add column if not exists decisions_cleared_at timestamptz;

create or replace function public.clear_recent_decisions()
returns timestamptz language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.require_role('ceo');
  cleared timestamptz := now();
begin
  update public.profiles set decisions_cleared_at = cleared where id = actor;
  perform public.write_audit('recent_decisions_cleared', 'profile', actor, null, '{}'::jsonb);
  return cleared;
end $$;

revoke execute on function public.clear_recent_decisions() from public, anon;
grant execute on function public.clear_recent_decisions() to authenticated;

-- Reads the CEO's own decisions newest first (audit_logs is CEO-readable already).
create index if not exists audit_logs_actor_idx on public.audit_logs (actor_id, created_at desc);

-- Bounded reads (D-053): overhead by month, and unpaid / recently settled orders.
create index if not exists expenses_overhead_date_idx on public.expenses (expense_date desc) where project_id is null;
create index if not exists purchase_orders_status_settled_idx on public.purchase_orders (status, settled_at desc);
