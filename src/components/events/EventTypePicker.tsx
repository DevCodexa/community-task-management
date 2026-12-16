import {useState,useMemo} from 'react';
import {Search} from 'lucide-react';
import type {FullEvent,EventType} from '../../types/event';
import {EVENT_TYPE_LABELS} from '../../types/event';
const categories:EventType[]=['Workshop','Face-to-Face','Bootcamp','Webinar','Quiz Night','Coffee Talk'];
export function EventTypePicker({events,value,onChange}:{events:FullEvent[];value:string;onChange:(id:string)=>void}){
 const [category,setCategory]=useState<EventType|null>(null),[history,setHistory]=useState(false),[search,setSearch]=useState('');
 const shown=useMemo(()=>events.filter(e=>category?e.event_type===category:history&&!categories.includes(e.event_type)).filter(e=>e.title.toLocaleLowerCase('tr-TR').includes(search.trim().toLocaleLowerCase('tr-TR'))),[events,category,history,search]);
 return <div className="glass-card my-4 space-y-4 rounded-2xl border border-[var(--border-color)] p-4">
  <div role="group" aria-label="Etkinlik türü" className="flex flex-wrap gap-1 rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] p-1">{categories.map(type=><button key={type} type="button" aria-pressed={category===type} onClick={()=>{setCategory(type);setHistory(false);setSearch('');onChange('')}} className={'rounded-lg px-3 py-2 text-xs font-semibold '+(category===type?'bg-[var(--accent)] text-white':'text-[var(--text-secondary)] hover:bg-white/5')}>{EVENT_TYPE_LABELS[type]}</button>)}</div>
  <button type="button" className="text-xs text-[var(--text-secondary)] underline" aria-pressed={history} onClick={()=>{setCategory(null);setHistory(v=>!v);setSearch('');onChange('')}}>Diğer / geçmiş etkinlikler</button>
  {!category&&!history?<p className="text-sm text-[var(--text-secondary)]">Önce etkinlik türünü seçin.</p>:<div className="grid gap-3 md:grid-cols-2"><label className="block text-sm font-medium">Etkinlik ara<div className="relative mt-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]"/><input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Etkinlik adı…" className="block w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] py-3 pl-10 pr-3"/></div></label><label className="block text-sm font-medium">Etkinlik seçin<select className="mt-1 block w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] p-3" value={value} onChange={e=>onChange(e.target.value)}><option value="">Etkinlik seçin</option>{shown.map(e=><option key={e.id} value={e.id}>{e.title}</option>)}</select></label>{!shown.length&&<p className="text-xs text-[var(--text-secondary)] md:col-span-2">Bu seçimde etkinlik bulunamadı.</p>}</div>}
 </div>
}
