import test from 'node:test';
import assert from 'node:assert/strict';
import {resolvedMenus} from '../src/lib/communityMenuCatalog.ts';
test('saved order respects disabled modules and ignores unknown paths',()=>{
 const rows=resolvedMenus([{id:'x',label:'Dashboard',path:'/dashboard',icon_key:'layout_dashboard',is_active:false}],['/calismalar','/dashboard','/unknown','/calismalar']);
 assert.equal(rows[0].path,'/calismalar');assert.equal(rows[1].path,'/dashboard');assert.equal(rows[1].is_active,false);assert.ok(!rows.some(r=>r.path==='/unknown'));assert.equal(rows.filter(r=>r.path==='/calismalar').length,1);
});
