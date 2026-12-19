import {useEffect,useState} from 'react';
import {supabase} from '../../lib/supabase';
import {validEventConsent} from '../../lib/publicEventSettings';
export function EventConsentSettings({onSaved}:{onSaved?:()=>void}={}){
 const [fields,setFields]=useState({privacy_url:'',consent_version:'',consent_text:''}),[ready,setReady]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[failed,setFailed]=useState(false),[attempt,setAttempt]=useState(0);
 useEffect(()=>{let active=true;setReady(false);setFailed(false);setMessage('');void Promise.resolve(supabase.rpc('manage_event_consent')).then(({data,error})=>{if(!active)return;if(error){setFailed(true);setMessage('Etkinlik onay ayarları yüklenemedi. Veritabanı güncellemesini kontrol edin.');return;}setFields({privacy_url:data?.privacy_url??'',consent_version:data?.consent_version??'',consent_text:data?.consent_text??''});setReady(true);setMessage('');setFailed(false);}).catch(()=>{if(active){setFailed(true);setMessage('Etkinlik onay ayarları yüklenemedi. Bağlantınızı kontrol edin.');}});return()=>{active=false}},[attempt]);
 async function save(){if(busy||!ready)return;const url=fields.privacy_url.trim();if(url&&!validEventConsent({privacy_url:url,consent_version:'draft',consent_text:'draft'})){setFailed(true);setMessage('Bağlantıyı boş bırakabilir veya HTTPS adresi girebilirsiniz.');return;}setBusy(true);setFailed(false);setMessage('');try{const {error}=await supabase.rpc('manage_event_consent',{p_privacy_url:fields.privacy_url.trim(),p_version:fields.consent_version.trim(),p_text:fields.consent_text.trim()});if(error)throw error;setMessage(validEventConsent(fields)?'Etkinlik onay ayarları kaydedildi.':'Taslak kaydedildi. QR hazırlanabilir; katılımcı kaydı yayın öncesinde tamamlanır.');onSaved?.();}catch{setFailed(true);setMessage('Ayarlar kaydedilemedi.');}finally{setBusy(false)}}
 return <section className="mb-8 min-w-0 space-y-3 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5">
 <h2 className="font-semibold">Etkinlik kayıt gizliliği</h2>
 <p className="text-xs text-[var(--text-secondary)]">Alanları daha sonra tamamlayabilirsiniz. QR hazırlamak için zorunlu değiller. Mevcut kayıtların onay geçmişi değişmez.</p>
 <fieldset disabled={!ready||busy} className="min-w-0 space-y-3">
  <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
   <label className="block min-w-0 text-sm">Gizlilik metni bağlantısı<input type="url" autoComplete="url" className="mt-1 block w-full min-w-0 rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] p-2" maxLength={2048} value={fields.privacy_url} onChange={e=>setFields(f=>({...f,privacy_url:e.target.value}))}/></label>
   <label className="block min-w-0 text-sm">Onay sürümü<input type="text" className="mt-1 block w-full min-w-0 rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] p-2" maxLength={50} value={fields.consent_version} onChange={e=>setFields(f=>({...f,consent_version:e.target.value}))}/></label>
  </div>
  <label className="block text-sm">Katılımcı onay metni<textarea rows={4} className="mt-1 block w-full min-w-0 resize-y rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] p-2" maxLength={2000} value={fields.consent_text} onChange={e=>setFields(f=>({...f,consent_text:e.target.value}))}/></label>
  <div className="flex justify-end"><button type="button" onClick={()=>void save()} className="w-full rounded-lg border border-[var(--border-color)] bg-ice-400/20 px-4 py-2 disabled:opacity-50 sm:w-auto">{busy?'Kaydediliyor…':'Onay ayarlarını kaydet'}</button></div>
 </fieldset>
 {!ready&&!failed&&<p role="status" className="text-xs text-[var(--text-secondary)]">Onay ayarları yükleniyor…</p>}
 {message&&<p role={failed?'alert':'status'} className={'break-words text-xs '+(failed?'text-red-500':'text-emerald-500')}>{message}</p>}
 {!ready&&failed&&<button type="button" className="rounded border border-[var(--border-color)] px-3 py-2 text-xs" onClick={()=>setAttempt(n=>n+1)}>Yeniden yükle</button>}
 </section>
}
