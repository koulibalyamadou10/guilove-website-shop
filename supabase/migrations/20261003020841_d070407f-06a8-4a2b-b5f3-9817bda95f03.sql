-- Administrable delivery slots (one official source)
insert into public.gift_settings (key, value) values ('delivery_slots',
 '[{"key":"morning","label":"Matin","start":"09:00","end":"12:00","enabled":true},
   {"key":"afternoon","label":"Après-midi","start":"14:00","end":"17:00","enabled":true},
   {"key":"evening","label":"Soirée","start":"18:00","end":"21:00","enabled":true}]'::jsonb)
on conflict (key) do nothing;

create or replace function public.gift_slot_start(_date date, _slot gift_delivery_slot)
returns timestamptz language sql stable set search_path = public as $$
  select (_date + coalesce(
    (select (s->>'start')::time from public.gift_settings g, jsonb_array_elements(g.value) s
      where g.key = 'delivery_slots' and s->>'key' = _slot::text),
    case _slot when 'morning' then time '09:00' when 'afternoon' then time '14:00' else time '18:00' end))
    at time zone 'Africa/Conakry'
$$;

create or replace function public.gift_slot_enabled(_slot gift_delivery_slot)
returns boolean language sql stable set search_path = public as $$
  select coalesce((select (s->>'enabled')::boolean from public.gift_settings g, jsonb_array_elements(g.value) s
    where g.key = 'delivery_slots' and s->>'key' = _slot::text), false)
$$;

-- Guard against disabled slots inside order creation (trigger keeps the RPC body intact)
create or replace function public.gift_orders_validate_slot()
returns trigger language plpgsql set search_path = public as $$
begin
  if not public.gift_slot_enabled(new.delivery_slot) then raise exception 'SLOT_DISABLED'; end if;
  return new;
end $$;
create trigger gift_orders_validate_slot before insert on public.gift_orders
  for each row execute function public.gift_orders_validate_slot();

-- Non-success final outcomes (failed / cancelled / timeout) – service role only, idempotent
create or replace function public.gift_fail_payment(_payment_reference text, _status gift_payment_status, _note text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare pay record; ord record;
begin
  if _status not in ('failed','cancelled','timeout') then raise exception 'INVALID_STATUS'; end if;
  select * into pay from public.gift_payments where reference = _payment_reference for update;
  if not found then raise exception 'PAYMENT_NOT_FOUND'; end if;
  if pay.status in ('success','failed','timeout','cancelled') then
    return jsonb_build_object('status', pay.status::text, 'order_id', pay.order_id, 'already_final', true);
  end if;
  select * into ord from public.gift_orders where id = pay.order_id for update;
  if ord.status <> 'awaiting_payment' then
    return jsonb_build_object('status', pay.status::text, 'order_id', pay.order_id, 'already_final', true);
  end if;
  update public.gift_products p set stock_reserved = p.stock_reserved - i.quantity
    from public.gift_order_items i where i.order_id = ord.id and p.id = i.product_id;
  insert into public.gift_stock_movements (product_id, order_id, kind, quantity, note)
    select product_id, ord.id, 'release', quantity, 'paiement ' || _status::text from public.gift_order_items where order_id = ord.id;
  update public.gift_payments set status = _status,
    history = history || jsonb_build_array(jsonb_build_object('at', now(), 'status', _status)) where id = pay.id;
  update public.gift_orders set status = 'payment_failed', reservation_expires_at = null where id = ord.id;
  insert into public.gift_order_status_history (order_id, status, note) values (ord.id, 'payment_failed', coalesce(_note, 'Paiement non effectué'));
  return jsonb_build_object('status', _status::text, 'order_id', ord.id);
end $$;

create or replace function public.gift_mark_payment_pending(_payment_reference text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare pay record;
begin
  select * into pay from public.gift_payments where reference = _payment_reference for update;
  if not found then raise exception 'PAYMENT_NOT_FOUND'; end if;
  if pay.status <> 'initiated' then return jsonb_build_object('status', pay.status::text); end if;
  update public.gift_payments set status = 'pending', history = history || jsonb_build_array(jsonb_build_object('at', now(), 'status', 'pending')) where id = pay.id;
  return jsonb_build_object('status','pending');
end $$;

revoke execute on function public.gift_fail_payment(text, gift_payment_status, text) from public, anon, authenticated;
revoke execute on function public.gift_mark_payment_pending(text) from public, anon, authenticated;
revoke execute on function public.gift_mark_payment_verifying(text) from public, anon, authenticated;
revoke execute on function public.gift_settle_payment(text, boolean, integer, text, text) from public, anon, authenticated;
revoke execute on function public.gift_release_expired() from public, anon, authenticated;
grant execute on function public.gift_fail_payment(text, gift_payment_status, text) to service_role;
grant execute on function public.gift_mark_payment_pending(text) to service_role;

-- SSO gateway (GuiLove -> GuiLove.shop): one-time opaque codes, server-only
create table public.gift_sso_codes (
  id uuid primary key default gen_random_uuid(),
  code_hash text not null unique,
  request_nonce text not null unique,
  issuer text not null,
  audience text not null,
  external_user_id text not null,
  email text not null,
  full_name text,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
grant all on public.gift_sso_codes to service_role;
alter table public.gift_sso_codes enable row level security;
create index gift_sso_codes_expires_idx on public.gift_sso_codes (expires_at);

create table public.gift_identity_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null,
  external_user_id text not null,
  created_at timestamptz not null default now(),
  last_login_at timestamptz not null default now(),
  unique (provider, external_user_id),
  unique (user_id, provider)
);
grant all on public.gift_identity_links to service_role;
alter table public.gift_identity_links enable row level security;