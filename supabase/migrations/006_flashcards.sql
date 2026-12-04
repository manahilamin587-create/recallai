create table if not exists public.flashcard_sets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  document_id uuid not null references public.documents(id) on delete cascade,
  title text not null,
  created_at timestamptz not null default now()
);
create index if not exists flashcard_sets_user_idx on public.flashcard_sets(user_id, created_at desc);

create table if not exists public.flashcards (
  id uuid primary key default gen_random_uuid(),
  set_id uuid not null references public.flashcard_sets(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  position int not null default 0,
  front text not null,
  back text not null,
  topic text not null default 'General',
  page int,
  difficult boolean not null default false,
  review_count int not null default 0,
  last_reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists flashcards_set_idx on public.flashcards(set_id, position);
create index if not exists flashcards_user_idx on public.flashcards(user_id);

alter table public.flashcard_sets enable row level security;
alter table public.flashcards enable row level security;

drop policy if exists flashcard_sets_select_own on public.flashcard_sets;
create policy flashcard_sets_select_own on public.flashcard_sets for select using (auth.uid() = user_id);
drop policy if exists flashcards_select_own on public.flashcards;
create policy flashcards_select_own on public.flashcards for select using (auth.uid() = user_id);

grant select on public.flashcard_sets, public.flashcards to authenticated;
grant all on public.flashcard_sets, public.flashcards to service_role;

notify pgrst, 'reload schema';
