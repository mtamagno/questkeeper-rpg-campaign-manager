import test from 'node:test';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { localExtensionArchives } from '../extension-lifecycle.mjs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { reviewPinnedExtension, readPortableRecords } from '../extension-lifecycle.mjs';

const archive = {
  format: 1,
  id: 'original.lantern',
  records: [{ id: 'one', title: 'One', text: 'My portable note' }],
};
const manifest = {
  manifestVersion: 1,
  id: archive.id,
  kind: 'extension',
  version: '1.0.0',
  name: 'Lantern',
  author: 'Owner',
  license: 'MIT',
  provenance: { source: 'https://example.test/lantern', revision: 'a' },
  support: 'https://example.test/support',
  entry: 'src/main.mjs',
  questkeeper: { min: '1.0.0', before: '2.0.0' },
};
const host = { hostVersion: '1.3.0' };
function pack(manifest) {
  const bytes = Buffer.from(JSON.stringify({ manifest }));
  return [
    {
      id: manifest.id,
      version: manifest.version,
      sha256: createHash('sha256').update(bytes).digest('hex'),
    },
    bytes,
  ];
}
test('missing, incompatible, revoked and yanked versions preserve portable recovery text', () => {
  const [pin, bytes] = pack(manifest);
  for (const [candidate, payload, env, policy, reason] of [
    [null, null, host, {}, 'missing-package'],
    [pin, Buffer.from('{}'), host, {}, 'unverified-package'],
    [pin, bytes, { hostVersion: '2.0.0' }, {}, 'incompatible'],
    [pin, bytes, host, { revoked: [pin.sha256] }, 'revoked'],
    [pin, bytes, host, { yanked: [pin.sha256] }, 'yanked'],
  ]) {
    const result = reviewPinnedExtension(archive, candidate, payload, env, policy);
    assert.deepEqual(result.records, archive.records);
    assert.equal(result.reason, reason);
  }
  assert.throws(() => readPortableRecords({ ...archive, format: 2 }));
});
test('update and rollback preflight the exact embedded permissions and affected records', () => {
  const next = pack({ ...manifest, version: '1.1.0', permissions: { ai: ['remote:text'] } });
  const update = reviewPinnedExtension(archive, ...next, host);
  assert.deepEqual(update.permissions.added, ['ai:remote:text']);
  assert.equal(update.approvalRequired, true);
  assert.deepEqual(update.affected, [{ id: 'one', title: 'One' }]);
  const rollback = reviewPinnedExtension(archive, ...pack(manifest), host, {
    granted: ['ai:remote:text'],
  });
  assert.deepEqual(rollback.permissions.removed, ['ai:remote:text']);
  assert.equal(rollback.approvalRequired, true);
  assert.deepEqual(readPortableRecords(archive), archive.records);
});

test('opening a campaign recovers only its local archives and isolates damaged records', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'qk-archive-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, 'extension-archives'));
  await writeFile(
    join(root, 'extension-archives', 'first.json'),
    JSON.stringify([archive, { format: 99 }]),
  );
  assert.deepEqual(await localExtensionArchives(root, 'first'), [
    { id: archive.id, records: archive.records },
    { unreadable: true },
  ]);
  assert.deepEqual(await localExtensionArchives(root, 'second'), []);
  await assert.rejects(localExtensionArchives(root, '../other'));
});
