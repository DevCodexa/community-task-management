import {StoredPhoto} from '../StoredPhoto';
import {useEffect,useRef,useState} from 'react';
import {TaskComments} from './TaskComments';
import './contributor-picker.css';
type Member={id:string;name:string;avatar?:string|null};
type Context={members:Member[];candidates:Member[];can_manage:boolean;me:string};
export type ContributorRpc=(name:string,args?:Record<string,unknown>)=>PromiseLike<{data:any;error:any}>;
export function TaskContributors({taskId,rpc}:{taskId:string;rpc:ContributorRpc}){
 return <TaskConversation key={taskId} taskId={taskId} rpc={rpc}/>;
}
function TaskConversation({taskId,rpc}:{taskId:string;rpc:ContributorRpc}){
 const [revision,setRevision]=useState(0);
 return <><ContributorPanel key={revision} taskId={taskId} rpc={rpc}/><TaskComments taskId={taskId} rpc={rpc} onSaved={()=>setRevision(n=>n+1)}/></>;
}
function ContributorPanel({taskId,rpc}:{taskId:string;rpc:ContributorRpc}){
 const [context,setContext]=useState<Context|null>(null);
 const [error,setError]=useState('');
 const [selected,setSelected]=useState<string[]>([]);
 const [search,setSearch]=useState('');
 const picker=useRef<HTMLDetailsElement>(null);
 const [busy,setBusy]=useState(false);
 const lock=useRef(false);
 const [retry,setRetry]=useState(0);
 const [loadFailed,setLoadFailed]=useState(false);
 useEffect(()=>{let active=true;setContext(null);setError('');setLoadFailed(false);void Promise.resolve(rpc('get_task_contributors',{p_task:taskId})).then(({data,error})=>{if(active){if(error||!data)setLoadFailed(true);else setContext(data)}}).catch(()=>{if(active)setLoadFailed(true)});return()=>{active=false}},[taskId,rpc,retry]);
 if(!context)return loadFailed?<p role="alert">Katkı verenler alınamadı. <button type="button" onClick={()=>setRetry(n=>n+1)}>Yeniden dene</button></p>:<p role="status">Katkı verenler yükleniyor…</p>;
 async function change(id:string,add:boolean){
  if(lock.current)return;lock.current=true;setBusy(true);setError('');
  try{const {data,error}=await rpc('change_task_contributor',{p_task:taskId,p_member:id,p_add:add});if(error||!data)throw Error('Contributor context unavailable');setContext(data);setSelected(prev=>prev.filter(x=>x!==id));}catch{setError('Katkı veren güncellenemedi.');}finally{lock.current=false;setBusy(false)}
 }
 async function addSelected(){
  if(lock.current||!selected.length)return;lock.current=true;setBusy(true);setError('');
  try{for(const id of selected){const {data,error}=await rpc('change_task_contributor',{p_task:taskId,p_member:id,p_add:true});if(error||!data)throw Error();setContext(data);setSelected(prev=>prev.filter(x=>x!==id));}if(picker.current)picker.current.open=false;setSearch('');}catch{setError('Bazı üyeler eklenemedi. Kalan seçimleri yeniden deneyin.');}finally{lock.current=false;setBusy(false)}
 }
 return <section aria-label="Katkı verenler" style={{display:'grid',gap:8,fontSize:12,borderTop:'1px solid var(--border-color,#dce4ef)',paddingTop:12}}>
 <strong>Katkı verenler ({context.members.length})</strong>
 <div className="contributor-avatars">{context.members.map(member=><div key={member.id} className="contributor-avatar-wrap" title={member.name}><span className="contributor-avatar" tabIndex={0} aria-label={member.name}>{member.name.trim().split(/\s+/).slice(0,2).map(n=>n[0]).join('').toLocaleUpperCase('tr-TR')}{member.avatar&&<StoredPhoto src={member.avatar} alt="" referrerPolicy="no-referrer" onError={e=>{e.currentTarget.style.display='none'}}/>}</span>{(context.can_manage||member.id===context.me)&&<button className="contributor-remove" type="button" aria-label={member.name+' katkısını kaldır'} disabled={busy} onClick={()=>void change(member.id,false)}>×</button>}</div>)}</div>
 {context.can_manage&&<div className="contributor-actions"><details ref={picker} className="contributor-picker"><summary>Katkı veren seç ({selected.length})</summary><div className="contributor-options"><input type="search" aria-label="Katkı veren ara" placeholder="Üye ara…" value={search} disabled={busy} onChange={e=>setSearch(e.target.value)}/><div className="contributor-option-list">{context.candidates.filter(m=>!context.members.some(x=>x.id===m.id)&&m.name.toLocaleLowerCase('tr-TR').includes(search.trim().toLocaleLowerCase('tr-TR'))).map(m=><label key={m.id}><input type="checkbox" checked={selected.includes(m.id)} disabled={busy} onChange={e=>setSelected(prev=>e.target.checked?[...prev,m.id]:prev.filter(id=>id!==m.id))}/><span>{m.name}</span></label>)}</div></div></details><button type="button" disabled={!selected.length||busy} onClick={()=>void addSelected()}>Seçilenleri ekle</button></div>}
 {error&&<p role="alert">{error}</p>}</section>
}
