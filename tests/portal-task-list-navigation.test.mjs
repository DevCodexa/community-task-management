import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {act,create} from 'react-test-renderer';
import {TaskList} from '../apps/member-portal/src/TaskList.tsx';
test('ordinary task click selects in place; modified clicks retain a real deep link',async()=>{
 const selected=[];let view;
 await act(async()=>{view=create(React.createElement(TaskList,{title:'Görevler',tasks:[{id:'test-id',title:'Test',status:'backlog'}],now:0,empty:'Empty',onSelect:id=>selected.push(id)}))});
 const link=view.root.findAllByType('a')[0];
 assert.equal(link.props.href,'?task=test-id');
 let prevented=0;
 link.props.onClick({button:0,ctrlKey:true,preventDefault(){prevented++}});
 assert.equal(prevented,0);assert.deepEqual(selected,[]);
 link.props.onClick({button:0,preventDefault(){prevented++}});
 assert.equal(prevented,1);assert.deepEqual(selected,['test-id']);
 await act(async()=>view.unmount());
});
