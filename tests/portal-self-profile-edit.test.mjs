import test from 'node:test';
import assert from 'node:assert/strict';
import {portalDb,migrate,asUser,ids} from './helpers/portal-db.mjs';
test('profile updates are restricted to the authenticated active member',async()=>{
 const db=await portalDb();try{
  await migrate(db,'20261215000300_self_profile_edit.sql');
  await asUser(db,'a');
  const update=(phone='123',company='Company',title='Developer',bio='About')=>db.query('SELECT public.update_own_profile($1,$2,$3,$4) AS ok',[phone,company,title,bio]);
  assert.equal((await update()).rows[0].ok,true);
  await assert.rejects(update('x'.repeat(21)),e=>e.code==='22023');
  await asUser(db,'outsider');await assert.rejects(update(),e=>e.code==='42501');
  await db.exec('RESET ROLE');
  const rows=(await db.query('SELECT id,phone,company,job_title,bio,system_role,email FROM members WHERE id IN ($1,$2) ORDER BY id',[ids.a,ids.b])).rows;
  assert.equal(rows[0].phone,'123');assert.equal(rows[0].system_role,'User');assert.equal(rows[0].email,'a@example.invalid');assert.equal(rows[1].phone,null);
  await db.exec('SET ROLE anon');await assert.rejects(update(),e=>e.code==='42501');
 }finally{await db.close()}
});
