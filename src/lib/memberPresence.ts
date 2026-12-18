import {useEffect,useRef} from 'react';
import type {SupabaseClient} from '@supabase/supabase-js';
export function useMemberPresence(client:SupabaseClient,userId?:string|null){
 const stopRef=useRef<()=>Promise<void>>(async()=>{});
 useEffect(()=>{if(!userId)return;const instance=crypto.randomUUID();let active=true,desired=false,chain=Promise.resolve();
 const send=(visible:boolean)=>{desired=visible;chain=chain.catch(()=>{}).then(async()=>{if(!active||visible!==desired)return;try{await client.rpc('record_member_presence',{p_instance:instance,p_visible:visible,p_expected_user:userId})}catch{/* presence never blocks navigation */}});return chain};
 const refresh=()=>{void send(document.visibilityState==='visible'&&document.hasFocus())};
 const hide=()=>{void send(false)};
 const stop=()=>{desired=false;return send(false)};
 stopRef.current=stop;refresh();const timer=window.setInterval(()=>{if(document.visibilityState==='visible'&&document.hasFocus())void send(true)},45000);
 document.addEventListener('visibilitychange',refresh);window.addEventListener('focus',refresh);window.addEventListener('blur',hide);window.addEventListener('pagehide',hide);
 return()=>{clearInterval(timer);document.removeEventListener('visibilitychange',refresh);window.removeEventListener('focus',refresh);window.removeEventListener('blur',hide);window.removeEventListener('pagehide',hide);desired=false;void chain.catch(()=>{}).then(async()=>{try{await client.rpc('record_member_presence',{p_instance:instance,p_visible:false,p_expected_user:userId})}catch{}});active=false;stopRef.current=async()=>{}};
 },[client,userId]);
 return ()=>stopRef.current();
}
export type PresenceRow={member_id:string;last_seen_at:string|null;online:boolean};
export function presenceLabel(row:PresenceRow|undefined,now=Date.now()){
 if(row?.online)return {label:'Çevrim içi',color:'#22c55e',title:row.last_seen_at?new Date(row.last_seen_at).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul'}):'Çevrim içi'};
 if(!row?.last_seen_at)return {label:'Son görülme bilinmiyor',color:'#9ca3af',title:'Geçmiş giriş verisi yok'};
 const then=Date.parse(row.last_seen_at),minutes=Math.max(0,Math.floor((now-then)/60000));
 if(!Number.isFinite(then))return {label:'Son görülme bilinmiyor',color:'#9ca3af',title:'Geçmiş giriş verisi yok'};
 const label=minutes<1?'Az önce':minutes<60?minutes+' dk önce':minutes<1440?Math.floor(minutes/60)+' saat önce':minutes<2880?'Dün':Math.floor(minutes/1440)+' gün önce';
 return {label,color:'#ef4444',title:new Date(then).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul'})};
}
