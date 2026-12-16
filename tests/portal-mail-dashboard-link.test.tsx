import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MailDashboardLink } from '../src/components/layout/MailDashboardLink';
const origin = 'https://mail.example.test/';
function html(role?: string, cfg: unknown = origin, anonymous = false) {
  return renderToStaticMarkup(<MailDashboardLink origin={cfg} user={{ app_metadata: { mail_role: role }, is_anonymous: anonymous }} />);
}
test('operators and administrators see a clean separate-origin link', () => {
  for (const role of ['admin', 'operator']) {
    assert.match(html(role), /href="https:\/\/mail\.example\.test\/"/);
    assert.match(html(role), /noopener noreferrer/);
    assert.match(html(role), /E-posta paneli/);
  }
});
test('ordinary, signed-out, anonymous, and user-editable roles do not show the link', () => {
  assert.equal(html(), '');
  assert.equal(html('MEMBER'), '');
  assert.equal(html('admin', origin, true), '');
  assert.equal(renderToStaticMarkup(<MailDashboardLink user={null} origin={origin} />), '');
  const user = {app_metadata: {}, user_metadata: {mail_role: 'admin'}};
  assert.equal(renderToStaticMarkup(<MailDashboardLink user={user} origin={origin} />), '');
});
test('rejects a misconfigured origin or a URL carrying a token, path, or fragment', () => {
  for (const bad of ['http://mail.example.test', 'https://name:password@mail.example.test', origin+'?token=test', origin+'#test', origin+'api']) assert.equal(html('admin', bad), '');
});

test('missing configuration and retired Orion origin use the canonical NotifyFlow address',()=>{
 assert.match(html('admin',''),/href="https:\/\/notify-flow-mail-worker\.onrender\.com\/"/);
 assert.match(html('operator','https://orion-community-mail-bcze.onrender.com/'),/href="https:\/\/notify-flow-mail-worker\.onrender\.com\/"/);
});
