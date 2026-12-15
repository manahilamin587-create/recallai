-- Phase 3.2: Revision planner, calendar, and study tasks

create table if not exists public.study_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  exam_date date not null,
  minutes_per_day int not null default 60 check (minutes_per_day >= 15 and minutes_per_day <= 480),
  reminder_time text default '18:00',
  created_at timestamptz not null default now()
);

create index if not exists study_plans_user_idx on public.study_plans(user_id, exam_date asc);

create table if not exists public.study_tasks (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.study_plans(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  task_date date not null,
  kind text not null check (kind in ('flashcards', 'quiz', 'topic_review', 'mock_exam', 'rest')),
  topic text not null,
  document_id uuid references public.documents(id) on delete set null,
  minutes int not null default 20,
  done boolean not null default false,
  done_at timestamptz
);

create index if not exists study_tasks_plan_date_idx on public.study_tasks(plan_id, task_date asc);
create index if not exists study_tasks_user_date_idx on public.study_tasks(user_id, task_date asc);

alter table public.study_plans enable row level security;
alter table public.study_tasks enable row level security;

drop policy if exists study_plans_select_own on public.study_plans;
create policy study_plans_select_own on public.study_plans for select using (auth.uid() = user_id);

drop policy if exists study_tasks_select_own on public.study_tasks;
create policy study_tasks_select_own on public.study_tasks for select using (auth.uid() = user_id);

grant select on public.study_plans, public.study_tasks to authenticated;
grant all on public.study_plans, public.study_tasks to service_role;

notify pgrst, 'reload schema';
