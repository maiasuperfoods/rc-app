-- Daily spend tracker, and Da Vinci conversation threads.
--
-- The tracker stores only what the brand actually did. Every target it shows — daily spend and
-- target NC-ROAS — is read from the brand's saved forecast at render time, so the tracker can
-- never quietly drift away from the plan it is measured against. The one exception is a target
-- NC-ROAS the student sets by hand, which lives in spend_state.

-- One row per brand, day and forecast line.
create table if not exists spend_actuals (
  tenant_id uuid not null references tenants(id) on delete cascade,
  date date not null,
  line_id text not null,
  spend numeric,
  nc_revenue numeric,
  note text,
  updated_at timestamptz not null default now(),
  primary key (tenant_id, date, line_id)
);
create index if not exists spend_actuals_tenant_date on spend_actuals (tenant_id, date desc);
alter table spend_actuals enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where tablename = 'spend_actuals' and policyname = 'spend_actuals_read') then
    create policy spend_actuals_read on spend_actuals for select to authenticated using (is_member(tenant_id));
  end if;
  if not exists (select 1 from pg_policies where tablename = 'spend_actuals' and policyname = 'spend_actuals_write') then
    create policy spend_actuals_write on spend_actuals for all to authenticated using (can_write(tenant_id)) with check (can_write(tenant_id));
  end if;
end $$;

-- Target NC-ROAS the student has overridden per line, and the spend tolerance that decides how
-- far from target still counts as on plan. One JSON document per brand.
create table if not exists spend_state (
  tenant_id uuid primary key references tenants(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table spend_state enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where tablename = 'spend_state' and policyname = 'spend_state_read') then
    create policy spend_state_read on spend_state for select to authenticated using (is_member(tenant_id));
  end if;
  if not exists (select 1 from pg_policies where tablename = 'spend_state' and policyname = 'spend_state_write') then
    create policy spend_state_write on spend_state for all to authenticated using (can_write(tenant_id)) with check (can_write(tenant_id));
  end if;
end $$;

-- Da Vinci conversations. A thread belongs to the person who wrote it: unlike the rest of a
-- brand's data, a coach viewing the brand does not read it. Questions are often the ones a
-- student would not ask out loud, and that is the point of the tab.
create table if not exists davinci_threads (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'New question',
  messages jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists davinci_threads_owner on davinci_threads (tenant_id, user_id, updated_at desc);
alter table davinci_threads enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where tablename = 'davinci_threads' and policyname = 'davinci_threads_own') then
    create policy davinci_threads_own on davinci_threads for all to authenticated
      using (user_id = auth.uid() and is_member(tenant_id))
      with check (user_id = auth.uid() and is_member(tenant_id));
  end if;
end $$;
