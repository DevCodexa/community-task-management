import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
import React from 'react';
import {act,create} from 'react-test-renderer';
import ts from 'typescript';
const require=createRequire(import.meta.url);
function load(path,deps={}){
 const exports={};const source=readFileSync(new URL('../'+path,import.meta.url),'utf8');
 const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 runInNewContext(code,{exports,require:key=>deps[key]});return exports;
}
const {memberInitials}=load('src/lib/memberInitials.ts');
test('new member with no photo receives Turkish initials from name',()=>{
 assert.equal(memberInitials(' Yasin   Demir '),'YD');
 assert.equal(memberInitials('ipek çelik'),'İÇ');
 assert.equal(memberInitials('Ürem Sancaktutan'),'ÜS');
 assert.equal(memberInitials('Ali'),'A');assert.equal(memberInitials('  '),'?');
});
test('list avatar renders initials for empty photo, and keeps them beneath existing image',async()=>{
 const {MemberAvatar}=load('src/components/members/MemberAvatar.tsx',{'react/jsx-runtime':require('react/jsx-runtime'),'../StoredPhoto':{StoredPhoto:props=>React.createElement('img',props)},'../../lib/memberInitials':{memberInitials}});
 let v;await act(async()=>{v=create(React.createElement(MemberAvatar,{name:'Yasin Demir',avatar:''}))});
 assert.equal(v.root.findByProps({'aria-hidden':'true'}).children.join(''),'YD');assert.equal(v.root.findAllByType('img').length,0);
 await act(async()=>v.update(React.createElement(MemberAvatar,{name:'Yasin Demir',avatar:'/avatars/cat.svg'})));
 assert.equal(v.root.findByType('img').props.src,'/avatars/cat.svg');
 assert.equal(v.root.findByProps({'aria-hidden':'true'}).children.join(''),'YD');
 const image={style:{}};v.root.findByType('img').props.onError({currentTarget:image});assert.equal(image.style.display,'none');
 await act(async()=>v.unmount());
});
test('member preview, list and detail share the same avatar fallback without overwriting DB photos',()=>{
 for(const file of ['MemberFormFields.tsx','MemberTable.tsx','DetailModal.tsx']){
  const source=readFileSync(new URL('../src/components/members/'+file,import.meta.url),'utf8');assert.match(source,/<MemberAvatar/);
 }
 const modal=readFileSync(new URL('../src/components/members/MemberModal.tsx',import.meta.url),'utf8');assert.match(modal,/createMember\(\{ \.\.\.payload, avatar: '' \}\)/);
});
