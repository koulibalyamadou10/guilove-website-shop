CREATE SEQUENCE public.gift_support_seq START 1;

CREATE TABLE public.gift_support_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference text NOT NULL UNIQUE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  order_id uuid NOT NULL REFERENCES public.gift_orders(id) ON DELETE CASCADE,
  full_name text NOT NULL,
  email text NOT NULL,
  whatsapp text NOT NULL,
  reason text NOT NULL,
  description text NOT NULL,
  attachment_path text,
  status text NOT NULL DEFAULT 'new',
  assigned_to uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.gift_support_requests(order_id, created_at DESC);
CREATE INDEX ON public.gift_support_requests(status, created_at DESC);

GRANT SELECT ON public.gift_support_requests TO authenticated;
GRANT ALL ON public.gift_support_requests TO service_role;
ALTER TABLE public.gift_support_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own or staff read support" ON public.gift_support_requests FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.gift_can('orders'));

CREATE OR REPLACE FUNCTION public.gift_create_support_request(
  _order_reference text, _full_name text, _email text, _whatsapp text,
  _reason text, _description text, _attachment_path text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _o gift_orders; _ref text; _id uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Non connecté'; END IF;
  SELECT * INTO _o FROM gift_orders WHERE reference = _order_reference AND user_id = auth.uid();
  IF NOT FOUND THEN RAISE EXCEPTION 'Commande introuvable'; END IF;
  IF length(trim(coalesce(_full_name,''))) NOT BETWEEN 2 AND 120 THEN RAISE EXCEPTION 'Nom invalide'; END IF;
  IF trim(coalesce(_email,'')) !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' OR length(_email) > 255 THEN RAISE EXCEPTION 'E-mail invalide'; END IF;
  IF regexp_replace(coalesce(_whatsapp,''), '\D', '', 'g') !~ '^\d{8,15}$' THEN RAISE EXCEPTION 'Numéro WhatsApp invalide'; END IF;
  IF _reason NOT IN ('Suivi de commande','Livraison','Destinataire injoignable','Modification liée à la livraison','Paiement','Remboursement','Problème avec un article','Vidéo souvenir','Autre') THEN RAISE EXCEPTION 'Motif invalide'; END IF;
  IF length(trim(coalesce(_description,''))) NOT BETWEEN 5 AND 2000 THEN RAISE EXCEPTION 'Description invalide'; END IF;
  IF _attachment_path IS NOT NULL AND split_part(_attachment_path, '/', 1) <> auth.uid()::text THEN RAISE EXCEPTION 'Pièce jointe invalide'; END IF;
  _ref := 'SUP-' || lpad(nextval('gift_support_seq')::text, 6, '0');
  INSERT INTO gift_support_requests(reference, user_id, order_id, full_name, email, whatsapp, reason, description, attachment_path)
  VALUES (_ref, auth.uid(), _o.id, trim(_full_name), trim(_email), trim(_whatsapp), _reason, trim(_description), _attachment_path)
  RETURNING id INTO _id;
  RETURN jsonb_build_object('id', _id, 'reference', _ref);
END $$;
REVOKE ALL ON FUNCTION public.gift_create_support_request(text,text,text,text,text,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.gift_create_support_request(text,text,text,text,text,text,text) TO authenticated;

CREATE POLICY "support upload own" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'support-attachments' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "support read own or staff" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'support-attachments' AND ((storage.foldername(name))[1] = auth.uid()::text OR public.gift_can('orders')));