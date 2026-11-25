-- GMEA workspace schema, carried over from the old system (prodisenyo-probuild/supabase/gmea-*.sql)
-- in the order it was applied there, so migrated rows fit without conversion.
-- Changes from the originals: gmea-01 dropped (V2's app_role already has 'gmea'),
-- per-file begin/commit removed (the migration runner wraps the file in one transaction).
-- V2 access rules (auth.uid() wrappers, audit, extra RPCs) are in 20261125000002_gmea_v2_access.sql.

-- ============================================================
-- Source: gmea-02-workspace.sql
-- ============================================================

create table if not exists public.gmea_projects (
 id uuid primary key default gen_random_uuid(),
 name text not null,
 client text not null default '',
 location text not null,
 contract_amount numeric(16,2) not null default 0,
 duration text not null,
 version integer not null default 1,
 created_by uuid references public.profiles(id) on delete set null,
 updated_by uuid references public.profiles(id) on delete set null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint gmea_contract_amount_nonnegative check(contract_amount >= 0)
);

alter table public.gmea_projects
 add column if not exists contract_amount numeric(16,2);

-- Preserve the current accepted quotation value when upgrading the old GMEA model.
do $$
begin
 if to_regclass('public.gmea_quotations') is not null then
  execute 'update public.gmea_projects p
   set contract_amount=q.total
   from public.gmea_quotations q
   where q.project_id=p.id and q.status=''accepted''
    and p.contract_amount is null';
 end if;
end $$;

update public.gmea_projects set contract_amount=0 where contract_amount is null;

alter table public.gmea_projects
 alter column contract_amount set default 0,
 alter column contract_amount set not null,
 drop column if exists withholding_tax_rate,
 drop column if exists status,
 drop column if exists description,
 drop column if exists start_date,
 drop column if exists end_date;

do $$
begin
 if not exists(
  select 1 from pg_constraint
  where conname='gmea_contract_amount_nonnegative'
   and conrelid='public.gmea_projects'::regclass
 ) then
 alter table public.gmea_projects
   add constraint gmea_contract_amount_nonnegative check(contract_amount >= 0);
 end if;
end $$;

-- Quotations and the legacy payment model are no longer used.
drop table if exists public.gmea_quotation_items cascade;
drop table if exists public.gmea_quotations cascade;
drop table if exists public.gmea_milestones cascade;
drop table if exists public.gmea_receipts cascade;

create table if not exists public.gmea_expenses (
 id uuid primary key,
 project_id uuid not null references public.gmea_projects(id) on delete cascade,
 data jsonb not null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);

create table if not exists public.gmea_collections (
 id uuid primary key,
 project_id uuid not null references public.gmea_projects(id) on delete cascade,
 data jsonb not null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);

create table if not exists public.gmea_expense_notifications (
 id uuid primary key default gen_random_uuid(),
 expense_id uuid not null references public.gmea_expenses(id) on delete cascade,
 project_id uuid not null references public.gmea_projects(id) on delete cascade,
 recipient_id uuid not null references public.profiles(id) on delete cascade,
 read_at timestamptz,
 created_at timestamptz not null default now(),
 unique(expense_id,recipient_id)
);

-- Keep collection rows as description, amount, and notes only. When upgrading
-- the earlier detailed form, preserve its black-cell details inside notes.
update public.gmea_collections
set data=jsonb_build_object(
 'description',coalesce(data->>'description',''),
 'amount',coalesce(data->'amount','0'::jsonb),
 'sort_order',coalesce(data->'sort_order','0'::jsonb),
 'notes',coalesce(
  nullif(btrim(data->>'notes'),''),
  concat_ws(' · ',
   nullif(initcap(data->>'status'),''),
   nullif(btrim(data->>'method'),''),
   nullif(btrim(data->>'reference_number'),''),
   nullif(btrim(data->>'date'),''),
   nullif(initcap(replace(data->>'deposit_status','_',' ')),'')
  )
 )
);

update public.gmea_expenses
set data=(data-'notes') || jsonb_build_object(
 'refunded_amount',coalesce((data->>'refunded_amount')::numeric,0),
 'vat_rate',case when coalesce(data->>'vat_mode','off')='off' then 0 else 12 end
);

create table if not exists public.gmea_partners (
 id uuid primary key,
 project_id uuid not null references public.gmea_projects(id) on delete cascade,
 data jsonb not null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);

create table if not exists public.gmea_expense_options (
 id uuid primary key default gen_random_uuid(),
 field text not null check(field in ('supplier','method','invoice_name')),
 value text not null check(length(btrim(value)) between 1 and 200),
 created_at timestamptz not null default now()
);

create index if not exists gmea_expenses_project_idx
 on public.gmea_expenses(project_id);
create index if not exists gmea_collections_project_idx
 on public.gmea_collections(project_id);
create index if not exists gmea_expense_notifications_recipient_idx
 on public.gmea_expense_notifications(recipient_id,read_at,created_at desc);
create index if not exists gmea_partners_project_idx
 on public.gmea_partners(project_id);
create unique index if not exists gmea_expense_options_unique
 on public.gmea_expense_options(field,lower(value));

insert into public.gmea_expense_options(field,value)
select option_field,btrim(option_value)
from public.gmea_expenses expense
cross join lateral (values
 ('supplier',expense.data->>'supplier'),
 ('method',expense.data->>'method'),
 ('invoice_name',expense.data->>'invoice_name')
) as options(option_field,option_value)
where btrim(coalesce(option_value,''))<>''
on conflict do nothing;

insert into public.gmea_expense_options(field,value) values
 ('method','Cash'),
 ('method','Cheque'),
 ('method','Bank transfer'),
 ('method','GCash'),
 ('method','Online transfer'),
 ('invoice_name','GMEA MARKETING CORP.'),
 ('invoice_name','Prodisenyo Builders Corp.')
on conflict do nothing;

create or replace function public.can_read_gmea()
returns boolean language sql stable security definer set search_path=public
as $$ select exists(
 select 1 from public.profiles
 where id=auth.uid() and is_active and role::text in ('gmea','ceo')
) $$;

do $$
declare table_name text;
begin
 foreach table_name in array array[
  'gmea_projects','gmea_expenses','gmea_collections','gmea_partners','gmea_expense_options'
 ] loop
  execute format('alter table public.%I enable row level security',table_name);
  execute format('revoke all on public.%I from anon, authenticated',table_name);
  execute format('grant select on public.%I to authenticated',table_name);
  execute format('grant all on public.%I to service_role',table_name);
  execute format('drop policy if exists gmea_read on public.%I',table_name);
  execute format(
   'create policy gmea_read on public.%I for select to authenticated using(public.can_read_gmea())',
   table_name
  );
 end loop;
end $$;

alter table public.gmea_expense_notifications enable row level security;
revoke all on public.gmea_expense_notifications from anon,authenticated;
grant select on public.gmea_expense_notifications to authenticated;
grant all on public.gmea_expense_notifications to service_role;
drop policy if exists gmea_expense_notification_read on public.gmea_expense_notifications;
create policy gmea_expense_notification_read
 on public.gmea_expense_notifications for select to authenticated
 using(
  recipient_id=auth.uid() and exists(
   select 1 from public.profiles
   where id=auth.uid() and is_active and role::text='ceo'
  )
 );


-- ============================================================
-- Source: gmea-03-mutations.sql
-- ============================================================

create or replace function public.mutate_gmea_project(
 p_actor uuid,
 p_project uuid,
 p_version integer,
 p_command jsonb
)
returns uuid language plpgsql security definer set search_path=public as $$
declare
 project public.gmea_projects;
 kind text:=p_command->>'kind';
 value jsonb:=p_command->'value';
 entry jsonb;
 target_id uuid;
 position integer:=0;
 affected integer;
 is_new_expense boolean;
begin
 if not exists(
  select 1 from public.profiles
  where id=p_actor and role::text='gmea' and is_active
 ) then
  raise exception 'Only active GMEA users can manage projects';
 end if;

 if p_project is null then
  if kind<>'project' then raise exception 'Create a project first'; end if;
  insert into public.gmea_projects(
   name,client,location,contract_amount,duration,created_by,updated_by
  ) values(
   value->>'name',
   value->>'client',
   value->>'location',
   (value->>'contract_amount')::numeric,
   value->>'duration',
   p_actor,
   p_actor
  ) returning * into project;
  insert into public.gmea_partners(id,project_id,data) values
   (gen_random_uuid(),project.id,'{"name":"Eng. Ruel Dumaguit","percentage":50,"sort_order":0}'),
   (gen_random_uuid(),project.id,'{"name":"Sir Edward","percentage":50,"sort_order":1}');
  insert into public.gmea_collections(id,project_id,data) values
   (gen_random_uuid(),project.id,jsonb_build_object(
    'description','Down payment of the contract 80%',
    'amount',round(project.contract_amount*.8,2),
    'notes','',
    'sort_order',0
   )),
   (gen_random_uuid(),project.id,jsonb_build_object(
    'description','Completion and final turn over 20%',
    'amount',project.contract_amount-round(project.contract_amount*.8,2),
    'notes','',
    'sort_order',1
   ));
  return project.id;
 end if;

 select * into project
 from public.gmea_projects
 where id=p_project
 for update;
 if not found then raise exception 'Project not found'; end if;
 if p_version is distinct from project.version then
  raise exception 'This project changed. Reload the page before saving again.';
 end if;
 if kind='delete_project' then
  delete from public.gmea_projects where id=p_project;
  return p_project;
 end if;

 if kind='project' then
  update public.gmea_projects set
   name=value->>'name',
   client=value->>'client',
   location=value->>'location',
   contract_amount=(value->>'contract_amount')::numeric,
   duration=value->>'duration'
  where id=p_project;
 elsif kind='partners' then
  delete from public.gmea_partners where project_id=p_project;
  for entry in select * from jsonb_array_elements(value) loop
   insert into public.gmea_partners(id,project_id,data)
   values(
    (entry->>'id')::uuid,
    p_project,
    (entry-'id') || jsonb_build_object('sort_order',position)
   );
   position:=position+1;
  end loop;
 elsif kind='expense' then
  target_id:=(value->>'id')::uuid;
  select not exists(
   select 1 from public.gmea_expenses where id=target_id
  ) into is_new_expense;
  insert into public.gmea_expenses(id,project_id,data)
  values(target_id,p_project,value-'id')
  on conflict(id) do update
   set data=excluded.data,updated_at=now()
   where gmea_expenses.project_id=p_project;
  get diagnostics affected=row_count;
  if affected=0 then raise exception 'Entry does not belong to this project'; end if;

  insert into public.gmea_expense_options(field,value)
  select option_field,btrim(option_value)
  from (values
   ('supplier',value->>'supplier'),
   ('method',value->>'method'),
   ('invoice_name',value->>'invoice_name')
  ) as options(option_field,option_value)
  where btrim(coalesce(option_value,''))<>''
  on conflict do nothing;

  if is_new_expense then
   insert into public.gmea_expense_notifications(
    expense_id,project_id,recipient_id
   )
   select target_id,p_project,id
   from public.profiles
   where role::text='ceo' and is_active
   on conflict(expense_id,recipient_id) do nothing;
  end if;
 elsif kind='collections' then
  delete from public.gmea_collections where project_id=p_project;
  for entry in select * from jsonb_array_elements(value) loop
   insert into public.gmea_collections(id,project_id,data)
   values(
    (entry->>'id')::uuid,
    p_project,
    (entry-'id') || jsonb_build_object('sort_order',position)
   );
   position:=position+1;
  end loop;
 elsif kind='delete' and p_command->>'entity'='expense' then
  target_id:=(p_command->>'id')::uuid;
  delete from public.gmea_expenses where id=target_id and project_id=p_project;
  if not found then raise exception 'Entry cannot be removed'; end if;
 else
  raise exception 'Invalid operation';
 end if;

 update public.gmea_projects set
  version=version+1,
  updated_at=now(),
  updated_by=p_actor
 where id=p_project;
 return p_project;
end $$;

revoke all on function public.mutate_gmea_project(uuid,uuid,integer,jsonb)
 from public,anon,authenticated;
grant execute on function public.mutate_gmea_project(uuid,uuid,integer,jsonb)
 to service_role;

create or replace function public.mark_gmea_expense_viewed(
 p_actor uuid,
 p_project uuid,
 p_expense uuid
)
returns void language plpgsql security definer set search_path=public as $$
begin
 if not exists(
  select 1 from public.profiles
  where id=p_actor and role::text='ceo' and is_active
 ) then
  raise exception 'Only an active CEO can view this notification';
 end if;
 if not exists(
  select 1 from public.gmea_expenses
  where id=p_expense and project_id=p_project
 ) then
  raise exception 'Expense not found';
 end if;
 update public.gmea_expense_notifications
 set read_at=coalesce(read_at,now())
 where expense_id=p_expense and project_id=p_project and recipient_id=p_actor;
end $$;

revoke all on function public.mark_gmea_expense_viewed(uuid,uuid,uuid)
 from public,anon,authenticated;
grant execute on function public.mark_gmea_expense_viewed(uuid,uuid,uuid)
 to service_role;


-- ============================================================
-- Source: gmea-04-access.sql
-- ============================================================
-- Only tables whose existing migrations grant reads to every authenticated user.
-- Existing roles retain their current policies; this adds an exclusion for GMEA only.
do $$
declare table_name text;
begin
 foreach table_name in array array[
  'sites','employees','attendance_imports','attendance_records','role_rates','employee_branch_rates',
  'payroll_runs','payroll_run_items','payroll_run_daily_totals','payroll_adjustments','overtime_requests',
  'employee_work_schedules','payroll_holidays','employee_leave_records','payroll_attendance_days'
 ] loop
  if to_regclass('public.'||table_name) is not null then
   execute format('drop policy if exists exclude_gmea_read on public.%I',table_name);
   execute format('create policy exclude_gmea_read on public.%I as restrictive for select to authenticated
    using(coalesce(public.current_app_role()::text, '''') <> ''gmea'')',table_name);
  end if;
 end loop;
end $$;
-- Only a GMEA profile is guarded; existing account management uses service_role.
create or replace function public.guard_gmea_profile()
returns trigger language plpgsql set search_path=public as $$
begin
 if old.role::text='gmea' and current_user not in ('postgres','service_role','supabase_admin')
  and (new.role is distinct from old.role or new.is_active is distinct from old.is_active or new.id is distinct from old.id) then
  raise exception 'GMEA account privileges can only be changed through user management';
 end if;
 return new;
end $$;
drop trigger if exists guard_gmea_profile on public.profiles;
create trigger guard_gmea_profile before update on public.profiles for each row
 when (old.role::text='gmea') execute function public.guard_gmea_profile();


-- ============================================================
-- Source: gmea-05-contract-payments.sql
-- ============================================================
-- Contract-specific payment terms and append-only receipt history.
-- Safe to run after gmea-01 through gmea-04 on new or existing environments.

update public.gmea_collections
set data=data || jsonb_build_object(
  'value_mode',coalesce(nullif(data->>'value_mode',''),'fixed'),
  'percentage',case
    when data->>'value_mode'='percentage' then data->'percentage'
    else 'null'::jsonb
  end,
  'notes',coalesce(data->>'notes','')
);

create table if not exists public.gmea_collection_receipts (
  id uuid primary key,  
  project_id uuid not null references public.gmea_projects(id) on delete cascade,
  term_id uuid not null references public.gmea_collections(id) on delete restrict,
  amount numeric(16,2) not null check(amount > 0),
  received_date date not null,
  method text not null default '',
  reference_number text not null default '',
  notes text not null default '',
  status text not null default 'posted' check(status in ('posted','voided')),
  recorded_by uuid not null references public.profiles(id) on delete restrict,
  recorded_at timestamptz not null default now(),
  voided_by uuid references public.profiles(id) on delete restrict,
  voided_at timestamptz,
  void_reason text not null default '',
  constraint gmea_receipt_void_audit check(
    (status='posted' and voided_by is null and voided_at is null and void_reason='') or
    (status='voided' and voided_by is not null and voided_at is not null and length(btrim(void_reason))>0)
  )
);

create index if not exists gmea_receipts_project_idx
  on public.gmea_collection_receipts(project_id,received_date,recorded_at);
create index if not exists gmea_receipts_term_idx
  on public.gmea_collection_receipts(term_id,status);

alter table public.gmea_collection_receipts enable row level security;
revoke all on public.gmea_collection_receipts from anon,authenticated;
grant select on public.gmea_collection_receipts to authenticated;
grant all on public.gmea_collection_receipts to service_role;
drop policy if exists gmea_read on public.gmea_collection_receipts;
create policy gmea_read on public.gmea_collection_receipts
  for select to authenticated using(public.can_read_gmea());

create or replace function public.mutate_gmea_project(
  p_actor uuid,
  p_project uuid,
  p_version integer,
  p_command jsonb
)
returns uuid language plpgsql security definer set search_path=public as $$
declare
  project public.gmea_projects;
  kind text:=p_command->>'kind';
  value jsonb:=p_command->'value';
  details jsonb;
  contract jsonb;
  entry jsonb;
  target_id uuid;
  target_term public.gmea_collections;
  target_receipt public.gmea_collection_receipts;
  position integer:=0;
  affected integer;
  is_new_expense boolean;
  received_total numeric(16,2);
  scheduled_total numeric(16,2);
  term_count integer;
begin
  if not exists(
    select 1 from public.profiles
    where id=p_actor and role::text='gmea' and is_active
  ) then
    raise exception 'Only active GMEA users can manage projects';
  end if;

  if p_project is null then
    if kind<>'create_project' then raise exception 'Create a project first'; end if;
    details:=value->'details';
    contract:=value->'contract';
    select count(*),coalesce(sum((term->>'amount')::numeric),0)
    into term_count,scheduled_total
    from jsonb_array_elements(contract->'payment_terms') term;
    if term_count not between 1 and 30 then
      raise exception 'A contract requires between 1 and 30 payment terms';
    end if;
    if (contract->>'contract_amount')::numeric<=0
      or scheduled_total<>(contract->>'contract_amount')::numeric then
      raise exception 'Payment terms must total the contract amount';
    end if;
    insert into public.gmea_projects(
      name,client,location,contract_amount,duration,created_by,updated_by
    ) values(
      details->>'name',
      details->>'client',
      details->>'location',
      (contract->>'contract_amount')::numeric,
      details->>'duration',
      p_actor,
      p_actor
    ) returning * into project;
    insert into public.gmea_partners(id,project_id,data) values
      (gen_random_uuid(),project.id,'{"name":"Eng. Ruel Dumaguit","percentage":50,"sort_order":0}'),
      (gen_random_uuid(),project.id,'{"name":"Sir Edward","percentage":50,"sort_order":1}');
    for entry in select * from jsonb_array_elements(contract->'payment_terms') loop
      insert into public.gmea_collections(id,project_id,data)
      values(
        (entry->>'id')::uuid,
        project.id,
        (entry-'id') || jsonb_build_object('sort_order',position)
      );
      position:=position+1;
    end loop;
    return project.id;
  end if;

  select * into project
  from public.gmea_projects
  where id=p_project
  for update;
  if not found then raise exception 'Project not found'; end if;
  if p_version is distinct from project.version then
    raise exception 'This project changed. Reload the page before saving again.';
  end if;
  if kind='delete_project' then
    delete from public.gmea_projects where id=p_project;
    return p_project;
  end if;

  if kind='project_details' then
    update public.gmea_projects set
      name=value->>'name',
      client=value->>'client',
      location=value->>'location',
      duration=value->>'duration'
    where id=p_project;
  elsif kind='contract_terms' then
    select count(*),coalesce(sum((term->>'amount')::numeric),0)
    into term_count,scheduled_total
    from jsonb_array_elements(value->'payment_terms') term;
    if term_count not between 1 and 30 then
      raise exception 'A contract requires between 1 and 30 payment terms';
    end if;
    if (value->>'contract_amount')::numeric<=0
      or scheduled_total<>(value->>'contract_amount')::numeric then
      raise exception 'Payment terms must total the contract amount';
    end if;
    if exists(
      select 1
      from public.gmea_collections collection
      where collection.project_id=p_project
        and exists(
          select 1 from public.gmea_collection_receipts receipt
          where receipt.term_id=collection.id
        )
        and not exists(
          select 1
          from jsonb_array_elements(value->'payment_terms') proposed
          where (proposed->>'id')::uuid=collection.id
        )
    ) then
      raise exception 'A payment term with receipt history cannot be deleted';
    end if;

    for entry in select * from jsonb_array_elements(value->'payment_terms') loop
      target_id:=(entry->>'id')::uuid;
      select coalesce(sum(amount),0) into received_total
      from public.gmea_collection_receipts
      where term_id=target_id and project_id=p_project and status='posted';
      if (entry->>'amount')::numeric < received_total then
        raise exception 'A payment term cannot be reduced below its received amount';
      end if;
      insert into public.gmea_collections(id,project_id,data)
      values(
        target_id,
        p_project,
        (entry-'id') || jsonb_build_object('sort_order',position)
      )
      on conflict(id) do update
        set data=excluded.data,updated_at=now()
        where gmea_collections.project_id=p_project;
      get diagnostics affected=row_count;
      if affected=0 then raise exception 'Payment term does not belong to this project'; end if;
      position:=position+1;
    end loop;
    delete from public.gmea_collections collection
    where collection.project_id=p_project
      and not exists(
        select 1
        from jsonb_array_elements(value->'payment_terms') proposed
        where (proposed->>'id')::uuid=collection.id
      );
    update public.gmea_projects
    set contract_amount=(value->>'contract_amount')::numeric
    where id=p_project;
  elsif kind='record_receipt' then
    target_id:=(value->>'term_id')::uuid;
    select * into target_term
    from public.gmea_collections
    where id=target_id and project_id=p_project
    for update;
    if not found then raise exception 'Payment term not found'; end if;
    select coalesce(sum(amount),0) into received_total
    from public.gmea_collection_receipts
    where term_id=target_id and status='posted';
    if received_total+(value->>'amount')::numeric > (target_term.data->>'amount')::numeric then
      raise exception 'Receipt amount exceeds the payment term balance';
    end if;
    if (value->>'received_date')::date > current_date then
      raise exception 'Receipt date cannot be in the future';
    end if;
    insert into public.gmea_collection_receipts(
      id,project_id,term_id,amount,received_date,method,
      reference_number,notes,recorded_by
    ) values(
      (value->>'id')::uuid,
      p_project,
      target_id,
      (value->>'amount')::numeric,
      (value->>'received_date')::date,
      coalesce(value->>'method',''),
      coalesce(value->>'reference_number',''),
      coalesce(value->>'notes',''),
      p_actor
    );
  elsif kind='void_receipt' then
    target_id:=(p_command->>'receipt_id')::uuid;
    select * into target_receipt
    from public.gmea_collection_receipts
    where id=target_id and project_id=p_project
    for update;
    if not found then raise exception 'Receipt not found'; end if;
    if target_receipt.status<>'posted' then raise exception 'Receipt is already voided'; end if;
    update public.gmea_collection_receipts set
      status='voided',
      voided_by=p_actor,
      voided_at=now(),
      void_reason=p_command->>'reason'
    where id=target_id;
  elsif kind='partners' then
    delete from public.gmea_partners where project_id=p_project;
    for entry in select * from jsonb_array_elements(value) loop
      insert into public.gmea_partners(id,project_id,data)
      values(
        (entry->>'id')::uuid,
        p_project,
        (entry-'id') || jsonb_build_object('sort_order',position)
      );
      position:=position+1;
    end loop;
  elsif kind='expense' then
    target_id:=(value->>'id')::uuid;
    select not exists(
      select 1 from public.gmea_expenses where id=target_id
    ) into is_new_expense;
    insert into public.gmea_expenses(id,project_id,data)
    values(target_id,p_project,value-'id')
    on conflict(id) do update
      set data=excluded.data,updated_at=now()
      where gmea_expenses.project_id=p_project;
    get diagnostics affected=row_count;
    if affected=0 then raise exception 'Entry does not belong to this project'; end if;

    insert into public.gmea_expense_options(field,value)
    select option_field,btrim(option_value)
    from (values
      ('supplier',value->>'supplier'),
      ('method',value->>'method'),
      ('invoice_name',value->>'invoice_name')
    ) as options(option_field,option_value)
    where btrim(coalesce(option_value,''))<>''
    on conflict do nothing;

    if is_new_expense then
      insert into public.gmea_expense_notifications(
        expense_id,project_id,recipient_id
      )
      select target_id,p_project,id
      from public.profiles
      where role::text='ceo' and is_active
      on conflict(expense_id,recipient_id) do nothing;
    end if;
  elsif kind='delete' and p_command->>'entity'='expense' then
    target_id:=(p_command->>'id')::uuid;
    delete from public.gmea_expenses where id=target_id and project_id=p_project;
    if not found then raise exception 'Entry cannot be removed'; end if;
  else
    raise exception 'Invalid operation';
  end if;

  update public.gmea_projects set
    version=version+1,
    updated_at=now(),
    updated_by=p_actor
  where id=p_project;
  return p_project;
end $$;

revoke all on function public.mutate_gmea_project(uuid,uuid,integer,jsonb)
  from public,anon,authenticated;
grant execute on function public.mutate_gmea_project(uuid,uuid,integer,jsonb)
  to service_role;


-- ============================================================
-- Source: gmea-06-project-appearance.sql
-- ============================================================
-- Adds a short project title and user-selected container color.
-- Safe to run after gmea-01 through gmea-05 on new or existing environments.

alter table public.gmea_projects
  add column if not exists title text,
  add column if not exists color text;

update public.gmea_projects
set title=coalesce(nullif(btrim(title),''),btrim(name));

update public.gmea_projects
set color=case upper(btrim(title))
  when 'MARAMAG' then '#00FF00'
  when 'BULUA' then '#FF0000'
  when 'BFAR' then '#000000'
  when 'CVH- PABX-FDAS' then '#0000FF'
  when 'CVH-CCTV NETWORK' then '#FF00FF'
  when 'CVH -IP CCTV 2AMP 13 CAMERAS' then '#FFFF00'
  when 'ROYAL CABLE PSA CONDUIT' then '#9900FF'
  when 'FULLYBOOKED KETKAI' then '#CC0000'
  else coalesce(nullif(upper(color),''),'#FFFFFF')
end;

alter table public.gmea_projects
  alter column title set default '',
  alter column title set not null,
  alter column color set default '#FFFFFF',
  alter column color set not null;

do $$
begin
  if not exists(
    select 1 from pg_constraint
    where conname='gmea_project_color_hex'
      and conrelid='public.gmea_projects'::regclass
  ) then
    alter table public.gmea_projects
      add constraint gmea_project_color_hex
      check(color ~ '^#[0-9A-F]{6}$');
  end if;
end $$;

-- Keep the mature payment/expense mutation implementation as the core, then
-- wrap it so appearance changes remain part of the same database transaction.
do $$
begin
  if to_regprocedure('public.mutate_gmea_project_core(uuid,uuid,integer,jsonb)') is null then
    alter function public.mutate_gmea_project(uuid,uuid,integer,jsonb)
      rename to mutate_gmea_project_core;
  end if;
end $$;

create or replace function public.mutate_gmea_project(
  p_actor uuid,
  p_project uuid,
  p_version integer,
  p_command jsonb
)
returns uuid language plpgsql security definer set search_path=public as $$
declare
  result_id uuid;
  details jsonb;
begin
  result_id:=public.mutate_gmea_project_core(
    p_actor,
    p_project,
    p_version,
    p_command
  );

  if p_command->>'kind' in ('create_project','project_details') then
    details:=case
      when p_command->>'kind'='create_project'
        then p_command->'value'->'details'
      else p_command->'value'
    end;
    update public.gmea_projects
    set title=details->>'title',color=upper(details->>'color')
    where id=result_id;
  end if;

  return result_id;
end $$;

revoke all on function public.mutate_gmea_project_core(uuid,uuid,integer,jsonb)
  from public,anon,authenticated;
grant execute on function public.mutate_gmea_project_core(uuid,uuid,integer,jsonb)
  to service_role;
revoke all on function public.mutate_gmea_project(uuid,uuid,integer,jsonb)
  from public,anon,authenticated;
grant execute on function public.mutate_gmea_project(uuid,uuid,integer,jsonb)
  to service_role;


-- ============================================================
-- Source: gmea-07-project-tax.sql
-- ============================================================
-- Adds optional per-project tax while preserving pre-tax contract revenue.
-- Safe to run after gmea-01 through gmea-06 on new or existing environments.

alter table public.gmea_projects
  add column if not exists tax_rate numeric(5,2);

update public.gmea_projects set tax_rate=0 where tax_rate is null;

alter table public.gmea_projects
  alter column tax_rate set default 0,
  alter column tax_rate set not null;

do $$
begin
  if not exists(
    select 1 from pg_constraint
    where conname='gmea_project_tax_rate_range'
      and conrelid='public.gmea_projects'::regclass
  ) then
    alter table public.gmea_projects
      add constraint gmea_project_tax_rate_range
      check(tax_rate between 0 and 100);
  end if;
end $$;

-- Retain the mature mutation implementation, including appearance handling,
-- and adapt contract commands so its existing schedule checks use gross total.
do $$
begin
  if to_regprocedure('public.mutate_gmea_project_without_tax(uuid,uuid,integer,jsonb)') is null then
    alter function public.mutate_gmea_project(uuid,uuid,integer,jsonb)
      rename to mutate_gmea_project_without_tax;
  end if;
end $$;

create or replace function public.mutate_gmea_project(
  p_actor uuid,
  p_project uuid,
  p_version integer,
  p_command jsonb
)
returns uuid language plpgsql security definer set search_path=public as $$
declare
  result_id uuid;
  adjusted_command jsonb:=p_command;
  contract_value jsonb;
  base_contract numeric;
  project_tax_rate numeric;
  gross_contract numeric;
begin
  if p_command->>'kind' in ('create_project','contract_terms') then
    contract_value:=case
      when p_command->>'kind'='create_project'
        then p_command->'value'->'contract'
      else p_command->'value'
    end;
    base_contract:=(contract_value->>'contract_amount')::numeric;
    project_tax_rate:=coalesce((contract_value->>'tax_rate')::numeric,0);

    if project_tax_rate < 0 or project_tax_rate > 100 then
      raise exception 'Tax rate must be between 0 and 100.';
    end if;

    gross_contract:=round(base_contract * (1 + project_tax_rate / 100),2);
    adjusted_command:=case
      when p_command->>'kind'='create_project' then
        jsonb_set(p_command,'{value,contract,contract_amount}',to_jsonb(gross_contract),true)
      else
        jsonb_set(p_command,'{value,contract_amount}',to_jsonb(gross_contract),true)
    end;
  end if;

  result_id:=public.mutate_gmea_project_without_tax(
    p_actor,
    p_project,
    p_version,
    adjusted_command
  );

  if p_command->>'kind' in ('create_project','contract_terms') then
    update public.gmea_projects
    set contract_amount=base_contract,tax_rate=project_tax_rate
    where id=result_id;
  end if;

  return result_id;
end $$;

revoke all on function public.mutate_gmea_project_without_tax(uuid,uuid,integer,jsonb)
  from public,anon,authenticated;
grant execute on function public.mutate_gmea_project_without_tax(uuid,uuid,integer,jsonb)
  to service_role;
revoke all on function public.mutate_gmea_project(uuid,uuid,integer,jsonb)
  from public,anon,authenticated;
grant execute on function public.mutate_gmea_project(uuid,uuid,integer,jsonb)
  to service_role;


-- ============================================================
-- Source: gmea-08-project-status.sql
-- ============================================================
-- Adds an active/completed lifecycle without removing project history.
-- Safe to run after gmea-01 through gmea-07 on new or existing environments.

alter table public.gmea_projects
  add column if not exists status text,
  add column if not exists completed_at timestamptz,
  add column if not exists completed_by uuid references public.profiles(id) on delete set null;

update public.gmea_projects set status='active' where status is null;

alter table public.gmea_projects
  alter column status set default 'active',
  alter column status set not null;

do $$
begin
  if not exists(
    select 1 from pg_constraint
    where conname='gmea_project_status_valid'
      and conrelid='public.gmea_projects'::regclass
  ) then
    alter table public.gmea_projects
      add constraint gmea_project_status_valid
      check(status in ('active','completed'));
  end if;
end $$;

do $$
begin
  if to_regprocedure('public.mutate_gmea_project_without_status(uuid,uuid,integer,jsonb)') is null then
    alter function public.mutate_gmea_project(uuid,uuid,integer,jsonb)
      rename to mutate_gmea_project_without_status;
  end if;
end $$;

create or replace function public.mutate_gmea_project(
  p_actor uuid,
  p_project uuid,
  p_version integer,
  p_command jsonb
)
returns uuid language plpgsql security definer set search_path=public as $$
declare
  current_project public.gmea_projects;
  next_status text;
begin
  if p_command->>'kind'<>'project_status' then
    return public.mutate_gmea_project_without_status(
      p_actor,
      p_project,
      p_version,
      p_command
    );
  end if;

  if not exists(
    select 1 from public.profiles
    where id=p_actor and role::text='gmea' and is_active
  ) then
    raise exception 'Only active GMEA users can manage projects';
  end if;
  if p_project is null then raise exception 'Create a project first'; end if;

  select * into current_project
  from public.gmea_projects
  where id=p_project
  for update;
  if not found then raise exception 'Project not found'; end if;
  if p_version is distinct from current_project.version then
    raise exception 'This project changed. Reload the page before saving again.';
  end if;

  next_status:=p_command->'value'->>'status';
  if next_status not in ('active','completed') then
    raise exception 'Select a valid project status.';
  end if;

  update public.gmea_projects set
    status=next_status,
    completed_at=case when next_status='completed' then now() else null end,
    completed_by=case when next_status='completed' then p_actor else null end,
    updated_by=p_actor,
    version=version+1,
    updated_at=now()
  where id=p_project;

  return p_project;
end $$;

revoke all on function public.mutate_gmea_project_without_status(uuid,uuid,integer,jsonb)
  from public,anon,authenticated;
grant execute on function public.mutate_gmea_project_without_status(uuid,uuid,integer,jsonb)
  to service_role;
revoke all on function public.mutate_gmea_project(uuid,uuid,integer,jsonb)
  from public,anon,authenticated;
grant execute on function public.mutate_gmea_project(uuid,uuid,integer,jsonb)
  to service_role;


-- ============================================================
-- Source: gmea-operation-expenses.sql
-- ============================================================
create table if not exists public.gmea_operation_expenses (
  id uuid primary key,
  date date not null,
  category text not null check(category in ('Transportation','Water','Salary','Electricity')),
  description text not null check(length(btrim(description)) between 1 and 1000),
  amount numeric(14,2) not null check(amount>0 and amount<=10000000000),
  payee text not null default '' check(length(payee)<=200),
  method text not null default '' check(length(method)<=100),
  reference text not null default '' check(length(reference)<=100),
  notes text not null default '' check(length(notes)<=1000),
  version integer not null default 1 check(version>0),
  created_by uuid not null references public.profiles(id),
  updated_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists gmea_operation_expenses_date on public.gmea_operation_expenses(date,category);
alter table public.gmea_operation_expenses enable row level security;
revoke all on public.gmea_operation_expenses from anon,authenticated;
grant select on public.gmea_operation_expenses to authenticated;
grant all on public.gmea_operation_expenses to service_role;
do $$ begin
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='gmea_operation_expenses' and policyname='gmea_operation_expenses_read') then
    create policy gmea_operation_expenses_read on public.gmea_operation_expenses for select to authenticated
      using(exists(select 1 from public.profiles where id=auth.uid() and is_active and role::text in ('gmea','ceo')));
  end if;
end $$;
notify pgrst, 'reload schema';

-- ============================================================
-- Source: gmea-rentals-01-foundation.sql
-- ============================================================
-- Independent foundation for the GMEA Rentals module.
-- This migration does not alter or reference existing GMEA Projects data.

create table if not exists public.gmea_rental_equipment (
  id uuid primary key default gen_random_uuid(),
  code text not null check(length(btrim(code)) between 1 and 100),
  name text not null check(length(btrim(name)) between 1 and 200),
  description text not null default '',
  serial_number text not null default '',
  default_rate numeric(16,2) not null default 0 check(default_rate >= 0),
  rate_unit text not null default 'day'
    check(rate_unit in ('hour','day','week','month','fixed')),
  status text not null default 'available'
    check(status in ('available','rented','maintenance','inactive')),
  version integer not null default 1 check(version >= 1),
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists gmea_rental_equipment_code_unique
  on public.gmea_rental_equipment(lower(code));
create index if not exists gmea_rental_equipment_status_idx
  on public.gmea_rental_equipment(status,name);

create table if not exists public.gmea_rentals (
  id uuid primary key default gen_random_uuid(),
  rental_number text not null
    check(length(btrim(rental_number)) between 1 and 100),
  customer_name text not null
    check(length(btrim(customer_name)) between 1 and 200),
  customer_contact text not null default '',
  customer_address text not null default '',
  site_location text not null default '',
  start_date date not null,
  expected_return_date date,
  actual_return_date date,
  status text not null default 'draft'
    check(status in ('draft','active','completed','cancelled')),
  notes text not null default '',
  version integer not null default 1 check(version >= 1),
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint gmea_rental_expected_return_valid check(
    expected_return_date is null or expected_return_date >= start_date
  ),
  constraint gmea_rental_actual_return_valid check(
    actual_return_date is null or actual_return_date >= start_date
  )
);

create unique index if not exists gmea_rentals_number_unique
  on public.gmea_rentals(lower(rental_number));
create index if not exists gmea_rentals_status_dates_idx
  on public.gmea_rentals(status,start_date,expected_return_date);

create table if not exists public.gmea_rental_items (
  id uuid primary key default gen_random_uuid(),
  rental_id uuid not null references public.gmea_rentals(id) on delete cascade,
  equipment_id uuid not null
    references public.gmea_rental_equipment(id) on delete restrict,
  equipment_name text not null
    check(length(btrim(equipment_name)) between 1 and 200),
  quantity numeric(12,2) not null default 1 check(quantity > 0),
  rate numeric(16,2) not null default 0 check(rate >= 0),
  rate_unit text not null default 'day'
    check(rate_unit in ('hour','day','week','month','fixed')),
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists gmea_rental_items_rental_idx
  on public.gmea_rental_items(rental_id,created_at);
create index if not exists gmea_rental_items_equipment_idx
  on public.gmea_rental_items(equipment_id,rental_id);

create table if not exists public.gmea_rental_workers (
  id uuid primary key default gen_random_uuid(),
  worker_code text,
  full_name text not null check(length(btrim(full_name)) between 1 and 200),
  role_name text not null default '',
  contact_number text not null default '',
  default_rate numeric(16,2) not null default 0 check(default_rate >= 0),
  status text not null default 'active'
    check(status in ('active','inactive')),
  version integer not null default 1 check(version >= 1),
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint gmea_rental_worker_code_valid check(
    worker_code is null or length(btrim(worker_code)) between 1 and 100
  )
);

create unique index if not exists gmea_rental_workers_code_unique
  on public.gmea_rental_workers(lower(worker_code))
  where worker_code is not null;
create index if not exists gmea_rental_workers_status_name_idx
  on public.gmea_rental_workers(status,full_name);

create table if not exists public.gmea_rental_worker_assignments (
  id uuid primary key default gen_random_uuid(),
  rental_id uuid not null references public.gmea_rentals(id) on delete cascade,
  worker_id uuid not null
    references public.gmea_rental_workers(id) on delete restrict,
  assigned_from date not null,
  assigned_until date,
  rate numeric(16,2) not null default 0 check(rate >= 0),
  status text not null default 'assigned'
    check(status in ('assigned','completed','cancelled')),
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint gmea_rental_worker_assignment_dates_valid check(
    assigned_until is null or assigned_until >= assigned_from
  )
);

create index if not exists gmea_rental_worker_assignments_rental_idx
  on public.gmea_rental_worker_assignments(rental_id,assigned_from);
create index if not exists gmea_rental_worker_assignments_worker_idx
  on public.gmea_rental_worker_assignments(worker_id,status);

create table if not exists public.gmea_rental_payments (
  id uuid primary key default gen_random_uuid(),
  rental_id uuid not null references public.gmea_rentals(id) on delete cascade,
  amount numeric(16,2) not null check(amount > 0),
  payment_date date not null,
  method text not null default '',
  reference_number text not null default '',
  notes text not null default '',
  status text not null default 'posted'
    check(status in ('posted','voided')),
  recorded_by uuid not null references public.profiles(id) on delete restrict,
  recorded_at timestamptz not null default now(),
  voided_by uuid references public.profiles(id) on delete restrict,
  voided_at timestamptz,
  void_reason text not null default '',
  constraint gmea_rental_payment_void_audit check(
    (status='posted' and voided_by is null and voided_at is null and void_reason='')
    or
    (status='voided' and voided_by is not null and voided_at is not null
      and length(btrim(void_reason)) > 0)
  )
);

create index if not exists gmea_rental_payments_rental_idx
  on public.gmea_rental_payments(rental_id,payment_date,recorded_at);

create table if not exists public.gmea_rental_expense_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null check(length(btrim(name)) between 1 and 100),
  is_active boolean not null default true,
  sort_order integer not null default 0 check(sort_order >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists gmea_rental_expense_categories_name_unique
  on public.gmea_rental_expense_categories(lower(name));

create table if not exists public.gmea_rental_expenses (
  id uuid primary key default gen_random_uuid(),
  rental_id uuid references public.gmea_rentals(id) on delete cascade,
  equipment_id uuid
    references public.gmea_rental_equipment(id) on delete restrict,
  category_id uuid not null
    references public.gmea_rental_expense_categories(id) on delete restrict,
  expense_date date not null,
  description text not null
    check(length(btrim(description)) between 1 and 1000),
  supplier text not null default '',
  invoice_number text not null default '',
  amount numeric(16,2) not null check(amount > 0),
  refunded_amount numeric(16,2) not null default 0
    check(refunded_amount >= 0),
  vat_mode text not null default 'off'
    check(vat_mode in ('off','inclusive','exclusive')),
  vat_rate numeric(5,2) not null default 0
    check(vat_rate between 0 and 100),
  method text not null default '',
  notes text not null default '',
  created_by uuid not null references public.profiles(id) on delete restrict,
  updated_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint gmea_rental_expense_vat_valid check(
    (vat_mode='off' and vat_rate=0)
    or (vat_mode in ('inclusive','exclusive') and vat_rate > 0)
  )
);

create index if not exists gmea_rental_expenses_rental_idx
  on public.gmea_rental_expenses(rental_id,expense_date,created_at);
create index if not exists gmea_rental_expenses_equipment_idx
  on public.gmea_rental_expenses(equipment_id,expense_date);
create index if not exists gmea_rental_expenses_category_idx
  on public.gmea_rental_expenses(category_id,expense_date);

create table if not exists public.gmea_rental_expense_notifications (
  id uuid primary key default gen_random_uuid(),
  expense_id uuid not null
    references public.gmea_rental_expenses(id) on delete cascade,
  rental_id uuid references public.gmea_rentals(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  unique(expense_id,recipient_id)
);

comment on table public.gmea_rental_expense_notifications is
  'Per-CEO read state for future GMEA Rentals expense notifications.';

create index if not exists gmea_rental_expense_notifications_recipient_idx
  on public.gmea_rental_expense_notifications(
    recipient_id,read_at,created_at desc
  );

create or replace function public.can_read_gmea_rentals()
returns boolean
language sql
stable
security definer
set search_path=public
as $$
  select exists(
    select 1
    from public.profiles
    where id=auth.uid()
      and is_active
      and role::text in ('gmea','ceo')
  )
$$;

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'gmea_rental_equipment',
    'gmea_rentals',
    'gmea_rental_items',
    'gmea_rental_workers',
    'gmea_rental_worker_assignments',
    'gmea_rental_payments',
    'gmea_rental_expense_categories',
    'gmea_rental_expenses'
  ] loop
    execute format('alter table public.%I enable row level security',table_name);
    execute format('revoke all on public.%I from anon,authenticated',table_name);
    execute format('grant select on public.%I to authenticated',table_name);
    execute format('grant all on public.%I to service_role',table_name);

    if not exists(
      select 1 from pg_policies
      where schemaname='public'
        and tablename=table_name
        and policyname='gmea_rentals_read'
    ) then
      execute format(
        'create policy gmea_rentals_read on public.%I for select to authenticated using(public.can_read_gmea_rentals())',
        table_name
      );
    end if;
  end loop;
end $$;

alter table public.gmea_rental_expense_notifications enable row level security;
revoke all on public.gmea_rental_expense_notifications from anon,authenticated;
grant select on public.gmea_rental_expense_notifications to authenticated;
grant all on public.gmea_rental_expense_notifications to service_role;

do $$
begin
  if not exists(
    select 1 from pg_policies
    where schemaname='public'
      and tablename='gmea_rental_expense_notifications'
      and policyname='gmea_rental_expense_notification_read'
  ) then
    create policy gmea_rental_expense_notification_read
      on public.gmea_rental_expense_notifications
      for select to authenticated
      using(
        recipient_id=auth.uid()
        and exists(
          select 1 from public.profiles
          where id=auth.uid() and is_active and role::text='ceo'
        )
      );
  end if;
end $$;


-- ============================================================
-- Source: gmea-rentals-02-equipment-management.sql
-- ============================================================
-- Equipment-management upgrade. Safe after gmea-rentals-01-foundation.sql.

alter table public.gmea_rental_equipment
  add column if not exists equipment_type text not null default 'Other',
  add column if not exists plate_number text not null default '',
  add column if not exists notes text not null default '',
  add column if not exists is_active boolean not null default true;

alter table public.gmea_rental_equipment
  alter column default_rate drop not null,
  alter column default_rate drop default,
  alter column rate_unit drop not null,
  alter column rate_unit drop default;

update public.gmea_rental_equipment
set status='on_rental'
where status='rented';

update public.gmea_rental_equipment
set is_active=(status <> 'inactive');

alter table public.gmea_rental_equipment
  drop constraint if exists gmea_rental_equipment_status_check;

alter table public.gmea_rental_equipment
  add constraint gmea_rental_equipment_status_check
  check(status in ('available','reserved','on_rental','maintenance','inactive'));

create index if not exists gmea_rental_equipment_active_status_idx
  on public.gmea_rental_equipment(is_active,status,name);

create or replace function public.mutate_gmea_rental_equipment(
  p_actor uuid,
  p_equipment uuid,
  p_version integer,
  p_command jsonb
)
returns uuid language plpgsql security definer set search_path=public as $$
declare
  equipment public.gmea_rental_equipment;
  value jsonb:=p_command->'value';
  command_kind text:=p_command->>'kind';
  result_id uuid;
begin
  if not exists(
    select 1 from public.profiles
    where id=p_actor and role::text='gmea' and is_active
  ) then
    raise exception 'Only active GMEA users can manage equipment';
  end if;

  if p_equipment is null then
    if command_kind <> 'create' then raise exception 'Create equipment first'; end if;
    insert into public.gmea_rental_equipment(
      code,name,equipment_type,plate_number,default_rate,rate_unit,notes,status,
      is_active,created_by,updated_by
    ) values(
      value->>'code',value->>'name',value->>'equipment_type',
      coalesce(value->>'plate_number',''),
      nullif(value->>'default_rate','')::numeric,nullif(value->>'rate_unit',''),
      coalesce(value->>'notes',''),value->>'status',
      coalesce((value->>'is_active')::boolean,true),p_actor,p_actor
    ) returning id into result_id;
    return result_id;
  end if;

  select * into equipment from public.gmea_rental_equipment
  where id=p_equipment for update;
  if not found then raise exception 'Equipment not found'; end if;
  if p_version is distinct from equipment.version then
    raise exception 'This equipment changed. Reload before saving again.';
  end if;

  if command_kind='deactivate' then
    update public.gmea_rental_equipment set
      status='inactive',is_active=false,version=version+1,updated_at=now(),updated_by=p_actor
    where id=p_equipment;
  elsif command_kind='update' then
    update public.gmea_rental_equipment set
      code=value->>'code',name=value->>'name',equipment_type=value->>'equipment_type',
      plate_number=coalesce(value->>'plate_number',''),
      default_rate=nullif(value->>'default_rate','')::numeric,
      rate_unit=nullif(value->>'rate_unit',''),notes=coalesce(value->>'notes',''),
      status=value->>'status',is_active=coalesce((value->>'is_active')::boolean,true),
      version=version+1,updated_at=now(),updated_by=p_actor
    where id=p_equipment;
  else
    raise exception 'Invalid equipment operation';
  end if;
  return p_equipment;
end $$;

revoke all on function public.mutate_gmea_rental_equipment(uuid,uuid,integer,jsonb)
  from public,anon,authenticated;
grant execute on function public.mutate_gmea_rental_equipment(uuid,uuid,integer,jsonb)
  to service_role;


-- ============================================================
-- Source: gmea-rentals-03-rental-workspace.sql
-- ============================================================
-- Rental creation and equipment scheduling. Safe after gmea-rentals-02.

do $$
begin
  if not exists(
    select 1 from pg_constraint
    where conname='gmea_rental_item_fixed_quantity'
      and conrelid='public.gmea_rental_items'::regclass
  ) then
    alter table public.gmea_rental_items
      add constraint gmea_rental_item_fixed_quantity
      check(rate_unit <> 'fixed' or quantity=1) not valid;
  end if;
end $$;

create unique index if not exists gmea_rental_items_equipment_unique
  on public.gmea_rental_items(rental_id,equipment_id);

create or replace function public.mutate_gmea_rental(
  p_actor uuid,
  p_rental uuid,
  p_version integer,
  p_command jsonb
)
returns uuid language plpgsql security definer set search_path=public as $$
declare
  value jsonb:=p_command->'value';
  item jsonb;
  equipment public.gmea_rental_equipment;
  rental_id uuid;
  target_equipment_id uuid;
  start_on date;
  end_on date;
  rental_status text;
  rate_type text;
  unit_rate numeric(16,2);
  billable_quantity numeric(12,2);
  item_count integer;
begin
  if not exists(
    select 1 from public.profiles
    where id=p_actor and role::text='gmea' and is_active
  ) then
    raise exception 'Only active GMEA users can manage rentals';
  end if;
  if p_rental is not null or p_version is not null or p_command->>'kind' <> 'create' then
    raise exception 'Invalid rental operation';
  end if;

  start_on:=(value->>'start_date')::date;
  end_on:=(value->>'end_date')::date;
  rental_status:=value->>'status';
  if end_on < start_on then raise exception 'End date cannot be before start date'; end if;
  if rental_status not in ('draft','active','completed','cancelled') then
    raise exception 'Invalid rental status';
  end if;
  select jsonb_array_length(value->'items') into item_count;
  if item_count not between 1 and 100 then
    raise exception 'Add between 1 and 100 equipment items';
  end if;
  if exists(
    select 1 from jsonb_array_elements(value->'items') proposed
    group by proposed->>'equipment_id' having count(*) > 1
  ) then
    raise exception 'Each equipment unit can only appear once per rental';
  end if;

  -- Lock selected units in stable order to serialize concurrent scheduling.
  perform 1 from public.gmea_rental_equipment e
  where e.id in (
    select (proposed->>'equipment_id')::uuid
    from jsonb_array_elements(value->'items') proposed
  ) order by e.id for update;

  for item in select * from jsonb_array_elements(value->'items') loop
    target_equipment_id:=(item->>'equipment_id')::uuid;
    select * into equipment from public.gmea_rental_equipment where id=target_equipment_id;
    if not found then raise exception 'Equipment not found'; end if;
    if not equipment.is_active or equipment.status in ('maintenance','inactive') then
      raise exception 'Equipment % is not available for rental',equipment.name;
    end if;
    if exists(
      select 1
      from public.gmea_rental_items existing_item
      join public.gmea_rentals existing_rental on existing_rental.id=existing_item.rental_id
      where existing_item.equipment_id=target_equipment_id
        and existing_rental.status <> 'cancelled'
        and existing_rental.start_date <= end_on
        and coalesce(existing_rental.expected_return_date,existing_rental.start_date) >= start_on
    ) then
      raise exception 'Equipment % is already assigned during these dates',equipment.name;
    end if;
  end loop;

  insert into public.gmea_rentals(
    rental_number,customer_name,site_location,start_date,expected_return_date,
    notes,status,created_by,updated_by
  ) values(
    value->>'rental_number',value->>'client',value->>'location',start_on,end_on,
    coalesce(value->>'notes',''),rental_status,p_actor,p_actor
  ) returning id into rental_id;

  for item in select * from jsonb_array_elements(value->'items') loop
    target_equipment_id:=(item->>'equipment_id')::uuid;
    select * into equipment from public.gmea_rental_equipment where id=target_equipment_id;
    rate_type:=item->>'rate_type';
    unit_rate:=(item->>'unit_rate')::numeric;
    billable_quantity:=case when rate_type='fixed' then 1 else (item->>'quantity')::numeric end;
    if rate_type not in ('hour','day','week','month','fixed')
      or unit_rate < 0 or billable_quantity <= 0 then
      raise exception 'Invalid equipment billing details';
    end if;
    insert into public.gmea_rental_items(
      id,rental_id,equipment_id,equipment_name,quantity,rate,rate_unit,notes
    ) values(
      (item->>'id')::uuid,rental_id,target_equipment_id,equipment.name,
      billable_quantity,unit_rate,rate_type,''
    );
  end loop;
  return rental_id;
end $$;

revoke all on function public.mutate_gmea_rental(uuid,uuid,integer,jsonb)
  from public,anon,authenticated;
grant execute on function public.mutate_gmea_rental(uuid,uuid,integer,jsonb)
  to service_role;


-- ============================================================
-- Source: gmea-rentals-04-collections.sql
-- ============================================================
-- Rental collections with append-only payment audit history.
-- Safe to run after gmea-rentals-03.

comment on table public.gmea_rental_payments is
  'Posted and voided GMEA Rental payments. Voided rows remain as audit history.';

create index if not exists gmea_rental_payments_rental_status_idx
  on public.gmea_rental_payments(rental_id,status,payment_date,recorded_at);

create or replace function public.mutate_gmea_rental_collection(
  p_actor uuid,
  p_rental uuid,
  p_version integer,
  p_command jsonb
)
returns uuid
language plpgsql
security definer
set search_path=public
as $$
declare
  rental public.gmea_rentals;
  payment public.gmea_rental_payments;
  kind text:=p_command->>'kind';
  value jsonb:=p_command->'value';
  target_id uuid;
  charge_total numeric(16,2);
  received_total numeric(16,2);
  payment_amount numeric(16,2);
  payment_on date;
  reason_text text;
begin
  if not exists(
    select 1 from public.profiles
    where id=p_actor and role::text='gmea' and is_active
  ) then
    raise exception 'Only active GMEA users can manage rental collections';
  end if;
  if p_rental is null or p_version is null or p_version < 1 then
    raise exception 'Rental and version are required';
  end if;

  select * into rental
  from public.gmea_rentals
  where id=p_rental
  for update;
  if not found then raise exception 'Rental not found'; end if;
  if rental.version<>p_version then
    raise exception 'This rental changed. Reload before saving';
  end if;

  select coalesce(sum(rate*quantity),0) into charge_total
  from public.gmea_rental_items
  where rental_id=p_rental;

  if kind='record_payment' then
    target_id:=(value->>'id')::uuid;
    payment_amount:=(value->>'amount')::numeric;
    payment_on:=(value->>'payment_date')::date;
    if payment_amount<=0 then
      raise exception 'Payment amount must be greater than zero';
    end if;
    if payment_on>current_date then
      raise exception 'Payment date cannot be in the future';
    end if;
    if length(coalesce(value->>'method',''))>100
      or length(coalesce(value->>'reference_number',''))>100
      or length(coalesce(value->>'notes',''))>1000 then
      raise exception 'Payment details are too long';
    end if;
    select coalesce(sum(amount),0) into received_total
    from public.gmea_rental_payments
    where rental_id=p_rental and status='posted';
    if received_total+payment_amount>charge_total then
      raise exception 'Payment amount exceeds the remaining rental balance';
    end if;
    insert into public.gmea_rental_payments(
      id,rental_id,amount,payment_date,method,reference_number,notes,recorded_by
    ) values(
      target_id,p_rental,payment_amount,payment_on,
      coalesce(value->>'method',''),
      coalesce(value->>'reference_number',''),
      coalesce(value->>'notes',''),
      p_actor
    );
  elsif kind='void_payment' then
    target_id:=(p_command->>'payment_id')::uuid;
    reason_text:=btrim(coalesce(p_command->>'reason',''));
    if length(reason_text) not between 1 and 500 then
      raise exception 'Void reason is required and must be within 500 characters';
    end if;
    select * into payment
    from public.gmea_rental_payments
    where id=target_id and rental_id=p_rental
    for update;
    if not found then raise exception 'Payment not found'; end if;
    if payment.status<>'posted' then
      raise exception 'Payment is already voided';
    end if;
    update public.gmea_rental_payments
    set status='voided',
        voided_by=p_actor,
        voided_at=now(),
        void_reason=reason_text
    where id=target_id;
  else
    raise exception 'Invalid rental collection operation';
  end if;

  update public.gmea_rentals
  set version=version+1,updated_by=p_actor,updated_at=now()
  where id=p_rental;
  return p_rental;
end
$$;

revoke all on function public.mutate_gmea_rental_collection(uuid,uuid,integer,jsonb)
  from public,anon,authenticated;
grant execute on function public.mutate_gmea_rental_collection(uuid,uuid,integer,jsonb)
  to service_role;


-- ============================================================
-- Source: gmea-rentals-05-expenses-workers.sql
-- ============================================================
-- Rental expenses and basic driver/operator handling.
-- Safe to run after gmea-rentals-04.

update public.gmea_rental_workers
set role_name='Other'
where role_name not in ('Driver','Operator','Other');

alter table public.gmea_rental_workers
  alter column role_name set default 'Other';

do $$
begin
  if not exists(
    select 1 from pg_constraint
    where conname='gmea_rental_worker_role_valid'
      and conrelid='public.gmea_rental_workers'::regclass
  ) then
    alter table public.gmea_rental_workers
      add constraint gmea_rental_worker_role_valid
      check(role_name in ('Driver','Operator','Other'));
  end if;
  if not exists(
    select 1 from information_schema.columns
    where table_schema='public'
      and table_name='gmea_rental_worker_assignments'
      and column_name='equipment_id'
  ) then
    alter table public.gmea_rental_worker_assignments
      add column equipment_id uuid
      references public.gmea_rental_equipment(id) on delete restrict;
  end if;
  if not exists(
    select 1 from information_schema.columns
    where table_schema='public'
      and table_name='gmea_rental_expenses'
      and column_name='version'
  ) then
    alter table public.gmea_rental_expenses
      add column version integer not null default 1 check(version>=1);
  end if;
end $$;

create index if not exists gmea_rental_worker_assignments_equipment_idx
  on public.gmea_rental_worker_assignments(equipment_id,rental_id);
create unique index if not exists gmea_rental_worker_assignment_rental_unique
  on public.gmea_rental_worker_assignments(rental_id,worker_id)
  where equipment_id is null and status='assigned';
create unique index if not exists gmea_rental_worker_assignment_equipment_unique
  on public.gmea_rental_worker_assignments(rental_id,equipment_id,worker_id)
  where equipment_id is not null and status='assigned';

insert into public.gmea_rental_expense_categories(name,sort_order)
select value.name,value.sort_order
from (values
  ('Diesel/Fuel',10),
  ('Gasoline',20),
  ('Maintenance',30),
  ('Repair',40),
  ('Parts',50),
  ('Registration/Renewal',60),
  ('Driver',70),
  ('Operator',80),
  ('Labor',90),
  ('Cash Advance',100),
  ('Miscellaneous',110)
) as value(name,sort_order)
where not exists(
  select 1 from public.gmea_rental_expense_categories category
  where lower(category.name)=lower(value.name)
);

create or replace function public.mutate_gmea_rental_worker(
  p_actor uuid,
  p_worker uuid,
  p_version integer,
  p_command jsonb
)
returns uuid language plpgsql security definer set search_path=public as $$
declare
  worker public.gmea_rental_workers;
  value jsonb:=p_command->'value';
  kind text:=p_command->>'kind';
  worker_id uuid;
  worker_role text;
begin
  if not exists(
    select 1 from public.profiles
    where id=p_actor and role::text='gmea' and is_active
  ) then
    raise exception 'Only active GMEA users can manage rental workers';
  end if;
  if kind='create' then
    if p_worker is not null or p_version is not null then
      raise exception 'Invalid worker operation';
    end if;
    worker_role:=value->>'role';
    if worker_role not in ('Driver','Operator','Other') then
      raise exception 'Invalid worker role';
    end if;
    insert into public.gmea_rental_workers(
      full_name,role_name,contact_number,status,created_by,updated_by
    ) values(
      value->>'name',worker_role,coalesce(value->>'phone',''),
      case when (value->>'is_active')::boolean then 'active' else 'inactive' end,
      p_actor,p_actor
    ) returning id into worker_id;
    return worker_id;
  end if;
  if p_worker is null or p_version is null then
    raise exception 'Worker and version are required';
  end if;
  select * into worker from public.gmea_rental_workers
  where id=p_worker for update;
  if not found then raise exception 'Worker not found'; end if;
  if worker.version<>p_version then
    raise exception 'This worker changed. Reload before saving';
  end if;
  if kind='update' then
    worker_role:=value->>'role';
    if worker_role not in ('Driver','Operator','Other') then
      raise exception 'Invalid worker role';
    end if;
    update public.gmea_rental_workers set
      full_name=value->>'name',
      role_name=worker_role,
      contact_number=coalesce(value->>'phone',''),
      status=case when (value->>'is_active')::boolean then 'active' else 'inactive' end,
      version=version+1,updated_by=p_actor,updated_at=now()
    where id=p_worker;
  elsif kind='deactivate' then
    update public.gmea_rental_workers set
      status='inactive',version=version+1,updated_by=p_actor,updated_at=now()
    where id=p_worker;
  else
    raise exception 'Invalid worker operation';
  end if;
  return p_worker;
end $$;

revoke all on function public.mutate_gmea_rental_worker(uuid,uuid,integer,jsonb)
  from public,anon,authenticated;
grant execute on function public.mutate_gmea_rental_worker(uuid,uuid,integer,jsonb)
  to service_role;



create or replace function public.mutate_gmea_rental_expense(
  p_actor uuid,
  p_expense uuid,
  p_version integer,
  p_command jsonb
)
returns uuid language plpgsql security definer set search_path=public as $$
declare
  expense public.gmea_rental_expenses;
  value jsonb:=p_command->'value';
  kind text:=p_command->>'kind';
  target_expense_id uuid;
  target_rental uuid;
  target_equipment uuid;
  target_category uuid;
  target_vat_mode text;
  target_vat_rate numeric(5,2);
begin
  if not exists(
    select 1 from public.profiles
    where id=p_actor and role::text='gmea' and is_active
  ) then
    raise exception 'Only active GMEA users can manage rental expenses';
  end if;
  if kind='delete' then
    if p_expense is null or p_version is null then
      raise exception 'Expense and version are required';
    end if;
    select * into expense from public.gmea_rental_expenses
    where id=p_expense for update;
    if not found then raise exception 'Expense not found'; end if;
    if expense.version<>p_version then
      raise exception 'This expense changed. Reload before saving';
    end if;
    delete from public.gmea_rental_expenses where id=p_expense;
    return p_expense;
  end if;
  if kind not in ('create','update') then
    raise exception 'Invalid rental expense operation';
  end if;

  target_expense_id:=(value->>'id')::uuid;
  target_rental:=nullif(value->>'rental_id','')::uuid;
  target_equipment:=nullif(value->>'equipment_id','')::uuid;
  target_category:=(value->>'category_id')::uuid;
  target_vat_mode:=value->>'vat_mode';
  target_vat_rate:=(value->>'vat_rate')::numeric;
  if not exists(
    select 1 from public.gmea_rental_expense_categories
    where id=target_category and is_active
  ) then
    raise exception 'Select an active expense category';
  end if;
  if target_rental is not null and not exists(
    select 1 from public.gmea_rentals where id=target_rental
  ) then
    raise exception 'Rental not found';
  end if;
  if target_equipment is not null and not exists(
    select 1 from public.gmea_rental_equipment where id=target_equipment
  ) then
    raise exception 'Equipment not found';
  end if;
  if target_rental is not null and target_equipment is not null and not exists(
    select 1 from public.gmea_rental_items
    where rental_id=target_rental and equipment_id=target_equipment
  ) then
    raise exception 'Equipment is not assigned to the selected rental';
  end if;
  if target_vat_mode not in ('off','inclusive','exclusive')
    or (target_vat_mode='off' and target_vat_rate<>0)
    or (target_vat_mode<>'off' and target_vat_rate<>12) then
    raise exception 'Invalid VAT treatment';
  end if;
  if (value->>'amount')::numeric<=0
    or (value->>'refunded_amount')::numeric<0 then
    raise exception 'Enter valid expense and refunded amounts';
  end if;

  if kind='create' then
    if p_expense is not null or p_version is not null then
      raise exception 'Invalid expense operation';
    end if;
    insert into public.gmea_rental_expenses(
      id,rental_id,equipment_id,category_id,expense_date,description,supplier,
      invoice_number,amount,refunded_amount,vat_mode,vat_rate,method,notes,
      created_by,updated_by
    ) values(
      target_expense_id,target_rental,target_equipment,target_category,
      (value->>'date')::date,value->>'description',coalesce(value->>'supplier',''),
      coalesce(value->>'invoice_number',''),(value->>'amount')::numeric,
      (value->>'refunded_amount')::numeric,target_vat_mode,target_vat_rate,
      coalesce(value->>'method',''),coalesce(value->>'notes',''),p_actor,p_actor
    );
    insert into public.gmea_rental_expense_notifications(
      expense_id,rental_id,recipient_id
    )
    select target_expense_id,target_rental,profile.id
    from public.profiles profile
    where profile.role::text='ceo' and profile.is_active
    on conflict(expense_id,recipient_id) do nothing;
  else
    if p_expense is null or p_expense<>target_expense_id or p_version is null then
      raise exception 'Expense and version are required';
    end if;
    select * into expense from public.gmea_rental_expenses
    where id=p_expense for update;
    if not found then raise exception 'Expense not found'; end if;
    if expense.version<>p_version then
      raise exception 'This expense changed. Reload before saving';
    end if;
    update public.gmea_rental_expenses set
      rental_id=target_rental,equipment_id=target_equipment,
      category_id=target_category,expense_date=(value->>'date')::date,
      description=value->>'description',supplier=coalesce(value->>'supplier',''),
      invoice_number=coalesce(value->>'invoice_number',''),
      amount=(value->>'amount')::numeric,
      refunded_amount=(value->>'refunded_amount')::numeric,
      vat_mode=target_vat_mode,vat_rate=target_vat_rate,method=coalesce(value->>'method',''),
      notes=coalesce(value->>'notes',''),version=version+1,
      updated_by=p_actor,updated_at=now()
    where id=p_expense;
  end if;
  return target_expense_id;
end $$;

revoke all on function public.mutate_gmea_rental_expense(uuid,uuid,integer,jsonb)
  from public,anon,authenticated;
grant execute on function public.mutate_gmea_rental_expense(uuid,uuid,integer,jsonb)
  to service_role;



create or replace function public.mutate_gmea_rental_assignment(
  p_actor uuid,
  p_rental uuid,
  p_version integer,
  p_command jsonb
)
returns uuid language plpgsql security definer set search_path=public as $$
declare
  rental public.gmea_rentals;
  worker public.gmea_rental_workers;
  kind text:=p_command->>'kind';
  value jsonb:=p_command->'value';
  assignment_id uuid;
  target_equipment uuid;
begin
  if not exists(
    select 1 from public.profiles
    where id=p_actor and role::text='gmea' and is_active
  ) then
    raise exception 'Only active GMEA users can manage rental assignments';
  end if;
  select * into rental from public.gmea_rentals
  where id=p_rental for update;
  if not found then raise exception 'Rental not found'; end if;
  if p_version is null or rental.version<>p_version then
    raise exception 'This rental changed. Reload before saving';
  end if;
  if kind='assign_worker' then
    assignment_id:=(value->>'id')::uuid;
    select * into worker from public.gmea_rental_workers
    where id=(value->>'worker_id')::uuid;
    if not found or worker.status<>'active' then
      raise exception 'Select an active worker';
    end if;
    target_equipment:=nullif(value->>'equipment_id','')::uuid;
    if target_equipment is not null and not exists(
      select 1 from public.gmea_rental_items
      where rental_id=p_rental and equipment_id=target_equipment
    ) then
      raise exception 'Equipment is not assigned to this rental';
    end if;
    insert into public.gmea_rental_worker_assignments(
      id,rental_id,equipment_id,worker_id,assigned_from,assigned_until,
      rate,status,notes
    ) values(
      assignment_id,p_rental,target_equipment,worker.id,rental.start_date,
      rental.expected_return_date,0,'assigned',''
    );
  elsif kind='remove_assignment' then
    assignment_id:=(p_command->>'assignment_id')::uuid;
    delete from public.gmea_rental_worker_assignments
    where id=assignment_id and rental_id=p_rental;
    if not found then raise exception 'Assignment not found'; end if;
  else
    raise exception 'Invalid rental assignment operation';
  end if;
  update public.gmea_rentals set
    version=version+1,updated_by=p_actor,updated_at=now()
  where id=p_rental;
  return p_rental;
end $$;

revoke all on function public.mutate_gmea_rental_assignment(uuid,uuid,integer,jsonb)
  from public,anon,authenticated;
grant execute on function public.mutate_gmea_rental_assignment(uuid,uuid,integer,jsonb)
  to service_role;


-- ============================================================
-- Source: gmea-rentals-06-ceo-expense-unread.sql
-- ============================================================
-- CEO unread state for newly created or updated Rental expenses.

create or replace function public.notify_ceos_of_gmea_rental_expense()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  insert into public.gmea_rental_expense_notifications(
    expense_id,rental_id,recipient_id
  )
  select new.id,new.rental_id,profile.id
  from public.profiles profile
  where profile.role::text='ceo' and profile.is_active
  on conflict(expense_id,recipient_id) do update set
    rental_id=excluded.rental_id,
    read_at=null,
    created_at=now();
  return new;
end $$;

revoke all on function public.notify_ceos_of_gmea_rental_expense()
  from public,anon,authenticated;

drop trigger if exists gmea_rental_expense_notify_ceos
  on public.gmea_rental_expenses;
create trigger gmea_rental_expense_notify_ceos
after insert or update on public.gmea_rental_expenses
for each row execute function public.notify_ceos_of_gmea_rental_expense();

create or replace function public.mark_gmea_rental_expense_viewed(
  p_actor uuid,
  p_expense uuid
)
returns void language plpgsql security definer set search_path=public as $$
begin
  if not exists(
    select 1 from public.profiles
    where id=p_actor and role::text='ceo' and is_active
  ) then
    raise exception 'Only an active CEO can view this notification';
  end if;
  if not exists(
    select 1 from public.gmea_rental_expenses where id=p_expense
  ) then
    raise exception 'Rental expense not found';
  end if;
  update public.gmea_rental_expense_notifications
  set read_at=coalesce(read_at,now())
  where expense_id=p_expense and recipient_id=p_actor;
end $$;

revoke all on function public.mark_gmea_rental_expense_viewed(uuid,uuid)
  from public,anon,authenticated;
grant execute on function public.mark_gmea_rental_expense_viewed(uuid,uuid)
  to service_role;


-- ============================================================
-- Source: gmea-rentals-07-historical-import.sql
-- ============================================================
-- Historical Rentals import support. Apply separately before a reviewed import.
-- This migration does not import workbook data or alter GMEA Projects.

create table if not exists public.gmea_rental_historical_income (
  id uuid primary key,
  income_month date not null unique
    check(extract(day from income_month)=1),
  amount numeric(16,2) not null check(amount>0),
  source_sheet text not null,
  source_cell text not null,
  source_fingerprint text not null unique
    check(source_fingerprint ~ '^[0-9a-f]{64}$'),
  notes text not null default '',
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now()
);

create table if not exists public.gmea_rental_history_import_ledger (
  id uuid primary key default gen_random_uuid(),
  source_locator text not null unique,
  source_fingerprint text not null unique
    check(source_fingerprint ~ '^[0-9a-f]{64}$'),
  record_kind text not null
    check(record_kind in ('equipment','expense','income')),
  target_id uuid not null,
  source_payload jsonb not null,
  imported_by uuid not null references public.profiles(id) on delete restrict,
  imported_at timestamptz not null default now()
);

alter table public.gmea_rental_historical_income enable row level security;
alter table public.gmea_rental_history_import_ledger enable row level security;
revoke all on public.gmea_rental_historical_income from anon,authenticated;
revoke all on public.gmea_rental_history_import_ledger from anon,authenticated;
grant select on public.gmea_rental_historical_income to authenticated;
grant select on public.gmea_rental_history_import_ledger to authenticated;
grant all on public.gmea_rental_historical_income to service_role;
grant all on public.gmea_rental_history_import_ledger to service_role;

do $$
begin
  if not exists(
    select 1 from pg_policies
    where schemaname='public'
      and tablename='gmea_rental_historical_income'
      and policyname='gmea_rentals_read'
  ) then
    create policy gmea_rentals_read
      on public.gmea_rental_historical_income
      for select to authenticated
      using(public.can_read_gmea_rentals());
  end if;
  if not exists(
    select 1 from pg_policies
    where schemaname='public'
      and tablename='gmea_rental_history_import_ledger'
      and policyname='gmea_rentals_read'
  ) then
    create policy gmea_rentals_read
      on public.gmea_rental_history_import_ledger
      for select to authenticated
      using(public.can_read_gmea_rentals());
  end if;
end $$;



create or replace function public.import_gmea_rental_history_record(
  p_actor uuid,
  p_record jsonb
)
returns uuid
language plpgsql
security definer
set search_path=public
as $$
declare
  kind text:=p_record->>'kind';
  locator text:=coalesce(
    p_record->>'sourceLocator',
    p_record->>'source_locator'
  );
  fingerprint text:=coalesce(
    p_record->>'sourceFingerprint',
    p_record->>'source_fingerprint'
  );
  prior public.gmea_rental_history_import_ledger;
  target uuid;
  target_code text;
  target_name text;
  target_category uuid;
  target_equipment uuid;
  target_month date;
  target_amount numeric(16,2);
begin
  if not exists(
    select 1 from public.profiles
    where id=p_actor and role::text='gmea' and is_active
  ) then
    raise exception 'Only an active GMEA user can import rental history';
  end if;
  if kind not in ('equipment','expense','income')
    or length(coalesce(locator,''))<1
    or fingerprint !~ '^[0-9a-f]{64}$'
  then
    raise exception 'Invalid historical import record';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(locator,0));
  select * into prior
  from public.gmea_rental_history_import_ledger
  where source_locator=locator;
  if found then
    if prior.source_fingerprint<>fingerprint then
      raise exception 'Previously imported source changed: %',locator;
    end if;
    return prior.target_id;
  end if;

  target:=(p_record->>'id')::uuid;
  if kind='equipment' then
    target_code:=btrim(p_record->>'code');
    target_name:=btrim(p_record->>'name');
    if length(target_code) not between 1 and 100
      or length(target_name) not between 1 and 200
    then
      raise exception 'Invalid historical equipment';
    end if;
    select id into target_equipment
    from public.gmea_rental_equipment
    where lower(code)=lower(target_code);
    if found then
      if not exists(
        select 1 from public.gmea_rental_equipment
        where id=target_equipment and lower(name)=lower(target_name)
      ) then
        raise exception 'Historical equipment code already has another name';
      end if;
      target:=target_equipment;
    else
      insert into public.gmea_rental_equipment(
        id,code,name,equipment_type,plate_number,notes,status,is_active,
        created_by,updated_by
      ) values(
        target,target_code,target_name,
        coalesce(nullif(p_record->>'equipmentType',''),'Other'),
        '','Historical workbook import','inactive',false,p_actor,p_actor
      );
    end if;
  elsif kind='expense' then
    select id into target_category
    from public.gmea_rental_expense_categories
    where lower(name)=lower(p_record->>'category') and is_active;
    if not found then raise exception 'Historical expense category not found'; end if;

    target_name:=nullif(btrim(coalesce(p_record->>'equipment','')),'');
    target_equipment:=null;
    if target_name is not null then
      select id into target_equipment
      from public.gmea_rental_equipment
      where lower(name)=lower(target_name);
      if not found then
        raise exception 'Historical equipment not found: %',target_name;
      end if;
    end if;
    target_amount:=(p_record->>'amount')::numeric;
    if target_amount<=0 then raise exception 'Invalid historical amount'; end if;
    insert into public.gmea_rental_expenses(
      id,rental_id,equipment_id,category_id,expense_date,description,
      supplier,invoice_number,amount,refunded_amount,vat_mode,vat_rate,
      method,notes,created_by,updated_by
    ) values(
      target,null,target_equipment,target_category,
      (p_record->>'date')::date,p_record->>'rawDescription',
      coalesce(p_record->>'payee',''),'',target_amount,0,'off',0,'',
      'Historical import; source: '||locator||
        '; source-fingerprint:'||fingerprint,
      p_actor,p_actor
    );
    update public.gmea_rental_expense_notifications
    set read_at=coalesce(read_at,now())
    where expense_id=target;
  else
    target_month:=(p_record->>'month')::date;
    target_amount:=(p_record->>'amount')::numeric;
    if extract(day from target_month)<>1 or target_amount<=0 then
      raise exception 'Invalid historical income';
    end if;
    select id into target_equipment
    from public.gmea_rental_historical_income
    where income_month=target_month;
    if found then
      if not exists(
        select 1 from public.gmea_rental_historical_income
        where id=target_equipment and amount=target_amount
      ) then
        raise exception 'Historical income month already has another amount';
      end if;
      target:=target_equipment;
    else
      insert into public.gmea_rental_historical_income(
        id,income_month,amount,source_sheet,source_cell,
        source_fingerprint,notes,created_by
      ) values(
        target,target_month,target_amount,p_record->>'sheet',
        p_record->>'amountCell',fingerprint,
        'Monthly aggregate only; no rental transaction was fabricated',
        p_actor
      );
    end if;
  end if;

  insert into public.gmea_rental_history_import_ledger(
    source_locator,source_fingerprint,record_kind,target_id,
    source_payload,imported_by
  ) values(locator,fingerprint,kind,target,p_record,p_actor);
  return target;
end
$$;

revoke all on function public.import_gmea_rental_history_record(uuid,jsonb)
  from public,anon,authenticated;
grant execute on function public.import_gmea_rental_history_record(uuid,jsonb)
  to service_role;


-- ============================================================
-- Source: gmea-rentals-08-income-payment-types.sql
-- ============================================================
-- Explicit DP / FP / installment types for rental income reporting.
-- Run after the existing gmea-rentals migrations. Existing receipts remain unclassified.

alter table public.gmea_rental_payments
  add column if not exists payment_type text not null default 'unclassified';

do $$
begin
  if not exists(select 1 from pg_constraint where conname='gmea_rental_payment_type_valid'
    and conrelid='public.gmea_rental_payments'::regclass) then
    alter table public.gmea_rental_payments add constraint gmea_rental_payment_type_valid
      check(payment_type in ('down_payment','full_payment','partial_payment','unclassified'));
  end if;
end $$;

comment on column public.gmea_rental_payments.payment_type is
  'Explicit receipt type. Legacy receipts remain unclassified; do not infer DP or FP from amount.';

comment on table public.gmea_rental_payments is
  'Posted and voided GMEA Rental payments. Voided rows remain as audit history.';

create index if not exists gmea_rental_payments_rental_status_idx
  on public.gmea_rental_payments(rental_id,status,payment_date,recorded_at);

create or replace function public.mutate_gmea_rental_collection(
  p_actor uuid,
  p_rental uuid,
  p_version integer,
  p_command jsonb
)
returns uuid
language plpgsql
security definer
set search_path=public
as $$
declare
  rental public.gmea_rentals;
  payment public.gmea_rental_payments;
  kind text:=p_command->>'kind';
  value jsonb:=p_command->'value';
  target_id uuid;
  charge_total numeric(16,2);
  received_total numeric(16,2);
  payment_amount numeric(16,2);
  payment_on date;
  receipt_type text;
  reason_text text;
begin
  if not exists(
    select 1 from public.profiles
    where id=p_actor and role::text='gmea' and is_active
  ) then
    raise exception 'Only active GMEA users can manage rental collections';
  end if;
  if p_rental is null or p_version is null or p_version < 1 then
    raise exception 'Rental and version are required';
  end if;

  select * into rental
  from public.gmea_rentals
  where id=p_rental
  for update;
  if not found then raise exception 'Rental not found'; end if;
  if rental.version<>p_version then
    raise exception 'This rental changed. Reload before saving';
  end if;

  select coalesce(sum(rate*quantity),0) into charge_total
  from public.gmea_rental_items
  where rental_id=p_rental;

  if kind='record_payment' then
    target_id:=(value->>'id')::uuid;
    payment_amount:=(value->>'amount')::numeric;
    payment_on:=(value->>'payment_date')::date;
    receipt_type:=coalesce(value->>'payment_type','unclassified');
    if receipt_type not in ('down_payment','full_payment','partial_payment','unclassified') then
      raise exception 'Select a valid payment type';
    end if;
    if payment_amount<=0 then
      raise exception 'Payment amount must be greater than zero';
    end if;
    if payment_on>current_date then
      raise exception 'Payment date cannot be in the future';
    end if;
    if length(coalesce(value->>'method',''))>100
      or length(coalesce(value->>'reference_number',''))>100
      or length(coalesce(value->>'notes',''))>1000 then
      raise exception 'Payment details are too long';
    end if;
    select coalesce(sum(amount),0) into received_total
    from public.gmea_rental_payments
    where rental_id=p_rental and status='posted';
    if received_total+payment_amount>charge_total then
      raise exception 'Payment amount exceeds the remaining rental balance';
    end if;
    insert into public.gmea_rental_payments(
      id,rental_id,amount,payment_date,payment_type,method,reference_number,notes,recorded_by
    ) values(
      target_id,p_rental,payment_amount,payment_on,receipt_type,
      coalesce(value->>'method',''),
      coalesce(value->>'reference_number',''),
      coalesce(value->>'notes',''),
      p_actor
    );
  elsif kind='void_payment' then
    target_id:=(p_command->>'payment_id')::uuid;
    reason_text:=btrim(coalesce(p_command->>'reason',''));
    if length(reason_text) not between 1 and 500 then
      raise exception 'Void reason is required and must be within 500 characters';
    end if;
    select * into payment
    from public.gmea_rental_payments
    where id=target_id and rental_id=p_rental
    for update;
    if not found then raise exception 'Payment not found'; end if;
    if payment.status<>'posted' then
      raise exception 'Payment is already voided';
    end if;
    update public.gmea_rental_payments
    set status='voided',
        voided_by=p_actor,
        voided_at=now(),
        void_reason=reason_text
    where id=target_id;
  else
    raise exception 'Invalid rental collection operation';
  end if;

  update public.gmea_rentals
  set version=version+1,updated_by=p_actor,updated_at=now()
  where id=p_rental;
  return p_rental;
end
$$;

revoke all on function public.mutate_gmea_rental_collection(uuid,uuid,integer,jsonb)
  from public,anon,authenticated;
grant execute on function public.mutate_gmea_rental_collection(uuid,uuid,integer,jsonb)
  to service_role;


-- ============================================================
-- Source: gmea-rentals-09-customer-income-import.sql
-- ============================================================
-- Source-preserving customer income archive. Uses the existing Rentals access policy.
create table if not exists public.gmea_rental_income_imports (
  source_hash text primary key check(source_hash ~ '^[0-9a-f]{64}$'),
  source_name text not null unique,
  parser_version integer not null check(parser_version=1),
  records jsonb not null check(jsonb_typeof(records)='array' and jsonb_array_length(records) between 1 and 5000),
  source_snapshot jsonb not null check(jsonb_typeof(source_snapshot)='object'),
  imported_by uuid not null references public.profiles(id) on delete restrict,
  imported_at timestamptz not null default now()
);
alter table public.gmea_rental_income_imports enable row level security;
revoke all on public.gmea_rental_income_imports from anon,authenticated;
grant select on public.gmea_rental_income_imports to authenticated;
grant all on public.gmea_rental_income_imports to service_role;
do $$ begin
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='gmea_rental_income_imports' and policyname='gmea_rentals_read') then
    create policy gmea_rentals_read on public.gmea_rental_income_imports for select to authenticated using(public.can_read_gmea_rentals());
  end if;
end $$;

create or replace function public.import_gmea_customer_income(p_actor uuid,p_batch jsonb)
returns text language plpgsql security definer set search_path=public as $$
declare prior public.gmea_rental_income_imports; entry jsonb; receipt jsonb;
begin
  if not exists(select 1 from public.profiles where id=p_actor and role::text='gmea' and is_active) then
    raise exception 'Only an active GMEA user can import customer income';
  end if;
  if jsonb_typeof(p_batch->'records') is distinct from 'array'
    or jsonb_typeof(p_batch->'source_snapshot') is distinct from 'object'
    or coalesce(p_batch->>'source_hash','') !~ '^[0-9a-f]{64}$'
    or coalesce((p_batch->>'parser_version')::int,0)<>1
    or length(coalesce(p_batch->>'source_name','')) not between 1 and 255
    or jsonb_array_length(p_batch->'records') not between 1 and 5000 then
    raise exception 'Invalid customer income import';
  end if;
  for entry in select * from jsonb_array_elements(p_batch->'records') loop
    if length(coalesce(entry->>'id',''))=0 or length(coalesce(entry->>'client',''))=0
      or jsonb_typeof(entry->'receipts') is distinct from 'array'
      or jsonb_typeof(entry->'issues') is distinct from 'array'
      or jsonb_typeof(entry->'sourceRows') is distinct from 'array' then
      raise exception 'Invalid customer income record';
    end if;
    for receipt in select * from jsonb_array_elements(entry->'receipts') loop
      if coalesce((receipt->>'amount')::numeric,0)<=0
        or coalesce(receipt->>'type','') not in ('down_payment','full_payment','partial_payment','unclassified')
        or jsonb_typeof(receipt->'confirmed') is distinct from 'boolean' then
        raise exception 'Invalid income receipt';
      end if;
      if (receipt->>'confirmed')::boolean and (coalesce(receipt->>'date','') !~ '^\d{4}-\d{2}-\d{2}$' or (receipt->>'date')::date is null) then
        raise exception 'Confirmed receipts require an exact payment date';
      end if;
    end loop;
  end loop;
  perform pg_advisory_xact_lock(hashtextextended(p_batch->>'source_name',0));
  select * into prior from public.gmea_rental_income_imports where source_name=p_batch->>'source_name';
  if found then
    if prior.source_hash<>p_batch->>'source_hash' or prior.records<>p_batch->'records'
      or prior.source_snapshot<>p_batch->'source_snapshot' then raise exception 'Previously imported workbook or parser output changed'; end if;
    return prior.source_hash;
  end if;
  insert into public.gmea_rental_income_imports(source_hash,source_name,parser_version,records,source_snapshot,imported_by)
    values(p_batch->>'source_hash',p_batch->>'source_name',1,p_batch->'records',p_batch->'source_snapshot',p_actor);
  return p_batch->>'source_hash';
end $$;
revoke all on function public.import_gmea_customer_income(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.import_gmea_customer_income(uuid,jsonb) to service_role;

-- ============================================================
-- Source: gmea-rentals-10-customer-entry.sql
-- ============================================================
-- Apply after Rentals migrations 01–09. Customer income does not create equipment bookings.
create table if not exists public.gmea_rental_customer_income (
  id uuid primary key,
  client text not null check(length(btrim(client)) between 1 and 200),
  location text not null check(length(btrim(location)) between 1 and 200),
  service text not null default '' check(length(service)<=200),
  total_amount numeric(14,2) not null check(total_amount>0 and total_amount<=10000000000),
  payments jsonb not null default '[]' check(jsonb_typeof(payments)='array'),
  version integer not null default 1 check(version>0),
  created_at timestamptz not null default now(),
  created_by uuid not null references public.profiles(id),
  updated_at timestamptz not null default now()
);
alter table public.gmea_rental_customer_income enable row level security;
revoke all on public.gmea_rental_customer_income from anon,authenticated;
grant select on public.gmea_rental_customer_income to authenticated;
grant all on public.gmea_rental_customer_income to service_role;
do $$ begin
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='gmea_rental_customer_income' and policyname='gmea_rentals_read') then
    create policy gmea_rentals_read on public.gmea_rental_customer_income for select to authenticated using(public.can_read_gmea_rentals());
  end if;
end $$;
alter table public.gmea_rental_expenses add column if not exists income_record_id text;
create index if not exists gmea_rental_expenses_income_record on public.gmea_rental_expenses(income_record_id);

create or replace function public.save_gmea_customer_income(p_actor uuid,p_input jsonb)
returns uuid language plpgsql security definer set search_path=public as $$
declare
  entry public.gmea_rental_customer_income;
  target uuid := (p_input->>'id')::uuid;
  expected integer := (p_input->>'version')::integer;
  down_amount numeric := (p_input->>'down_payment')::numeric;
  full_amount numeric := (p_input->>'full_payment')::numeric;
  total numeric := (p_input->>'total_amount')::numeric;
  receipts jsonb := '[]'; receipt_type text; paid numeric; paid_date date; collected numeric;
begin
  if not exists(select 1 from public.profiles where id=p_actor and role::text='gmea' and is_active) then
    raise exception 'Only active GMEA users can record rental income';
  end if;
  if target is null or total is null or total<=0 or total>10000000000
    or down_amount is null or full_amount is null or down_amount<0 or full_amount<0
    or down_amount+full_amount<=0 or down_amount+full_amount>total
    or length(btrim(coalesce(p_input->>'client',''))) not between 1 and 200
    or length(btrim(coalesce(p_input->>'location',''))) not between 1 and 200
    or length(coalesce(p_input->>'service',''))>200
    or length(btrim(coalesce(p_input->>'method',''))) not between 1 and 100 then
    raise exception 'Enter valid company, location, amounts and mode of payment';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(target::text,0));
  select * into entry from public.gmea_rental_customer_income where id=target for update;
  if found then
    if expected is null or entry.version<>expected then raise exception 'This income entry changed. Reload before saving'; end if;
    if entry.client<>p_input->>'client' or entry.location<>p_input->>'location' or entry.total_amount<>total then
      raise exception 'Existing company, location and rental charge cannot be changed when adding payments';
    end if;
    select coalesce(sum((payment->>'amount')::numeric),0) into collected from jsonb_array_elements(entry.payments) payment;
    if collected+down_amount+full_amount>entry.total_amount then raise exception 'Payments exceed the remaining rental balance'; end if;
  elsif expected is not null then raise exception 'Income entry no longer exists';
  end if;
  foreach receipt_type in array array['down_payment','full_payment'] loop
    paid := (p_input->>receipt_type)::numeric;
    if paid>0 then
      if coalesce(p_input->>(receipt_type||'_date'),'') !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'Enter a payment date'; end if;
      paid_date := (p_input->>(receipt_type||'_date'))::date;
      if paid_date>(now() at time zone 'Asia/Manila')::date then raise exception 'Payment date cannot be in the future'; end if;
      receipts := receipts || jsonb_build_array(jsonb_build_object(
        'id',gen_random_uuid(),'rental_id',target,'amount',round(paid,2),'payment_date',paid_date,
        'payment_type',receipt_type,'method',p_input->>'method','reference_number','','notes','',
        'status','posted','recorded_by',p_actor,'recorded_at',now(), 'voided_by',null,'voided_at',null,'void_reason',''
      ));
    end if;
  end loop;
  if entry.id is null then
    insert into public.gmea_rental_customer_income(id,client,location,service,total_amount,payments,created_by)
      values(target,btrim(p_input->>'client'),btrim(p_input->>'location'),coalesce(p_input->>'service',''),round(total,2),receipts,p_actor);
  else
    update public.gmea_rental_customer_income set payments=payments||receipts,version=version+1,updated_at=now() where id=target;
  end if;
  return target;
end $$;
revoke all on function public.save_gmea_customer_income(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.save_gmea_customer_income(uuid,jsonb) to service_role;

create or replace function public.create_gmea_customer_expense(p_actor uuid,p_record text,p_command jsonb)
returns uuid language plpgsql security definer set search_path=public as $$
declare target uuid;
begin
  if not exists(select 1 from public.profiles where id=p_actor and role::text='gmea' and is_active) then
    raise exception 'Only active GMEA users can record rental expenses';
  end if;
  if coalesce(p_command->>'kind','')<>'create' or nullif(p_command->'value'->>'rental_id','') is not null then
    raise exception 'Invalid customer rental expense';
  end if;
  if not exists(select 1 from public.gmea_rental_customer_income where id::text=p_record)
    and not exists(select 1 from public.gmea_rental_income_imports, jsonb_array_elements(records) record where record->>'id'=p_record) then
    raise exception 'Select an existing customer income record';
  end if;
  target := public.mutate_gmea_rental_expense(p_actor,null,null,p_command);
  update public.gmea_rental_expenses set income_record_id=p_record where id=target;
  return target;
end $$;
revoke all on function public.create_gmea_customer_expense(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.create_gmea_customer_expense(uuid,text,jsonb) to service_role;
notify pgrst, 'reload schema';
