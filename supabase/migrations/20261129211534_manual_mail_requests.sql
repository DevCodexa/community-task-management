-- Authoritative Task Manager migration, based on the reviewed worker SQL. Apply once through the shared DB
-- migration workflow AFTER 20261104204533_email_delivery_claims.sql.
-- No application startup migration and no public grants.
BEGIN;
CREATE TABLE public.manual_mail_requests (
  operator_id uuid NOT NULL,
  request_key uuid NOT NULL,
  operation text NOT NULL CHECK (operation IN ('send','enqueue')),
  payload_hash text NOT NULL CHECK (payload_hash ~ '^[0-9a-f]{64}$'),
  state text NOT NULL DEFAULT 'processing' CHECK (state IN ('processing','completed','review')),
  response jsonb,
  http_status integer CHECK (http_status BETWEEN 200 AND 599),
  progress jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (operator_id, request_key),
  CHECK ((state = 'completed' AND response IS NOT NULL AND http_status IS NOT NULL) OR state <> 'completed')
);
ALTER TABLE public.manual_mail_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.manual_mail_requests FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON public.manual_mail_requests TO service_role;
CREATE INDEX manual_mail_requests_review_idx ON public.manual_mail_requests (updated_at) WHERE state <> 'completed';
COMMIT;
