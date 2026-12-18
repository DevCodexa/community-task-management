// Legacy added/completed/deleted notices were broadcast. Their actor_id is
// the assignee, so recipient alone is insufficient to show them in the portal.
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function taskNotificationScope(memberId:string){
 if(!uuid.test(memberId))throw Error('Invalid member ID');
 return 'type.in.(task_assigned,task_due,task_overdue,task_contributor,event_due),and(type.in.(task_added,task_completed,task_deleted),actor_id.eq.'+memberId+')';
}
export function notificationTaskHref(row:{type:string;related_id:string|null}) {
 if(row.type==='event_due')return '/?section=tickets';
 return row.type!=='task_deleted'&&row.related_id&&uuid.test(row.related_id)?'/?task='+encodeURIComponent(row.related_id):null;
}
