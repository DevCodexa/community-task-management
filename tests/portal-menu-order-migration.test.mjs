import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
test('menu order migration preserves existing settings and existing RLS policies',async t=>{
 const db=new PGlite();t.after(()=>db.close());
 await db.exec("CREATE ROLE authenticated; CREATE TABLE public.community_settings(id integer PRIMARY KEY); ALTER TABLE public.community_settings ENABLE ROW LEVEL SECURITY; CREATE POLICY existing_settings ON public.community_settings FOR UPDATE TO authenticated USING(false); INSERT INTO public.community_settings VALUES(1)");
 const sql=await readFile(new URL('../supabase/migrations/20261218211000_menu_order.sql',import.meta.url),'utf8');await db.exec(sql);
 assert.deepEqual((await db.query('SELECT menu_order FROM public.community_settings')).rows[0].menu_order,[]);
 await db.exec("UPDATE public.community_settings SET menu_order=ARRAY['/dashboard','/calismalar']");await db.exec(sql);
 assert.deepEqual((await db.query('SELECT menu_order FROM public.community_settings')).rows[0].menu_order,['/dashboard','/calismalar']);
 assert.equal((await db.query("SELECT count(*)::int AS n FROM pg_policies WHERE tablename='community_settings' AND policyname='existing_settings'")).rows[0].n,1);
 await assert.rejects(db.exec("UPDATE public.community_settings SET menu_order=array_fill('x'::text,ARRAY[101])"),/check constraint/);
});
