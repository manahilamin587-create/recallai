-- Opportunities & Career Prep saved recommendations and prep guides

create table if not exists public.opportunity_saves (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('universities', 'internships', 'prep')),
  title text not null,
  content jsonb not null,
  created_at timestamptz not null default now()
);

create index if not exists opportunity_saves_user_idx
  on public.opportunity_saves(user_id, created_at desc);

alter table public.opportunity_saves enable row level security;

drop policy if exists opportunity_saves_select_own on public.opportunity_saves;
create policy opportunity_saves_select_own
  on public.opportunity_saves
  for select
  using (auth.uid() = user_id);

grant select on public.opportunity_saves to authenticated;
grant all on public.opportunity_saves to service_role;

notify pgrst, 'reload schema';
