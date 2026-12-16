import { useEffect, useRef, useState } from 'react';
import type { FullEvent } from '../../types/event';
import { useUserProfile } from '../../context/UserProfileContext';
import { supabase } from '../../lib/supabase';
import { Camera,CheckCircle2,Ticket,XCircle } from 'lucide-react';
import { parseTicketCode } from '../../lib/ticketCode';
import { EventTypePicker } from './EventTypePicker';
import { AttendanceSummary } from './AttendanceSummary';
import { ExternalParticipantRoster } from './ExternalParticipantRoster';
type QrDetector = {detect(source: HTMLVideoElement): Promise<{rawValue:string}[]>};
const messages:Record<string,string>={checked_in:'Giriş kaydedildi.',already_checked_in:'Bu bilet daha önce kullanılmış.',invalid_ticket:'Bu etkinlik için geçerli bilet bulunamadı.',revoked:'Bilet iptal edildi.',already_revoked:'Bilet zaten iptal edilmiş.',event_unavailable:'Etkinlik kapalı veya iptal edilmiş.',not_open:'Etkinlik giriş saati henüz başlamadı.',ended:'Etkinlik sona erdi.',self_checkin_forbidden:'Kendi girişinizi kaydedemezsiniz. Başka bir görevliye başvurun.'};
export function TicketDesk({events}:{events:FullEvent[]}) {
 const {user,profile}=useUserProfile();
 return user&&profile?<Desk key={user.id} events={events} userId={user.id} admin={['Admin','Super Admin'].includes(profile.system_role)}/>:null;
}
function Desk({events,userId,admin}:{events:FullEvent[];userId:string;admin:boolean}) {
 const [eventId,setEventId]=useState(''),[revision,setRevision]=useState(0);
 const selected=events.find(e=>e.id===eventId);
 return <section className="my-6 space-y-4 text-[var(--text-primary)]"><h2 className="text-xl font-semibold">Bilet giriş kontrolü</h2><p className="my-2 text-sm">Yalnızca yöneticiler ve seçili etkinliğe atanmış görevliler giriş kaydedebilir.</p><EventTypePicker events={events} value={eventId} onChange={id=>{setEventId(id);setRevision(0)}}/>{selected?<><div className="glass-card rounded-2xl border border-[var(--border-color)] p-4"><h3 className="font-semibold">{selected.title}</h3><p className="mt-1 text-sm text-[var(--text-secondary)]">{new Date(selected.start_date).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul'})}</p></div><Scan key={eventId} eventId={eventId} userId={userId} admin={admin} onChanged={()=>setRevision(n=>n+1)}/><AttendanceSummary key={'summary:'+eventId} eventId={eventId} revision={revision}/>{admin&&<ExternalParticipantRoster key={'roster:'+eventId} eventId={eventId} revision={revision}/>}</>:<div className="glass-card rounded-2xl p-8 text-center text-sm text-[var(--text-secondary)]">Bilet giriş kontrolü için etkinlik seçin.</div>}</section>;
}
function Scan({eventId,userId,admin,onChanged}:{eventId:string;userId:string;admin:boolean;onChanged:()=>void}) {
 const [code,setCode]=useState(''),[pending,setPending]=useState(false),[confirm,setConfirm]=useState(false),[message,setMessage]=useState(''),[name,setName]=useState(''),[checkedAt,setCheckedAt]=useState(''),[manual,setManual]=useState(true),[scanned,setScanned]=useState('');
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
    async function scan(){if(!active)return;try{const found=await detector.detect(video!);if(!active||busy.current)return;const value=found.find(v=>parseTicketCode(v.rawValue));if(value){setCode(value.rawValue);setScanned(value.rawValue);setManual(false);setCheckedAt('');setConfirm(false);setMessage('QR okundu. Girişi kaydet düğmesine basın.');setName('');setCamera(false);return;}}catch{/* Retry while camera is active. */}if(active)timer=setTimeout(()=>void scan(),250);}
    void scan();
   }catch{if(active){setCameraMessage('Kamera açılamadı. İzinleri kontrol edin veya elle giriş yapın.');setCamera(false);}}
  }
  void start();return()=>{active=false;if(timer!==undefined)clearTimeout(timer);stream?.getTracks().forEach(t=>t.stop());};
 },[camera]);
 useEffect(()=>{if(!pending)inputRef.current?.focus();},[pending]);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 async function run(revoke=false) {
  if(busy.current)return;setCamera(false);const reference=parseTicketCode(code);
  if(!reference){setMessage('Geçerli bilet QR kodunu veya referansını girin.');return;}
  busy.current=true;setPending(true);setMessage('');setName('');setCheckedAt('');
  try{const {data,error}=await supabase.rpc(revoke?'revoke_event_ticket':'check_in_event_ticket',{p_event_id:eventId,p_reference:reference,p_expected_user_id:userId});
   if(alive.current){setMessage(error?'İşlem yapılamadı. Etkinlik yetkinizi ve bağlantınızı kontrol edin.':messages[data?.status]??'İşlem sonucu alınamadı.');setName(error?'':data?.name??'');setCheckedAt(error?'':data?.checked_in_at??'');setConfirm(false);if(!error&&['checked_in','already_checked_in','revoked','already_revoked'].includes(data?.status))onChanged();if(!error&&['checked_in','revoked'].includes(data?.status)){setCode('');setScanned('');}}
  }catch{if(alive.current)setMessage('Bağlantı kurulamadı. Yeniden deneyin.');}finally{busy.current=false;if(alive.current)setPending(false);}
 }
 return <form className="glass-card mt-4 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-5" onSubmit={e=>{e.preventDefault();void run();}}><fieldset disabled={pending}><button type="button" className="mb-3 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-ice-500/30 bg-ice-500/15 p-3 font-medium text-ice-400" onClick={()=>{setCameraMessage('');setConfirm(false);setCamera(v=>!v);}} ><Camera className="h-5 w-5"/>{camera?'Kamerayı kapat':'Kamerayla QR kodu okut'}</button>{camera&&<video ref={videoRef} muted playsInline className="mb-2 max-h-64 w-full rounded"/>}{cameraMessage&&<p role="status">{cameraMessage}</p>}<div className="grid gap-3 sm:grid-cols-2"><div className="rounded-lg border border-[var(--border-color)] p-3"><p className="text-xs text-[var(--text-secondary)]">QR okuyucu çıktısı</p><p className="mt-1 break-all text-sm">{scanned||'Henüz QR okunmadı'}</p></div><label className="block text-sm">Bilet referansı<input ref={inputRef} className="mt-1 block w-full rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] p-3" required maxLength={64} aria-label="Bilet referansı" readOnly={!manual} autoComplete="off" value={code} onChange={e=>{setCode(e.target.value);setScanned('');setConfirm(false);setMessage('');setName('');setCheckedAt('');}}/></label></div><label className="my-3 flex items-center gap-2 text-sm"><input type="checkbox" checked={manual} onChange={e=>setManual(e.target.checked)}/>Bilet referansını manuel gir</label><button type="submit" className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-3 font-medium text-white disabled:opacity-50" disabled={!parseTicketCode(code)||pending} ><CheckCircle2 className="h-4 w-4"/>{pending?'Kontrol ediliyor…':'Girişi kaydet'}</button>
 {admin&&<button type="button" className="ml-2 inline-flex items-center gap-2 rounded-lg border border-red-500/30 px-4 py-3 text-red-400 disabled:opacity-50" disabled={!parseTicketCode(code)||pending} onClick={()=>{setCamera(false);setConfirm(true);}}><XCircle className="h-4 w-4"/>Bileti iptal et</button>}
 {confirm&&<div role="group" aria-label="Bilet iptal onayı"><p>Bilet kalıcı olarak iptal edilecek ve kontenjan serbest bırakılacak.</p><button type="button" className="p-3 underline" onClick={()=>void run(true)}>Evet, bileti iptal et</button><button type="button" className="p-3" onClick={()=>setConfirm(false)}>Vazgeç</button></div>}
 </fieldset>{message&&<section role="status" className="my-3 rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] p-3"><p className="flex items-center gap-2 font-medium"><Ticket className="h-4 w-4"/>{message}</p>{name&&<p className="mt-1 font-medium">{name}</p>}{checkedAt&&<p className="text-xs">Giriş tarihi: {new Date(checkedAt).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul'})}</p>}</section>}</form>;
}
