import {useEffect,useRef,useState} from 'react';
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
 const [loadError,setLoadError]=useState(false);
 const lock=useRef(false);
 useEffect(()=>{let active=true;setLoadError(false);setRows(null);void Promise.resolve(rpc('my_contributed_tasks')).then(({data,error})=>{if(active){if(!error&&Array.isArray(data))setRows(data);else setLoadError(true)}}).catch(()=>{if(active)setLoadError(true)});return()=>{active=false}},[revision]);
 
 async function join(){
  if(lock.current)return;lock.current=true;setBusy(true);setError('');
  try{const {error}=await rpc('join_contributor_invite',{p_token:code.trim()});if(error)throw error;setCode('');setRevision(n=>n+1)}catch{setError('Katılım kodu geçersiz veya süresi dolmuş.')}finally{lock.current=false;setBusy(false)}
 }
 return <section className="card"><h2>Katkı verdiğim görevler</h2><p className="small muted">Görev sahipliği ve puanlar değişmez.</p><form onSubmit={e=>{e.preventDefault();void join()}}><label>Katılım kodu<input value={code} onChange={e=>setCode(e.target.value)} maxLength={64} autoComplete="off" spellCheck={false} /></label><button type="submit" disabled={busy||!/^[a-f0-9]{64}$/.test(code.trim())}>Göreve katkı ver</button></form>{error&&<p role="alert">{error}</p>}{loadError?<p role="alert">Görevler yüklenemedi. <button type="button" onClick={()=>setRevision(n=>n+1)}>Yeniden dene</button></p>:rows===null?<p role="status">Görevler yükleniyor…</p>:rows.length===0?<p>Henüz katkı verdiğiniz görev yok.</p>:rows.map(row=><details key={row.id}><summary>{row.title}</summary><p>{row.description}</p><TaskContributors taskId={row.id} rpc={rpc}/></details>)}</section>
}
