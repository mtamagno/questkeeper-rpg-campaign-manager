import assert from 'node:assert/strict';
import test from 'node:test';
import { proposeWorld } from '../world-proposals.mjs';
const date = '2026-12-08T10:00:00.000Z';
const claim = {
  id: 'a',
  kind: 'canon',
  statement: 'Fern opened the gate.',
  confidence: 'high',
  audience: 'party',
  author: 'GM',
  recordedAt: date,
  source: { kind: 'transcript', locator: 'S2 line 4', audience: 'party', reviewedBy: 'GM' },
};
const ledger = {
  version: 1,
  campaignId: 'demo',
  events: [
    {
      id: 'gate',
      worldTime: null,
      actors: [],
      places: [],
      assertions: [
        claim,
        { ...claim, id: 'b', kind: 'correction', supersedes: 'a', statement: 'Fern unlocked it.' },
      ],
    },
  ],
};
test('field changes retain actual evidence, ambiguities and manual or consented provenance', () => {
  const edit = { kind: 'npc', name: 'Fern', field: 'role', after: 'key keeper', claimId: 'b' };
  const input = {
    campaignId: 'demo',
    entities: [
      { id: 'one', kind: 'npc', name: 'Fern', values: { role: 'guard' } },
      { id: 'two', kind: 'npc', name: 'Fern' },
    ],
    edits: [
      edit,
      { ...edit, targetId: 'one' },
      { ...edit, kind: 'creature', field: 'song' },
      { ...edit, name: 'Elm' },
    ],
  };
  const automatic = proposeWorld(ledger, { campaignId: 'demo', entities: [] });
  assert.equal(automatic.operations.length, 1);
  assert.equal(automatic.operations[0].evidence.id, 'b');
  assert.equal(automatic.operations[0].operation, 'unmapped');
  const result = proposeWorld(ledger, input);
  assert.deepEqual(
    result.operations.map((o) => o.operation),
    ['resolve-target', 'propose-change', 'unmapped', 'propose-new'],
  );
  assert.equal(result.operations[1].before, 'guard');
  assert.equal(result.operations[0].evidence.statement, 'Fern unlocked it.');
  assert.throws(
    () => proposeWorld(ledger, { ...input, edits: [{ ...edit, claimId: 'a' }] }),
    /evidence/,
  );
  assert.throws(() => proposeWorld(ledger, { ...input, provider: { name: 'remote' } }), /consent/);
  assert.equal(
    proposeWorld(ledger, {
      ...input,
      provider: { name: 'local', model: 'test', reviewedBy: 'GM', consent: true },
    }).provenance.model,
    'test',
  );
});
