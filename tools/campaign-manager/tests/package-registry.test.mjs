import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { readFile } from 'node:fs/promises';
import {
  checksum,
  openRegistry,
  searchRegistry,
  previewRegistryPackage,
} from '../package-registry.mjs';
import { buildPackage } from '../package-extension.mjs';
const bytes = await readFile(new URL('../examples/package-registry.json', import.meta.url));
const registry = openRegistry(bytes, checksum(bytes));
const row = registry.records[0];
const env = { hostVersion: '1.3.0' };
const archive = await buildPackage(
  fileURLToPath(new URL('../examples/original-paper', import.meta.url)),
  env,
);
test('original package can be reviewed offline with trusted metadata and matching rights', () => {
  assert.equal(searchRegistry(registry, { license: 'CC0-1.0', query: 'paper' }).length, 1);
  assert.equal(searchRegistry(registry, { source: 'unknown' }).length, 0);
  const review = (r, b) => previewRegistryPackage(r, row.manifest.id, row.manifest.version, b, env);
  assert.equal(review(registry, archive.bytes).approvalRequired, true);
  assert.equal(review(registry, Buffer.from('bad')).reason, 'unverified-package');
  assert.equal(review(registry, null).reason, 'missing-package');
  assert.equal(
    review({ records: [{ ...row, state: 'quarantined' }] }, archive.bytes).mode,
    'read-only',
  );
  assert.equal(searchRegistry({ records: [{ ...row, channel: 'local' }] }).length, 0);
  assert.throws(() => openRegistry(bytes, '0'.repeat(64)), /Untrusted/);
  const missing = Buffer.from(JSON.stringify({ version: 1, records: [{ ...row, rights: [] }] }));
  assert.throws(() => openRegistry(missing, checksum(missing)), /rights/);
});
