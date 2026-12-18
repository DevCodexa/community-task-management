BEGIN;
-- Retain existing administrator edit/delete and registered-member SELECT.
-- Ordinary active members may submit only neutral speakers attributed to themselves.
CREATE POLICY speakers_member_submit_neutral ON public.speakers FOR INSERT TO authenticated
 WITH CHECK ((SELECT public.current_member_id()) IS NOT NULL
 AND added_by=(SELECT public.current_member_id()) AND status='neutral');
COMMIT;
