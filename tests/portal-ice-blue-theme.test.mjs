import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const css=readFileSync(new URL('../apps/member-portal/src/styles.css',import.meta.url),'utf8');
function palette(theme){const block=css.match(new RegExp(':root\\[data-portal-theme="'+theme+'"\\]\\{([^}]+)\\}'))?.[1];assert.ok(block);return Object.fromEntries([...block.matchAll(/(--portal-[a-z]+):(#(?:[0-9a-f]{6}))/gi)].map(m=>[m[1],m[2]]))}
function luminance(hex){const rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4);return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722}
function ratio(a,b){const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)}
test('ice blue uses distinct blue backgrounds and readable foreground tokens',()=>{const ice=palette('iceBlue'),dark=palette('dark');assert.notEqual(ice['--portal-bg'],dark['--portal-bg']);assert.notEqual(ice['--portal-card'],dark['--portal-card']);assert.ok(luminance(ice['--portal-bg'])<.12);for(const bg of ['--portal-bg','--portal-card'])for(const fg of ['--portal-text','--portal-muted','--portal-link'])assert.ok(ratio(ice[bg],ice[fg])>=4.5,fg+' on '+bg);assert.ok(ratio('#19415e',ice['--portal-text'])>=4.5);assert.ok(ratio('#24689b','#ffffff')>=4.5);});
