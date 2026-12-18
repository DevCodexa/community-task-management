import test from 'node:test';
import assert from 'node:assert/strict';
import { memberPortalUrl } from '../src/lib/memberPortalUrl';
test('portal navigation accepts only a configured safe standalone origin', () => {
  assert.equal(memberPortalUrl('https://portal.example.com'), 'https://portal.example.com/');
  for (const value of ['', null, '//evil.test', 'javascript:alert(1)', 'http://example.com', 'https://user:pass@example.com', 'https://example.com/?access_token=abc', 'https://example.com/#token', 'https://example.com/profile']) {
    assert.equal(memberPortalUrl(value), null);
  }
  assert.equal(memberPortalUrl('http://localhost:5174'), null);
  assert.equal(memberPortalUrl('http://localhost:5174', true), 'http://localhost:5174/');
});

test('production rejects HTTPS loopback origins as well as HTTP loopback',()=>{
 for(const origin of ['https://localhost:3000','https://127.0.0.1','https://127.2.3.4','https://[::1]','https://0.0.0.0','https://app.localhost']) assert.equal(memberPortalUrl(origin),null);
 assert.equal(memberPortalUrl('https://localhost:3000',true),'https://localhost:3000/');
});

test('production links require public hostname and default HTTPS port',()=>{
 for(const origin of ['https://portal.example.com:444','https://192.168.1.5','https://10.0.0.1','https://intranet','https://portal.local','https://[2001:db8::1]']) assert.equal(memberPortalUrl(origin),null);
 assert.equal(memberPortalUrl('https://portal.example.com:443'),'https://portal.example.com/');
});
