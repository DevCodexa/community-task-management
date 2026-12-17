import {useEffect,useState} from 'react';
import type {FullEvent} from '../../types/event';
import {useUserProfile} from '../../context/UserProfileContext';
import {supabase} from '../../lib/supabase';
import {EventTypePicker} from './EventTypePicker';
import {Copy,ExternalLink,QrCode,CalendarDays} from 'lucide-react';
import {TicketQr} from './TicketQr';
import {memberPortalUrl} from '../../lib/memberPortalUrl';
import {publicEventContent,type EventConsent} from '../../lib/publicEventSettings';
import {TTC_PORTAL_ORIGIN} from '../../lib/portalLinks';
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
 const [saved,setSaved]=useState<Page|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState(''),[message,setMessage]=useState(''),[retry,setRetry]=useState(0);
 useEffect(()=>{let active=true;setLoading(true);setError('');setMessage('');void Promise.resolve(supabase.rpc('ensure_public_event_page',{p_event_id:event.id})).then(({data,error})=>{if(!active)return;if(error||!data?.slug){setSaved(null);setError(data?.status==='consent_required'?'Merkezi etkinlik gizlilik bilgileri henüz tanımlanmamış. Süper Admin Topluluk Ayarları’ndan tamamlamalı.':'Kayıt QR’ı hazırlanamadı. Veritabanı güncellemesini ve bağlantıyı kontrol edin.');}else setSaved(data);}).catch(()=>{if(active)setError('Kayıt QR’ı yüklenemedi.');}).finally(()=>{if(active)setLoading(false)});return()=>{active=false}},[event.id,event.updated_at,retry]);
 const base=memberPortalUrl(import.meta.env.VITE_MEMBER_PORTAL_URL,import.meta.env.DEV)??(!import.meta.env.DEV?TTC_PORTAL_ORIGIN+'/':null);
 const url=saved&&base?base+'register/'+saved.slug:null;
 const open=saved?.state==='open'&&Date.parse(saved.ends_at)>Date.now();
 const fields=publicEventContent(event,saved);
 return <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(260px,360px)]">
 <section className="glass-card rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-5 space-y-4"><div className="flex flex-wrap items-start justify-between gap-2"><h3 className="text-lg font-semibold">{event.title}</h3><span className={'rounded-full px-3 py-1 text-xs '+(open?'bg-emerald-500/15 text-emerald-400':'bg-silver-500/15 text-[var(--text-secondary)]')}>{loading?'Hazırlanıyor':saved?.state==='cancelled'?'İptal edildi':open?'Kayıt açık':'Kayıt kapalı'}</span></div><dl className="grid gap-3 sm:grid-cols-2 text-sm"><div><dt className="text-xs text-[var(--text-secondary)]">Başlangıç</dt><dd className="mt-1 flex gap-2"><CalendarDays className="h-4 w-4"/>{new Date(event.start_date).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul'})}</dd></div><div><dt className="text-xs text-[var(--text-secondary)]">Bitiş</dt><dd className="mt-1">{new Date(event.end_date).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul'})}</dd></div><div><dt className="text-xs text-[var(--text-secondary)]">Tür</dt><dd>{event.event_type}</dd></div><div><dt className="text-xs text-[var(--text-secondary)]">Kontenjan</dt><dd>{typeof event.registration_open==='boolean'?(event.registration_capacity??'Sınırsız'):(saved?.capacity??'—')}</dd></div></dl>{fields.location&&<p className="text-sm">{fields.location}</p>}{fields.summary&&<p className="whitespace-pre-wrap text-sm">{fields.summary}</p>}<p className="text-xs text-[var(--text-secondary)]">Kontenjan ve kayıt durumu ana etkinlik düzenleme ekranından yönetilir.</p></section>
 <section className="glass-card rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-5 space-y-3"><h3 className="flex items-center gap-2 text-sm font-semibold"><QrCode className="h-5 w-5 text-ice-400"/>Katılım kayıt QR’ı</h3>{loading?<p role="status">QR hazırlanıyor…</p>:error?<div role="alert" className="space-y-2 text-sm"><p>{error}</p><button type="button" className="rounded-lg border border-[var(--border-color)] px-3 py-2" onClick={()=>setRetry(n=>n+1)}>Tekrar dene</button></div>:url?<><div className="flex justify-center rounded-xl bg-white p-3"><TicketQr value={url} label="Etkinlik kayıt bağlantısı"/></div><p className="text-xs text-[var(--text-secondary)]">Katılım formunu açar. Giriş bileti değildir.</p><div className="flex flex-wrap gap-2"><button type="button" className="inline-flex items-center gap-2 rounded-lg border border-[var(--border-color)] px-3 py-2 text-xs" onClick={async()=>{try{await navigator.clipboard.writeText(url);setMessage('Bağlantı kopyalandı.')}catch{setMessage('Bağlantıyı açıp adresi kopyalayın.')}}}><Copy className="h-4 w-4"/>Kopyala</button><a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-lg border border-ice-500/30 bg-ice-500/10 px-3 py-2 text-xs text-ice-400"><ExternalLink className="h-4 w-4"/>Formu aç</a></div></>:<p role="alert">Portal adresi yapılandırılmamış.</p>}{message&&<p role="status" className="text-xs">{message}</p>}</section></div>;
}
