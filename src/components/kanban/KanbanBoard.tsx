import {StoredPhoto} from '../StoredPhoto';
import { TaskPriorityBadge } from '../tasks/TaskPriorityBadge';
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useUserProfile } from '../../context/UserProfileContext';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  FullTask, 
  TaskStatus, 
  TASK_STATUS_VALUES, 
  isOverdue, 
  isLateCompleted 
} from '../../types/task';
import { getTasks,  updateTask as supabaseUpdateTask, deleteTask as supabaseDeleteTask } from '../../lib/supabaseTasks';
import { Clock, Calendar, Edit3, MoreHorizontal, AlertTriangle } from 'lucide-react';
import { InlineTaskPoints } from '../tasks/InlineTaskPoints';
import { TaskKindBadge } from '../tasks/TaskKindBadge';
import { TaskFormModal } from '../tasks/TaskFormModal';
import { TaskDetailsModal } from '../tasks/TaskDetailsModal';
import {supabase} from '../../lib/supabase';

const COLUMNS = [
  { id: 'backlog', title: 'Yapılacak (To Do)', color: 'gray' },
  { id: 'started', title: 'Başlandı', color: 'yellow' },
  { id: 'in_progress', title: 'Devam Ediyor', color: 'orange' },
  { id: 'completed', title: 'Tamamlandı', color: 'green' },
  { id: 'done', title: 'Bitti / Arşiv', color: 'emerald' },
] as const;

export const KanbanBoard: React.FC<{refreshTrigger?:number}> = ({refreshTrigger=0}) => {
  const { isAuthenticated, isLoading: authLoading, profile } = useUserProfile();
  
  const [contributorBadges,setContributorBadges]=useState<Record<string,{member_id:string;name:string;avatar?:string|null}[]>>({});
  const [tasks, setTasks] = useState<FullTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const deleteInFlight = useRef(false);
  const fetchGeneration=useRef(0);
  const pendingPoints=useRef(new Set<string>());
  const savedPoints=useRef(new Map<string,number>());
  const movingTask = useRef<string | null>(null);
  const columns = useMemo(() => Object.fromEntries(TASK_STATUS_VALUES.map(status=>[status,tasks.filter(task=>task.status===status&&(status!=='backlog'||!!task.assignee_id))])) as Record<TaskStatus,FullTask[]>, [tasks]);
  const [selectedTask, setSelectedTask] = useState<FullTask | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [viewedTask, setViewedTask] = useState<FullTask | null>(null);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);

useEffect(() => {
    console.log('Kanban useEffect:', {isAuthenticated, authLoading});
    if (isAuthenticated && !authLoading) {
      console.log('Auth OK - fetching tasks');
      void fetchTasks(refreshTrigger!==0);
    }
  }, [isAuthenticated, authLoading, refreshTrigger]);

  // Read-only refresh also sees submissions made from another application.
  useEffect(()=>{
    if(!isAuthenticated||authLoading)return;
    const refresh=()=>{if(document.visibilityState==='visible')void fetchTasks(true)};
    const timer=window.setInterval(refresh,60_000);
    window.addEventListener('focus',refresh);
    return()=>{window.clearInterval(timer);window.removeEventListener('focus',refresh);fetchGeneration.current++};
  },[isAuthenticated,authLoading]);

const fetchTasks = async (quiet=false) => {
    if(movingTask.current || pendingPoints.current.size) return;
    const generation=++fetchGeneration.current;
    console.log('fetchTasks called');
    try {
      if(!quiet){setLoading(true);setError(null);}
      const data:FullTask[]=[];
      for(const column of COLUMNS){
        for(let page=1;;page++){
          const response=await getTasks({status:column.id,page,limit:100,sortBy:'id',sortOrder:'asc'});
          data.push(...response.data.filter(task=>task.status===column.id&&(column.id!=='backlog'||!!task.assignee_id)));
          if(!response.hasNext)break;
        }
      }
      console.log('getTasks data:', data ? data.length : 0);
      if(generation!==fetchGeneration.current)return;
      const unique=[...new Map(data.map(task=>[task.id,task])).values()];
      savedPoints.current.clear();
      setTasks(unique);
      const badges:typeof contributorBadges={};
      for(let i=0;i<unique.length;i+=100){const {data,error}=await supabase.rpc('task_contributor_badges',{p_ids:unique.slice(i,i+100).map(t=>t.id)});if(error)break;for(const member of data??[])(badges[member.task_id]??=[]).push(member);}
      if(generation===fetchGeneration.current)setContributorBadges(badges);
    } catch (error: any) {
      console.error('fetchTasks error:', error);
      if(generation===fetchGeneration.current&&!quiet)setError(error.message || 'Görevler yüklenirken hata oluştu. Lütfen sayfayı yenileyin.');
    } finally {
      if(generation===fetchGeneration.current)setLoading(false);
    }
  };


const handleEditTask = (task: FullTask) => {
    if(pendingPoints.current.has(task.id)){setMutationError('Puan kaydediliyor. İşlem bitince tekrar düzenleyin.');return;}
    setMutationError(null);
    setSelectedTask({...task,points:savedPoints.current.get(task.id)??task.points});
    setIsFormOpen(true);
  };

  const handleViewTask = (task: FullTask) => {
    setViewedTask(task);
    setIsDetailsOpen(true);
  };

  const handleDeleteTask = async (id: string) => {
    if (deleteInFlight.current || !window.confirm('Bu görevi silmek istediğinize emin misiniz?')) return;
    deleteInFlight.current = true;
    setDeleting(true);
    setMutationError(null);
    try {
      await supabaseDeleteTask(id);
      await fetchTasks(true);
    } catch (error) {
      setMutationError(error instanceof Error ? error.message : 'Görev silinemedi. Lütfen tekrar deneyin.');
    } finally {
      deleteInFlight.current = false;
      setDeleting(false);
    }
  };

  // --- DRAG & DROP MANTIĞI (Düzeltilmiş Kısım) ---

  // Framer Motion'ın sarmalayıcı hatasını aşmak için event tipini 'any' yapıyoruz
  // veya direkt standart HTML sürükleme event'ine zorluyoruz.
  const handleDragStart = (e: React.DragEvent<HTMLDivElement>, taskId: string) => {
    e.dataTransfer.setData('text/plain', taskId);
    e.dataTransfer.effectAllowed = 'move';
  };

  const onDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
  };

const onDrop = async (e: React.DragEvent<HTMLDivElement>, columnId: TaskStatus) => {
    e.preventDefault();
    const taskId = e.dataTransfer.getData('text/plain');
    const task = tasks.find(t => t.id === taskId);
    
    if (!task || task.status === columnId) return;
    if (movingTask.current || pendingPoints.current.has(taskId)) { setMutationError('Önceki görev değişikliği kaydediliyor.'); return; }
    if (!task.assignee_id) { setMutationError('Önce bir üye atayın.'); return; }

    // ATAMA ZORUNLULUĞU KONTROLÜ:
    // Eğer görev 'backlog' sütunundan başka bir sütuna sürükleniyorsa
    // ve görevde biri atanmamışsa, işlemi durdur ve modalı aç
    if (task.status === 'backlog' && columnId !== 'backlog') {
      const isAssigned = task.assignee_id && task.assignee_id.trim() !== '';
      
      if (!isAssigned) {
        // Kullanıcıyı bilgilendir
        window.alert('Bu görevi başlatmak için önce birini atamalısınız!');
        // Edit modalı aç
        handleEditTask(task);
        // Status güncelleme işlemini durdur
        return;
      }
    }

    // Capacity is checked atomically by the database trigger.
    // Normal akış: Status güncelle
    try {
      setMutationError(null);
      movingTask.current=task.id;
      // Invalidate a read started before the optimistic move.
      fetchGeneration.current++;
      setTasks(prev=>prev.map(item=>item.id===task.id?{...item,status:columnId}:item));
      const saved=await supabaseUpdateTask(task.id, { status: columnId });
      setTasks(prev=>prev.map(item=>item.id===task.id?{...item,...saved,members:item.members,points:savedPoints.current.get(item.id)??saved.points}:item));
      setViewedTask(prev=>prev?.id===task.id?{...prev,...saved,members:prev.members}:prev);
    } catch (error) {
      // Roll back only the moved status, preserving other edits.
      setTasks(prev=>prev.map(item=>item.id===task.id?{...item,status:task.status}:item));
      setMutationError(error instanceof Error ? error.message : 'Görev güncellenemedi.');
    } finally {
      movingTask.current=null;
      void fetchTasks(true);
    }
  };

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });
  };

  console.log('Render - authLoading:', authLoading, 'isAuthenticated:', isAuthenticated, 'loading:', loading, 'tasks.length:', tasks.length);
  
  if (authLoading) {
    return <div className="flex h-64 items-center justify-center text-silver-500">Kimlik doğrulanıyor...</div>;
  }
  
  if (!isAuthenticated) {
    return <div className="flex h-64 items-center justify-center text-red-400">
      Giriş yapmanız gerekiyor
    </div>;
  }

  if (error) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="text-center">
          <AlertTriangle className="h-12 w-12 text-red-400 mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-silver-100 mb-2">Veriler yüklenemedi</h3>
          <p className="text-silver-500 mb-4">{error}</p>
          <button 
            onClick={()=>void fetchTasks()}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium transition-colors"
          >
            Tekrar Dene
          </button>
        </div>
      </div>
    );
  }

  if (loading) {
    return <div className="flex h-64 items-center justify-center text-silver-500">Yükleniyor...</div>;
  }

  return (
    <>
      {mutationError && <p role="alert" className="mb-4 text-sm text-red-400">{mutationError}</p>}
      <p className="mb-3 text-sm text-silver-500">Atanmış ve henüz başlamamış işler Yapılacak kolonunda görünür. Atanmamış işler Backlog'dadır.</p>
      <div className="flex items-start gap-3 overflow-x-auto pb-4 kanban-scroll-region">
        {COLUMNS.map((column) => {
          const colTasks = columns[column.id] || [];
          return (
            <div
              key={column.id}
              className="flex w-[min(85vw,248px)] shrink-0 flex-col rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] p-2"
              onDragOver={onDragOver}
              onDrop={(e) => onDrop(e, column.id)}
            >
              <div className="mb-2 flex shrink-0 items-center justify-between">
                <h3 className="font-display text-xs font-semibold text-silver-100">
                  {column.title} ({colTasks.length})
                </h3>
                <div className={`h-3 w-3 rounded-full bg-${column.color}-400`} />
              </div>

              <div role="region" aria-label={`${column.title} görevleri`} tabIndex={0} className="relative min-h-[120px] max-h-[min(65dvh,680px)] space-y-1.5 overflow-y-auto overscroll-contain pr-1 kanban-scroll-region focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice-500">
                <AnimatePresence mode="popLayout">
                  {colTasks.map((task) => (
                    <motion.div
                      key={task.id}
                      layout
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.9 }}
                      // Framer Motion 'drag' özelliğini kullanmıyoruz (manuel drag yapıyoruz)
                      // Tip hatasını çözmek için 'any' casting yapıyoruz
                      draggable
                      onDragStart={(e: any) => handleDragStart(e, task.id)}
                      onMouseLeave={e=>{e.currentTarget.querySelectorAll<HTMLDetailsElement>("details[open]").forEach(menu=>{menu.open=false;});}}
                      className={`group relative rounded-md p-2 border border-white/20 bg-white/5 backdrop-blur-sm shadow-sm cursor-grab active:cursor-grabbing hover:border-white/40 transition-colors ${
                        isOverdue(task) ? 'ring-2 ring-red-500/30 border-red-400/50 bg-red-500/5' : ''
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex items-start gap-1">
                          <button type="button" onClick={()=>handleViewTask(task)} className="min-w-0 flex-1 text-left break-words text-xs font-medium text-silver-100 leading-snug hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice-500">{task.title}</button>
                          <div className="flex shrink-0 items-center gap-0.5 opacity-100 sm:opacity-0 group-hover:opacity-100 group-focus-within:opacity-100">
                            <button type="button" aria-label="Düzenle" title="Düzenle" onClick={()=>handleEditTask(task)} className="p-1 rounded text-silver-400 hover:bg-white/10"><Edit3 className="h-3 w-3"/></button>
                            <details className="relative" onMouseLeave={e=>{e.currentTarget.open=false;}} onKeyDown={e=>{if(e.key==='Escape'){e.currentTarget.open=false;e.currentTarget.querySelector('summary')?.focus();}}}><summary aria-label="Daha fazla işlem" title="Daha fazla işlem" className="cursor-pointer list-none p-1 rounded text-silver-400 hover:bg-white/10"><MoreHorizontal className="h-3 w-3"/></summary><div className="absolute right-0 top-full z-20 min-w-28 rounded-md border border-[var(--border-color)] bg-coal-800 p-1 shadow-lg"><button type="button" onClick={()=>handleViewTask(task)} className="block w-full text-left p-1.5 text-xs hover:bg-white/10">Görüntüle</button><button type="button" disabled={deleting} onClick={()=>void handleDeleteTask(task.id)} className="block w-full text-left p-1.5 text-xs text-red-400 hover:bg-white/10">Sil</button></div></details>
                          </div>
                        </div>
                        {task.deadline&&<div className={`flex items-center gap-1 text-[10px] ${isOverdue(task)?'text-red-400 font-medium':'text-silver-400'}`}><Calendar className="h-3 w-3"/>Son tarih: {formatDate(task.deadline)}{isLateCompleted(task)&&<span title="Geç tamamlandı"><Clock className="h-3 w-3 text-red-400"/></span>}</div>}
                        <div className="flex items-center justify-end gap-2 text-[10px] text-silver-400">
                          <span className="mr-auto"><TaskKindBadge kind={task.task_kind}/><TaskPriorityBadge priority={task.task_priority}/></span>
                          <InlineTaskPoints task={task} editable={!!profile&&['Admin','Super Admin'].includes(profile.system_role)} onSaving={pending=>{if(pending)pendingPoints.current.add(task.id);else pendingPoints.current.delete(task.id)}} onSaved={saved=>{fetchGeneration.current++;savedPoints.current.set(saved.id,saved.points??0);setTasks(prev=>prev.map(t=>t.id===saved.id?{...t,points:saved.points}:t));setViewedTask(prev=>prev?.id===saved.id?{...prev,points:saved.points}:prev);void fetchTasks(true)}}/>
                          {(contributorBadges[task.id]??[]).slice(0,4).map(member=><span key={member.member_id} title={`Katkı veren: ${member.name}`} aria-label={`Katkı veren: ${member.name}`} className="relative flex h-5 w-5 shrink-0 items-center justify-center overflow-hidden rounded-full bg-coal-600 text-[10px] text-silver-100">{member.name.slice(0,1)}{member.avatar&&<StoredPhoto src={member.avatar} alt="" referrerPolicy="no-referrer" onError={e=>{e.currentTarget.style.display='none'}} className="absolute inset-0 h-full w-full object-cover"/>}</span>)}{(contributorBadges[task.id]?.length??0)>4&&<span title="Diğer katkı verenler">+{contributorBadges[task.id].length-4}</span>}
                          {task.assignee_id&&<span tabIndex={0} title={`Atanan: ${task.members?.name??'Üye'}`} aria-label={`Atanan: ${task.members?.name??'Üye'}`} className="relative flex h-5 w-5 shrink-0 items-center justify-center overflow-hidden rounded-full bg-coal-600 text-[10px] text-silver-100">{task.members?.name?.slice(0,1).toLocaleUpperCase('tr-TR')??'—'}{task.members?.avatar&&<StoredPhoto src={task.members.avatar} alt="" referrerPolicy="no-referrer" onError={e=>{e.currentTarget.style.display='none'}} className="absolute inset-0 h-full w-full object-cover"/>}</span>}
                        </div>
                      </div>
                    </motion.div>
                  ))}
                </AnimatePresence>

                {colTasks.length === 0 && (
                  <div className="h-16 flex flex-col items-center justify-center text-silver-600 rounded-xl border-2 border-dashed border-white/5">
                    <span className="text-xs">Henüz görev yok</span>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

<TaskFormModal
        isOpen={isFormOpen}
        onClose={() => {
          setIsFormOpen(false);
          setSelectedTask(null);
        }}
        task={selectedTask}
        onSuccess={()=>void fetchTasks(true)}
      />

      <TaskDetailsModal
        isOpen={isDetailsOpen}
        onClose={() => {
          setIsDetailsOpen(false);
          setViewedTask(null);
        }}
        task={viewedTask}
        onEdit={handleEditTask}
      />
    </>
  );
};
