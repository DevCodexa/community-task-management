import { useEffect, useRef, useState, type ReactNode } from 'react';
import { client } from './client';
import { Dashboard } from './Dashboard';
import { Notes } from './Notes';
import type { PortalProfile } from './types';

// Mounted with key=Auth user ID, so account switches discard all prior data.
export function Profile({onMemberName,section='tasks',navigation}:{onMemberName?:(name:string|null)=>void;section?:'tasks'|'notes';navigation?:ReactNode}={}) {
  const [data, setData] = useState<PortalProfile | null>(null);
  const [state, setState] = useState<'loading' | 'error' | 'unregistered' | 'ready'>('loading');
  const [retry, setRetry] = useState(0);
  const [refreshing,setRefreshing]=useState(false);
  const [refreshError,setRefreshError]=useState(false);
  const hasData=useRef(false);
  const nameCallback=useRef(onMemberName);
  nameCallback.current=onMemberName;
  useEffect(()=>{nameCallback.current?.(data?.member.name??null)},[data?.member.name]);
  useEffect(() => {
    let active = true;
    if(!hasData.current){setData(null);setState('loading');}
    setRefreshing(true);setRefreshError(false);
    void client.rpc('get_my_profile').then(({ data: result, error }) => {
      if (!active) return;
      setRefreshing(false);
      if (error) { if(hasData.current){setRefreshError(true);return;}setData(null);setState('error'); return; }
      if (!result) { hasData.current=false;setData(null);setState('unregistered'); return; }
      if (!result.member?.id || typeof result.member.name !== 'string' || !Array.isArray(result.tasks)) {
        hasData.current=false;setData(null);setState('error'); return;
      }
      hasData.current=true;
      setData(result as PortalProfile);
      setState('ready');
    }, () => { if (active){setRefreshing(false);if(hasData.current){setRefreshError(true);return;}setData(null);setState('error');} });
    return () => { active = false; };
  }, [retry]);
  if (state === 'loading') return <>{navigation}<p role="status">Bilgileriniz yükleniyor…</p></>;
  if (state === 'unregistered') return <>{navigation}<section className="card"><h1>Topluluk çalışma alanı</h1><p>Bu bölüm topluluk içi görev alan üyeler içindir. Etkinlik kayıtlarınız katılımcı bölümündedir.</p></section></>;
  if (state === 'error' || !data) return <>{navigation}<section className="card" role="alert">
    <h1>Bilgileriniz yüklenemedi</h1><p>Tekrar deneyin. Sorun sürerse topluluk yöneticinize bildirin.</p>
    <button onClick={() => setRetry((count) => count + 1)}>Tekrar dene</button>
  </section></>;
  return <>{refreshError&&<p role="alert">Bilgiler yenilenemedi. <button type="button" onClick={()=>setRetry(n=>n+1)}>Tekrar dene</button></p>}{refreshing&&<p role="status" className="small muted">Bilgiler güncelleniyor…</p>}{section==='notes'?<><div className="workspace-navigation"><p className="eyebrow workspace-heading">KİŞİSEL ÇALIŞMA ALANINIZ</p>{navigation}</div><Notes key={data.member.id} ownerId={data.member.id} inline/></>:<Dashboard data={data} navigation={navigation} onRefresh={() => setRetry((count) => count + 1)} />}</>;
}
