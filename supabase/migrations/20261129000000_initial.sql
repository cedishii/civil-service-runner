-- Initial schema (docs/DATA_MODELS.md). Every user-owned table has owner_id and Row Level Security.
-- The current app is local-first (IndexedDB); these tables are the sync target once accounts are enabled.

create extension if not exists vector;

create table public.reviewers (
  id text primary key,
  owner_id uuid not null references auth.users on delete cascade default auth.uid(),
  title text not null,
  description text not null default '',
  settings jsonb not null default '{}',
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.documents (
  id text primary key,
  owner_id uuid not null references auth.users on delete cascade default auth.uid(),
  reviewer_id text not null references public.reviewers on delete cascade,
  filename text not null,
  mime_type text not null default '',
  sha256 text,
  size_bytes bigint not null default 0,
  page_count int not null default 0,
  storage_path text,
  status text not null check (status in ('uploaded','validating','processing','completed','failed','needs_review')),
  report jsonb,
  created_at timestamptz not null default now()
);

create table public.chunks (
  id text primary key,
  owner_id uuid not null references auth.users on delete cascade default auth.uid(),
  document_id text not null references public.documents on delete cascade,
  chapter_title text not null,
  section_title text not null default '',
  text text not null,
  page_start int not null,
  page_end int not null,
  content_class text not null default 'lesson',
  embedding vector(1536),
  tsv tsvector generated always as (to_tsvector('simple', text)) stored
);
create index chunks_tsv on public.chunks using gin (tsv);
create index chunks_doc on public.chunks (document_id);

create table public.questions (
  id text primary key,
  owner_id uuid not null references auth.users on delete cascade default auth.uid(),
  reviewer_id text not null references public.reviewers on delete cascade,
  topic_id text not null,
  topic_path text[] not null,
  type text not null,
  difficulty smallint not null check (difficulty between 1 and 5),
  body jsonb not null, -- prompt, choices, answer, explanation, sources, generation (packages/contracts Question)
  origin text not null check (origin in ('extracted','generated','user','bundled')),
  validation_status text not null check (validation_status in ('validated','needs_review','low_confidence','failed_validation')),
  approval_status text not null check (approval_status in ('unreviewed','approved','rejected')),
  version int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index questions_reviewer on public.questions (reviewer_id);

create table public.question_reports (
  id text primary key,
  owner_id uuid not null references auth.users on delete cascade default auth.uid(),
  question_id text not null references public.questions on delete cascade,
  reason text not null,
  note text not null default '',
  status text not null default 'open',
  created_at timestamptz not null default now()
);

create table public.fsrs_cards (
  owner_id uuid not null references auth.users on delete cascade default auth.uid(),
  question_id text not null references public.questions on delete cascade,
  card jsonb not null,
  primary key (owner_id, question_id)
);

create table public.answer_events (
  client_event_id text primary key, -- makes offline sync idempotent
  owner_id uuid not null references auth.users on delete cascade default auth.uid(),
  question_id text not null,
  mode text not null,
  encounter text,
  run_id text,
  correct boolean not null,
  given jsonb not null,
  response_ms int not null,
  time_allowance_ms int,
  hints_used int not null default 0,
  choices_count int not null default 0,
  answered_at timestamptz not null
);
create index answer_events_owner_time on public.answer_events (owner_id, answered_at);

create table public.runs (
  run_id text primary key,
  owner_id uuid not null references auth.users on delete cascade default auth.uid(),
  reviewer_id text,
  started_at timestamptz not null,
  duration_ms int not null,
  distance_m int not null,
  quills int not null,
  score int not null,
  answered int not null default 0,
  correct int not null default 0
);

create table public.profiles (
  id uuid primary key references auth.users on delete cascade default auth.uid(),
  data jsonb not null default '{}', -- xp, quills, inventory, achievements, settings
  updated_at timestamptz not null default now()
);

-- AI usage is written only by the generate Edge Function (service role); no client access.
create table public.ai_usage (
  id bigint generated always as identity primary key,
  task text not null,
  model text not null,
  input_tokens int not null,
  output_tokens int not null,
  cost_usd numeric(10,5) not null,
  created_at timestamptz not null default now()
);

-- Row Level Security: a user can only ever see and change their own rows.
do $$
declare t text;
begin
  foreach t in array array['reviewers','documents','chunks','questions','question_reports','fsrs_cards','answer_events','runs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for all using (owner_id = auth.uid()) with check (owner_id = auth.uid())', t || '_owner', t);
  end loop;
end $$;
alter table public.profiles enable row level security;
create policy profiles_owner on public.profiles for all using (id = auth.uid()) with check (id = auth.uid());
alter table public.ai_usage enable row level security; -- no policies: clients cannot read or write

-- Private storage for original documents: path = <owner_id>/<reviewer_id>/<document_id>/<filename>
insert into storage.buckets (id, name, public) values ('documents', 'documents', false) on conflict do nothing;
create policy documents_owner_read on storage.objects for select using (bucket_id = 'documents' and (storage.foldername(name))[1] = auth.uid()::text);
create policy documents_owner_write on storage.objects for insert with check (bucket_id = 'documents' and (storage.foldername(name))[1] = auth.uid()::text);
create policy documents_owner_delete on storage.objects for delete using (bucket_id = 'documents' and (storage.foldername(name))[1] = auth.uid()::text);
