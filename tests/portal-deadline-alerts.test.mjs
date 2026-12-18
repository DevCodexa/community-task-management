import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../apps/member-portal/src/Dashboard.tsx',import.meta.url),'utf8');
const css=readFileSync(new URL('../apps/member-portal/src/deadline-alerts.css',import.meta.url),'utf8');
test('deadline summary animates only positive warning counts and honors motion preferences',()=>{
  assert.match(source,/stats\.overdue>0\?" pulsing"/);
  assert.match(source,/soon>0\?" pulsing"/);
  assert.match(source,/ttc\.portal\.warningMotion/);
  assert.match(css,/\.motion-off \.deadline-alert-icon\.pulsing\s*\{\s*animation:\s*none/);
  assert.match(css,/prefers-reduced-motion: reduce/);
  assert.match(css,/2\.6s ease-in-out infinite/);
});
