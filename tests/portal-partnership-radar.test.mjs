import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {partnershipWriteFields,partnershipIdentity,partnershipInitials} from '../src/lib/partnershipRadar.ts';
const draft={name:' Club ',university:' University ',city:' Bursa ',scope:'Software',expertise:'Developer',proposal:'Workshop',source_url:'https://example.invalid',contact_person:' Lead ',contact_channel:' +90 555 000 00 00 / LinkedIn ',status:'waiting',responsible_id:'member',notes:'old notes',first_contact:'2026-12-01',next_contact:'2026-12-31',next_step:'legacy',description:'old text',priority:'high'};
test('simplified edit payload preserves omitted historic fields instead of clearing them',()=>{const p=partnershipWriteFields(draft,'university');assert.equal(p.name,'Club');assert.equal(p.university,'University');assert.equal(p.responsible_id,'member');assert.equal(Object.hasOwn(p,'contact_person'),false);assert.equal(partnershipWriteFields(draft,'community').contact_person,'Lead');assert.equal(p.contact_channel,'+90 555 000 00 00 / LinkedIn');assert.equal(p.priority,'high');for(const k of ['notes','description','next_contact','next_step','source_url','expertise'])assert.equal(Object.hasOwn(p,k),false);const person=partnershipWriteFields(draft,'person');assert.equal(person.expertise,'Developer');assert.equal(Object.hasOwn(person,'university'),false);assert.equal(Object.hasOwn(person,'scope'),false);});
test('category rows show relevant subtitle and field',()=>{assert.deepEqual(partnershipIdentity({...draft,category:'university'}),{subtitle:' University ',field:'Software'});assert.deepEqual(partnershipIdentity({...draft,category:'person'}),{subtitle:'',field:'Developer'});assert.equal(partnershipInitials('Ürem Sancaktutan'),'ÜS')});
test('table has seven columns and removes historical inputs from the form',()=>{const s=readFileSync(new URL('../src/pages/PartnershipsPage.tsx',import.meta.url),'utf8');assert.match(s,/'Öncelik','Durum','Sorumlu','İşlemler'/);assert.match(s,/partnershipWriteFields\(draft,tab\)/);assert.match(s,/field\('first_contact','İlk temas tarihi','date'\)/);assert.doesNotMatch(s,/field\('next_contact'|value=\{draft.notes\}|value=\{draft.next_step\}/);assert.match(s,/detail.first_contact/);assert.match(s,/detail.notes/);assert.match(s,/detail.created_at/);assert.match(s,/StoredPhoto/);assert.match(s,/partnership-row-actions/);assert.doesNotMatch(s,/MoreHorizontal|setMenu|new URL\(draft.source_url\)/);assert.match(s,/colSpan=\{7\}/);});

test('first contact is optional, date-only, and clearable in every category',()=>{
 for(const category of ['university','community','person']){
  for(const date of ['2026-12-01','2028-02-29','']){
   const fields=partnershipWriteFields({...draft,first_contact:date},category);
   assert.equal(fields.first_contact,date||null);
   assert.equal(Object.hasOwn(fields,'created_at'),false);
   assert.equal(Object.hasOwn(fields,'contact_person'),category==='community');
  }
 }
});

test('only closing the draft skips confirmation, keeping the save guard and delete confirmation',()=>{
 const s=readFileSync(new URL('../src/pages/PartnershipsPage.tsx',import.meta.url),'utf8');
 const discard=s.slice(s.indexOf('function discard()'),s.indexOf('useEffect(',s.indexOf('function discard()')));
 assert.doesNotMatch(discard,/confirm/);
 assert.match(discard,/if\(lock.current\)return;clearPartnershipDraft\(ownerId\)/);
 assert.match(s,/window\.confirm\('Bu çalışma silinsin mi\?'\)/);
});
