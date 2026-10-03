-- ===== Roles =====
create type public.app_role as enum ('admin','moderator','user');
create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null,
  unique (user_id, role)
);
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;
create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;
create policy "own roles readable" on public.user_roles for select to authenticated using (user_id = auth.uid() or public.has_role(auth.uid(),'admin'));

-- ===== Profiles =====
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  whatsapp text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select, insert, update on public.profiles to authenticated;
grant all on public.profiles to service_role;
alter table public.profiles enable row level security;
create policy "own profile read" on public.profiles for select to authenticated using (id = auth.uid() or public.has_role(auth.uid(),'admin'));
create policy "own profile insert" on public.profiles for insert to authenticated with check (id = auth.uid());
create policy "own profile update" on public.profiles for update to authenticated using (id = auth.uid());

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name) values (new.id, coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'));
  insert into public.user_roles (user_id, role) values (new.id, 'user');
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create or replace function public.touch_updated_at() returns trigger language plpgsql set search_path = public as $$
begin new.updated_at = now(); return new; end $$;

-- ===== Catalogue =====
create type public.gift_product_status as enum ('draft','published','archived');
create table public.gift_categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  emoji text,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
grant select on public.gift_categories to anon, authenticated;
grant insert, update, delete on public.gift_categories to authenticated;
grant all on public.gift_categories to service_role;
alter table public.gift_categories enable row level security;
create policy "categories public read" on public.gift_categories for select to anon, authenticated using (true);
create policy "categories admin write" on public.gift_categories for all to authenticated using (public.has_role(auth.uid(),'admin')) with check (public.has_role(auth.uid(),'admin'));

create table public.gift_products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.gift_categories(id),
  name text not null,
  slug text not null unique,
  description text not null default '',
  price_gnf integer not null check (price_gnf >= 0),
  stock_physical integer not null default 0 check (stock_physical >= 0),
  stock_reserved integer not null default 0 check (stock_reserved >= 0),
  status public.gift_product_status not null default 'draft',
  images text[] not null default '{}',
  is_featured boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint reserved_le_physical check (stock_reserved <= stock_physical)
);
create index on public.gift_products (status, category_id);
create index on public.gift_products (created_at desc);
grant select on public.gift_products to anon, authenticated;
grant insert, update, delete on public.gift_products to authenticated;
grant all on public.gift_products to service_role;
alter table public.gift_products enable row level security;
create policy "products public read" on public.gift_products for select to anon, authenticated using (status = 'published' or public.has_role(auth.uid(),'admin'));
create policy "products admin write" on public.gift_products for all to authenticated using (public.has_role(auth.uid(),'admin')) with check (public.has_role(auth.uid(),'admin'));
create trigger gift_products_touch before update on public.gift_products for each row execute function public.touch_updated_at();

create table public.gift_stock_movements (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.gift_products(id) on delete cascade,
  order_id uuid,
  kind text not null, -- reserve | release | sale | adjust
  quantity integer not null,
  note text,
  created_by uuid,
  created_at timestamptz not null default now()
);
create index on public.gift_stock_movements (product_id, created_at desc);
grant select on public.gift_stock_movements to authenticated;
grant all on public.gift_stock_movements to service_role;
alter table public.gift_stock_movements enable row level security;
create policy "movements admin read" on public.gift_stock_movements for select to authenticated using (public.has_role(auth.uid(),'admin'));

-- ===== Orders =====
create type public.gift_order_status as enum (
 'awaiting_payment','payment_failed','paid','received','contacting','awaiting_response',
 'accepted','refused','refund_pending','refunded','preparing','out_for_delivery',
 'unreachable','postponed','delivered','video_done','video_sent','cancelled');
create type public.gift_delivery_mode as enum ('simple','romantic');
create type public.gift_identity_mode as enum ('revealed','anonymous','revealed_after');
create type public.gift_delivery_slot as enum ('morning','afternoon','evening');
create type public.gift_video_status as enum ('not_applicable','pending','refused','authorized','done','sent');
create type public.gift_payment_status as enum ('initiated','pending','verifying','success','failed','cancelled','timeout');

create table public.gift_orders (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  user_id uuid not null references auth.users(id) on delete restrict,
  status public.gift_order_status not null default 'awaiting_payment',
  delivery_mode public.gift_delivery_mode not null,
  delivery_fee_gnf integer not null,
  items_total_gnf integer not null,
  total_gnf integer not null,
  delivery_date date not null,
  delivery_slot public.gift_delivery_slot not null,
  message text not null,
  identity_mode public.gift_identity_mode not null,
  card_enabled boolean not null default false,
  card_template text,
  card_text text,
  sender_whatsapp text not null,
  video_status public.gift_video_status not null default 'not_applicable',
  reservation_expires_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.gift_orders (user_id, created_at desc);
create index on public.gift_orders (status, delivery_date);
grant select on public.gift_orders to authenticated;
grant update on public.gift_orders to authenticated;
grant all on public.gift_orders to service_role;
alter table public.gift_orders enable row level security;
create policy "orders own read" on public.gift_orders for select to authenticated using (user_id = auth.uid() or public.has_role(auth.uid(),'admin'));
create policy "orders admin update" on public.gift_orders for update to authenticated using (public.has_role(auth.uid(),'admin'));
create trigger gift_orders_touch before update on public.gift_orders for each row execute function public.touch_updated_at();

create table public.gift_order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.gift_orders(id) on delete cascade,
  product_id uuid not null references public.gift_products(id),
  product_name text not null,
  product_image text,
  unit_price_gnf integer not null,
  quantity integer not null check (quantity between 1 and 5)
);
create index on public.gift_order_items (order_id);
grant select on public.gift_order_items to authenticated;
grant all on public.gift_order_items to service_role;
alter table public.gift_order_items enable row level security;
create policy "items via order" on public.gift_order_items for select to authenticated using (exists (select 1 from public.gift_orders o where o.id = order_id and (o.user_id = auth.uid() or public.has_role(auth.uid(),'admin'))));

create table public.gift_recipients (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.gift_orders(id) on delete cascade,
  name text not null,
  phone text not null,
  created_at timestamptz not null default now()
);
grant select on public.gift_recipients to authenticated;
grant all on public.gift_recipients to service_role;
alter table public.gift_recipients enable row level security;
create policy "recipient via order" on public.gift_recipients for select to authenticated using (exists (select 1 from public.gift_orders o where o.id = order_id and (o.user_id = auth.uid() or public.has_role(auth.uid(),'admin'))));

-- Confidential: admins only, never the sender
create table public.gift_delivery_private_info (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.gift_orders(id) on delete cascade,
  address text, district text, landmark text, availability text, logistics_notes text,
  updated_at timestamptz not null default now()
);
grant select, insert, update, delete on public.gift_delivery_private_info to authenticated;
grant all on public.gift_delivery_private_info to service_role;
alter table public.gift_delivery_private_info enable row level security;
create policy "private info admin only" on public.gift_delivery_private_info for all to authenticated using (public.has_role(auth.uid(),'admin')) with check (public.has_role(auth.uid(),'admin'));

create table public.gift_deliveries (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.gift_orders(id) on delete cascade,
  original_date date not null,
  original_slot public.gift_delivery_slot not null,
  scheduled_date date not null,
  scheduled_slot public.gift_delivery_slot not null,
  courier_name text, companion_name text, internal_notes text,
  delivered_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select, insert, update, delete on public.gift_deliveries to authenticated;
grant all on public.gift_deliveries to service_role;
alter table public.gift_deliveries enable row level security;
create policy "deliveries admin only" on public.gift_deliveries for all to authenticated using (public.has_role(auth.uid(),'admin')) with check (public.has_role(auth.uid(),'admin'));

create table public.gift_payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.gift_orders(id) on delete cascade,
  reference text not null unique,
  provider text not null default 'djomy',
  is_simulated boolean not null default true,
  djomy_transaction_id text,
  payer_phone text not null,
  amount_gnf integer not null,
  currency text not null default 'GNF',
  status public.gift_payment_status not null default 'initiated',
  history jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.gift_payments (order_id);
grant select on public.gift_payments to authenticated;
grant all on public.gift_payments to service_role;
alter table public.gift_payments enable row level security;
create policy "payments via order" on public.gift_payments for select to authenticated using (exists (select 1 from public.gift_orders o where o.id = order_id and (o.user_id = auth.uid() or public.has_role(auth.uid(),'admin'))));
create trigger gift_payments_touch before update on public.gift_payments for each row execute function public.touch_updated_at();

create table public.gift_refunds (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.gift_orders(id) on delete cascade,
  payment_id uuid references public.gift_payments(id),
  amount_gnf integer not null,
  destination_phone text not null,
  status text not null default 'pending', -- pending | processing | done
  due_at timestamptz not null default now() + interval '48 hours',
  processed_at timestamptz,
  created_at timestamptz not null default now()
);
grant select, insert, update on public.gift_refunds to authenticated;
grant all on public.gift_refunds to service_role;
alter table public.gift_refunds enable row level security;
create policy "refunds read" on public.gift_refunds for select to authenticated using (exists (select 1 from public.gift_orders o where o.id = order_id and (o.user_id = auth.uid() or public.has_role(auth.uid(),'admin'))));
create policy "refunds admin write" on public.gift_refunds for all to authenticated using (public.has_role(auth.uid(),'admin')) with check (public.has_role(auth.uid(),'admin'));

create table public.gift_order_status_history (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.gift_orders(id) on delete cascade,
  status public.gift_order_status not null,
  note text,
  created_by uuid,
  created_at timestamptz not null default now()
);
create index on public.gift_order_status_history (order_id, created_at);
grant select on public.gift_order_status_history to authenticated;
grant all on public.gift_order_status_history to service_role;
alter table public.gift_order_status_history enable row level security;
create policy "history via order" on public.gift_order_status_history for select to authenticated using (exists (select 1 from public.gift_orders o where o.id = order_id and (o.user_id = auth.uid() or public.has_role(auth.uid(),'admin'))));

create table public.gift_official_messages (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.gift_orders(id) on delete cascade,
  body text not null,
  created_by uuid,
  created_at timestamptz not null default now()
);
create index on public.gift_official_messages (order_id, created_at);
grant select, insert on public.gift_official_messages to authenticated;
grant all on public.gift_official_messages to service_role;
alter table public.gift_official_messages enable row level security;
create policy "messages via order" on public.gift_official_messages for select to authenticated using (exists (select 1 from public.gift_orders o where o.id = order_id and (o.user_id = auth.uid() or public.has_role(auth.uid(),'admin'))));
create policy "messages admin insert" on public.gift_official_messages for insert to authenticated with check (public.has_role(auth.uid(),'admin'));

create table public.gift_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  order_id uuid references public.gift_orders(id) on delete cascade,
  title text not null,
  body text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.gift_notifications (user_id, created_at desc);
grant select, update on public.gift_notifications to authenticated;
grant all on public.gift_notifications to service_role;
alter table public.gift_notifications enable row level security;
create policy "notif own read" on public.gift_notifications for select to authenticated using (user_id = auth.uid());
create policy "notif own update" on public.gift_notifications for update to authenticated using (user_id = auth.uid());

create table public.gift_admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid,
  action text not null,
  entity text not null,
  entity_id uuid,
  details jsonb,
  created_at timestamptz not null default now()
);
grant select on public.gift_admin_audit_logs to authenticated;
grant all on public.gift_admin_audit_logs to service_role;
alter table public.gift_admin_audit_logs enable row level security;
create policy "audit admin read" on public.gift_admin_audit_logs for select to authenticated using (public.has_role(auth.uid(),'admin'));

-- ===== Business logic =====
-- Slot start hours (Africa/Conakry, UTC+0)
create or replace function public.gift_slot_start(_date date, _slot public.gift_delivery_slot)
returns timestamptz language sql immutable set search_path = public as $$
  select (_date + case _slot when 'morning' then time '09:00' when 'afternoon' then time '14:00' else time '18:00' end) at time zone 'Africa/Conakry'
$$;

-- Releases expired, unpaid reservations
create or replace function public.gift_release_expired() returns integer
language plpgsql security definer set search_path = public as $$
declare r record; n int := 0;
begin
  for r in select id from public.gift_orders where status = 'awaiting_payment' and reservation_expires_at < now() for update skip locked loop
    update public.gift_products p set stock_reserved = p.stock_reserved - i.quantity
      from public.gift_order_items i where i.order_id = r.id and p.id = i.product_id;
    insert into public.gift_stock_movements (product_id, order_id, kind, quantity, note)
      select product_id, r.id, 'release', quantity, 'reservation expirée' from public.gift_order_items where order_id = r.id;
    update public.gift_orders set status = 'payment_failed', reservation_expires_at = null where id = r.id;
    update public.gift_payments set status = 'timeout', history = history || jsonb_build_array(jsonb_build_object('at', now(), 'status', 'timeout')) where order_id = r.id and status in ('initiated','pending','verifying');
    insert into public.gift_order_status_history (order_id, status, note) values (r.id, 'payment_failed', 'Délai de paiement dépassé');
    n := n + 1;
  end loop;
  return n;
end $$;

-- Creates order + atomic stock reservation. items: [{product_id, quantity}]
create or replace function public.gift_create_order(
  _items jsonb, _recipient_name text, _recipient_phone text, _message text,
  _identity_mode public.gift_identity_mode, _delivery_mode public.gift_delivery_mode,
  _delivery_date date, _delivery_slot public.gift_delivery_slot,
  _sender_whatsapp text, _payer_phone text,
  _card_enabled boolean default false, _card_template text default null, _card_text text default null
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid(); it jsonb; p record; qty int; total_qty int := 0;
  items_total int := 0; fee int; oid uuid; ref text; pref text;
begin
  if uid is null then raise exception 'AUTH_REQUIRED'; end if;
  perform public.gift_release_expired();
  if jsonb_typeof(_items) <> 'array' or jsonb_array_length(_items) = 0 then raise exception 'EMPTY_CART'; end if;
  select coalesce(sum((x->>'quantity')::int),0) into total_qty from jsonb_array_elements(_items) x;
  if total_qty < 1 or total_qty > 5 then raise exception 'MAX_5_ITEMS'; end if;
  if length(trim(coalesce(_recipient_name,''))) < 2 or length(_recipient_name) > 100 then raise exception 'INVALID_RECIPIENT'; end if;
  if _recipient_phone !~ '^\+?[0-9 ]{8,16}$' then raise exception 'INVALID_PHONE'; end if;
  if _sender_whatsapp !~ '^\+?[0-9 ]{8,16}$' or _payer_phone !~ '^\+?[0-9 ]{8,16}$' then raise exception 'INVALID_PHONE'; end if;
  if length(trim(coalesce(_message,''))) < 1 or length(_message) > 1000 then raise exception 'INVALID_MESSAGE'; end if;
  if public.gift_slot_start(_delivery_date, _delivery_slot) < now() + interval '48 hours' then raise exception 'MIN_48H'; end if;
  if _delivery_mode = 'simple' and _card_enabled then raise exception 'CARD_ROMANTIC_ONLY'; end if;
  fee := case _delivery_mode when 'simple' then 30000 else 180000 end;

  ref := 'GLG-' || to_char(now() at time zone 'Africa/Conakry','YYMMDD') || '-' || upper(substr(md5(gen_random_uuid()::text),1,6));
  pref := 'guilove_gift_' || replace(gen_random_uuid()::text,'-','');
  insert into public.gift_orders (reference, user_id, delivery_mode, delivery_fee_gnf, items_total_gnf, total_gnf, delivery_date, delivery_slot,
    message, identity_mode, card_enabled, card_template, card_text, sender_whatsapp, video_status, reservation_expires_at)
  values (ref, uid, _delivery_mode, fee, 0, 0, _delivery_date, _delivery_slot, trim(_message), _identity_mode,
    coalesce(_card_enabled,false), _card_template, _card_text, _sender_whatsapp,
    case when _delivery_mode = 'romantic' then 'pending'::public.gift_video_status else 'not_applicable' end,
    now() + interval '15 minutes')
  returning id into oid;

  for it in select * from jsonb_array_elements(_items) loop
    qty := (it->>'quantity')::int;
    -- row lock: concurrent buyers serialize here, preventing overselling
    select * into p from public.gift_products where id = (it->>'product_id')::uuid for update;
    if not found or p.status <> 'published' then raise exception 'PRODUCT_UNAVAILABLE:%', it->>'product_id'; end if;
    if p.stock_physical - p.stock_reserved < qty then raise exception 'OUT_OF_STOCK:%', p.name; end if;
    update public.gift_products set stock_reserved = stock_reserved + qty where id = p.id;
    insert into public.gift_stock_movements (product_id, order_id, kind, quantity, created_by) values (p.id, oid, 'reserve', qty, uid);
    insert into public.gift_order_items (order_id, product_id, product_name, product_image, unit_price_gnf, quantity)
      values (oid, p.id, p.name, p.images[1], p.price_gnf, qty);
    items_total := items_total + p.price_gnf * qty;
  end loop;

  update public.gift_orders set items_total_gnf = items_total, total_gnf = items_total + fee where id = oid;
  insert into public.gift_recipients (order_id, name, phone) values (oid, trim(_recipient_name), _recipient_phone);
  insert into public.gift_deliveries (order_id, original_date, original_slot, scheduled_date, scheduled_slot) values (oid, _delivery_date, _delivery_slot, _delivery_date, _delivery_slot);
  insert into public.gift_payments (order_id, reference, payer_phone, amount_gnf, status, history)
    values (oid, pref, _payer_phone, items_total + fee, 'pending', jsonb_build_array(jsonb_build_object('at', now(), 'status', 'pending')));
  insert into public.gift_order_status_history (order_id, status, created_by) values (oid, 'awaiting_payment', uid);
  return jsonb_build_object('order_id', oid, 'reference', ref, 'payment_reference', pref, 'total_gnf', items_total + fee);
end $$;
revoke all on function public.gift_create_order from public, anon;
grant execute on function public.gift_create_order to authenticated;

-- Settles a payment after server-side verification (service role only)
create or replace function public.gift_settle_payment(_payment_reference text, _success boolean, _amount_gnf integer, _currency text, _transaction_id text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare pay record; ord record;
begin
  select * into pay from public.gift_payments where reference = _payment_reference for update;
  if not found then raise exception 'PAYMENT_NOT_FOUND'; end if;
  if pay.status = 'success' then return jsonb_build_object('status','success','order_id',pay.order_id); end if;
  if pay.status in ('failed','timeout','cancelled') then return jsonb_build_object('status', pay.status::text, 'order_id', pay.order_id); end if;
  select * into ord from public.gift_orders where id = pay.order_id for update;
  if _success and (_amount_gnf <> pay.amount_gnf or _currency <> pay.currency) then raise exception 'AMOUNT_MISMATCH'; end if;

  if _success then
    update public.gift_products p set stock_physical = p.stock_physical - i.quantity, stock_reserved = p.stock_reserved - i.quantity
      from public.gift_order_items i where i.order_id = ord.id and p.id = i.product_id;
    insert into public.gift_stock_movements (product_id, order_id, kind, quantity) select product_id, ord.id, 'sale', quantity from public.gift_order_items where order_id = ord.id;
    update public.gift_payments set status = 'success', djomy_transaction_id = _transaction_id,
      history = history || jsonb_build_array(jsonb_build_object('at', now(), 'status', 'success')) where id = pay.id;
    update public.gift_orders set status = 'received', paid_at = now(), reservation_expires_at = null where id = ord.id;
    insert into public.gift_order_status_history (order_id, status, note) values (ord.id, 'paid', 'Paiement confirmé'), (ord.id, 'received', 'Commande reçue par GuiLove Team');
    insert into public.gift_official_messages (order_id, body) values (ord.id, 'Votre paiement a été confirmé. GuiLove Team va contacter le destinataire.');
    insert into public.gift_notifications (user_id, order_id, title, body) values (ord.user_id, ord.id, 'Cadeau lancé 🎁', 'Paiement confirmé pour la commande ' || ord.reference || '.');
    return jsonb_build_object('status','success','order_id',ord.id);
  else
    update public.gift_products p set stock_reserved = p.stock_reserved - i.quantity
      from public.gift_order_items i where i.order_id = ord.id and p.id = i.product_id;
    insert into public.gift_stock_movements (product_id, order_id, kind, quantity, note) select product_id, ord.id, 'release', quantity, 'paiement échoué' from public.gift_order_items where order_id = ord.id;
    update public.gift_payments set status = 'failed', djomy_transaction_id = _transaction_id,
      history = history || jsonb_build_array(jsonb_build_object('at', now(), 'status', 'failed')) where id = pay.id;
    update public.gift_orders set status = 'payment_failed', reservation_expires_at = null where id = ord.id;
    insert into public.gift_order_status_history (order_id, status, note) values (ord.id, 'payment_failed', 'Paiement non effectué');
    return jsonb_build_object('status','failed','order_id',ord.id);
  end if;
end $$;
revoke all on function public.gift_settle_payment from public, anon, authenticated;
grant execute on function public.gift_settle_payment to service_role;

-- ===== Seed =====
insert into public.gift_categories (slug, name, emoji, sort_order) values
 ('fleurs','Fleurs','🌹',1),('chocolats','Chocolats','🍫',2),('parfums','Parfums','✨',3),
 ('peluches','Peluches','🧸',4),('gateaux','Gâteaux','🎂',5),('bijoux','Bijoux','💍',6),('autres','Autres cadeaux','🎁',7);

insert into public.gift_products (category_id, name, slug, description, price_gnf, stock_physical, status, is_featured)
select c.id, v.name, v.slug, v.descr, v.price, v.stock, 'published', v.feat from (values
 ('fleurs','Bouquet de roses rouges','bouquet-roses-rouges','Douze roses rouges fraîches, emballage soigné.',250000,8,true),
 ('fleurs','Bouquet pastel','bouquet-pastel','Roses et lys aux tons doux.',200000,5,false),
 ('chocolats','Coffret chocolats fins','coffret-chocolats-fins','Assortiment de 24 chocolats.',150000,10,true),
 ('parfums','Parfum Élégance','parfum-elegance','Eau de parfum 50 ml.',450000,3,true),
 ('peluches','Ours en peluche géant','ours-peluche-geant','Peluche douce de 80 cm.',180000,4,false),
 ('gateaux','Gâteau cœur fraise','gateau-coeur-fraise','Gâteau en forme de cœur, 6 parts.',220000,6,false),
 ('bijoux','Bracelet argent','bracelet-argent','Bracelet en argent 925 avec pendentif cœur.',380000,1,true),
 ('autres','Bougie parfumée','bougie-parfumee','Bougie à la rose, 40 h.',90000,0,false)
) as v(cat, name, slug, descr, price, stock, feat) join public.gift_categories c on c.slug = v.cat;