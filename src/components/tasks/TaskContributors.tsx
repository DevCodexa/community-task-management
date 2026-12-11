import {useEffect,useState} from 'react';
type Member={id:string;name:string;avatar?:string|null};
type Context={members:Member[];candidates:Member[];can_manage:boolean;me:string};
export type ContributorRpc=(name:string,args?:Record<string,unknown>)=>PromiseLike<{data:any;error:any}>;
export function TaskContributors({taskId,rpc}:{taskId:string;rpc:ContributorRpc}){
 return <ContributorPanel key={taskId} taskId={taskId} rpc={rpc}/>;
}
function ContributorPanel({taskId,rpc}:{taskId:string;rpc:ContributorRpc}){
 const [context,setContext]=useState<Context|null>(null);
 const [error,setError]=useState('');
 const [selected,setSelected]=useState('');
 const [busy,setBusy]=useState(false);
 const [invite,setInvite]=useState('');
 const [retry,setRetry]=useState(0);
 const [loadFailed,setLoadFailed]=useState(false);
 useEffect(()=>{let active=true;setContext(null);setInvite('');setError('');setLoadFailed(false);void Promise.resolve(rpc('get_task_contributors',{p_task:taskId})).then(({data,error})=>{if(active){if(error||!data)setLoadFailed(true);else setContext(data)}}).catch(()=>{if(active)setLoadFailed(true)});return()=>{active=false}},[taskId,rpc,retry]);
 if(!context)return loadFailed?<p role="alert">Katkı verenler alınamadı. <button type="button" onClick={()=>setRetry(n=>n+1)}>Yeniden dene</button></p>:<p role="status">Katkı verenler yükleniyor…</p>;
 async function change(id:string,add:boolean){
  if(busy)return;setBusy(true);setError('');
  try{const {data,error}=await rpc('change_task_contributor',{p_task:taskId,p_member:id,p_add:add});if(error)throw error;setContext(data);setSelected('');}catch{setError('Katkı veren güncellenemedi.');}finally{setBusy(false)}
 }
 async function createInvite(){
  if(busy)return;setBusy(true);setError('');
  try{const {data,error}=await rpc('create_contributor_invite',{p_task:taskId});if(error||typeof data!=='string')throw Error();setInvite(data);}catch{setError('Davet oluşturulamadı.');}finally{setBusy(false)}
 }
 return <section aria-label="Katkı verenler" style={{display:'grid',gap:8,fontSize:12,borderTop:'1px solid var(--border-color,#dce4ef)',paddingTop:12}}>
 <strong>Katkı verenler ({context.members.length})</strong>
 {context.members.map(member=><div key={member.id} style={{display:'flex',alignItems:'center',gap:8}}>{member.avatar&&<img src={member.avatar} alt="" referrerPolicy="no-referrer" width={20} height={20} style={{borderRadius:'50%',objectFit:'cover'}}/>}<span>{member.name}</span>{(context.can_manage||member.id===context.me)&&<button type="button" disabled={busy} onClick={()=>void change(member.id,false)}>Çıkar</button>}</div>)}
 {context.can_manage&&<><div style={{display:'flex',gap:6,flexWrap:'wrap'}}><select aria-label="Katkı veren seç" value={selected} onChange={e=>setSelected(e.target.value)} style={{background:'var(--bg-card,#fff)',color:'var(--text-primary,#17253e)',border:'1px solid var(--border-color,#b5c3d5)',borderRadius:6,padding:6}}><option value="">Üye seç</option>{context.candidates.map(m=><option value={m.id} key={m.id}>{m.name}</option>)}</select><button type="button" disabled={!selected||busy} onClick={()=>void change(selected,true)}>Ekle</button><button type="button" disabled={busy} onClick={()=>void createInvite()}>Katılım kodu oluştur</button></div>{invite&&<><input aria-label="Tek kullanımlık katılım kodu" readOnly value={invite} onFocus={e=>e.target.select()}/><p>Bu kodu katkı verecek üyeye iletin. 24 saat geçerlidir, tek kullanımlıktır.</p></>}</>}
 {error&&<p role="alert">{error}</p>}</section>
}
