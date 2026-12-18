-- Verified LinkedIn accounts only. No Reddit scaffolding without authorization.
BEGIN;
DO $$
DECLARE brand text;
BEGIN
 IF to_regclass('public.durodyne_google') IS NULL OR to_regclass('public.profiles') IS NULL THEN RAISE EXCEPTION 'EIC database identity markers missing'; END IF;
 FOREACH brand IN ARRAY ARRAY['barreview','pe','cls'] LOOP
  EXECUTE format('CREATE TABLE IF NOT EXISTS public.barbri_%s_linkedin (
   date date NOT NULL, campaign_id text NOT NULL, campaign_name text NOT NULL,
   account_id text NOT NULL, currency text NOT NULL, timezone text NOT NULL,
   spend numeric NOT NULL, impressions bigint NOT NULL, clicks bigint NOT NULL,
   purchases numeric, purchase_value numeric, leads numeric, checkouts numeric,
   conversion_value numeric, conversions numeric, product text,
   updated_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(campaign_id,date))',brand);
  EXECUTE format('ALTER TABLE public.barbri_%s_linkedin ENABLE ROW LEVEL SECURITY',brand);
  EXECUTE format('REVOKE ALL ON public.barbri_%s_linkedin FROM PUBLIC, anon, authenticated',brand);
  EXECUTE format('GRANT ALL ON public.barbri_%s_linkedin TO service_role',brand);
 END LOOP;
END $$;
CREATE OR REPLACE FUNCTION public.barbri_optional_replace_linkedin(payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE brand text:=payload->>'brand'; account text; target text; start_day date:=(payload->>'start')::date; end_day date:=(payload->>'end')::date; rows jsonb:=payload->'rows'; result jsonb;
BEGIN
 account:=CASE brand WHEN 'barreview' THEN '515630511' WHEN 'pe' THEN '511378312' WHEN 'cls' THEN '506550385' END;
 IF account IS NULL OR jsonb_typeof(rows)<>'array' OR start_day IS NULL OR end_day IS NULL OR end_day-start_day<>89 THEN RAISE EXCEPTION 'Invalid exact account/window'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(rows) r WHERE r->>'account_id' IS DISTINCT FROM account OR r->>'currency' IS DISTINCT FROM 'USD' OR r->>'timezone' IS DISTINCT FROM 'UTC' OR (r->>'date')::date NOT BETWEEN start_day AND end_day OR r->>'campaign_id' IS NULL) THEN RAISE EXCEPTION 'Source account/window mismatch'; END IF;
 target:='barbri_'||brand||'_linkedin';
 -- Transactional full-window replace only after complete source validation, including valid empty responses.
 EXECUTE format('DELETE FROM public.%I WHERE account_id=$1 AND date BETWEEN $2 AND $3',target) USING account,start_day,end_day;
 EXECUTE format('INSERT INTO public.%I SELECT * FROM jsonb_populate_recordset(NULL::public.%I,$1)',target,target) USING rows;
 EXECUTE format('SELECT jsonb_build_object(''rows'',count(*),''spend'',coalesce(sum(spend),0),''impressions'',coalesce(sum(impressions),0),''clicks'',coalesce(sum(clicks),0),''min_date'',min(date),''max_date'',max(date)) FROM public.%I WHERE account_id=$1 AND date BETWEEN $2 AND $3',target) INTO result USING account,start_day,end_day;
 IF (result->>'rows')::int<>jsonb_array_length(rows) THEN RAISE EXCEPTION 'Persisted cardinality mismatch'; END IF;
 RETURN result||jsonb_build_object('account_id',account,'brand',brand,'start',start_day,'end',end_day);
END $$;
REVOKE ALL ON FUNCTION public.barbri_optional_replace_linkedin(jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.barbri_optional_replace_linkedin(jsonb) TO service_role;
NOTIFY pgrst,'reload schema';
COMMIT;
