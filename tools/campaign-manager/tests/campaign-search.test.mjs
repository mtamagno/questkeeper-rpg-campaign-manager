import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildCampaignQuestSearch,
  buildCampaignSearch,
  exploreCampaign,
  questNavigation,
  searchCampaign,
} from '../../../src/app/guild/utils/campaignSearch.ts';

const text = (value) => ({ fr: value });
const localized = (value) => value?.fr ?? '';
const session = {
  id: 'evening',
  date: '2026-12-01',
  title: text('À la porte'),
  keyEvents: [{ description: text('Un ruban rouge a été retrouvé.') }],
  prose: text(
    '<p>Plus loin dans la vieille ville, la caravane attendait près du pont.</p><script>hidden-script</script>',
  ),
};
const map = {
  id: 'garden',
  name: text('Jardin des Brumes'),
  region: text('Nord'),
  description: text('Un chemin connu.'),
  discoveries: [{ title: text('Ruban rouge'), description: text('Un indice sous le banc.') }],
};
const quest = {
  id: 'quest',
  scope: 'party',
  audience: 'party',
  title: text('Retrouver la clef'),
  related: [{ id: 'garden', kind: 'location' }],
  updates: [],
};
const source = {
  sessions: [session],
  maps: [map],
  npcs: [],
  characters: [
    {
      id: 'aria',
      name: 'Aria',
      publicProfile: { knownHistory: text('Étudie les cartes.') },
      privateProfile: { secretBackstory: text('never-index-personal-secret') },
    },
  ],
  quests: [
    quest,
    { ...quest, id: 'secret', audience: 'owners', title: text('never-index-owner-quest') },
    { ...quest, id: 'gm', audience: 'gm', title: text('never-index-gm-quest') },
  ],
};

test('campaign search ranks public titles and matches localized text across fields', () => {
  const index = buildCampaignSearch('fixture', source, localized);
  const hits = searchCampaign(index, 'rübAn — rOuge');
  assert.deepEqual(
    hits.map(({ group }) => group),
    ['clue', 'session'],
  );
  assert.deepEqual(hits[0].route, ['/', 'fixture', 'maps', 'garden']);
  assert.equal(hits[0].fragment, 'discovery-0');
  assert.match(searchCampaign(index, 'caravane pont')[0].snippet, /caravane/);
  assert.deepEqual(
    searchCampaign(index, 'aria etudie').map(({ id }) => id),
    ['character:aria'],
  );
  assert.ok(searchCampaign(index, 'clef brumes').some(({ id }) => id === 'quest:quest'));
  assert.deepEqual(searchCampaign(index, '— —'), []);
});

test('campaign search never indexes protected profiles, owner quests or GM quests', () => {
  const index = buildCampaignSearch('fixture', source, localized);
  for (const sentinel of [
    'never-index-personal-secret',
    'never-index-owner-quest',
    'never-index-gm-quest',
    'hidden-script',
  ]) {
    assert.deepEqual(searchCampaign(index, sentinel), []);
    assert.ok(!JSON.stringify(index).includes(sentinel));
  }
  assert.deepEqual(
    searchCampaign(
      buildCampaignSearch(
        'other',
        {
          sessions: [],
          maps: [],
          npcs: [],
          quests: [],
          characters: [],
        },
        localized,
      ),
      'ruban',
    ),
    [],
  );
});

test('quest-only navigation returns stable permitted IDs and known references', () => {
  const personal = {
    ...quest,
    id: 'public-quest',
    scope: 'character',
    ownerCharacterIds: ['aria'],
  };
  const brokenPrivate = {
    ...quest,
    id: 'protected-quest',
    audience: 'owners',
    title: text('Protected secret'),
    related: [{ id: 'never-resolved', kind: 'location' }],
  };
  const navigation = buildCampaignQuestSearch(
    'fixture',
    {
      ...source,
      quests: [...source.quests, personal, brokenPrivate],
    },
    localized,
  );
  const hits = searchCampaign(navigation, 'brumes clef');
  assert.equal(hits.length, 2);
  assert.ok(hits.every(({ questId }) => ['quest', 'public-quest'].includes(questId)));
  assert.equal(hits.find(({ questId }) => questId === 'public-quest').fragment, 'personal-quests');
  assert.ok(
    questNavigation(navigation, 'brumes clef', 'Quests').some(
      ({ url }) => url === '/fixture/party/aria?quest=public-quest#personal-quests',
    ),
  );
  assert.deepEqual(searchCampaign(navigation, 'Protected secret'), []);
  assert.deepEqual(searchCampaign(navigation, 'never-resolved'), []);
});

test('world explorer keeps public routes, clue anchors and quest selection without prose', () => {
  const directory = exploreCampaign(buildCampaignSearch('fixture', source, localized));
  assert.equal(directory.find((i) => i.group === 'clue').fragment, 'discovery-0');
  assert.deepEqual(
    directory.filter((i) => i.group === 'quest').map((i) => i.questId),
    ['quest'],
  );
  assert.ok(
    directory.every((i) => i.route[1] === 'fixture' && i.fields.length === 0 && !i.snippet),
  );
  assert.doesNotMatch(JSON.stringify(directory), /never-index|hidden-script|caravane/);
  assert.deepEqual(exploreCampaign([]), []);
});
