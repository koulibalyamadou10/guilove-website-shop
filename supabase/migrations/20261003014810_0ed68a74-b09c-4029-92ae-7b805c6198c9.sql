-- Settings (single official reservation duration)
create table public.gift_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
grant select on public.gift_settings to anon, authenticated;
grant update on public.gift_settings to authenticated;
grant all on public.gift_settings to service_role;
alter table public.gift_settings enable row level security;
create policy "settings public read" on public.gift_settings for select to anon, authenticated using (true);
create policy "settings admin update" on public.gift_settings for update to authenticated using (public.has_role(auth.uid(),'admin')) with check (public.has_role(auth.uid(),'admin'));
insert into public.gift_settings (key, value) values ('checkout_reservation_minutes', '15');

-- Demo flag for easy removal before launch
alter table public.gift_products add column is_demo boolean not null default false;
update public.gift_products set is_demo = true;

-- Realtime availability
alter publication supabase_realtime add table public.gift_products;

-- Expiry: never release blindly when payment is uncertain (pending/verifying)
create or replace function public.gift_release_expired() returns integer
language plpgsql security definer set search_path = public as $$
declare r record; n int := 0;
begin
  for r in
    select o.id from public.gift_orders o
    where o.status = 'awaiting_payment' and o.reservation_expires_at < now()
      and not exists (select 1 from public.gift_payments p where p.order_id = o.id and p.status in ('pending','verifying','success'))
    for update of o skip locked
  loop
    update public.gift_products p set stock_reserved = p.stock_reserved - i.quantity
      from public.gift_order_items i where i.order_id = r.id and p.id = i.product_id;
    insert into public.gift_stock_movements (product_id, order_id, kind, quantity, note)
      select product_id, r.id, 'release', quantity, 'réservation expirée' from public.gift_order_items where order_id = r.id;
    update public.gift_orders set status = 'payment_failed', reservation_expires_at = null where id = r.id;
    update public.gift_payments set status = 'timeout', history = history || jsonb_build_array(jsonb_build_object('at', now(), 'status', 'timeout')) where order_id = r.id and status = 'initiated';
    insert into public.gift_order_status_history (order_id, status, note) values (r.id, 'payment_failed', 'Délai de paiement dépassé');
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.gift_release_expired() from public, anon, authenticated;
grant execute on function public.gift_release_expired() to service_role;

-- Marks a payment as uncertain (sent to Djomy, awaiting verification). Service role only.
create or replace function public.gift_mark_payment_verifying(_payment_reference text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare pay record;
begin
  select * into pay from public.gift_payments where reference = _payment_reference for update;
  if not found then raise exception 'PAYMENT_NOT_FOUND'; end if;
  if pay.status not in ('initiated','pending') then return jsonb_build_object('status', pay.status::text); end if;
  update public.gift_payments set status = 'verifying', history = history || jsonb_build_array(jsonb_build_object('at', now(), 'status', 'verifying')) where id = pay.id;
  return jsonb_build_object('status','verifying');
end $$;
revoke all on function public.gift_mark_payment_verifying(text) from public, anon, authenticated;
grant execute on function public.gift_mark_payment_verifying(text) to service_role;

-- Order creation: duration read from settings; payment starts as 'initiated'
create or replace function public.gift_create_order(
  _items jsonb, _recipient_name text, _recipient_phone text, _message text,
  _identity_mode public.gift_identity_mode, _delivery_mode public.gift_delivery_mode,
  _delivery_date date, _delivery_slot public.gift_delivery_slot,
  _sender_whatsapp text, _payer_phone text,
  _card_enabled boolean default false, _card_template text default null, _card_text text default null
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid(); it jsonb; p record; qty int; total_qty int := 0;
  items_total int := 0; fee int; oid uuid; ref text; pref text; mins int;
begin
  if uid is null then raise exception 'AUTH_REQUIRED'; end if;
  perform public.gift_release_expired();
  if jsonb_typeof(_items) <> 'array' or jsonb_array_length(_items) = 0 then raise exception 'EMPTY_CART'; end if;
  select coalesce(sum((x->>'quantity')::int),0) into total_qty from jsonb_array_elements(_items) x;
  if total_qty < 1 or total_qty > 5 then raise exception 'MAX_5_ITEMS'; end if;
  if exists (select 1 from jsonb_array_elements(_items) x where (x->>'quantity')::int < 1) then raise exception 'INVALID_QUANTITY'; end if;
  if length(trim(coalesce(_recipient_name,''))) < 2 or length(_recipient_name) > 100 then raise exception 'INVALID_RECIPIENT'; end if;
  if _recipient_phone !~ '^\+?[0-9 ]{8,16}$' then raise exception 'INVALID_PHONE'; end if;
  if _sender_whatsapp !~ '^\+?[0-9 ]{8,16}$' or _payer_phone !~ '^\+?[0-9 ]{8,16}$' then raise exception 'INVALID_PHONE'; end if;
  if length(trim(coalesce(_message,''))) < 1 or length(_message) > 1000 then raise exception 'INVALID_MESSAGE'; end if;
  if public.gift_slot_start(_delivery_date, _delivery_slot) < now() + interval '48 hours' then raise exception 'MIN_48H'; end if;
  if _delivery_mode = 'simple' and _card_enabled then raise exception 'CARD_ROMANTIC_ONLY'; end if;
  fee := case _delivery_mode when 'simple' then 30000 else 180000 end;
  select coalesce((value)::text::int, 15) into mins from public.gift_settings where key = 'checkout_reservation_minutes';
  mins := coalesce(mins, 15);

  ref := 'GLG-' || to_char(now() at time zone 'Africa/Conakry','YYMMDD') || '-' || upper(substr(md5(gen_random_uuid()::text),1,6));
  pref := 'guilove_gift_' || replace(gen_random_uuid()::text,'-','');
  insert into public.gift_orders (reference, user_id, delivery_mode, delivery_fee_gnf, items_total_gnf, total_gnf, delivery_date, delivery_slot,
    message, identity_mode, card_enabled, card_template, card_text, sender_whatsapp, video_status, reservation_expires_at)
  values (ref, uid, _delivery_mode, fee, 0, 0, _delivery_date, _delivery_slot, trim(_message), _identity_mode,
    coalesce(_card_enabled,false), _card_template, _card_text, _sender_whatsapp,
    case when _delivery_mode = 'romantic' then 'pending'::public.gift_video_status else 'not_applicable' end,
    now() + make_interval(mins => mins))
  returning id into oid;

  for it in select * from jsonb_array_elements(_items) order by (it->>'product_id') loop
    qty := (it->>'quantity')::int;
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
    values (oid, pref, _payer_phone, items_total + fee, 'initiated', jsonb_build_array(jsonb_build_object('at', now(), 'status', 'initiated')));
  insert into public.gift_order_status_history (order_id, status, created_by) values (oid, 'awaiting_payment', uid);
  return jsonb_build_object('order_id', oid, 'reference', ref, 'payment_reference', pref, 'total_gnf', items_total + fee, 'expires_in_minutes', mins);
end $$;
revoke all on function public.gift_create_order from public, anon;
grant execute on function public.gift_create_order to authenticated;

-- Settlement: accept initiated/pending/verifying; also accept a late success after timeout only if stock still reserved is impossible -> keep refusing, flagged for review
create or replace function public.gift_settle_payment(_payment_reference text, _success boolean, _amount_gnf integer, _currency text, _transaction_id text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare pay record; ord record;
begin
  select * into pay from public.gift_payments where reference = _payment_reference for update;
  if not found then raise exception 'PAYMENT_NOT_FOUND'; end if;
  -- idempotent: a final status is never processed twice (no double release / double sale)
  if pay.status in ('success','failed','timeout','cancelled') then
    return jsonb_build_object('status', pay.status::text, 'order_id', pay.order_id, 'already_final', true);
  end if;
  select * into ord from public.gift_orders where id = pay.order_id for update;
  if ord.status <> 'awaiting_payment' then raise exception 'ORDER_NOT_AWAITING_PAYMENT'; end if;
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
revoke all on function public.gift_settle_payment(text, boolean, integer, text, text) from public, anon, authenticated;
grant execute on function public.gift_settle_payment(text, boolean, integer, text, text) to service_role;