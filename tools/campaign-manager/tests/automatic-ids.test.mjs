import assert from 'node:assert/strict';
import test from 'node:test';
import { generateEntityId } from '../entity-identity.mjs';
import { openDesk } from '../pilot/accounts.mjs';
import { prepareDraft, workspaces } from '../pilot/draft.mjs';
import { publications } from '../pilot/publications.mjs';
import { limits } from '../pilot/limits.mjs';

test('create and restore allocate a fresh campaign URL, including after retirement', async (t) => {
  const db = openDesk(':memory:', { extensions: [workspaces, publications, limits()] });
  t.after(() => db.close());
  const key = db.login('github:123');
  const call = (action, input) => db.command(key, action, input);
  const create = async (data) => call('create', await prepareDraft('create', data)).slug;
  const named = (name) => create({ name, languages: ['it'] });
  const slug = await named('L’Isola delle Maree');
  assert.equal(slug, 'l-isola-delle-maree');
  const bundle = call('open', { slug });
  assert.equal(await create({ bundle }), slug + '-2');
  call('delete', { slug, revision: bundle.revision, confirm: slug });
  assert.equal(await named('L’Isola delle Maree'), slug + '-3');
  for (const name of [
    '東京',
    '9 vite',
    'X',
    'assets',
    'API',
    'a'.repeat(39) + ' zzz',
    'a'.repeat(42),
    'a'.repeat(42),
  ]) {
    const id = await named(name);
    assert.match(id, /^[a-z][a-z0-9-]{1,39}$/);
    assert.doesNotMatch(id, /--|-$|^(assets|api)$/);
    assert.equal(call('open', { slug: id }).draft.name.it, name);
  }
});

test('generated record IDs respect all collections, reserved names and truncated punctuation', () => {
  const campaign = { maps: [{ id: 'session-1' }], characters: [{ id: 'session-1-2' }] };
  assert.equal(generateEntityId(campaign, 'sessions', 'session-1'), 'session-1-3');
  assert.equal(generateEntityId(campaign, 'npcs', 'Manifest'), 'manifest-2');
  assert.equal(generateEntityId(campaign, 'quests', 'a'.repeat(51) + ' b'), 'a'.repeat(51));
});
