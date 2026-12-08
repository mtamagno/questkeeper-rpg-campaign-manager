import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startLegacyDraft, exportLegacy, legacyDestination } from '../character-legacy.mjs';
test('selected excerpts transfer as a reversible archive without private IDs or silent rules conversion', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'qk-legacy-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const draft = startLegacyDraft(
    { id: 'secret-origin-id', name: 'Elm', privateProfile: { backstory: 'secret truth' } },
    'en',
    'System A',
  );
  assert.throws(() => exportLegacy(draft));
  const row = Object.assign(draft.rows[0], {
    selected: true,
    owned: true,
    reuse: 'permitted',
    credit: 'Player',
    license: 'Original, personal transfer permitted',
  });
  draft.rows.push(
    { ...row, kind: 'level', text: 'Level two ranger' },
    { ...row, kind: 'memory', selected: false, text: 'private memory' },
  );
  const pkg = exportLegacy(draft);
  assert.doesNotMatch(JSON.stringify(pkg), /secret|private memory/);
  const op = (action, p = pkg) => legacyDestination(action, p, dir, 'elm', 'System B');
  assert.equal((await op('preview')).records[1].mappingRequired, true);
  await op('import');
  assert.equal((await op('import')).state, 'identical');
  const other = { ...pkg, portableId: crypto.randomUUID() };
  assert.equal((await op('preview', other)).state, 'conflict');
  await assert.rejects(op('rollback', other));
  await op('rollback');
  assert.equal((await op('preview')).state, 'new');
  for (const change of [
    { kind: 'relationship' },
    { kind: 'portrait' },
    { reuse: 'restricted' },
    { audience: 'gm' },
  ]) {
    assert.throws(() => exportLegacy({ ...draft, rows: [{ ...row, ...change }] }));
  }
});
