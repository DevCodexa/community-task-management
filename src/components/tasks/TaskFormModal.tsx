import { deadlineToInput, deadlineForSave } from '../../lib/taskDeadline';
import React, { useState, useEffect, useRef, useMemo } from 'react';
import './task-status-select.css';
import { 
  X, 
  Save, 
  Calendar, 
  Star, 
  AlertCircle,
  CheckCircle2,
  Loader2 ,
  Image,
} from 'lucide-react';
import { createTask, updateTask, isActiveStatus, getTaskDeliveryCapability, getTaskKindCapability, getTaskPriorityCapability } from '../../lib/supabaseTasks';
import { archiveTaskNow } from '../../lib/supabaseManualArchive';

import { FullTask, TaskStatus, TASK_STATUS_VALUES, TaskFormData, TaskKind, TASK_KIND_LABELS, TaskPriority, TASK_PRIORITY_LABELS } from '../../types/task';
import { FullMember } from '../../types/member';
import { TaskViewportDialog } from './TaskViewportDialog';

interface TaskFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  task?: FullTask | null;
  onSuccess: () => void;
}

export const TaskFormModal: React.FC<TaskFormModalProps> = ({
  isOpen,
  onClose,
  task,
  onSuccess
}) => {
const descriptionRef = useRef<HTMLTextAreaElement>(null);
  const [formData, setFormData] = useState<Omit<TaskFormData, 'assignee_id'> & { assignee_id: string }>({
    title: '',
    description: '',
    deadline: '',
    image_url: '',
      resource_url: '',
      requires_delivery_link: false,
      task_kind: 'general',
      task_priority: 'normal',
    points: 1,
    assignee_id: '',
    status: 'backlog'
  });
const [members, setMembers] = useState<FullMember[]>([]);
  const [deliverySupported,setDeliverySupported]=useState(false);
  const [kindSupported,setKindSupported]=useState(false);
  const [prioritySupported,setPrioritySupported]=useState(false);
  useEffect(()=>{let active=true;setPrioritySupported(!!task?.task_priority);if(isOpen&&!task?.task_priority)void getTaskPriorityCapability().then(ok=>{if(active)setPrioritySupported(ok)});return()=>{active=false}},[isOpen,task]);
  useEffect(()=>{let active=true;setKindSupported(!!task?.task_kind);if(isOpen&&!task?.task_kind)void getTaskKindCapability().then(ok=>{if(active)setKindSupported(ok)});return()=>{active=false}},[isOpen,task]);
  const [membersLoading, setMembersLoading] = useState(false);
  const [membersError, setMembersError] = useState('');
  const [loading, setLoading] = useState(false);
  const [archiveLoading, setArchiveLoading] = useState(false);
  const [error, setError] = useState('');


  useEffect(()=>{
    let active=true;
    setDeliverySupported(typeof task?.requires_delivery_link==='boolean');
    if(isOpen && typeof task?.requires_delivery_link!=='boolean')void getTaskDeliveryCapability().then(supported=>{if(active)setDeliverySupported(supported)});
    return()=>{active=false};
  },[isOpen,task]);

  useEffect(() => {
    if (isOpen) {
      fetchMembers();
      if (task) {
        setFormData({
          title: task.title,
          description: task.description || '',
          deadline: deadlineToInput(task.deadline),
          image_url: task.image_url || '',
          resource_url: task.resource_url || '',
          requires_delivery_link: task.requires_delivery_link ?? false,
          task_kind: task.task_kind ?? 'general',
          task_priority: task.task_priority ?? 'normal',
          points: task.points,
          assignee_id: task.assignee_id || '',
          status: task.status
        });
      } else {
        resetForm();
      }
    }
  }, [isOpen, task]);

const fetchMembers = async () => {
    setMembersLoading(true);
    setMembersError('');
    try {
      const { getMembers } = await import('../../lib/supabaseMembers');
      const all: FullMember[] = [];
      let page = 1;
      while (true) {
        const response = await getMembers({ page, limit: 100, sortBy: 'id', sortOrder: 'asc' });
        all.push(...response.data);
        if (!response.hasNext) break;
        page++;
      }
      setMembers(all);
    } catch (err) {
      setMembers([]);
      setMembersError(err instanceof Error ? err.message : 'Üyeler yüklenemedi.');
    } finally {
      setMembersLoading(false);
    }
  };

  const membersWithCapacity = useMemo(() => members.map(member => {
    const currentTaskCount = member.active_tasks ?? 0;
    const limit = member.total_tasks ?? 3;
    const alreadyActive = task?.assignee_id === member.id && isActiveStatus(task.status);
    const isAtCapacity = isActiveStatus(formData.status ?? 'backlog') && !alreadyActive && currentTaskCount >= limit;
    return { ...member, currentTaskCount, limit, isAtCapacity };
  }), [members, task, formData.status]);

  const resetForm = () => {
    setFormData({
      title: '',
      description: '',
      deadline: '',
      image_url: '',
      resource_url: '',
      requires_delivery_link: false,
      task_kind: 'general',
      task_priority: 'normal',
      points: 1,
      assignee_id: '',
      status: 'backlog'
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    // Fix UUID error: convert empty string to null
    const {requires_delivery_link,task_kind,task_priority,...legacyForm}=formData;
    const cleanedData = {
      ...legacyForm,
      ...(deliverySupported?{requires_delivery_link:requires_delivery_link??false}:{}),
      ...(kindSupported?{task_kind:task_kind??'general'}:{}),
      ...(prioritySupported?{task_priority:task_priority??'normal'}:{}),
      resource_url: formData.resource_url?.trim() || null,
      assignee_id: formData.assignee_id === '' ? null : formData.assignee_id
    };

    try {
      cleanedData.deadline = deadlineForSave(formData.deadline, task?.deadline);
      if (membersLoading || membersError) throw new Error('Üye bilgileri yüklenmeden görev kaydedilemez.');
      if (isActiveStatus(cleanedData.status ?? 'backlog') && !cleanedData.assignee_id) throw new Error('Aktif görev için bir üye seçin.');
      if (membersWithCapacity.some(m => m.id === cleanedData.assignee_id && m.isAtCapacity)) throw new Error('Seçilen üyenin aktif görev kapasitesi dolu.');
      if (cleanedData.resource_url && !/^https:\/\/[^\s@\\]+$/i.test(cleanedData.resource_url)) throw new Error('Görev bağlantısı geçerli bir HTTPS adresi olmalı');
      if (task) {
        await updateTask(task.id, cleanedData);
      } else {
        await createTask(cleanedData);
      }
      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Form kaydedilemedi');
    } finally {
      setLoading(false);
    }
  };

  const handleManualArchive = async () => {
    if (!task || !['completed','done'].includes(task.status)) return;
    setArchiveLoading(true);
    setError('');

    try {
      await archiveTaskNow(task.id);
      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Arşivlenemedi');
    } finally {
      setArchiveLoading(false);
    }
  };


  if (!isOpen) return null;

  return (
    <TaskViewportDialog label={task ? 'Görev Düzenle' : 'Yeni Görev'} onClose={onClose}>
      <div className="task-dialog-surface relative w-full max-w-2xl mx-auto rounded-2xl border border-white/10 bg-gradient-to-b from-coal-800/95 via-coal-900/90 to-coal-800/95 shadow-3xl backdrop-blur-3xl max-h-full min-h-0 overflow-hidden flex flex-col">
        {/* Header */}
        <div className="shrink-0 bg-coal-900/50 task-dialog-divider border-b border-white/5 p-3 sm:p-4 backdrop-blur-xl z-10">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-2xl bg-gradient-to-br from-emerald-500/10 to-emerald-600/10 border border-emerald-500/20">
                <CheckCircle2 className="h-5 w-5 text-emerald-400" />
              </div>
              <div>
                <h2 className="font-display text-base font-semibold text-silver-100">
                  {task ? 'Görev Düzenle' : 'Yeni Görev'}
                </h2>
                <p className="text-xs text-silver-500">
                  Görev detaylarını girin
                </p>
              </div>
            </div>
            <button
              type="button" aria-label="Kapat" onClick={onClose}
              className="p-2 rounded-xl text-silver-400 hover:text-silver-200 hover:bg-white/10 transition-all"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 sm:p-4 space-y-3">
          <label className="block text-silver-200">Görev / anket bağlantısı (HTTPS)
            <input type="url" maxLength={2048} value={formData.resource_url || ''} onChange={e => setFormData({...formData, resource_url: e.target.value})} placeholder="https://…" className="mt-2 w-full rounded-xl bg-coal-800 p-3" />
          </label>
          {deliverySupported&&<label className="flex items-center gap-2 text-silver-200 text-sm"><input type="checkbox" checked={formData.requires_delivery_link??false} onChange={e=>setFormData({...formData,requires_delivery_link:e.target.checked})}/> Üye tamamladığında HTTPS teslim bağlantısı zorunlu olsun</label>}
          {error && (
            <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/20 flex items-start gap-3">
              <AlertCircle className="h-5 w-5 text-red-400 mt-0.5 flex-shrink-0" />
              <p className="text-sm text-red-400">{error}</p>
            </div>
          )}

          {/* Title */}
          <div>
            <label className="block text-sm font-semibold text-silver-300 mb-2">
              Görev Başlığı *
            </label>
            <input
              type="text"
              value={formData.title}
              onChange={(e) => setFormData({...formData, title: e.target.value})}
              required
              className="w-full px-3 py-2 rounded-lg bg-white/5 border border-white/20 text-silver-100 placeholder-silver-600 focus:outline-none focus:ring-2 focus:ring-ice-500/30 focus:border-white/50 transition-all"
              placeholder="Görev başlığını yazın..."
            />
          </div>

{/* Description - Textarea with LTR support */}
          <div>
            <label className="block text-sm font-semibold text-silver-300 mb-2">
              Açıklama
            </label>
<textarea
              ref={descriptionRef}
              value={formData.description || ''}
              onChange={(e) => setFormData({...formData, description: e.target.value})}
              dir="ltr"
              className="w-full min-h-[90px] px-3 py-2 rounded-lg bg-white/5 border border-white/20 text-silver-100 text-sm placeholder-silver-600 focus:outline-none focus:ring-2 focus:ring-ice-500/30 focus:border-white/50 transition-all resize-y text-left"
              placeholder="Görev açıklamasını yazın..."
            />
            <p className="text-xs text-silver-500 mt-2 flex items-center gap-1">
              <Image className="h-3 w-3" />
              Detaylı açıklama yazabilirsiniz
            </p>
          </div>

          {/* Image URL */}
          <div>
            <label className="block text-sm font-semibold text-silver-300 mb-2">
              Resim URL (Opsiyonel)
            </label>
            <input
              type="url"
              value={formData.image_url}
              onChange={(e) => setFormData({...formData, image_url: e.target.value})}
              className="w-full px-3 py-2 rounded-lg bg-white/5 border border-white/20 text-silver-100 placeholder-silver-600 focus:ring-2 focus:ring-ice-500/30 focus:border-white/50 transition-all"
              placeholder="https://example.com/image.jpg"
            />
            {formData.image_url && (
              <div className="mt-2 p-1">
                <img src={formData.image_url} alt="Önizleme" className="max-w-full max-h-32 rounded-xl object-cover border border-white/20 shadow-lg" />
              </div>
            )}
          </div>

          {!kindSupported&&<p role="status" className="text-xs text-amber-400">Görev etiketi için veritabanı migration kurulumu gerekli.</p>}
          {kindSupported&&<label className="block text-xs font-medium text-silver-300">Görev etiketi<select value={formData.task_kind??'general'} onChange={e=>setFormData({...formData,task_kind:e.target.value as TaskKind})} className="task-status-select mt-1 w-full rounded-lg border px-3 py-2 text-xs">{Object.entries(TASK_KIND_LABELS).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>}
          {/* Grid: Assignee, Points, Status, Deadline */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
{/* Assignee */}
            <div className="sm:col-span-3">
              <label className="block text-xs font-semibold text-silver-400 uppercase tracking-wider mb-2">
                Atanan Üye
              </label>
              <select
                value={formData.assignee_id || ''}
                disabled={membersLoading || !!membersError}
                onChange={(e) => setFormData({...formData, assignee_id: e.target.value})}
                className="w-full px-2 py-2 rounded-lg bg-coal-900 border border-white/20 text-silver-100 text-sm focus:ring-2 focus:ring-ice-500/30 focus:border-white/50 transition-all"
              >
                <option value="" className="bg-coal-900 text-silver-100">Kimse atanmadı</option>
                {membersWithCapacity.map(member => (
                  <option 
                    key={member.id} 
                    value={member.id} 
                    disabled={member.isAtCapacity}
                    className={`bg-coal-900 text-silver-100 ${member.isAtCapacity ? 'opacity-50' : ''}`}
                  >
                    {member.name} - {member.comm_title} {member.isAtCapacity ? `(Kapasite dolu ${member.currentTaskCount}/${member.limit})` : `(${member.currentTaskCount}/${member.limit})`}
                  </option>
                ))}
              </select>
              {membersLoading && <p role="status">Üyeler yükleniyor…</p>}
              {membersError && <p role="alert" className="text-red-400">{membersError} <button type="button" onClick={fetchMembers}>Tekrar dene</button></p>}
              <p className="text-[10px] text-silver-500 mt-1">
                💡 Yalnızca aktif görevler kapasiteye dahildir.
              </p>
            </div>

            {prioritySupported&&<label className="block text-xs font-medium text-silver-300">Öncelik<select aria-label="Öncelik" value={formData.task_priority??'normal'} onChange={e=>setFormData({...formData,task_priority:e.target.value as TaskPriority})} className="task-status-select mt-1 w-full rounded-lg border px-2 py-2 text-xs">{Object.entries(TASK_PRIORITY_LABELS).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>}
            {/* Points */}
            <div>
              <label className="block text-xs font-semibold text-silver-400 uppercase tracking-wider mb-2 flex items-center gap-1">
                Puan <Star className="h-3 w-3 text-amber-400 fill-current" />
              </label>
              <input
                type="number"
                min="1"
                max="100"
                value={formData.points}
                onChange={(e) => setFormData({...formData, points: Number(e.target.value)})}
                className="w-full px-2 py-2 rounded-lg bg-white/5 border border-white/20 text-silver-100 text-sm focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500/50 transition-all"
              />
            </div>

            {/* Status */}
            <div>
              <label className="block text-xs font-semibold text-silver-400 uppercase tracking-wider mb-2">
                Durum
              </label>
              <select
                value={formData.status}
                onChange={(e) => setFormData({...formData, status: e.target.value as TaskStatus})}
                aria-label="Durum"
                className="task-status-select w-full px-2 py-2 rounded-lg border text-sm transition-all"
              >
                {TASK_STATUS_VALUES.map(status => (
                  <option key={status} value={status}>
                    {status.replace('_', ' ').replace(/\\b(\\w)/g, l => l.toUpperCase())}
                  </option>
                ))}
              </select>
            </div>

            {/* Deadline */}
            <div>
              <label className="block text-xs font-semibold text-silver-400 uppercase tracking-wider mb-2">
                Son Tarih (İstanbul)
              </label>
              <div className="relative">
                <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-silver-500" />
<input
                  type="datetime-local"
                  value={formData.deadline || ''}
                  onChange={(e) => setFormData({...formData, deadline: e.target.value})}
                  className="w-full pl-8 pr-2 py-2 rounded-lg bg-white/5 border border-white/20 text-silver-100 text-sm focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500/50 transition-all"
                />
              </div>
            </div>
          </div>

          </div>
          {/* Submit — outside the scroll area */}
          <div className="flex shrink-0 flex-wrap items-center gap-2 p-2 sm:p-3 task-dialog-divider border-t border-white/10 bg-coal-900">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-3 py-2 rounded-lg text-xs font-semibold text-silver-400 hover:text-silver-200 hover:bg-white/10 transition-all border border-white/10"
            >
              İptal
            </button>

            {task && (task.status === 'completed' || task.status === 'done') && (
              <button
                type="button"
                onClick={handleManualArchive}
                disabled={archiveLoading}
                className="flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold bg-gradient-to-r from-emerald-500/10 to-emerald-600/10 text-emerald-300 hover:from-emerald-500/20 hover:to-emerald-700/20 shadow-lg hover:shadow-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed border border-emerald-500/20"
              >
                {archiveLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Arşivleniyor...
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4" />
                    Manuel Arşivle
                  </>
                )}
              </button>
            )}

            <button
              type="submit"
              disabled={loading || membersLoading || !!membersError}
              className="flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold bg-gradient-to-r from-emerald-500 to-emerald-600 text-white hover:from-emerald-600 hover:to-emerald-700 shadow-lg hover:shadow-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed border-0"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Kaydediliyor...
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" />
                  Kaydet
                </>
              )}
            </button>
          </div>

        </form>
      </div>
    </TaskViewportDialog>
  );
};
