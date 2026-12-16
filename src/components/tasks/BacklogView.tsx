import {StoredPhoto} from '../StoredPhoto';
import { TaskPriorityBadge } from './TaskPriorityBadge';
import { useEffect, useState } from 'react';
import { TaskKindBadge } from './TaskKindBadge';
import type { FullTask } from '../../types/task';

export function BacklogView({tasks,loading,onEdit,onStart,error}:{tasks:FullTask[];loading:boolean;onEdit:(task:FullTask)=>void;onStart:(task:FullTask)=>Promise<void>;error:string|null}){
  const [search,setSearch]=useState('');
  const [page,setPage]=useState(1);
  const [starting,setStarting]=useState<string|null>(null);
  const filtered=tasks.filter(task=>task.status==='backlog'&&`${task.title} ${task.description??''}`.toLocaleLowerCase('tr-TR').includes(search.toLocaleLowerCase('tr-TR')));
  const pages=Math.max(1,Math.ceil(filtered.length/20));
  useEffect(()=>{if(page>pages)setPage(pages)},[page,pages]);
  return <section aria-label="Backlog" className="p-3 sm:p-4 space-y-3">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="text-sm font-semibold text-silver-100">Backlog ({filtered.length})</h2><p className="text-xs text-silver-500">Atanmış veya atanmamış, henüz başlamamış görevler.</p></div>
      <input aria-label="Backlog görev ara" value={search} onChange={e=>{setSearch(e.target.value);setPage(1)}} placeholder="Görev ara…" className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] px-3 py-1.5 text-xs text-[var(--text-primary)]"/>
    </header>
    {error&&<p role="alert" className="text-red-400">{error}</p>}
    {loading?<p role="status">Yükleniyor…</p>:filtered.length===0?<p className="py-8 text-silver-500">Backlog'da görev bulunamadı.</p>:<ul className="divide-y divide-[var(--border-color)] rounded-xl border border-[var(--border-color)]">
      {filtered.slice((page-1)*20,page*20).map(task=><li key={task.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
        <div className="min-w-0 flex-1"><TaskKindBadge kind={task.task_kind}/><TaskPriorityBadge priority={task.task_priority}/><h3 className="text-xs font-medium text-silver-100 break-words">{task.title}</h3><p className="line-clamp-2 text-[10px] leading-snug text-silver-500 break-words">{task.description||'Açıklama yok'}</p></div>
        <div className="flex flex-wrap items-center gap-2"><span tabIndex={0} title={task.assignee_id?`Atanan: ${task.members?.name??'Üye'}`:'Atanmamış'} aria-label={task.assignee_id?`Atanan: ${task.members?.name??'Üye'}`:'Atanmamış'} className="relative group/avatar flex items-center gap-1 text-[11px] text-silver-400"><span className="relative flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-coal-600 text-silver-100 overflow-hidden">{task.members?.name?.slice(0,1).toLocaleUpperCase('tr-TR')??'—'}{task.members?.avatar&&<StoredPhoto src={task.members.avatar} alt="" referrerPolicy="no-referrer" onError={e=>{e.currentTarget.style.display='none'}} className="absolute inset-0 h-full w-full object-cover"/>}</span>{!task.assignee_id&&'Atanmamış'}<span role="tooltip" className="pointer-events-none absolute right-0 bottom-full z-20 hidden whitespace-nowrap rounded bg-coal-900 px-2 py-1 text-xs text-silver-100 shadow-lg group-hover/avatar:block group-focus/avatar:block">{task.assignee_id?`Atanan: ${task.members?.name??'Üye'}`:'Atanmamış'}</span></span><button type="button" disabled={!!starting} onClick={()=>onEdit(task)} className="rounded-lg border border-[var(--border-color)] px-2 py-1 text-xs">Düzenle / Ata</button>
          <button type="button" disabled={!!starting||!task.assignee_id} title={!task.assignee_id?'Önce bir üye atayın':undefined} onClick={async()=>{setStarting(task.id);try{await onStart(task)}finally{setStarting(null)}}} className="rounded-lg bg-emerald-700 text-white px-2 py-1 text-xs disabled:opacity-50">{starting===task.id?'Başlatılıyor…':'Başlat'}</button></div>
      </li>)}
    </ul>}
    <nav aria-label="Backlog sayfaları" className="flex items-center justify-end gap-3 text-xs"><button type="button" disabled={page===1} onClick={()=>setPage(p=>p-1)} className="disabled:opacity-40">Önceki</button><span>{page} / {pages}</span><button type="button" disabled={page>=pages} onClick={()=>setPage(p=>p+1)} className="disabled:opacity-40">Sonraki</button></nav>
  </section>
}
