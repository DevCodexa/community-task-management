import { useEffect,useState } from 'react';
import { client } from './client';
import { usePortalSession } from './usePortalSession';
import { SignIn } from './SignIn';
import { Profile } from './Profile';
import { AuthConfirm } from './AuthConfirm';
import { Registration } from './Registration';
import { Tickets } from './Tickets';
import { SharedTask } from './SharedTask';

export function App() {
  if(window.location.pathname==='/task/view')return <SharedTask/>;
  return <AuthenticatedApp/>;
}
function AuthenticatedApp() {
  const { user, loading, error } = usePortalSession();
  const [theme,setTheme]=useState(()=>{try{const v=localStorage.getItem('ttc.portal.theme');return v&&['light','dark','iceBlue','blueMor'].includes(v)?v:'dark'}catch{return 'dark'}});
  useEffect(()=>{document.documentElement.dataset.portalTheme=theme;try{localStorage.setItem('ttc.portal.theme',theme)}catch{};return()=>{delete document.documentElement.dataset.portalTheme}},[theme]);
  const [section,setSection]=useState<'tasks'|'tickets'>(()=>{const q=new URLSearchParams(window.location.search);return q.has('ticket')||q.get('section')==='tickets'?'tickets':'tasks'});
  function switchSection(next:'tasks'|'tickets'){const url=new URL(window.location.href);if(next==='tasks'){url.searchParams.delete('ticket');url.searchParams.delete('section');}else{url.searchParams.delete('task');url.searchParams.delete('group');url.searchParams.set('section','tickets');}window.history.replaceState(null,'',url.pathname+url.search);setSection(next);}
  const [greeting,setGreeting]=useState<{id:string;name:string}|null>(null);
  useEffect(()=>{let alive=true;setGreeting(null);if(user?.id)void Promise.resolve(client.rpc('get_my_profile')).then(({data,error})=>{if(alive&&!error&&typeof data?.member?.name==='string')setGreeting({id:user.id,name:data.member.name.trim().split(/\s+/)[0]})}).catch(()=>{});return()=>{alive=false}},[user?.id]);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState(false);
  async function signOut() {
    setSigningOut(true); setSignOutError(false);
    try {
      const { error: failure } = await client.auth.signOut();
      if (failure) setSignOutError(true);
    } catch { setSignOutError(true); }
    finally { setSigningOut(false); }
  }
  if (window.location.pathname === '/auth/confirm') return <AuthConfirm />;
  if (loading) return <main className="portal-login" role="status">Oturum kontrol ediliyor…</main>;
  const registration = /^\/register\/([a-z0-9][a-z0-9-]{2,79})$/.exec(window.location.pathname);
  if (registration) return <Registration key={registration[1]+':'+(user?.id??'guest')} slug={registration[1]} userId={user?.id??null}/>;
  if (!user) return <>{error && <p role="alert">Oturum alınamadı. Lütfen yeniden giriş yapın.</p>}<SignIn /></>;
  return <>
    <a className="skip-link" href="#main">İçeriğe geç</a>
    <header className="portal-header"><a className="brand" href="/">Turkish Tech Community <span>Görev Yöneticisi</span></a>
      <span className="workspace-greeting">{greeting?.id===user.id?`Merhaba, ${greeting.name}`:"Hoş geldiniz"}</span><div className="workspace-header-actions"><label>Tema <select aria-label="Portal teması" value={theme} onChange={e=>setTheme(e.target.value)}><option value="light">Açık</option><option value="dark">Karanlık</option><option value="blueMor">Mor</option><option value="iceBlue">Buz mavisi</option></select></label><button onClick={() => void signOut()} disabled={signingOut}>{signingOut ? 'Çıkılıyor…' : 'Çıkış yap'}</button></div>
    </header>
    {signOutError && <p role="alert" className="error">Çıkış yapılamadı. Tekrar deneyin.</p>}
    <main id="main" className="portal-main"><p className="eyebrow workspace-heading">KİŞİSEL ÇALIŞMA ALANINIZ</p><nav aria-label="Panel bölümleri" className="note-actions" style={{marginBottom:20}}><button type="button" aria-pressed={section==='tasks'} onClick={()=>switchSection('tasks')}>Görevlerim</button><button type="button" aria-pressed={section==='tickets'} onClick={()=>switchSection('tickets')}>Biletlerim</button></nav>{section==='tickets'?<Tickets key={'tickets:'+user.id}/>:<Profile key={user.id}/>} </main>
  </>;
}
