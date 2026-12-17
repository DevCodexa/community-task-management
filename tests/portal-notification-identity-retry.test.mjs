import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
import React from 'react';
import {act,create} from 'react-test-renderer';
import ts from 'typescript';
const require=createRequire(import.meta.url);
function load(client){const exports={};const source=readFileSync(new URL('../apps/member-portal/src/TaskNotificationBell.tsx',import.meta.url),'utf8');const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;const deps={react:React,'react/jsx-runtime':require('react/jsx-runtime'),'./client':{client},'./task-notification-bell.css':{},'./taskNotificationScope':{}};runInNewContext(code,{exports,require:k=>deps[k]});return exports.TaskNotificationBell;}
test('identity failure remains retryable without querying notices before membership is verified',async()=>{let calls=0;const client={rpc:async()=>{calls++;return calls===1?{data:null,error:{message:'offline'}}:{data:null,error:null};},from:()=>assert.fail('unexpected notices query')};const C=load(client);let v;await act(async()=>{v=create(React.createElement(C));});assert.match(JSON.stringify(v.toJSON()),/Tekrar dene/);await act(async()=>v.root.findByType('button').props.onClick());assert.equal(calls,2);assert.equal(v.toJSON(),null);await act(async()=>v.unmount());});
