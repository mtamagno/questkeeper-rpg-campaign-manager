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
  return { desk, owner, guest, draft: call('open').draft, call, slug };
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

import { handouts } from '../pilot/handouts.mjs';
test('rehearsal, delivery, offline retry, duplicate, wrong audience, expiration and withdrawal', async (t) => {
  let time = Date.now();
  const { desk, call, guest, slug, draft, owner } = await table(t, [
    (env) => handouts({ ...env, now: () => time }),
  ]);
  const join = (key) => {
    const recipient = desk.command(key, 'home').person;
    const revision = desk.command(owner, 'home').tables[0].revision;
    const { code } = call('invite', { recipient, role: 'player', revision });
    call('join', { code }, key);
    return recipient;
  };
  const audience = join(guest),
    other = desk.login('github:3');
  join(other);
  const item = 'vault';
  assert.throws(() => call('rehearse', { revision: 5, item, audience, minutes: 5 }), /accessible/);
  draft.maps[2].summary = { it: 'canary letter' };
  call('save', { revision: 5, draft });
  const opts = { revision: 6, item, audience, minutes: 5 };
  const p = call('rehearse', opts);
  assert.deepEqual(call('screen', {}, guest), {});
  assert.throws(() => call('reveal', { ...opts, id: p.id }));
  const go = (id) => call('reveal', { ...opts, id, confirm: true });
  assert.deepEqual(go(p.id), go(p.id));
  assert.deepEqual(call('screen', {}, guest).card, p.card);
  assert.equal(call('screen', { current: p.id }, guest).card, undefined);
  assert.deepEqual(call('screen', {}, other), {});
  assert.throws(() => call('handoutList', {}, guest));
  assert.doesNotMatch(JSON.stringify(snapshot(slug, draft)), /canary/);
  time += 300001;
  assert.deepEqual(call('screen', {}, guest), {});
  assert.throws(() => go(p.id));
  const { id } = call('rehearse', { ...opts, audience: 'party' });
  go(id);
  assert.deepEqual(call('screen', {}, other).card, p.card);
  call('conceal', { id, confirm: true });
  assert.deepEqual(call('screen', {}, other), {});
  assert.equal(call('handoutList').history.length, 2);
});
