type Category='university'|'community'|'person';
type Draft={name:string;university:string;city:string;scope:string;expertise:string;proposal:string;contact_person:string;contact_channel:string;first_contact:string;priority:string;status:string;responsible_id:string};
export function partnershipWriteFields(draft:Draft,category:Category){
 return {
  category,
  name:draft.name.trim(),
  ...(category==='university'?{university:draft.university.trim()}:{}),
  city:draft.city.trim(),
  ...(category==='person'?{expertise:draft.expertise.trim()}:{scope:draft.scope.trim()}),
  proposal:draft.proposal.trim(),
  // Hidden fields must not overwrite previously saved contact information.
  ...(category==='community'?{contact_person:draft.contact_person.trim()}:{}),
  contact_channel:draft.contact_channel.trim(),
  first_contact:draft.first_contact || null,
  priority:draft.priority,
  status:draft.status,
  responsible_id:draft.responsible_id,
 };
}
export function partnershipIdentity(row:Pick<Draft,'university'|'expertise'|'scope'>&{category:Category}){
 return {subtitle:row.category==='university'?row.university:'',field:row.category==='person'?row.expertise:row.scope};
}
export function partnershipInitials(name:string){return name.trim().split(/\s+/).filter(Boolean).slice(0,2).map(x=>x[0]).join('').toLocaleUpperCase('tr-TR')||'—'}
