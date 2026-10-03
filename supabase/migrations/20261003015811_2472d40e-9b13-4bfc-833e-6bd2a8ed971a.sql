alter table public.gift_categories add column is_active boolean not null default true;
alter table public.gift_products add column low_stock_threshold integer not null default 2 check (low_stock_threshold >= 0);

drop policy "categories public read" on public.gift_categories;
create policy "categories anon read" on public.gift_categories for select to anon using (is_active);
create policy "categories auth read" on public.gift_categories for select to authenticated using (is_active or public.has_role(auth.uid(),'admin'));

-- Server-side cart check (invoker: respects RLS, only published products visible)
create or replace function public.gift_check_cart(_items jsonb)
returns jsonb language plpgsql stable security invoker set search_path = public as $$
declare total int; res jsonb;
begin
  if jsonb_typeof(_items) <> 'array' then raise exception 'INVALID_CART'; end if;
  select coalesce(sum((x->>'quantity')::int),0) into total from jsonb_array_elements(_items) x;
  select coalesce(jsonb_agg(jsonb_build_object(
      'product_id', x->>'product_id',
      'requested', (x->>'quantity')::int,
      'available', coalesce(p.stock_physical - p.stock_reserved, 0),
      'price_gnf', p.price_gnf,
      'ok', p.id is not null and p.status = 'published' and (p.stock_physical - p.stock_reserved) >= (x->>'quantity')::int
    )), '[]'::jsonb) into res
  from jsonb_array_elements(_items) x
  left join public.gift_products p on p.id = (x->>'product_id')::uuid;
  return jsonb_build_object('total_quantity', total, 'max_ok', total between 1 and 5,
    'ok', total between 1 and 5 and not exists (select 1 from jsonb_array_elements(res) r where not (r->>'ok')::boolean),
    'items', res);
end $$;
grant execute on function public.gift_check_cart(jsonb) to anon, authenticated;