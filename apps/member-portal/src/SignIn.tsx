import { useRef, useState, type FormEvent } from 'react';
import { client } from './client';
import { portalLoginDestination, safePortalReturn } from '../../../src/lib/portalLinks';
export function SignIn({ registration = false, ticketsOnly = false }: { registration?: boolean; ticketsOnly?: boolean }) {
  const eventEntry=registration||ticketsOnly;
  const [method, setMethod] = useState<'link' | 'password'>(eventEntry?'link':'password');
  const [notice, setNotice] = useState('');
  const [codeEmail,setCodeEmail]=useState('');
  const [code,setCode]=useState('');
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const next=safePortalReturn(window.location.pathname.startsWith('/register/')?window.location.pathname:window.location.pathname+window.location.search);
  const entry=portalLoginDestination(import.meta.env.VITE_MEMBER_PORTAL_URL,window.location.origin,next,import.meta.env.DEV);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    busy.current=true;
    const values = new FormData(event.currentTarget);
    setPending(true); setError(''); setNotice('');
    try {
      if(method==='link' && codeEmail){
        if(!/^\d{6}$/.test(code)){setError('Altı haneli kodu girin.');return;}
        const {data,error}=await client.auth.verifyOtp({email:codeEmail,token:code,type:'email'});
        if(error||!data.session)setError('Kod geçersiz veya süresi dolmuş. Tekrar deneyin.');
        return;
      }
      if (method === 'link') {
        const redirect=entry.redirect;
        if (!redirect) { setError('Giriş bağlantısı henüz yapılandırılmamış. Şifreyle giriş yapabilir veya yöneticinize bildirebilirsiniz.'); return; }
        const {error: linkError} = await client.auth.signInWithOtp({email:String(values.get('email') ?? '').trim(),options:{shouldCreateUser:registration,emailRedirectTo:redirect}});
        if (linkError && (linkError.status === 429 || (linkError.status ?? 0) >= 500 || /redirect|allowlist|site.?url/i.test(linkError.message ?? ''))) setError('Giriş bağlantısı gönderilemedi. Giriş adresi yapılandırmasını kontrol edin veya daha sonra tekrar deneyin.');
        else {setCodeEmail(String(values.get('email')??'').trim());setNotice('Adresiniz uygunsa giriş e-postası gönderildi. E-postadaki kodu girin veya varsa güvenli bağlantıyı kullanın.');}
        return;
      }
      const { error: authError } = await client.auth.signInWithPassword({
        email: String(values.get('email') ?? '').trim(), password: String(values.get('password') ?? ''),
      });
      if (authError) setError('Giriş yapılamadı. Bilgilerinizi kontrol edip tekrar deneyin.');
    } catch { setError('Bağlantı kurulamadı. Lütfen tekrar deneyin.'); }
    finally { busy.current=false; setPending(false); }
  }
  if(!registration&&!ticketsOnly&&new URLSearchParams(window.location.search).has('task'))return <main className="portal-login"><p className="eyebrow">Turkish Tech Community</p><h1>Görev bağlantısı güncel değil</h1><p>Bu eski görev bağlantısı doğrudan erişim yetkisi içermiyor. Yeni Göreve Git bağlantısını isteyin. Tekrar e-posta veya giriş kodu göndermeniz gerekmiyor.</p></main>;
  if(entry.canonical)return <main className="portal-login"><p className="eyebrow">Turkish Tech Community</p><h1>{eventEntry?'TTC etkinlik portalına devam edin':'Yeni görev paneline devam edin'}</h1><p>Yeni TTC portal adresinden mevcut hesabınızla giriş yapın. Görev veya bilet seçiminiz korunacaktır.</p><a className="primary" href={entry.canonical}>{eventEntry?'Etkinlik portalını aç':'Yeni üye portalını aç'}</a></main>;
  return <main className="portal-login">
    <p className="eyebrow">Turkish Tech Community</p><h1>{registration?'Etkinlik kaydı':ticketsOnly?'Etkinlik biletlerim':"Turkish Tech Community Task Management"}</h1>
    <p className="muted">{registration?'Katılmak için e-posta adresinizi doğrulayın.':ticketsOnly?'Kişisel biletlerinizi açmak için giriş yapın.':'Görevlerinizi ve topluluk bilgilerinizi tek bir yerde takip edin.'}</p>
    {eventEntry&&<div className="note-actions"><button disabled={pending} onClick={()=>{setMethod('link');setError('');setCodeEmail('');setCode('');}}>E-posta koduyla / bağlantıyla</button><button disabled={pending} onClick={()=>{setMethod('password');setError('');setCodeEmail('');setCode('');}}>Şifreyle</button></div>}
    <form onSubmit={(event) => void submit(event)}>
      <label htmlFor="email">E-posta</label><input id="email" name="email" type="email" autoComplete="username" required disabled={pending} readOnly={!!codeEmail} />
      {method==='link'&&codeEmail&&<><label htmlFor="otp">E-posta giriş kodu</label><input id="otp" value={code} onChange={e=>setCode(e.target.value.replace(/[^0-9]/g,'').slice(0,6))} inputMode="numeric" autoComplete="one-time-code" maxLength={6} required pattern="[0-9]{6}" disabled={pending}/><button type="button" disabled={pending} onClick={()=>{setCodeEmail('');setCode('');setNotice('');}}>E-postayı değiştir / yeni kod iste</button></>}
      {method === 'password' && <><label htmlFor="password">Şifre</label><input id="password" name="password" type="password" autoComplete="current-password" required disabled={pending} /></>}
      {notice && <p role="status">{notice}</p>}{error && <p role="alert" className="error">{error}</p>}
      <button type="submit" className="primary" disabled={pending}>{pending ? 'İşlem sürüyor…' : method === 'link' ? (codeEmail?'Kodu doğrula':'Giriş e-postası gönder') : 'Giriş yap'}</button>
    </form>
    <p className="muted small">{registration ? 'Etkinliğe kayıt için önce e-posta adresinizi doğrulayın. Bu işlem topluluk üyeliği vermez.' : ticketsOnly?'Biletler yalnız doğrulanmış hesabınıza gösterilir.':'Mevcut hesabınızı kullanın. Topluluk üyeliğiniz için yöneticinizle iletişime geçin.'}</p>
  </main>;
}
