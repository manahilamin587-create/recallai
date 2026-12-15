-- Phase 5.1: Visual diagram & mind-map generator (with interactive branches and attention checks)

create table if not exists public.diagrams (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  document_id uuid references public.documents(id) on delete cascade,
  kind text not null check (kind in ('mindmap', 'flowchart', 'erd', 'class', 'sequence')),
  title text not null,
  code text not null,
  explanation text not null default '',
  branches jsonb not null default '[]'::jsonb,
  page_from int,
  page_to int,
  created_at timestamptz not null default now()
);

create index if not exists diagrams_user_idx on public.diagrams(user_id, created_at desc);
create index if not exists diagrams_doc_idx on public.diagrams(document_id, created_at desc);

alter table public.diagrams enable row level security;

drop policy if exists diagrams_select_own on public.diagrams;
create policy diagrams_select_own
  on public.diagrams
  for select
  using (auth.uid() = user_id);

grant select on public.diagrams to authenticated;
grant all on public.diagrams to service_role;

notify pgrst, 'reload schema';
