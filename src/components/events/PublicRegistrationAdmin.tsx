import { useEffect, useRef, useState } from 'react';
import type { FullEvent } from '../../types/event';
import { useUserProfile } from '../../context/UserProfileContext';
import { supabase } from '../../lib/supabase';
import { ExternalParticipantRoster } from './ExternalParticipantRoster';
import { TicketQr } from './TicketQr';
import { memberPortalUrl } from '../../lib/memberPortalUrl';
type Page={event_id:string;slug:string;title:string;summary:string;location:string;starts_at:string;ends_at:string;registration_closes_at:string;capacity:number;state:string;privacy_url:string;consent_version:string;consent_text:string};
export function PublicRegistrationAdmin({events}:{events:FullEvent[]}) {
 const {user,profile}=useUserProfile();
 return user && ['Admin','Super Admin'].includes(profile?.system_role??'') ? <Editor key={user.id} events={events}/> : null;
}
function Editor({events}:{events:FullEvent[]}) {
 const [selected,setSelected]=useState('');
 const event=events.find(e=>e.id===selected);
 return <section className="my-6 rounded-xl border border-white/10 p-5 text-silver-200"><h2 className="text-xl font-semibold">Dış katılımcı kaydı</h2><p className="my-2 text-sm">Herkese açık kayıt sayfası. Drive bağlantıları yayınlanmaz; açıklama ve konum yalnız açık onayla paylaşılır.</p><label>Etkinlik<select className="m-2 rounded bg-coal-800 p-2" value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Etkinlik seçin</option>{events.map(e=><option key={e.id} value={e.id}>{e.title}</option>)}</select></label>{event&&<><PageEditor key={event.id} event={event}/><AttendanceSummary key={'attendance-'+event.id} eventId={event.id}/><ExternalParticipantRoster key={'roster-'+event.id} eventId={event.id}/></>}</section>;
}
function AttendanceSummary({eventId}:{eventId:string}) {
 const [counts,setCounts]=useState<number[]|null>(null),[error,setError]=useState(false),[retry,setRetry]=useState(0);
 useEffect(()=>{let active=true;setCounts(null);setError(false);void (async()=>{try{const results=await Promise.all([supabase.from('event_registrations').select('id',{count:'exact',head:true}).eq('event_id',eventId).eq('state','confirmed'),supabase.from('event_registrations').select('id',{count:'exact',head:true}).eq('event_id',eventId).eq('state','cancelled'),supabase.from('event_tickets').select('id,event_registrations!inner(event_id)',{count:'exact',head:true}).eq('event_registrations.event_id',eventId).not('checked_in_at','is',null)]);if(results.some(r=>r.error||r.count===null))throw new Error();if(active)setCounts(results.map(r=>r.count??0));}catch{if(active)setError(true);}})();return()=>{active=false;};},[eventId,retry]);
 return <section className="my-4 rounded border border-white/10 p-3"><h3>Katılım özeti</h3><button type="button" className="underline" onClick={()=>setRetry(n=>n+1)}>Yenile</button>{error?<p role="alert">Katılım sayıları alınamadı.</p>:counts?<div className="grid grid-cols-3 gap-2">{['Onaylı kayıt','İptal edilen','Giriş yapan'].map((label,i)=><div key={label}><p>{label}</p><strong>{counts[i]}</strong></div>)}</div>:<p role="status">Katılım sayıları yükleniyor…</p>}</section>;
}
function PageEditor({event}:{event:FullEvent}) {
 const defaults:Page={event_id:event.id,slug:'etkinlik-'+event.id.toLowerCase(),title:event.title,summary:'',location:'',starts_at:event.start_date,ends_at:event.end_date,registration_closes_at:event.end_date,capacity:50,state:'draft',privacy_url:'',consent_version:'v1',consent_text:''};
 const [page,setPage]=useState<Page>(defaults),[exists,setExists]=useState(false),[loading,setLoading]=useState(true),[pending,setPending]=useState(false),[message,setMessage]=useState(''),[failed,setFailed]=useState(false),[retry,setRetry]=useState(0);
 const busy=useRef(false),alive=useRef(false);
 const [savedPage,setSavedPage]=useState<Page|null>(null);
 useEffect(()=>{let active=true;alive.current=true;setLoading(true);setMessage('');setFailed(false);
  void Promise.resolve(supabase.from('public_event_pages').select('*').eq('event_id',event.id).maybeSingle()).then(({data,error})=>{if(active){if(error){setFailed(true);setMessage('Yayın ayarları yüklenemedi.');}else{setExists(!!data);setPage(data?{...data,title:event.title,starts_at:event.start_date,ends_at:event.end_date,registration_closes_at:event.end_date}:defaults);setSavedPage(data??null);}setLoading(false);}}).catch(()=>{if(active){setFailed(true);setMessage('Yayın ayarları yüklenemedi.');setLoading(false);}});
  return()=>{active=false;alive.current=false;};
 },[event.id,retry]);
 async function save(e:React.FormEvent, publish=false) {
  e.preventDefault();if(busy.current)return;busy.current=true;setPending(true);setMessage('');
  const fields:Page={event_id:event.id,slug:page.slug.trim(),title:event.title.trim(),summary:includeDescription?event.description??'':page.summary,location:includeLocation?event.location??'':page.location,starts_at:event.start_date,ends_at:event.end_date,registration_closes_at:event.end_date,capacity:page.capacity,state:publish?'open':page.state,privacy_url:page.privacy_url.trim(),consent_version:page.consent_version.trim(),consent_text:page.consent_text.trim()};
  const dates=[fields.starts_at,fields.ends_at,fields.registration_closes_at].map(v=>Date.parse(v));
  let validation='';
  if(!/^[a-z0-9][a-z0-9-]{2,79}$/.test(fields.slug))validation='Bağlantı adı 3–80 karakter, küçük harf, rakam ve tire içermelidir.';
  else if(!fields.title||!fields.consent_version||!fields.consent_text)validation='Başlık ve onay alanları boş bırakılamaz.';
  else if(dates.some(v=>!Number.isFinite(v))||dates[1]<=dates[0]||dates[2]>dates[1])validation='Bitiş başlangıçtan sonra, kayıt kapanışı bitişten önce veya aynı anda olmalı.';
  else if(fields.state==='open'&&dates[2]<=Date.now())validation='Kayıt açıkken kapanış tarihi gelecekte olmalı.';
  else if(!Number.isInteger(fields.capacity)||fields.capacity<1||fields.capacity>100000)validation='Kontenjan 1–100000 arasında tam sayı olmalı.';
  else {try{const url=new URL(fields.privacy_url);if(url.protocol!=='https:'||url.username||url.password)throw new Error();}catch{validation='Geçerli bir HTTPS gizlilik metni bağlantısı girin.';}}
  if(validation){setMessage(validation);busy.current=false;setPending(false);return;}
  try{const query=exists?supabase.from('public_event_pages').update(fields).eq('event_id',event.id):supabase.from('public_event_pages').insert(fields);const {data,error}=await query.select().maybeSingle();if(alive.current){if(error||!data){const messages:Record<string,string>={'23505':'Bu bağlantı adı zaten kullanılıyor.','23514':'Yayın alanlarından biri geçersiz. Tarihleri, kontenjanı ve gizlilik bağlantısını kontrol edin.','42501':'Yayın ayarlarını kaydetme yetkiniz yok.','42P01':'Yayın tablosu bulunamadı. Veritabanı migration durumunu kontrol edin.','PGRST205':'Yayın tablosu bulunamadı. Veritabanı migration durumunu kontrol edin.'};setMessage(error?.message?.includes('Capacity cannot be below')?'Kontenjan mevcut onaylı kayıt sayısının altına düşürülemez.':messages[error?.code??'']??('Kaydedilemedi. Hata kodu: '+(error?.code??'kayıt dönmedi')));}else{setPage(data);setSavedPage(data);setExists(true);setMessage(data.state==='draft'?'Taslak kaydedildi. Paylaşmak için Yayınla düğmesini kullanın.':data.state==='open'?'Kayıt sayfası yayınlandı.':'Kayıt sayfası güncellendi.');}}}catch{if(alive.current)setMessage('Bağlantı hatası. Yeniden deneyin.');}finally{busy.current=false;if(alive.current)setPending(false);}
 }
 const [includeDescription,setIncludeDescription]=useState(false),[includeLocation,setIncludeLocation]=useState(false);
 const [copyStatus,setCopyStatus]=useState('');
 const base=memberPortalUrl(import.meta.env.VITE_MEMBER_PORTAL_URL,import.meta.env.DEV);
 const inputClass='mt-1 mb-3 block w-full rounded bg-coal-800 p-2 text-silver-100';
 if(loading)return <p role="status">Yayın ayarları yükleniyor…</p>;
 if(failed)return <div><p role="alert">{message}</p><button onClick={()=>setRetry(n=>n+1)}>Yeniden dene</button></div>;
 const textFields:[keyof Page,string,number][]=[['privacy_url','Gizlilik metni URL (HTTPS)',2048],['consent_version','Onay metni sürümü',50],['consent_text','Katılımcıya gösterilecek onay metni',2000]];
 return <form onSubmit={e=>void save(e)} className="mt-4"><fieldset disabled={pending} className="grid gap-x-4 sm:grid-cols-2">
  <div className="sm:col-span-2 rounded border border-white/10 p-3"><h3>{event.title}</h3><p>Başlangıç: {new Date(event.start_date).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul'})}</p><p>Bitiş ve kayıt kapanışı: {new Date(event.end_date).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul'})}</p><p className="text-xs">Etkinlik bilgileri otomatik alınır. Tarihleri etkinlik düzenleme ekranından değiştirin.</p><label className="block"><input type="checkbox" checked={includeDescription} onChange={e=>setIncludeDescription(e.target.checked)}/> Etkinlik açıklamasını herkese açık yayınla</label><label className="block"><input type="checkbox" checked={includeLocation} onChange={e=>setIncludeLocation(e.target.checked)}/> Etkinlik konumunu / toplantı bilgisini herkese açık yayınla</label>{(includeDescription||page.summary)&&<p>{includeDescription?event.description:page.summary}</p>}{(includeLocation||page.location)&&<p>{includeLocation?event.location:page.location}</p>}<p className="text-xs">Bağlantı: {page.slug}</p></div>
  <details className="sm:col-span-2"><summary>Gizlilik ve katılımcı onayı (zorunlu)</summary>{textFields.map(([key,label,max])=><label key={key}>{label}<textarea className={inputClass} maxLength={max} value={page[key]} onChange={e=>setPage({...page,[key]:e.target.value})}/></label>)}</details>
  <label>Kontenjan<input className={inputClass} type="number" required min={1} max={100000} value={page.capacity} onChange={e=>setPage({...page,capacity:Number(e.target.value)})}/></label>
  <label>Kayıt durumu<select className={inputClass} value={page.state} onChange={e=>setPage({...page,state:e.target.value})}><option value="draft">Taslak</option><option value="open">Kayıt açık</option><option value="closed">Kayıt kapalı</option><option value="cancelled">Etkinlik iptal</option></select></label>
  <button type="submit" className="rounded bg-ice-500 p-3 text-coal-900">{pending?'Kaydediliyor…':'Yayın ayarlarını kaydet'}</button>{page.state==='draft'&&<button type="button" className="rounded border border-ice-500 p-3" onClick={e=>{if(e.currentTarget.form?.reportValidity())void save(e,true)}}>Yayınla ve kayıtları aç</button>}
  <button type="button" className="rounded border border-white/20 p-3" onClick={()=>setRetry(n=>n+1)}>İptal / Değişiklikleri geri al</button>
 </fieldset>{!base&&<p role="alert">Üye portalı adresi yapılandırılmamış. Kayıt bağlantısı üretilemiyor.</p>}{message&&<p role="status" className="my-3">{message}</p>}{savedPage?.state==='draft'&&<p className="my-3">Taslak henüz herkese açık değil. Paylaşmak için kayıt durumunu açın ve kaydedin.</p>}{savedPage&&base&&savedPage.state!=='draft'&&<div className="my-3"><p>Kayıt QR’ı — katılım formunu açar, giriş bileti değildir.</p><TicketQr value={base+'register/'+savedPage.slug} label="Etkinlik kayıt bağlantısı"/><button type="button" className="mr-3 underline" onClick={async()=>{try{await navigator.clipboard.writeText(base+'register/'+savedPage.slug);setCopyStatus('Bağlantı kopyalandı.');}catch{setCopyStatus('Kopyalanamadı; aşağıdaki bağlantıyı kullanın.');}}}>Bağlantıyı kopyala</button><span role="status">{copyStatus}</span><a href={base+'register/'+savedPage.slug} target="_blank" rel="noopener noreferrer" className="underline">Kayıt sayfasını aç ↗</a></div>}<p className="text-sm">Etkinlik tarihleri ve başlığı kaydettiğinizde otomatik eşitlenir. İç açıklama ve toplantı bilgisi yalnız açık seçiminizle paylaşılır. Mevcut gizlilik metni korunur.</p></form>;
}
