import {useEffect,useState} from 'react';
import {client} from './client';
import {TaskContributors,type ContributorRpc} from '../../../src/components/tasks/TaskContributors';
const rpc:ContributorRpc=(name,args)=>client.rpc(name,args);
type Item={id:string;title:string;description?:string;status?:string;deadline?:string};
export function ContributorWorkspace(){
 const [rows,setRows]=useState<Item[]|null>(null);
 const [code,setCode]=useState('');
 const [error,setError]=useState('');
 const [busy,setBusy]=useState(false);
 const [revision,setRevision]=useState(0);
 useEffect(()=>{let active=true;void Promise.resolve(rpc('my_contributed_tasks')).then(({data,error})=>{if(active&&!error&&Array.isArray(data))setRows(data)}).catch(()=>{});return()=>{active=false}},[revision]);
 if(!rows)return null;
 async function join(){
  if(busy)return;setBusy(true);setError('');
  try{const {error}=await rpc('join_contributor_invite',{p_token:code.trim()});if(error)throw error;setCode('');setRevision(n=>n+1)}catch{setError('Katılım kodu geçersiz veya süresi dolmuş.')}finally{setBusy(false)}
 }
 return <section className="card"><h2>Katkı verdiğim görevler</h2><p className="small muted">Görev sahipliği ve puanlar değişmez.</p><form onSubmit={e=>{e.preventDefault();void join()}}><label>Katılım kodu<input value={code} onChange={e=>setCode(e.target.value)} maxLength={64} /></label><button type="submit" disabled={busy||!/^[a-f0-9]{64}$/.test(code.trim())}>Göreve katkı ver</button></form>{error&&<p role="alert">{error}</p>}{rows.map(row=><details key={row.id}><summary>{row.title}</summary><p>{row.description}</p><TaskContributors taskId={row.id} rpc={rpc}/></details>)}</section>
}
