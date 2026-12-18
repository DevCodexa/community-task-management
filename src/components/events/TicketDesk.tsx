import { useEffect, useRef, useState } from 'react';
import type { FullEvent } from '../../types/event';
import { useUserProfile } from '../../context/UserProfileContext';
import { supabase } from '../../lib/supabase';
import { Camera,CheckCircle2,Ticket } from 'lucide-react';
import { parseTicketCode } from '../../lib/ticketCode';
import { EventTypePicker } from './EventTypePicker';
import { AttendanceSummary } from './AttendanceSummary';
import { CheckinTable } from './CheckinTable';
type QrDetector = {detect(source: HTMLVideoElement): Promise<{rawValue:string}[]>};
const messages:Record<string,string>={checked_in:'Giriş kaydedildi.',already_checked_in:'Bu bilet daha önce kullanılmış.',invalid_ticket:'Bu etkinlik için geçerli bilet bulunamadı.',revoked:'Bilet iptal edildi.',already_revoked:'Bilet zaten iptal edilmiş.',event_unavailable:'Etkinlik kapalı veya iptal edilmiş.',not_open:'Etkinlik giriş saati henüz başlamadı.',ended:'Etkinlik sona erdi.',self_checkin_forbidden:'Kendi girişinizi kaydedemezsiniz. Başka bir görevliye başvurun.'};
export function TicketDesk({events,onView,onDelete}:{events:FullEvent[];onView?:(event:FullEvent)=>void;onDelete?:(id:string)=>void}) {
 const {user,profile}=useUserProfile();
 return user&&profile?<Desk key={user.id} events={events} userId={user.id} admin={['Admin','Super Admin'].includes(profile.system_role)} onView={onView} onDelete={onDelete}/>:null;
}
function Desk({events,userId,admin,onView,onDelete}:{events:FullEvent[];userId:string;admin:boolean;onView?:(event:FullEvent)=>void;onDelete?:(id:string)=>void}) {
 const [eventId,setEventId]=useState(''),[revision,setRevision]=useState(0);
 const selected=events.find(e=>e.id===eventId);
 return <section className="my-6 min-w-0 space-y-4 text-[var(--text-primary)]"><h2 className="text-xl font-semibold">Bilet giriş kontrolü</h2><p className="my-2 text-sm">Yalnızca yöneticiler ve seçili etkinliğe atanmış görevliler giriş kaydedebilir.</p><EventTypePicker events={events} value={eventId} onChange={id=>{setEventId(id);setRevision(0)}} onView={admin?onView:undefined} onDelete={admin?onDelete:undefined}/>{selected?<><div className="glass-card rounded-2xl border border-[var(--border-color)] p-4"><h3 className="font-semibold">{selected.title}</h3><p className="mt-1 text-sm text-[var(--text-secondary)]">{new Date(selected.start_date).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul'})}</p></div><Scan key={eventId} eventId={eventId} userId={userId} onChanged={()=>setRevision(n=>n+1)}/><AttendanceSummary key={'summary:'+eventId} eventId={eventId} revision={revision}/><CheckinTable key={'checkin:'+eventId} eventId={eventId} revision={revision} admin={admin} onChanged={()=>setRevision(n=>n+1)}/></>:<div className="glass-card rounded-2xl p-8 text-center text-sm text-[var(--text-secondary)]">Bilet giriş kontrolü için etkinlik seçin.</div>}</section>;
}
function Scan({eventId,userId,onChanged}:{eventId:string;userId:string;onChanged:()=>void}) {
 const [code,setCode]=useState(''),[pending,setPending]=useState(false),[message,setMessage]=useState(''),[name,setName]=useState(''),[checkedAt,setCheckedAt]=useState(''),[manual,setManual]=useState(false),[scanned,setScanned]=useState('');
 const busy=useRef(false),alive=useRef(false);
 const inputRef=useRef<HTMLInputElement>(null);
 const videoRef=useRef<HTMLVideoElement>(null);
 const [camera,setCamera]=useState(false),[cameraMessage,setCameraMessage]=useState('');
 useEffect(()=>{
  if(!camera)return;
  let active=true,stream:MediaStream|undefined,timer:ReturnType<typeof setTimeout>|undefined;
  const Detector=(window as unknown as {BarcodeDetector?:new(options:{formats:string[]})=>QrDetector}).BarcodeDetector;
  if(!Detector||!navigator.mediaDevices?.getUserMedia){setCameraMessage('Bu tarayıcı kamera ile QR okumayı desteklemiyor. Bilet kodunu elle girin.');setCamera(false);return;}
  async function start(){
   try{
    const detector=new (Detector!)({formats:['qr_code']});
    const acquired=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});
    if(!active){acquired.getTracks().forEach(t=>t.stop());return;}
    stream=acquired;const video=videoRef.current;if(!video)throw new Error();video.srcObject=stream;await video.play();
    async function scan(){if(!active)return;try{const found=await detector.detect(video!);if(!active||busy.current)return;const value=found.find(v=>parseTicketCode(v.rawValue));if(value){setCode(value.rawValue);setScanned(value.rawValue);setManual(false);setCheckedAt('');setMessage('QR okundu. Girişi kaydet düğmesine basın.');setName('');setCamera(false);return;}}catch{/* Retry while camera is active. */}if(active)timer=setTimeout(()=>void scan(),250);}
    void scan();
   }catch{if(active){setCameraMessage('Kamera açılamadı. İzinleri kontrol edin veya elle giriş yapın.');setCamera(false);}}
  }
  void start();return()=>{active=false;if(timer!==undefined)clearTimeout(timer);stream?.getTracks().forEach(t=>t.stop());};
 },[camera]);
 useEffect(()=>{if(!pending)inputRef.current?.focus();},[pending]);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 async function run() {
  if(busy.current)return;setCamera(false);const reference=parseTicketCode(code);
  if(!reference){setMessage('Geçerli bilet QR kodunu veya referansını girin.');return;}
  busy.current=true;setPending(true);setMessage('');setName('');setCheckedAt('');
  try{const {data,error}=await supabase.rpc('check_in_event_ticket',{p_event_id:eventId,p_reference:reference,p_expected_user_id:userId});
   if(alive.current){setMessage(error?'İşlem yapılamadı. Etkinlik yetkinizi ve bağlantınızı kontrol edin.':messages[data?.status]??'İşlem sonucu alınamadı.');setName(error?'':data?.name??'');setCheckedAt(error?'':data?.checked_in_at??'');if(!error&&['checked_in','already_checked_in'].includes(data?.status))onChanged();if(!error&&['checked_in'].includes(data?.status)){setCode('');setScanned('');}}
  }catch{if(alive.current)setMessage('Bağlantı kurulamadı. Yeniden deneyin.');}finally{busy.current=false;if(alive.current)setPending(false);}
 }
 return <form className="glass-card rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-3 sm:p-5" onSubmit={e=>{e.preventDefault();void run()}}><fieldset disabled={pending} className="space-y-4"><div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-ice-500/30 bg-ice-500/5 p-3 text-center sm:p-6"><Camera className="h-9 w-9 text-ice-400"/><h3 className="text-sm font-semibold">Giriş biletini okutun</h3><p className="text-xs text-[var(--text-secondary)]">Katılımcının kişisel QR biletini kameraya gösterin.</p><button type="button" className="inline-flex items-center gap-2 rounded-xl border border-ice-500/30 bg-ice-500/15 px-5 py-3 text-sm font-semibold text-ice-400" onClick={()=>{setCameraMessage('');setCamera(v=>!v)}}><Camera className="h-4 w-4"/>{camera?'Kamerayı kapat':'QR okut'}</button>{camera&&<video ref={videoRef} muted playsInline className="max-h-[50dvh] w-full max-w-full rounded-lg object-contain"/>}{cameraMessage&&<p role="status" className="text-xs">{cameraMessage}</p>}{scanned&&<p className="text-sm text-emerald-400">QR başarıyla okundu.</p>}</div><button type="button" aria-expanded={manual} className="text-xs font-medium text-[var(--text-secondary)] underline" onClick={()=>setManual(v=>!v)}>Fiziksel okuyucu / elle kod gir</button>{manual&&<label className="block text-sm">Bilet referansı<input ref={inputRef} className="mt-2 block w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] px-4 py-3" maxLength={64} aria-label="Bilet referansı" autoComplete="off" value={code} onChange={e=>{setCode(e.target.value);setScanned('');setMessage('');setName('');setCheckedAt('')}}/></label>}<div className="flex justify-end border-t border-[var(--border-color)] pt-4"><button type="submit" disabled={!parseTicketCode(code)||pending} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 sm:w-auto text-sm font-semibold text-white disabled:opacity-40"><CheckCircle2 className="h-4 w-4"/>{pending?'Kontrol ediliyor…':'Girişi kaydet'}</button></div></fieldset>{message&&<section role="status" className="mt-4 rounded-xl border border-[var(--border-color)] p-4"><p className="flex items-center gap-2 font-medium"><Ticket className="h-4 w-4"/>{message}</p>{name&&<p className="mt-2 text-sm">{name}</p>}{checkedAt&&<p className="text-xs">Giriş: {new Date(checkedAt).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul'})}</p>}</section>}</form>;
}
