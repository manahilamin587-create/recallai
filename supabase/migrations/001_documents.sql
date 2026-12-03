-- Profiles: one row per user, holds the plan
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  plan text not null default 'free' check (plan in ('free', 'premium')),
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Profiles for users who registered before this migration
insert into public.profiles (id) select id from auth.users on conflict do nothing;

-- Documents
create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  filename text not null,
  storage_path text not null,
  page_count int not null default 0,
  status text not null default 'ready' check (status in ('processing', 'ready', 'failed')),
  created_at timestamptz not null default now()
);
create index if not exists documents_user_idx on public.documents(user_id);

-- Extracted text, one row per page
create table if not exists public.document_pages (
  id bigint generated always as identity primary key,
  document_id uuid not null references public.documents(id) on delete cascade,
  page_number int not null,
  text text not null default '',
  unique (document_id, page_number)
);

-- Usage counters
create table if not exists public.usage_logs (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  action text not null,
  created_at timestamptz not null default now()
);

-- Row Level Security: every user sees only their own rows
alter table public.profiles enable row level security;
alter table public.documents enable row level security;
alter table public.document_pages enable row level security;
alter table public.usage_logs enable row level security;

drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own on public.profiles
  for select using (auth.uid() = id);

drop policy if exists documents_all_own on public.documents;
create policy documents_all_own on public.documents
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists pages_select_own on public.document_pages;
create policy pages_select_own on public.document_pages
  for select using (
    exists (select 1 from public.documents d where d.id = document_id and d.user_id = auth.uid())
  );

drop policy if exists usage_select_own on public.usage_logs;
create policy usage_select_own on public.usage_logs
  for select using (auth.uid() = user_id);

-- Table access (the backend uses service_role, the browser uses authenticated)
grant usage on schema public to authenticated, service_role;
grant select on public.profiles to authenticated;
grant select, insert, update, delete on public.documents to authenticated;
grant select on public.document_pages to authenticated;
grant select on public.usage_logs to authenticated;
grant all on public.profiles, public.documents, public.document_pages, public.usage_logs to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;

-- Private bucket for uploaded PDFs (no public access)
insert into storage.buckets (id, name, public)
values ('documents', 'documents', false)
on conflict (id) do nothing;
