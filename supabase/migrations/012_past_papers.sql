-- Phase 4: Past-paper analyzer (supports PDFs, photo folders, and ZIP packs)

alter table public.documents
  add column if not exists doc_kind text not null default 'notes' check (doc_kind in ('notes', 'past_paper'));

-- Allow 'images' as a source_type for uploaded past-paper photo packs / ZIPs
alter table public.documents drop constraint if exists documents_source_type_check;
alter table public.documents
  add constraint documents_source_type_check check (source_type in ('pdf', 'youtube', 'images'));

create table if not exists public.paper_analyses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  document_id uuid not null references public.documents(id) on delete cascade,
  content jsonb not null,
  created_at timestamptz not null default now()
);

create index if not exists paper_analyses_user_doc_idx
  on public.paper_analyses(user_id, document_id, created_at desc);

alter table public.paper_analyses enable row level security;

drop policy if exists paper_analyses_select_own on public.paper_analyses;
create policy paper_analyses_select_own
  on public.paper_analyses
  for select
  using (auth.uid() = user_id);

grant select on public.paper_analyses to authenticated;
grant all on public.paper_analyses to service_role;

notify pgrst, 'reload schema';
