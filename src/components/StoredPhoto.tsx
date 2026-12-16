import {useEffect,useState,type ImgHTMLAttributes} from 'react';
import type {SupabaseClient} from '@supabase/supabase-js';
import {supabase} from '../lib/supabase';
import {PHOTO_BUCKET,photoPath} from '../lib/photoStorage';
export function StoredPhoto({src,client=supabase,...props}:ImgHTMLAttributes<HTMLImageElement>&{client?:SupabaseClient}){
 const path=photoPath(src),[resolved,setResolved]=useState<{path:string;url:string}|null>(null);
 useEffect(()=>{if(!path)return;let active=true;async function load(){const r=await client.storage.from(PHOTO_BUCKET).createSignedUrl(path!,3600);if(active)setResolved(r.error?null:{path:path!,url:r.data.signedUrl})}void load().catch(()=>{if(active)setResolved(null)});const timer=setInterval(()=>void load().catch(()=>{}),3300000);return()=>{active=false;clearInterval(timer)}},[path,client]);
 const url=path?(resolved?.path===path?resolved.url:undefined):src;
 return url?<img {...props} src={url} referrerPolicy="no-referrer"/>:null;
}
