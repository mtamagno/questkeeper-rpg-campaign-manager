import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { inspectEventLedger, legacyEventLedger } from '../event-assertions.mjs';

const recordedAt = '2026-12-05T12:00:00.000Z';
const options = {
  campaignId: 'fixture',
  reviewer: 'editor',
  recordedAt,
  sessions: [{ id: 'one', keyEvents: [{ description: { fr: 'Une lumi?re' } }] }],
};

test('parallel testimony, correction and tombstone survive a lossless round trip', () => {
  const ledger = legacyEventLedger(options);
  const event = ledger.events[0];
  const claim = event.assertions[0];
  assert.equal(event.worldTime, null);
  event.assertions.push({
    ...claim,
    id: 'witness',
    kind: 'contradiction',
    statement: 'No light',
    audience: 'character:ada',
    source: {
      kind: 'transcript',
      locator: 'redacted:entry-4',
      audience: 'gm',
      reviewedBy: 'scribe',
    },
  });
  event.assertions.push({
    ...claim,
    id: 'new',
    kind: 'correction',
    supersedes: claim.id,
    statement: 'Two lights',
  });
  event.assertions.push({
    ...claim,
    id: 'removed',
    kind: 'withdrawal',
    supersedes: 'new',
    statement: 'Witness withdrew',
  });
  assert.deepEqual(inspectEventLedger(JSON.parse(JSON.stringify(ledger))), ledger);
  event.assertions.at(-1).supersedes = 'missing';
  assert.throws(() => inspectEventLedger(ledger), /earlier assertion/);
});
test('unreviewed model output, duplicate IDs and ambiguous audiences fail', () => {
  const ledger = legacyEventLedger(options);
  const claim = ledger.events[0].assertions[0];
  claim.source = { kind: 'ai', locator: 'draft:1', audience: 'gm' };
  assert.throws(() => inspectEventLedger(ledger), /reviewer/);
  claim.source = { kind: 'manual', locator: 'entry:1', audience: 'gm' };
  claim.audience = 'friends';
  assert.throws(() => inspectEventLedger(ledger), /audience/);
  claim.audience = 'gm';
  ledger.events[0].assertions.push(claim);
  assert.throws(() => inspectEventLedger(ledger), /Duplicate/);
});
test('each installed campaign adapts without changing any source records', async () => {
  const root = new URL('../../../src/campaigns/', import.meta.url);
  const json = async (url) => JSON.parse(await readFile(url, 'utf8'));
  for (const { id } of await json(new URL('campaigns.json', root))) {
    const data = new URL(id + '/data/', root);
    const files = await json(new URL('sessions/manifest.json', data));
    const sessions = await Promise.all(
      files.map((file) => json(new URL('sessions/' + file, data))),
    );
    const relationships = (
      await Promise.all(
        ['party', 'npc'].map((kind) => json(new URL(kind + '-relationships.json', data))),
      )
    ).flat();
    const before = JSON.stringify([sessions, relationships]);
    const input = { ...options, campaignId: id, sessions, relationships };
    const ledger = legacyEventLedger(input);
    assert.deepEqual(
      inspectEventLedger(JSON.parse(JSON.stringify(ledger))),
      legacyEventLedger(input),
    );
    assert.equal(
      ledger.events.reduce((sum, event) => sum + event.assertions.length, 0),
      relationships.length + sessions.reduce((sum, s) => sum + s.keyEvents.length, 0),
    );
    assert.equal(JSON.stringify([sessions, relationships]), before);
  }
});
