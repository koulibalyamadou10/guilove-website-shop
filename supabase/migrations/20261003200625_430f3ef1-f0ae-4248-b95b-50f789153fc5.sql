create policy "refund proofs admin read" on storage.objects for select to authenticated using (bucket_id = 'refund-proofs' and public.gift_can('refunds'));
create policy "refund proofs admin insert" on storage.objects for insert to authenticated with check (bucket_id = 'refund-proofs' and public.gift_can('refunds'));
grant execute on function public.gift_my_access() to anon;