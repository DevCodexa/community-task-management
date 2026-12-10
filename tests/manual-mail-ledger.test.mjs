import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {pg_trgm} from '@electric-sql/pglite/contrib/pg_trgm';
import {freshSQL,pendingFiles,migrationSQL} from '../scripts/database-plan.mjs';

const read=p=>readFile(new URL(p,import.meta.url),'utf8');
const operator='10000000-0000-4000-8000-000000000001';
const other='10000000-0000-4000-8000-000000000002';
const key='20000000-0000-4000-8000-000000000001';
const hash='a'.repeat(64);
async function fixture(t){
 const db=new PGlite({extensions:{pg_trgm}});t.after(()=>db.close());
 await db.exec(await read('./helpers/supabase-auth.sql'));
 // Simulate hosted defaults that would otherwise grant DELETE to the worker.
 await db.exec('ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role');
 return db;
}
const file=async()=>{const f=(await pendingFiles()).filter(n=>n.endsWith('_manual_mail_requests.sql'));assert.equal(f.length,1);assert.ok(f[0]>'20261104204533_email_delivery_claims.sql');return f[0];};

async function verify(db){
 const report=(await db.query(`select c.relrowsecurity as rls,
 has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') as anon_access,
 has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') as auth_access,
 has_table_privilege('service_role',c.oid,'SELECT') as worker_read,
 has_table_privilege('service_role',c.oid,'INSERT') as worker_insert,
 has_table_privilege('service_role',c.oid,'UPDATE') as worker_update,
 has_table_privilege('service_role',c.oid,'DELETE,TRUNCATE,REFERENCES,TRIGGER') as worker_extra
 from pg_class c where oid='public.manual_mail_requests'::regclass`)).rows[0];
 assert.deepEqual(report,{rls:true,anon_access:false,auth_access:false,worker_read:true,worker_insert:true,worker_update:true,worker_extra:false});
 for(const role of ['anon','authenticated']){
  await db.exec('SET ROLE '+role);
  await assert.rejects(db.query('select * from public.manual_mail_requests'),e=>e.code==='42501');
  await assert.rejects(db.query('insert into public.manual_mail_requests(operator_id,request_key,operation,payload_hash) values($1,$2,$3,$4)',[operator,key,'send',hash]),e=>e.code==='42501');
  await db.exec('RESET ROLE');
 }
 await db.exec('SET ROLE service_role');
 const reserve=(id,op='send',h=hash)=>db.query('insert into public.manual_mail_requests(operator_id,request_key,operation,payload_hash) values($1,$2,$3,$4) returning state',[id,key,op,h]);
 assert.equal((await reserve(operator)).rows[0].state,'processing');
 await assert.rejects(reserve(operator),e=>e.code==='23505');
 await assert.rejects(reserve(operator,'enqueue','b'.repeat(64)),e=>e.code==='23505');
 await assert.rejects(reserve(other,'invalid'),e=>e.code==='23514');
 await assert.rejects(reserve(other,'enqueue','invalid'),e=>e.code==='23514');
 assert.equal((await reserve(other,'enqueue')).rows[0].state,'processing');
 await assert.rejects(db.query("update manual_mail_requests set state='completed' where operator_id=$1 and request_key=$2",[operator,key]),e=>e.code==='23514');
 await assert.rejects(db.query("update manual_mail_requests set state='invalid' where operator_id=$1 and request_key=$2",[operator,key]),e=>e.code==='23514');
 await assert.rejects(db.query("update manual_mail_requests set http_status=199 where operator_id=$1 and request_key=$2",[operator,key]),e=>e.code==='23514');
 const response={success:true,queue_ids:[42]};
 const finish=()=>db.query("update manual_mail_requests set state='completed',response=$3::jsonb,http_status=200 where operator_id=$1 and request_key=$2 and state='processing' returning request_key",[operator,key,JSON.stringify(response)]);
 assert.equal((await finish()).rows.length,1);
 assert.equal((await finish()).rows.length,0);
 const prior=(await db.query("select state,operation,payload_hash,response,http_status from manual_mail_requests where operator_id=$1 and request_key=$2",[operator,key])).rows[0];
 assert.deepEqual(prior,{state:'completed',operation:'send',payload_hash:hash,response,http_status:200});
 await db.query("update manual_mail_requests set state='review',response=$3::jsonb,http_status=409 where operator_id=$1 and request_key=$2 and state='processing'",[other,key,JSON.stringify({success:false})]);
 await assert.rejects(reserve(other,'enqueue'),e=>e.code==='23505');
 await assert.rejects(db.query('delete from manual_mail_requests'),e=>e.code==='42501');
 await db.exec('RESET ROLE');
 assert.equal((await db.query('select count(*)::int n from manual_mail_requests')).rows[0].n,2);
}
test('manual mail ledger is present and restricted in a fresh authoritative install',async t=>{
 const db=await fixture(t);const migration=await file();
 // Apply default privileges only for the ledger creation rather than breaking
 // unrelated historical tables: the normal fresh chain has its own grants.
 await db.exec('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated, service_role');
 await db.exec(await freshSQL());
 assert.equal((await db.query('select count(*)::int n from supabase_migrations.schema_migrations where version=$1',[migration.slice(0,14)])).rows[0].n,1);
 await verify(db);
});
test('manual mail ledger upgrades an existing schema without changing existing rows and revokes hosted default grants',async t=>{
 const db=await fixture(t);
 await db.exec('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated, service_role');
 await db.exec(await read('../supabase/bootstrap/schema.sql'));
 await db.exec(await read('../supabase/bootstrap/reference-data.sql'));
 const migration=await file();
 for(const f of await pendingFiles()){if(f===migration)break;await db.exec(await migrationSQL(f));}
 await db.exec("insert into email_queue(recipient_email,template_code) values('fixture@example.invalid','welcome_member')");
 const before=(await db.query('select id,status,template_code from email_queue order by id')).rows;
 await db.exec('ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role');
 await db.exec(await migrationSQL(migration));
 assert.deepEqual((await db.query('select id,status,template_code from email_queue order by id')).rows,before);
 await verify(db);
});
