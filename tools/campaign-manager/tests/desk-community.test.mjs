import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { openDesk } from '../pilot/accounts.mjs';
import { workspaces, prepareDraft, newDraft } from '../pilot/draft.mjs';
import { snapshot } from '../pilot/reader.mjs';
import { illustrations } from '../pilot/illustrations.mjs';

function fixture(t, opts = {}) {
  const db = openDesk(':memory:', {
    extensions: [workspaces, ...(opts.extensions ?? [])],
    now: opts.now,
  });
  t.after(() => db.close());
  const users = [1, 2, 3].map((n) => db.login('github:' + n));
  const call = (i, action, input) => db.command(users[i], action, input);
  const home = (i) => call(i, 'home');
  const who = (i) => home(i).person;
  const draft = newDraft({ name: 'The Crossing', languages: ['en', 'it'] });
  draft.sessions.push({
    title: { en: 'Dawn' },
    sessionNumber: 1,
    id: 'dawn',
    date: '2026-12-01',
    locked: true,
    notes: 'PRIVATE',
  });
  draft.maps.push({ title: { en: 'Shore' }, id: 'shore', shared: true });
  draft.characters.push({ title: { en: 'Mira' }, id: 'mira' });
  const { slug } = call(0, 'create', { draft });
  const ctx = () => ({ slug, revision: home(0).tables[0].revision });
  return { call, home, who, ctx, db, users, slug };
}
test('profile ownership, stale writes and visibility across follow, friendship, removal and erase', (t) => {
  const { call, home, who } = fixture(t);
  const update = { name: 'Morgan', bio: 'My hobbies', revision: 0, person: who(1) };
  call(0, 'saveProfile', update);
  assert.equal(home(1).profile.name, '');
  assert.throws(() => call(0, 'saveProfile', update), /conflict/);
  assert.throws(() => call(0, 'saveProfile', { ...update, name: ' ', revision: 1 }), /invalid/);
  const ticket = call(0, 'contactCode');
  assert.throws(() => call(0, 'follow', ticket));
  call(1, 'follow', ticket);
  assert.throws(() => call(2, 'follow', ticket));
  assert.equal(home(1).contacts[0].bio, undefined);
  assert.throws(() => call(2, 'followBack', { target: who(0) }));
  call(0, 'followBack', { target: who(1) });
  assert.equal(home(1).contacts[0].bio, 'My hobbies');
  assert.equal(home(1).tables.length, 0);
  call(0, 'removeFollower', { target: who(1) });
  assert.equal(home(1).contacts[0].bio, undefined);
  call(1, 'erase');
  assert.deepEqual(home(0).contacts, []);
});
test('revoked, replaced and expired contact codes cannot be redeemed', (t) => {
  let time = Date.now();
  const { call, db } = fixture(t, { now: () => time });
  const first = call(0, 'contactCode');
  const second = call(0, 'contactCode');
  assert.throws(() => call(1, 'follow', first), /contactInvalid/);
  call(0, 'revokeCode');
  assert.throws(() => call(1, 'follow', second), /contactInvalid/);
  const last = call(0, 'contactCode');
  time += 86400000;
  assert.throws(() => db.command(db.login('github:2'), 'follow', last), /contactInvalid/);
});
test('code-only invites, role changes and record restrictions survive direct calls', (t) => {
  const { call, home, who, ctx, slug } = fixture(t);
  const recipient = who(1);
  const invite = call(0, 'invite', { ...ctx(), recipient, role: 'editor' });
  assert.throws(() => call(2, 'join', invite));
  call(1, 'join', invite);
  assert.throws(() => call(1, 'join', invite));
  assert.equal(home(1).tables[0].role, 'editor');
  const open = () => call(1, 'open', { slug });
  assert.equal(open().manage, false);
  const edit = (fn) => {
    const { draft } = open();
    fn(draft);
    return call(1, 'save', { ...ctx(), draft });
  };
  for (const fn of [
    (d) => d.sessions.pop(),
    (d) => (d.sessions[0].locked = false),
    (d) => (d.sessions[0].title.en = 'Edited'),
    (d) => d.maps.pop(),
    (d) => (d.maps[0].shared = false),
    (d) => (d.characters[0].party = true),
    (d) => (d.characters[0].locked = true),
  ])
    assert.throws(() => edit(fn), /restricted/);
  edit((d) => (d.characters[0].summary.en = 'Allowed'));
  assert.equal(open().draft.characters[0].summary.en, 'Allowed');
  const change = { ...ctx(), recipient, role: 'player' };
  assert.throws(() => call(1, 'changeRole', change));
  assert.throws(() => call(0, 'changeRole', { ...change, recipient: who(0) }));
  call(0, 'changeRole', change);
  assert.throws(() => open());
  assert.throws(() => call(0, 'changeRole', change), /conflict/);
  call(0, 'changeRole', { ...ctx(), recipient, role: 'gm' });
  assert.equal(open().manage, true);
  edit((d) => (d.sessions[0].locked = false));
});
test('optional image provider sends one reviewed prompt and respects permissions, limits and private media', async (t) => {
  const img = (
    await sharp({ create: { width: 3, height: 2, channels: 3, background: 'blue' } })
      .png()
      .toBuffer()
  ).toString('base64');
  const calls = [];
  const art = illustrations({
    account: 'a'.repeat(32),
    token: 'test-only',
    request: async (url, options) => {
      calls.push(JSON.parse(options.body));
      return Response.json({ success: true, result: { image: img } });
    },
  });
  const { db, call, users, ctx, who, slug } = fixture(t, { extensions: [art.install] });
  const render = (i, extra) =>
    art.illustrate(db, users[i], { ...ctx(), confirm: true, prompt: 'A harbour', ...extra });
  call(1, 'join', call(0, 'invite', { ...ctx(), recipient: who(1), role: 'editor' }));
  await assert.rejects(render(1));
  await assert.rejects(render(0, { confirm: false }));
  await assert.rejects(render(0, { revision: 0 }));
  assert.equal(calls.length, 0);
  const { image } = await render(0);
  assert.deepEqual(calls, [{ prompt: 'A harbour', steps: 4 }]);
  const { draft } = call(0, 'open', { slug });
  const { hash } = await import('../pilot/accounts.mjs');
  const id = hash(Buffer.from(image, 'base64'));
  draft.sessions[0].image = id;
  draft.sessions[0].alt = { en: 'Misty harbour' };
  const save = await prepareDraft(
    'save',
    { ...ctx(), bundle: { draft, images: { [id]: image } } },
    db,
    users[0],
  );
  call(0, 'save', save);
  const copy = call(0, 'open', { slug });
  assert.equal(Object.keys(copy.images).length, 1);
  assert.deepEqual(snapshot(slug, copy.draft).media, []);
  copy.draft.sessions[0].shared = true;
  const publicView = snapshot(slug, copy.draft);
  assert.equal(publicView.media.length, 1);
  assert.match(JSON.stringify(publicView), /Misty harbour/);
  assert.doesNotMatch(JSON.stringify(publicView), /PRIVATE/);
  copy.draft.maps[0].shared = false;
  copy.draft.maps[0].image = copy.draft.sessions[0].image;
  assert.throws(() => snapshot(slug, copy.draft), /mixed/);
  for (let i = 1; i < 8; i++) await render(0);
  await assert.rejects(render(0), /artBudget/);
});

test('legacy drafts, NPCs and personal quest steps preserve visibility and never publish private fields', (t) => {
  const { call, ctx, slug } = fixture(t);
  const { draft } = call(0, 'open', { slug });
  delete draft.npcs;
  delete draft.quests;
  assert.deepEqual(
    snapshot(slug, draft).paths['campaigns/the-crossing/data/npcs/manifest.json'],
    [],
  );
  draft.npcs = [
    {
      id: 'runner',
      title: { en: 'The runner' },
      allegiance: 'ally',
      isNamed: false,
      notes: 'DO_NOT_SHOW',
      shared: true,
    },
  ];
  draft.quests = [
    {
      id: 'track',
      title: { en: 'A trail' },
      summary: { en: 'Find tracks' },
      shared: true,
      ownerCharacterIds: ['mira'],
      references: ['npcs/runner'],
      notes: 'DO_NOT_SHOW',
      updates: [
        {
          id: 'footprint',
          sessionId: 'dawn',
          state: 'active',
          recordedAt: '2026-12-01',
          progress: { en: 'A footprint' },
        },
      ],
    },
  ];
  assert.throws(() => snapshot(slug, draft), /badReference/);
  draft.characters[0].shared = true;
  assert.throws(() => snapshot(slug, draft), /badReference/);
  draft.sessions[0].shared = true;
  call(0, 'save', { ...ctx(), draft });
  const view = snapshot(slug, call(0, 'open', { slug }).draft);
  const quest = view.paths['campaigns/the-crossing/data/quests/track.json'];
  assert.equal(quest.scope, 'character');
  assert.deepEqual(quest.related, [{ kind: 'npc', id: 'runner' }]);
  assert.equal(quest.updates[0].sessionId, 'dawn');
  assert.equal(view.paths['campaigns/the-crossing/data/npcs/runner.json'].isNamed, false);
  assert.doesNotMatch(JSON.stringify(view), /DO_NOT_SHOW|PRIVATE/);
  const first = draft.quests[0].updates[0];
  first.state = 'completed';
  draft.quests[0].updates.push({ ...first, id: 'next' });
  assert.throws(() => snapshot(slug, draft), /questInvalid/);
});
