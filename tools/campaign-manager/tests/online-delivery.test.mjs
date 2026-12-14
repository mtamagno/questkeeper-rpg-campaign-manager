import test from 'node:test';
import assert from 'node:assert/strict';
import { openDesk, hash } from '../pilot/accounts.mjs';
import { newDraft, prepareDraft, workspaces } from '../pilot/draft.mjs';
import { publications, liveLookup } from '../pilot/publications.mjs';
import { limits } from '../pilot/limits.mjs';
import { snapshot } from '../pilot/reader.mjs';
import sharp from 'sharp';

async function table(t, features = [], file = ':memory:') {
  const desk = openDesk(file, {
    extensions: [workspaces, publications, limits(), ...features],
  });
  t.after(() => {
    if (desk.db.isOpen) desk.close();
  });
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

import { destinations } from '../pilot/destinations.mjs';
import { standalone } from '../pilot/static.mjs';
import { pages } from '../pilot/pages.mjs';
import { publicAddress, transfer } from '../pilot/ftps.mjs';
import { createHash } from 'node:crypto';
const shell = {
  app: hash('stable'),
  html: '<base href="/">',
  assets: new Map([['main-1.js', 'Application']]),
};
const marker = 'p'.repeat(28);
const base = 'https://owner.github.io/site/';
test('separate connections, retries, rollback, scoped credentials, standalone media and app pinning', async (t) => {
  const options = ['pages', 'ftps'].map((kind) => ({
    id: kind,
    kind,
    base: kind === 'pages' ? base : 'https://example.org/',
    slug: 'river',
    marker,
    token: 'secret-canary',
    pin: kind === 'pages' ? shell.app : 'stable',
  }));
  let offline = true;
  const sent = [];
  const send = async (t, a, guard) => {
    guard();
    if (!a) return;
    if (t.kind === 'ftps' && offline) throw Error(t.token);
    sent.push(a);
  };
  const path = mkdtempSync(join(tmpdir(), 'qk-'));
  const file = join(path, 'desk.db');
  const { desk, call, owner, guest, draft, slug } = await table(t, [], file);
  const person = desk.command(owner, 'home').person;
  for (const o of options) o.owner = person;
  desk.close();
  const connected = destinations(shell, options, { pages: send, ftps: send });
  const d = openDesk(file, { extensions: [workspaces, publications, connected.install] });
  t.after(() => {
    d.close();
    rmSync(path, { recursive: true, force: true });
  });
  const key = owner;
  const run = (action, input = {}) => d.command(key, action, { slug, ...input });
  const deploy = (target, revision, digest) =>
    connected.deliver(d, key, {
      slug,
      revision,
      target,
      operation: digest ? 'send' : 'probe',
      digest,
      confirm: true,
    });
  assert.equal(run('destinations').length, 2);
  assert.throws(() => d.command(guest, 'destinations', { slug }));
  for (const target of ['pages', 'ftps']) await deploy(target, 1);
  const publish = (revision) => {
    const { digest } = run('review', { revision });
    run('publish', { revision, digest, confirm: true });
    return digest;
  };
  const first = publish(1);
  await deploy('pages', 2, first);
  await assert.rejects(deploy('ftps', 2, first), /deliveryError/);
  assert.equal(run('destinations')[1].history[0].outcome, 'interrupted');
  offline = false;
  await deploy('ftps', 2, first);
  const artifact = sent[0],
    dump = Buffer.concat([...artifact.files.values()]).toString();
  assert.doesNotMatch(dump, /confidential|Unseen|vault|cellar|secret-canary/);
  assert.match(dump, /base href="\/site\/qk-river\//);
  assert.ok([...artifact.files.keys()].some((k) => k.endsWith('/river/party/mara/index.html')));
  assert.ok([...artifact.files.keys()].some((k) => k.endsWith(draft.maps[0].image + '.png')));
  assert.doesNotMatch(JSON.stringify(run('destinations')), /secret-canary/);
  draft.name.it = 'Updated';
  run('save', { revision: 2, draft });
  const second = publish(3);
  await deploy('pages', 4, second);
  run('rollback', { revision: 4, digest: first, confirm: true });
  await deploy('pages', 5, first);
  assert.equal(sent.at(-1).version, artifact.version);
  run('disconnect', { revision: 5, target: 'pages' });
  await assert.rejects(deploy('pages', 5, first));
});

import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
test('Pages fast-forward, nested roots, owner marker, no unrelated edits, second campaign shares shell', async (t) => {
  const { call, draft, desk, slug } = await table(t);
  call('publish', { ...call('review'), confirm: true });
  const first = liveLookup(desk.db)(slug);
  const artifact = standalone(shell, first, '/site/');
  const content = snapshot('stream', draft);
  const second = standalone(
    shell,
    { ...first, content, revision: hash(JSON.stringify(content)) },
    '/site/',
  );
  assert.ok(second.start.startsWith('/site/qk-stream/'));
  assert.ok(
    !Buffer.concat([...second.files.values()])
      .toString()
      .includes('qk-river'),
  );
  const target = { slug, base, marker, repo: 'owner/site', token: 'hidden' };
  const sha = (b) =>
    createHash('sha1')
      .update('blob ' + b.length + '\0')
      .update(b)
      .digest('hex');
  const changes = [];
  const request = async (url, { body, method }) => {
    const data = body && JSON.parse(body);
    const res = (json) => ({ ok: true, json: async () => json });
    if (url.endsWith('/pages'))
      return res({ html_url: base, source: { branch: 'gh-pages', path: '/' } });
    if (url.includes('recursive='))
      return res({
        tree: [
          { path: '.nojekyll', sha: 'x' },
          { path: 'qk-river/.questkeeper', sha: sha(Buffer.from(marker + '\n')) },
        ],
      });
    if (url.endsWith('/git/blobs')) return res({ sha: sha(Buffer.from(data.content, 'base64')) });
    if (method === 'GET') return res({ object: { sha: 'head' }, tree: { sha: 'tree' } });
    changes.push(data);
    return res({ sha: 'commit' });
  };
  await pages(target, artifact, () => {}, request);
  assert.equal(changes[0].base_tree, 'tree');
  assert.ok(changes[0].tree.every((r) => r.path.startsWith('qk-river/')));
  assert.equal(changes.at(-1).force, false);
  await assert.rejects(pages({ ...target, marker: 'wrong' }, null, () => {}, request));
});
test('FTPS only promotes after complete uploads and a fresh authority check', async (t) => {
  for (const ip of [
    '127.0.0.1',
    '10.9.9.9',
    '100.100.100.200',
    '169.254.169.254',
    '192.168.3.2',
    '::1',
    'localhost',
    '224.1.1.1',
    '172.31.0.1',
  ])
    assert.throws(() => publicAddress(ip));
  const { call, desk, slug } = await table(t);
  call('publish', { ...call('review'), confirm: true });
  const artifact = standalone(shell, liveLookup(desk.db)(slug), '/demo/');
  const files = new Map([
    ['/unrelated', 'stay'],
    ['/qk-river/index.html', 'old'],
  ]);
  let stop = true;
  const client = {
    pwd: () => '/',
    send: (v) => assert.equal(v, 'PROT P'),
    downloadTo: (w) => w.end(slug + ' ' + marker),
    ensureDir: () => {},
    size: (p) => files.get(p).length,
    rename: (p, to) => files.set(to, files.get(p)),
    uploadFrom: async (stream, p) => {
      if (stop && p.endsWith('.png')) throw Error('interrupted');
      for await (const data of stream) files.set(p, data);
    },
  };
  const execute = (guard = () => {}) => transfer(client, { marker, slug }, artifact, guard);
  await assert.rejects(execute(), /interrupted/);
  stop = false;
  await assert.rejects(
    execute(() => {
      throw Error('revoked');
    }),
  );
  assert.equal(files.get('/qk-river/index.html'), 'old');
  await execute();
  assert.equal(files.get('/unrelated'), 'stay');
  assert.deepEqual(files.get('/qk-river/index.html'), artifact.files.get(artifact.index));
});

import { domains } from '../pilot/domains.mjs';
test('DNS, HTTPS and removal fail closed, transfer requires a new nonce', async (t) => {
  let time = 1000,
    ok = false;
  const host = 'play.example.org',
    config = [{ host, slug: 'river', ip: '93.184.216.34' }],
    url = 'https://reader.example.org';
  assert.throws(() => domains([...config, { ...config[0], slug: 'second' }], url));
  const aliases = domains(
    config,
    url,
    async (r) => {
      assert.equal(r.host, host);
      assert.ok(r.nonce);
      if (!ok) throw Error('expired');
    },
    () => time,
  );
  const { call, desk, owner, guest, slug } = await table(t, [aliases.install]);
  const reader = aliases.wrap(desk, (req, res) => {
    res.status = 200;
  });
  const visit = (path, h = host) => {
    const res = {
      setHeader(k, v) {
        this[k] = v;
      },
      writeHead(s, h) {
        this.status = s;
        Object.assign(this, h);
      },
      end() {},
    };
    reader({ method: 'GET', headers: { host: h }, url: path }, res);
    return res;
  };
  call('claim', { host });
  const proof = call('domainOptions')[0].nonce;
  assert.equal(visit('/river').status, 404);
  assert.equal(visit('/.well-known/questkeeper')['X-QuestKeeper'], proof);
  const activate = () => aliases.activate(desk, owner, { slug, host });
  await assert.rejects(activate(), /domainError/);
  ok = true;
  await activate();
  assert.equal(visit('/river').status, 200);
  assert.equal(
    visit('/river/abc/img.png').Link,
    '<' + url + '/river/abc/img.png>; rel="canonical"',
  );
  assert.equal(visit('/second').status, 404);
  time += 3600001;
  assert.equal(visit('/river').status, 404);
  await activate();
  assert.equal(visit('/').status, 302);
  call('detach', { host });
  assert.equal(visit('/river').status, 404);
  assert.equal(visit('/river', 'reader.example.org').status, 200);
  call('claim', { host });
  const replacement = call('domainOptions')[0].nonce;
  assert.notEqual(replacement, proof);
  const recipient = desk.command(guest, 'home').person;
  const { code } = call('invite', { recipient, role: 'gm' });
  call('join', { code }, guest);
  call('transfer', { recipient, revision: 3 });
  call('accept', { revision: 4 }, guest);
  assert.equal(call('domainOptions', {}, guest)[0].nonce, undefined);
  await assert.rejects(activate());
  assert.equal(visit('/river').status, 404);
});
