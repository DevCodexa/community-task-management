import test from 'node:test';
import assert from 'node:assert/strict';
import {runPortalReleaseSmoke} from '../scripts/check-portal-release.mjs';
const origins=['https://management.example.invalid','https://portal.example.invalid','https://mail.example.invalid'];
const managementTitle='Turkish Tech Community | Yönetim Paneli',portalTitle='Görev Yöneticisi | Turkish Tech Community';
const response=(title,policy='no-referrer',ok=true)=>({ok,headers:{get:key=>key==='content-type'?'text/html; charset=utf-8':key==='referrer-policy'?policy:null},text:async()=>'<html><title>'+title+'</title></html>'});
test('release smoke checks distinct apps and all portal deep routes without secrets',async()=>{
 const paths=[];const result=await runPortalReleaseSmoke(...origins,async(url,opts)=>{paths.push(url.pathname);assert.equal(opts.redirect,'manual');assert.equal(opts.method,'GET');assert.equal(url.search,'');assert.equal(url.hash,'');return response(url.origin===origins[0]?managementTitle:portalTitle);});
 assert.deepEqual(paths,['/','/','/auth/confirm','/task/view','/register/release-smoke']);assert.equal(result.authenticated,'not_checked');assert.equal(result.mail,'not_checked');
});
test('wrong app and missing portal referrer policy fail explicitly',async()=>{
 await assert.rejects(runPortalReleaseSmoke(...origins,async()=>response(managementTitle)),/wrong_application/);
 await assert.rejects(runPortalReleaseSmoke(...origins,async(url)=>response(url.origin===origins[0]?managementTitle:portalTitle,'unsafe-url')),/missing_referrer_policy/);
});
test('duplicate origins and unavailable deep routes fail',async()=>{
 await assert.rejects(runPortalReleaseSmoke(origins[0],origins[0],origins[2],()=>assert.fail()));
 await assert.rejects(runPortalReleaseSmoke(...origins,async(url)=>response(url.origin===origins[0]?managementTitle:portalTitle,'no-referrer',url.pathname!=='/task/view')),/route_unavailable:\/task\/view/);
});
