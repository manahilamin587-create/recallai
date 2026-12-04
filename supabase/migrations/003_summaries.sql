create table if not exists public.summaries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  document_id uuid not null references public.documents(id) on delete cascade,
  kind text not null check (kind in ('summary', 'key_points', 'notes', 'definitions')),
  style text not null,
  page_from int not null,
  page_to int not null,
  content text not null,
  truncated boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists summaries_doc_idx on public.summaries(document_id);

alter table public.summaries enable row level security;
drop policy if exists summaries_select_own on public.summaries;
create policy summaries_select_own on public.summaries
  for select using (auth.uid() = user_id);

grant select on public.summaries to authenticated;
grant all on public.summaries to service_role;

notify pgrst, 'reload schema';
