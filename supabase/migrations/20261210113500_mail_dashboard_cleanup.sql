-- Keep delivery evidence and deduplication keys when operators clear the dashboard.
ALTER TABLE public.email_queue ADD COLUMN dashboard_hidden_at timestamptz;
ALTER TABLE public.manual_emails ADD COLUMN dashboard_hidden_at timestamptz;

CREATE FUNCTION public.clear_mail_dashboard(p_kind text, p_ids bigint[])
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $$
DECLARE affected integer; cancelled integer := 0;
BEGIN
  IF p_kind IS NULL OR p_kind NOT IN ('queue','history') OR p_ids IS NULL OR cardinality(p_ids) NOT BETWEEN 1 AND 5000
     OR EXISTS (SELECT FROM unnest(p_ids) AS id WHERE id IS NULL OR id <= 0) THEN
    RAISE EXCEPTION 'Invalid cleanup request' USING ERRCODE = '22023';
  END IF;
  IF p_kind = 'queue' THEN
    -- Lock and recheck each row. A worker's durable claim must never be erased.
    WITH eligible AS MATERIALIZED (
      SELECT id, status FROM public.email_queue
      WHERE id = ANY(p_ids) AND dashboard_hidden_at IS NULL AND delivery_claim_token IS NULL
        AND status IN ('pending','sent','failed')
      ORDER BY id FOR UPDATE
    ), changed AS (
      UPDATE public.email_queue q SET dashboard_hidden_at = statement_timestamp(),
        status = CASE WHEN e.status = 'pending' THEN 'failed' ELSE q.status END,
        error_message = CASE WHEN e.status = 'pending' THEN 'Cancelled by dashboard cleanup' ELSE q.error_message END,
        updated_at = statement_timestamp()
      FROM eligible e WHERE q.id = e.id
      RETURNING e.status
    ) SELECT count(*), count(*) FILTER (WHERE status = 'pending') INTO affected,cancelled FROM changed;
  ELSE
    -- Pending manual deliveries may have an unknown outcome; leave them visible.
    UPDATE public.manual_emails SET dashboard_hidden_at = statement_timestamp()
      WHERE id = ANY(p_ids) AND dashboard_hidden_at IS NULL AND status IN ('sent','failed');
    GET DIAGNOSTICS affected = ROW_COUNT;
  END IF;
  RETURN jsonb_build_object('affected',affected,'cancelled',cancelled,
    'skipped',(SELECT count(DISTINCT id) FROM unnest(p_ids) AS id)-affected);
END;
$$;
REVOKE ALL ON FUNCTION public.clear_mail_dashboard(text,bigint[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.clear_mail_dashboard(text,bigint[]) TO service_role;
GRANT UPDATE ON public.manual_emails TO service_role;
