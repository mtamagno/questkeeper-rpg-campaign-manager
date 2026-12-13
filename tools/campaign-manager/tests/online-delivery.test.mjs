import test from 'node:test';
import assert from 'node:assert/strict';
import { openDesk, hash } from '../pilot/accounts.mjs';
import { newDraft, prepareDraft, workspaces } from '../pilot/draft.mjs';
import { publications, liveLookup } from '../pilot/publications.mjs';
import { limits } from '../pilot/limits.mjs';
import { snapshot } from '../pilot/reader.mjs';
import sharp from 'sharp';

async function table(t, features = []) {
  const desk = openDesk(':memory:', {
    extensions: [workspaces, publications, limits(), ...features],
  });
  t.after(() => desk.close());
  const owner = desk.login('github:1'),
    guest = desk.login('github:2');
  const draft = newDraft({ languages: ['it', 'en'], name: 'River' });
  const bytes = await sharp({ create: { width: 6, height: 6, channels: 3, background: 'red' } })
    .png()
    .toBuffer();
  const image = hash(bytes);
  draft.maps = [
    { id: 'dock', image, title: { it: 'Dock' }, shared: true },
    { id: 'cellar', title: { it: 'Unseen' }, party: true },
    { id: 'vault', title: { it: 'GM only' } },
  ];
  draft.characters = [{ id: 'mara', title: { it: 'Mara' }, shared: true, notes: 'confidential' }];
  const slug = 'river';
  const call = (op, input = {}, key = owner) =>
    desk.command(key, op, { slug, revision: 1, ...input });
  call(
    'create',
    await prepareDraft('create', {
      slug,
      bundle: { draft, images: { [image]: bytes.toString('base64') } },
    }),
  );
  return { desk, owner, guest, draft, call, slug };
}
test('audience preview filters primary, derived and media data, with no private promotion', async (t) => {
  const { call, draft, slug } = await table(t);
  for (const [audience, count] of [
    ['public', 1],
    ['party', 2],
    ['gm', 3],
  ]) {
    const report = call('review', { audience });
    const content = call('inspect', report);
    assert.equal(content.paths['campaigns/river/data/maps.json'].length, count);
    assert.doesNotMatch(JSON.stringify(content), /confidential/);
    if (audience === 'public')
      assert.doesNotMatch(JSON.stringify(content), /Unseen|cellar|vault|GM only/);
    else assert.throws(() => call('publish', { ...report, confirm: true }));
  }
  draft.characters[0].references = ['maps/vault'];
  assert.throws(() => snapshot(slug, draft), /badReference/);
  draft.characters[0].references = ['maps/missing'];
  assert.throws(() => snapshot(slug, draft, 'gm'), /badReference/);
  draft.characters[0].references = [];
  draft.maps[2].image = draft.maps[0].image;
  assert.throws(() => snapshot(slug, draft), /mixed/);
});
