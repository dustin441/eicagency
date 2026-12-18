-- BARBRI Meta only. Idempotent, no source ad mutations, no browser/anon access.
BEGIN;
DO $$
DECLARE brand text;
BEGIN
  IF to_regclass('public.durodyne_google') IS NULL OR to_regclass('public.profiles') IS NULL THEN
    RAISE EXCEPTION 'EIC database identity markers missing';
  END IF;
  FOREACH brand IN ARRAY ARRAY['barreview','pe','cls','powerscore','adaptibar'] LOOP
    EXECUTE format('CREATE TABLE IF NOT EXISTS public.barbri_%I_meta (
      date date NOT NULL, campaign_id text NOT NULL, campaign_name text NOT NULL,
      account_id text NOT NULL, currency text NOT NULL, timezone text NOT NULL,
      spend numeric NOT NULL DEFAULT 0, impressions bigint NOT NULL DEFAULT 0,
      clicks bigint NOT NULL DEFAULT 0, purchases numeric, purchase_value numeric,
      leads numeric, checkouts numeric, conversion_value numeric, conversions numeric,
      product text, updated_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY(campaign_id,date))', brand);
    EXECUTE format('ALTER TABLE public.barbri_%I_meta ENABLE ROW LEVEL SECURITY',brand);
    EXECUTE format('REVOKE ALL ON TABLE public.barbri_%I_meta FROM anon, authenticated',brand);
    EXECUTE format('GRANT ALL ON TABLE public.barbri_%I_meta TO service_role',brand);
  END LOOP;
END $$;
NOTIFY pgrst, 'reload schema';
COMMIT;
SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_name ~ '^barbri_(barreview|pe|cls|powerscore|adaptibar)_meta$' ORDER BY table_name;
