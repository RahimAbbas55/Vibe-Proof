-- Track a scheduled cancellation, so the account page can say "Cancels on …"
-- instead of "Renews …" after a user cancels in the Stripe customer portal.
alter table public.profiles
  add column if not exists cancel_at timestamptz;

comment on column public.profiles.cancel_at is
  'When a cancelled subscription ends (Stripe cancel_at, or the period end when cancel_at_period_end is set). Null when it renews.';
