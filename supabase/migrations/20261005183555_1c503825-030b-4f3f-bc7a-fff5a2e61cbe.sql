alter table public.gift_orders
  add column if not exists confirmation_email_status text not null default 'pending' check (confirmation_email_status in ('pending','sending','sent','failed','skipped')),
  add column if not exists confirmation_email_last_error text,
  add column if not exists confirmation_email_attempts integer not null default 0,
  add column if not exists confirmation_email_claimed_at timestamptz;
update public.gift_orders set confirmation_email_status='sent' where confirmation_email_sent_at is not null;