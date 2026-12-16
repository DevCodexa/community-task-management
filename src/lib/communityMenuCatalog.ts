import {LayoutDashboard,Users,Link2,Settings,ExternalLink,Mic,Cake,Calendar,Puzzle,Megaphone} from 'lucide-react';
import type {MenuItem} from './supabaseCommunitySettings';
export const builtInMenus=[
 {label:'Dashboard',path:'/dashboard',icon_key:'layout_dashboard',icon:LayoutDashboard},
 {label:'Üye Yönetimi',path:'/uyeler',icon_key:'users',icon:Users},
 {label:'Görev Zinciri',path:'/gorev-zinciri',icon_key:'link2',icon:Link2},
 {label:'Çalışmalar',path:'/calismalar',icon_key:'users',icon:Users},
 {label:'Bölümler',path:'/organizasyon/bolumler',icon_key:'puzzle',icon:Puzzle},
 {label:'Konuşmacılar',path:'/konusmacilar',icon_key:'mic',icon:Mic},
 {label:'Etkinlikler',path:'/etkinlikler',icon_key:'calendar',icon:Calendar},
 {label:'Linkler',path:'/linkler',icon_key:'external_link',icon:ExternalLink},
 {label:'Doğum Günleri',path:'/dogum-gunleri',icon_key:'cake',icon:Cake},
 {label:'Duyurular',path:'/duyurular',icon_key:'megaphone',icon:Megaphone},
 {label:'Topluluk Ayarları',path:'/topluluk-ayarlar',icon_key:'settings',icon:Settings},
] as const;
export function resolvedMenus(rows:MenuItem[]){
 return builtInMenus.map(module=>{const matches=rows.filter(row=>row.path===module.path);return {...module,id:matches[0]?.id??'',is_active:module.path==='/topluluk-ayarlar'||!matches.length||matches.every(row=>row.is_active)}});
}
