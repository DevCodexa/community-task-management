import { supabase } from './supabase';
import { ArchivedTask } from '../types/taskArchive';
import { TaskError } from '../types/task';

const toTaskError = (error: any): TaskError => ({
  message: error?.message || 'Bilinmeyen hata oluştu',
  code: error?.code,
  details: error?.details,
  hint: error?.hint,
});

const throwError = (error: any): never => {
  const taskError = toTaskError(error);
  throw new Error(taskError.message);
};

export const getArchivedTasks = async (params?: {
  search?: string;
  page?: number;
  limit?: number;
}): Promise<{ data: ArchivedTask[]; total: number }> => {
  const { search, page = 1, limit = 50 } = params || {};
  const from = (page - 1) * limit;
  const to = from + limit - 1;

  // Only assignee_id has a foreign key in the deployed archive schema.
  // Fetch completion actor names separately under existing member RLS.
  let query = supabase
    .from('archived_tasks')
    .select(
      `
      *,
      assignee:members!archived_tasks_assignee_id_fkey(name, avatar, comm_title)
      `,
      { count: 'exact' }
    )
    .order('archived_at', { ascending: false })
    .range(from, to);

  if (search?.trim()) {
    const s = search.trim();
    query = query.or(`title.ilike.%${s}%,description.ilike.%${s}%`);
  }

  const { data, error, count } = await query;
  if (error) throwError(error);

  const actorIds=[...new Set((data??[]).map(row=>row.done_completed_by).filter(Boolean))];
  const actorNames=new Map<string,string>();
  if(actorIds.length){
    const {data:actors,error:actorError}=await supabase.from('members').select('id,name').in('id',actorIds);
    if(actorError)throwError(actorError);
    for(const actor of actors??[])actorNames.set(actor.id,actor.name);
  }
  const completionActors=new Map<string,string|null>();
  const taskIds=(data??[]).map(row=>row.id);
  if(taskIds.length){
    const {data:actors,error:actorError}=await supabase.rpc('read_completion_actors',{p_ids:taskIds});
    if(actorError && actorError.code!=='PGRST202' && actorError.code!=='42883')throwError(actorError);
    for(const actor of actors??[])completionActors.set(actor.task_id,actor.actor_name);
  }
  const mapped: ArchivedTask[] = (data || []).map((t: any) => ({
    id: t.id,
    title: t.title,
    description: t.description,
    deadline: t.deadline,
    image_url: t.image_url,
    points: t.points,
    assignee_id: t.assignee_id,
    status: t.status,
    created_at: t.created_at,
    updated_at: t.updated_at,
    completed_at: t.completed_at,
    resource_url: t.resource_url,
    requires_delivery_link: t.requires_delivery_link,
    task_kind: t.task_kind,
    task_priority: t.task_priority,
    delivery_url: t.delivery_url,
    done_completed_at: t.completed_at,
    done_completed_by: t.done_completed_by,
    archived_at: t.archived_at,
    archived_reason: t.archived_reason,
    done_completed_by_name: actorNames.get(t.done_completed_by) ?? null,
    completion_actor_name: completionActors.get(t.id) ?? null,
    members: t.assignee
      ? {
          name: t.assignee.name,
          avatar: t.assignee.avatar,
          comm_title: t.assignee.comm_title,
        }
      : null,
  }));

  return { data: mapped, total: count ?? 0 };
};


