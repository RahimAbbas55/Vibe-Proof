-- Vibeproof initial schema.
--
-- Security model: the browser never talks to these tables directly.
-- RLS is enabled with NO policies and table grants are revoked from the
-- anon and authenticated roles, so only the server (service role) can read
-- or write. That keeps locked report details from ever reaching the client.

-- ---------------------------------------------------------------------------
-- Profiles: one per auth user, holds the billing state.
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  plan text not null default 'free' check (plan in ('free', 'pro')),
  stripe_customer_id text unique,
  stripe_subscription_id text unique,
  subscription_status text,
  current_period_end timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Create a profile automatically when someone signs up.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email)
  values (new.id, new.email)
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Scans: one row per scan. Findings are stored in full; the server strips the
-- paid details before sending a locked report to the browser.
-- ---------------------------------------------------------------------------
create table public.scans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  requested_url text not null,
  final_url text not null,
  hostname text not null,
  page_title text,
  score integer not null check (score between 0 and 100),
  grade text not null check (grade in ('A', 'B', 'C', 'D', 'F')),
  counts jsonb not null,
  findings jsonb not null,
  stack text[] not null default '{}',
  stats jsonb not null,
  duration_ms integer not null,
  is_demo boolean not null default false,
  -- Set when this single report is bought.
  unlocked_at timestamptz,
  unlocked_by uuid references auth.users (id) on delete set null,
  stripe_checkout_session_id text unique,
  -- Salted hash of the requester's IP, for rate limiting. Never the raw IP.
  ip_hash text,
  created_at timestamptz not null default now()
);

create index scans_user_created_idx on public.scans (user_id, created_at desc);
create index scans_ip_created_idx on public.scans (ip_hash, created_at desc);

-- ---------------------------------------------------------------------------
-- Stripe webhook events already processed, so retries are handled once.
-- ---------------------------------------------------------------------------
create table public.stripe_events (
  id text primary key,
  type text not null,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Lock everything down to the service role.
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.scans enable row level security;
alter table public.stripe_events enable row level security;

revoke all on public.profiles, public.scans, public.stripe_events from anon, authenticated;
revoke execute on function public.handle_new_user() from anon, authenticated, public;

-- Keep profiles.updated_at current.
create function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_touch_updated_at
  before update on public.profiles
  for each row execute function public.touch_updated_at();
