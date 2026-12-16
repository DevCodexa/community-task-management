import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {eventDb,register,eventId,migrate,ids} from './helpers/event-portal-db.mjs';
async function setup(){
 const db=await eventDb();
 await db.exec("RESET ROLE; ALTER TABLE events ADD COLUMN start_date timestamptz DEFAULT now()+interval '1 day', ADD COLUMN end_date timestamptz DEFAULT now()+interval '2 days', ADD COLUMN location text");
 await migrate(db,'20261113205457_private_event_tickets.sql');
 await migrate(db,'20261216000100_internal_event_tickets.sql');
 await db.exec(await readFile(new URL('../supabase/proposals/328_event_registration_settings.sql',import.meta.url),'utf8'));
 return db;
}
test('main event registration settings preserve existing pages and synchronize updates',async()=>{
 const db=await setup();try{
  const row=(await db.query('SELECT registration_capacity,registration_open FROM events WHERE id=$1',[eventId])).rows[0];
  assert.equal(row.registration_capacity,1);assert.equal(row.registration_open,true);
  await db.query('UPDATE events SET registration_capacity=NULL, title=$2 WHERE id=$1',[eventId,'Updated event']);
  const page=(await db.query('SELECT title,capacity,state FROM public_event_pages WHERE event_id=$1',[eventId])).rows[0];
  assert.equal(page.capacity,null);assert.equal(page.title,'Updated event');
  assert.equal((await register(db,'outsider')).status,'registered');
  assert.equal((await register(db,'a')).status,'registered');
  await db.exec('RESET ROLE');
  await assert.rejects(db.query('UPDATE events SET registration_capacity=1 WHERE id=$1',[eventId]),/Capacity cannot be below confirmed registrations/);
  await db.query('UPDATE events SET registration_open=false WHERE id=$1',[eventId]);
  assert.equal((await db.query('SELECT state FROM public_event_pages WHERE event_id=$1',[eventId])).rows[0].state,'closed');
 }finally{await db.close()}
});
test('internal and external tickets use one seat for a verified identity and reject overflow',async()=>{
 const db=await setup();try{
  await db.query('UPDATE events SET registration_capacity=2 WHERE id=$1',[eventId]);
  await db.query('INSERT INTO event_staff VALUES(gen_random_uuid(),$1,$2)',[eventId,ids.a]);
  assert.equal((await register(db,'a')).status,'registered');
  assert.equal((await register(db,'outsider')).status,'registered');
  assert.equal((await register(db,'b')).status,'full');
  await db.exec('RESET ROLE');
  assert.equal(Number((await db.query('SELECT private.event_occupied_seats($1) AS n',[eventId])).rows[0].n),2);
  await assert.rejects(db.query('INSERT INTO event_staff VALUES(gen_random_uuid(),$1,$2)',[eventId,ids.b]),/Capacity cannot be below/);
  await db.query("UPDATE event_registrations SET state='cancelled' WHERE event_id=$1 AND auth_user_id=$2",[eventId,ids.outsider]);
  assert.equal((await register(db,'b')).status,'registered');
 }finally{await db.close()}
});
