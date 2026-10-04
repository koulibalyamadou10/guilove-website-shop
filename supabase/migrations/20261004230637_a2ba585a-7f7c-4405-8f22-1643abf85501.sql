DO $$
DECLARE def text;
BEGIN
  SELECT pg_get_functiondef('public.gift_create_order'::regproc) INTO def;
  IF position('pref := ''guilove_gift_'' || replace(gen_random_uuid()::text,''-'','''');' in def) = 0 THEN
    RAISE EXCEPTION 'pref line not found';
  END IF;
  def := replace(def, 'pref := ''guilove_gift_'' || replace(gen_random_uuid()::text,''-'','''');', '');
  def := replace(def, 'returning id into oid;',
    'returning id into oid;
  pref := ''guilove_gift_'' || replace(oid::text,''-'','''') || ''_'' || substr(md5(gen_random_uuid()::text),1,10);');
  EXECUTE def;
END $$;

CREATE TABLE public.gift_payment_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id text NOT NULL UNIQUE,
  event_type text,
  merchant_reference text,
  transaction_id text,
  handled text NOT NULL,
  payload jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.gift_payment_events TO service_role;
ALTER TABLE public.gift_payment_events ENABLE ROW LEVEL SECURITY;