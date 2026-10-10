ALTER TABLE public.music_orders ALTER COLUMN user_id DROP NOT NULL;
ALTER TABLE public.music_orders
  ADD COLUMN IF NOT EXISTS customer_email text,
  ADD COLUMN IF NOT EXISTS access_token_hash text,
  ADD COLUMN IF NOT EXISTS access_expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS access_revoked_at timestamptz,
  ADD COLUMN IF NOT EXISTS email_status text NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS email_sent_at timestamptz,
  ADD COLUMN IF NOT EXISTS email_error text,
  ADD COLUMN IF NOT EXISTS email_attempts integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS email_claimed_at timestamptz;
CREATE UNIQUE INDEX IF NOT EXISTS music_orders_access_token_hash_key ON public.music_orders(access_token_hash) WHERE access_token_hash IS NOT NULL;
CREATE INDEX IF NOT EXISTS music_orders_customer_email_idx ON public.music_orders(lower(customer_email));

-- Service-role only: creates an order for a guest (_user NULL) or a signed-in user. Token is hashed by the caller.
CREATE OR REPLACE FUNCTION public.music_create_order_v2(_user uuid, _email text, _token_hash text,
  _occasion text, _name text, _style text, _voice text, _language text, _lyrics text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s public.music_settings; o public.music_orders; em text := lower(trim(coalesce(_email,'')));
BEGIN
  SELECT * INTO s FROM public.music_settings WHERE id;
  IF NOT s.generation_enabled THEN RAISE EXCEPTION 'MUSIC_DISABLED'; END IF;
  IF em !~ '^[^@\s]+@[^@\s]+\.[a-z]{2,}$' OR length(em) > 254 THEN RAISE EXCEPTION 'INVALID_EMAIL'; END IF;
  IF length(coalesce(_token_hash,'')) <> 64 THEN RAISE EXCEPTION 'INVALID_TOKEN'; END IF;
  IF length(trim(coalesce(_name,''))) < 2 OR length(trim(coalesce(_lyrics,''))) < 20 OR length(_lyrics) > 3500 THEN RAISE EXCEPTION 'INVALID_INPUT'; END IF;
  -- anti double order: reuse a recent unpaid order of the same user/e-mail without a payment started
  SELECT * INTO o FROM public.music_orders
   WHERE payment_status='pending' AND djomy_transaction_id IS NULL AND created_at > now() - interval '30 minutes'
     AND ((_user IS NOT NULL AND user_id=_user) OR (_user IS NULL AND user_id IS NULL AND lower(customer_email)=em))
   ORDER BY created_at DESC LIMIT 1 FOR UPDATE;
  IF FOUND THEN
    UPDATE public.music_orders SET occasion=left(_occasion,60), recipient_name=left(trim(_name),80), style=left(_style,80),
      voice=left(_voice,20), language=left(_language,10), lyrics=_lyrics, customer_email=em,
      access_token_hash=_token_hash, access_expires_at=now()+interval '90 days' WHERE id=o.id;
    RETURN jsonb_build_object('id', o.id, 'reference', o.reference, 'reused', true);
  END IF;
  INSERT INTO public.music_orders (reference, user_id, customer_email, access_token_hash, access_expires_at,
    occasion, recipient_name, style, voice, language, lyrics, price_gnf, is_test)
  VALUES ('guilove_music_' || replace(gen_random_uuid()::text,'-','') || '_' || substr(md5(random()::text),1,6),
    _user, em, _token_hash, now()+interval '90 days', left(_occasion,60), left(trim(_name),80), left(_style,80),
    left(_voice,20), left(_language,10), _lyrics, s.price_gnf, NOT s.live_payment_enabled)
  RETURNING * INTO o;
  RETURN jsonb_build_object('id', o.id, 'reference', o.reference, 'reused', false);
END $$;
REVOKE ALL ON FUNCTION public.music_create_order_v2(uuid,text,text,text,text,text,text,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.music_create_order_v2(uuid,text,text,text,text,text,text,text,text) TO service_role;
COMMENT ON FUNCTION public.music_create_order(text,text,text,text,text,text) IS 'DEPRECATED: replaced by music_create_order_v2 (guest checkout)';