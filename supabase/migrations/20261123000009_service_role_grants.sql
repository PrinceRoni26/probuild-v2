-- Admin tooling (demo seed/reset, future account administration) runs as
-- service_role, which bypasses RLS but still needs table privileges.
-- Signed-in users are unaffected: they keep read-only access through RLS and
-- write only through RPCs.
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
