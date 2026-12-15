-- Phase 3.3: Timed mock exam columns on quizzes and quiz_attempts

alter table public.quizzes
  add column if not exists time_limit_minutes int;

alter table public.quiz_attempts
  add column if not exists duration_seconds int;

notify pgrst, 'reload schema';
