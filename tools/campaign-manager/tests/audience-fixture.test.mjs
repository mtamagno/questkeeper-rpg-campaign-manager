import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { gzipSync } from 'node:zlib';
import { inspectPublicFixture, marker } from '../../../scripts/check-audience-fixture.mjs';
test('public artifact review inspects filenames, derived indexes, offline data and compressed bytes', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'qk-audience-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await writeFile(join(dir, 'public.json'), '{"name":"First light"}');
  assert.deepEqual(await inspectPublicFixture(dir), []);
  await writeFile(join(dir, marker('gm') + '.webp'), 'synthetic thumbnail');
  await writeFile(join(dir, 'offline.json.gz'), gzipSync(marker('recipient')));
  await writeFile(join(dir, 'search.json'), marker('invited'));
  await writeFile(join(dir, 'log.txt'), marker('credential') + marker('participant'));
  assert.deepEqual(await inspectPublicFixture(dir), [
    'credential',
    'gm',
    'invited',
    'participant',
    'recipient',
  ]);
});
