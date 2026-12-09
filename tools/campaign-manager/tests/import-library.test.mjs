import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { stagedImportId } from '../staged-import.mjs';
import {
  checkImportSpace,
  previewUndo,
  previewImport,
  applyImport,
  undoImport,
  readLibrary,
} from '../import-library.mjs';
test('approved snapshots survive interruption, competing commits, retries and undo', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'qk-import-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const stage = {
    version: 1,
    adapter: { id: 'demo', version: '1' },
    sourceIdentity: 'book',
    stagedAt: new Date(0).toISOString(),
    sources: [{ id: 'one', label: 'One' }],
    records: [],
  };
  const id = stagedImportId('demo', 'book', 'note', 'one');
  const field = {
    raw: 'one',
    value: 'one',
    state: 'mapped',
    source: { id: 'one', pointer: '1' },
    transformation: 'copy',
  };
  assert.throws(() => checkImportSpace(65536, 1), /Insufficient disk space/);
  assert.doesNotThrow(() => checkImportSpace(65537, 1));
  assert.throws(() => previewImport({ revision: 0, records: [] }, {}));
  stage.records.push({ id, sourceKey: 'one', kind: 'note', values: { name: field } });
  const preview = async (choices = {}) => previewImport(await readLibrary(root), stage, choices);
  let plan = await preview();
  await writeFile(join(root, 'interrupted.pending'), 'incomplete');
  assert.equal((await readLibrary(root)).revision, 0);
  await Promise.allSettled([1, 2].map(() => applyImport(root, stage, {}, plan.digest)));
  assert.equal((await applyImport(root, stage, {}, plan.digest)).revision, 1);
  field.value = 'revised';
  plan = await preview();
  assert.ok(plan.problems.length);
  const choices = { [id]: { action: 'replace' } };
  plan = await preview(choices);
  await applyImport(root, stage, choices, plan.digest);
  assert.deepEqual((await previewUndo(root, 2)).restored, [id]);
  await assert.rejects(undoImport(root, 1));
  assert.equal((await undoImport(root, 2)).records[0].values.name.value, 'one');
  stage.records[0].links = { missing: 'none' };
  plan = await preview(choices);
  assert.ok(plan.problems.length);
  await assert.rejects(applyImport(root, stage, choices, plan.digest));
});
