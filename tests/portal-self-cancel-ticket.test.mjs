import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {eventDb,register,asUser,ids,migrate,eventId} from './helpers/event-portal-db.mjs';
test('only the ticket owner can cancel an unused external ticket and release capacity',async()=>{
 const db=await eventDb();try{
  await db.exec("RESET ROLE; ALTER TABLE events ADD COLUMN start_date timestamptz, ADD COLUMN end_date timestamptz, ADD COLUMN location text");
  await migrate(db,'20261113205457_private_event_tickets.sql');
  await migrate(db,'20261216000100_internal_event_tickets.sql');
  await db.exec(await readFile(new URL('../supabase/proposals/331_self_cancel_event_ticket.sql',import.meta.url),'utf8'));
  assert.equal((await register(db)).status,'registered');
  const ticket=(await db.query('SELECT get_my_tickets() AS items')).rows[0].items[0];
  assert.equal(ticket.can_cancel,true);assert.ok(Object.hasOwn(ticket,'summary'));
  await asUser(db,'a');
  const cancel=async()=> (await db.query('SELECT cancel_own_event_ticket($1) AS result',[ticket.id])).rows[0].result.status;
  assert.equal(await cancel(),'invalid_ticket');
  assert.equal((await register(db,'a')).status,'full');
  await asUser(db,'outsider');assert.equal(await cancel(),'cancelled');assert.equal(await cancel(),'already_cancelled');
  const cancelled=(await db.query('SELECT get_my_tickets() AS items')).rows[0].items[0];
  assert.equal(cancelled.state,'revoked');assert.equal(cancelled.can_cancel,false);
  assert.equal((await register(db,'a')).status,'registered');
  const second=(await db.query('SELECT get_my_tickets() AS items')).rows[0].items[0];
  await db.exec('RESET ROLE');await db.query("UPDATE event_tickets SET state='checked_in',checked_in_at=now() WHERE id=$1",[second.id]);
  await asUser(db,'a');assert.equal((await db.query('SELECT cancel_own_event_ticket($1) AS result',[second.id])).rows[0].result.status,'already_checked_in');
  await db.exec('RESET ROLE; SET ROLE anon');await assert.rejects(db.query('SELECT cancel_own_event_ticket($1)',[ticket.id]),e=>e.code==='42501');
 }finally{await db.close()}
});
