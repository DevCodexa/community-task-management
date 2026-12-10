import test from 'node:test';
import assert from 'node:assert/strict';
import {deadlineForSave,deadlineToInput} from '../src/lib/taskDeadline';
test('deadline is displayed in Istanbul and saved without losing precision',()=>{
 const old='2026-12-17T14:30:29.123Z';assert.equal(deadlineToInput(old),'2026-12-17T17:30');assert.equal(deadlineForSave('2026-12-17T17:30',old),old);assert.equal(deadlineForSave('2026-12-17T18:30',old),'2026-12-17T15:30:00.000Z');assert.equal(deadlineForSave('',old),null);assert.throws(()=>deadlineForSave('2026-02-30T12:00'));assert.equal(deadlineToInput('2026-12-16T22:15:00Z'),'2026-12-17T01:15');
});
