import test from 'node:test';
import assert from 'node:assert/strict';
import { applyModeration } from '../moderate-registry.mjs';
import { previewRegistryPackage, searchRegistry } from '../package-registry.mjs';
const seed = {
  version: 1,
  records: [
    {
      manifest: { id: 'original.paper', version: '1.0.0', name: 'Paper' },
      sha256: 'test-pin',
      state: 'listed',
      channel: 'curated',
    },
  ],
};
const act = {
  pin: 'test-pin',
  from: 'listed',
  to: 'quarantined',
  reporter: 'private-reporter',
  subject: 'author',
  caseId: 'ticket-1',
  reviewer: 'reviewer',
  reason: 'private-evidence',
  category: 'security',
};
test('urgent quarantine blocks discovery and new review; mistaken reports may be independently restored', () => {
  assert.match(searchRegistry(seed)[0].reportGuide, /SHOWCASE-REPORTS/);
  const hidden = applyModeration(seed, [act]);
  assert.deepEqual(searchRegistry(hidden), []);
  assert.doesNotMatch(JSON.stringify(hidden), /private-/);
  assert.equal(
    previewRegistryPackage(hidden, 'original.paper', '1.0.0', null, {}).reason,
    'quarantined',
  );
  assert.throws(
    () => applyModeration(seed, [act, { ...act, from: 'quarantined', to: 'listed' }]),
    /second/,
  );
  assert.equal(
    applyModeration(seed, [
      act,
      { ...act, from: 'quarantined', to: 'listed', secondReviewer: 'other' },
    ]).records[0].state,
    'listed',
  );
  assert.throws(() => applyModeration(seed, [{ ...act, reviewer: 'author' }]), /Independent/);
  assert.throws(
    () =>
      applyModeration(seed, [
        { ...act, to: 'revoked' },
        { ...act, from: 'revoked', to: 'listed' },
      ]),
    /disposition/,
  );
});
