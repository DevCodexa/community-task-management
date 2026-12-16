import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useUserProfile } from '../context/UserProfileContext';
import {PersonalProfileEditor} from './PersonalProfileEditor';
import type { PortalTask } from '../../apps/member-portal/src/types';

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

  useEffect(() => {
    let active = true;
    setData(null);
    setError(false);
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
        try {
          const {data: memberships,error: membershipError}=await supabase.rpc('get_my_membership_summary');
          if(active&&!membershipError)setData(prev=>prev?{...prev,areas:memberships?.areas??[],events:memberships?.events??[]}:prev);
        } catch { /* Optional membership summary must not block the profile. */ }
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
  const avatarUrl = member.avatar?.trim() ? member.avatar : null;

  const tasks=data.tasks??[];
  const completed=tasks.filter(t=>t.archived||['completed','done'].includes(t.status??'')).length;
  const activeCount=tasks.length-completed;
  const angle=tasks.length?completed/tasks.length*360:0;
  const groups=[{label:'Bölümler',rows:(data.org_department_members??[]).map(d=>({id:d.id,name:d.department?.name??'—'}))},{label:'Alanlar',rows:data.areas??[]},{label:'Etkinlikler',rows:data.events??[]}];
  return <div className="mx-auto max-w-6xl px-4 py-8 text-[var(--text-primary)]">
    <section className="grid gap-6 rounded-3xl border border-[var(--border-color)] bg-[var(--bg-card)] p-6 md:grid-cols-2">
      <div className="min-w-0 space-y-3"><div className="h-20 w-20 overflow-hidden rounded-2xl border border-[var(--border-color)]">{avatarUrl?<img src={avatarUrl} alt={member.name} className="h-full w-full object-cover"/>:<span className="grid h-full place-items-center text-2xl">{member.name.slice(0,1)}</span>}</div><h1 className="text-2xl font-bold">Merhaba, {member.name}</h1><p>{member.job_title||'—'}</p><p>{member.company||'—'}</p>{member.comm_title&&<p>{member.comm_title}</p>}<p className="break-all">{member.email}</p><p>{member.phone||'—'}</p>{member.bio&&<p className="whitespace-pre-wrap">{member.bio}</p>}
      <PersonalProfileEditor member={{...member,birth_day:profile?.birth_day,birth_month:profile?.birth_month}} onAvatarSaved={avatar=>{setData(prev=>prev?{...prev,member:{...prev.member,avatar}}:prev);}} onEditorClosed={()=>{void refreshProfile?.()}} onSaved={()=>{void refreshProfile?.();setRetryCount(n=>n+1)}}/></div>
      <div className="flex flex-col items-center justify-center gap-4"><div role="img" aria-label={completed+' tamamlanan, '+activeCount+' aktif görev'} className="grid h-40 w-40 place-items-center rounded-full" style={{background:tasks.length?'conic-gradient(#22c55e 0deg '+angle+'deg,#60a5fa '+angle+'deg 360deg)':'#94a3b8'}}><div className="grid h-32 w-32 place-content-center rounded-full bg-[var(--bg-card)] text-center"><strong className="text-3xl">{data.score??0}</strong><span>Kişisel puan</span></div></div><p>Aktif görev: {activeCount} · Tamamlanan: {completed}</p></div>
    </section>
    <div className="mt-6 grid gap-4 md:grid-cols-3">{groups.map(group=><section key={group.label} className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-5"><h2 className="font-semibold">{group.label}</h2>{group.rows.length?<ul className="mt-3 space-y-2">{group.rows.map(row=><li key={row.id}>{row.name}</li>)}</ul>:<p className="mt-3 text-sm text-[var(--text-secondary)]">Henüz kayıt yok.</p>}</section>)}</div>
  </div>;

}

