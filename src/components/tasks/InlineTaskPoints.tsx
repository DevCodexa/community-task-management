import {useState,useRef,useEffect} from 'react';
import {Star} from 'lucide-react';
import type {FullTask} from '../../types/task';
import {updateTask} from '../../lib/supabaseTasks';
export function InlineTaskPoints({task,editable,onSaved,onSaving}:{task:FullTask;editable:boolean;onSaved:(saved:FullTask)=>void;onSaving:(pending:boolean)=>void}){
 const [open,setOpen]=useState(false),[draft,setDraft]=useState(String(task.points??0)),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const lock=useRef(false),cancel=useRef(false);
 useEffect(()=>{if(!open)setDraft(String(task.points??0))},[task.points,open]);
 async function save(){
  if(lock.current||cancel.current||!editable)return;
  const value=Number(draft);
  if(!draft.trim()||!Number.isInteger(value)||value<0||value>100){setError('0–100 arasında tam sayı girin.');setOpen(false);return}
  if(value===(task.points??0)){setOpen(false);return}
  lock.current=true;onSaving(true);setBusy(true);setError('');
  try{const saved=await updateTask(task.id,{points:value});if(saved.points!==value)throw Error('Puan kaydedilemedi');onSaved(saved);setOpen(false)}
  catch{setError('Puan güncellenemedi.');setOpen(false)}
  finally{lock.current=false;onSaving(false);setBusy(false)}
 }
 return <span className="inline-flex items-center gap-1 relative" onClick={e=>e.stopPropagation()} onDragStart={e=>{e.preventDefault();e.stopPropagation()}}>{open?<input autoFocus type="number" min={0} max={100} step={1} aria-label="Görev puanı" className="w-16 rounded border border-[var(--border-color)] bg-[var(--bg-card)] p-1 text-xs" value={draft} disabled={busy} onChange={e=>setDraft(e.target.value)} onBlur={()=>void save()} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();void save()}if(e.key==='Escape'){e.preventDefault();cancel.current=true;setOpen(false)}}}/>:editable?<button type="button" title="Puanı düzenle" aria-label={'Görev puanı: '+(task.points??0)+', düzenle'} className="inline-flex items-center gap-1 rounded px-1 hover:bg-white/10" onClick={()=>{cancel.current=false;setError('');setDraft(String(task.points??0));setOpen(true)}}><Star className="h-3 w-3 text-amber-400"/>{task.points??0}</button>:<span className="inline-flex items-center gap-1"><Star className="h-3 w-3 text-amber-400"/>{task.points??0}</span>}{error&&<span role="alert" className="absolute right-0 top-full z-20 min-w-32 rounded bg-coal-800 p-2 text-red-400">{error}</span>}</span>
}
