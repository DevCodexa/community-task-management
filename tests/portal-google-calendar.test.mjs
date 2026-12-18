import test from 'node:test';import assert from 'node:assert/strict';import {taskCalendarUrl,eventCalendarUrl,reminderCalendarFile} from '../src/lib/googleCalendar.ts';
test('all day deadline uses exclusive next date and preserves Turkish titles',()=>{const u=new URL(taskCalendarUrl('Çağrı & görev','2026-12-31'));assert.equal(u.origin,'https://calendar.google.com');assert.equal(u.searchParams.get('dates'),'20261231/20270101');assert.equal(u.searchParams.get('text'),'Görev: Çağrı & görev');assert.equal(u.searchParams.get('ctz'),'Europe/Istanbul');assert.equal(u.searchParams.has('details'),false)});
test('timestamp task reminder ends at deadline, event uses exact range',()=>{assert.equal(new URL(taskCalendarUrl('Task','2026-12-21T15:00:00+03:00')).searchParams.get('dates'),'20261221T114500Z/20261221T120000Z');const u=new URL(eventCalendarUrl('Workshop','2026-12-21T15:00:00+03:00','2026-12-21T16:00:00+03:00','İstanbul'));assert.equal(u.searchParams.get('dates'),'20261221T120000Z/20261221T130000Z');assert.equal(u.searchParams.get('location'),'İstanbul');assert.equal(u.searchParams.has('details'),false)});
test('invalid date, absent end and reversed ranges omit action',()=>{assert.equal(taskCalendarUrl('Test','2026-02-30'),null);assert.equal(taskCalendarUrl('Test',null),null);assert.equal(eventCalendarUrl('Test','2026-12-21T15:00:00+03:00',null),null);assert.equal(eventCalendarUrl('Test','2026-12-21T16:00:00+03:00','2026-12-21T15:00:00+03:00'),null)});

test('timed task reminders precede deadline; event reminders precede start; ICS text cannot inject a property',()=>{const now=new Date('2026-12-18T09:00:00Z');const t=reminderCalendarFile({kind:'task',title:'Task\nATTENDEE:evil',deadline:'2026-12-21T15:00:00+03:00'},'fixture',now);assert.match(t,/TRIGGER;VALUE=DATE-TIME:20261221T110000Z/);assert.match(t,/TRIGGER;VALUE=DATE-TIME:20261221T113000Z/);assert.doesNotMatch(t,/\r\nATTENDEE:/);const e=reminderCalendarFile({kind:'event',title:'Event',start:'2026-12-21T15:00:00+03:00',end:'2026-12-21T16:00:00+03:00'},'fixture',now);assert.match(e,/TRIGGER;VALUE=DATE-TIME:20261221T110000Z/);assert.equal(reminderCalendarFile({kind:'task',title:'All day',deadline:'2026-12-21'},'fixture',now),null)});

test('calendar text escapes each repeated separator and backslash exactly once',()=>{
 const file=reminderCalendarFile({
  kind:'event',title:'A,B;C\\D,E;F\\G',start:'2026-12-21T12:00:00Z',end:'2026-12-21T13:00:00Z',
 },'example',new Date('2026-12-18T12:00:00Z'));
 assert.ok(file.split('\r\n').includes('SUMMARY:A\\,B\\;C\\\\D\\,E\\;F\\\\G'));
});
