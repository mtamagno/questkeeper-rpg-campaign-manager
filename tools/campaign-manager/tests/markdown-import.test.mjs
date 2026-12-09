import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, mkdir, rm, rename } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { markdownStage } from '../markdown-import.mjs';
import { previewImport, applyImport, undoImport, readLibrary } from '../import-library.mjs';
test('linked vault with cyclic notes, Unicode media, untrusted markup and stable rename', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'qk-vault-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, 'NPCs'));
  await writeFile(
    join(root, 'Á.md'),
    '---\nid: a\ncustom: [one, two]\n---\n[[NPCs/Ren]] ![map](m%20p.png)',
  );
  await writeFile(join(root, 'NPCs', 'Ren.md'), '[[Á]] [[missing]] <b>literal</b>');
  await writeFile(join(root, 'm p.png'), Buffer.from([1, 2]));
  const stage = await markdownStage(root, { sourceIdentity: 'book', folders: { NPCs: 'npc' } });
  assert.equal(stage.records.length, 3);
  const ren = stage.records.find((r) => r.kind === 'npc'),
    a = stage.records.find((r) => r.sourceKey === 'a');
  assert.equal(a.links.link0, ren.id);
  assert.equal(ren.links.link0, a.id);
  assert.equal(ren.values.link1.state, 'unmapped');
  assert.equal(ren.values.unsupportedMarkup.state, 'unmapped');
  assert.deepEqual(a.values.frontMatter.value.custom, ['one', 'two']);
  const db = join(root, '.private');
  const c = { [ren.id]: { omitUnmapped: true } };
  const plan = previewImport(await readLibrary(db), stage, c);
  assert.deepEqual(plan.problems, []);
  await applyImport(db, stage, c, plan.digest);
  assert.equal((await applyImport(db, stage, c, plan.digest)).records.length, 3);
  assert.equal((await undoImport(db, 1)).records.length, 0);
  await rename(join(root, 'Á.md'), join(root, 'new.md'));
  assert.equal(
    (await markdownStage(root, { sourceIdentity: 'book' })).records.find((r) => r.sourceKey === 'a')
      .id,
    a.id,
  );
});
