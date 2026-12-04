import assert from 'node:assert/strict';
import test from 'node:test';
import { inspectStagedImport, stagedImportId } from '../staged-import.mjs';

const originalJson = { id: 'm1', name: 'Sable', custom: { signal: [2, 'bell'] } };
const originalLedger = 'Road crew\nDoven | The lantern stays lit.\n';
const stableId = (kind, key) => stagedImportId('fixture', 'old-clock', kind, key);
const stamp = '2026-12-02T00:00:00.000Z';

function fixture() {
  return {
    version: 1,
    adapter: { id: 'fixture', version: '2.0.0' },
    sourceIdentity: 'old-clock',
    stagedAt: stamp,
    sources: [
      { id: 'export', label: 'Original JSON fixture' },
      { id: 'ledger', label: 'Original text fixture', recordedAt: stamp },
    ],
    records: [
      {
        kind: 'character',
        sourceKey: originalJson.id,
        id: stableId('character', originalJson.id),
        values: {
          name: {
            state: 'mapped',
            raw: originalJson.name,
            value: originalJson.name,
            source: { id: 'export', pointer: '/name' },
            transformation: 'copy field',
          },
          custom: {
            state: 'unmapped',
            raw: originalJson.custom,
            reason: 'Unsupported source field',
            source: { id: 'export', pointer: '/custom' },
            transformation: 'keep raw object',
          },
        },
      },
      {
        kind: 'note',
        sourceKey: 's1',
        id: stableId('note', 's1'),
        values: {
          prose: {
            state: 'mapped',
            raw: originalLedger.split('\n')[1],
            value: 'The lantern stays lit.',
            source: { id: 'ledger', pointer: 'line 2, second cell' },
            transformation: 'split pipe-delimited cell and trim whitespace',
            rights: {
              attribution: 'Original QuestKeeper fixture',
              license: 'CC0-1.0',
              redistribution: 'permitted',
            },
          },
          speaker: {
            state: 'ambiguous',
            raw: 'Doven',
            reason: 'Two possible identities',
            candidates: ['Doven Hill', 'Doven Reed'],
            source: { id: 'ledger', pointer: 'line 2, first cell' },
            transformation: 'preserve both candidates',
          },
        },
      },
      {
        kind: 'relationship',
        sourceKey: 'r1',
        id: stableId('relationship', 'r1'),
        values: {},
        links: { from: stableId('character', 'm1'), to: stableId('npc', 'missing') },
      },
    ],
  };
}

test('JSON and text fixture values round-trip with their origin and rights intact', () => {
  const stage = fixture();
  const roundTrip = JSON.parse(JSON.stringify(stage));
  assert.deepEqual(roundTrip, stage);
  assert.deepEqual(inspectStagedImport(roundTrip), [
    { code: 'unmapped', index: 0, field: 'custom' },
    { code: 'ambiguous', index: 1, field: 'speaker' },
    { code: 'broken-reference', index: 2, field: 'to' },
  ]);
});

test('stable identities survive source labels, adapter versions and input ordering', () => {
  const stage = fixture();
  assert.equal(stableId('note', 's1'), stableId('note', 's1'));
  stage.adapter.version = '3.0.0';
  stage.sources[0].label = 'Renamed export';
  stage.records.reverse();
  assert.equal(inspectStagedImport(stage).length, 3);
  assert.notEqual(
    stagedImportId('fixture', 'other-campaign', 'note', 's1'),
    stableId('note', 's1'),
  );
  assert.notEqual(stableId('npc', 'm1'), stableId('character', 'm1'));
});

test('duplicate identities mark every colliding record and links remain unresolved', () => {
  const stage = fixture();
  stage.records.push(structuredClone(stage.records[0]));
  const issues = inspectStagedImport(stage);
  assert.deepEqual(
    issues.filter((issue) => issue.code === 'duplicate-id').map(({ index }) => index),
    [0, 3],
  );
  assert.ok(issues.some((issue) => issue.code === 'ambiguous-reference' && issue.field === 'from'));
});

test('version and malformed provenance failures leave the original stage untouched', () => {
  const stage = fixture();
  const future = { ...stage, version: 2 };
  assert.throws(() => inspectStagedImport(future), /unsupported staged import version/);
  assert.equal(future.version, 2);
  delete stage.records[1].values.prose.rights;
  assert.throws(() => inspectStagedImport(stage), /rights record required/);
  stage.records[0].values.name.source.id = 'absent';
  assert.throws(() => inspectStagedImport(stage), /unknown source descriptor/);
});

test('referenced media keeps attribution and redistribution status with the JSON round trip', () => {
  const stage = fixture();
  const sourceKey = 'lantern-sketch';
  const media = {
    kind: 'media',
    sourceKey,
    id: stableId('media', sourceKey),
    values: {
      image: {
        state: 'mapped',
        raw: { path: 'illustrations/lantern.webp' },
        value: { path: 'images/lantern.webp' },
        source: { id: 'export', pointer: '/artwork/lantern' },
        transformation: 'map local reference',
        rights: { attribution: 'Original fixture', redistribution: 'unknown' },
      },
    },
  };
  stage.records.push(media);
  const restored = JSON.parse(JSON.stringify(stage));
  assert.deepEqual(restored.records.at(-1), media);
  assert.deepEqual(inspectStagedImport(restored), inspectStagedImport(fixture()));

  media.values.image.rights.redistribution = 'permitted';
  assert.throws(() => inspectStagedImport(stage), /rights.license/);
  media.values = {};
  assert.throws(() => inspectStagedImport(stage), /media requires a value with a rights record/);
});
