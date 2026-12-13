import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { digest, openPublicationHost } from '../publication-authority.mjs';
import { issueGrant, publicationServer } from '../publication-server.mjs';
import { remoteAction } from '../publication-client.mjs';

export function sampleRelease(name) {
  const files = ['campaign', 'sessions/manifest', 'npcs/manifest', 'characters/manifest'].map(
    (path) => {
      const data = Buffer.from(JSON.stringify(path === 'campaign' ? { name } : []));
      return {
        path: 'data/' + path + '.json',
        hash: digest(data),
        read: () => data,
        size: data.length,
      };
    },
  );
  return { files, hash: digest(JSON.stringify(files.map((file) => [file.path, file.hash]))) };
}
test('two Managers, revocation, stale writes, atomic publish and recovery', async (t) => {
  const id = 'campaign_example',
    a = 'person_first1',
    b = 'person_second';
  const host = openPublicationHost(':memory:');
  const grants = [];
  const server = publicationServer(host, () => grants).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.close();
    host.close();
  });
  const url = 'http://127.0.0.1:' + server.address().port;
  function bind(subject) {
    const { grant, token } = issueGrant(id, subject);
    grants.push(grant);
    return { url, campaignId: id, token };
  }
  const owner = bind(a),
    other = bind(b);
  const access = (user) => remoteAction(user);
  const act = (user, action, base, data = {}) =>
    remoteAction(user, action, { ...data, confirm: true }, base);
  const publish = (user, base, release) => act(user, 'publish', base, { release });
  const first = host.provision(id, a);
  await assert.rejects(access({ ...owner, campaignId: 'campaign_another' }), { status: 403 });
  await assert.rejects(publish(other, first, sampleRelease('other')), { status: 403 });
  await act(other, 'request');
  await act(owner, 'invite', first, { subjectId: b, role: 'gm' });
  await act(other, 'acceptInvite');
  const base = (await access(other)).revision;
  const next = (await publish(owner, base, sampleRelease('one'))).revision;
  await assert.rejects(publish(other, base, sampleRelease('two')), { status: 412 });
  const bad = sampleRelease('two');
  bad.files[1].path = 'data/../another.json';
  await assert.rejects(publish(owner, next, bad), { status: 400 });
  const broken = sampleRelease('three');
  broken.files.at(-1).size++;
  await assert.rejects(publish(owner, next, broken), { status: 400 });
  const live = url + '/v1/' + id + '/live/data/campaign.json';
  assert.deepEqual(await (await fetch(live)).json(), { name: 'one' });
  const unpublished = await act(other, 'unpublish', next);
  assert.equal((await fetch(live)).status, 404);
  const restored = await act(owner, 'restore', unpublished.revision, { revision: next });
  const transfer = await act(owner, 'transfer', restored.revision, { subjectId: b });
  await act(other, 'acceptTransfer', transfer.revision);
  const state = await access(other);
  assert.equal(state.mode, 'owner');
  await assert.rejects(act(owner, 'delete', state.revision), { status: 403 });
  await act(other, 'revoke', state.revision, { subjectId: a });
  await assert.rejects(publish(owner, next, sampleRelease('again')), { status: 403 });
  grants.shift();
  await assert.rejects(access(owner), { status: 401 });
  const journal = await remoteAction(other, 'audit');
  assert.ok(journal.some((row) => row.status === 412));
  assert.ok(!JSON.stringify(journal).includes(owner.token));
});

test('Companion and Manager share one registry across campaigns, revocation and withdrawal', async (t) => {
  const db = openPublicationHost(':memory:');
  const person = 'person_author',
    second = 'person_second';
  const a = 'campaign_north1',
    b = 'campaign_south1';
  const first = db.provision(a, person, sampleRelease('North'));
  const start = db.provision(b, second, sampleRelease('South'));
  const session = issueGrant(a, person);
  const owner = issueGrant(b, second).grant;
  const reader = issueGrant(b, person).grant;
  db.apply(b, owner, 'invite', { role: 'player', subjectId: person, confirm: true }, start);
  const { revision } = db.apply(b, reader, 'acceptInvite', { confirm: true });
  const config = {
    routes: {
      north: { campaignId: a, managePath: '/manager/north' },
      south: { campaignId: b, managePath: '/manager/south' },
    },
    sessions: [session.grant],
  };
  const server = publicationServer(
    db,
    () => [owner, reader],
    () => config,
  ).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.close();
    db.close();
  });
  const read = (slug, token = session.token) =>
    fetch('http://127.0.0.1:' + server.address().port + '/api/campaign-entry/' + slug, {
      headers: { cookie: '__Host-qk-entry=' + token, 'X-Subject': second },
    });
  const entry = await read('north');
  assert.match(entry.headers.get('cache-control'), /no-store/);
  assert.deepEqual(await entry.json(), {
    campaignId: 'north',
    mode: 'owner',
    managePath: '/manager/north',
  });
  assert.deepEqual(await (await read('south')).json(), { campaignId: 'south', mode: 'player' });
  assert.equal((await (await read('north', '')).json()).mode, 'anonymous');
  assert.equal((await read('unknown')).status, 404);
  db.apply(b, owner, 'revoke', { confirm: true, subjectId: person }, revision);
  assert.equal((await (await read('south')).json()).mode, 'inactive');
  config.sessions = [];
  assert.equal((await (await read('north')).json()).mode, 'anonymous');
  db.apply(a, session.grant, 'unpublish', { confirm: true }, first);
  assert.equal((await read('north')).status, 404);
});
