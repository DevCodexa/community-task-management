export type IdeaKind='product'|'community'|'social';
export const ideaTitles:Record<IdeaKind,string>={product:'Ürün Fikir Ünitesi',community:'Topluluk Fikir Ünitesi',social:'Sosyal Medya Fikir Ünitesi'};
export const ideaLabels:Record<IdeaKind,{category:string;subject:string;benefit:string;hint:string}>={
 product:{category:'Öneri türü',subject:'Ürün adı / alanı',benefit:'Kullanıcı faydası',hint:'FIRST, STEP, INTO, PATH veya yeni ürün'},
 community:{category:'Kategori',subject:'Partner / hedef kitle',benefit:'Karşılıklı fayda',hint:'İş birliği, etkinlik, network'},
 social:{category:'Format',subject:'Kanal',benefit:'Hedef fayda',hint:'Instagram, LinkedIn, TikTok, GitHub veya yeni kanal'}
};
export const statuses={new:'Yeni',review:'Değerlendiriliyor',waiting:'Beklemede',approved:'Onaylandı',rejected:'Reddedildi',implementing:'Uygulamada',completed:'Tamamlandı'};
export const priorities={low:'Düşük',normal:'Normal',high:'Yüksek',urgent:'Acil'};
export type Draft={catalog_scope:string;catalog_id:string;category:string;subject:string;idea:string;benefit:string;reference:string;priority:string;status:string;decision:string;responsible_id:string;target:string;target_date:string;review_date:string};
export type Idea=Omit<Draft,'responsible_id'|'target_date'|'review_date'|'catalog_id'|'catalog_scope'>&{catalog_id?:string|null;catalog_scope?:string;id:string;kind:IdeaKind;responsible_id:string|null;target_date:string|null;review_date:string|null;created_by:string;created_by_name:string;created_at:string;updated_at:string;decided_by_name:string|null;decided_at:string|null};
export const blankIdea:Draft={catalog_scope:'independent',catalog_id:'',category:'',subject:'',idea:'',benefit:'',reference:'',priority:'normal',status:'new',decision:'',responsible_id:'',target:'',target_date:'',review_date:''};
export function ideaCounts(rows:readonly {status:string}[]){return {total:rows.length,new:rows.filter(x=>x.status==='new').length,approved:rows.filter(x=>x.status==='approved').length,waiting:rows.filter(x=>x.status==='waiting').length};}
export function ideaPayload(kind:IdeaKind,d:Draft,review:boolean){
 const base={...(kind==='product'?{catalog_scope:d.catalog_scope||'independent',catalog_id:d.catalog_id||null}:{}),category:d.category.trim(),subject:d.subject.trim(),idea:d.idea.trim(),benefit:d.benefit.trim(),reference:d.reference.trim(),priority:d.priority,target:d.target.trim(),target_date:d.target_date||null};
 if(!base.category||!base.subject||!base.idea||!base.benefit)throw Error('Kategori, alan, fikir ve fayda zorunludur.');
 return review?{...base,status:d.status,decision:d.decision.trim(),responsible_id:d.responsible_id||null,review_date:kind==='product'?null:d.review_date||null}:base;
}
export function referenceLink(value:string){try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password?u.href:null}catch{return null}}
export const productGuide=[['FIRST','Deneyim','Açık kaynak projeleri ve görünür katkı'],['STEP','Kazanç','Doğrulanmış öğrenciler için ücretli iş/proje fırsatları'],['INTO','Kariyer','Mentorluk ve kariyer gelişimi'],['PATH','Yarışma','Teknoloji yarışmaları ve challenge’lar']];
