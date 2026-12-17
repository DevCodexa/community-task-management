import {pathToFileURL} from 'node:url';
import {validateCutover} from './check-portal-cutover.mjs';

const managementTitle='Turkish Tech Community | Yönetim Paneli';
const portalTitle='Görev Yöneticisi | Turkish Tech Community';

// Operator-supplied origins only; no auth tokens, registration POST or mail send.
export async function runPortalReleaseSmoke(management,portal,mail,fetchImpl=globalThis.fetch){
 const origins=validateCutover(management,portal,mail);
 const routes=[
  [origins.management,'/',managementTitle,false],
  [origins.portal,'/',portalTitle,true],
  [origins.portal,'/auth/confirm',portalTitle,true],
  [origins.portal,'/task/view',portalTitle,true],
  [origins.portal,'/register/release-smoke',portalTitle,true],
 ];
 for(const [origin,path,title,privateRoute] of routes){
  let response,html;
  try{
   response=await fetchImpl(new URL(path,origin),{method:'GET',redirect:'manual',signal:AbortSignal.timeout(5000)});
   if(!response.ok||!/^text\/html(?:\s*;|$)/i.test(response.headers.get('content-type')??''))throw Error();
   html=await response.text();
  }catch{throw Error('route_unavailable:'+path);}
  if(!html.includes('<title>'+title+'</title>'))throw Error('wrong_application:'+path);
  if(privateRoute&&response.headers.get('referrer-policy')?.trim().toLowerCase()!=='no-referrer')throw Error('missing_referrer_policy:'+path);
 }
 return {management:'route_verified',portal:'routes_verified',authenticated:'not_checked',database:'not_checked',mail:'not_checked'};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  const result=await runPortalReleaseSmoke(process.env.MANAGEMENT_SMOKE_ORIGIN,process.env.PORTAL_SMOKE_ORIGIN,process.env.MAIL_SMOKE_ORIGIN);
  console.log(JSON.stringify(result));
 }catch(error){
  const safe=/^(?:route_unavailable|wrong_application|missing_referrer_policy):\/(?:auth\/confirm|task\/view|register\/release-smoke)?$/.test(error?.message??'');
  console.error(safe?error.message:'release_smoke_failed');process.exitCode=1;
 }
}
