import test from 'node:test';
import assert from 'node:assert/strict';
import {resolvedMenus} from '../src/lib/communityMenuCatalog.ts';
test('saved order respects disabled modules and ignores unknown paths',()=>{
 const rows=resolvedMenus([{id:'x',label:'Dashboard',path:'/dashboard',icon_key:'layout_dashboard',is_active:false}],['/calismalar','/dashboard','/unknown','/calismalar']);
 assert.equal(rows[0].path,'/fikirler');assert.equal(rows[1].path,'/calismalar');assert.equal(rows[2].path,'/dashboard');assert.equal(rows[2].is_active,false);assert.ok(!rows.some(r=>r.path==='/unknown'));assert.equal(rows.filter(r=>r.path==='/calismalar').length,1);
});

test('idea group defaults before studies and departments; explicit saved order is retained',()=>{const rows=resolvedMenus([]);assert.equal(rows.findIndex(r=>r.path==='/fikirler'),rows.findIndex(r=>r.path==='/gorev-zinciri')+1);assert.equal(rows.findIndex(r=>r.path==='/calismalar'),rows.findIndex(r=>r.path==='/fikirler')+1);assert.equal(rows.findIndex(r=>r.path==='/organizasyon/bolumler'),rows.findIndex(r=>r.path==='/calismalar')+1);assert.equal(rows.findIndex(r=>r.path==='/duyurular'),rows.findIndex(r=>r.path==='/linkler')+1);assert.equal(resolvedMenus([],['/fikirler','/dashboard'])[0].path,'/fikirler');});
