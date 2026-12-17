import {useEffect,useRef,useState} from 'react';
import type {FullEvent} from '../../types/event';
import {useUserProfile} from '../../context/UserProfileContext';
import {supabase} from '../../lib/supabase';
import {getCommunitySettings} from '../../lib/supabaseCommunitySettings';
import {EventTypePicker} from './EventTypePicker';
import {Copy,ExternalLink,QrCode,CalendarDays} from 'lucide-react';
import {TicketQr} from './TicketQr';
import {memberPortalUrl} from '../../lib/memberPortalUrl';
import {publicEventContent,validEventConsent,publicationConsent,type EventConsent} from '../../lib/publicEventSettings';
type Page=EventConsent&{event_id:string;slug:string;title:string;summary:string;location:string;starts_at:string;ends_at:string;registration_closes_at:string;capacity:number|null;state:string};
export function PublicRegistrationAdmin({events}:{events:FullEvent[]}){
 const {user,profile}=useUserProfile();
 return user&&['Admin','Super Admin'].includes(profile?.system_role??'')?<Editor key={user.id} events={events}/>:null;
}
function Editor({events}:{events:FullEvent[]}){
 const [selected,setSelected]=useState('');const event=events.find(e=>e.id===selected);
 return <section className="my-6 space-y-4 text-[var(--text-primary)]"><h2 className="text-xl font-semibold">Dış katılımcı kaydı</h2><EventTypePicker events={events} value={selected} onChange={setSelected}/>{event?<PageEditor key={event.id} event={event}/>:<div className="glass-card rounded-2xl p-8 text-center text-sm text-[var(--text-secondary)]">Kayıt QR kodunu görüntülemek için etkinlik seçin.</div>}</section>;
}
function PageEditor({event}:{event:FullEvent}){
 const [saved,setSaved]=useState<Page|null>(null),[consent,setConsent]=useState<EventConsent>({privacy_url:'',consent_version:'',consent_text:''}),[loading,setLoading]=useState(true),[failed,setFailed]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[retry,setRetry]=useState(0),[consentFailed,setConsentFailed]=useState(false);
 const [legacyCapacity,setLegacyCapacity]=useState<number>(50),[legacyOpen,setLegacyOpen]=useState(false);
 const lock=useRef(false),alive=useRef(false);
 useEffect(()=>{let active=true;alive.current=true;setLoading(true);setFailed(false);setConsentFailed(false);setMessage('');
 void Promise.all([supabase.from('public_event_pages').select('*').eq('event_id',event.id).maybeSingle(),getCommunitySettings().then(value=>({value,failed:false})).catch(()=>({value:null,failed:true}))]).then(([res,cfg])=>{if(!active)return;if(res.error){setFailed(true);setMessage('Yayın bilgileri yüklenemedi.');return;}const p=res.data as Page|null;setSaved(p);setLegacyCapacity(p?.capacity??50);setLegacyOpen(p?.state==='open');setConsentFailed(cfg.failed);setConsent({privacy_url:cfg.value?.event_privacy_url??'',consent_version:cfg.value?.event_consent_version??'',consent_text:cfg.value?.event_consent_text??''});}).catch(()=>{if(active){setFailed(true);setMessage('Yayın bilgileri yüklenemedi.');}}).finally(()=>{if(active)setLoading(false);});
 return()=>{active=false;alive.current=false;};
 },[event.id,event.updated_at,retry]);
 const upgraded=typeof event.registration_open==='boolean',capacity=upgraded?event.registration_capacity??null:legacyCapacity;
 const open=upgraded?event.registration_open:legacyOpen;
 const ended=Date.parse(event.end_date)<=Date.now();
 const publicFields=publicEventContent(event,saved);
 const base=memberPortalUrl(import.meta.env.VITE_MEMBER_PORTAL_URL,import.meta.env.DEV);
 const policy=publicationConsent(saved,consent);
 const state=saved?.state==='cancelled'?'cancelled':open&&!ended?'open':'closed';
 async function publish(){
 if(lock.current||loading||failed)return;
 if(!saved||saved.state==='draft'){if(consentFailed){setMessage('Merkezi onay ayarları yüklenemedi. Tekrar deneyin.');return;}}
 if(!validEventConsent(policy)){setMessage('Kayıt sayfasını yayınlamak için Topluluk Ayarları > Etkinlik kayıt gizliliği bölümünü doldurun.');return;}
 if(capacity!==null&&(!Number.isInteger(capacity)||capacity<1||capacity>100000)){setMessage('Kontenjan 1–100000 arasında tam sayı olmalıdır.');return;}
 const fields:Page={event_id:event.id,slug:saved?.slug??'etkinlik-'+event.id.toLowerCase(),title:event.title.trim(),...publicFields,starts_at:event.start_date,ends_at:event.end_date,registration_closes_at:event.end_date,capacity,state,privacy_url:policy.privacy_url.trim(),consent_version:policy.consent_version.trim(),consent_text:policy.consent_text.trim()};
 lock.current=true;setBusy(true);setMessage('');
 try{const q=saved?supabase.from('public_event_pages').update(fields).eq('event_id',event.id):supabase.from('public_event_pages').insert(fields);const {data,error}=await q.select().maybeSingle();if(!alive.current)return;if(error||!data){setMessage(error?.message?.includes('Capacity cannot be below')?'Kontenjan mevcut katılımcı sayısının altına düşürülemez.':'Yayın kaydedilemedi. Etkinlik bilgilerini ve yetkinizi kontrol edin.');return;}setSaved(data);setMessage('Kayıt sayfası kaydedildi.');}catch{if(alive.current)setMessage('Bağlantı hatası. Yeniden deneyin.');}finally{lock.current=false;if(alive.current)setBusy(false);}
 }
 if(loading)return <p role="status">Kayıt sayfası yükleniyor…</p>;
 if(failed)return <div><p role="alert">{message}</p><button type="button" onClick={()=>setRetry(n=>n+1)}>Tekrar dene</button></div>;
 const url=saved&&saved.state!=='draft'&&base?base+'register/'+saved.slug:null;
 return <div className="space-y-4"><div className="glass-card rounded-2xl border border-[var(--border-color)] p-5"><h3 className="text-lg font-semibold">{event.title}</h3><p className="mt-2 flex items-center gap-2 text-sm text-[var(--text-secondary)]"><CalendarDays className="h-4 w-4"/>{new Date(event.start_date).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul'})} – {new Date(event.end_date).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul'})}</p><p className="mt-2 text-sm">Kontenjan: {capacity??'Sınırsız'} · {saved?.state==='cancelled'?'İptal edildi':open&&!ended?'Kayıt açık':'Kayıt kapalı'}</p>{publicFields.summary&&<p className="mt-2 whitespace-pre-wrap text-sm">{publicFields.summary}</p>}{publicFields.location&&<p className="mt-1 text-sm">{publicFields.location}</p>}</div>
 {url&&<div className="space-y-3 rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4"><h3 className="flex items-center gap-2 font-semibold"><QrCode className="h-5 w-5"/>Kayıt QR kodu</h3><TicketQr value={url} label="Etkinlik kayıt bağlantısı"/><div className="flex flex-wrap gap-2"><button type="button" className="inline-flex items-center gap-2 rounded-lg border border-[var(--border-color)] px-4 py-2" onClick={async()=>{try{await navigator.clipboard.writeText(url);setMessage('Bağlantı kopyalandı.')}catch{setMessage('Kopyalanamadı. Kayıt sayfasını açarak adresi kopyalayın.')}}}><Copy className="h-4 w-4"/>Bağlantıyı kopyala</button><a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-lg border border-ice-500/30 bg-ice-500/10 px-4 py-2 text-ice-400"><ExternalLink className="h-4 w-4"/>Kayıt sayfasını aç</a></div></div>}
 {!upgraded&&<div className="space-y-2 rounded-xl border border-[var(--border-color)] p-3"><p className="text-xs">Geçiş modu: ana etkinlik kayıt ayarları migration sonrası kullanılabilir.</p><label>Kontenjan <input type="number" min={1} max={100000} value={legacyCapacity} onChange={e=>setLegacyCapacity(Number(e.target.value))} className="rounded bg-coal-800 p-2"/></label><label className="block"><input type="checkbox" checked={legacyOpen} onChange={e=>setLegacyOpen(e.target.checked)}/> Kayıt açık</label></div>}
 {(!url||!upgraded)&&<button type="button" disabled={busy} className="rounded-lg bg-ice-500/20 px-4 py-2 disabled:opacity-50" onClick={()=>void publish()}>{busy?'Kaydediliyor…':url?'Kayıt ayarlarını kaydet':'Kayıt sayfasını oluştur'}</button>}
 {!url&&consentFailed?<p role="alert">Merkezi gizlilik/onay ayarları yüklenemedi. <button type="button" disabled={busy} onClick={()=>setRetry(n=>n+1)}>Tekrar dene</button></p>:!validEventConsent(policy)&&!url&&<p role="alert">Merkezi gizlilik/onay metni eksik. Süper Admin Topluluk Ayarları'ndan yapılandırmalıdır.</p>}{!base&&<p role="alert">Üye portalı adresi yapılandırılmamış.</p>}{message&&<p role="status">{message}</p>}</div>;
}
