-- Vector search support
create extension if not exists vector with schema extensions;

-- Text chunks with embeddings (each chunk remembers its page range)
create table if not exists public.document_chunks (
  id bigint generated always as identity primary key,
  document_id uuid not null references public.documents(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  chunk_index int not null,
  page_start int not null,
  page_end int not null,
  content text not null,
  embedding extensions.vector(768),
  created_at timestamptz not null default now()
);
create index if not exists document_chunks_doc_idx on public.document_chunks(document_id);
create index if not exists document_chunks_user_idx on public.document_chunks(user_id);

-- Row Level Security
alter table public.document_chunks enable row level security;
drop policy if exists chunks_select_own on public.document_chunks;
create policy chunks_select_own on public.document_chunks
  for select using (auth.uid() = user_id);

grant select on public.document_chunks to authenticated;
grant all on public.document_chunks to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;

-- Find the chunks closest in meaning to a question (used only by the backend)
create or replace function public.match_chunks(
  query_embedding extensions.vector(768),
  match_count int,
  p_user_id uuid,
  p_document_ids uuid[]
)
returns table (
  id bigint,
  document_id uuid,
  page_start int,
  page_end int,
  content text,
  similarity float
)
language sql
stable
set search_path = public, extensions
as $$
  select c.id, c.document_id, c.page_start, c.page_end, c.content,
         1 - (c.embedding <=> query_embedding) as similarity
  from public.document_chunks c
  where c.user_id = p_user_id
    and (p_document_ids is null or c.document_id = any(p_document_ids))
  order by c.embedding <=> query_embedding
  limit match_count;
$$;

revoke execute on function public.match_chunks(extensions.vector, int, uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.match_chunks(extensions.vector, int, uuid, uuid[]) to service_role;

notify pgrst, 'reload schema';
