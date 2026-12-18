import test from 'node:test';
import assert from 'node:assert/strict';
import {
  blankIdea,
  changeProductScope,
  ideaPayload,
  normalizeProductDraft,
  proposalOptions,
} from '../src/lib/ideas.ts';

const complete = {
  ...blankIdea,
  category: 'Yeni ürün',
  subject: 'Açık atölye',
  idea: 'Fikir',
  benefit: 'Fayda',
  status: 'completed',
  responsible_id: 'reviewer',
};

test('only independent and academy proposals offer new products, including resumed drafts', () => {
  for (const scope of ['independent', 'academy']) {
    assert.ok(proposalOptions(scope).includes('Yeni ürün'));
    const selection = { ...complete, catalog_scope: scope, catalog_id: 'old' };
    assert.equal(normalizeProductDraft(selection).catalog_id, '');
    assert.equal(ideaPayload('product', selection, true).catalog_id, null);
  }
  const latest = changeProductScope(complete, 'product');
  assert.equal(latest.category, '');
  assert.ok(!proposalOptions('product', 'Yeni ürün').includes('Yeni ürün'));
  assert.ok(!proposalOptions('product', 'Önceki öneri').includes('Önceki öneri'));
  assert.ok(!proposalOptions('academy', 'XXC').includes('XXC'));
  assert.equal(normalizeProductDraft({ ...complete, catalog_scope: 'academy', category: 'XXC' }).category, '');
  assert.throws(() => ideaPayload('product', { ...complete, catalog_scope: 'academy', category: 'XXC' }, true), /öneri türü/);
  const stale = { ...complete, catalog_scope: 'product', catalog_id: 'STEP' };
  assert.equal(normalizeProductDraft(stale).category, '');
  assert.throws(() => ideaPayload('product', stale, true), /öneri türü/);
  assert.throws(() => ideaPayload('product', { ...latest, category: 'Pilot' }, true), /İlgili ürünü/);
});

test('switching category resets targets and saving retains permitted assignments', () => {
  const selected = { ...complete, catalog_scope: 'product', catalog_id: 'STEP', category: 'Yeni özellik' };
  assert.equal(changeProductScope(selected, 'academy').catalog_id, '');
  const academy = { ...changeProductScope(selected, 'academy'), catalog_id: 'course' };
  assert.equal(ideaPayload('product', academy, true).catalog_id, 'course');
  assert.equal(changeProductScope(academy, 'independent').catalog_id, '');
  const payload = ideaPayload('product', selected, true);
  assert.equal(payload.catalog_id, 'STEP');
  assert.equal(payload.responsible_id, 'reviewer');
  assert.equal(payload.status, 'completed');
  assert.equal(Object.hasOwn(payload, 'created_by'), false);
  assert.equal(Object.hasOwn(ideaPayload('product', selected, false), 'responsible_id'), false);
  assert.equal(Object.hasOwn(ideaPayload('community', selected, true), 'catalog_id'), false);
});
