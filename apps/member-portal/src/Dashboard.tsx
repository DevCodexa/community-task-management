import {GoogleCalendarLink} from '../../../src/components/calendar/GoogleCalendarLink';
import './calendar-action.css';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { PortalProfile } from './types';
import { formatTaskDate, isComplete, taskSummary, taskTiming } from './taskTiming';
import { TaskBadge, TaskList } from './TaskList';
import { safeResourceUrl } from './resourceUrl';
import { TaskDelivery } from './TaskDelivery';
import type {ContributorRpc} from '../../../src/components/tasks/TaskContributors';
import {TaskComments} from '../../../src/components/tasks/TaskComments';
import {client} from './client';
import './deadline-alerts.css';
import './workspace-layout.css';
const contributorRpc:ContributorRpc=(name,args)=>client.rpc(name,args);

export function Dashboard({ data, onRefresh, navigation, section='tasks', sectionContent }: { data: PortalProfile; onRefresh: () => void; navigation?:ReactNode; section?:'tasks'|'tickets'|'notes'; sectionContent?:ReactNode }) {
  const [now, setNow] = useState(Date.now);
  const [motion, setMotion] = useState(() => {try{return localStorage.getItem('ttc.portal.warningMotion')!=='off'}catch{return true}});
  useEffect(()=>{try{localStorage.setItem('ttc.portal.warningMotion',motion?'on':'off')}catch{/* preference storage unavailable */}},[motion]);
  const [search, setSearch] = useState('');
  const [group,setGroup]=useState<'active'|'completed'>(()=>{const q=new URLSearchParams(window.location.search);return q.get('group')==='completed'||data.tasks.some(t=>t.id===q.get('task')&&isComplete(t))?'completed':'active'});
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);
  const [finished,setFinished]=useState<string[]>([]);
  const taskRows=useMemo(()=>data.tasks.map(task=>finished.includes(task.id)&&!isComplete(task)?{...task,status:'completed',completed_at:new Date(now).toISOString()}:task),[data.tasks,finished,now]);
  useEffect(()=>setFinished(ids=>ids.filter(id=>data.tasks.some(t=>t.id===id&&!isComplete(t)))),[data.tasks]);
  const stats = taskSummary(taskRows, now);
  const shown = useMemo(() => {
    const query = search.trim().toLocaleLowerCase('tr-TR');
    return taskRows.filter(task => `${task.title} ${task.description ?? ''}`.toLocaleLowerCase('tr-TR').includes(query));
  }, [taskRows, search]);
  const active = useMemo(() => shown.filter(task => !isComplete(task)), [shown]);
  const completed = useMemo(() => shown.filter(isComplete), [shown]);
  const [selectedId,setSelectedId] = useState(()=>new URLSearchParams(window.location.search).get('task'));
  const openDetail=(id:string)=>{const url=new URL(window.location.href);url.searchParams.set('task',id);if(group==='completed')url.searchParams.set('group','completed');else url.searchParams.delete('group');window.history.pushState(null,'',url.pathname+url.search);setSelectedId(id);};
  useEffect(()=>{const restore=()=>{const q=new URLSearchParams(window.location.search);const id=q.get('task');setSelectedId(id);setGroup(q.get('group')==='completed'||taskRows.some(t=>t.id===id&&isComplete(t))?'completed':'active');};window.addEventListener('popstate',restore);return()=>window.removeEventListener('popstate',restore)},[taskRows]);
  // A URL identifier only selects from the server-authorized self-profile.
  const selectedTask = taskRows.find(task => task.id === selectedId);
  const detailRef=useRef<HTMLDialogElement>(null);
  useEffect(()=>{if(section!=='tasks')setSelectedId(null)},[section]);
  useEffect(()=>{const dialog=detailRef.current;if(dialog&&selectedId&&section==='tasks'&&!dialog.open)dialog.showModal();return()=>{if(dialog?.open)dialog.close()}},[selectedId,section]);
  const resource = safeResourceUrl(selectedTask?.resource_url);
  const closeDetail=(next=group)=>{const url=new URL(window.location.href);url.searchParams.delete('task');if(next==='completed')url.searchParams.set('group','completed');else url.searchParams.delete('group');window.history.replaceState(null,'',url.pathname+url.search);setSelectedId(null);};
  const completeTask=()=>{if(selectedId)setFinished(ids=>[...ids,selectedId]);setGroup('active');closeDetail('active');onRefresh();};
  const completeAngle = stats.total ? stats.complete / stats.total * 360 : 0;
  const overdueAngle = stats.total ? stats.overdue / stats.total * 360 : 0;
  const soon = taskRows.filter(task => ['urgent', 'soon'].includes(taskTiming(task, now).kind)).length;
  const chart = stats.total ? `conic-gradient(#378a70 0deg ${completeAngle}deg, #cd5260 ${completeAngle}deg ${completeAngle + overdueAngle}deg, #8aa9d4 ${completeAngle + overdueAngle}deg 360deg)` : '#e6ebf2';

  return <div className={motion ? 'dashboard' : 'dashboard motion-off'}>
    <div className="workspace-navigation workspace-navigation-fixed">{navigation}</div><div className="workspace-layout"><section className="workspace-task-list">{section==='tasks'?<><div className="task-toolbar"><div><h2>Görevlerim</h2><p className="small muted">Bugünün öncelikleri ve size atanan işler.</p></div><button type="button" hidden onClick={onRefresh}>Görevleri yenile</button></div><div className="workspace-task-controls"><label className="search-label"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/></svg><span className="sr-only">Görevlerimde ara</span><input type="search" placeholder="Görevlerimde ara…" value={search} onChange={event => setSearch(event.target.value)} /></label>
    <div role="group" aria-label="Görev grupları" className="note-actions" style={{marginBottom:12}}><button type="button" aria-pressed={group==='active'} onClick={()=>setGroup('active')}>Aktif görevler ({active.length})</button><button type="button" aria-pressed={group==='completed'} onClick={()=>setGroup('completed')}>Tamamlananlar ({completed.length})</button></div></div>
    {group==='active'?<TaskList key="active" title="Bekleyen / aktif görevler" tasks={active} now={now} onSelect={openDetail} empty={search ? 'Aramanızla eşleşen aktif görev yok.' : 'Şu anda aktif göreviniz yok.'} />:
    <TaskList key="completed" title="Tamamlanan görevler" tasks={completed} now={now} onSelect={openDetail} empty={search ? 'Aramanızla eşleşen tamamlanmış görev yok.' : 'Henüz tamamlanan göreviniz yok.'} /> }
</>:sectionContent}</section><aside className="workspace-summary"><section className="card workspace-personal-score" aria-label="Kişisel puanım"><p className="eyebrow">KİŞİSEL PUANIM</p><h2>{data.score ?? 0} puan</h2><p className="small muted">Tamamlanan görevlerin puan toplamı. Arşivlenen işler dahildir; gecikme cezası uygulanmaz. Puanınızı yalnızca siz ve yöneticiler görebilir.</p></section>
    <div className="overview-grid compact-overview">
      <section className="card progress-card" aria-label="Görev özeti">
        <div><p className="eyebrow">GENEL BAKIŞ</p><h2>Görev yolculuğunuz</h2><p className="muted small">Tamamlananlar ve sırada bekleyenler.</p>
          <ul className="chart-legend"><li><i className="legend-green" aria-hidden="true" />Tamamlanan <strong>{stats.complete}</strong></li><li><i className="legend-red" aria-hidden="true" />Geciken aktif <strong>{stats.overdue}</strong></li><li><i className="legend-blue" aria-hidden="true" />Diğer aktif <strong>{stats.other}</strong></li></ul>
        </div>
        <div className="donut" style={{ background: chart }} role="img" aria-label={`${stats.total} görev: ${stats.complete} tamamlanan, ${stats.overdue} geciken aktif, ${stats.other} diğer aktif`}><div><strong>{stats.total}</strong><span>toplam görev</span></div></div>
      </section>
      <section className="card attention-card" aria-label="Yaklaşan tarihler">
        <p className="eyebrow">ÖNCELİKLERİNİZ</p><h2>Takvim ne söylüyor?</h2>
        <div className="attention-line tone-red"><svg aria-hidden="true" className={`deadline-alert-icon${stats.overdue>0?" pulsing":""}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v6m0 3v.2"/></svg><strong>{stats.overdue}</strong><span>görevin son tarihi geçti</span></div>
        <div className="attention-line tone-orange"><svg aria-hidden="true" className={`deadline-alert-icon${soon>0?" pulsing":""}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3 22 20H2L12 3Zm0 6v5m0 3v.2"/></svg><strong>{soon}</strong><span>görevin son tarihi yaklaşıyor</span></div>
        <p className="small muted">Son 3 gün sarı, son 24 saat turuncu; geciken görevler kırmızı gösterilir.</p>
        <label className="motion-control"><input type="checkbox" checked={motion} onChange={event => setMotion(event.target.checked)} />Uyarı animasyonlarını göster</label>
      </section>
    </div>
</aside></div>
    {section==='tasks'&&selectedId && <dialog ref={detailRef} className="card detail-card task-detail-dialog" aria-label="Görev detayı" onCancel={event=>{event.preventDefault();closeDetail()}}>
      <div style={{display:"flex",justifyContent:"flex-end"}}><button type="button" aria-label="Görev detayını kapat" onClick={()=>closeDetail()}>×</button></div>
      {selectedTask ? <><h2>{selectedTask.title}</h2><TaskBadge task={selectedTask} now={now} /><p className="small muted">Puan: {selectedTask.points??0} · Tür: {selectedTask.task_kind?{general:'Genel',bug:'Bug',enhancement:'Geliştirme',research:'Araştırma'}[selectedTask.task_kind]:'—'} · Atanan: {data.member.name}</p><p className="task-description">{selectedTask.description || 'Bu görev için açıklama eklenmemiş.'}</p><p className="small muted">Son tarih: {formatTaskDate(selectedTask.deadline)} · İstanbul</p>{resource && <p><a className="task-link" href={resource} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">Görev çalışma bağlantısını aç ↗</a></p>}<GoogleCalendarLink kind="task" title={selectedTask.title} deadline={selectedTask.deadline}/><TaskComments taskId={selectedTask.id} rpc={contributorRpc} onSaved={()=>{}} readOnly={isComplete(selectedTask)}/><TaskDelivery key={selectedTask.id+":"+selectedTask.status} task={selectedTask} onRefresh={onRefresh} onCompleted={completeTask} /></>
        : <><h2>Görev bulunamadı</h2><p>Bu görev size atanmamış veya artık mevcut değil.</p></>}
    </dialog>}
    {section==='tasks'&&<footer className="dashboard-footer">Tarihler İstanbul saatine göredir. Tamamlanma tarihi kayıtlı olmayan geçmiş görevlerde zaman bilgisi gösterilmez.</footer>}
  </div>;
}
