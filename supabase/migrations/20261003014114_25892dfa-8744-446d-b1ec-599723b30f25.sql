drop policy "products public read" on public.gift_products;
create policy "products anon read" on public.gift_products for select to anon using (status = 'published');
create policy "products auth read" on public.gift_products for select to authenticated using (status = 'published' or public.has_role(auth.uid(),'admin'));