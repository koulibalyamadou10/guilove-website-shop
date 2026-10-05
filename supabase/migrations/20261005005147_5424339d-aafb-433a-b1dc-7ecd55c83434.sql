ALTER TABLE public.gift_orders ALTER COLUMN message DROP NOT NULL;
DO $$
DECLARE def text;
BEGIN
  SELECT pg_get_functiondef('public.gift_create_order'::regproc) INTO def;
  IF position('if length(trim(coalesce(_message,''''))) < 1 or length(_message) > 1000 then raise exception ''INVALID_MESSAGE''; end if;' in def) = 0 THEN
    RAISE EXCEPTION 'message check not found';
  END IF;
  def := replace(def, 'if length(trim(coalesce(_message,''''))) < 1 or length(_message) > 1000 then raise exception ''INVALID_MESSAGE''; end if;',
    'if length(coalesce(_message,'''')) > 1000 then raise exception ''INVALID_MESSAGE''; end if;');
  def := replace(def, 'trim(_message), _identity_mode', 'nullif(trim(_message), ''''), _identity_mode');
  def := replace(def, '''^\+?[0-9 ]{8,16}$''', '''^\+[1-9][0-9]{6,14}$''');
  EXECUTE def;
END $$;