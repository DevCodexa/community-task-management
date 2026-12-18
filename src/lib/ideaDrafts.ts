import {blankIdea,type Draft} from './ideas';
export type SavedIdeaDraft={id:string;draft:Draft;editing:string|null;owner:string};
export function loadIdeaDrafts(key:string,owner:string):SavedIdeaDraft[]{try{const value=JSON.parse(sessionStorage.getItem(key)||'null');if(Array.isArray(value))return value.filter(x=>typeof x.id==='string'&&x.draft&&typeof x.draft==='object').map(x=>({...x,owner}));if(value?.draft)return [{id:crypto.randomUUID(),draft:value.draft,editing:value.editing??null,owner}];}catch{}return []}
export function storeIdeaDrafts(key:string,rows:SavedIdeaDraft[]){try{if(rows.length)sessionStorage.setItem(key,JSON.stringify(rows));else sessionStorage.removeItem(key)}catch{}}

export function hasMeaningfulIdeaDraft(draft:Draft,editing:string|null){return !!editing||Object.keys(blankIdea).some(k=>String(draft[k as keyof Draft]??'').trim()!==String(blankIdea[k as keyof Draft]??'').trim())}
