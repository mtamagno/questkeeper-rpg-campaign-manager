import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { prepSources, sessionPrep } from '../session-prep.mjs';
const input = { action: 'load', number: 3, audience: 'party', language: 'fr' };
function fixture() {
  const update = {
    id: 'a',
    sessionId: 's2',
    recordedAt: '2026-01-01',
    state: 'active',
    progress: 'Arrivée',
    nextObjective: 'Le pont',
  };
  const quest = {
    id: 'promise',
    audience: 'party',
    title: 'Le port',
    updates: [update],
    commitment: { type: 'promise' },
  };
  return {
    manifestEntry: { id: 'river', defaultLanguage: 'fr', languages: ['fr'] },
    sessions: [
      {
        id: 's2',
        sessionNumber: 2,
        location: { fr: 'Le quai' },
        keyEvents: [
          { description: 'Le bateau est là' },
          { description: 'hidden-event', hidden: true },
        ],
      },
    ],
    quests: [
      quest,
      { ...quest, id: 'sealed', title: 'gm-only', audience: 'gm' },
      { ...quest, title: 'never', audience: 'owners' },
    ],
    characters: [],
    maps: [],
    npcs: [],
    npcRelationships: [],
    partyRelationships: [],
  };
}
test('evidence stays scoped, points to records and flags contradictory states', () => {
  const campaign = fixture();
  campaign.quests[0].updates.push({
    ...campaign.quests[0].updates[0],
    id: 'blocked',
    visibility: 'gm',
    recordedAt: '2026-01-03',
    nextObjective: 'gm-only',
  });
  const sources = prepSources(campaign, input);
  assert.equal(sources[0].quote, 'Le quai');
  assert.equal(sources[2].kind, 'promise');
  assert.doesNotMatch(JSON.stringify(sources), /gm-only|never|hidden-event/);
  assert.match(JSON.stringify(prepSources(campaign, { ...input, audience: 'gm' })), /gm-only/);
  campaign.quests[0].updates.push({ ...campaign.quests[0].updates[0], id: 'b', state: 'failed' });
  assert.equal(prepSources(campaign, input).filter((s) => s.kind === 'warning').length, 2);
  assert.throws(() => prepSources(campaign, { ...input, number: 2 }));
  assert.deepEqual(prepSources({ ...campaign, sessions: [], quests: [] }, input), []);
});
test('private notes retain dismissals and isolate revisions, consent and provider failures', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'brief-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const bundle = fixture(),
    before = JSON.stringify(bundle);
  let calls = 0;
  const run = (args = {}, provider = 'openai') =>
    sessionPrep({
      bundle,
      root,
      input: { ...input, ...args },
      resolveEngine: () => ({ selection: { provider, model: 'fixture' } }),
      generate: async () => {
        calls++;
        if (calls === 2) throw Error('offline');
        return { value: { note: 'Et si le bateau partait ?' } };
      },
    });
  const first = await run();
  const request = { revision: null, version: first.version, source: first.sources[0].id };
  const preview = await run({ ...request, action: 'preview' });
  assert.ok(preview.remote);
  assert.doesNotMatch(preview.prompt, /gm-only|never|hidden-event/);
  await assert.rejects(
    run({ ...request, action: 'draft', remoteConsent: true, remotePreviewDigest: 'wrong' }),
  );
  assert.equal(calls, 0);
  const draft = await run({
    ...request,
    action: 'draft',
    remoteConsent: true,
    remotePreviewDigest: preview.digest,
  });
  const save = { ...request, action: 'save', notes: [{ ...draft, status: 'dismissed' }] };
  const { revision } = await run(save);
  await assert.rejects(run(save));
  await assert.rejects(run({ ...request, revision, action: 'draft' }, 'ollama'), /offline/);
  assert.equal((await run()).notes[0].status, 'dismissed');
  assert.equal((await run({ audience: 'gm' })).notes.length, 0);
  assert.equal(JSON.stringify(bundle), before);
  bundle.sessions[0].location.fr = 'Le phare';
  assert.equal((await run()).stale, 1);
  await assert.rejects(run({ ...save, revision }));
});
