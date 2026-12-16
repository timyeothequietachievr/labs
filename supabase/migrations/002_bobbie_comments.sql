-- Bobbie tribute comments (public via Labs API using service role)
-- Hosted on the same Supabase project as job-search (js_* tables).

create extension if not exists "pgcrypto";

create table if not exists bobbie_comments (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  body text not null,
  created_at timestamptz not null default now(),
  approved boolean not null default true
);

create index if not exists bobbie_comments_created_at_idx
  on bobbie_comments (created_at desc);

create index if not exists bobbie_comments_approved_created_at_idx
  on bobbie_comments (approved, created_at desc);

alter table bobbie_comments enable row level security;
-- No anon/authenticated policies: browser talks to Next API;
-- API uses SUPABASE_SERVICE_ROLE_KEY (bypasses RLS).
