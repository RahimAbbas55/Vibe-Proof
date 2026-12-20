-- Sites a Pro user has proved they own, for the deep database check.
--
-- Verification: the user adds <meta name="vibeproof-verification" content="TOKEN">
-- to the page (or serves the token at /.well-known/vibeproof.txt). Only then do we
-- probe the Supabase project that page talks to.
--
-- The last deep check is stored as JSON: table names, row counts and column names.
-- Never row values.

create table public.sites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  url text not null,
  token text not null,
  is_demo boolean not null default false,
  verified_at timestamptz,
  deep_check jsonb,
  deep_checked_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, url)
);

create index sites_user_created_idx on public.sites (user_id, created_at desc);

-- Same lockdown as the other tables: only the server (service role) can touch it.
alter table public.sites enable row level security;
revoke all on public.sites from anon, authenticated;
