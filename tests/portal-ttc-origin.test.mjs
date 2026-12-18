import test from 'node:test';
import assert from 'node:assert/strict';
import {memberPortalUrl} from '../src/lib/memberPortalUrl.ts';
test('production links use the verified TTC alias without weakening URL validation',()=>{
 assert.equal(memberPortalUrl('https://orion-community-member-portal.vercel.app'),'https://ttc-task-portal.vercel.app/');
 assert.equal(memberPortalUrl('https://orion-community-member-portal.vercel.app',true),'https://orion-community-member-portal.vercel.app/');
 assert.equal(memberPortalUrl('https://portal.example.invalid'),'https://portal.example.invalid/');
 assert.equal(memberPortalUrl('https://orion-community-member-portal.vercel.app.evil.invalid'),'https://orion-community-member-portal.vercel.app.evil.invalid/');
 assert.equal(memberPortalUrl('https://orion-community-member-portal.vercel.app/?token=x'),null);
 assert.equal(memberPortalUrl('http://localhost:3000'),null);
 assert.equal(memberPortalUrl('http://localhost:3000',true),'http://localhost:3000/');
});
