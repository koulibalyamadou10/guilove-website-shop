-- GuiLove Music: isolated tables (prefix music_), no link to gift_* tables.
CREATE TABLE public.music_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  generation_enabled boolean NOT NULL DEFAULT true,       -- emergency switch
  live_generation_enabled boolean NOT NULL DEFAULT false,  -- false = simulated, never calls fal.ai
  live_payment_enabled boolean NOT NULL DEFAULT false,     -- false = only server-side test payments
  daily_budget_usd numeric(10,2) NOT NULL DEFAULT 5.00 CHECK (daily_budget_usd >= 0 AND daily_budget_usd <= 5.00),
  cost_per_generation_usd numeric(10,4) NOT NULL DEFAULT 0.15,
  price_gnf integer NOT NULL DEFAULT 45000,
  model text NOT NULL DEFAULT 'fal-ai/minimax-music/v2.6',
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.music_settings (id) VALUES (true);

CREATE TABLE public.music_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference text NOT NULL UNIQUE,
  user_id uuid NOT NULL,
  occasion text NOT NULL,
  recipient_name text NOT NULL,
  style text NOT NULL,
  voice text NOT NULL,
  language text NOT NULL,
  lyrics text NOT NULL,
  price_gnf integer NOT NULL,
  is_test boolean NOT NULL DEFAULT true,
  payment_status text NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending','paid','failed','cancelled','refund_pending','refunded')),
  generation_status text NOT NULL DEFAULT 'awaiting_payment' CHECK (generation_status IN ('awaiting_payment','ready','generating','completed','completed_simulated','failed','blocked')),
  fal_request_id text,
  audio_path text,
  last_error text,
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX music_orders_user_idx ON public.music_orders(user_id, created_at DESC);

CREATE TABLE public.music_generations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.music_orders(id),
  attempt integer NOT NULL,
  mode text NOT NULL CHECK (mode IN ('simulated','live')),
  status text NOT NULL DEFAULT 'submitting' CHECK (status IN ('submitting','queued','in_progress','completed','failed')),
  fal_request_id text,
  cost_usd numeric(10,4) NOT NULL DEFAULT 0,
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  UNIQUE (order_id, attempt)
);

GRANT SELECT ON public.music_orders TO authenticated;
GRANT ALL ON public.music_orders TO service_role;
GRANT ALL ON public.music_generations TO service_role;
GRANT ALL ON public.music_settings TO service_role;

ALTER TABLE public.music_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.music_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.music_generations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "music orders: owner reads" ON public.music_orders FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE TRIGGER music_orders_touch BEFORE UPDATE ON public.music_orders FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Create order (client, as itself). Price comes only from settings.
CREATE OR REPLACE FUNCTION public.music_create_order(_occasion text, _name text, _style text, _voice text, _language text, _lyrics text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s public.music_settings; o public.music_orders; uid uuid := auth.uid();
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'AUTH_REQUIRED'; END IF;
  SELECT * INTO s FROM public.music_settings WHERE id;
  IF NOT s.generation_enabled THEN RAISE EXCEPTION 'MUSIC_DISABLED'; END IF;
  IF length(trim(coalesce(_name,''))) < 2 OR length(trim(coalesce(_lyrics,''))) < 20 OR length(_lyrics) > 3500 THEN RAISE EXCEPTION 'INVALID_INPUT'; END IF;
  -- one unpaid order at a time per user (prevents double orders)
  IF EXISTS (SELECT 1 FROM public.music_orders WHERE user_id = uid AND payment_status = 'pending' AND created_at > now() - interval '30 minutes') THEN
    SELECT * INTO o FROM public.music_orders WHERE user_id = uid AND payment_status = 'pending' ORDER BY created_at DESC LIMIT 1;
    RETURN jsonb_build_object('id', o.id, 'reference', o.reference, 'reused', true);
  END IF;
  INSERT INTO public.music_orders (reference, user_id, occasion, recipient_name, style, voice, language, lyrics, price_gnf, is_test)
  VALUES ('guilove_music_' || replace(gen_random_uuid()::text,'-','') || '_' || substr(md5(random()::text),1,6),
          uid, left(_occasion,60), left(trim(_name),80), left(_style,80), left(_voice,20), left(_language,10), _lyrics, s.price_gnf, NOT s.live_payment_enabled)
  RETURNING * INTO o;
  RETURN jsonb_build_object('id', o.id, 'reference', o.reference, 'reused', false);
END $$;
REVOKE ALL ON FUNCTION public.music_create_order(text,text,text,text,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.music_create_order(text,text,text,text,text,text) TO authenticated;

-- Settle payment (service role only; idempotent).
CREATE OR REPLACE FUNCTION public.music_settle_payment(_reference text, _success boolean, _amount_gnf integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE o public.music_orders;
BEGIN
  SELECT * INTO o FROM public.music_orders WHERE reference = _reference FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ORDER_NOT_FOUND'; END IF;
  IF o.payment_status <> 'pending' THEN RETURN jsonb_build_object('status', o.payment_status, 'idempotent', true); END IF;
  IF _success AND _amount_gnf = o.price_gnf THEN
    UPDATE public.music_orders SET payment_status='paid', paid_at=now(), generation_status='ready' WHERE id=o.id;
    RETURN jsonb_build_object('status','paid');
  END IF;
  UPDATE public.music_orders SET payment_status='failed', last_error = CASE WHEN _success THEN 'AMOUNT_MISMATCH' ELSE 'PAYMENT_FAILED' END WHERE id=o.id;
  RETURN jsonb_build_object('status','failed');
END $$;

-- Atomic claim: emergency switch + daily budget + single in-flight attempt.
CREATE OR REPLACE FUNCTION public.music_claim_generation(_order uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s public.music_settings; o public.music_orders; spent numeric; att int; g uuid; m text;
BEGIN
  SELECT * INTO s FROM public.music_settings WHERE id FOR UPDATE; -- serialises all claims (budget is atomic)
  SELECT * INTO o FROM public.music_orders WHERE id = _order FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ORDER_NOT_FOUND'; END IF;
  IF o.payment_status <> 'paid' THEN RETURN jsonb_build_object('claimed', false, 'reason', 'NOT_PAID'); END IF;
  IF o.generation_status <> 'ready' THEN RETURN jsonb_build_object('claimed', false, 'reason', 'ALREADY_' || upper(o.generation_status)); END IF;
  IF NOT s.generation_enabled THEN
    UPDATE public.music_orders SET generation_status='blocked', last_error='MUSIC_DISABLED' WHERE id=o.id;
    RETURN jsonb_build_object('claimed', false, 'reason', 'MUSIC_DISABLED');
  END IF;
  m := CASE WHEN s.live_generation_enabled AND NOT o.is_test THEN 'live' ELSE 'simulated' END;
  IF m = 'live' THEN
    SELECT coalesce(sum(cost_usd),0) INTO spent FROM public.music_generations
      WHERE mode='live' AND created_at >= date_trunc('day', now() AT TIME ZONE 'Africa/Conakry') AT TIME ZONE 'Africa/Conakry';
    IF spent + s.cost_per_generation_usd > s.daily_budget_usd THEN
      UPDATE public.music_orders SET generation_status='blocked', last_error='DAILY_BUDGET_REACHED' WHERE id=o.id;
      RETURN jsonb_build_object('claimed', false, 'reason', 'DAILY_BUDGET_REACHED');
    END IF;
  END IF;
  SELECT coalesce(max(attempt),0)+1 INTO att FROM public.music_generations WHERE order_id=o.id;
  INSERT INTO public.music_generations (order_id, attempt, mode, cost_usd)
    VALUES (o.id, att, m, CASE WHEN m='live' THEN s.cost_per_generation_usd ELSE 0 END) RETURNING id INTO g;
  UPDATE public.music_orders SET generation_status='generating', last_error=NULL WHERE id=o.id;
  RETURN jsonb_build_object('claimed', true, 'generation_id', g, 'mode', m, 'model', s.model);
END $$;

CREATE OR REPLACE FUNCTION public.music_record_request(_generation uuid, _request_id text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE oid uuid;
BEGIN
  UPDATE public.music_generations SET fal_request_id=_request_id, status='queued' WHERE id=_generation AND fal_request_id IS NULL RETURNING order_id INTO oid;
  IF oid IS NULL THEN RAISE EXCEPTION 'REQUEST_ALREADY_RECORDED'; END IF;
  UPDATE public.music_orders SET fal_request_id=_request_id WHERE id=oid;
END $$;

CREATE OR REPLACE FUNCTION public.music_finish_generation(_generation uuid, _success boolean, _audio_path text, _error text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE gr public.music_generations;
BEGIN
  SELECT * INTO gr FROM public.music_generations WHERE id=_generation FOR UPDATE;
  IF gr.status IN ('completed','failed') THEN RETURN; END IF;
  UPDATE public.music_generations SET status = CASE WHEN _success THEN 'completed' ELSE 'failed' END, error=_error, finished_at=now() WHERE id=_generation;
  UPDATE public.music_orders SET
    generation_status = CASE WHEN NOT _success THEN 'failed' WHEN gr.mode='simulated' THEN 'completed_simulated' ELSE 'completed' END,
    audio_path = _audio_path, last_error=_error WHERE id=gr.order_id;
END $$;

REVOKE ALL ON FUNCTION public.music_settle_payment(text,boolean,integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.music_claim_generation(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.music_record_request(uuid,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.music_finish_generation(uuid,boolean,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.music_settle_payment(text,boolean,integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.music_claim_generation(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.music_record_request(uuid,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.music_finish_generation(uuid,boolean,text,text) TO service_role;