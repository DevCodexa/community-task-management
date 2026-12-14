import {useRef,useState} from 'react';
import {client} from './client';
const choices=[['cat','Kedi'],['robot','Robot'],['fox','Tilki'],['owl','Baykuş'],['frog','Kurbağa'],['bear','Ayı']] as const;
export function AvatarPicker({current,onSaved}:{current?:string|null;onSaved:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null);
 const [busy,setBusy]=useState(false);
 const lock=useRef(false);
 const [notice,setNotice]=useState('');
 const [error,setError]=useState('');
 async function save(value:string){
   if(lock.current||(current??'')===value)return;
   lock.current=true;
   setBusy(true);setError('');setNotice('');
   try{const {error}=await client.rpc('set_own_preset_avatar',{p_avatar:value});
   if(error){if(error.code==='PGRST202'||error.code==='42883'){setError('Avatar özelliği henüz veritabanında etkin değil. Yöneticinize bildirin.');return;}throw error;}
   setNotice('Avatar kaydedildi.');onSaved();}
   catch{setError('Avatar kaydedilemedi. Biraz sonra tekrar deneyin.');}
   finally{lock.current=false;setBusy(false);}
 }
 return <><button type="button" onClick={()=>dialog.current?.showModal()}>Profil avatarımı düzenle</button><dialog ref={dialog} className="card" aria-label="Profil avatarı" style={{margin:"auto",width:"min(480px,calc(100vw - 32px))"}}><button type="button" disabled={busy} aria-label="Avatar seçimini kapat" onClick={()=>dialog.current?.close()} style={{float:"right"}}>×</button><h2>Avatar seç</h2><p className="small muted">Fotoğraf yerine hazır karakter kullanabilirsiniz. Seçiminiz profilinize kaydedilir.</p><div style={{display:'flex',flexWrap:'wrap',gap:8}}>{choices.map(([id,label])=>{const path=`/avatars/${id}.svg`;return <button key={id} type="button" disabled={busy} aria-pressed={current===path} title={label} onClick={()=>void save(path)} style={{padding:4,border:current===path?'2px solid #0b75c9':'1px solid #b5c3d5',borderRadius:10}}><img src={path} alt={label} width={40} height={40}/></button>})}<button type="button" disabled={busy} aria-pressed={!current} onClick={()=>void save('')}>Baş harf</button></div>{error&&<p role="alert" className="error">{error}</p>}{notice&&<p role="status" className="small">{notice}</p>}</dialog></>
}
