-- Dashboard removal is not audit deletion.
ALTER TABLE public.email_send_logs ADD COLUMN dashboard_hidden_at timestamptz;
GRANT UPDATE (dashboard_hidden_at) ON public.email_send_logs TO service_role;
CREATE FUNCTION public.clear_mail_log_dashboard(p_ids bigint[]) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE affected integer;
BEGIN
 IF p_ids IS NULL OR cardinality(p_ids) NOT BETWEEN 1 AND 5000
 OR EXISTS (SELECT FROM unnest(p_ids) AS id WHERE id IS NULL OR id<=0) THEN
  RAISE EXCEPTION 'Invalid cleanup request' USING ERRCODE='22023';
 END IF;
 UPDATE public.email_send_logs SET dashboard_hidden_at=statement_timestamp()
 WHERE id=ANY(p_ids) AND dashboard_hidden_at IS NULL;
 GET DIAGNOSTICS affected=ROW_COUNT;
 RETURN jsonb_build_object('affected',affected,'cancelled',0,'skipped',(SELECT count(DISTINCT id) FROM unnest(p_ids) AS id)-affected);
END $$;
REVOKE ALL ON FUNCTION public.clear_mail_log_dashboard(bigint[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.clear_mail_log_dashboard(bigint[]) TO service_role;
