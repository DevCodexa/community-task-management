import {useState} from 'react';
import {StoredPhoto} from '../StoredPhoto';
type Member={member_id:string;name:string;avatar?:string|null};
type Badge=Member&{roles:string[]};
export function stackMembers(assignee:Member|undefined,contributors:readonly Member[]):Badge[]{
 const list=new Map<string,Badge>();
 const add=(member:Member,role:string)=>{const prev=list.get(member.member_id);if(prev){if(!prev.roles.includes(role))prev.roles.push(role);if(!prev.avatar&&member.avatar)prev.avatar=member.avatar;return;}list.set(member.member_id,{...member,roles:[role]});};
 contributors.forEach(m=>add(m,'Katkı veren'));if(assignee){add(assignee,'Atanan');const a=list.get(assignee.member_id)!;list.delete(assignee.member_id);list.set(assignee.member_id,a);}
 return [...list.values()];
}
export function KanbanAvatarStack({assignee,contributors}:{assignee?:Member;contributors:readonly Member[]}){
 const members=stackMembers(assignee,contributors);
 const [expanded,setExpanded]=useState(false);
 if(!members.length)return null;
 const visible=members.length<=5?members:[...members.slice(0,4),members[members.length-1]];
 const hidden=members.filter(m=>!visible.includes(m));
 return <div role="group" aria-label="Görev katılımcıları" className="relative flex min-w-0 shrink-0 items-center" onMouseEnter={()=>setExpanded(true)} onMouseLeave={()=>setExpanded(false)} onFocus={()=>setExpanded(true)} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node|null))setExpanded(false)}}>
 {visible.map((m,index)=>{const label=m.roles.join(' / ')+': '+m.name;return <span key={m.member_id} tabIndex={0} title={label} aria-label={label} className={'relative flex h-5 w-5 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[var(--bg-card)] bg-coal-600 text-[10px] text-silver-100 transition-[margin,transform] duration-150 motion-reduce:transition-none hover:!z-20 focus:!z-20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice-400 '+(index>0?(expanded?'-ml-0.5':'-ml-2.5'):'')} style={{zIndex:index+1}}>{m.name.trim().slice(0,1).toLocaleUpperCase('tr-TR')||'—'}{m.avatar&&<StoredPhoto src={m.avatar} alt="" onError={e=>{e.currentTarget.style.display='none'}} className="absolute inset-0 h-full w-full object-cover"/>}</span>})}
 {hidden.length>0&&<details className="relative ml-0.5" onKeyDown={e=>{if(e.key==='Escape'){e.currentTarget.open=false;e.currentTarget.querySelector('summary')?.focus()}}}><summary aria-label={hidden.length+' diğer katılımcı'} title={hidden.map(m=>m.roles.join(' / ')+': '+m.name).join('\n')} className="cursor-pointer list-none rounded-full border border-[var(--border-color)] bg-[var(--bg-card)] px-1.5 py-0.5 text-[10px]">+{hidden.length}</summary><div className="absolute right-0 top-full z-30 min-w-[130px] rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] p-2 shadow-lg">{hidden.map(m=><p key={m.member_id} className="text-xs text-[var(--text-primary)]">{m.name} · {m.roles.join(' / ')}</p>)}</div></details>}
 </div>;
}
