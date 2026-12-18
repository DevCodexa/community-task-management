import type {SupabaseClient} from '@supabase/supabase-js';
export const PHOTO_BUCKET='ttc-community-photos';
export const photoRef=(path:string)=>'storage:'+PHOTO_BUCKET+'/'+path;
export const photoPath=(value:string|null|undefined)=>value?.startsWith('storage:'+PHOTO_BUCKET+'/')?value.slice(('storage:'+PHOTO_BUCKET+'/').length):null;
export async function preparePhoto(file:File):Promise<Blob>{
 if(file.size>5*1024*1024||!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('JPEG, PNG veya WebP seçin (en fazla 5 MB).');
 const bytes=new Uint8Array(await file.slice(0,12).arrayBuffer());
 const jpeg=bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
 const png=bytes.slice(0,8).join(',')==='137,80,78,71,13,10,26,10';
 const webp=String.fromCharCode(...bytes.slice(0,4))==='RIFF'&&String.fromCharCode(...bytes.slice(8,12))==='WEBP';
 if(!((file.type==='image/jpeg'&&jpeg)||(file.type==='image/png'&&png)||(file.type==='image/webp'&&webp)))throw Error('Dosya geçerli bir görsel değil.');
 const bitmap=await createImageBitmap(file);try{
  if(bitmap.width*bitmap.height>40000000)throw Error('Görsel boyutları çok büyük.');
  const scale=Math.min(1,1024/Math.max(bitmap.width,bitmap.height));
  const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));const ctx=canvas.getContext('2d');if(!ctx)throw Error('Görsel hazırlanamadı.');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
  return await new Promise<Blob>((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('Görsel hazırlanamadı.')),'image/jpeg',.85));
 }finally{bitmap.close()}
}
export async function uploadCommunityPhoto(client:SupabaseClient,file:File,kind:'member'|'speaker'){
 const blob=await preparePhoto(file);
 const {data,error}=await client.auth.getUser();if(error||!data.user)throw Error('Oturum gerekli.');
 const path=kind+'/'+data.user.id+'/'+crypto.randomUUID()+'.jpg';
 const result=await client.storage.from(PHOTO_BUCKET).upload(path,blob,{contentType:'image/jpeg',upsert:false});
 if(result.error)throw Error('Fotoğraf yüklenemedi.');
 return path;
}
export async function discardPhoto(client:SupabaseClient,path:string){try{await client.storage.from(PHOTO_BUCKET).remove([path])}catch{/* cleanup is best effort */}}
