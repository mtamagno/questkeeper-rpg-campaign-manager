import test from 'node:test';
import assert from 'node:assert/strict';
import { openDesk } from '../pilot/accounts.mjs';
import { deskServer } from '../pilot/server.mjs';

test('one-time browser exchange binds browser state and PKCE without handing off provider tokens', async (t) => {
  const desk = openDesk(':memory:');
  const origin = 'https://desk.invalid';
  let verifier;
  const server = deskServer(desk, {
    origin,
    clientId: 'client',
    clientSecret: 'server-only',
    accounts: new Set(['99']),
    request: async (url, options) => {
      if (url.endsWith('/user')) return Response.json({ id: 99 });
      verifier = options.body.get('code_verifier');
      return Response.json({ access_token: 'provider-only' });
    },
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => {
    server.close();
    desk.close();
  });
  const get = (path, headers = {}, opts = {}) =>
    fetch('http://127.0.0.1:' + server.address().port + path, {
      redirect: 'manual',
      headers,
      ...opts,
    });
  const start = await get('/login');
  const params = new URL(start.headers.get('location')).searchParams;
  const callback = '/callback?code=ok&state=' + params.get('state');
  const proof = { cookie: start.headers.get('set-cookie').split(';')[0] };
  assert.equal((await get(callback)).status, 401);
  const login = await get(callback, proof);
  assert.equal(login.status, 303);
  assert.equal((await get(callback, proof)).status, 401);
  assert.equal(
    params.get('code_challenge'),
    Buffer.from((await import('../pilot/accounts.mjs')).hash(verifier), 'hex').toString(
      'base64url',
    ),
  );
  const cookie = login.headers.get('set-cookie');
  assert.doesNotMatch(cookie, /provider-only|server-only/);
  const post = (o) =>
    get(
      '/desk',
      { cookie: cookie.split(';')[0], origin: o, 'Content-Type': 'application/json' },
      { method: 'POST', body: '{"action":"home"}' },
    );
  assert.equal((await post('https://other.invalid')).status, 403);
  assert.equal((await post(origin)).status, 200);
});

test('roles reverse per campaign, invitations expire and transfer precedes erasure', (t) => {
  let time = Date.now();
  const desk = openDesk(':memory:', { now: () => time });
  t.after(() => desk.close());
  const login = (id) => desk.login('github:' + id);
  let a = login(1),
    b = login(2);
  const call = (key, action, slug, extra = {}) =>
    desk.command(key, action, {
      slug,
      revision: desk.command(key, 'home').tables.find((x) => x.slug === slug)?.revision,
      ...extra,
    });
  const person = (k) => desk.command(k, 'home').person;
  const invite = (key, other, slug) =>
    call(key, 'invite', slug, { recipient: person(other), role: 'player' });
  for (const [key, other, slug] of [
    [a, b, 'river'],
    [b, a, 'moon'],
  ]) {
    call(key, 'create', slug);
    const ticket = invite(key, other, slug);
    assert.throws(() => call(key, 'join', slug, ticket));
    call(key, 'cancelInvite', slug, { recipient: person(other) });
    assert.throws(() => call(other, 'join', slug, ticket));
    const valid = invite(key, other, slug);
    call(other, 'join', slug, valid);
    assert.throws(() => call(other, 'join', slug, valid));
    assert.throws(() => call(other, 'delete', slug, { confirm: slug }));
  }
  assert.throws(() => call(a, 'erase'));
  call(b, 'remove', 'moon', { recipient: person(a) });
  const expired = invite(b, a, 'moon');
  time += 25 * 3600000;
  assert.throws(() => desk.command(a, 'home'), /signin/);
  a = login(1);
  b = login(2);
  assert.throws(() => call(a, 'join', 'moon', expired));
  call(a, 'transfer', 'river', { recipient: person(b) });
  call(b, 'accept', 'river');
  call(a, 'erase');
  assert.throws(() => desk.command(a, 'home'));
  assert.ok(desk.command(b, 'home').tables.every((x) => x.role === 'owner'));
});

import { workspaces, prepareDraft, newDraft, normalizeDraft } from '../pilot/draft.mjs';
import { toLocal, toDesk } from '../pilot/exchange.mjs';
import { hash } from '../pilot/accounts.mjs';
import { mkdtemp, rm, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
async function sample() {
  const draft = newDraft({ languages: ['it', 'fr-CA'], name: 'Laguna' });
  const tile = await sharp({ create: { width: 8, height: 8, channels: 3, background: 'blue' } })
    .png({ compressionLevel: 8 })
    .toBuffer();
  const image = hash(tile);
  draft.characters.push({
    id: 'mara',
    title: { it: 'Mara' },
    summary: { it: 'La viaggiatrice' },
    shared: true,
    notes: 'private-char',
  });
  draft.sessions.push({
    id: 'quay',
    title: { it: 'Porto' },
    date: '2026-01-01',
    sessionNumber: 1,
    shared: true,
    summary: { it: 'La barca.' },
  });
  draft.maps.push({ id: 'delta', title: { it: 'Delta' }, image, shared: true });
  return { draft, images: { [image]: tile.toString('base64') } };
}
test('workspace opens on a second device with locales and media, rejects stale saves and round trips through local store', async (t) => {
  const desk = openDesk(':memory:', { extensions: [workspaces] });
  t.after(() => desk.close());
  const owner = desk.login('github:1'),
    other = desk.login('github:2');
  const slug = 'canal',
    bundle = await sample();
  const call = async (key, action, input = {}) =>
    desk.command(key, action, await prepareDraft(action, { slug, ...input }, desk, key));
  await call(owner, 'create', { bundle });
  const second = desk.login('github:1');
  const initial = await call(second, 'open');
  const code = await call(owner, 'invite', {
    revision: 1,
    recipient: desk.command(other, 'home').person,
    role: 'player',
  });
  await call(other, 'join', code);
  await assert.rejects(call(other, 'open'));
  await assert.rejects(call(other, 'save', { bundle, revision: 3 }));
  await assert.rejects(call(owner, 'save', { bundle, revision: 1 }), /conflict/);
  const broken = structuredClone(bundle);
  broken.images[broken.draft.maps[0].image] = 'broken';
  await assert.rejects(call(owner, 'save', { bundle: broken, revision: 3 }));
  assert.deepEqual((await call(second, 'open')).draft, initial.draft);
  const root = await mkdtemp(join(tmpdir(), 'desk-local-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, 'src', 'campaigns'), { recursive: true });
  await writeFile(join(root, 'src', 'campaigns', 'campaigns.json'), '[]');
  await toLocal(root, slug, initial);
  const copy = await toDesk(root, slug);
  assert.equal(copy.draft.maps[0].image, initial.draft.maps[0].image);
  assert.deepEqual(copy.draft.registry, initial.draft.registry);
  assert.equal(copy.draft.sessions[0].id, 'quay');
  assert.doesNotMatch(JSON.stringify(copy), /private-char/);
  assert.equal(copy.draft.characters[0].shared, false);
  assert.equal(copy.draft.characters[0].summary.it, 'La viaggiatrice');
  assert.throws(() => normalizeDraft({ ...bundle.draft, characters: bundle.draft.maps }));
});

import { snapshot, publicReader } from '../pilot/reader.mjs';
import { createServer } from 'node:http';
test('one application serves two isolated publication roots and revision changes', async (t) => {
  const shell = { app: 'release', assets: new Map(), html: '<base href="/">' };
  const { draft } = await sample();
  const content = snapshot('river', draft);
  const revision = hash(JSON.stringify(content));
  const entry = { content, revision };
  const read = (base) => publicReader(shell, (slug) => slug === 'river' && entry, base);
  for (const base of ['/', '/nested/']) {
    const server = createServer(read(base));
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    t.after(() => server.close());
    const root = 'http://127.0.0.1:' + server.address().port + base + 'river/';
    const page = await fetch(root);
    assert.equal(page.url, root + revision + '/river');
    assert.ok((await page.text()).includes(base + 'river/' + revision + '/'));
    const file = (name) => fetch(root + revision + '/' + name);
    assert.equal((await file('campaigns/other/data/campaign.json')).status, 404);
    assert.equal((await file('assets/data/private.json')).status, 404);
    assert.equal((await (await file('publication.json')).json()).app, 'release');
    const js = await (await file('ngsw-worker.js')).text();
    assert.doesNotMatch(js, /private-char/);
  }
  draft.sessions.push({ ...draft.sessions[0], id: 'harbour', sessionNumber: 2 });
  assert.notEqual(hash(JSON.stringify(snapshot('river', draft))), revision);
});

import { publications, liveLookup } from '../pilot/publications.mjs';
test('the preview hash is the promoted artifact, with stale, interrupted and repeated operations, rollback and withdrawal', async (t) => {
  let clock = Date.now();
  const desk = openDesk(':memory:', { extensions: [workspaces, publications], now: () => clock });
  t.after(() => desk.close());
  const key = desk.login('github:1'),
    other = desk.login('github:2');
  const slug = 'canal',
    bundle = await sample();
  const secret = await sharp({ create: { width: 4, height: 3, channels: 3, background: 'red' } })
    .png()
    .toBuffer();
  bundle.images[hash(secret)] = secret.toString('base64');
  bundle.draft.notes = 'private-note';
  bundle.draft.maps.push({ id: 'cave', title: { it: 'unrevealed-location' }, image: hash(secret) });
  desk.command(key, 'create', await prepareDraft('create', { slug, bundle }));
  const call = (action, params = {}, session = key) =>
    desk.command(session, action, { slug, confirm: true, ...params });
  const live = liveLookup(desk.db);
  const { digest } = call('review', { revision: 1 });
  assert.throws(() => call('inspect', { digest }, other));
  const preview = call('inspect', { digest });
  const hidden = call('open').draft.maps[1].image;
  assert.doesNotMatch(
    JSON.stringify(preview),
    new RegExp('private-char|private-note|unrevealed-location|cave|' + hidden),
  );
  assert.equal(live(slug), undefined);
  clock += 910000;
  assert.throws(() => call('publish', { digest, revision: 1 }));
  call('review', { revision: 1 });
  const first = { digest, revision: 1 };
  assert.throws(() => call('publish', first, other));
  call('publish', first);
  call('publish', first);
  assert.equal(call('history').length, 1);
  assert.deepEqual(live(slug).content, preview);
  bundle.draft.sessions.push({ ...bundle.draft.sessions[0], id: 'quay-next', sessionNumber: 2 });
  const save = await prepareDraft('save', { slug, bundle, revision: 2 }, desk, key);
  call('save', save);
  assert.throws(() => call('publish', first));
  const next = { revision: 3, ...call('review', { revision: 3 }) };
  desk.db.exec(
    "CREATE TRIGGER interrupt BEFORE INSERT ON history BEGIN SELECT RAISE(ABORT,'interrupt'); END",
  );
  assert.throws(() => call('publish', next), /interrupt/);
  assert.equal(live(slug).revision, digest);
  desk.db.exec('DROP TRIGGER interrupt');
  call('publish', next);
  assert.equal(live(slug).revision, next.digest);
  assert.throws(() => call('rollback', { revision: 3, digest }));
  call('rollback', { revision: 4, digest });
  assert.equal(live(slug).revision, digest);
  call('withdraw', { revision: 5, digest });
  assert.equal(live(slug), undefined);
  assert.throws(() => call('save', { ...save, revision: 6, draft: { version: 2 } }), /schema/);
  assert.equal(call('open').revision, 6);
});

import { limits, limiter, copyDesk } from '../pilot/limits.mjs';
test('storage charges each map once per workspace and rolls back both local and global overages', async (t) => {
  const sampleInput = await sample();
  const options = await prepareDraft('create', { slug: 'blue', bundle: sampleInput });
  const size = options.images.values().next().value.length;
  const desk = openDesk(':memory:', {
    extensions: [workspaces, publications, limits({ campaign: size, global: 2 * size })],
  });
  t.after(() => desk.close());
  const key = desk.login('github:7');
  const call = (action, input) => desk.command(key, action, input);
  options.draft.maps.push({ ...options.draft.maps[0], id: 'twin' });
  call('create', options);
  const before = call('open', { slug: 'blue' });
  assert.equal(Object.keys(before.images).length, 1);
  call('create', { ...options, slug: 'green' });
  assert.throws(() => call('create', { ...options, slug: 'red' }), /quota/);
  call('save', { ...options, slug: 'green', draft: { ...options.draft, maps: [] }, revision: 1 });
  assert.equal(desk.db.prepare('select count(*) n from media').get().n, 1);
  const bytes = Buffer.from('x'),
    image = hash(bytes);
  const bigger = structuredClone(options);
  bigger.images.set(image, bytes);
  bigger.draft.maps[1].image = image;
  assert.throws(() => call('save', { ...bigger, revision: 1 }), /quota/);
  assert.deepEqual(call('open', { slug: 'blue' }), before);
  call('delete', { slug: 'blue', revision: 1, confirm: 'blue' });
  assert.throws(() => call('create', options), /taken/);
  assert.equal(desk.db.prepare('select count(*) n from media').get().n, 0);
  let time = 0;
  const limit = limiter(1, 1000, () => time);
  limit('device');
  assert.throws(() => limit('device'), /busy/);
  time = 1000;
  limit('device');
});
test('clean recovery binds database, public revision and media without reviving access tokens', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'desk-copy-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const [source, backup, target] = ['source', 'backup', 'restored'].map((x) => join(root, x));
  const config = { extensions: [workspaces, publications, limits()] };
  const desk = openDesk(source, config);
  const key = desk.login('github:6'),
    slug = 'dock';
  desk.command(key, 'create', await prepareDraft('create', { slug, bundle: await sample() }));
  const { digest } = desk.command(key, 'review', { slug, revision: 1 });
  desk.command(key, 'publish', { slug, revision: 1, digest, confirm: true });
  const before = desk.command(key, 'open', { slug });
  desk.close();
  assert.equal(copyDesk(source, backup), 1);
  assert.equal(copyDesk(backup, target, true), 1);
  assert.throws(() => copyDesk(backup, target, true));
  const restored = openDesk(target, config);
  try {
    assert.throws(() => restored.command(key, 'home'), /signin/);
    assert.deepEqual(restored.command(restored.login('github:6'), 'open', { slug }), before);
    assert.equal(liveLookup(restored.db)(slug).revision, digest);
  } finally {
    restored.close();
  }
  await writeFile(backup, 'corrupt');
  assert.throws(() => copyDesk(backup, join(root, 'new'), true));
});

test('swapped owners can edit and publish only their own campaign, even with a valid digest', async (t) => {
  const desk = openDesk(':memory:', { extensions: [workspaces, publications, limits()] });
  t.after(() => desk.close());
  const a = desk.login('github:1'),
    b = desk.login('github:2');
  for (const [owner, player, slug] of [
    [a, b, 'river'],
    [b, a, 'moon'],
  ]) {
    const bundle = await sample();
    const call = (key, action, input = {}) => desk.command(key, action, { slug, ...input });
    call(owner, 'create', await prepareDraft('create', { slug, bundle }));
    const recipient = desk.command(player, 'home').person;
    call(player, 'join', call(owner, 'invite', { revision: 1, recipient, role: 'player' }));
    const save = await prepareDraft('save', { slug, bundle, revision: 3 }, desk, owner);
    assert.throws(() => call(player, 'save', save), /denied/);
    call(owner, 'save', save);
    const { digest } = call(owner, 'review', { revision: 4 });
    const promote = { digest, revision: 4, confirm: true };
    for (const op of ['open', 'review', 'inspect', 'history', 'publish', 'withdraw', 'rollback']) {
      assert.throws(() => call(player, op, promote), /denied/, op);
    }
    call(owner, 'publish', promote);
    assert.equal(desk.command(player, 'home').tables.find((x) => x.slug === slug).live, digest);
    call(owner, 'remove', { recipient, revision: 5 });
    assert.ok(!desk.command(player, 'home').tables.some((x) => x.slug === slug));
    assert.throws(() => call(player, 'open'), /denied/);
  }
});

import { privateDatabase } from '../pilot/limits.mjs';
test('operator restart revokes removed accounts across devices and isolates the store from served files', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'desk-access-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const build = join(root, 'build');
  await mkdir(build);
  assert.throws(() => privateDatabase(join(build, 'secret.db'), [build]));
  const path = privateDatabase(join(root, 'desk.db'), [build]);
  const initial = openDesk(path, { accounts: new Set(['1', '2']) });
  const phone = initial.login('github:1'),
    laptop = initial.login('github:1'),
    other = initial.login('github:2');
  initial.close();
  const reopened = openDesk(path, { accounts: new Set(['2']) });
  try {
    for (const key of [phone, laptop]) assert.throws(() => reopened.command(key, 'home'), /signin/);
    assert.throws(() => reopened.login('github:1'));
    assert.ok(reopened.command(other, 'home').person);
  } finally {
    reopened.close();
  }
});
