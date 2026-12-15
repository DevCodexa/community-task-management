import test from 'node:test';
import assert from 'node:assert/strict';
import {eventDb,asUser,ids,eventId,migrate} from './helpers/event-portal-db.mjs';
test('internal ticket is unique, private, checked in once and revoked on removal',async()=>{
 const db=await eventDb();try{
 await db.exec("RESET ROLE; ALTER TABLE events ADD COLUMN start_date timestamptz DEFAULT now()-interval '1 hour', ADD COLUMN end_date timestamptz DEFAULT now()+interval '1 hour', ADD COLUMN location text");
 await migrate(db,'20261113205457_private_event_tickets.sql');
 await migrate(db,'20261216000100_internal_event_tickets.sql');
 await db.query('INSERT INTO event_staff VALUES(gen_random_uuid(),$1,$2),(gen_random_uuid(),$1,$2)',[eventId,ids.a]);
 await asUser(db,'a');const items=(await db.query('SELECT get_my_tickets() AS items')).rows[0].items;assert.equal(items.length,1);assert.equal(items[0].internal,true);
 const ref=items[0].reference;
 assert.equal((await db.query('SELECT check_in_event_ticket($1,$2,$3) AS r',[eventId,ref,ids.a])).rows[0].r.status,'self_checkin_forbidden');
 await asUser(db,'b');assert.deepEqual((await db.query('SELECT get_my_tickets() AS items')).rows[0].items,[]);
 await asUser(db,'admin');for(const expected of ['checked_in','already_checked_in'])assert.equal((await db.query('SELECT check_in_event_ticket($1,$2,$3) AS r',[eventId,ref,ids.admin])).rows[0].r.status,expected);
 await db.exec('RESET ROLE');await db.query('DELETE FROM event_staff WHERE event_id=$1 AND member_id=$2',[eventId,ids.a]);
 await asUser(db,'a');assert.equal((await db.query('SELECT get_my_tickets() AS items')).rows[0].items[0].state,'revoked');
 }finally{await db.close()}
});
