revoke execute on function public.gift_products_guard(), public.gift_products_audit(), public.gift_categories_audit(),
  public.gift_on_order_status_change(), public.handle_new_user(), public.gift_setting(text), public.gift_status_message(gift_order_status)
  from public, anon, authenticated;
revoke execute on function public.gift_can(text), public.gift_is_staff(), public.gift_my_access() from public, anon;
grant execute on function public.gift_can(text), public.gift_is_staff(), public.gift_my_access() to authenticated;
grant execute on function public.gift_admin_set_status(uuid,gift_order_status,text), public.gift_admin_contact(uuid,text,text),
  public.gift_admin_save_private_info(uuid,text,text,text,text,text), public.gift_admin_update_delivery(uuid,text,text,date,gift_delivery_slot,boolean,text),
  public.gift_admin_delivery_failed(uuid,text), public.gift_admin_set_video(uuid,gift_video_status), public.gift_admin_refund(uuid,text,text,text,text),
  public.gift_admin_send_message(uuid,text), public.gift_admin_adjust_stock(uuid,text,int,text), public.gift_admin_set_setting(text,jsonb),
  public.gift_admin_list_staff(), public.gift_admin_set_staff(text,text[]), public.gift_admin_customer(uuid), public.gift_admin_stats(date,date)
  to authenticated;