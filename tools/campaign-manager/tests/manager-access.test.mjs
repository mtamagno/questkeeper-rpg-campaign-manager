import test from 'node:test';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { openPublicationHost } from '../publication-authority.mjs';
import { publicationServer, issueGrant } from '../publication-server.mjs';
import { bindings, campaignGate, withAccess, sharingAction } from '../manager-access.mjs';

test('local, owned, editor and player campaigns coexist and fail closed on revocation', async (t) => {
  const db = openPublicationHost(':memory:');
  const grants = [];
  const server = publicationServer(db, () => grants).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.close();
    db.close();
  });
  const map = new Map();
  const person = 'person_operator';
  for (const role of ['owner', 'editor', 'player']) {
    const campaignId = 'campaign_fixture_' + role;
    const { token, grant } = issueGrant(campaignId, person);
    const owner = role === 'owner' ? person : 'person_another';
    const base = db.provision(campaignId, owner);
    if (owner !== person) {
      db.apply(
        campaignId,
        issueGrant(campaignId, owner).grant,
        'invite',
        { confirm: true, subjectId: person, role },
        base,
      );
      db.apply(campaignId, grant, 'acceptInvite', { confirm: true });
    }
    grants.push(grant);
    map.set(role, { token, campaignId, url: 'http://127.0.0.1:' + server.address().port });
  }
  const state = await withAccess(
    { campaigns: ['local', ...map.keys()].map((id) => ({ id })) },
    map,
  );
  assert.deepEqual(
    state.campaigns.map((c) => c.access?.mode),
    [undefined, 'owner', 'editor', 'player'],
  );
  assert.ok(!JSON.stringify(state).includes(map.get('owner').token));
  for (const role of ['local', 'owner', 'editor'])
    await campaignGate(map, role, 'PUT', ['characters']);
  for (const path of [['ai', 'process-notes'], ['quests'], ['images'], ['export'], []])
    await assert.rejects(campaignGate(map, 'player', 'POST', path), { status: 403 });
  await assert.rejects(sharingAction(map.get('editor'), { action: 'publish', confirm: true }), {
    status: 403,
  });
  await assert.rejects(campaignGate(map, 'owner', 'DELETE', []), { status: 403 });
  await assert.rejects(campaignGate(map, 'editor', 'POST', ['preparation']), { status: 403 });
  await campaignGate(map, 'owner', 'POST', ['preparation']);
  const root = await mkdtemp(join(tmpdir(), 'qk-review-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  for (const name of ['characters', 'npcs', 'sessions']) {
    const dir = join(root, 'data', name);
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, 'manifest.json'), '[]');
  }
  const main = join(root, 'data', 'campaign.json');
  await writeFile(main, JSON.stringify({ name: 'Demo' }));
  const owner = map.get('owner'),
    base = state.campaigns[1].access.revision;
  const { hash } = await sharingAction(owner, { action: 'review', base }, root);
  const publish = () =>
    sharingAction(owner, { action: 'publish', base, hash, confirm: true }, root);
  await writeFile(main, JSON.stringify({ name: 'Changed' }));
  await assert.rejects(publish(), { status: 412 });
  await writeFile(main, JSON.stringify({ name: 'Demo' }));
  const published = await publish();
  assert.ok(published.revision !== base);
  await assert.rejects(publish(), { status: 412 });
  grants.length = 0;
  await assert.rejects(campaignGate(map, 'editor', 'PUT', ['sessions']), { status: 403 });
  await assert.rejects(bindings('missing-grant-file'), { status: 403 });
});
