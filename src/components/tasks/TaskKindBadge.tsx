import {TASK_KIND_LABELS,type TaskKind} from '../../types/task';
const palette:Record<TaskKind,string>={general:'bg-coal-600 text-silver-200',bug:'bg-red-500/15 text-red-400',enhancement:'bg-ice-500/15 text-ice-400',research:'bg-purple-500/15 text-purple-400'};
export function TaskKindBadge({kind}:{kind?:TaskKind}){if(!kind||!Object.prototype.hasOwnProperty.call(TASK_KIND_LABELS,kind))return null;return <span className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-medium ${palette[kind]}`}>{TASK_KIND_LABELS[kind]}</span>}
