const test = require('node:test');
const assert = require('node:assert/strict');
const { generalQueueEnabled } = require('../dist/queueOwnership.js');
test('general queue is disabled unless explicitly owned by this worker', () => {
  for (const value of [undefined, '', 'false', '1', 'TRUE', ' true ']) assert.equal(generalQueueEnabled(value), false);
  assert.equal(generalQueueEnabled('true'), true);
});
