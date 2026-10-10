ALTER TABLE public.music_orders ADD COLUMN IF NOT EXISTS djomy_transaction_id text;
ALTER TABLE public.music_orders ADD COLUMN IF NOT EXISTS payer_phone text;
CREATE UNIQUE INDEX IF NOT EXISTS music_orders_djomy_tx_uidx ON public.music_orders(djomy_transaction_id) WHERE djomy_transaction_id IS NOT NULL;