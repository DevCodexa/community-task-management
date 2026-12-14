import {useRef,useState} from 'react';
import './task-delivery.css';
import type {PortalTask} from './types';
import {client} from './client';
import {safeResourceUrl} from './resourceUrl';

export function TaskDelivery({task,onRefresh}:{task:PortalTask;onRefresh:()=>void}){
 return <TaskDeliveryForm key={task.id+':'+task.status+':'+String(task.archived)} task={task} onRefresh={onRefresh}/>;
}
function TaskDeliveryForm({task,onRefresh}:{task:PortalTask;onRefresh:()=>void}){
 const [link,setLink]=useState(task.delivery_url??'');
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [notice,setNotice]=useState('');
 const [submitted,setSubmitted]=useState(false);
 const inFlight=useRef(false);
 // Missing capability indicates a pre-migration profile; fail closed.
 if(typeof task.requires_delivery_link!=='boolean')return <p role="status" className="small muted">Görev teslimi şu anda kullanılamıyor. Yöneticinizin görev teslimi veritabanı güncellemesini tamamlaması gerekiyor.</p>;
 const isBacklog=!task.archived&&task.status==='backlog';
 const active=!task.archived&&['backlog','started','in_progress'].includes(task.status??'');
 const delivered=safeResourceUrl(task.delivery_url);
 async function transition(action:'start'|'complete'){
  if(inFlight.current||submitted)return;
  const value=link.trim();
  if(action==='complete'&&(value&&!safeResourceUrl(value))){
   setError('Geçerli bir HTTPS teslim bağlantısı girin.');return;
  }
  inFlight.current=true;setBusy(true);setError('');setNotice('');
  try{
   const {error:failure}=await client.rpc('transition_own_task',{p_task_id:task.id,p_action:action,p_delivery_url:action==='complete'?value||null:null});
   if(failure){const message=failure.code==='PGRST202'||failure.code==='42883'?'Görev teslimi henüz etkin değil. Yöneticinize bildirin.':failure.code==='42501'?'Bu görev için işlem yetkiniz yok.':failure.code==='22023'?'Görev durumu veya teslim bağlantısı geçersiz. Bilgileri yenileyip tekrar deneyin.':'Görev işlemi tamamlanamadı. Tekrar deneyin.';throw new Error(message);}
   setSubmitted(true);
   setNotice(action==='start'?'Görev başlatıldı.':'Görev teslim edildi.');
   onRefresh();
  }catch(err){setError(err instanceof Error?err.message:'İşlem tamamlanamadı.');}
  finally{inFlight.current=false;setBusy(false)}
 }
 return <section className="task-delivery">
  {delivered&&<p><a className="task-link" href={delivered} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">Teslim bağlantısını aç ↗</a></p>}
  {error&&<p role="alert" className="error">{error}</p>}{notice&&<p role="status">{notice}</p>}
  {isBacklog&&<button className="primary" disabled={busy||submitted} onClick={()=>void transition('start')}>{busy?'Başlatılıyor…':'İşe başla'}</button>}
  {active&&<form onSubmit={e=>{e.preventDefault();void transition('complete')}}>
   <label htmlFor="delivery-url">Teslim bağlantısı (isteğe bağlı)</label>
   <input id="delivery-url" type="url" maxLength={2048} placeholder="https://…" value={link} disabled={busy||submitted} onChange={e=>setLink(e.target.value)}/>
   <button className="primary" type="submit" disabled={busy||submitted}>{busy?'Teslim ediliyor…':'Görevi tamamla'}</button>
  </form>}
  {!isBacklog&&!active&&<p className="small muted">Son onay ve arşivleme yöneticiye aittir.</p>}
 </section>
}
