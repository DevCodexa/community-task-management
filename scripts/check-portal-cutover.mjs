import {pathToFileURL} from 'node:url';
export function validateCutover(management,portal,mail){
 const values=[management,portal,mail].map(value=>{
  const url=new URL(value);
  if(url.protocol!=='https:'||url.username||url.password||url.port||url.pathname!=='/'||url.search||url.hash||!url.hostname.includes('.')||/^(?:\d{1,3}\.){3}\d{1,3}$/.test(url.hostname)||/(?:^|\.)local$/i.test(url.hostname)||/^(localhost|.*\.localhost|127\.|0\.0\.0\.0)/i.test(url.hostname))throw Error('Expected public HTTPS origin without path, credentials, query or fragment');
  return url.origin;
 });
 if(new Set(values).size!==3)throw Error('Management, member portal and mail origins must be distinct');
 return {management:values[0],portal:values[1],mail:values[2],callback:values[1]+'/auth/confirm',task:values[1]+'/task/view',health:values[2]+'/health'};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){try{console.log(JSON.stringify(validateCutover(...process.argv.slice(2)),null,2));}catch(e){console.error(e.message);process.exitCode=1;}}
