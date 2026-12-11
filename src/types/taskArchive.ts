import { TaskStatus, TaskKind, TaskPriority } from './task';

export interface ArchivedTask {
  id: string;
  title: string;
  description: string;
  deadline: string | null;
  image_url: string;
  points: number;
  assignee_id: string | null;

  status: TaskStatus;

  created_at: string;
  updated_at: string;

  // Legacy timestamp is retained for audit, not completion timing.
  completed_at: string | null;
  resource_url: string | null;
  requires_delivery_link?: boolean;
  task_kind?: TaskKind;
  task_priority?: TaskPriority;
  delivery_url?: string | null;
  done_completed_at: string | null;
  done_completed_by: string | null;
  done_completed_by_name?: string | null;
  completion_actor_name?: string | null;

  // archive metadata
  archived_at: string;
  archived_reason: string;

  // optional join for assignee
  members?: {
    name: string;
    avatar: string;
    comm_title?: string;
  } | null;
}

