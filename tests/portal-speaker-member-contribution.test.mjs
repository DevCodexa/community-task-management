import test from 'node:test';
import assert from 'node:assert/strict';
import {portalDb,asUser,ids,migrate} from './helpers/portal-db.mjs';
test('active registered members submit neutral speakers only; admins retain decisions',async()=>{
 const db=await portalDb();try{
 await db.exec(`CREATE TABLE public.speakers(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),full_name text,status text DEFAULT 'neutral',added_by uuid);
 ALTER TABLE public.speakers ENABLE ROW LEVEL SECURITY;
 GRANT SELECT,INSERT,UPDATE,DELETE ON public.speakers TO authenticated;
 CREATE POLICY speakers_read_registered_member ON public.speakers FOR SELECT TO authenticated USING (private.session_member_id() IS NOT NULL);
 CREATE OR REPLACE FUNCTION public.current_member_id() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT private.session_member_id() $$;
 CREATE POLICY speakers_admin_manage ON public.speakers FOR ALL TO authenticated USING (private.session_member_role() IN ('Admin','Super Admin')) WITH CHECK (private.session_member_role() IN ('Admin','Super Admin'));`);
 await migrate(db,'20261217210200_speaker_member_submission.sql');
 await asUser(db,'a');const insert=(name,status,id)=>db.query('INSERT INTO speakers(full_name,status,added_by) VALUES($1,$2,$3) RETURNING id',[name,status,id]);
 const id=(await insert('Neutral','neutral',ids.a)).rows[0].id;
 await assert.rejects(insert('Forged','neutral',ids.b),e=>e.code==='42501');
 await assert.rejects(insert('Green','green',ids.a),e=>e.code==='42501');
 assert.equal((await db.query("UPDATE speakers SET status='green' WHERE id=$1 RETURNING id",[id])).rows.length,0);
 assert.equal((await db.query('DELETE FROM speakers WHERE id=$1 RETURNING id',[id])).rows.length,0);
 await asUser(db,'b');assert.equal((await db.query('SELECT * FROM speakers')).rows.length,1);
 assert.equal((await db.query('DELETE FROM speakers WHERE id=$1 RETURNING id',[id])).rows.length,0);
 await asUser(db,'outsider');await assert.rejects(insert('Outsider','neutral',ids.outsider),e=>e.code==='42501');
 await asUser(db,'admin');assert.equal((await db.query("UPDATE speakers SET status='green' WHERE id=$1 RETURNING id",[id])).rows.length,1);
 await asUser(db,'super');assert.equal((await db.query("DELETE FROM speakers WHERE id=$1 RETURNING id",[id])).rows.length,1);
 await db.exec('RESET ROLE');await db.query('UPDATE members SET is_active=false WHERE id=$1',[ids.b]);await asUser(db,'b');await assert.rejects(insert('Inactive','neutral',ids.b),e=>e.code==='42501');
 await db.exec('RESET ROLE; SET ROLE anon');await assert.rejects(db.query('SELECT * FROM speakers'),e=>e.code==='42501');
 }finally{await db.close()}
});
