import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {brandSettings,TTC_LOGO} from '../src/lib/branding';
test('known retired branding normalizes and custom tenant values survive',()=>{
 const old={app_name:'TurkishTecCommunity',app_subtitle:'TTC Yönetim  Sistemi',logo_url:'https://raw.githubusercontent.com/Orion-Tech-Community/OrionTeam/refs/heads/main/1000232283.png',dashboard_title:'Turkish Tech Community',dashboard_subtitle:"TTC Yönetim Sistemi  takım yıldızlarının dijital DNA'sı..."};
 const branded=brandSettings(old);assert.equal(branded.app_name,'Turkish Tech Community');assert.equal(branded.logo_url,TTC_LOGO);assert.equal(branded.app_subtitle,'Turkish Tech Community');
 const custom={app_name:'Custom',app_subtitle:'Custom subtitle',logo_url:'https://example.com/custom.jpg',dashboard_title:'Custom title',dashboard_subtitle:'Custom copy'};assert.deepEqual(brandSettings(custom),custom);
 assert.deepEqual(readFileSync(new URL('../public/branding/ttc-logo.png',import.meta.url)),readFileSync(new URL('../apps/member-portal/public/branding/ttc-logo.png',import.meta.url)));
});

test('legacy local JPG normalizes to current transparent PNG',()=>{const v={app_name:'Turkish Tech Community',app_subtitle:'TTC',logo_url:'/branding/ttc-logo.jpg',dashboard_title:'TTC',dashboard_subtitle:'Summary'};assert.equal(brandSettings(v).logo_url,TTC_LOGO);const png=readFileSync(new URL('../public/branding/ttc-logo.png',import.meta.url));assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');assert.ok(png.includes(Buffer.from('tRNS'))||[4,6].includes(png[25]));});
