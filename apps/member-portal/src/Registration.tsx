import { useEffect, useRef, useState } from 'react';
import { client } from './client';
import { SignIn } from './SignIn';
import { safeResourceUrl } from './resourceUrl';
type Page={event_id:string;slug:string;title:string;summary:string;location:string;starts_at:string;registration_closes_at:string;state:string;privacy_url:string;consent_version:string;consent_text:string};
const messages:Record<string,string>={registered:'Kaydınız alındı.',already_registered:'Bu etkinliğe zaten kayıtlısınız.',registration_cancelled:'Kaydınız iptal edilmiş. Etkinlik yöneticisiyle iletişime geçin.',cancelled:'Etkinlik iptal edildi.',full:'Etkinliğin kontenjanı doldu.',closed:'Etkinlik kaydı kapandı.',consent_required:'Bilgilendirme metni değişmiş olabilir. Sayfayı yenileyip tekrar onaylayın.',verification_required:'Önce e-posta adresinizi doğrulayın.',rate_limited:'Çok fazla deneme yaptınız. On dakika sonra tekrar deneyin.',invalid_input:'Adınızı kontrol edin.',session_changed:'Oturum değişti. Sayfayı yenileyin.',not_found:'Etkinlik bulunamadı.'};
export function Registration({slug,userId}:{slug:string;userId:string|null}) {
 return <RegistrationForm key={slug+':'+(userId??'anonymous')} slug={slug} userId={userId}/>;
}
function RegistrationForm({slug,userId}:{slug:string;userId:string|null}) {
 const [ticketId,setTicketId]=useState<string|null>(null);
 const [page,setPage]=useState<Page|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState(''),[result,setResult]=useState(''),[pending,setPending]=useState(false),[retry,setRetry]=useState(0);
 const busy=useRef(false),alive=useRef(false);
 useEffect(()=>{let active=true;alive.current=true;setLoading(true);setPage(null);setError('');setResult('');setTicketId(null);
  void Promise.resolve(client.from('public_event_pages').select('*').eq('slug',slug).maybeSingle()).then(({data,error})=>{if(active){if(error){setPage(null);setError('Etkinlik yüklenemedi.');}else setPage(data);setLoading(false);}}).catch(()=>{if(active){setPage(null);setError('Etkinlik yüklenemedi.');setLoading(false);}});
  return()=>{active=false;alive.current=false;};
 },[slug,retry]);
 async function submit(event:React.FormEvent<HTMLFormElement>) {
  event.preventDefault();if(busy.current || !page || !userId || page.state!=='open' || !Number.isFinite(Date.parse(page.registration_closes_at)) || Date.parse(page.registration_closes_at)<=Date.now()) return;busy.current=true;setPending(true);setError('');
  const form=new FormData(event.currentTarget);
  try {
   const {data,error}=await client.rpc('register_for_event',{p_slug:slug,p_name:String(form.get('name')??''),p_consent_version:page.consent_version,p_accepted:form.get('consent')==='on',p_expected_user_id:userId});
   if(alive.current){if(error)setError('Kayıt tamamlanamadı. Yeniden deneyin.');else {setResult(data?.status??'error');if(['registered','already_registered'].includes(data?.status??'')){try{const tickets=await client.rpc('get_my_tickets');if(alive.current&&!tickets.error&&Array.isArray(tickets.data)){const ticket=tickets.data.find((t:{event_id?:string;internal?:boolean;id?:string})=>t.event_id===page.event_id&&!t.internal);if(typeof ticket?.id==='string')setTicketId(ticket.id);}}catch{/* Registration is committed; keep the successful result and link to the owned ticket list. */}}}}
  }catch{if(alive.current)setError('Bağlantı kurulamadı. Yeniden deneyin.');}
  finally{busy.current=false;if(alive.current)setPending(false);}
 }
 if(loading) return <main className="portal-login" role="status">Etkinlik yükleniyor…</main>;
 if(error && !page) return <main className="portal-login"><p role="alert">{error}</p><button onClick={()=>setRetry(n=>n+1)}>Tekrar dene</button></main>;
 if(!page) return <main className="portal-login"><h1>Etkinlik bulunamadı</h1><p>Bu etkinlik henüz yayınlanmamış, bağlantısı değişmiş veya kayıt sayfası kaldırılmış olabilir.</p><button type="button" onClick={()=>setRetry(n=>n+1)}>Tekrar dene</button> <a href="/?section=tickets">Biletlerime git</a></main>;
 const closesAt=Date.parse(page.registration_closes_at);
 const closed=page.state!=='open'||!Number.isFinite(closesAt)||closesAt<=Date.now();
 const success=['registered','already_registered'].includes(result);
 return <main className="portal-main"><section className="card"><p className="eyebrow">ETKİNLİK KAYDI</p><h1>{page.title}</h1><p className="task-description">{page.summary}</p><p>{page.location}</p><p>{new Date(page.starts_at).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul'})} · İstanbul</p>
  {error&&<p role="alert">{error}</p>}{result&&<p role="status">{messages[result]??'Kayıt sonucu alınamadı. Yeniden deneyin.'}</p>}
  {success?<a href={ticketId?"/?ticket="+encodeURIComponent(ticketId):"/?section=tickets"}>{ticketId?'Kişisel biletimi görüntüle':'Biletlerimi görüntüle'}</a>:closed?<p role="status">{page.state==='cancelled'?'Etkinlik iptal edildi.':'Kayıt şu anda kapalı.'}</p>:userId?<form className="note-editor" onSubmit={event=>void submit(event)}><fieldset disabled={pending}><legend>Katılım bilgileri</legend><label>Ad soyad<input name="name" autoComplete="name" required minLength={2} maxLength={100}/></label><p className="small">{page.consent_text}</p>{safeResourceUrl(page.privacy_url)&&<a href={page.privacy_url} target="_blank" rel="noopener noreferrer">Gizlilik bilgilendirmesi</a>}<label><input type="checkbox" name="consent" required/> Bilgilendirmeyi okudum ve etkinlik kaydı için kabul ediyorum.</label><button type="submit">{pending?'Kaydediliyor…':'Etkinliğe kaydol'}</button></fieldset></form>:<SignIn registration/>}
 </section><p className="small muted">Etkinlik katılımı, topluluğun iç görevlerine veya üye listesine erişim vermez.</p><a href="/?section=tickets">Biletlerimi görüntüle</a></main>;
}
