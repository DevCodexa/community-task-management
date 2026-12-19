import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useUserProfile } from '../context/UserProfileContext';
import {ProfilePhotoPicker} from '../components/ProfilePhotoPicker';
import {PersonalProfileEditor} from './PersonalProfileEditor';
import type { PortalTask } from '../../apps/member-portal/src/types';
import { taskTiming } from '../../apps/member-portal/src/taskTiming';
import { TTC_PORTAL_ORIGIN } from '../lib/portalLinks';
import { memberPortalUrl } from '../lib/memberPortalUrl';
import {ideaTitles,statuses,type IdeaKind} from '../lib/ideas';

type MemberTask = PortalTask;

type ProfilePageData = {
  score?:number;
  member: {
    bio?:string|null;
    id: string;
    name: string;
    email: string;
    phone?: string | null;
    company?: string | null;
    job_title?: string | null;
    comm_title?: string | null;
    avatar?: string | null;
  };
  org_department_members?: { id: string; department?: { id: string; name: string } }[];
  areas?: {id:string;name:string}[];
  events?: {id:string;name:string}[];
  tasks?: MemberTask[];
  contributedTasks?: MemberTask[];
  partnerships?: {id:string;name:string}[];
  ideas?: {id:string;subject:string;kind:string;status:string}[];
};

export function LegacyProfileLink() {
  return <div className="p-8 text-sm text-[var(--text-secondary)]">
    Bu eski profil bağlantısı artık kullanılamıyor. Profilinizi görmek için giriş yapıp Profilim sayfasını açın.
  </div>;
}

export default function ProfilePage() {
  const { user, profile, isLoading: authLoading, refreshProfile } = useUserProfile();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [data, setData] = useState<ProfilePageData | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [summaryFailed,setSummaryFailed]=useState(false);
  const [summarySections,setSummarySections]=useState<{membership:'loading'|'ready'|'error';ideas:'loading'|'ready'|'error';works:'loading'|'ready'|'error'}>({membership:'loading',ideas:'loading',works:'loading'});

  useEffect(() => {
    let active = true;
    setData(null);
    setError(false);
    setSummaryFailed(false);
    setSummarySections({membership:'loading',ideas:'loading',works:'loading'});
    if (authLoading) return () => { active = false; };
    if (!user || !profile?.id) {
      setLoading(false);
      return () => { active = false; };
    }

    setLoading(true);
    const expectedMemberId = profile.id;
    void (async () => {
      try {
        // The database resolves the member from the authenticated session.
        const { data: result, error: requestError } = await supabase.rpc('get_my_profile');
        if (!active) return;
        if (requestError || !result || result.member?.id !== expectedMemberId) {
          setError(true);
          return;
        }
        setData(result as ProfilePageData);
        setLoading(false);
        const loadPartnerships=async()=>{
          const rows:{id:string;name:string}[]=[];
          for(let offset=0;;offset+=100){
            const response=await supabase.from('partnerships').select('id,name').or('responsible_id.eq.'+expectedMemberId+',created_by.eq.'+expectedMemberId).order('id').range(offset,offset+99);
            if(response.error)throw response.error;
            rows.push(...(response.data??[]));
            if((response.data??[]).length<100)return rows;
          }
        };
        const loadIdeas=async()=>{
          const rows:{id:string;subject:string;kind:string;status:string}[]=[];
          for(let offset=0;;offset+=100){const r=await supabase.from('ideas').select('id,subject,kind,status').eq('created_by',expectedMemberId).order('created_at',{ascending:false}).order('id').range(offset,offset+99);if(r.error)throw r.error;rows.push(...(r.data??[]));if((r.data??[]).length<100)return rows;}
        };
        const [memberships,contributions,partnerships,ideas]=await Promise.allSettled([
          supabase.rpc('get_my_membership_summary'),
          supabase.rpc('my_contributed_tasks'),
          loadPartnerships(),loadIdeas()
        ]);
        if(!active)return;
        const membership=memberships.status==='fulfilled'&&!memberships.value.error?memberships.value.data:null;
        const contributed=contributions.status==='fulfilled'&&!contributions.value.error?contributions.value.data:null;
        const works=partnerships.status==='fulfilled'?partnerships.value:null;
        const ownIdeas=ideas.status==='fulfilled'?ideas.value:null;
        setSummarySections({membership:membership&&Array.isArray(membership.events)&&Array.isArray(membership.areas)?'ready':'error',ideas:ownIdeas?'ready':'error',works:works?'ready':'error'});
        setSummaryFailed(!membership||!Array.isArray(contributed)||!works||!ownIdeas);
        setData(prev=>prev?{...prev,areas:membership?.areas??[],events:membership?.events??[],contributedTasks:Array.isArray(contributed)?contributed:[],partnerships:works??[],ideas:ownIdeas??[]}:prev);
      } catch {
        if (active) setError(true);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [authLoading, user?.id, profile?.id, retryCount]);

  if (authLoading || loading || (data && data.member.id !== profile?.id)) {
    return <div className="p-8 text-sm text-[var(--text-secondary)]">Profil yükleniyor…</div>;
  }
  if (!user || !profile?.id) {
    return <div className="p-8 text-sm text-[var(--text-secondary)]">Profilinizi görmek için giriş yapmalısınız.</div>;
  }
  if (error || !data) {
    return <div role="alert" className="p-8 text-sm text-red-500">
      <p>Profil yüklenemedi. Lütfen tekrar deneyin.</p>
      <button type="button" className="mt-3 underline" onClick={() => setRetryCount((count) => count + 1)}>
        Tekrar dene
      </button>
    </div>;
  }

  const member = data.member;

  const tasks=data.tasks??[];
  const completed=tasks.filter(t=>t.archived||['completed','done'].includes(t.status??'')).length;
  const isActive=(task:MemberTask)=>!task.archived&&['backlog','started','in_progress'].includes(task.status??'');
  const assignedActive=tasks.filter(isActive);
  const activeCount=assignedActive.length;
  const now=Date.now();
  const overdue=assignedActive.filter(t=>taskTiming(t,now).kind==='overdue').length;
  const upcoming=assignedActive.filter(t=>['urgent','soon'].includes(taskTiming(t,now).kind)).length;
  const angle=completed+activeCount?completed/(completed+activeCount)*360:0;
  const activeTasks=[...new Map([...assignedActive,...(data.contributedTasks??[]).filter(isActive)].map(t=>[t.id,t])).values()];
  const groups=[{label:'Bölümler',rows:(data.org_department_members??[]).map(d=>({id:d.id,name:d.department?.name??'—'}))},{label:'Alanlar',rows:data.areas??[],state:summarySections.membership},{label:'Etkinliklerim',rows:data.events??[],state:summarySections.membership},{label:'Çalışmalar',rows:data.partnerships??[],state:summarySections.works},{label:'Fikirlerim',state:summarySections.ideas,rows:(data.ideas??[]).map(i=>({id:i.id,name:i.subject+' · '+(ideaTitles[i.kind as IdeaKind]??i.kind)+' · '+(statuses[i.status as keyof typeof statuses]??i.status)}))}];
  const counts=[{label:'Tamamlanan görevler',n:completed,color:'#22c55e'},{label:'Aktif görevler',n:activeCount,color:'#60a5fa'},{label:'Gecikmiş görevler',n:overdue,color:'#ef4444'},{label:'Yaklaşan görevler',n:upcoming,color:'#f97316'}];
  return <div className="mx-auto max-w-6xl px-4 py-8 text-[var(--text-primary)]">
    <section className="grid gap-6 rounded-3xl border border-[var(--border-color)] bg-[var(--bg-card)] p-6 md:grid-cols-2">
      <div className="min-w-0 space-y-3"><div className="flex items-start gap-4"><ProfilePhotoPicker client={supabase} current={member.avatar} name={member.name} onSaved={avatar=>{setData(prev=>prev?{...prev,member:{...prev.member,avatar}}:prev);void refreshProfile?.()}}/><div className="min-w-0"><h1 className="text-base font-semibold">{member.name}</h1><div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--text-secondary)]">{member.job_title&&<span>{member.job_title}</span>}<span>Turkish Tech Community</span>{member.comm_title&&<span className="rounded-md bg-ice-500/10 px-2 py-0.5 text-ice-400">{member.comm_title}</span>}</div><div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--text-secondary)]"><span className="break-all">{member.email}</span>{member.phone&&<span>{member.phone}</span>}</div></div></div>{member.bio&&<p className="whitespace-pre-wrap rounded-lg border border-[var(--border-color)] px-3 py-2 text-xs text-[var(--text-secondary)]"><strong className="mb-1 block text-[var(--text-primary)]">Hakkımda</strong>{member.bio}</p>}
      <div className="flex flex-wrap items-center gap-3"><a className="rounded-lg border border-[var(--border-color)] px-3 py-2 text-xs font-medium hover:bg-white/5" href={(import.meta.env.DEV ? memberPortalUrl(import.meta.env.VITE_MEMBER_PORTAL_URL, true) : null) ?? TTC_PORTAL_ORIGIN} rel="noreferrer">Görevlerime git</a>
      <PersonalProfileEditor member={{...member,birth_day:profile?.birth_day,birth_month:profile?.birth_month}} onAvatarSaved={avatar=>{setData(prev=>prev?{...prev,member:{...prev.member,avatar}}:prev);void refreshProfile?.()}} onSaved={()=>{void refreshProfile?.();setRetryCount(n=>n+1)}}/></div></div>
      <div className="flex flex-wrap items-center justify-center gap-5 md:justify-end"><div role="img" aria-label={completed+' tamamlanan, '+activeCount+' aktif görev'} className="grid h-32 w-32 shrink-0 place-items-center rounded-full" style={{background:completed+activeCount?'conic-gradient(#22c55e 0deg '+angle+'deg,#60a5fa '+angle+'deg 360deg)':'#94a3b8'}}><div className="grid place-content-center rounded-full bg-[var(--bg-card)] text-center" style={{width:104,height:104}}><strong className="text-2xl">{data.score??0}</strong><span className="text-xs">Kişisel puan</span></div></div><div className="min-w-[150px] space-y-2">{counts.map(item=><div key={item.label} className="flex items-center gap-2 text-xs"><span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{background:item.color}}/><span>{item.label}</span><strong className="ml-auto tabular-nums">{item.n}</strong></div>)}</div></div>
    </section>
    <section className="mt-5 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4"><h2 className="mb-3 text-sm font-semibold">Aktif görevlerim <span className="ml-2 text-xs text-[var(--text-secondary)]">{activeTasks.length}</span></h2>{activeTasks.length?<ul className="divide-y divide-[var(--border-color)]">{activeTasks.map(task=><li key={task.id} className="flex items-center justify-between gap-2 py-2 text-xs"><a className="font-medium hover:text-ice-400" href={TTC_PORTAL_ORIGIN+"/?task="+encodeURIComponent(task.id)} rel="noreferrer">{task.title}</a><span className="shrink-0 text-[var(--text-secondary)]">{task.deadline?new Date(task.deadline).toLocaleDateString('tr-TR'):'—'}</span></li>)}</ul>:<p className="text-xs text-[var(--text-secondary)]">Aktif göreviniz yok.</p>}</section>
    {summaryFailed&&<p role="status" className="mt-3 text-xs text-[var(--text-secondary)]">Bazı özet bilgileri alınamadı. <button className="underline" onClick={()=>setRetryCount(n=>n+1)}>Tekrar dene</button></p>}
    <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{groups.map(group=><section key={group.label} className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-5"><h2 className="font-semibold">{group.label}</h2>{'state' in group&&group.state==='loading'?<p role="status" className="mt-3 text-xs text-[var(--text-secondary)]">Yükleniyor…</p>:'state' in group&&group.state==='error'?<p role="alert" className="mt-3 text-xs text-[var(--text-secondary)]">Bilgiler alınamadı. <button className="underline" onClick={()=>setRetryCount(n=>n+1)}>Tekrar dene</button></p>:group.rows.length?<ul className="mt-3 max-h-48 space-y-2 overflow-y-auto text-sm">{group.rows.map(row=><li key={row.id}>{row.name}</li>)}</ul>:<p className="mt-3 text-sm text-[var(--text-secondary)]">Henüz kayıt yok.</p>}</section>)}</div>
  </div>;

}

