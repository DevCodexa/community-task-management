import {useUserProfile} from '../context/UserProfileContext';
import {Link} from 'react-router-dom';
import ProfilePage from './ProfilePage';

export function MemberPortalRedirect(){
 const {user,profile,isLoading}=useUserProfile();
 if(isLoading)return <main className="p-8" role="status">Oturum kontrol ediliyor…</main>;
 if(!user||!profile)return <main className="p-8"><p>Profilinizi açmak için giriş yapın.</p><Link to="/">Giriş yap</Link></main>;
 return <main className="min-h-screen bg-[var(--bg-primary)] text-[var(--text-primary)]">
 <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-color)] p-4"><strong>Turkish Tech Community</strong><Link to="/dashboard" className="underline">Yönetim paneline dön</Link></header>
 <ProfilePage key={user.id}/>
 </main>;
}
