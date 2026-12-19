import {useEffect,useRef,useState} from 'react';
import {Eye,Trash2,X,RefreshCw} from 'lucide-react';
import {supabase} from '../../lib/supabase';
type Row={id:string;name:string;kind:string;checked_in_at:string|null;state?:string};
const label=(row:Row)=>row.state==='revoked'?'İptal':row.state==='valid'?'Kayıtlı / giriş yok':'Giriş yapıldı';
const pageButton='rounded border border-[var(--border-color)] px-2 py-1 text-xs disabled:opacity-40';
export function CheckinTable({eventId,revision,admin=false,onChanged}:{eventId:string;revision:number;admin?:boolean;onChanged?:()=>void}){
 const [rows,setRows]=useState<Row[]|null>(null),[error,setError]=useState(false),[page,setPage]=useState(0),[reload,setReload]=useState(0);
 const [selected,setSelected]=useState<Row|null>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const lock=useRef(false);
 useEffect(()=>{let active=true;setRows(null);setError(false);void Promise.resolve(supabase.rpc(admin?'admin_event_ticket_rows':'event_checkin_rows',{p_event_id:eventId,p_offset:page*25})).then(({data,error})=>{if(active){if(error)setError(true);else setRows(data??[])}}).catch(()=>{if(active)setError(true)});return()=>{active=false}},[eventId,revision,page,admin,reload]);
 async function remove(row:Row){
  if(!admin||lock.current||!window.confirm(row.name+' katılım kaydı ve bileti silinsin mi? İç üyede etkinlik görevlendirmesi de kaldırılır; üye hesabı silinmez.'))return;
  lock.current=true;setBusy(true);setMessage('');
  try{const {data,error}=await supabase.rpc('admin_remove_event_participant',{p_event_id:eventId,p_record_id:row.id,p_kind:row.kind});if(error?.code==='55006')throw Error('Bilet e-postası gönderiliyor. Sonra tekrar deneyin.');if(error||data!==true)throw Error('Kayıt silinemedi. Yetki ve veritabanı güncellemesini kontrol edin.');setSelected(null);if(rows?.length===1&&page>0)setPage(n=>n-1);setReload(n=>n+1);onChanged?.();}
  catch(e){setMessage(e instanceof Error?e.message:'Kayıt silinemedi.');}finally{lock.current=false;setBusy(false);}
 }
 return <section className="overflow-hidden rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)]">
 <header className="flex items-center justify-between gap-3 p-4"><h3 className="text-sm font-semibold">{admin?'Tüm katılımcı biletleri':'Girişi kaydedilen katılımcılar'}</h3><button type="button" title="Yenile" aria-label="Yenile" disabled={(!error&&rows===null)||busy} className="rounded-md border border-[var(--border-color)] p-2 hover:bg-ice-500/10 disabled:opacity-50" onClick={()=>setReload(n=>n+1)}><RefreshCw size={15} className={!error&&rows===null?"animate-spin motion-reduce:animate-none":""}/></button></header>
 {message&&<p role="alert" className="p-3 text-xs text-red-400">{message}</p>}
 {error?<p role="alert" className="p-4 text-sm">Giriş listesi yüklenemedi veya yetkiniz yok.</p>:rows===null?<p role="status" className="p-4 text-sm">Yükleniyor…</p>:<>
 <div className="overflow-x-auto"><table className="w-full min-w-[440px] text-left text-xs"><thead className="bg-[var(--bg-secondary)]"><tr>{['Katılımcı','Tür','Durum','Giriş zamanı',...(admin?['İşlem']:[])].map(h=><th key={h} className="p-3">{h}</th>)}</tr></thead><tbody>
 {rows.map(r=><tr key={r.id} className="border-t border-[var(--border-color)]"><td className="p-3">{r.name}</td><td className="p-3">{r.kind==='internal'?'Üye':'Dış katılımcı'}</td><td className="p-3">{label(r)}</td><td className="p-3">{r.checked_in_at?new Date(r.checked_in_at).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul'}):'—'}</td>{admin&&<td className="p-2"><div className="flex gap-1"><button type="button" className="rounded p-1.5 hover:bg-ice-500/10" aria-label={r.name+' görüntüle'} onClick={()=>setSelected(r)}><Eye size={15}/></button><button type="button" disabled={busy} className="rounded p-1.5 text-red-400 hover:bg-red-500/10" aria-label={r.name+' sil'} onClick={()=>void remove(r)}><Trash2 size={15}/></button></div></td>}</tr>)}
 {!rows.length&&<tr><td colSpan={admin?5:4} className="p-4 text-center text-xs text-[var(--text-secondary)]">Katılımcı bulunamadı.</td></tr>}</tbody></table></div>
 <div className="flex items-center justify-end gap-2 p-3 text-xs"><button type="button" className={pageButton} disabled={!page} onClick={()=>setPage(n=>n-1)}>Önceki</button><span>{page+1}. sayfa</span><button type="button" className={pageButton} disabled={rows.length<25} onClick={()=>setPage(n=>n+1)}>Sonraki</button></div></>}
 {selected&&<div role="dialog" aria-modal="true" aria-label="Katılımcı detayı" className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 p-4"><div className="w-full max-w-md max-h-[85dvh] overflow-y-auto break-words space-y-3 rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] p-5"><div className="flex justify-between"><h3 className="font-semibold">{selected.name}</h3><button type="button" aria-label="Kapat" onClick={()=>setSelected(null)}><X size={18}/></button></div><p>{selected.kind==='internal'?'Üye':'Dış katılımcı'} · {label(selected)}</p><p>Giriş: {selected.checked_in_at?new Date(selected.checked_in_at).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul'}):'—'}</p><button type="button" disabled={busy} className="rounded border border-red-500/30 px-3 py-2 text-sm text-red-400" onClick={()=>void remove(selected)}>Kaydı sil</button></div></div>}
 </section>;
}
