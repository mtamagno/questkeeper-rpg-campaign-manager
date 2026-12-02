import assert from 'node:assert/strict';
import test from 'node:test';
import { groupNpcsForBrowsing, npcBrowseArea } from '../../../src/app/guild/models/npc.model.ts';

test('areas place known identities first and retain legacy named NPCs', () => {
  const grouped = groupNpcsForBrowsing(
    [
      { id: 'm', name: 'Miliziano', area: 'Vallaki', isNamed: false },
      { id: 'i', name: 'Ismark', area: 'Barovia' },
      { id: 'd', name: 'Danica', area: 'Vallaki', isNamed: true },
      { id: 'b', name: 'Blinsky', area: 'Vallaki', isMinor: true },
    ],
    'it',
  );
  assert.deepEqual(
    grouped.map(({ area }) => area),
    ['Barovia', 'Vallaki'],
  );
  assert.deepEqual(
    grouped[0].sections.map(({ key }) => key),
    ['named'],
  );
  assert.deepEqual(
    grouped[1].sections.map(({ key, npcs }) => [key, npcs.map(({ id }) => id)]),
    [
      ['named', ['b', 'd']],
      ['unnamed', ['m']],
    ],
  );
});

test('the authored area takes priority over the narrower localized profile location', () => {
  const npc = { profile: { location: { it: 'Porta di Vallaki' } } };
  assert.equal(
    npcBrowseArea({ ...npc, category: 'Vallaki' }, () => 'Porta di Vallaki', 'Altro'),
    'Vallaki',
  );
  assert.equal(
    npcBrowseArea({ ...npc, category: ' ' }, (value) => value.it, 'Altro'),
    'Porta di Vallaki',
  );
  assert.equal(
    npcBrowseArea(npc, () => '', 'Altro'),
    'Altro',
  );
});
