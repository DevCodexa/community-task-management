import {useEffect,useState} from 'react';
import {client} from './client';
import {TicketQr} from '../../../src/components/events/TicketQr';
import {ticketCode} from '../../../src/lib/ticketCode';
type Receipt={title:string;starts_at:string;ends_at:string;location:string;reference:string};
export function GuestTicketReceipt(){
 const [token]=useState(()=>{const value=new URLSearchParams(window.location.hash.slice(1)).get('access')??'';return /^[a-f0-9]{64}$/.test(value)?value:''});
 const [item,setItem]=useState<Receipt|null>(null),[loading,setLoading]=useState(!!token),[failed,setFailed]=useState(false),[retry,setRetry]=useState(0);
 useEffect(()=>{window.history.replaceState(null,'',window.location.pathname);},[]);
 useEffect(()=>{if(!token)return;let active=true;setLoading(true);setFailed(false);void Promise.resolve(client.rpc('read_guest_ticket_mail_link',{p_token:token})).then(({data,error})=>{if(active){if(error)setFailed(true);else setItem(data??null)}}).catch(()=>{if(active)setFailed(true)}).finally(()=>{if(active)setLoading(false)});return()=>{active=false}},[token,retry]);
 const format=(v:string)=>new Date(v).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul'});
 return <main className="portal-main" style={{maxWidth:640}}><section className="card"><img src="/branding/ttc-logo.png" alt="TTC" width={84} height={44} style={{objectFit:'contain'}}/><p className="eyebrow">TURKISH TECH COMMUNITY · ETKİNLİK BİLETİ</p>{loading?<p role="status">Bilet yükleniyor…</p>:failed?<p role="alert">Bilet yüklenemedi. <button onClick={()=>setRetry(n=>n+1)}>Yeniden dene</button></p>:item&&ticketCode(item.reference)?<><h1>{item.title}</h1><p>Başlangıç: {format(item.starts_at)}<br/>Bitiş: {format(item.ends_at)}</p>{item.location&&<p>{item.location}</p>}<div style={{background:'white',padding:16,display:'inline-block',borderRadius:12}}><TicketQr value={ticketCode(item.reference)!} label="Kişisel etkinlik giriş bileti"/></div><p className="small">Kapıda QR kodunu okutun. Bağlantıyı başkalarıyla paylaşmayın.</p></>:<p role="status">Bilet bağlantısı geçersiz, kullanılmış veya süresi dolmuş. E-postadaki bağlantıyı tekrar açabilirsiniz.</p>}<p className="small"><a href="/events">TTC etkinlikleri</a></p></section></main>
}
