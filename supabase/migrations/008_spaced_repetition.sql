-- Phase 3.1: Spaced repetition scheduling columns on flashcards

alter table public.flashcards
  add column if not exists ease real not null default 2.5,
  add column if not exists interval_days real not null default 0,
  add column if not exists repetitions int not null default 0,
  add column if not exists due_at timestamptz not null default now();

create index if not exists flashcards_user_due_idx on public.flashcards(user_id, due_at);

notify pgrst, 'reload schema';
