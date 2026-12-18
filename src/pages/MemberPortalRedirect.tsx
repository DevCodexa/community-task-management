import {useUserProfile} from '../context/UserProfileContext';
import {Link} from 'react-router-dom';
import ProfilePage from './ProfilePage';
import {ThemeSwitcher} from '../components/layout/Layout';
import {TTC_LOGO} from '../lib/branding';
import {LogOut,LayoutDashboard} from 'lucide-react';
import {ProfileTaskNotificationBell} from '../components/notifications/ProfileTaskNotificationBell';

export function MemberPortalRedirect(){
 const {user,profile,isLoading,signOut}=useUserProfile();
 if(isLoading)return <main className="p-8" role="status">Oturum kontrol ediliyor…</main>;
 if(!user||!profile)return <main className="p-8"><p>Profilinizi açmak için giriş yapın.</p><Link to="/">Giriş yap</Link></main>;
 return <main className="min-h-screen bg-[var(--bg-primary)] text-[var(--text-primary)]">
 <header className="border-b border-[var(--border-color)] bg-[var(--bg-secondary)]"><div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3"><div className="flex flex-col items-center gap-1"><img src={TTC_LOGO} alt="TTC" className="h-11 w-[84px] rounded-lg object-contain"/><strong className="text-sm">Turkish Tech Community</strong><span className="text-xs text-[var(--text-secondary)]">Profilim</span></div><div className="flex flex-wrap items-center gap-2"><ThemeSwitcher/><ProfileTaskNotificationBell key={user.id}/><Link to="/dashboard" className="inline-flex items-center gap-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] px-3 py-2 text-xs font-medium hover:bg-white/5"><LayoutDashboard className="h-4 w-4"/>Panele dön</Link><button type="button" className="inline-flex items-center gap-2 rounded-lg border border-[var(--border-color)] px-3 py-2 text-xs font-medium hover:bg-white/5" onClick={()=>void signOut()}><LogOut className="h-4 w-4"/>Çıkış yap</button></div></div></header>
 <ProfilePage key={user.id}/>
 </main>;
}
