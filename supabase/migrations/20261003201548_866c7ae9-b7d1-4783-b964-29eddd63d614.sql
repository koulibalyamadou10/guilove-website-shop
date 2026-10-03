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
  if _outcome = 'refused' then
    perform set_config('gift.status_note', '', true);
    update public.gift_orders set status = 'refused' where id = _order and status not in ('awaiting_payment','payment_failed','cancelled','refunded','refused','refund_pending');
    perform set_config('gift.refund_reason', trim(_reason), true);
    -- trigger already ran above without reason only if refund missing; set reason explicitly
    update public.gift_refunds set reason = trim(_reason) where order_id = _order and status <> 'done';
    perform public.gift_audit('order.status','order',_order,null,to_jsonb('refused'::text),_reason);
    return jsonb_build_object('status','refused');
  end if;
  return public.gift_admin_set_status(_order, st, null);
end $$;
revoke execute on function public.gift_admin_contact(uuid,text,text) from public, anon;
grant execute on function public.gift_admin_contact(uuid,text,text) to authenticated;