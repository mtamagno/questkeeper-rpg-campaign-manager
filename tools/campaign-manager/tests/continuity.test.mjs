import test from 'node:test';
import assert from 'node:assert/strict';
import { reviewContinuity } from '../continuity.mjs';
const date = (n) => new Date(Date.UTC(2026, 0, n)).toISOString();
const ledger = {
  version: 1,
  campaignId: 'demo',
  events: ['a', 'b'].map((id) => ({
    id,
    actors: [],
    places: [],
    worldTime: null,
    assertions: [
      {
        id,
        kind: 'belief',
        author: 'gm',
        audience: 'gm',
        confidence: 'low',
        recordedAt: date(8),
        statement: id,
        source: {
          kind: 'session',
          audience: 'gm',
          locator: 'sessions/' + id,
          reviewedBy: 'reader',
        },
      },
    ],
  })),
};
const a = {
  claim: 'a',
  subject: 'fox',
  value: 'gate',
  kind: 'location',
  start: date(2),
  end: date(4),
};
const b = { ...a, claim: 'b', value: 'inn', start: date(3) };
const file = { campaignId: 'demo', version: 1, observations: [a, b] };
const run = (extra) => reviewContinuity(ledger, { ...file, ...extra });
test('reviewing a source-linked exception changes only editorial state', () => {
  const f = run({}).pending[0];
  assert.equal(f.rule, 'overlapping-places');
  assert.equal(f.level, 'heuristic');
  assert.deepEqual(
    f.citations.map((c) => c.source.locator),
    ['sessions/a', 'sessions/b'],
  );
  const reviews = [{ key: f.key, action: 'dismiss', reason: 'Time travel', reviewer: 'GM' }];
  assert.equal(run({ reviews }).pending.length, 0);
  assert.equal(run({ reviews }).reviewed.length, 1);
  assert.equal(run({ reviews, observations: [a, { ...b, value: 'tower' }] }).pending.length, 1);
  assert.equal(run({ observations: [a, { ...b, start: undefined }] }).pending.length, 0);
  assert.equal(
    run({ observations: [a, { ...b, start: date(1), end: date(2) }] }).pending.length,
    0,
  );
  assert.equal(run({ observations: [{ ...a, end: date(1) }] }).pending[0].level, 'deterministic');
  const links = [
    { from: 'a', to: 'b', kind: 'consequence', reason: 'Promise fulfilled', reviewer: 'GM' },
  ];
  assert.equal(run({ links }).links[0].to.id, 'b');
  assert.throws(() => run({ links: [{ ...links[0], to: 'missing' }] }));
});
test('shared aliases and deliberate lies are suggestions', () => {
  assert.equal(
    run({
      observations: [
        { ...a, kind: 'identity' },
        { ...b, value: a.value, subject: 'wolf', kind: 'identity' },
      ],
    }).pending[0].rule,
    'possible-shared-identity',
  );
  assert.equal(
    run({ observations: [a, b].map((row) => ({ ...row, kind: 'fact', property: 'alibi' })) })
      .pending[0].rule,
    'conflicting-accounts',
  );
});
