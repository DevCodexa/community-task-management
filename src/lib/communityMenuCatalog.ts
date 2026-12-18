import {LayoutDashboard,Users,Link2,Settings,ExternalLink,Mic,Cake,Calendar,Puzzle,Megaphone,Lightbulb,Briefcase} from 'lucide-react';
import type {MenuItem} from './supabaseCommunitySettings';
export const builtInMenus=[
 {label:'Dashboard',path:'/dashboard',icon_key:'layout_dashboard',icon:LayoutDashboard,iconColor:'text-sky-400'},
 {label:'Üye Yönetimi',path:'/uyeler',icon_key:'users',icon:Users,iconColor:'text-emerald-400'},
 {label:'Görev Zinciri',path:'/gorev-zinciri',icon_key:'link2',icon:Link2,iconColor:'text-orange-400'},
 {label:'Fikir Geliştirme Ünitesi',path:'/fikirler',icon_key:'puzzle',icon:Lightbulb,iconColor:'text-blue-400'},
 {label:'Çalışmalar',path:'/calismalar',icon_key:'users',icon:Briefcase,iconColor:'text-teal-400'},
 {label:'Bölümler',path:'/organizasyon/bolumler',icon_key:'puzzle',icon:Puzzle,iconColor:'text-violet-400'},
 {label:'Konuşmacılar',path:'/konusmacilar',icon_key:'mic',icon:Mic,iconColor:'text-pink-400'},
 {label:'Etkinlikler',path:'/etkinlikler',icon_key:'calendar',icon:Calendar,iconColor:'text-cyan-400'},
 {label:'Doğum Günleri',path:'/dogum-gunleri',icon_key:'cake',icon:Cake,iconColor:'text-amber-400'},
 {label:'Linkler',path:'/linkler',icon_key:'external_link',icon:ExternalLink,iconColor:'text-indigo-400'},
 {label:'Duyurular',path:'/duyurular',icon_key:'megaphone',icon:Megaphone,iconColor:'text-rose-400'},
 {label:'Topluluk Ayarları',path:'/topluluk-ayarlar',icon_key:'settings',icon:Settings,iconColor:'text-slate-400'},
] as const;
export function resolvedMenus(rows:MenuItem[], order?:readonly string[]){
 const modules=builtInMenus.map(module=>{const matches=rows.filter(row=>row.path===module.path);return {...module,id:matches[0]?.id??'',is_active:module.path==='/topluluk-ayarlar'||!matches.length||matches.every(row=>row.is_active)}});
 if(!Array.isArray(order))return modules;
 const ranks=new Map<string,number>();
 order.forEach((path,i)=>{if(typeof path==='string'&&!ranks.has(path))ranks.set(path,i)});
 const sorted=modules.sort((a,b)=>(ranks.get(a.path)??Number.MAX_SAFE_INTEGER)-(ranks.get(b.path)??Number.MAX_SAFE_INTEGER));
 if(!ranks.has('/fikirler')){const i=sorted.findIndex(m=>m.path==='/fikirler');const [group]=sorted.splice(i,1);sorted.splice(sorted.findIndex(m=>m.path==='/calismalar'),0,group);}
 return sorted;
}
