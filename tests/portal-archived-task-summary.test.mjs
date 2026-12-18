import test from 'node:test';
import assert from 'node:assert/strict';
import {isComplete,taskSummary,taskTiming} from '../apps/member-portal/src/taskTiming.ts';
test('archived task is counted once as complete, never overdue or active',()=>{
 const archived={id:'a',title:'Archived',status:'in_progress',archived:true,deadline:'2026-01-01T00:00:00Z'};
 const active={id:'b',title:'Active',status:'started',deadline:'2026-01-01T00:00:00Z'};
 const now=Date.parse('2026-12-16T00:00:00Z');
 assert.equal(isComplete(archived),true);
 assert.equal(taskTiming(archived,now).kind,'completedUnknown');
 assert.deepEqual(taskSummary([archived,active],now),{total:2,complete:1,overdue:1,active:1,other:0});
});
