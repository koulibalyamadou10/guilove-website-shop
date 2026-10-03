revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.gift_release_expired() from public, anon, authenticated;
grant execute on function public.gift_release_expired() to service_role;
revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated;