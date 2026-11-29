import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {pg_trgm} from '@electric-sql/pglite/contrib/pg_trgm';
import {freshSQL,migrationSQL} from '../scripts/database-plan.mjs';

const read = path => readFile(new URL(path,import.meta.url),'utf8');
const audit = await read('../supabase/verification/email-delivery-claims.sql');
const migration = '20261104204533_email_delivery_claims.sql';
const claim = 'a0000000-0000-4000-8000-000000000001';
const person = 'b0000000-0000-4000-8000-000000000001';

test('complete authoritative chain satisfies read-only claim rollout verification',async t=>{
  const db=new PGlite({extensions:{pg_trgm}});t.after(()=>db.close());
  await db.exec(await read('./helpers/supabase-auth.sql'));
  await db.exec(await freshSQL());
  const row=(await db.query(audit)).rows[0];
  assert.equal(row.valid_claim_columns,4);
  assert.equal(row.valid_claim_indexes,2);
  assert.equal(row.restricted_claim_aware_functions,2);
  assert.equal(row.restricted_queue_tables,2);
  assert.equal(row.claim_history_entries,1);
});

test('existing queued rows survive original migration; claims remain locked after birthday correction',async t=>{
  const db=new PGlite();t.after(()=>db.close());
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE TABLE public.email_queue (id bigint PRIMARY KEY,status text NOT NULL,next_attempt_at timestamptz NOT NULL DEFAULT now(),
       template_code text,template_params jsonb,error_message text,updated_at timestamptz,attempt_count int DEFAULT 0);
    CREATE TABLE public.speaker_email_queue (id uuid PRIMARY KEY,status text NOT NULL,scheduled_at timestamptz NOT NULL DEFAULT now());
    CREATE TABLE public.members(id uuid PRIMARY KEY,birth_day int,birth_month int);
    CREATE TABLE public.birthday_email_deliveries(birthday_person_id uuid,notification_year int);
    CREATE TABLE public.notifications(type text,related_id uuid,created_at timestamptz,dedupe_key text);
    CREATE SCHEMA supabase_migrations;
    CREATE TABLE supabase_migrations.schema_migrations(version text PRIMARY KEY);
    INSERT INTO supabase_migrations.schema_migrations VALUES ('20261122195412');
    ALTER TABLE email_queue ENABLE ROW LEVEL SECURITY;
    ALTER TABLE speaker_email_queue ENABLE ROW LEVEL SECURITY;
    GRANT SELECT,UPDATE ON email_queue,speaker_email_queue TO service_role;
    INSERT INTO members VALUES ('${person}',1,1);
    INSERT INTO email_queue(id,status,template_code,template_params) VALUES
      (1,'pending','birthday_personal','{"birthday_person_id":"${person}","birthday_day":1,"birthday_month":1}'),
      (2,'pending','birthday_team','{"birthday_person_id":"${person}","birthday_day":1,"birthday_month":1}'),
      (3,'sent','manual_compose','{}');
    INSERT INTO speaker_email_queue(id,status) VALUES ('${person}','pending');
  `);
  const before=(await db.query(audit)).rows[0];
  assert.equal(before.valid_claim_columns,0);assert.equal(before.claim_history_entries,0);
  assert.equal(before.latest_recorded_version,'20261122195412');
  await db.exec(await migrationSQL(migration));
  await db.exec(await migrationSQL(migration)); // same original DDL, disposable only
  const after=(await db.query(audit)).rows[0];
  assert.equal(after.valid_claim_columns,4);assert.equal(after.valid_claim_indexes,2);
  assert.equal(after.claim_history_entries,0); // DDL alone does not record migration history
  assert.equal((await db.query('select count(*)::int n from email_queue')).rows[0].n,3);
  assert.equal((await db.query('select count(*)::int n from speaker_email_queue')).rows[0].n,1);
  const lock=()=>db.query("update email_queue set delivery_claim_token=$1,delivery_claimed_at=now(),attempt_count=attempt_count+1 where id=1 and status='pending' and delivery_claim_token is null returning id",[claim]);
  assert.equal((await lock()).rows.length,1);
  assert.equal((await lock()).rows.length,0);
  await db.exec(`create trigger cancel_stale after update on members for each row execute function public.cancel_stale_birthday_jobs_on_date_change(); update members set birth_day=2 where id='${person}';`);
  const states=(await db.query('select id::int,status,delivery_claim_token from email_queue order by id')).rows;
  assert.deepEqual(states,[{id:1,status:'pending',delivery_claim_token:claim},{id:2,status:'failed',delivery_claim_token:null},{id:3,status:'sent',delivery_claim_token:null}]);
  const speakerLock=()=>db.query("update speaker_email_queue set delivery_claim_token=$1,delivery_claimed_at=now() where id=$2 and status='pending' and delivery_claim_token is null returning id",[claim,person]);
  assert.equal((await speakerLock()).rows.length,1);
  assert.equal((await speakerLock()).rows.length,0);
});
