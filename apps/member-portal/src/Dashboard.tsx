import { useEffect, useMemo, useRef, useState } from 'react';
import type { PortalProfile } from './types';
import { formatTaskDate, isComplete, taskSummary, taskTiming } from './taskTiming';
import { TaskBadge, TaskList } from './TaskList';
import { safeResourceUrl } from './resourceUrl';
import { TaskDelivery } from './TaskDelivery';
import type {ContributorRpc} from '../../../src/components/tasks/TaskContributors';
import {TaskComments} from '../../../src/components/tasks/TaskComments';
import {client} from './client';
import './deadline-alerts.css';
const contributorRpc:ContributorRpc=(name,args)=>client.rpc(name,args);

export function Dashboard({ data, onRefresh }: { data: PortalProfile; onRefresh: () => void }) {
  const [now, setNow] = useState(Date.now);
  const [motion, setMotion] = useState(() => {try{return localStorage.getItem('ttc.portal.warningMotion')!=='off'}catch{return true}});
  useEffect(()=>{try{localStorage.setItem('ttc.portal.warningMotion',motion?'on':'off')}catch{/* preference storage unavailable */}},[motion]);
  const [search, setSearch] = useState('');
  const [group,setGroup]=useState<'active'|'completed'>(()=>{const q=new URLSearchParams(window.location.search);return q.get('group')==='completed'||data.tasks.some(t=>t.id===q.get('task')&&isComplete(t))?'completed':'active'});
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);
  const stats = taskSummary(data.tasks, now);
  const shown = useMemo(() => {
    const query = search.trim().toLocaleLowerCase('tr-TR');
    return data.tasks.filter(task => `${task.title} ${task.description ?? ''}`.toLocaleLowerCase('tr-TR').includes(query));
  }, [data.tasks, search]);
  const active = useMemo(() => shown.filter(task => !isComplete(task)), [shown]);
  const completed = useMemo(() => shown.filter(isComplete), [shown]);
  const selectedId = new URLSearchParams(window.location.search).get('task');
  // A URL identifier only selects from the server-authorized self-profile.
  const selectedTask = data.tasks.find(task => task.id === selectedId);
  const detailRef=useRef<HTMLDialogElement>(null);
  useEffect(()=>{const dialog=detailRef.current;if(dialog&&selectedId&&!dialog.open)dialog.showModal();return()=>{if(dialog?.open)dialog.close()}},[selectedId]);
  const resource = safeResourceUrl(selectedTask?.resource_url);
  const closeDetail=()=>{const url=new URL(window.location.href);url.searchParams.delete('task');if(group==='completed')url.searchParams.set('group','completed');else url.searchParams.delete('group');window.location.replace(url.pathname+url.search);};
  const completeAngle = stats.total ? stats.complete / stats.total * 360 : 0;
  const overdueAngle = stats.total ? stats.overdue / stats.total * 360 : 0;
  const soon = data.tasks.filter(task => ['urgent', 'soon'].includes(taskTiming(task, now).kind)).length;
  const chart = stats.total ? `conic-gradient(#378a70 0deg ${completeAngle}deg, #cd5260 ${completeAngle}deg ${completeAngle + overdueAngle}deg, #8aa9d4 ${completeAngle + overdueAngle}deg 360deg)` : '#e6ebf2';

  return <div className={motion ? 'dashboard' : 'dashboard motion-off'}>
    <div className="workspace-layout"><section className="workspace-task-list">    <div className="task-toolbar"><div><h2>Görevlerim</h2><p className="small muted">Bugünün öncelikleri ve size atanan işler.</p></div><button type="button" onClick={onRefresh}>Görevleri yenile</button></div><div className="workspace-task-controls"><label className="search-label"><span className="sr-only">Görevlerimde ara</span><input type="search" placeholder="Görevlerimde ara…" value={search} onChange={event => setSearch(event.target.value)} /></label>
    <div role="group" aria-label="Görev grupları" className="note-actions" style={{marginBottom:12}}><button type="button" aria-pressed={group==='active'} onClick={()=>setGroup('active')}>Aktif görevler ({active.length})</button><button type="button" aria-pressed={group==='completed'} onClick={()=>setGroup('completed')}>Tamamlananlar ({completed.length})</button></div></div>
    {group==='active'?<TaskList key="active" title="Bekleyen / aktif görevler" tasks={active} now={now} empty={search ? 'Aramanızla eşleşen aktif görev yok.' : 'Şu anda aktif göreviniz yok.'} />:
    <TaskList key="completed" title="Tamamlanan görevler" tasks={completed} now={now} empty={search ? 'Aramanızla eşleşen tamamlanmış görev yok.' : 'Henüz tamamlanan göreviniz yok.'} /> }
</section><aside className="workspace-summary">    <section className="card" aria-label="Kişisel puanım"><p className="eyebrow">KİŞİSEL PUANIM</p><h2>{data.score ?? 0} puan</h2><p className="small muted">Tamamlanan görevlerin puan toplamı. Arşivlenen işler dahildir; gecikme cezası uygulanmaz. Puanınızı yalnızca siz ve yöneticiler görebilir.</p></section>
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
    {selectedId && <dialog ref={detailRef} className="card detail-card task-detail-dialog" aria-label="Görev detayı" onCancel={event=>{event.preventDefault();closeDetail()}}>
      <div style={{display:"flex",justifyContent:"flex-end"}}><button type="button" aria-label="Görev detayını kapat" onClick={closeDetail}>×</button></div>
      {selectedTask ? <><h2>{selectedTask.title}</h2><TaskBadge task={selectedTask} now={now} /><p className="small muted">Puan: {selectedTask.points??0} · Tür: {selectedTask.task_kind?{general:'Genel',bug:'Bug',enhancement:'Geliştirme',research:'Araştırma'}[selectedTask.task_kind]:'—'} · Atanan: {data.member.name}</p><p className="task-description">{selectedTask.description || 'Bu görev için açıklama eklenmemiş.'}</p><p className="small muted">Son tarih: {formatTaskDate(selectedTask.deadline)} · İstanbul</p>{resource && <p><a className="task-link" href={resource} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">Görev çalışma bağlantısını aç ↗</a></p>}<TaskComments taskId={selectedTask.id} rpc={contributorRpc} onSaved={()=>{}} readOnly={isComplete(selectedTask)}/><TaskDelivery key={selectedTask.id+":"+selectedTask.status} task={selectedTask} onRefresh={onRefresh} /></>
        : <><h2>Görev bulunamadı</h2><p>Bu görev size atanmamış veya artık mevcut değil.</p></>}
    </dialog>}
    <footer className="dashboard-footer">Tarihler İstanbul saatine göredir. Tamamlanma tarihi kayıtlı olmayan geçmiş görevlerde zaman bilgisi gösterilmez.</footer>
  </div>;
}
