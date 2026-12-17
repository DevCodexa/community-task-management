import {useEffect,useState} from 'react'
import {Reorder,useDragControls} from 'framer-motion'
import {GripVertical,ArrowUp,ArrowDown,Save} from 'lucide-react'
import type {resolvedMenus} from '../../lib/communityMenuCatalog'
type Item=ReturnType<typeof resolvedMenus>[number]
type Props={items:Item[];persistentOrderAvailable:boolean;busy:boolean;onToggle:(item:Item,next:boolean)=>Promise<void>;onSaveOrder:(paths:string[])=>Promise<boolean>}
function MenuRow({item,disabled,canOrder,index,count,onToggle,onMove}:{item:Item;disabled:boolean;canOrder:boolean;index:number;count:number;onToggle:()=>void;onMove:(offset:number)=>void}){
 const controls=useDragControls()
 const Icon=item.icon
 return <Reorder.Item value={item.path} dragListener={false} dragControls={controls} drag={canOrder&&!disabled?'y':false} className="relative flex flex-wrap items-center gap-3 rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] px-4 py-3">
  <button type="button" aria-label={item.label+' sürükle'} disabled={!canOrder||disabled} onPointerDown={e=>{if(canOrder&&!disabled)controls.start(e)}} className="touch-none cursor-grab text-[var(--text-secondary)] disabled:opacity-40"><GripVertical className="h-5 w-5"/></button>
  <Icon className="h-4 w-4 shrink-0 text-ice-400"/><span className="flex-1 font-medium">{item.label}</span>
  <div className="flex items-center gap-1"><button type="button" aria-label={item.label+' yukarı taşı'} disabled={!canOrder||disabled||index===0} onClick={()=>onMove(-1)} className="rounded p-1 disabled:opacity-30"><ArrowUp className="h-4 w-4"/></button><button type="button" aria-label={item.label+' aşağı taşı'} disabled={!canOrder||disabled||index===count-1} onClick={()=>onMove(1)} className="rounded p-1 disabled:opacity-30"><ArrowDown className="h-4 w-4"/></button></div>
  <button type="button" role="switch" aria-checked={item.is_active} aria-label={item.label+' görünürlüğü'} disabled={disabled||item.path==='/topluluk-ayarlar'} onClick={onToggle} className={'flex min-w-[94px] items-center justify-between gap-2 rounded-full border px-3 py-1.5 text-xs font-medium disabled:opacity-60 '+(item.is_active?'border-emerald-500/40 bg-emerald-500/15 text-emerald-400':'border-[var(--border-color)] text-[var(--text-secondary)]')}><span>{item.is_active?'Aktif':'Pasif'}</span><span className={'h-3 w-3 rounded-full '+(item.is_active?'bg-emerald-400':'bg-silver-500')}/></button>
 </Reorder.Item>
}
export function SortableMenuSettings({items,persistentOrderAvailable,busy,onToggle,onSaveOrder}:Props){
 const signature=items.map(i=>i.path).join('|')
 const [paths,setPaths]=useState<string[]>(()=>items.map(i=>i.path))
 useEffect(()=>{setPaths(signature?signature.split('|'):[])},[signature])
 const changed=paths.join('|')!==signature
 function move(index:number,offset:number){setPaths(old=>{const next=[...old];const other=index+offset;if(other<0||other>=next.length)return old;[next[index],next[other]]=[next[other],next[index]];return next})}
 return <section aria-label="Menü öğeleri" className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-5 text-[var(--text-primary)]">
  <header className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold">Menü Öğeleri</h2><p className="mt-1 text-xs text-[var(--text-secondary)]">Mevcut menüleri sürükleyerek sırala; aktif veya pasif yaparak görünürlüğü yönet.</p></div><button type="button" disabled={busy||!changed||!persistentOrderAvailable} onClick={()=>void onSaveOrder(paths)} className="inline-flex items-center gap-2 rounded-lg border border-ice-500/30 bg-ice-500/10 px-4 py-2 text-sm text-ice-400 disabled:opacity-40"><Save className="h-4 w-4"/>Sırayı kaydet</button></header>
  {!persistentOrderAvailable&&<p role="status" className="mb-3 text-xs text-[var(--text-secondary)]">Kalıcı sıralama için veritabanı güncellemesi gerekli.</p>}
  <Reorder.Group axis="y" values={paths} onReorder={next=>{if(!busy&&persistentOrderAvailable)setPaths(next)}} className="space-y-2">{paths.map((path,index)=>{const item=items.find(i=>i.path===path);return item?<MenuRow key={path} item={item} index={index} count={paths.length} disabled={busy} canOrder={persistentOrderAvailable} onMove={offset=>move(index,offset)} onToggle={()=>void onToggle(item,!item.is_active)}/>:null})}</Reorder.Group>
 </section>
}
