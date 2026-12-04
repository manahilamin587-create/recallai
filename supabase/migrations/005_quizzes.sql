create table if not exists public.quizzes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  document_id uuid not null references public.documents(id) on delete cascade,
  title text not null,
  difficulty text not null default 'medium',
  num_questions int not null default 0,
  page_from int,
  page_to int,
  created_at timestamptz not null default now()
);
create index if not exists quizzes_user_idx on public.quizzes(user_id, created_at desc);

create table if not exists public.quiz_questions (
  id bigint generated always as identity primary key,
  quiz_id uuid not null references public.quizzes(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  position int not null,
  qtype text not null check (qtype in ('mcq', 'true_false', 'fill_blank')),
  question text not null,
  options jsonb not null default '[]'::jsonb,
  answer text not null,
  explanation text not null default '',
  page int,
  topic text not null default 'General'
);
create index if not exists quiz_questions_quiz_idx on public.quiz_questions(quiz_id, position);

create table if not exists public.quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  score int not null,
  total int not null,
  answers jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists quiz_attempts_user_idx on public.quiz_attempts(user_id, created_at desc);

alter table public.quizzes enable row level security;
alter table public.quiz_questions enable row level security;
alter table public.quiz_attempts enable row level security;

drop policy if exists quizzes_select_own on public.quizzes;
create policy quizzes_select_own on public.quizzes for select using (auth.uid() = user_id);
drop policy if exists quiz_questions_select_own on public.quiz_questions;
create policy quiz_questions_select_own on public.quiz_questions for select using (auth.uid() = user_id);
drop policy if exists quiz_attempts_select_own on public.quiz_attempts;
create policy quiz_attempts_select_own on public.quiz_attempts for select using (auth.uid() = user_id);

grant select on public.quizzes, public.quiz_questions, public.quiz_attempts to authenticated;
grant all on public.quizzes, public.quiz_questions, public.quiz_attempts to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;

notify pgrst, 'reload schema';
