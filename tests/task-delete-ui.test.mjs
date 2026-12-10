import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import React from 'react';
import { act, create } from 'react-test-renderer';
import ts from 'typescript';

test('task forms and details escape scrolling ancestors with native dialog',()=>{
 const dialog=readFileSync(new URL('../src/components/tasks/TaskViewportDialog.tsx',import.meta.url),'utf8');
 assert.match(dialog,/createPortal\(/);assert.match(dialog,/dialog\.showModal\(\)/);assert.match(dialog,/onCancel=/);assert.match(dialog,/previous\.focus/);assert.match(dialog,/document\.body\.style\.overflow=oldOverflow/);
 for(const file of ['TaskFormModal','TaskDetailsModal']) assert.match(readFileSync(new URL('../src/components/tasks/'+file+'.tsx',import.meta.url),'utf8'),/<TaskViewportDialog/);
 });

const require = createRequire(import.meta.url);
const empty = () => null;

function loadPage(deleteTask, role = 'Admin') {
  const source = readFileSync(new URL('../src/pages/TasksPage.tsx', import.meta.url), 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText;
  const exports = {};
  const dependencies = {
    '../context/UserProfileContext': { useUserProfile: () => ({ profile: role ? { system_role: role } : null, isLoading: false }) },
    'react': React,
    'react/jsx-runtime': require('react/jsx-runtime'),
    'lucide-react': new Proxy({}, { get: () => empty }),
    '../components/tasks/BacklogView': { BacklogView: empty },
    '../components/tasks/TaskTable': { TaskTable: ({ onDelete }) => React.createElement('button', { onClick: () => onDelete('task-1') }, 'Tablodan sil') },
    '../components/tasks/TaskFormModal': { TaskFormModal: empty },
    '../components/tasks/TaskDetailsModal': { TaskDetailsModal: empty },
    '../components/kanban/KanbanBoard': { KanbanBoard: empty },
    '../components/tasks/ArchivedTaskTable': { ArchivedTaskTable: empty },
    '../lib/supabaseTasks': { getTasks: async () => ({ data: [] }), deleteTask, updateTask: async()=>{} },
    '../lib/supabaseTasksArchive': { getArchivedTasks: async () => ({ data: [], total: 0 }) },
    '../lib/supabaseTasksRestore': { restoreArchivedTaskToDone: async () => {} },
  };
  runInNewContext(compiled, {
    exports, console, Error,
    require: (name) => {
      if (name in dependencies) return dependencies[name];
      throw new Error(`Unexpected import: ${name}`);
    },
  });
  return exports.TasksPage;
}

test('table deletion requires confirmation, prevents repeats, and shows failures', async () => {
  let rejectDelete;
  let attempts = 0;
  const pending = new Promise((_, reject) => { rejectDelete = reject; });
  const Page = loadPage(() => { attempts += 1; return pending; });
  let view;
  await act(async () => { view = create(React.createElement(Page)); });
  const buttons = () => view.root.findAllByType('button');
  const findButton = (text) => buttons().find((button) =>
    button.children.includes(text) || button.findAllByType('span').some((span) => span.children.includes(text)));
  await act(async () => { findButton('Tablo').props.onClick(); });
  await act(async () => { findButton('Tablodan sil').props.onClick(); });
  assert.equal(attempts, 0);
  await act(async () => {
    const confirm = findButton('Sil');
    confirm.props.onClick();
    confirm.props.onClick();
  });
  assert.equal(attempts, 1);
  assert.equal(findButton('Siliniyor…').props.disabled, true);
  await act(async () => { rejectDelete(new Error('Yetki yok')); });
  assert.equal(view.root.findByProps({ role: 'alert' }).children.join(''), 'Yetki yok');
  assert.ok(findButton('Sil'));
  await act(async () => { view.unmount(); });
});

for (const role of ['Member', 'Leader', null]) {
  test(`management task controls are unavailable for ${role}`, async () => {
    let calls = 0;
    const Page = loadPage(() => { calls++; }, role);
    let view;
    await act(async () => { view = create(React.createElement(Page)); });
    assert.equal(view.root.findAllByType('button').length, 0);
    assert.match(JSON.stringify(view.toJSON()), /Kullanıcı paneline git/);
    assert.equal(calls, 0);
    await act(async () => view.unmount());
  });
}

 test('Backlog is separate and only explicit start changes its status',()=>{
 const page=readFileSync(new URL('../src/pages/TasksPage.tsx',import.meta.url),'utf8');
 const board=readFileSync(new URL('../src/components/kanban/KanbanBoard.tsx',import.meta.url),'utf8');
 const backlog=readFileSync(new URL('../src/components/tasks/BacklogView.tsx',import.meta.url),'utf8');
 assert.match(page,/<BacklogView/);assert.match(page,/updateTask\(task.id,\{status:'started'\}\)/);assert.match(backlog,/task.status==='backlog'/);assert.match(board,/\{ id: 'backlog', title: 'Yapılacak \(To Do\)'/);assert.match(board,/column.id!=='backlog'\|\|!!task.assignee_id/);assert.match(board,/status:column.id/);
 });

test('long Kanban columns keep all loaded cards in a bounded keyboard-scrollable region',()=>{
 const source=readFileSync(new URL('../src/components/kanban/KanbanBoard.tsx',import.meta.url),'utf8');
 assert.match(source,/max-h-\[min\(65dvh,680px\)\]/);
 assert.match(source,/overflow-y-auto/);assert.match(source,/tabIndex=\{0\}/);assert.match(source,/colTasks\.map/);assert.match(source,/onDrop=\{/);assert.match(source,/group-focus-within:opacity-100/);
});
