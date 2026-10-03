create or replace function public.gift_check_password(_user uuid, _password text)
returns boolean language sql stable security definer set search_path = public, auth, extensions as $$
  select exists (select 1 from auth.users where id = _user and encrypted_password is not null
    and encrypted_password = extensions.crypt(_password, encrypted_password))
$$;
revoke execute on function public.gift_check_password(uuid, text) from public, anon, authenticated;
grant execute on function public.gift_check_password(uuid, text) to service_role;