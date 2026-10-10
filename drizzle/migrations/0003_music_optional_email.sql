CREATE OR REPLACE FUNCTION public.music_create_order_v2(_user uuid, _email text, _token_hash text, _occasion text, _name text, _style text, _voice text, _language text, _lyrics text)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE s public.music_settings; o public.music_orders; em text := nullif(lower(trim(coalesce(_email,''))), '');
BEGIN
  SELECT * INTO s FROM public.music_settings WHERE id;
  IF NOT s.generation_enabled THEN RAISE EXCEPTION 'MUSIC_DISABLED'; END IF;
  IF em IS NOT NULL AND (em !~ '^[^@\s]+@[^@\s]+\.[a-z]{2,}$' OR length(em) > 254) THEN RAISE EXCEPTION 'INVALID_EMAIL'; END IF;
  IF length(coalesce(_token_hash,'')) <> 64 THEN RAISE EXCEPTION 'INVALID_TOKEN'; END IF;
  IF length(trim(coalesce(_name,''))) < 2 OR length(trim(coalesce(_lyrics,''))) < 20 OR length(_lyrics) > 3500 THEN RAISE EXCEPTION 'INVALID_INPUT'; END IF;
  -- anti double order: reuse only when an identity exists (account or e-mail); guests without e-mail always get a fresh order
  IF _user IS NOT NULL OR em IS NOT NULL THEN
    SELECT * INTO o FROM public.music_orders
     WHERE payment_status='pending' AND djomy_transaction_id IS NULL AND created_at > now() - interval '30 minutes'
       AND ((_user IS NOT NULL AND user_id=_user) OR (_user IS NULL AND user_id IS NULL AND lower(customer_email)=em))
     ORDER BY created_at DESC LIMIT 1 FOR UPDATE;
    IF FOUND THEN
      UPDATE public.music_orders SET occasion=left(_occasion,60), recipient_name=left(trim(_name),80), style=left(_style,80),
        voice=left(_voice,20), language=left(_language,10), lyrics=_lyrics, customer_email=em,
        email_status = CASE WHEN em IS NULL THEN 'skipped' ELSE 'pending' END,
        access_token_hash=_token_hash, access_expires_at=now()+interval '90 days' WHERE id=o.id;
      RETURN jsonb_build_object('id', o.id, 'reference', o.reference, 'reused', true);
    END IF;
  END IF;
  INSERT INTO public.music_orders (reference, user_id, customer_email, email_status, access_token_hash, access_expires_at,
    occasion, recipient_name, style, voice, language, lyrics, price_gnf, is_test)
  VALUES ('guilove_music_' || replace(gen_random_uuid()::text,'-','') || '_' || substr(md5(random()::text),1,6),
    _user, em, CASE WHEN em IS NULL THEN 'skipped' ELSE 'pending' END, _token_hash, now()+interval '90 days', left(_occasion,60), left(trim(_name),80), left(_style,80),
    left(_voice,20), left(_language,10), _lyrics, s.price_gnf, NOT s.live_payment_enabled)
  RETURNING * INTO o;
  RETURN jsonb_build_object('id', o.id, 'reference', o.reference, 'reused', false);
END $function$;