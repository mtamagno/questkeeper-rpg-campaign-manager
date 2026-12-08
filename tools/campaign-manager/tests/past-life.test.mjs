import test from 'node:test';
import assert from 'node:assert/strict';
import { pastLife, pastLifePage } from '../past-life.mjs';
test('endpoint knowledge, unanimous current consent and inherited record boundaries', () => {
  const date = '2026-12-08T00:00:00.000Z';
  const claim = {
    id: 'a',
    kind: 'canon',
    author: 'R',
    audience: 'party',
    confidence: 'high',
    recordedAt: date,
    statement: 'I returned the bell.',
    source: { kind: 'manual', locator: 'S2', audience: 'party' },
  };
  const ledger = {
    version: 1,
    campaignId: 'demo',
    events: [
      {
        id: 'one',
        actors: [],
        places: [],
        worldTime: null,
        assertions: [claim, { ...claim, id: 'b', audience: 'gm', statement: 'secret' }],
      },
    ],
  };
  const item = {
    claimId: 'a',
    title: 'Bell',
    kind: 'promise',
    additionalAuthors: ['K'],
    credit: 'R & K',
    license: 'private reuse',
    selected: true,
  };
  const options = {
    viewer: 'character:ash',
    cutoff: date,
    destination: 'Other table',
    system: 'original',
    portableId: '45a23334-fbc3-4481-a023-e56e1947ffaa',
    locale: 'en',
    items: [item, { ...item, claimId: 'b' }],
  };
  let result = pastLife(ledger, options);
  assert.equal(result.preview.length, 1);
  assert.equal(result.archive, null);
  item.grants = ['K', 'R'].map((author) => ({
    author,
    allow: true,
    revision: result.preview[0].revision,
  }));
  result = pastLife(ledger, options);
  assert.equal(result.archive.records.length, 1);
  assert.match(pastLifePage(result.archive), /R &amp; K/);
  assert.doesNotMatch(JSON.stringify(result.archive), /character:ash|secret/);
  assert.equal(pastLife(ledger, { ...options, destination: 'unsigned table' }).archive, null);
  item.selected = 'false';
  assert.equal(pastLife(ledger, options).archive, null);
  item.selected = true;
  item.grants[0].allow = false;
  assert.equal(pastLife(ledger, options).archive, null);
  item.grants[0].allow = true;
  item.image = 'iVBORw0KGgo=';
  item.alt = 'A sketch of the bell';
  const revised = pastLife(ledger, options);
  assert.equal(revised.archive, null);
  assert.equal(revised.preview[0].image, item.image);
  assert.equal(revised.preview[0].alt, item.alt);
  delete item.image;
  delete item.alt;
  claim.statement = 'Corrected account';
  assert.equal(pastLife(ledger, options).archive, null);
});
