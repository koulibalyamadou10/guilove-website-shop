CREATE TABLE public.gift_guilove_identities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  guilove_user_id text NOT NULL UNIQUE,
  linked_at timestamptz NOT NULL DEFAULT now(),
  last_sso_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.gift_guilove_identities TO service_role;
ALTER TABLE public.gift_guilove_identities ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.gift_sso_pending (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash text NOT NULL UNIQUE,
  guilove_user_id text NOT NULL,
  first_name text,
  last_name text,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.gift_sso_pending TO service_role;
ALTER TABLE public.gift_sso_pending ENABLE ROW LEVEL SECURITY;