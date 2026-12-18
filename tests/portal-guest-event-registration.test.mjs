import test from 'node:test';
import assert from 'node:assert/strict';
import {eventDb,register,eventId,migrate,asUser,ids} from './helpers/event-portal-db.mjs';
test('anonymous guest receives one ticket, cannot read roster or internal data, and uses same capacity and gate',async()=>{
 const db=await eventDb();try{
  await db.exec("RESET ROLE; ALTER TABLE events ADD COLUMN start_date timestamptz DEFAULT now()-interval '1 hour', ADD COLUMN end_date timestamptz DEFAULT now()+interval '2 days', ADD COLUMN location text");
  await migrate(db,'20261113205457_private_event_tickets.sql');await migrate(db,'20261216000100_internal_event_tickets.sql');await migrate(db,'20261217210000_event_registration_capacity.sql');await migrate(db,'20261218214100_guest_event_registration.sql');
  await db.exec('RESET ROLE; SET ROLE anon');
  const key='f0000000-0000-4000-8000-000000000001',other='f0000000-0000-4000-8000-000000000002';
  const guest=async(k=key,email='guest@example.invalid',accepted=true)=>(await db.query("SELECT register_guest_event('open-event','Guest','Test',$1,'v1',$2,$3) AS r",[email,accepted,k])).rows[0].r;
  assert.equal((await guest(key,'guest@example.invalid',false)).status,'consent_required');
  const first=await guest();assert.equal(first.status,'registered');assert.match(first.reference,/^[0-9a-f-]{36}$/);
  const again=await guest();assert.equal(again.status,'already_registered');assert.equal(again.reference,first.reference);
  assert.equal((await guest(key,'other@example.invalid')).status,'invalid_input');
  assert.equal((await guest(other,'other@example.invalid')).status,'full');
  await assert.rejects(db.query('SELECT * FROM event_registrations'),e=>e.code==='42501');
  await assert.rejects(db.query('SELECT * FROM event_tickets'),e=>e.code==='42501');
  await db.exec('RESET ROLE');assert.equal(Number((await db.query('SELECT private.event_occupied_seats($1) AS n',[eventId])).rows[0].n),1);
  await asUser(db,'admin');for(const expected of ['checked_in','already_checked_in'])assert.equal((await db.query('SELECT check_in_event_ticket($1,$2,$3) AS r',[eventId,first.reference,ids.admin])).rows[0].r.status,expected);
 }finally{await db.close()}
});
