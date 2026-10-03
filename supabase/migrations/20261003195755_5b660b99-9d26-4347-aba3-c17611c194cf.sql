
-- ===== Permissions =====
create table public.gift_admin_permissions (
  user_id uuid not null references auth.users(id) on delete cascade,
  permission text not null check (permission in ('products','stock','orders','private_info','deliveries','messages','refunds','reports','settings')),
  created_at timestamptz not null default now(),
  primary key (user_id, permission)
);
grant select on public.gift_admin_permissions to authenticated;
grant all on public.gift_admin_permissions to service_role;
alter table public.gift_admin_permissions enable row level security;
create policy "own perms read" on public.gift_admin_permissions for select to authenticated using (user_id = auth.uid() or public.has_role(auth.uid(),'admin'));

create table public.gift_bootstrap_admins (email text primary key);
grant all on public.gift_bootstrap_admins to service_role;
alter table public.gift_bootstrap_admins enable row level security;
insert into public.gift_bootstrap_admins values ('entrepreneurafricain0@gmail.com');

create or replace function public.gift_can(_perm text) returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and (public.has_role(auth.uid(),'admin')
    or exists (select 1 from public.gift_admin_permissions where user_id = auth.uid() and permission = _perm))
$$;
create or replace function public.gift_is_staff() returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and (public.has_role(auth.uid(),'admin')
    or exists (select 1 from public.gift_admin_permissions where user_id = auth.uid()))
$$;
create or replace function public.gift_my_access() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('super', public.has_role(auth.uid(),'admin'),
    'perms', coalesce((select jsonb_agg(permission) from public.gift_admin_permissions where user_id = auth.uid()), '[]'::jsonb))
$$;

create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name) values (new.id, coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'));
  insert into public.user_roles (user_id, role) values (new.id, 'user');
  if exists (select 1 from public.gift_bootstrap_admins where email = lower(new.email)) then
    insert into public.user_roles (user_id, role) values (new.id, 'admin') on conflict do nothing;
  end if;
  return new;
end $$;
insert into public.user_roles (user_id, role)
  select u.id, 'admin' from auth.users u join public.gift_bootstrap_admins b on b.email = lower(u.email) on conflict do nothing;

-- ===== Columns =====
alter table public.gift_admin_audit_logs add column old_value jsonb, add column new_value jsonb, add column reason text;
alter table public.gift_refunds add column reason text, add column refused_at timestamptz, add column handled_by uuid, add column note text;
alter table public.gift_deliveries add column recipient_agreed boolean, add column attempts int not null default 0,
  add column postpone_reason text, add column failure_reason text, add column date_confirmed boolean not null default false,
  add column contact_log jsonb not null default '[]'::jsonb;

-- ===== Settings =====
insert into public.gift_settings (key, value) values
  ('delivery_fees', '{"simple":30000,"romantic":180000}'),
  ('min_lead_hours', '48'),
  ('refund_hours', '48'),
  ('zones', '["Kaloum","Dixinn","Matam","Ratoma","Matoto"]'),
  ('whatsapp', '{"display":"+224 627 14 14 88","wa":"224627141488"}'),
  ('status_texts', '{}')
on conflict (key) do nothing;

create or replace function public.gift_setting(_key text) returns jsonb language sql stable security definer set search_path = public as $$
  select value from public.gift_settings where key = _key
$$;

create or replace function public.gift_status_message(_s gift_order_status) returns text language sql stable security definer set search_path = public as $$
  select coalesce(nullif(public.gift_setting('status_texts')->>(_s::text), ''), case _s
    when 'received' then 'Votre paiement a été confirmé. GuiLove Team va contacter le destinataire.'
    when 'contacting' then 'GuiLove Team prend contact avec le destinataire.'
    when 'awaiting_response' then 'Nous attendons la réponse du destinataire.'
    when 'accepted' then 'Bonne nouvelle : le destinataire a accepté votre cadeau !'
    when 'refused' then 'Le destinataire a refusé le cadeau. Votre remboursement sera effectué sous 48 heures sur le numéro de paiement d’origine.'
    when 'refund_pending' then 'Votre remboursement est en cours de traitement.'
    when 'refunded' then 'Votre remboursement a été effectué sur votre numéro de paiement d’origine.'
    when 'preparing' then 'Votre cadeau est en préparation.'
    when 'out_for_delivery' then 'Votre cadeau est en route !'
    when 'unreachable' then 'Le destinataire est momentanément injoignable. GuiLove Team réessaie et vous tient informé.'
    when 'postponed' then 'La livraison est reportée. GuiLove Team vous informera de la nouvelle date.'
    when 'delivered' then 'Votre cadeau a été remis 🎁'
    when 'video_done' then 'La vidéo souvenir a été réalisée.'
    when 'video_sent' then 'La vidéo souvenir vous a été envoyée sur WhatsApp.'
    when 'cancelled' then 'Votre commande a été annulée.'
    else null end)
$$;

-- ===== Audit helper =====
create or replace function public.gift_audit(_action text, _entity text, _entity_id uuid, _old jsonb, _new jsonb, _reason text)
returns void language sql security definer set search_path = public as $$
  insert into public.gift_admin_audit_logs (admin_id, action, entity, entity_id, old_value, new_value, reason, details)
  values (auth.uid(), _action, _entity, _entity_id, _old, _new, _reason, null)
$$;
revoke execute on function public.gift_audit(text,text,uuid,jsonb,jsonb,text) from public, anon, authenticated;

-- Products: audit + block direct stock edits by users (use stock RPC)
create or replace function public.gift_products_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and auth.uid() is not null and coalesce(current_setting('gift.stock_rpc', true),'') <> '1'
     and (new.stock_physical <> old.stock_physical or new.stock_reserved <> old.stock_reserved) then
    raise exception 'USE_STOCK_ADJUST';
  end if;
  if tg_op = 'INSERT' and new.stock_reserved <> 0 then raise exception 'INVALID_RESERVED'; end if;
  return new;
end $$;
create trigger gift_products_guard before insert or update on public.gift_products for each row execute function public.gift_products_guard();

create or replace function public.gift_products_audit() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or coalesce(current_setting('gift.stock_rpc', true),'') = '1' then return coalesce(new, old); end if;
  if tg_op = 'INSERT' then
    perform public.gift_audit('product.create','product',new.id,null,jsonb_build_object('name',new.name,'price_gnf',new.price_gnf,'status',new.status,'stock',new.stock_physical),null);
    if new.stock_physical > 0 then
      insert into public.gift_stock_movements (product_id, kind, quantity, note, created_by) values (new.id,'initial',new.stock_physical,'Stock initial',auth.uid());
    end if;
  elsif tg_op = 'UPDATE' then
    if new.price_gnf <> old.price_gnf then perform public.gift_audit('product.price','product',new.id,to_jsonb(old.price_gnf),to_jsonb(new.price_gnf),null); end if;
    if new.status <> old.status then perform public.gift_audit('product.status','product',new.id,to_jsonb(old.status),to_jsonb(new.status),null); end if;
    if (new.name, new.description, new.category_id, new.images, new.low_stock_threshold, new.is_featured) is distinct from
       (old.name, old.description, old.category_id, old.images, old.low_stock_threshold, old.is_featured) then
      perform public.gift_audit('product.update','product',new.id,
        jsonb_build_object('name',old.name,'category_id',old.category_id,'images',to_jsonb(old.images),'low_stock_threshold',old.low_stock_threshold),
        jsonb_build_object('name',new.name,'category_id',new.category_id,'images',to_jsonb(new.images),'low_stock_threshold',new.low_stock_threshold),null);
    end if;
  else
    perform public.gift_audit('product.delete','product',old.id,jsonb_build_object('name',old.name),null,null);
  end if;
  return coalesce(new, old);
end $$;
create trigger gift_products_audit after insert or update or delete on public.gift_products for each row execute function public.gift_products_audit();

create or replace function public.gift_categories_audit() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return coalesce(new, old); end if;
  perform public.gift_audit('category.' || lower(tg_op),'category',coalesce(new.id,old.id),
    case when tg_op <> 'INSERT' then jsonb_build_object('name',old.name,'is_active',old.is_active,'sort_order',old.sort_order) end,
    case when tg_op <> 'DELETE' then jsonb_build_object('name',new.name,'is_active',new.is_active,'sort_order',new.sort_order) end, null);
  return coalesce(new, old);
end $$;
create trigger gift_categories_audit after insert or update or delete on public.gift_categories for each row execute function public.gift_categories_audit();

-- ===== Policies rewrite =====
drop policy "categories admin write" on public.gift_categories;
create policy "categories admin write" on public.gift_categories for all to authenticated using (public.gift_can('products')) with check (public.gift_can('products'));
drop policy "categories auth read" on public.gift_categories;
create policy "categories auth read" on public.gift_categories for select to authenticated using (is_active or public.gift_is_staff());
drop policy "products admin write" on public.gift_products;
create policy "products admin write" on public.gift_products for all to authenticated using (public.gift_can('products')) with check (public.gift_can('products'));
drop policy "products auth read" on public.gift_products;
create policy "products auth read" on public.gift_products for select to authenticated using (status = 'published' or public.gift_is_staff());
drop policy "movements admin read" on public.gift_stock_movements;
create policy "movements admin read" on public.gift_stock_movements for select to authenticated using (public.gift_can('stock') or public.gift_can('products'));
drop policy "orders own read" on public.gift_orders;
create policy "orders own read" on public.gift_orders for select to authenticated using (user_id = auth.uid() or public.gift_can('orders') or public.gift_can('deliveries') or public.gift_can('refunds') or public.gift_can('messages'));
drop policy "orders admin update" on public.gift_orders;
drop policy "items via order" on public.gift_order_items;
create policy "items via order" on public.gift_order_items for select to authenticated using (exists (select 1 from public.gift_orders o where o.id = order_id));
drop policy "recipient via order" on public.gift_recipients;
create policy "recipient via order" on public.gift_recipients for select to authenticated using (exists (select 1 from public.gift_orders o where o.id = order_id));
drop policy "payments via order" on public.gift_payments;
create policy "payments via order" on public.gift_payments for select to authenticated using (exists (select 1 from public.gift_orders o where o.id = order_id));
drop policy "history via order" on public.gift_order_status_history;
create policy "history via order" on public.gift_order_status_history for select to authenticated using (exists (select 1 from public.gift_orders o where o.id = order_id));
drop policy "messages via order" on public.gift_official_messages;
create policy "messages via order" on public.gift_official_messages for select to authenticated using (exists (select 1 from public.gift_orders o where o.id = order_id));
drop policy "messages admin insert" on public.gift_official_messages;
drop policy "private info admin only" on public.gift_delivery_private_info;
create policy "private info admin only" on public.gift_delivery_private_info for select to authenticated using (public.gift_can('private_info'));
drop policy "deliveries admin only" on public.gift_deliveries;
create policy "deliveries staff read" on public.gift_deliveries for select to authenticated using (public.gift_can('deliveries') or public.gift_can('orders'));
drop policy "refunds read" on public.gift_refunds;
create policy "refunds read" on public.gift_refunds for select to authenticated using (exists (select 1 from public.gift_orders o where o.id = order_id and (o.user_id = auth.uid() or public.gift_can('refunds') or public.gift_can('orders'))));
drop policy "refunds admin write" on public.gift_refunds;
drop policy "audit admin read" on public.gift_admin_audit_logs;
create policy "audit admin read" on public.gift_admin_audit_logs for select to authenticated using (public.has_role(auth.uid(),'admin'));
drop policy "settings admin update" on public.gift_settings;
drop policy "own profile read" on public.profiles;
create policy "own profile read" on public.profiles for select to authenticated using (id = auth.uid() or public.gift_can('orders'));

-- Storage for product photos
create policy "product images public read" on storage.objects for select using (bucket_id = 'product-images');
create policy "product images admin insert" on storage.objects for insert to authenticated with check (bucket_id = 'product-images' and public.gift_can('products'));
create policy "product images admin update" on storage.objects for update to authenticated using (bucket_id = 'product-images' and public.gift_can('products'));
create policy "product images admin delete" on storage.objects for delete to authenticated using (bucket_id = 'product-images' and public.gift_can('products'));

-- ===== Status trigger: refund reason / due from settings =====
create or replace function public.gift_on_order_status_change() returns trigger language plpgsql security definer set search_path = public as $$
declare msg text := public.gift_status_message(new.status); note text := nullif(current_setting('gift.status_note', true), '');
  pay record; hrs int := coalesce((public.gift_setting('refund_hours'))::text::int, 48);
begin
  if new.status is not distinct from old.status then return new; end if;
  insert into public.gift_order_status_history (order_id, status, note, created_by) values (new.id, new.status, coalesce(note, msg), auth.uid());
  if msg is not null then
    insert into public.gift_official_messages (order_id, body, created_by) values (new.id, coalesce(note, msg), auth.uid());
    insert into public.gift_notifications (user_id, order_id, title, body)
      values (new.user_id, new.id, public.gift_status_title(new.status), 'Commande ' || new.reference || ' : ' || coalesce(note, msg));
  end if;
  if new.status = 'refused' and not exists (select 1 from public.gift_refunds where order_id = new.id) then
    select * into pay from public.gift_payments where order_id = new.id and status = 'success' order by created_at desc limit 1;
    if found then
      insert into public.gift_refunds (order_id, payment_id, amount_gnf, destination_phone, transaction_reference, reason, refused_at, due_at)
        values (new.id, pay.id, pay.amount_gnf, pay.payer_phone, pay.djomy_transaction_id,
          coalesce(nullif(current_setting('gift.refund_reason', true),''), 'Refus du destinataire'), now(), now() + make_interval(hours => hrs));
    end if;
  end if;
  return new;
end $$;

-- ===== create_order: fees + lead time from settings, stock flag =====
create or replace function public.gift_create_order(_items jsonb, _recipient_name text, _recipient_phone text, _message text, _identity_mode gift_identity_mode, _delivery_mode gift_delivery_mode, _delivery_date date, _delivery_slot gift_delivery_slot, _sender_whatsapp text, _payer_phone text, _card_enabled boolean DEFAULT false, _card_template text DEFAULT NULL::text, _card_text text DEFAULT NULL::text)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare
  uid uuid := auth.uid(); it jsonb; p record; qty int; total_qty int := 0;
  items_total int := 0; fee int; oid uuid; ref text; pref text; mins int; lead int;
begin
  if uid is null then raise exception 'AUTH_REQUIRED'; end if;
  perform set_config('gift.stock_rpc', '1', true);
  perform public.gift_release_expired();
  if jsonb_typeof(_items) <> 'array' or jsonb_array_length(_items) = 0 then raise exception 'EMPTY_CART'; end if;
  select coalesce(sum((x->>'quantity')::int),0) into total_qty from jsonb_array_elements(_items) x;
  if total_qty < 1 or total_qty > 5 then raise exception 'MAX_5_ITEMS'; end if;
  if exists (select 1 from jsonb_array_elements(_items) x where (x->>'quantity')::int < 1) then raise exception 'INVALID_QUANTITY'; end if;
  if length(trim(coalesce(_recipient_name,''))) < 2 or length(_recipient_name) > 100 then raise exception 'INVALID_RECIPIENT'; end if;
  if _recipient_phone !~ '^\+?[0-9 ]{8,16}$' then raise exception 'INVALID_PHONE'; end if;
  if _sender_whatsapp !~ '^\+?[0-9 ]{8,16}$' or _payer_phone !~ '^\+?[0-9 ]{8,16}$' then raise exception 'INVALID_PHONE'; end if;
  if length(trim(coalesce(_message,''))) < 1 or length(_message) > 1000 then raise exception 'INVALID_MESSAGE'; end if;
  lead := coalesce((public.gift_setting('min_lead_hours'))::text::int, 48);
  if public.gift_slot_start(_delivery_date, _delivery_slot) < now() + make_interval(hours => lead) then raise exception 'MIN_48H'; end if;
  if _delivery_mode = 'simple' and _card_enabled then raise exception 'CARD_ROMANTIC_ONLY'; end if;
  fee := coalesce((public.gift_setting('delivery_fees')->>(_delivery_mode::text))::int, case _delivery_mode when 'simple' then 30000 else 180000 end);
  mins := coalesce((public.gift_setting('checkout_reservation_minutes'))::text::int, 15);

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
  perform set_config('gift.stock_rpc', '', true);
  return jsonb_build_object('order_id', oid, 'reference', ref, 'payment_reference', pref, 'total_gnf', items_total + fee, 'expires_in_minutes', mins);
end $function$;

-- ===== Admin RPCs =====
create or replace function public.gift_admin_set_status(_order uuid, _status gift_order_status, _note text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare o record; perm text;
begin
  perm := case when _status in ('preparing','out_for_delivery','delivered','postponed','video_done','video_sent') then 'deliveries' else 'orders' end;
  if not public.gift_can(perm) then raise exception 'FORBIDDEN'; end if;
  if _status in ('awaiting_payment','payment_failed','paid','received','refund_pending','refunded') then raise exception 'STATUS_NOT_ALLOWED'; end if;
  select * into o from public.gift_orders where id = _order for update;
  if not found then raise exception 'ORDER_NOT_FOUND'; end if;
  if o.status in ('awaiting_payment','payment_failed','cancelled','refunded') then raise exception 'ORDER_CLOSED'; end if;
  if o.status in ('refused','refund_pending') and _status <> 'cancelled' then raise exception 'ORDER_REFUSED'; end if;
  if _status in ('preparing','out_for_delivery','delivered') and not exists (
     select 1 from public.gift_order_status_history where order_id = o.id and status = 'accepted') then raise exception 'NOT_ACCEPTED'; end if;
  if _status in ('video_done','video_sent') and o.delivery_mode <> 'romantic' then raise exception 'NOT_ROMANTIC'; end if;
  if o.status = _status then return jsonb_build_object('status', _status, 'unchanged', true); end if;
  perform set_config('gift.status_note', coalesce(nullif(trim(_note),''), ''), true);
  if _status = 'refused' then perform set_config('gift.refund_reason', coalesce(nullif(trim(_note),''), 'Refus du destinataire'), true); end if;
  update public.gift_orders set status = _status,
    video_status = case when _status = 'video_done' then 'done' when _status = 'video_sent' then 'sent' else video_status end
    where id = o.id;
  perform set_config('gift.status_note', '', true);
  if _status = 'delivered' then update public.gift_deliveries set delivered_at = now() where order_id = o.id; end if;
  perform public.gift_audit('order.status','order',o.id,to_jsonb(o.status),to_jsonb(_status),_note);
  return jsonb_build_object('status', _status);
end $$;

create or replace function public.gift_admin_contact(_order uuid, _outcome text, _reason text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare st gift_order_status;
begin
  if not public.gift_can('orders') then raise exception 'FORBIDDEN'; end if;
  st := case _outcome when 'attempt' then 'contacting' when 'reached' then 'awaiting_response' when 'accepted' then 'accepted'
    when 'refused' then 'refused' when 'unreachable' then 'unreachable' else null end;
  if st is null then raise exception 'INVALID_OUTCOME'; end if;
  if _outcome = 'refused' and coalesce(trim(_reason),'') = '' then raise exception 'REASON_REQUIRED'; end if;
  update public.gift_deliveries set contact_log = contact_log || jsonb_build_array(jsonb_build_object('at',now(),'outcome',_outcome,'reason',_reason,'by',auth.uid())),
    recipient_agreed = case _outcome when 'accepted' then true when 'refused' then false else recipient_agreed end
    where order_id = _order;
  return public.gift_admin_set_status(_order, st,
    case when _outcome = 'refused' then null when _outcome = 'unreachable' and coalesce(trim(_reason),'') <> '' then null else null end);
end $$;

create or replace function public.gift_admin_save_private_info(_order uuid, _address text, _district text, _landmark text, _availability text, _notes text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.gift_can('private_info') then raise exception 'FORBIDDEN'; end if;
  insert into public.gift_delivery_private_info (order_id, address, district, landmark, availability, logistics_notes, updated_at)
  values (_order, _address, _district, _landmark, _availability, _notes, now())
  on conflict (order_id) do update set address = excluded.address, district = excluded.district, landmark = excluded.landmark,
    availability = excluded.availability, logistics_notes = excluded.logistics_notes, updated_at = now();
  perform public.gift_audit('order.private_info','order',_order,null,jsonb_build_object('fields','adresse/quartier/repère/disponibilité'),null);
end $$;

create or replace function public.gift_admin_update_delivery(_order uuid, _courier text, _companion text, _date date, _slot gift_delivery_slot, _date_confirmed boolean, _reason text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare d record; o record; moved boolean;
begin
  if not public.gift_can('deliveries') then raise exception 'FORBIDDEN'; end if;
  select * into d from public.gift_deliveries where order_id = _order for update;
  select * into o from public.gift_orders where id = _order;
  if not found then raise exception 'ORDER_NOT_FOUND'; end if;
  moved := _date is not null and (_date <> d.scheduled_date or _slot <> d.scheduled_slot);
  if moved then
    if coalesce(trim(_reason),'') = '' then raise exception 'REASON_REQUIRED'; end if;
    if _date < (now() at time zone 'Africa/Conakry')::date then raise exception 'DATE_PAST'; end if;
  end if;
  update public.gift_deliveries set courier_name = nullif(trim(_courier),''), companion_name = nullif(trim(_companion),''),
    scheduled_date = coalesce(_date, scheduled_date), scheduled_slot = coalesce(_slot, scheduled_slot),
    date_confirmed = case when moved then false else coalesce(_date_confirmed, date_confirmed) end,
    postpone_reason = case when moved then _reason else postpone_reason end, updated_at = now()
    where order_id = _order;
  perform public.gift_audit('delivery.update','order',_order,
    jsonb_build_object('courier',d.courier_name,'companion',d.companion_name,'date',d.scheduled_date,'slot',d.scheduled_slot),
    jsonb_build_object('courier',_courier,'companion',_companion,'date',coalesce(_date,d.scheduled_date),'slot',coalesce(_slot,d.scheduled_slot)), _reason);
  if moved then
    update public.gift_orders set delivery_date = _date, delivery_slot = _slot where id = _order;
    if o.status not in ('postponed','refused','refund_pending','refunded','cancelled','delivered','video_done','video_sent') then
      perform public.gift_admin_set_status(_order, 'postponed', 'Livraison reportée : ' || _reason);
    end if;
  end if;
  return jsonb_build_object('ok', true, 'moved', moved);
end $$;

create or replace function public.gift_admin_delivery_failed(_order uuid, _reason text)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.gift_can('deliveries') then raise exception 'FORBIDDEN'; end if;
  if coalesce(trim(_reason),'') = '' then raise exception 'REASON_REQUIRED'; end if;
  update public.gift_deliveries set attempts = attempts + 1, failure_reason = _reason, updated_at = now() where order_id = _order;
  return public.gift_admin_set_status(_order, 'postponed', 'Échec de livraison : ' || _reason || '. Une nouvelle tentative sera programmée.');
end $$;

create or replace function public.gift_admin_set_video(_order uuid, _status gift_video_status)
returns jsonb language plpgsql security definer set search_path = public as $$
declare o record;
begin
  if not public.gift_can('deliveries') then raise exception 'FORBIDDEN'; end if;
  select * into o from public.gift_orders where id = _order for update;
  if o.delivery_mode <> 'romantic' then raise exception 'NOT_ROMANTIC'; end if;
  if _status in ('done','sent') and o.video_status not in ('authorized','done') then raise exception 'NO_CONSENT'; end if;
  if _status = 'done' then return public.gift_admin_set_status(_order, 'video_done', null); end if;
  if _status = 'sent' then return public.gift_admin_set_status(_order, 'video_sent', null); end if;
  update public.gift_orders set video_status = _status where id = _order;
  perform public.gift_audit('order.video','order',_order,to_jsonb(o.video_status),to_jsonb(_status),null);
  return jsonb_build_object('video_status', _status);
end $$;

create or replace function public.gift_admin_refund(_refund uuid, _status text, _tx_ref text default null, _proof_url text default null, _note text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if not public.gift_can('refunds') then raise exception 'FORBIDDEN'; end if;
  if _status not in ('pending','processing','done') then raise exception 'INVALID_STATUS'; end if;
  select * into r from public.gift_refunds where id = _refund for update;
  if not found then raise exception 'REFUND_NOT_FOUND'; end if;
  if r.status = 'done' then raise exception 'REFUND_ALREADY_DONE'; end if;
  if _status = 'done' and coalesce(trim(_tx_ref),'') = '' then raise exception 'TX_REF_REQUIRED'; end if;
  update public.gift_refunds set status = _status, handled_by = auth.uid(), note = coalesce(_note, note),
    proof_url = coalesce(nullif(_proof_url,''), proof_url),
    transaction_reference = case when _status = 'done' then _tx_ref else transaction_reference end,
    processed_at = case when _status = 'done' then now() else processed_at end
    where id = _refund;
  perform set_config('gift.status_note', '', true);
  if _status = 'processing' then update public.gift_orders set status = 'refund_pending' where id = r.order_id and status = 'refused'; end if;
  if _status = 'done' then update public.gift_orders set status = 'refunded' where id = r.order_id and status in ('refused','refund_pending'); end if;
  perform public.gift_audit('refund.' || _status,'refund',_refund,to_jsonb(r.status),jsonb_build_object('status',_status,'tx',_tx_ref,'proof',_proof_url),_note);
  return jsonb_build_object('status', _status);
end $$;

create or replace function public.gift_admin_send_message(_order uuid, _body text)
returns uuid language plpgsql security definer set search_path = public as $$
declare o record; mid uuid;
begin
  if not public.gift_can('messages') then raise exception 'FORBIDDEN'; end if;
  if length(trim(coalesce(_body,''))) < 2 or length(_body) > 2000 then raise exception 'INVALID_MESSAGE'; end if;
  select * into o from public.gift_orders where id = _order;
  if not found then raise exception 'ORDER_NOT_FOUND'; end if;
  if exists (select 1 from public.gift_official_messages where order_id = _order and body = trim(_body) and created_at > now() - interval '2 minutes') then
    raise exception 'DUPLICATE_MESSAGE';
  end if;
  insert into public.gift_official_messages (order_id, body, created_by) values (_order, trim(_body), auth.uid()) returning id into mid;
  insert into public.gift_notifications (user_id, order_id, title, body) values (o.user_id, o.id, 'Message de GuiLove Team', 'Commande ' || o.reference || ' : ' || trim(_body));
  perform public.gift_audit('message.send','order',_order,null,to_jsonb(trim(_body)),null);
  return mid;
end $$;

create or replace function public.gift_admin_adjust_stock(_product uuid, _kind text, _qty int, _reason text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare p record; newphys int; delta int;
begin
  if not public.gift_can('stock') then raise exception 'FORBIDDEN'; end if;
  if coalesce(trim(_reason),'') = '' then raise exception 'REASON_REQUIRED'; end if;
  if _qty is null or _qty < 0 then raise exception 'INVALID_QUANTITY'; end if;
  select * into p from public.gift_products where id = _product for update;
  if not found then raise exception 'PRODUCT_NOT_FOUND'; end if;
  newphys := case _kind when 'restock' then p.stock_physical + _qty when 'removal' then p.stock_physical - _qty when 'correction' then _qty else null end;
  if newphys is null then raise exception 'INVALID_KIND'; end if;
  if newphys < p.stock_reserved then raise exception 'BELOW_RESERVED'; end if;
  delta := newphys - p.stock_physical;
  perform set_config('gift.stock_rpc', '1', true);
  update public.gift_products set stock_physical = newphys where id = _product;
  perform set_config('gift.stock_rpc', '', true);
  insert into public.gift_stock_movements (product_id, kind, quantity, note, created_by) values (_product, _kind, delta, trim(_reason), auth.uid());
  perform public.gift_audit('stock.' || _kind,'product',_product,to_jsonb(p.stock_physical),to_jsonb(newphys),_reason);
  return jsonb_build_object('stock_physical', newphys);
end $$;

create or replace function public.gift_admin_set_setting(_key text, _value jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare old jsonb;
begin
  if not public.gift_can('settings') then raise exception 'FORBIDDEN'; end if;
  if _key not in ('delivery_fees','min_lead_hours','refund_hours','zones','whatsapp','status_texts','checkout_reservation_minutes','delivery_slots') then raise exception 'UNKNOWN_SETTING'; end if;
  if _key in ('min_lead_hours','refund_hours','checkout_reservation_minutes') and (jsonb_typeof(_value) <> 'number' or (_value)::text::int < 1) then raise exception 'INVALID_VALUE'; end if;
  if _key = 'delivery_fees' and ((_value->>'simple')::int < 0 or (_value->>'romantic')::int < 0) then raise exception 'INVALID_VALUE'; end if;
  select value into old from public.gift_settings where key = _key;
  insert into public.gift_settings (key, value, updated_at) values (_key, _value, now())
    on conflict (key) do update set value = excluded.value, updated_at = now();
  perform public.gift_audit('setting.update','setting',null,old,_value,_key);
end $$;

create or replace function public.gift_admin_list_staff()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(),'admin') then raise exception 'FORBIDDEN'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('user_id', u.id, 'email', u.email,
      'super', public.has_role(u.id,'admin'),
      'perms', coalesce((select jsonb_agg(permission) from public.gift_admin_permissions where user_id = u.id),'[]'::jsonb)) order by u.email)
    from auth.users u where public.has_role(u.id,'admin') or exists (select 1 from public.gift_admin_permissions where user_id = u.id)), '[]'::jsonb);
end $$;

create or replace function public.gift_admin_set_staff(_email text, _perms text[])
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid; old jsonb;
begin
  if not public.has_role(auth.uid(),'admin') then raise exception 'FORBIDDEN'; end if;
  select id into uid from auth.users where lower(email) = lower(trim(_email));
  if uid is null then raise exception 'USER_NOT_FOUND'; end if;
  if public.has_role(uid,'admin') then raise exception 'SUPER_ADMIN_LOCKED'; end if;
  select coalesce(jsonb_agg(permission),'[]') into old from public.gift_admin_permissions where user_id = uid;
  delete from public.gift_admin_permissions where user_id = uid;
  insert into public.gift_admin_permissions (user_id, permission) select uid, x from unnest(coalesce(_perms,'{}')) x;
  perform public.gift_audit('staff.permissions','user',uid,old,to_jsonb(coalesce(_perms,'{}')),_email);
  return jsonb_build_object('user_id', uid);
end $$;

create or replace function public.gift_admin_customer(_order uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.gift_can('orders') or public.gift_can('refunds') or public.gift_can('deliveries')) then raise exception 'FORBIDDEN'; end if;
  return (select jsonb_build_object('email', u.email, 'name', p.full_name)
    from public.gift_orders o join auth.users u on u.id = o.user_id left join public.profiles p on p.id = o.user_id where o.id = _order);
end $$;

create or replace function public.gift_admin_stats(_from date, _to date)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare today date := (now() at time zone 'Africa/Conakry')::date; res jsonb;
begin
  if not (public.gift_can('reports') or public.gift_can('orders')) then raise exception 'FORBIDDEN'; end if;
  with paid as (
    select o.* from public.gift_orders o where o.paid_at is not null
      and (o.paid_at at time zone 'Africa/Conakry')::date between _from and _to
  ), hist as (
    select h.order_id, h.status from public.gift_order_status_history h join paid on paid.id = h.order_id
  )
  select jsonb_build_object(
    'today_orders', (select count(*) from public.gift_orders where paid_at is not null and (paid_at at time zone 'Africa/Conakry')::date = today),
    'by_status', (select coalesce(jsonb_object_agg(status, n),'{}') from (select status, count(*) n from public.gift_orders where paid_at is not null group by status) s),
    'refunds_pending', (select count(*) from public.gift_refunds where status <> 'done'),
    'refunds_overdue', (select count(*) from public.gift_refunds where status <> 'done' and due_at < now()),
    'out_of_stock', (select count(*) from public.gift_products where status = 'published' and stock_physical - stock_reserved <= 0),
    'low_stock', (select count(*) from public.gift_products where status = 'published' and stock_physical - stock_reserved > 0 and stock_physical - stock_reserved <= low_stock_threshold),
    'deliveries_today', (select count(*) from public.gift_deliveries d join public.gift_orders o on o.id = d.order_id where d.scheduled_date = today and o.paid_at is not null and o.status not in ('refused','refund_pending','refunded','cancelled')),
    'period', jsonb_build_object(
      'orders', (select count(*) from paid),
      'revenue', (select coalesce(sum(total_gnf),0) from paid where status not in ('refunded')),
      'avg_basket', (select coalesce(round(avg(total_gnf)),0) from paid),
      'simple', (select count(*) from paid where delivery_mode = 'simple'),
      'romantic', (select count(*) from paid where delivery_mode = 'romantic'),
      'accepted', (select count(distinct order_id) from hist where status = 'accepted'),
      'refused', (select count(distinct order_id) from hist where status = 'refused'),
      'refunds_amount', (select coalesce(sum(r.amount_gnf),0) from public.gift_refunds r join paid on paid.id = r.order_id),
      'daily', (select coalesce(jsonb_agg(jsonb_build_object('day', d, 'orders', n, 'revenue', rev) order by d),'[]') from
        (select (paid_at at time zone 'Africa/Conakry')::date d, count(*) n, sum(total_gnf) rev from paid group by 1) x),
      'top_products', (select coalesce(jsonb_agg(jsonb_build_object('name', product_name, 'qty', q) order by q desc),'[]') from
        (select i.product_name, sum(i.quantity) q from public.gift_order_items i join paid on paid.id = i.order_id group by 1 order by 2 desc limit 5) x),
      'top_categories', (select coalesce(jsonb_agg(jsonb_build_object('name', name, 'qty', q) order by q desc),'[]') from
        (select c.name, sum(i.quantity) q from public.gift_order_items i join paid on paid.id = i.order_id
          join public.gift_products p on p.id = i.product_id join public.gift_categories c on c.id = p.category_id group by 1 order by 2 desc limit 5) x)
    )) into res;
  return res;
end $$;

revoke execute on function public.gift_admin_set_status(uuid,gift_order_status,text), public.gift_admin_contact(uuid,text,text),
  public.gift_admin_save_private_info(uuid,text,text,text,text,text), public.gift_admin_update_delivery(uuid,text,text,date,gift_delivery_slot,boolean,text),
  public.gift_admin_delivery_failed(uuid,text), public.gift_admin_set_video(uuid,gift_video_status), public.gift_admin_refund(uuid,text,text,text,text),
  public.gift_admin_send_message(uuid,text), public.gift_admin_adjust_stock(uuid,text,int,text), public.gift_admin_set_setting(text,jsonb),
  public.gift_admin_list_staff(), public.gift_admin_set_staff(text,text[]), public.gift_admin_customer(uuid), public.gift_admin_stats(date,date)
  from public, anon;
