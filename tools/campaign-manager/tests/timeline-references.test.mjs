import assert from 'node:assert/strict';
import test from 'node:test';
import { timelineReferences } from '../../../src/app/chronicle/utils/timeline-references.ts';

const localized = (value) => value?.es ?? '';
const local = (value) => ({ es: value });
const advance = { sessionId: 'earlier' };

test('timeline connects canonical destinations and keeps owner and GM objectives out', () => {
  const sources = {
    characters: [
      {
        id: 'mara',
        name: 'Mara',
        diary: [{ ...advance, relatedNpcIds: ['keeper', 'stranger'] }],
        privateProfile: { text: 'hidden-marker' },
      },
      { id: 'stranger', name: 'No wrong-kind references', diary: [] },
    ],
    npcs: [{ id: 'keeper', name: 'La guardiana' }],
    maps: [
      {
        id: 'gate',
        name: local('Puerta'),
        discoveries: [
          { ...advance, title: local('Campana') },
          { sessionId: 'later', title: local('Otro hallazgo') },
        ],
      },
    ],
    quests: [
      {
        id: 'public',
        title: local('Hilo abierto'),
        scope: 'party',
        audience: 'party',
        updates: [advance, advance],
      },
      {
        id: 'keeper-note',
        title: local('Objetivo compartido'),
        scope: 'character',
        audience: 'party',
        ownerCharacterIds: ['mara'],
        updates: [advance],
      },
      {
        id: 'no-owner',
        scope: 'character',
        audience: 'party',
        ownerCharacterIds: ['missing'],
        updates: [advance],
      },
      { id: 'private-marker', audience: 'owners', updates: [advance] },
      { id: 'gm-marker', audience: 'gm', updates: [advance] },
    ],
    relationships: [
      { sourceId: 'mara', targetId: 'keeper', sharedEvents: [advance], history: [advance] },
    ],
  };
  const links = timelineReferences('campaign', ['earlier'], sources, localized);
  const current = links.get('earlier');
  assert.deepEqual(
    current.map(({ kind }) => kind),
    ['character', 'npc', 'location', 'clue', 'relationship', 'quest', 'quest'],
  );
  assert.equal(links.has('later'), false);
  assert.equal(current.find(({ kind }) => kind === 'clue').fragment, 'discovery-0');
  assert.deepEqual(current.find(({ id }) => id === 'public').queryParams, { quest: 'public' });
  assert.equal(current.find(({ id }) => id === 'keeper-note').fragment, 'personal-quests');
  assert.match(JSON.stringify(current), /La guardiana/);
  assert.doesNotMatch(
    JSON.stringify(current),
    /hidden-marker|private-marker|gm-marker|no-owner|wrong-kind/,
  );
});
