import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const css=readFileSync(new URL('../src/index.css',import.meta.url),'utf8');
const luminance=rgb=>rgb.map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
const contrast=(a,b)=>(Math.max(luminance(a),luminance(b))+.05)/(Math.min(luminance(a),luminance(b))+.05);
test('all four semantic theme palettes have readable primary and muted text',()=>{
 for(const theme of ['dark','light','iceBlue','blueMor']){
 const block=css.split("[data-theme='"+theme+"'] {")[1].split('}')[0];
 const rgb=key=>block.match(new RegExp('--'+key+': (\\d+) (\\d+) (\\d+);')).slice(1).map(Number);
 for(const fg of ['theme-text-primary','theme-text-secondary','theme-text-muted']) for(const bg of ['theme-coal-900','theme-coal-800','theme-coal-700'])assert.ok(contrast(rgb(fg),rgb(bg))>=4.5,theme+' '+fg+' '+bg);
 }
});

test('member table and editor use the shared ice blue surfaces and readable field edges',()=>{
  const memberSource = file => readFileSync(new URL('../src/components/members/'+file+'.tsx',import.meta.url),'utf8');
  const table = memberSource('MemberTable');
  const modal = memberSource('MemberModal');
  assert.doesNotMatch(table + modal, /isIceBlue|#e2edf6|#35536e|bg-white(?:\s|")/);
  assert.match(table,/className="member-table /);
  assert.match(modal,/className="member-dialog /);
  const ice = css.split("[data-theme='iceBlue'] {")[1].split('}')[0];
  const rgb = key => ice.match(new RegExp('--'+key+': (\\d+) (\\d+) (\\d+);')).slice(1).map(Number);
  const field = css.split("[data-theme='iceBlue'] .member-dialog :is(input, select, textarea) {")[1].split('}')[0];
  assert.match(field,/background-color: var\(--bg-primary\)/);
  const alpha = Number(field.match(/border-color: rgb\(var\(--theme-line\) \/ ([\d.]+)\)/)[1]);
  const bg = rgb('theme-coal-900');
  const border = rgb('theme-line').map((n,i)=>n*alpha+bg[i]*(1-alpha));
  assert.ok(contrast(border,bg)>=3);
  assert.ok(contrast(border,rgb('theme-coal-800'))>=3);
  assert.match(css,/\.member-dialog, \.member-table\).*:focus-visible/);
});
