import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';

import { validateQuestCollection } from '../tools/campaign-manager/quest-contract.mjs';
import { catchUpPartyQuests, gameNightCharacterQuests } from '../src/app/guild/models/quest.model.ts';
import { projectQuest, questFacetValues, questUpdateReferences } from '../src/app/guild/models/quest.model.ts';
import { buildCampaignQuestSearch, questNavigation, searchCampaign } from '../src/app/guild/utils/campaignSearch.ts';

const recapCase = (id, { scope = 'party', audience = 'party', importance = 'standard', state = 'active', recordedAt = '2026-11-26' } = {}) => ({
  id, scope, audience, importance, updates: [{ id: 'latest', state, recordedAt }],
});
const personal = recapCase('personal-secret', { scope: 'character', audience: 'owners', importance: 'critical' });
const tableQuests = [
  personal,
  recapCase('gm-secret', { audience: 'gm', importance: 'critical' }),
  recapCase('personal-public', { scope: 'character', importance: 'critical' }),
  recapCase('unconfirmed', { state: 'rumour', importance: 'critical' }),
  recapCase('archived', { state: 'completed', importance: 'critical' }),
  recapCase('minor', { importance: 'minor' }),
  recapCase('refresh', { recordedAt: '2026-11-29' }),
  recapCase('critical', { importance: 'critical' }),
  recapCase('major', { importance: 'major' }),
  recapCase('legacy'),
];
assert.deepEqual(catchUpPartyQuests([]), []);
assert.deepEqual(catchUpPartyQuests(tableQuests).map(({ quest }) => quest.id), [
  'critical', 'major', 'refresh',
]);

const characterQuest = (id, owner, audience = 'party', state = 'active') => ({
  ...recapCase(id, { scope: 'character', audience, state }),
  ownerCharacterIds: [owner],
});
const characterQuests = [
  characterQuest('first', 'bard'),
  characterQuest('another-owner', 'cleric'),
  characterQuest('personal-secret', 'bard', 'owners'),
  characterQuest('gm-secret', 'bard', 'gm'),
  characterQuest('finished', 'bard', 'party', 'completed'),
];
assert.deepEqual(gameNightCharacterQuests(characterQuests, undefined), []);
assert.deepEqual(gameNightCharacterQuests(characterQuests, 'bard').map(({ quest }) => quest.id), ['first']);
assert.deepEqual(gameNightCharacterQuests(characterQuests, 'missing'), []);

const largePublicQuests = Array.from({ length: 1_000 }, (_, i) =>
  recapCase('objective-' + String(i).padStart(4, '0'), {
    importance: i >= 998 ? 'critical' : 'minor',
  }),
);
assert.deepEqual(
  catchUpPartyQuests([...largePublicQuests, ...characterQuests]).map(({ quest }) => quest.id),
  ['objective-0998', 'objective-0999', 'objective-0000'],
);

const questIndex = buildCampaignQuestSearch('demo', {
  sessions: [],
  characters: [{ id: 'bard', name: 'Cantastorie' }],
  npcs: [{ id: 'herbalist', name: 'Erborista' }],
  maps: [{ id: 'orchard', name: { it: 'Frutteto' } }],
  quests: [
    { ...recapCase('orchard-party'), title: { it: 'Promessa tra gli alberi' },
      related: [{ kind: 'npc', id: 'herbalist' }, { kind: 'location', id: 'orchard' }] },
    { ...characterQuest('owner-public', 'bard'), title: { it: 'Strumento perduto' },
      related: [{ kind: 'location', id: 'missing-place' }] },
    { ...characterQuest('never-public', 'bard', 'owners'), title: { it: 'Segreto' } },
    { ...recapCase('gm-never-public', { audience: 'gm' }), title: { it: 'Segreto' } },
  ],
}, (value) => value?.it ?? '');
assert.deepEqual(searchCampaign(questIndex, 'segreto'), []);
assert.deepEqual(searchCampaign(questIndex, 'erborista frutteto').map(({ questId }) => questId), ['orchard-party']);
assert.equal(questNavigation(questIndex, 'promessa', 'Quest')[0].url, '/demo/campaign/quests?quest=orchard-party');
assert.equal(questNavigation(questIndex, 'cantastorie', 'Quest')[0].url, '/demo/party/bard?quest=owner-public#personal-quests');

const historyEntry = { id: 'later', recordedAt: '2026-12-01', state: 'paused', sessionId: 'session-later',
  evidence: [{ kind: 'npc', id: 'keeper' }, { kind: 'session', id: 'session-later' }] };
const historyQuest = { ...recapCase('history-facets'), kind: 'mystery',
  ownerCharacterIds: ['aria'], related: [{ kind: 'location', id: 'mill' }],
  updates: [{ id: 'earlier', recordedAt: '2026-11-30', state: 'active', sessionId: 'session-earlier' }, historyEntry] };
assert.deepEqual(questUpdateReferences(historyEntry).map(({ id }) => id), ['session-later', 'keeper']);
assert.deepEqual(questFacetValues(projectQuest(historyQuest)), {
  state: ['paused'], importance: ['standard'], kind: ['mystery'],
  session: ['session-earlier', 'session-later'], person: ['character:aria', 'npc:keeper'], location: ['mill'],
});

async function json(path, fallback) {
  try { return JSON.parse(await readFile(path, 'utf8')); }
  catch (error) { if (error.code === 'ENOENT' && fallback !== undefined) return fallback; throw error; }
}

const root = join(process.cwd(), 'src', 'campaigns');
const campaigns = await json(join(root, 'campaigns.json'), []);
let count = 0;
for (const campaign of campaigns) {
  const data = join(root, campaign.id, 'data');
  const loadManifest = async (name) => {
    const folder = join(data, name);
    const files = await json(join(folder, 'manifest.json'), []);
    return Promise.all(files.map((file) => json(join(folder, file))));
  };
  const bundle = {
    manifestEntry: campaign,
    characters: await loadManifest('characters'),
    npcs: await loadManifest('npcs'),
    sessions: await loadManifest('sessions'),
    maps: await json(join(data, 'maps.json'), []),
  };
  const quests = await loadManifest('quests');
  validateQuestCollection(quests, bundle);
  if (quests.length > 0) {
    await stat(join(root, campaign.id, 'images', 'quests', 'quest-log-empty-party.png'));
  }
  for (const quest of quests) {
    for (const update of quest.updates ?? []) {
      if (update.image?.url) await stat(join(root, campaign.id, update.image.url));
    }
  }
  count += quests.length;
}

const readerRoot = join(process.cwd(), 'src', 'app');
const questListMarkup = await readFile(
  join(readerRoot, 'guild', 'components', 'quest-list', 'quest-list.component.html'),
  'utf8',
);
const questListStyles = await readFile(
  join(readerRoot, 'guild', 'components', 'quest-list', 'quest-list.component.scss'),
  'utf8',
);
const questLogMarkup = await readFile(
  join(readerRoot, 'chronicle', 'pages', 'quest-log', 'quest-log.component.html'),
  'utf8',
);
const uiCatalog = JSON.parse(
  await readFile(join(readerRoot, 'guild', 'i18n', 'ui.json'), 'utf8'),
);

for (const selector of [
  'quest-launcher__open',
  'quest-reader__sidebar',
  'quest-reader__detail',
  'quest-reader__empty-selection',
  'quest-detail__objective',
  'quest-history__marker',
]) {
  if (!questListMarkup.includes(selector)) {
    throw new Error(`Quest reader is missing the ${selector} hierarchy.`);
  }
}
if (!questListMarkup.includes('aria-modal="true"')) {
  throw new Error('Quest reader must open as a modal workspace.');
}
if (!questListMarkup.includes('visibleProjections()')) {
  throw new Error('Quest reader is missing its title-only filtered sidebar.');
}
assert.match(questListMarkup, /references = updateReferences\(update\)/);
assert.match(questListMarkup, /@else\s*\{\s*<small>\{\{ uiText.text\('questLog.unsourcedUpdate'\)/);
for (const locale of Object.values(uiCatalog.locales)) {
  if (!locale.texts.commandBar.routeLabels.quests) {
    throw new Error(`Quest Log breadcrumb is missing for ${locale.label}.`);
  }
  assert.ok(locale.texts.questLog.unsourcedUpdate, `Unsourced update label missing for ${locale.label}.`);
}
if (/var\(--color-/.test(questListStyles)) {
  throw new Error('Quest reader uses undefined legacy color tokens.');
}
for (const token of [
  '--qk-color-surface',
  '--qk-color-surface-raised',
  '--qk-color-border-strong',
]) {
  if (!questListStyles.includes(token)) {
    throw new Error(`Quest reader is missing semantic token ${token}.`);
  }
}
console.log(`Quest contract verified across ${campaigns.length} campaign(s) and ${count} quest(s).`);



const offlineMarkup = await readFile(
  join(readerRoot,'guild','pages','offline-pack','offline-pack.component.html'), 'utf8',
);
const offlineCode = await readFile(
  join(readerRoot,'guild','pages','offline-pack','offline-pack.component.ts'), 'utf8',
);
const offlineService = await readFile(
  join(readerRoot,'guild','services','offlinePack.service.ts'), 'utf8',
);
assert.match(offlineMarkup, /printObjectives\(questObjectivesPanel\)/);
assert.match(offlineCode, /catchUpPartyQuests\(/);
assert.match(offlineService, /quest\.scope === 'party' && quest\.audience === 'party'/);
