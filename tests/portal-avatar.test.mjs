import test from 'node:test';
import assert from 'node:assert/strict';
import {portalDb,migrate,asUser,ids} from './helpers/portal-db.mjs';
test('preset avatar only updates the verified active self, never another user',async()=>{
 const db=await portalDb();try{
 await migrate(db,'20261211000100_member_preset_avatar.sql');
 await asUser(db,'a');
 assert.equal((await db.query("SELECT set_own_preset_avatar('/avatars/cat.svg') AS avatar")).rows[0].avatar,'/avatars/cat.svg');
 await assert.rejects(db.query("SELECT set_own_preset_avatar('https://example.invalid/tracker')"),e=>e.code==='22023');
 await asUser(db,'b');
 assert.equal((await db.query("SELECT avatar FROM members WHERE id=$1",[ids.b])).rows[0].avatar,null);
 await asUser(db,'outsider');await assert.rejects(db.query("SELECT set_own_preset_avatar('/avatars/robot.svg')"),e=>e.code==='42501');
 await db.exec("RESET ROLE; UPDATE members SET is_active=false WHERE id='"+ids.a+"'");
 await asUser(db,'a');await assert.rejects(db.query("SELECT set_own_preset_avatar('/avatars/robot.svg')"),e=>e.code==='42501');
 await db.exec('RESET ROLE; SET ROLE anon');await assert.rejects(db.query("SELECT set_own_preset_avatar('/avatars/cat.svg')"),e=>e.code==='42501');
 }finally{await db.close()}
});
