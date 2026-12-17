import { useEffect, useMemo, useState } from 'react';
import { StoredPhoto } from '../StoredPhoto';
import { supabase } from '../../lib/supabase';
import { useUserProfile } from '../../context/UserProfileContext';
type Score = { member_id: string; member_name: string; total_points: number; completed_tasks: number };
type Responsibility = { labels: string[]; avatar?: string | null; email?: string | null; title?: string | null };
async function loadResponsibilities(ids: string[]): Promise<Record<string, Responsibility>> {
  const result: Record<string, Responsibility> = {};
  const add = (id: string, label: string) => {
    if (!label.trim()) return;
    const entry = result[id] ??= { labels: [] };
    if (!entry.labels.includes(label)) entry.labels.push(label);
  };
  for (let start=0; start<ids.length; start+=100) {
    const batch=ids.slice(start,start+100);
    const [members,departments,areas]=await Promise.all([
      supabase.from('members').select('id,comm_title,avatar,email').in('id',batch),
      supabase.from('org_departments').select('name,responsible_person_id').in('responsible_person_id',batch).is('deleted_at',null),
      supabase.from('org_areas').select('name,area_leader_id,org_departments!inner(deleted_at)').in('area_leader_id',batch).is('deleted_at',null).is('org_departments.deleted_at',null)
    ]);
    if(members.error||departments.error||areas.error)throw Error('Sorumluluk bilgileri yüklenemedi.');
    for(const member of members.data??[]) {
      add(member.id,member.comm_title??'');
      const entry=result[member.id]??={labels:[]};
      entry.avatar=member.avatar;entry.email=member.email;entry.title=member.comm_title;
    }
    for(const department of departments.data??[]) if(department.responsible_person_id)add(department.responsible_person_id,department.name+' — Bölüm sorumlusu');
    for(const area of areas.data??[]) if(area.area_leader_id)add(area.area_leader_id,area.name+' — Alan sorumlusu');
  }
  return result;
}
export function MemberScores() {
  const { user, profile } = useUserProfile();
  const allowed = profile?.system_role === 'Admin' || profile?.system_role === 'Super Admin';
  return allowed && user ? <ScoreTable key={user.id} /> : null;
}
function ScoreTable() {
  const [rows, setRows] = useState<Score[] | null>(null);
  const [error, setError] = useState(false);
  const [responsibilities,setResponsibilities]=useState<Record<string,Responsibility>>({});
  const [responsibilityError,setResponsibilityError]=useState(false);
  const [attempt, setAttempt] = useState(0);
  const [sort,setSort]=useState<'points'|'tasks'|'name'>('points');
  const ordered=useMemo(()=>[...(rows??[])].sort((a,b)=>sort==='name'?a.member_name.localeCompare(b.member_name,'tr'):sort==='tasks'?b.completed_tasks-a.completed_tasks||b.total_points-a.total_points:b.total_points-a.total_points||b.completed_tasks-a.completed_tasks),[rows,sort]);
  const totalPoints=(rows??[]).reduce((sum,row)=>sum+Number(row.total_points),0);
  const totalTasks=(rows??[]).reduce((sum,row)=>sum+Number(row.completed_tasks),0);
  const maxPoints=Math.max(1,...(rows??[]).map(row=>Number(row.total_points)));
  useEffect(() => {
    let active = true;
    setRows(null); setError(false); setResponsibilities({});setResponsibilityError(false);
    void Promise.resolve(supabase.rpc('get_member_scores')).then(({data,error}) => {
      if (!active) return;
      if (error) {setError(true);return;}
      const scores:Score[]=data??[];setRows(scores);
      void loadResponsibilities(scores.map(row=>row.member_id)).then(value=>{if(active)setResponsibilities(value)}).catch(()=>{if(active)setResponsibilityError(true)});
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [attempt]);
  return <section className="space-y-4 text-silver-200" aria-label="Üye puanları">
    <header className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="text-base font-semibold">Üye Performansı</h2><p className="text-xs text-silver-400">Tamamlanan ve arşivlenen görevler · Gecikme cezası yoktur.</p></div><button type="button" className="rounded-lg border border-[var(--border-color)] px-3 py-2 text-xs" onClick={()=>setAttempt(n=>n+1)}>Puanları yenile</button></header>
    {responsibilityError&&<p role="alert" className="text-xs text-silver-400">Sorumluluk bilgileri yüklenemedi. Puanlar gösterilmeye devam ediyor.</p>}
    {error?<p role="alert" className="text-sm text-red-400">Puanlar yüklenemedi. Yeniden deneyin.</p>:!rows?<p role="status" className="text-xs text-silver-400">Puanlar yükleniyor…</p>:<>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">{[{label:'Üye',value:rows.length},{label:'Tamamlanan görev',value:totalTasks},{label:'Toplam puan',value:totalPoints}].map(stat=><div key={stat.label} className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] p-3"><p className="text-xs text-silver-400">{stat.label}</p><p className="mt-1 text-xl font-semibold tabular-nums text-silver-100">{stat.value.toLocaleString('tr-TR')}</p></div>)}</div>
      <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] overflow-hidden"><div className="flex items-center justify-between p-3"><h3 className="text-xs font-medium">Üye puanları</h3><label className="text-xs text-silver-400">Sıralama <select className="ml-1 rounded border border-[var(--border-color)] bg-coal-700 p-1 text-silver-100" value={sort} onChange={e=>setSort(e.target.value as typeof sort)}><option value="points">Puan</option><option value="tasks">Görev</option><option value="name">İsim</option></select></label></div>
      <div className="overflow-x-auto"><table className="w-full min-w-[620px] text-left text-xs"><thead className="border-y border-[var(--border-color)] text-silver-400"><tr><th className="px-3 py-2 font-medium">Üye</th><th className="px-3 py-2 font-medium">E-posta</th><th className="px-3 py-2 font-medium">Topluluktaki görevi</th><th className="px-3 py-2 font-medium text-right">Tamamlanan</th><th className="px-3 py-2 font-medium">Puan</th></tr></thead><tbody className="divide-y divide-[var(--border-color)]">{ordered.map(row=><tr key={row.member_id}><td className="px-3 py-2 font-medium text-silver-100"><div className="flex items-center gap-2.5"><span className="relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[var(--border-color)] bg-coal-600 text-silver-100" aria-hidden="true">{row.member_name?.trim().slice(0,1).toLocaleUpperCase('tr-TR')||'—'}{responsibilities[row.member_id]?.avatar&&<StoredPhoto src={responsibilities[row.member_id].avatar!} alt="" onError={e=>{e.currentTarget.style.display='none'}} className="absolute inset-0 h-full w-full object-cover"/>}</span><span>{row.member_name}</span></div></td><td className="px-3 py-2 break-all text-silver-400">{responsibilities[row.member_id]?.email||'—'}</td><td className="px-3 py-2 max-w-[240px]"><div className="truncate" title={responsibilities[row.member_id]?.labels.join(' · ')}>{responsibilities[row.member_id]?.title||'—'}</div>{responsibilities[row.member_id]?.labels.filter(label=>label!==responsibilities[row.member_id]?.title).map(label=><div key={label} className="text-[10px] text-silver-400">{label}</div>)}</td><td className="px-3 py-2 text-right tabular-nums">{row.completed_tasks}</td><td className="px-3 py-2"><div className="flex items-center gap-2"><span className="min-w-8 tabular-nums">{row.total_points}</span><div aria-hidden="true" className="h-1.5 w-20 rounded-full bg-coal-600"><div className="h-full rounded-full bg-ice-500" style={{width:`${Math.max(0,Number(row.total_points))/maxPoints*100}%`}}/></div></div></td></tr>)}{ordered.length===0&&<tr><td colSpan={5} className="p-4 text-center text-silver-400">Henüz performans kaydı yok.</td></tr>}</tbody></table></div></div>
    </>}
  </section>;
}
