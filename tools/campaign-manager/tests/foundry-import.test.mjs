import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { foundryStage } from '../foundry-import.mjs';
import { readLibrary, previewImport, applyImport, undoImport } from '../import-library.mjs';
for (const generation of [12, 13])
  test(
    'Foundry ' + generation + ' original document export to private library and rollback',
    async (t) => {
      const root = await mkdtemp(join(tmpdir(), 'qk-vtt-'));
      t.after(() => rm(root, { recursive: true, force: true }));
      const docs = [
        [
          'JournalEntry',
          {
            pages: [
              {
                type: 'text',
                text: { content: 'Meet the bell keeper. @UUID[Compendium.demo.abc]' },
              },
            ],
          },
        ],
        ['Actor', { type: 'npc', system: generation === 12 ? { abilities: {} } : { skills: {} } }],
        [
          'Scene',
          { background: { src: 'map.png' }, notes: [{ entryId: 'id0', text: 'Old tower' }] },
        ],
        [
          'Actor',
          { pack: 'restricted', name: 'excluded-title', system: { secret: 'excluded-text' } },
        ],
      ];
      const config = { generation, sourceIdentity: 'book', ownedMedia: ['map.png'], documents: [] };
      await writeFile(join(root, 'map.png'), 'fixture media');
      for (const [i, [type, fields]] of docs.entries()) {
        const file = i + '.json';
        await writeFile(
          join(root, file),
          JSON.stringify({
            _id: 'id' + i,
            name: 'Original ' + i,
            _stats: { coreVersion: generation + '.1' },
            ...fields,
          }),
        );
        config.documents.push({ type, file, authored: true });
      }
      const stage = await foundryStage(root, config);
      assert.doesNotMatch(JSON.stringify(stage), /excluded-title|excluded-text/);
      const choices = Object.fromEntries(
        stage.records.map((r) => [
          r.id,
          r.values.restricted ? { action: 'skip' } : { omitUnmapped: true },
        ]),
      );
      const db = join(root, 'db'),
        plan = previewImport(await readLibrary(db), stage, choices);
      assert.deepEqual(plan.problems, []);
      const result = await applyImport(db, stage, choices, plan.digest);
      assert.equal(result.records.length, 4);
      assert.equal(
        result.records.find((r) => r.kind === 'location').links.journal0,
        result.records.find((r) => r.kind === 'note').id,
      );
      assert.equal((await applyImport(db, stage, choices, plan.digest)).revision, 1);
      assert.equal((await undoImport(db, 1)).records.length, 0);
      await assert.rejects(
        foundryStage(root, { ...config, generation: generation === 12 ? 13 : 12 }),
        /Version mismatch/,
      );
    },
  );
