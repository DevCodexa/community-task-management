import {GoogleCalendarLink} from '../../../src/components/calendar/GoogleCalendarLink';
import './calendar-action.css';
import './branding.css';
import {useEffect,useRef,useState} from 'react';
import {client} from './client';
import {formatTaskDate} from './taskTiming';
type TaskPreview={title:string;description?:string|null;status?:string;deadline?:string|null;points?:number;task_id?:string};
const labels:Record<string,string>={backlog:'Yapılacak',started:'Başlandı',in_progress:'Devam ediyor',completed:'Tamamlandı',done:'Bitti'};
export function SharedTask(){
 const token=useRef(new URLSearchParams(window.location.hash.slice(1)).get('access')??'');
 const [task,setTask]=useState<TaskPreview|null>(null),[state,setState]=useState<'ready'|'pending'|'invalid'|'error'|'opened'>(()=>/^[0-9a-f]{64}$/.test(token.current)?'ready':'invalid');
 const request=useRef<Promise<{data:any;error:any}>|null>(null);
 const [attempt,setAttempt]=useState(0);
 useEffect(()=>{
  window.history.replaceState(null,'','/task/view');
  if(!/^[0-9a-f]{64}$/.test(token.current))return;
  let active=true;setState('pending');
  if(!request.current)request.current=Promise.resolve(client.rpc('read_task_mail_link',{p_token:token.current}));
  void request.current.then(({data,error})=>{
   if(!active)return;
   if(error){request.current=null;setState('error');return}
   token.current='';
   if(!data||typeof data.title!=='string'){setState('invalid');return}
   if(typeof data.task_id==='string'&&/^[0-9a-f-]{36}$/i.test(data.task_id)){window.location.replace('/?task='+encodeURIComponent(data.task_id));return}
   setTask(data as TaskPreview);setState('opened');
  }).catch(()=>{if(active){request.current=null;setState('error')}});
  return()=>{active=false};
 },[attempt]);
 return <main className="portal-main"><section className="card" aria-label="Görev detayı"><img className="ttc-task-preview-logo" src="/branding/ttc-logo.png" alt="TTC"/><p className="eyebrow">Turkish Tech Community · Görev Yöneticisi</p>{task?<><h1>{task.title}</h1><p className="task-description">{task.description||'Açıklama bulunmuyor.'}</p><p>Durum: {labels[task.status??'']??'—'}</p><p>Son tarih: {formatTaskDate(task.deadline)} · İstanbul</p><p>Puan: {task.points??0}</p><GoogleCalendarLink kind="task" title={task.title} deadline={task.deadline}/><p className="small muted">Bu tek kullanımlık bağlantı yalnız bu görevi görüntüler. Bu bağlantı diğer görevlere veya yönetim paneline erişim sağlamaz.</p></>:state==='invalid'?<><h1>Görev bağlantısı kullanılamıyor</h1><p>Bağlantı kullanılmış, geçersiz, süresi dolmuş, görev değişmiş veya farklı bir hesapla oturum açılmış olabilir.</p></>:<>{state==='error'?<><h1>Görev açılamadı</h1><p role="alert">Bağlantı doğrulanamadı. Tekrar deneyin veya güncel bağlantıyı yöneticinizden isteyin.</p><button type="button" className="primary" onClick={()=>setAttempt(n=>n+1)}>Tekrar dene</button></>:<h1 role="status">Görev açılıyor…</h1>}</>}</section></main>
}
