import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
import React from 'react';
import {act,create} from 'react-test-renderer';
import ts from 'typescript';
const require=createRequire(import.meta.url);
function load(rpc){
 const source=readFileSync(new URL('../src/pages/PersonalProfileEditor.tsx',import.meta.url),'utf8');
 const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 const exports={};const deps={react:React,'react/jsx-runtime':require('react/jsx-runtime'),'../lib/supabase':{supabase:{rpc}},'../components/ProfilePhotoPicker':{ProfilePhotoPicker:()=>null}};
 runInNewContext(code,{exports,require:name=>deps[name]});return exports.PersonalProfileEditor;
}
test('profile fields can be saved without birthday; partial birthdays are rejected',async()=>{
 const calls=[];const Component=load(async (...args)=>{calls.push(args);return {data:true,error:null}});
 let view;await act(async()=>{view=create(React.createElement(Component,{member:{name:'A',email:'a@example.invalid'},onSaved(){}}))});
 await act(async()=>{await view.root.findByType('form').props.onSubmit({preventDefault(){}})});
 assert.equal(calls[0][0],'update_own_profile');
 await act(async()=>view.root.findAllByType('select')[0].props.onChange({target:{value:'29'}}));
 await act(async()=>{await view.root.findByType('form').props.onSubmit({preventDefault(){}})});
 assert.equal(calls.length,1);assert.match(JSON.stringify(view.toJSON()),/Geçerli bir doğum günü/);
 await act(async()=>view.root.findAllByType('select')[1].props.onChange({target:{value:'2'}}));
 await act(async()=>{await view.root.findByType('form').props.onSubmit({preventDefault(){}})});
 assert.equal(calls[1][0],'update_own_profile_with_birthday');assert.equal(calls[1][1].p_birth_day,29);
 await act(async()=>view.unmount());
});

test('existing bio is loaded and can be cleared',async()=>{const calls=[];const C=load(async (...args)=>{calls.push(args);return {data:true,error:null}});let view;await act(async()=>{view=create(React.createElement(C,{member:{name:'A',email:'a@example.invalid',bio:'Existing bio'},onSaved(){}}))});assert.equal(view.root.findByType('textarea').props.value,'Existing bio');await act(async()=>view.root.findByType('textarea').props.onChange({target:{value:''}}));await act(async()=>view.root.findByType('form').props.onSubmit({preventDefault(){}}));assert.equal(calls[0][1].p_bio,'');await act(async()=>view.unmount())});
