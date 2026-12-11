import {TASK_PRIORITY_LABELS,type TaskPriority} from '../../types/task';
const colors:Record<TaskPriority,string>={low:'text-silver-400',normal:'text-silver-400',high:'text-amber-400',urgent:'text-red-400'};
export function TaskPriorityBadge({priority}:{priority?:TaskPriority}){if(!priority||!Object.prototype.hasOwnProperty.call(TASK_PRIORITY_LABELS,priority))return null;return <span className={`ml-1 inline-flex rounded border border-current px-1 text-[10px] font-medium ${colors[priority]}`} title="Görev önceliği">{TASK_PRIORITY_LABELS[priority]}</span>}
