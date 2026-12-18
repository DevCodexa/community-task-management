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
 const lock=useRef(false),alive=useRef(false);
 useEffect(()=>{alive.current=true;window.history.replaceState(null,'','/task/view');return()=>{alive.current=false}},[]);
 async function open(){
  if(lock.current||!['ready','error'].includes(state)||!token.current)return;lock.current=true;setState('pending');
  try{const {data,error}=await client.rpc('read_task_mail_link',{p_token:token.current});if(!alive.current)return;if(error){setState('error');return}token.current='';if(!data||typeof data.title!=='string'){setState('invalid');return}
   if(typeof data.task_id==='string'&&/^[0-9a-f-]{36}$/i.test(data.task_id)){window.location.replace('/?task='+encodeURIComponent(data.task_id));return}
   setTask(data);setState('opened');
  }catch{if(alive.current)setState('error')}finally{lock.current=false}
 }
 return <main className="portal-main"><section className="card" aria-label="Görev detayı"><img className="ttc-task-preview-logo" src="/branding/ttc-logo.png" alt="TTC"/><p className="eyebrow">Turkish Tech Community · Görev Yöneticisi</p>{task?<><h1>{task.title}</h1><p className="task-description">{task.description||'Açıklama bulunmuyor.'}</p><p>Durum: {labels[task.status??'']??'—'}</p><p>Son tarih: {formatTaskDate(task.deadline)} · İstanbul</p><p>Puan: {task.points??0}</p><GoogleCalendarLink kind="task" title={task.title} deadline={task.deadline}/><p className="small muted">Bu tek kullanımlık bağlantı yalnız bu görevi görüntüler. Bu bağlantı diğer görevlere veya yönetim paneline erişim sağlamaz.</p></>:state==='invalid'?<><h1>Görev bağlantısı kullanılamıyor</h1><p>Bağlantı kullanılmış, geçersiz, süresi dolmuş, görev değişmiş veya farklı bir hesapla oturum açılmış olabilir.</p></>:<><h1>Görevinizi açın</h1><p className="small muted">Bu bağlantı yalnızca e-postada belirtilen göreve erişim verir ve bir kez kullanılabilir. Farklı bir hesapla oturum açıksa önce doğru hesabınıza geçin. Yeni e-posta gerekmez.</p>{state==='error'&&<p role="alert">Bağlantı doğrulanamadı. Tekrar deneyin veya görevin güncel bağlantısını yöneticinizden isteyin.</p>}<button type="button" className="primary" disabled={state==='pending'} onClick={()=>void open()}>{state==='pending'?'Görev açılıyor…':'Görevi görüntüle'}</button></>}</section></main>
}
