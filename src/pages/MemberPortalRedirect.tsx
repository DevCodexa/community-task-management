import {useUserProfile} from '../context/UserProfileContext';
import {Link} from 'react-router-dom';
import ProfilePage from './ProfilePage';
import {useTheme,type Theme} from '../context/ThemeContext';

export function MemberPortalRedirect(){
 const {user,profile,isLoading,signOut}=useUserProfile();
 const {theme,setTheme}=useTheme();
 if(isLoading)return <main className="p-8" role="status">Oturum kontrol ediliyor…</main>;
 if(!user||!profile)return <main className="p-8"><p>Profilinizi açmak için giriş yapın.</p><Link to="/">Giriş yap</Link></main>;
 return <main className="min-h-screen bg-[var(--bg-primary)] text-[var(--text-primary)]">
 <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-color)] p-4"><strong>Turkish Tech Community</strong><div className="flex flex-wrap items-center gap-3"><label>Tema <select className="rounded border border-[var(--border-color)] bg-[var(--bg-card)] p-2" aria-label="Kişisel panel teması" value={theme} onChange={e=>setTheme(e.target.value as Theme)}><option value="light">Açık</option><option value="dark">Karanlık</option><option value="blueMor">Mor</option><option value="iceBlue">Buz mavisi</option></select></label><Link to="/dashboard" className="underline">Yönetim paneline dön</Link><button type="button" onClick={()=>void signOut()}>Çıkış yap</button></div></header>
 <ProfilePage key={user.id}/>
 </main>;
}
