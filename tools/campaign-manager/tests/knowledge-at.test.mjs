import test from 'node:test';
import assert from 'node:assert/strict';
import { knowledgeAt } from '../event-assertions.mjs';

const day = (n) => new Date(Date.UTC(2026, 11, n)).toISOString();
const claim = (id, scope, kind, n, extra = {}) => ({
  id,
  author: 'editor',
  recordedAt: day(n),
  audience: scope,
  confidence: 'unknown',
  kind,
  statement: id,
  source: { kind: 'manual', locator: id, audience: scope },
  ...extra,
});
const claims = [
  claim('rumour', 'public', 'belief', 1),
  claim('truth', 'gm', 'canon', 1),
  claim('clue', 'character:lara', 'theory', 2),
  claim('revision', 'party', 'correction', 3, { supersedes: 'rumour' }),
  claim('forgot', 'character:lara', 'withdrawal', 4, { supersedes: 'clue' }),
  claim('hidden-date', 'public', 'canon', 1, { learnedAt: null }),
  claim('backdated', 'party', 'unknown', 5, { learnedAt: day(2) }),
  claim('not-yet', 'public', 'canon', 1, { learnedAt: day(9) }),
  claim('secret-source', 'public', 'canon', 1, {
    source: { kind: 'manual', locator: 'secret', audience: 'gm' },
  }),
];
const ledger = {
  version: 1,
  campaignId: 'demo',
  events: [
    {
      id: 'secret-event',
      places: ['secret-place'],
      actors: ['secret-actor'],
      worldTime: null,
      assertions: claims,
    },
  ],
};
test('historical knowledge respects both clocks, grants, withdrawals and inherited evidence', () => {
  const view = (v, n) => knowledgeAt(ledger, v, day(n)).facts.map((f) => f.statement);
  assert.deepEqual(view('public', 4), ['rumour']);
  assert.deepEqual(view('character:lara', 2), ['rumour', 'clue']);
  assert.deepEqual(view('character:bob', 2), ['rumour']);
  assert.deepEqual(view('character:lara', 4), ['revision']);
  assert.deepEqual(view('party', 5), ['revision', 'backdated']);
  assert.ok(view('gm', 4).includes('truth'));
  assert.doesNotMatch(
    JSON.stringify(knowledgeAt(ledger, 'party', day(8))),
    /secret|hidden-date|not-yet/,
  );
  assert.throws(() => view('admin', 3));
});
