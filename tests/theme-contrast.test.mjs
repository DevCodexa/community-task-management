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
