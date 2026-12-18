import React, { useState, useEffect, useRef } from 'react';
import { LayoutList, Kanban, Plus, Trash } from 'lucide-react';
import { BacklogView } from '../components/tasks/BacklogView';
import { TaskTable } from '../components/tasks/TaskTable';
import { TaskFormModal } from '../components/tasks/TaskFormModal';
import { TaskDetailsModal } from '../components/tasks/TaskDetailsModal';
import { KanbanBoard } from '../components/kanban/KanbanBoard';
import { useUserProfile } from '../context/UserProfileContext';
import { FullTask } from '../types/task';
import { getTasks, deleteTask, updateTask } from '../lib/supabaseTasks';
import { ArchivedTaskTable } from '../components/tasks/ArchivedTaskTable';
import { getArchivedTasks } from '../lib/supabaseTasksArchive';
import { ArchivedTask } from '../types/taskArchive';
import { restoreArchivedTaskToDone } from '../lib/supabaseTasksRestore';

export const TasksPage: React.FC = () => {
  const { profile, isLoading } = useUserProfile();
  if (isLoading) return <p className="p-8" role="status">Yükleniyor…</p>;
  if (!profile || !['Admin', 'Super Admin'].includes(profile.system_role)) {
    return <section className="p-8 text-[var(--text-primary)]">
      <h1 className="text-2xl font-bold">Görevlerim</h1>
      <p className="my-4">Görevleri yalnızca yöneticiler değiştirebilir. Size atanan işleri kullanıcı panelinizden takip edebilirsiniz.</p>
      <a href="/profile" className="underline">Kullanıcı paneline git</a>
    </section>;
  }
  return <TaskManagement />;
};

const TaskManagement: React.FC = () => {
  const [tasks, setTasks] = useState<FullTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [taskError,setTaskError]=useState<string|null>(null);
  const [kanbanRefresh,setKanbanRefresh]=useState(0);
  const [archivedTasks, setArchivedTasks] = useState<ArchivedTask[]>([]);
  const [archiveLoading, setArchiveLoading] = useState(false);

  // Archive paging
  const archiveLimit = 10;
  const [archivePage, setArchivePage] = useState(1);
  const [archiveTotal, setArchiveTotal] = useState(0);


  const [viewMode, setViewMode] = useState<'table' | 'kanban' | 'archive' | 'backlog'>('kanban');

  const [selectedTask, setSelectedTask] = useState<FullTask | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const viewedFromArchive=useRef(false);
  const [viewedTask, setViewedTask] = useState<FullTask | null>(null);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const deleteInFlight = useRef(false);

  const fetchGeneration=useRef(0);
  const fetchTasks = async () => {
    const generation=++fetchGeneration.current;
    setLoading(true);
    try {
      setTaskError(null);
      const all:FullTask[]=[];
      for(let page=1;;page++){
        const response=await getTasks({page,limit:100,sortBy:'id',sortOrder:'asc'});
        all.push(...response.data);
        if(!response.hasNext)break;
      }
      if(generation!==fetchGeneration.current)return;
      setTasks(all);
      if(!viewedFromArchive.current)setViewedTask(prev=>prev?all.find(t=>t.id===prev.id)??null:null);
    } catch (error) {
      if(generation===fetchGeneration.current)setTaskError(error instanceof Error?error.message:'Görevler yüklenemedi.');
    } finally {
      if(generation===fetchGeneration.current)setLoading(false);
    }
  };

  useEffect(() => {
    fetchTasks();
  }, []);

  const handleEdit = (task: FullTask) => {
    setSelectedTask(task);
    setIsFormOpen(true);
  };

  useEffect(() => {
    if (viewMode !== 'archive') return;

    setArchiveLoading(true);
    (async () => {
      try {
        const res = await getArchivedTasks({ page: archivePage, limit: archiveLimit });
        setArchivedTasks(res.data || []);
        setArchiveTotal(res.total ?? 0);
      } catch (e) {
        console.error('Arşiv yüklenemedi:', e);
      } finally {
        setArchiveLoading(false);
      }
    })();
  }, [viewMode, archivePage]);


  const handleAdd = () => {
    setSelectedTask(null);
    setIsFormOpen(true);
  };

  useEffect(() => {
    // whenever we enter archive mode, reset to first page
    if (viewMode === 'archive') setArchivePage(1);
  }, [viewMode]);


  const handleFormSuccess = () => {
    fetchTasks();
    setKanbanRefresh(v=>v+1);
  };
  const startBacklog=async(task:FullTask)=>{
    if(task.status!=='backlog'||!task.assignee_id)return;
    try{setTaskError(null);await updateTask(task.id,{status:'started'},'backlog');handleFormSuccess();}
    catch(error){setTaskError(error instanceof Error?error.message:'Görev başlatılamadı.');}
  };
  useEffect(()=>{if(viewMode==='backlog'||viewMode==='table')void fetchTasks()},[viewMode]);

  const handleDelete = async (id: string) => {
    if (deleteInFlight.current) return;
    deleteInFlight.current = true;
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteTask(id);
      setDeleteConfirm(null);
      await fetchTasks();
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : 'Görev silinemedi. Lütfen tekrar deneyin.');
    } finally {
      deleteInFlight.current = false;
      setDeleting(false);
    }
  };

const handleViewTask = (task: FullTask) => {
    viewedFromArchive.current=false;
    setViewedTask(task);
    setIsDetailsOpen(true);
  };

  return (
    <div className="relative mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="mb-8 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-silver-100">
            Görev Yönetimi
          </h1>
          <p className="mt-2 text-xl text-silver-500">
            {viewMode === 'kanban' ? 'Kanban görünümü' : viewMode === 'backlog' ? 'Backlog görünümü' : viewMode === 'archive' ? 'Arşiv görünümü' : 'Tablo görünümü'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={handleAdd}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl font-semibold text-sm bg-gradient-to-r from-emerald-500 to-emerald-600 text-white hover:from-emerald-600 hover:to-emerald-700 shadow-lg hover:shadow-xl transition-all"
          >
            <Plus className="h-4 w-4" />
            Yeni Görev
          </button>
          <div className="flex flex-wrap bg-white/5 border border-white/10 rounded-xl p-1">
            <button type="button" onClick={()=>setViewMode('backlog')} aria-pressed={viewMode==='backlog'} className={`p-2 rounded-lg text-xs font-medium ${viewMode==='backlog'?'bg-[var(--accent)] text-white':'text-silver-400'}`}>Backlog</button>
            <button
              onClick={() => setViewMode('kanban')}
              className={`p-2 rounded-lg transition-all flex items-center gap-1 ${
                viewMode === 'kanban'
                  ? 'bg-gradient-to-r from-ice-500 to-blue-500 text-white shadow-lg'
                  : 'text-silver-400 hover:text-silver-200'
              }`}
            >
              <Kanban className="h-4 w-4" />
              <span className="text-xs font-medium">Kanban</span>
            </button>
            <button
              onClick={() => setViewMode('table')}
              className={`p-2 rounded-lg transition-all flex items-center gap-1 ${
                viewMode === 'table'
                  ? 'bg-gradient-to-r from-ice-500 to-blue-500 text-white shadow-lg'
                  : 'text-silver-400 hover:text-silver-200'
              }`}
            >
              <LayoutList className="h-4 w-4" />
              <span className="text-xs font-medium">Tablo</span>
            </button>
            <button
              onClick={() => setViewMode('archive')}
              className={`p-2 rounded-lg transition-all flex items-center gap-1 ${
                viewMode === 'archive'
                  ? 'bg-gradient-to-r from-emerald-500 to-emerald-600 text-white shadow-lg'
                  : 'text-silver-400 hover:text-silver-200'
              }`}
            >
              <span className="text-xs font-medium">Arşiv</span>
            </button>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="glass-card rounded-3xl p-1">
        <div className="bg-coal-800/50 rounded-2xl overflow-hidden">
          {viewMode === 'kanban' ? (
            <KanbanBoard refreshTrigger={kanbanRefresh} />
          ) : viewMode === 'backlog' ? (
            <BacklogView tasks={tasks} loading={loading} error={taskError} onEdit={handleEdit} onStart={startBacklog}/>
          ) : viewMode === 'table' ? (
            <TaskTable
              tasks={tasks}
              onEdit={handleEdit}
              onDelete={(id) => { setDeleteError(null); setDeleteConfirm(id); }}
              onView={handleViewTask}
              loading={loading}
            />
          ) : (
              <ArchivedTaskTable
                tasks={archivedTasks}
                loading={archiveLoading}
                currentPage={archivePage}
                pageSize={archiveLimit}
                total={archiveTotal}
                onPageChange={(nextPage) => setArchivePage(nextPage)}
                onView={(task) => {
                  // archived task için detay modal’ı FullTask bekliyor; şu an archived modelinden minimal alanlarla dönüyoruz.
                  viewedFromArchive.current=true;
                  setViewedTask(task as any);
                  setIsDetailsOpen(true);
                }}
                onRestore={async (archivedTaskId) => {
                  try {
                    await restoreArchivedTaskToDone(archivedTaskId);

                    // restore sonrası: arşiv listesini güncelle + aktif listeyi de yenile
                    const res = await getArchivedTasks({ page: archivePage, limit: archiveLimit });
                    setArchivedTasks(res.data || []);
                    setArchiveTotal(res.total ?? 0);

                    fetchTasks();
                  } catch (e) {
                    console.error('Arşivden çıkarma başarısız:', e);
                  }
                }}
              />
          )}

        </div>
      </div>

      {/* Task Form Modal */}
     <TaskFormModal
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        task={selectedTask}
        onSuccess={handleFormSuccess}
      />


      {/* Task Details Modal */}
      <TaskDetailsModal
        isOpen={isDetailsOpen}
        onClose={() => {
          setIsDetailsOpen(false);
          setViewedTask(null);
        }}
        task={viewedTask}
        onEdit={handleEdit}
      />

      {/* Delete Confirmation */}
      {deleteConfirm && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/70 backdrop-blur-xl" onClick={() => { if (!deleting) setDeleteConfirm(null); }} />
          <div className="relative w-full max-w-sm bg-coal-900/95 border border-white/10 rounded-2xl p-6 shadow-3xl">
            <div className="flex items-center gap-3 mb-6">
              <div className="p-2 rounded-xl bg-red-500/10 border border-red-500/20">
                <Trash className="h-5 w-5 text-red-400" />
              </div>
              <h3 className="text-lg font-bold text-white">Görev Sil</h3>
            </div>
            <p className="text-silver-300 mb-6">
              Bu görevi silmek istediğinize emin misiniz? Bu işlem geri alınamaz.
            </p>
            {deleteError && <p role="alert" className="mb-4 text-sm text-red-400">{deleteError}</p>}
            <div className="flex gap-3">
              <button
                disabled={deleting}
                onClick={() => setDeleteConfirm(null)}
                className="flex-1 px-4 py-2.5 rounded-xl border border-white/20 text-silver-400 hover:bg-white/10 transition-all text-sm font-medium"
              >
                İptal
              </button>
              <button
                disabled={deleting}
                onClick={() => void handleDelete(deleteConfirm)}
                className="flex-1 px-4 py-2.5 rounded-xl bg-red-500/90 hover:bg-red-600 text-white shadow-lg hover:shadow-xl transition-all text-sm font-semibold"
              >
                {deleting ? 'Siliniyor…' : 'Sil'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

