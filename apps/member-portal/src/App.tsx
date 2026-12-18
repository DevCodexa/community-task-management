import { useEffect,useState } from 'react';
import { client } from './client';
import { usePortalSession } from './usePortalSession';
import { SignIn } from './SignIn';
import { Profile } from './Profile';
import { AuthConfirm } from './AuthConfirm';
import { Registration } from './Registration';
import { PublicEvents } from './PublicEvents';
import { GuestTicketReceipt } from './GuestTicketReceipt';
import { Tickets } from './Tickets';
import { SharedTask } from './SharedTask';
import { useMemberPresence } from '../../../src/lib/memberPresence';
import { TaskNotificationBell } from './TaskNotificationBell';
import { PortalThemeMenu } from './PortalThemeMenu';

export function App() {
  if(window.location.pathname==='/events/ticket')return <GuestTicketReceipt/>;
  if(window.location.pathname==='/events'||window.location.pathname==='/events/')return <PublicEvents/>;
  if(window.location.pathname==='/task/view')return <SharedTask/>;
  const registration=/^\/register\/([a-z0-9][a-z0-9-]{2,79})$/.exec(window.location.pathname);
  if(registration)return <Registration slug={registration[1]}/>;
  return <AuthenticatedApp/>;
}
function AuthenticatedApp() {
  const { user, loading, error } = usePortalSession();
  const stopPresence=useMemberPresence(client,user?.id);
  const [theme,setTheme]=useState(()=>{try{const v=localStorage.getItem('ttc.portal.theme');return v&&['light','dark','iceBlue','blueMor'].includes(v)?v:'dark'}catch{return 'dark'}});
  useEffect(()=>{document.documentElement.dataset.portalTheme=theme;try{localStorage.setItem('ttc.portal.theme',theme)}catch{};return()=>{delete document.documentElement.dataset.portalTheme}},[theme]);
  const [section,setSection]=useState<'tasks'|'tickets'|'notes'>(()=>{const q=new URLSearchParams(window.location.search);return q.has('ticket')||q.get('section')==='tickets'?'tickets':q.get('section')==='notes'&&!q.has('task')?'notes':'tasks'});
  function switchSection(next:'tasks'|'tickets'|'notes'){const url=new URL(window.location.href);if(next==='tasks'){url.searchParams.delete('ticket');url.searchParams.delete('section');}else{url.searchParams.delete('task');url.searchParams.delete('group');url.searchParams.delete('ticket');url.searchParams.set('section',next);}window.history.replaceState(null,'',url.pathname+url.search);setSection(next);}
  const [greeting,setGreeting]=useState<{id:string;name:string}|null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState(false);
  async function signOut() {
    setSigningOut(true); setSignOutError(false);
    try {
      await stopPresence();
      const { error: failure } = await client.auth.signOut();
      if (failure) setSignOutError(true);
    } catch { setSignOutError(true); }
    finally { setSigningOut(false); }
  }
  if (window.location.pathname === '/auth/confirm') return <AuthConfirm />;
  if (loading) return <main className="portal-login" role="status">Oturum kontrol ediliyor…</main>;
  if (!user) return <>{error && <p role="alert">Oturum alınamadı. Lütfen yeniden giriş yapın.</p>}<SignIn ticketsOnly={section==='tickets'}/></>;
  return <MemberWorkspace key={user.id} userId={user.id} section={section} switchSection={switchSection} theme={theme} setTheme={setTheme} greeting={greeting} setGreeting={setGreeting} signingOut={signingOut} signOutError={signOutError} signOut={signOut}/>;
}
function MemberWorkspace({userId,section,switchSection,theme,setTheme,greeting,setGreeting,signingOut,signOutError,signOut}:{userId:string;section:'tasks'|'tickets'|'notes';switchSection:(next:'tasks'|'tickets'|'notes')=>void;theme:string;setTheme:(v:string)=>void;greeting:{id:string;name:string}|null;setGreeting:(v:{id:string;name:string}|null)=>void;signingOut:boolean;signOutError:boolean;signOut:()=>Promise<void>}){
  const [access,setAccess]=useState<'loading'|'member'|'attendee'|'error'>('loading');
  const [retry,setRetry]=useState(0);
  useEffect(()=>{let active=true;setAccess('loading');void Promise.resolve(client.rpc('get_my_profile')).then(({data,error})=>{if(active)setAccess(error?'error':data?.member?.id?'member':'attendee')}).catch(()=>{if(active)setAccess('error')});return()=>{active=false}},[userId,retry]);
  if(access==='loading')return <main className="portal-main" role="status">Katılım yetkileri kontrol ediliyor…</main>;
  if(access==='error')return <main className="portal-main"><p role="alert">Katılım yetkileri doğrulanamadı.</p><button onClick={()=>setRetry(n=>n+1)}>Tekrar dene</button><button onClick={()=>void signOut()} disabled={signingOut}>Çıkış yap</button></main>;
  if(access==='attendee')return <><header className="portal-header"><span className="brand">Turkish Tech Community <span>Etkinlik Biletlerim</span></span><button disabled={signingOut} onClick={()=>void signOut()}>Çıkış yap</button></header>{signOutError&&<p role="alert">Çıkış yapılamadı.</p>}<main className="portal-main"><Tickets key={userId}/></main></>;
  const navigation=<nav aria-label="Panel bölümleri" className="note-actions workspace-tabs">{([['tasks','Görevlerim'],['tickets','Biletlerim'],['notes','Notlarım']] as const).map(([key,label])=><button key={key} type="button" aria-pressed={section===key} onClick={()=>switchSection(key)}>{label}</button>)}</nav>;
  return <>
    <a className="skip-link" href="#main">İçeriğe geç</a>
    <header className="portal-header workspace-aligned-header"><a className="brand" href="/"><img className="workspace-brand-logo" src="/branding/ttc-logo.png" alt="TTC"/><span className="workspace-brand-title">Turkish Tech Community</span><span>Task Management</span></a>
      <div className="workspace-greeting"><strong>{greeting?.id===userId?`Merhaba, ${greeting.name}`:"Hoş geldiniz"}</strong><p className="small muted">Kişisel çalışma alanınız</p></div><div className="workspace-header-actions"><PortalThemeMenu theme={theme} onChange={setTheme}/><TaskNotificationBell key={userId}/><button className="portal-header-action portal-signout" onClick={() => void signOut()} disabled={signingOut}><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10 17l5-5-5-5m5 5H3m9-9h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7"/></svg>{signingOut ? 'Çıkılıyor…' : 'Çıkış yap'}</button></div>
    </header>
    {signOutError && <p role="alert" className="error">Çıkış yapılamadı. Tekrar deneyin.</p>}
    <main id="main" className="portal-main"><Profile key={userId} section={section} navigation={navigation} ticketContent={section==='tickets'?<Tickets key={'tickets:'+userId}/>:undefined} onMemberName={name=>setGreeting(name?{id:userId,name:name.trim().split(/\s+/)[0]}:null)}/></main>
  </>;
}
