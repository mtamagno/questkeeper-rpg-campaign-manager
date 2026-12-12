import test from 'node:test';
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
  grants.length = 0;
  await assert.rejects(campaignGate(map, 'editor', 'PUT', ['sessions']), { status: 403 });
  await assert.rejects(bindings('missing-grant-file'), { status: 403 });
});
