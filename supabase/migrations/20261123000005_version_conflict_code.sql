-- Version conflicts used SQLSTATE 40001 (serialization_failure), which callers
-- treat as retryable and loop on. Use PT409 so PostgREST returns HTTP 409.
create or replace function public.raise_version_conflict()
returns void language plpgsql as $$
begin
  raise exception 'This record was changed by someone else. Reload and try again.'
    using errcode = 'PT409';
end $$;
