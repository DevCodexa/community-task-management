import { useEffect, useRef, useState } from 'react';
import { client } from './client';
import { Dashboard } from './Dashboard';
import { Notes } from './Notes';
import { AvatarPicker } from './AvatarPicker';
import type { PortalProfile } from './types';

// Mounted with key=Auth user ID, so account switches discard all prior data.
export function Profile() {
  const [data, setData] = useState<PortalProfile | null>(null);
  const [state, setState] = useState<'loading' | 'error' | 'unregistered' | 'ready'>('loading');
  const [retry, setRetry] = useState(0);
  const [refreshing,setRefreshing]=useState(false);
  const [refreshError,setRefreshError]=useState(false);
  const hasData=useRef(false);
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
  if (state === 'loading') return <p role="status">Bilgileriniz yükleniyor…</p>;
  if (state === 'unregistered') return <section className="card"><h1>Topluluk çalışma alanı</h1><p>Bu bölüm topluluk içi görev alan üyeler içindir. Etkinlik kayıtlarınız katılımcı bölümündedir.</p></section>;
  if (state === 'error' || !data) return <section className="card" role="alert">
    <h1>Bilgileriniz yüklenemedi</h1><p>Tekrar deneyin. Sorun sürerse topluluk yöneticinize bildirin.</p>
    <button onClick={() => setRetry((count) => count + 1)}>Tekrar dene</button>
  </section>;
  return <>{refreshError&&<p role="alert">Bilgiler yenilenemedi. <button type="button" onClick={()=>setRetry(n=>n+1)}>Tekrar dene</button></p>}{refreshing&&<p role="status" className="small muted">Bilgiler güncelleniyor…</p>}<div className="note-actions" aria-label="Kişisel panel işlemleri" style={{justifyContent:'flex-end',marginBottom:12}}><AvatarPicker current={data.member.avatar} onSaved={()=>setRetry(n=>n+1)}/><Notes key={data.member.id} ownerId={data.member.id}/></div><Dashboard data={data} onRefresh={() => setRetry((count) => count + 1)} /></>;
}
