-- Operational evidence for Google collector executions; contains no credentials.
BEGIN;
CREATE TABLE IF NOT EXISTS public.barbri_google_sync_runs (
 execution_id text NOT NULL,
 brand text NOT NULL,
 period_start date NOT NULL,
 period_end date NOT NULL,
 rows_upserted bigint NOT NULL,
 stale_rows_removed bigint NOT NULL,
 completed_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(execution_id,brand)
);
ALTER TABLE public.barbri_google_sync_runs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.barbri_google_sync_runs FROM anon, authenticated;
GRANT ALL ON public.barbri_google_sync_runs TO service_role;
COMMIT;
