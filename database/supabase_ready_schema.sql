-- ZeroLeak (GHOST PAPER) — Supabase-Ready PostgreSQL Schema
-- Paste and run this in Supabase Dashboard -> SQL Editor.
-- Safe to run on a fresh database; preserves Supabase Auth linking via auth_id.

create schema if not exists zeroleak;
set search_path = zeroleak, public;

create table if not exists zeroleak.users (
  id serial primary key,
  auth_id uuid unique references auth.users(id) on delete set null,
  name text unique not null,
  email text unique,
  role text not null check (role in ('admin', 'setter', 'trustee', 'centre', 'investigator')),
  password text not null,
  session int not null default 0
);

create table if not exists zeroleak.topics (
  id int primary key,
  name text unique not null
);

create table if not exists zeroleak.centres (
  id int primary key,
  user_id int unique not null references zeroleak.users(id),
  mode text not null check (mode in ('online', 'offline')),
  credential text not null
);

create table if not exists zeroleak.questions (
  id serial primary key,
  text text not null,
  topic int not null references zeroleak.topics(id),
  setter int not null references zeroleak.users(id),
  difficulty real not null check (difficulty between -3 and 3),
  options jsonb not null,
  answer int not null,
  hash text not null,
  normalized text unique not null,
  status text not null check (status in ('pending', 'approved')),
  created timestamptz default now(),
  modified timestamptz default now(),
  check (
    jsonb_typeof(options) = 'array'
    and jsonb_array_length(options) >= 2
    and answer >= 0
    and answer < jsonb_array_length(options)
  )
);

create index if not exists idx_questions_setter_status on zeroleak.questions(setter, status);

create table if not exists zeroleak.versions (
  id bigint generated always as identity primary key,
  question int references zeroleak.questions(id),
  body jsonb not null,
  at timestamptz default now()
);

create table if not exists zeroleak.examinations (
  id int primary key check (id = 1),
  release_time timestamptz not null,
  spread jsonb not null,
  seed_ref text not null
);

create table if not exists zeroleak.papers (
  id int primary key,
  exam int not null references zeroleak.examinations(id),
  centre int unique not null references zeroleak.centres(id),
  hash text not null,
  assignment_mac text not null,
  snapshot text not null
);

create table if not exists zeroleak.paper_questions (
  paper int references zeroleak.papers(id),
  question int references zeroleak.questions(id),
  position int not null,
  primary key (paper, question),
  unique (paper, position)
);

create index if not exists idx_paper_questions_question on zeroleak.paper_questions(question);

create table if not exists zeroleak.votes (
  exam int references zeroleak.examinations(id),
  trustee int references zeroleak.users(id),
  decision text not null check (decision in ('approve', 'reject')),
  at timestamptz default now(),
  primary key (exam, trustee)
);

create table if not exists zeroleak.reports (
  id serial primary key,
  author int not null references zeroleak.users(id),
  result jsonb not null,
  at timestamptz default now()
);

create table if not exists zeroleak.audit (
  id bigserial primary key,
  actor int references zeroleak.users(id),
  event text not null,
  detail text not null,
  at timestamptz default now(),
  previous text not null,
  hash text not null
);

-- Enable Row Level Security on all tables and block public schema access
do $$
declare t record;
begin
  for t in select tablename from pg_tables where schemaname = 'zeroleak'
  loop
    execute format('alter table zeroleak.%I enable row level security', t.tablename);
  end loop;
end $$;

revoke all on schema zeroleak from public;
