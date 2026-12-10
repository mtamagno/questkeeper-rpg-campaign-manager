import test from 'node:test';
import assert from 'node:assert/strict';
import { validateQuest } from '../quest-contract.mjs';
import { readPersonalQuestCopy } from '../../../src/app/guild/models/personal-quest-copy.model.ts';
const person = { kind: 'character', id: 'arden' };
const base = {
  schemaVersion: 1,
  id: 'vow',
  scope: 'character',
  title: { fr: 'Serment' },
  summary: { fr: 'Veiller' },
  ownerCharacterIds: ['arden'],
  importance: 'minor',
  audience: 'owners',
  updates: [
    {
      id: 'one',
      recordedAt: '2026-12-10',
      state: 'active',
      progress: { fr: 'Veille' },
      nextObjective: { fr: 'Attendre' },
    },
  ],
};
const records = {
  characters: [person],
  sessions: [{ id: 'night' }],
  manifestEntry: { defaultLanguage: 'fr' },
};
test('commitments link known people and consequences to evidence; old and private records round-trip', () => {
  const validate = (q) => validateQuest(q, records);
  assert.doesNotThrow(() => validate(base));
  for (const type of ['promise', 'obligation']) {
    const q = {
      ...base,
      commitment: { type, responsible: [person] },
      updates: [
        { ...base.updates[0], sessionId: 'night', consequence: { fr: 'Le feu reste allumé' } },
      ],
    };
    validate(q);
    const read = (quest) =>
      readPersonalQuestCopy(
        {
          schema: 'questkeeper-owner-quests',
          version: 1,
          campaignId: 'demo',
          ownerId: 'arden',
          quests: [quest],
        },
        'demo',
        'arden',
      );
    assert.deepEqual(read(q), [q]);
    assert.throws(() => read({ ...q, commitment: { type, responsible: 'arden' } }));
    assert.throws(() =>
      validate({ ...q, commitment: { type, owedTo: [{ kind: 'npc', id: 'unknown' }] } }),
    );
    assert.throws(() => validate({ ...q, updates: [{ ...q.updates[0], sessionId: undefined }] }));
  }
});
