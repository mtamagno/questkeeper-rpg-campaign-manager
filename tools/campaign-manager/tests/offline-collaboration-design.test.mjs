import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createCampaignAuthority,
  grantCampaignMembership,
  revokeCampaignMembership,
  campaignCapabilityDecision,
} from '../campaign-authority.mjs';

// Executable design fixture for the optional service. Production persistence needs an atomic
// conditional transaction over the grant, revision, receipt and write in the same scope.
test('offline drafts retain their base revision and leaving the service restores portable content', () => {
  const owner = 'person_alex-000001',
    editor = 'person_blair-00001';
  let registry = createCampaignAuthority({
    campaignId: 'campaign_design-000001',
    ownerSubjectId: owner,
  });
  registry = grantCampaignMembership(registry, {
    actorSubjectId: owner,
    subjectId: editor,
    role: 'editor',
  });
  const document = { revision: 1, content: { note: 'Lantern', media: ['lamp.webp'] } };
  const accepted = new Map();
  function reconnect(subjectId, draft) {
    if (!campaignCapabilityDecision(registry, { subjectId, capability: 'editContent' }).allowed)
      return 'revoked';
    const key = subjectId + '/' + draft.id;
    if (accepted.has(key))
      return accepted.get(key) === JSON.stringify(draft) ? 'acknowledged' : 'conflict';
    if (draft.base !== document.revision) return 'conflict';
    document.content.note = draft.text;
    document.revision++;
    accepted.set(key, JSON.stringify(draft));
    return 'applied';
  }
  const left = { id: 'a', base: 1, text: 'At the gate' },
    right = { id: 'b', base: 1, text: 'At the bridge' };
  assert.equal(reconnect(owner, left), 'applied');
  assert.equal(reconnect(owner, left), 'acknowledged');
  assert.equal(reconnect(owner, { ...left, text: 'Other' }), 'conflict');
  assert.equal(reconnect(editor, right), 'conflict');
  assert.equal(right.text, 'At the bridge');
  assert.equal(reconnect(editor, { ...right, base: 2 }), 'applied');
  registry = revokeCampaignMembership(registry, { actorSubjectId: owner, subjectId: editor });
  assert.equal(reconnect(editor, { ...right, base: 2 }), 'revoked');
  const media = { 'lamp.webp': Buffer.from('original fixture').toString('base64') };
  const restored = JSON.parse(JSON.stringify({ version: 1, content: document.content, media }));
  assert.equal(restored.content.note, 'At the bridge');
  assert.equal(
    Buffer.from(restored.media[restored.content.media[0]], 'base64').toString(),
    'original fixture',
  );
  assert(!JSON.stringify(restored).includes(owner));
});
