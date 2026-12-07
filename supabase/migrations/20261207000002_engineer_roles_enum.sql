-- D-054: the engineer role splits into estimator and site engineer.
-- Separate file: a new enum value cannot be used in the same transaction that adds it.
-- 'engineer' stays in the enum as a legacy value that may do both jobs.

alter type public.app_role add value if not exists 'estimator';
alter type public.app_role add value if not exists 'site_engineer';
