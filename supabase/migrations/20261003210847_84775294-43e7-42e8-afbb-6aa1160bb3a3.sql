alter table public.profiles add column if not exists first_name text, add column if not exists last_name text;

create table public.gift_user_pins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  pin_hash text not null,
  failed_count int not null default 0,
  locked_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant all on public.gift_user_pins to service_role;
alter table public.gift_user_pins enable row level security;

create table public.gift_pin_attempts (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  user_id uuid,
  ip text,
  success boolean not null,
  reason text,
  created_at timestamptz not null default now()
);
create index on public.gift_pin_attempts (email, created_at desc);
create index on public.gift_pin_attempts (ip, created_at desc);
grant all on public.gift_pin_attempts to service_role;
alter table public.gift_pin_attempts enable row level security;

create or replace function public.gift_user_id_by_email(_email text)
returns uuid language sql stable security definer set search_path = public, auth as $$
  select id from auth.users where lower(email) = lower(trim(_email)) limit 1
$$;
revoke execute on function public.gift_user_id_by_email(text) from public, anon, authenticated;
grant execute on function public.gift_user_id_by_email(text) to service_role;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, first_name, last_name) values (new.id,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'),
    new.raw_user_meta_data->>'first_name', new.raw_user_meta_data->>'last_name');
  insert into public.user_roles (user_id, role) values (new.id, 'user');
  return new;
end $$;