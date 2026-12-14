import {useEffect,useRef,useState} from 'react';
import {client} from './client';
import {formatTaskDate} from './taskTiming';
type TaskPreview={title:string;description?:string|null;status?:string;deadline?:string|null;points?:number};
const labels:Record<string,string>={backlog:'Yapılacak',started:'Başlandı',in_progress:'Devam ediyor',completed:'Tamamlandı',done:'Bitti'};
export function SharedTask(){
 const token=useRef(new URLSearchParams(window.location.hash.slice(1)).get('access')??'');
 const [task,setTask]=useState<TaskPreview|null>(null);
 const [loading,setLoading]=useState(true);
 const [networkError,setNetworkError]=useState(false);
 const [attempt,setAttempt]=useState(0);
 useEffect(()=>{
   window.history.replaceState(null,'','/task/view');
   let active=true;
   setLoading(true);setNetworkError(false);setTask(null);
   if(!/^[0-9a-f]{64}$/.test(token.current)){setLoading(false);return;}
   void Promise.resolve(client.rpc('read_task_mail_link',{p_token:token.current})).then(({data,error})=>{
      if(!active)return;
      if(!error&&data&&typeof data.title==='string')setTask(data);
      if(error)setNetworkError(true);
      setLoading(false);
   }).catch(()=>{if(active){setNetworkError(true);setLoading(false)}});
   return()=>{active=false};
 },[attempt]);
 return <main className="portal-main"><section className="card" aria-label="Görev detayı"><p className="eyebrow">Turkish Tech Community · Görev Yöneticisi</p>{loading?<p role="status">Görev açılıyor…</p>:task?<><h1>{task.title}</h1><p className="task-description">{task.description||'Açıklama bulunmuyor.'}</p><p>Durum: {labels[task.status??'']??'—'}</p><p>Son tarih: {formatTaskDate(task.deadline)} · İstanbul</p><p>Puan: {task.points??0}</p><p className="small muted">Bu bağlantı yalnız bu görevi görüntüler. Görevi değiştirmek veya diğer görevleri görmek için normal üye girişi gerekir.</p></>:<><h1>{networkError?'Görev yüklenemedi':'Görev bağlantısı kullanılamıyor'}</h1><p>{networkError?'Bağlantı hatası oluştu. E-postadaki bağlantıyı yeniden açın.':'Bağlantı geçersiz, süresi dolmuş veya görevin ataması değişmiş olabilir. E-postadaki güncel bağlantıyı açın.'}</p>{networkError&&<button type="button" onClick={()=>setAttempt(n=>n+1)}>Tekrar dene</button>}<a href="/">Üye paneline git</a></>}</section></main>
}
