import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import React from 'react';
import { act, create } from 'react-test-renderer';
import ts from 'typescript';

const require = createRequire(import.meta.url);

function loadComponents(state, rpc) {
  const source = readFileSync(new URL('../src/pages/ProfilePage.tsx', import.meta.url), 'utf8');
  const code = ts.transpileModule(source.replaceAll('import.meta.env','testEnv'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText;
  const exports = {};
  const dependencies = {
    react: React,
    'react/jsx-runtime': require('react/jsx-runtime'),
    '../lib/supabase': { supabase: { rpc: (...args) => args[0]==='get_my_membership_summary'?Promise.resolve({data:{areas:[],events:[]},error:null}):args[0]==='my_contributed_tasks'?Promise.resolve({data:[],error:null}):rpc(...args), from:()=>({select:()=>({or:()=>({order:()=>({range:async()=>({data:[],error:null})})})})}) } },
    '../components/ProfilePhotoPicker': { ProfilePhotoPicker: () => null },
    '../../apps/member-portal/src/taskTiming': { taskTiming: () => ({kind:'undated'}) },
    '../lib/portalLinks': { TTC_PORTAL_ORIGIN: 'https://ttc-task-portal.vercel.app' },
    '../lib/memberPortalUrl': { memberPortalUrl: () => null },
    '../context/UserProfileContext': { useUserProfile: () => state.current },
    './PersonalTaskPanel': { PersonalTaskPanel: () => null },
    './PersonalProfileEditor': { PersonalProfileEditor: () => null },
  };
  runInNewContext(code, {
    exports, console, testEnv: {DEV:false},
    require: (name) => {
      if (name in dependencies) return dependencies[name];
      throw new Error(`Unexpected import: ${name}`);
    },
  });
  return exports;
}

const auth = (id) => ({ user: { id: `auth-${id}` }, profile: { id }, isLoading: false });
const profile = (id, name) => ({ member: { id, name, email: `${id}@example.invalid` }, tasks: [], org_department_members: [] });
const text = (view) => JSON.stringify(view.toJSON());

test('the profile requests only the authenticated self-profile and rejects a mismatched response', async () => {
  const state = { current: auth('member-a') };
  const calls = [];
  const components = loadComponents(state, async (...args) => {
    calls.push(args);
    return { data: profile('member-b', 'Other member'), error: null };
  });
  let view;
  await act(async () => { view = create(React.createElement(components.default)); });
  assert.deepEqual(calls, [['get_my_profile']]);
  assert.match(text(view), /Profil yüklenemedi/);
  assert.doesNotMatch(text(view), /Other member/);
  await act(async () => { view.unmount(); });
});

test('a delayed response cannot show the previous member after an account switch', async () => {
  const state = { current: auth('member-a') };
  let resolveFirst;
  const pending = new Promise((resolve) => { resolveFirst = resolve; });
  let calls = 0;
  const components = loadComponents(state, async () => {
    calls += 1;
    return calls === 1 ? pending : { data: profile('member-b', 'Member B'), error: null };
  });
  let view;
  await act(async () => { view = create(React.createElement(components.default)); });
  state.current = auth('member-b');
  await act(async () => { view.update(React.createElement(components.default)); });
  assert.match(text(view), /Merhaba, Member/);
  assert.equal(view.root.findByType('a').props.href,'https://ttc-task-portal.vercel.app');
  await act(async () => { resolveFirst({ data: profile('member-a', 'Member A'), error: null }); await pending; });
  assert.match(text(view), /Member B/);
  assert.doesNotMatch(text(view), /member-a@example.invalid/);
  await act(async () => { view.unmount(); });
});

test('signed-out users and retired token links do not request profile data', async () => {
  const state = { current: { user: null, profile: null, isLoading: false } };
  let calls = 0;
  const components = loadComponents(state, async () => { calls += 1; return { data: null, error: null }; });
  let view;
  await act(async () => { view = create(React.createElement(components.default)); });
  assert.match(text(view), /giriş yapmalısınız/);
  await act(async () => { view.update(React.createElement(components.LegacyProfileLink)); });
  assert.match(text(view), /eski profil bağlantısı/);
  assert.equal(calls, 0);
  await act(async () => { view.unmount(); });
});

test('a failed profile request can be retried without exposing server errors or using a token', async () => {
  const state = { current: auth('member-a') };
  const calls = [];
  const components = loadComponents(state, async (...args) => {
    calls.push(args);
    return calls.length === 1
      ? { data: null, error: { message: 'private diagnostic' } }
      : { data: profile('member-a', 'Member A'), error: null };
  });
  let view;
  await act(async () => { view = create(React.createElement(components.default)); });
  assert.match(text(view), /Profil yüklenemedi/);
  assert.doesNotMatch(text(view), /private diagnostic/);
  await act(async () => { view.root.findByType('button').props.onClick(); });
  assert.match(text(view), /member-a@example.invalid/);
  assert.deepEqual(calls, [['get_my_profile'], ['get_my_profile']]);
  await act(async () => { view.unmount(); });
});
