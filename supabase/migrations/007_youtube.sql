alter table public.documents
  add column if not exists source_type text not null default 'pdf' check (source_type in ('pdf', 'youtube'));

alter table public.documents
  add column if not exists source_url text;

notify pgrst, 'reload schema';
