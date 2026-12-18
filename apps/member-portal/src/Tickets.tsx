import {GoogleCalendarLink} from '../../../src/components/calendar/GoogleCalendarLink';
import './calendar-action.css';
import { useEffect, useRef, useState } from 'react';
import { client } from './client';
import { ticketCode } from '../../../src/lib/ticketCode';
import { TicketQr } from '../../../src/components/events/TicketQr';
type Ticket={internal?:boolean;can_cancel?:boolean;id:string;reference:string;state:string;registration_state:string;event_state:string;title:string;summary?:string|null;starts_at:string|null;ends_at:string|null;location:string|null;checked_in_at:string|null};
export function Tickets() {
 const [rows,setRows]=useState<Ticket[]|null>(null),[error,setError]=useState(false),[retry,setRetry]=useState(0);
 useEffect(()=>{let active=true;setRows(null);setError(false);
  void Promise.resolve(client.rpc('get_my_tickets')).then(({data,error})=>{if(active){if(error)setError(true);else setRows(data??[]);}}).catch(()=>{if(active)setError(true);});return()=>{active=false;};
 },[retry]);
 const [cancelPending,setCancelPending]=useState<string|null>(null),[cancelMessage,setCancelMessage]=useState('');
 const cancelLock=useRef(false);
 async function changeTicket(ticket:Ticket,action:'cancel'|'hide'){
  if(cancelLock.current)return;
  const active=ticket.state==='valid'&&ticket.registration_state==='confirmed'&&['open','closed'].includes(ticket.event_state)&&(!ticket.ends_at||Date.parse(ticket.ends_at)>Date.now());
  if(action==='cancel'&&!ticket.can_cancel)return;
  if(action==='hide'&&active&&!ticket.can_cancel)return;
  const prompt=action==='cancel'?'Bileti iptal etmek istediğinizden emin misiniz?':active?'Bilet iptal edilecek ve listenizden kaldırılacak. Devam edilsin mi?':'Bilet yalnızca kişisel listenizden kaldırılacak; katılım geçmişi korunacak. Devam edilsin mi?';
  if(!window.confirm(prompt+(ticket.internal&&active?' Etkinlik görevlendirmeniz değişmez.':'')))return;
  cancelLock.current=true;setCancelPending(ticket.id);setCancelMessage('');
  try{const {data,error}=await client.rpc('manage_own_event_ticket',{p_ticket_id:ticket.id,p_action:action});if(error)throw Error();const status=data?.status;
    if(status==='hidden'){setCancelMessage('Bilet listenizden kaldırıldı.');showAll();}
    else if(status==='cancelled'||status==='already_cancelled')setCancelMessage('Biletiniz iptal edildi.');
    else if(status==='already_checked_in')setCancelMessage('Girişi yapılmış aktif bilet iptal edilemez.');
    else setCancelMessage('Bilet değiştirilemedi veya artık kullanıma açık değil.');
    setRetry(n=>n+1);
  }catch{setCancelMessage('Bilet işlemi tamamlanamadı. Tekrar deneyin.')}finally{cancelLock.current=false;setCancelPending(null)}
 }
 const [selected,setSelected]=useState(()=>new URLSearchParams(window.location.search).get('ticket'));
 function showAll(){const url=new URL(window.location.href);url.searchParams.delete('ticket');window.history.replaceState(null,'',url.pathname+url.search);setSelected(null);}
 return <section className="card" aria-label="Biletlerim"><p className="eyebrow">ETKİNLİK KATILIMI</p><h2>Biletlerim</h2><button onClick={()=>setRetry(n=>n+1)}>Biletleri yenile</button>
  {cancelMessage&&<p role="status">{cancelMessage}</p>}
  {error?<p role="alert">Biletler yüklenemedi. Yeniden deneyin.</p>:rows===null?<p role="status">Biletler yükleniyor…</p>:<>
   {selected&&!rows.some(t=>t.id===selected)&&<p role="alert">Bu bilet bulunamadı veya size ait değil.</p>}
   {!rows.length&&<p>Henüz biletiniz yok. Bir etkinlik kayıt bağlantısından katılabilirsiniz.</p>}
   <div className="note-grid">{rows.filter(t=>!selected||t.id===selected).map(t=>{
    const ended=!!t.ends_at&&Date.parse(t.ends_at)<=Date.now();
    const available=!ended&&['open','closed'].includes(t.event_state)&&t.registration_state==='confirmed'&&t.state!=='revoked';
    const code=ticketCode(t.reference);
    return <article key={t.id} className="note-card"><h3>{t.title}</h3>{t.event_state!=='cancelled'&&<GoogleCalendarLink kind="event" title={t.title} start={t.starts_at} end={t.ends_at} location={t.location}/>}{t.internal&&<p className="small muted">Topluluk üyesi bileti</p>}{t.summary&&<p className="task-description">{t.summary}</p>}<p>{t.location}</p><p>{t.starts_at?new Date(t.starts_at).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul'}):'Tarih belirtilmemiş'} · İstanbul</p>
     <p role="status">{t.state==='checked_in'?'Giriş kaydedildi':t.state==='revoked'||t.registration_state!=='confirmed'?'Bilet iptal edildi':ended?'Etkinlik sona erdi':!available?'Bilet kullanıma kapalı':'Biletiniz hazır'}</p>
     {available&&t.state==='valid'&&code&&<><TicketQr value={code} label={t.title+' giriş bileti'}/><p className="small muted">Bu QR kapı girişinde kullanılır. Giriş bağlantısı değildir.</p></>}
     <div className="note-actions">{t.can_cancel&&available&&t.state==='valid'&&<button type="button" disabled={cancelPending!==null} onClick={()=>void changeTicket(t,'cancel')}>Bileti iptal et</button>}{(ended||t.state==='revoked'||t.event_state==='cancelled'||t.registration_state==='cancelled'||t.can_cancel)&&<button type="button" disabled={cancelPending!==null} onClick={()=>void changeTicket(t,'hide')}>{cancelPending===t.id?'İşleniyor…':'Bileti sil'}</button>}</div>
     <p className="small" style={{overflowWrap:'anywhere'}}>Bilet referansı: {t.reference}</p>
     {t.checked_in_at&&<p className="small">Giriş: {new Date(t.checked_in_at).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul'})}</p>}
    </article>;
   })}</div>{selected&&<button type="button" onClick={showAll}>Tüm biletlerim</button>}
  </>}
 </section>;
}
