BEGIN;
CREATE TABLE private.member_last_seen(member_id uuid PRIMARY KEY REFERENCES public.members(id) ON DELETE CASCADE,last_seen_at timestamptz NOT NULL);
CREATE TABLE private.member_presence_leases(member_id uuid NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,instance uuid NOT NULL,expires_at timestamptz NOT NULL,PRIMARY KEY(member_id,instance));
ALTER TABLE private.member_last_seen ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.member_presence_leases ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.member_last_seen,private.member_presence_leases FROM PUBLIC,anon,authenticated;
CREATE INDEX member_presence_expiry_idx ON private.member_presence_leases(expires_at);
CREATE FUNCTION private.record_member_presence(p_instance uuid,p_visible boolean,p_expected_user uuid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE me uuid:=private.session_member_id(); now_at timestamptz:=clock_timestamp();
BEGIN
 IF auth.uid() IS NULL OR auth.uid() IS DISTINCT FROM p_expected_user OR me IS NULL OR p_instance IS NULL OR p_visible IS NULL THEN RETURN false; END IF;
 DELETE FROM private.member_presence_leases WHERE member_id=me AND expires_at<=now_at;
 IF NOT p_visible THEN DELETE FROM private.member_presence_leases WHERE member_id=me AND instance=p_instance; RETURN true; END IF;
 -- At most 20 simultaneously active browser instances; expired ones are discarded.
 IF NOT EXISTS(SELECT 1 FROM private.member_presence_leases WHERE member_id=me AND instance=p_instance) AND (SELECT count(*) FROM private.member_presence_leases WHERE member_id=me)>=20 THEN RETURN false; END IF;
 INSERT INTO private.member_last_seen VALUES(me,now_at) ON CONFLICT(member_id) DO UPDATE SET last_seen_at=greatest(private.member_last_seen.last_seen_at,excluded.last_seen_at);
 INSERT INTO private.member_presence_leases VALUES(me,p_instance,now_at+interval '100 seconds') ON CONFLICT(member_id,instance) DO UPDATE SET expires_at=excluded.expires_at;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION private.record_member_presence(uuid,boolean,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.record_member_presence(uuid,boolean,uuid) TO authenticated;
CREATE FUNCTION public.record_member_presence(p_instance uuid,p_visible boolean,p_expected_user uuid) RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$ SELECT private.record_member_presence(p_instance,p_visible,p_expected_user) $$;
REVOKE ALL ON FUNCTION public.record_member_presence(uuid,boolean,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.record_member_presence(uuid,boolean,uuid) TO authenticated;
CREATE FUNCTION private.member_presence_summary() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF auth.uid() IS NULL OR private.session_member_id() IS NULL OR coalesce(private.session_member_role(),'') NOT IN ('Admin','Super Admin') THEN RAISE EXCEPTION 'Administrator required' USING ERRCODE='42501'; END IF;
 RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('member_id',m.id,'last_seen_at',s.last_seen_at,'online',m.is_active AND EXISTS(SELECT 1 FROM private.member_presence_leases l WHERE l.member_id=m.id AND l.expires_at>statement_timestamp()))) FROM public.members m LEFT JOIN private.member_last_seen s ON s.member_id=m.id),'[]'::jsonb);
END $$;
REVOKE ALL ON FUNCTION private.member_presence_summary() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.member_presence_summary() TO authenticated;
CREATE FUNCTION public.member_presence_summary() RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $$ SELECT private.member_presence_summary() $$;
REVOKE ALL ON FUNCTION public.member_presence_summary() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.member_presence_summary() TO authenticated;
COMMIT;
