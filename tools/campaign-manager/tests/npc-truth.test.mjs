import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readNpcTruth, saveNpcTruth } from '../npc-truth.mjs';
test('private notes are isolated by campaign and stale editing tabs cannot overwrite a revision', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'dossier-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const empty = await readNpcTruth(root, 'demo', 'rowan');
  const result = await saveNpcTruth(root, 'demo', 'rowan', {
    ...empty,
    text: 'Fixture private truth',
  });
  await assert.rejects(saveNpcTruth(root, 'demo', 'rowan', empty), /changed/);
  assert.deepEqual(await readNpcTruth(root, 'demo', 'rowan'), result);
  assert.deepEqual(await readNpcTruth(root, 'other', 'rowan'), empty);
  await assert.rejects(readNpcTruth(root, '..', 'rowan'), /Invalid/);
  const notes = await Promise.allSettled(
    ['left', 'right'].map((text) =>
      saveNpcTruth(root, 'demo', 'rowan', { text, revision: result.revision }),
    ),
  );
  assert.equal(notes.filter((n) => n.status === 'fulfilled').length, 1);
});
