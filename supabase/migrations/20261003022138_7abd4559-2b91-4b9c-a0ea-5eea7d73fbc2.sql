alter table public.gift_refunds add column transaction_reference text, add column proof_url text;

create or replace function public.gift_status_message(_s gift_order_status)
returns text language sql immutable set search_path = public as $$
  select case _s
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
    else null end
$$;

create or replace function public.gift_status_title(_s gift_order_status)
returns text language sql immutable set search_path = public as $$
  select case _s
    when 'received' then 'Cadeau lancé 🎁' when 'contacting' then 'Prise de contact' when 'awaiting_response' then 'En attente de réponse'
    when 'accepted' then 'Cadeau accepté 💖' when 'refused' then 'Cadeau refusé' when 'refund_pending' then 'Remboursement en cours'
    when 'refunded' then 'Remboursement effectué' when 'preparing' then 'En préparation' when 'out_for_delivery' then 'En livraison'
    when 'unreachable' then 'Destinataire injoignable' when 'postponed' then 'Livraison reportée' when 'delivered' then 'Cadeau livré 🎁'
    when 'video_done' then 'Vidéo réalisée' when 'video_sent' then 'Vidéo envoyée' when 'cancelled' then 'Commande annulée' else null end
$$;

-- Single place: every status change => history + official message + My Gifts notification (+ refund on refusal)
create or replace function public.gift_on_order_status_change()
returns trigger language plpgsql security definer set search_path = public as $$
declare msg text := public.gift_status_message(new.status); note text := nullif(current_setting('gift.status_note', true), '');
  pay record;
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
      insert into public.gift_refunds (order_id, payment_id, amount_gnf, destination_phone, transaction_reference)
        values (new.id, pay.id, pay.amount_gnf, pay.payer_phone, pay.djomy_transaction_id);
    end if;
  end if;
  return new;
end $$;
revoke execute on function public.gift_on_order_status_change() from public, anon, authenticated;
create trigger gift_orders_status_change after update of status on public.gift_orders
  for each row execute function public.gift_on_order_status_change();

-- Settlement: remove manual history/message/notification (the trigger does it)
create or replace function public.gift_settle_payment(_payment_reference text, _success boolean, _amount_gnf integer, _currency text, _transaction_id text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare pay record; ord record;
begin
  select * into pay from public.gift_payments where reference = _payment_reference for update;
  if not found then raise exception 'PAYMENT_NOT_FOUND'; end if;
  if pay.status in ('success','failed','timeout','cancelled') then
    return jsonb_build_object('status', pay.status::text, 'order_id', pay.order_id, 'already_final', true);
  end if;
  select * into ord from public.gift_orders where id = pay.order_id for update;
  if ord.status <> 'awaiting_payment' then raise exception 'ORDER_NOT_AWAITING_PAYMENT'; end if;
  if not _success then
    return public.gift_fail_payment(_payment_reference, 'failed', 'Paiement non effectué');
  end if;
  if _amount_gnf <> pay.amount_gnf or _currency <> pay.currency then raise exception 'AMOUNT_MISMATCH'; end if;
  update public.gift_products p set stock_physical = p.stock_physical - i.quantity, stock_reserved = p.stock_reserved - i.quantity
    from public.gift_order_items i where i.order_id = ord.id and p.id = i.product_id;
  insert into public.gift_stock_movements (product_id, order_id, kind, quantity) select product_id, ord.id, 'sale', quantity from public.gift_order_items where order_id = ord.id;
  update public.gift_payments set status = 'success', djomy_transaction_id = _transaction_id,
    history = history || jsonb_build_array(jsonb_build_object('at', now(), 'status', 'success')) where id = pay.id;
  insert into public.gift_order_status_history (order_id, status, note) values (ord.id, 'paid', 'Paiement confirmé');
  update public.gift_orders set status = 'received', paid_at = now(), reservation_expires_at = null where id = ord.id;
  return jsonb_build_object('status','success','order_id',ord.id);
end $$;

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
  perform set_config('gift.status_note', coalesce(_note, 'Paiement non effectué'), true);
  update public.gift_orders set status = 'payment_failed', reservation_expires_at = null where id = ord.id;
  perform set_config('gift.status_note', '', true);
  return jsonb_build_object('status', _status::text, 'order_id', ord.id);
end $$;

create or replace function public.gift_release_expired()
returns integer language plpgsql security definer set search_path = public as $$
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
    update public.gift_payments set status = 'timeout', history = history || jsonb_build_array(jsonb_build_object('at', now(), 'status', 'timeout')) where order_id = r.id and status = 'initiated';
    perform set_config('gift.status_note', 'Délai de paiement dépassé', true);
    update public.gift_orders set status = 'payment_failed', reservation_expires_at = null where id = r.id;
    perform set_config('gift.status_note', '', true);
    n := n + 1;
  end loop;
  return n;
end $$;

revoke execute on function public.gift_settle_payment(text, boolean, integer, text, text) from public, anon, authenticated;
revoke execute on function public.gift_fail_payment(text, gift_payment_status, text) from public, anon, authenticated;
revoke execute on function public.gift_release_expired() from public, anon, authenticated;

-- Notifications: users may only flip read_at
drop policy "notif own update" on public.gift_notifications;
revoke update on public.gift_notifications from authenticated;
grant update (read_at) on public.gift_notifications to authenticated;
create policy "notif own update" on public.gift_notifications for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create index if not exists gift_notifications_user_unread_idx on public.gift_notifications (user_id, created_at desc) where read_at is null;
create index if not exists gift_orders_user_idx on public.gift_orders (user_id, created_at desc);
create index if not exists gift_history_order_idx on public.gift_order_status_history (order_id, created_at);
create index if not exists gift_messages_order_idx on public.gift_official_messages (order_id, created_at);

alter publication supabase_realtime add table public.gift_notifications;