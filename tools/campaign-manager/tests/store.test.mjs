import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import test from 'node:test';

import { normalizeCampaignLanguages, normalizeLanguageTag } from '../language-catalog.mjs';
import { CURATED_PALETTE_ROLES } from '../campaign-palettes.mjs';

import {
  applyQuestProposal,
  createCampaign,
  deleteCampaign,
  deleteEntity,
  exportCampaign,
  exportOwnerQuests,
  getCampaign,
  getState,
  importCampaign,
  migrateCampaignLocaleRegistry,
  previewCampaignLocaleMigration,
  saveEntity,
  saveRelationshipSet,
  updateCampaign,
} from '../store.mjs';

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'campaign-companion-manager-'));
  const campaigns = join(root, 'src', 'campaigns');
  await mkdir(campaigns, { recursive: true });
  await writeFile(join(campaigns, 'campaigns.json'), '[]\n', 'utf8');
  t.after(async () => {
    const rel = relative(tmpdir(), root);
    assert.match(rel, /^campaign-companion-manager-/);
    await rm(root, { recursive: true, force: true });
  });
  return root;
}

const campaignInput = {
  id: 'sentiero-delle-lanterne',
  name: { it: 'Il Sentiero delle Lanterne', en: 'The Lantern Road' },
  description: { it: 'Una prova.', en: 'A test.' },
  dungeonMaster: 'Mara',
  partyName: 'Le Lucciole',
  edition: 'Open fantasy rules',
  startDate: '2026-10-14',
};

test('GM dossier text stays outside the normal campaign read and export', async (t) => {
  const root = await fixture(t);
  await createCampaign(root, campaignInput);
  const { saveNpcTruth } = await import('../npc-truth.mjs');
  await saveNpcTruth(join(root, '.campaign-manager'), campaignInput.id, 'original-guide', {
    revision: null,
    text: 'LOCAL_ONLY_FIXTURE',
  });
  for (const data of [
    await getCampaign(root, campaignInput.id),
    await exportCampaign(root, campaignInput.id),
  ]) {
    assert.ok(!JSON.stringify(data).includes('LOCAL_ONLY_FIXTURE'));
  }
});

test('creates a complete campaign and reports its counts', async (t) => {
  const root = await fixture(t);
  const campaign = await createCampaign(root, campaignInput);
  assert.equal(campaign.manifestEntry.id, campaignInput.id);
  assert.equal(campaign.manifestEntry.palette, 'heroic');
  assert.deepEqual(campaign.manifestEntry.localeRegistry, campaign.campaign.localeRegistry);
  assert.equal(campaign.manifestEntry.localeRegistry.version, 1);
  assert.deepEqual((await getState(root)).campaigns[0].counts, {
    characters: 0,
    npcs: 0,
    sessions: 0,
    maps: 0,
    quests: 0,
  });
});

test('quest proposals use the ordinary save path with durable deduplication and stale history checks', async (t) => {
  const root = await fixture(t);
  const {
    manifestEntry: { localeRegistry },
  } = await createCampaign(root, {
    ...campaignInput,
    languages: ['it', 'fr'],
    defaultLanguage: 'it',
  });
  const campaignId = campaignInput.id;
  const language = localeRegistry.defaultLocale;
  const proposal = {
    operation: 'create',
    questId: '',
    scope: 'party',
    ownerCharacterIds: [],
    state: 'active',
    evidence: 'Il gruppo promette di curare il frutteto.',
    references: [],
  };
  const reviewed = {
    proposal,
    language,
    edits: {
      title: 'Un frutteto da curare',
      summary: 'La promessa.',
      progress: 'Il gruppo accetta.',
      nextObjective: 'Visitare il frutteto.',
    },
    sessionDate: '2026-12-01',
  };
  const [first, repeated] = await Promise.all([
    applyQuestProposal(root, campaignId, reviewed),
    applyQuestProposal(root, campaignId, {
      ...reviewed,
      edits: { ...reviewed.edits, title: 'Frutteto e promesse' },
    }),
  ]);
  assert.equal(first.applied, true);
  assert.deepEqual(repeated, { applied: false, questId: first.questId });

  const campaign = await getCampaign(root, campaignId);
  const quest = campaign.quests[0];
  assert.equal(campaign.quests.length, 1);
  assert.deepEqual(Object.keys(quest.title), [language]);
  assert.ok(quest.reviewEvidenceIds.every((key) => /^[a-f0-9]{64}$/.test(key)));

  const close = {
    ...reviewed,
    proposal: {
      ...proposal,
      operation: 'close',
      questId: quest.id,
      state: 'completed',
      evidence: 'Il padrone del frutteto conferma che il lavoro è finito.',
      baseUpdateId: quest.updates[0].id,
      baseState: 'active',
    },
  };
  await assert.rejects(applyQuestProposal(root, campaignId, close), /explicitly support/);
  await assert.rejects(
    applyQuestProposal(root, campaignId, {
      ...close,
      proposal: { ...close.proposal, baseUpdateId: 'old' },
      edits: { ...close.edits, outcomeConfirmed: true },
    }),
    /history changed/,
  );
  assert.equal((await getCampaign(root, campaignId)).quests[0].updates.length, 1);
  const outcome = await applyQuestProposal(root, campaignId, {
    ...close,
    edits: { ...close.edits, outcomeConfirmed: true, progress: 'La promessa è stata mantenuta.' },
  });
  assert.equal(outcome.applied, true);
  const finalQuest = (await getCampaign(root, campaignId)).quests[0];
  assert.deepEqual(
    finalQuest.updates.map(({ state }) => state),
    ['active', 'completed'],
  );
  assert.ok(finalQuest.updates[1].recordedAt > finalQuest.updates[0].recordedAt);
});

test('round-trips party and personal quests through the portable bundle', async (t) => {
  const root = await fixture(t);
  await createCampaign(root, campaignInput);
  await saveEntity(root, campaignInput.id, 'characters', {
    id: 'aria',
    name: 'Aria',
    sheet: { level: 1 },
    publicProfile: {},
    privateProfile: {},
    diary: [],
    quotes: [],
    gallery: [],
  });
  const quest = {
    schemaVersion: 1,
    id: 'find-the-lantern',
    scope: 'character',
    ownerCharacterIds: ['aria'],
    audience: 'party',
    importance: 'major',
    kind: 'mystery',
    title: { en: 'Find the lantern', it: 'Trova la lanterna' },
    summary: { en: 'A light is missing.', it: 'Manca una luce.' },
    updates: [
      {
        id: 'heard-the-rumour',
        recordedAt: '2026-10-14',
        state: 'rumour',
        progress: { en: 'A clue surfaced.', it: 'È emerso un indizio.' },
        nextObjective: { en: 'Ask the keeper.', it: 'Chiedi al custode.' },
        image: {
          url: 'images/quests/lantern-rumour.webp',
          alt: { en: 'A lantern clue', it: 'Un indizio sulla lanterna' },
          caption: { en: 'The first trace.', it: 'La prima traccia.' },
        },
      },
    ],
  };
  await saveEntity(root, campaignInput.id, 'quests', quest);
  await assert.rejects(
    deleteEntity(root, campaignInput.id, 'characters', 'aria'),
    /quest "find-the-lantern" references it/,
  );
  const exported = await exportCampaign(root, campaignInput.id);
  assert.deepEqual(exported.quests, [quest]);
  exported.manifestEntry = { ...exported.manifestEntry, id: 'imported-lantern' };
  await importCampaign(root, exported);
  assert.deepEqual((await getCampaign(root, 'imported-lantern')).quests, [quest]);

  const protectedQuest = { ...quest, id: 'hidden-lantern', audience: 'owners' };
  await saveEntity(root, campaignInput.id, 'quests', protectedQuest);
  await saveEntity(root, campaignInput.id, 'quests', {
    ...quest,
    id: 'gm-lantern',
    audience: 'gm',
  });
  const copy = await exportOwnerQuests(root, campaignInput.id, 'aria');
  assert.equal(copy.ownerId, 'aria');
  assert.deepEqual(
    copy.quests.map(({ id }) => id),
    ['hidden-lantern'],
  );
  assert.equal(copy.quests[0].updates[0].image, undefined);
  await assert.rejects(
    exportOwnerQuests(root, campaignInput.id, 'unknown'),
    /existing quest owner/,
  );
  assert.equal(
    (await getCampaign(root, campaignInput.id)).quests.find(({ id }) => id === 'hidden-lantern')
      .updates[0].image.url,
    quest.updates[0].image.url,
  );
});

test('saves relationship collections and rejects ambiguous edges', async (t) => {
  const root = await fixture(t);
  await createCampaign(root, campaignInput);
  const relationships = [
    {
      sourceId: 'aria',
      targetId: 'mira',
      type: 'friendship',
      description: { en: 'Trusted companions.' },
      isBidirectional: true,
    },
  ];
  await saveRelationshipSet(root, campaignInput.id, 'partyRelationships', relationships);
  assert.deepEqual((await getCampaign(root, campaignInput.id)).partyRelationships, relationships);
  await assert.rejects(
    saveRelationshipSet(root, campaignInput.id, 'partyRelationships', [
      relationships[0],
      { ...relationships[0] },
    ]),
    /Duplicate relationship/,
  );
  await assert.rejects(
    saveRelationshipSet(root, campaignInput.id, 'npcRelationships', [
      { ...relationships[0], targetId: 'aria' },
    ]),
    /cannot point an entity to itself/,
  );
});

test('previews and applies a lossless, backed-up legacy locale migration', async (t) => {
  const root = await fixture(t);
  await createCampaign(root, {
    ...campaignInput,
    id: 'legacy-locales',
    languages: ['it', 'en'],
    defaultLanguage: 'it',
  });
  const manifestPath = join(root, 'src', 'campaigns', 'campaigns.json');
  const campaignPath = join(root, 'src', 'campaigns', 'legacy-locales', 'data', 'campaign.json');
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  const campaignData = JSON.parse(await readFile(campaignPath, 'utf8'));
  delete manifest[0].localeRegistry;
  delete campaignData.localeRegistry;
  campaignData.storySoFar = { it: 'Testo intatto.', en: 'Untouched prose.' };
  await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  await writeFile(campaignPath, `${JSON.stringify(campaignData, null, 2)}\n`, 'utf8');

  const preview = await previewCampaignLocaleMigration(root, 'legacy-locales');
  assert.equal(preview.required, true);
  assert.equal(preview.proseWillBeRewritten, false);
  assert.equal(preview.provisionalSource, true);

  const migrated = await migrateCampaignLocaleRegistry(root, 'legacy-locales', {
    revision: preview.revision,
    sourceLocale: 'it',
  });
  assert.equal(migrated.changed, true);
  assert.equal(migrated.campaign.localeContract.migration.required, false);
  assert.equal(migrated.campaign.campaign.storySoFar.it, 'Testo intatto.');
  assert.ok(migrated.backup.destination);
  const savedManifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  const savedCampaign = JSON.parse(await readFile(campaignPath, 'utf8'));
  assert.deepEqual(savedManifest[0].localeRegistry, savedCampaign.localeRegistry);
  assert.equal(savedCampaign.localeRegistry.sourceLocale, 'it');

  const repeated = await migrateCampaignLocaleRegistry(root, 'legacy-locales');
  assert.equal(repeated.changed, false);
});

test('rejects a stale locale migration preview before writing files', async (t) => {
  const root = await fixture(t);
  await createCampaign(root, { ...campaignInput, id: 'stale-locales' });
  const campaignPath = join(root, 'src', 'campaigns', 'stale-locales', 'data', 'campaign.json');
  const campaign = JSON.parse(await readFile(campaignPath, 'utf8'));
  delete campaign.localeRegistry;
  await writeFile(campaignPath, `${JSON.stringify(campaign, null, 2)}\n`, 'utf8');
  const preview = await previewCampaignLocaleMigration(root, 'stale-locales');
  campaign.partyName = 'Changed after preview';
  await writeFile(campaignPath, `${JSON.stringify(campaign, null, 2)}\n`, 'utf8');

  await assert.rejects(
    migrateCampaignLocaleRegistry(root, 'stale-locales', { revision: preview.revision }),
    /changed after the locale migration preview/,
  );
});

test('generates stable collision-safe campaign IDs from localized names', async (t) => {
  const root = await fixture(t);
  const first = await createCampaign(root, {
    ...campaignInput,
    id: undefined,
    languages: ['es'],
    defaultLanguage: 'es',
    name: { es: 'Crónicas del Mar' },
  });
  const duplicate = await createCampaign(root, {
    ...campaignInput,
    id: undefined,
    languages: ['es'],
    defaultLanguage: 'es',
    name: { es: 'Crónicas del Mar' },
  });
  const unicode = await createCampaign(root, {
    ...campaignInput,
    id: undefined,
    languages: ['ja'],
    defaultLanguage: 'ja',
    name: { ja: '海の年代記' },
  });

  assert.equal(first.manifestEntry.id, 'cronicas-del-mar');
  assert.equal(duplicate.manifestEntry.id, 'cronicas-del-mar-2');
  assert.match(unicode.manifestEntry.id, /^campaign-[a-z0-9]+$/);
});

test('normalizes known rulesets while preserving custom editions', async (t) => {
  const root = await fixture(t);
  const known = await createCampaign(root, {
    ...campaignInput,
    id: 'known-system',
    gameSystem: { id: 'dnd-2024', edition: 'duplicated text' },
  });
  const legacy = await createCampaign(root, {
    ...campaignInput,
    id: 'legacy-system',
    edition: 'D&D 5e 2014',
  });
  const custom = await createCampaign(root, {
    ...campaignInput,
    id: 'custom-system',
    gameSystem: { id: 'generic', edition: 'Moonlit d12' },
  });

  assert.equal(known.campaign.gameSystem.edition, '5E fantasy (2024)');
  assert.equal(known.campaign.edition, '5E fantasy (2024)');
  assert.equal(legacy.campaign.gameSystem.id, 'dnd-2014');
  assert.equal(legacy.campaign.edition, '5E fantasy (2014)');
  assert.equal(custom.campaign.gameSystem.id, 'generic');
  assert.equal(custom.campaign.edition, 'Moonlit d12');
});

test('stores curated and accessible custom campaign palettes', async (t) => {
  const root = await fixture(t);
  const campaign = await createCampaign(root, { ...campaignInput, palette: 'gothic' });
  assert.equal(campaign.manifestEntry.palette, 'gothic');

  const updated = await updateCampaign(root, campaignInput.id, { palette: 'neutral' });
  assert.equal(updated.manifestEntry.palette, 'neutral');

  const custom = await updateCampaign(root, campaignInput.id, {
    palette: 'custom',
    customPalette: {
      version: 1,
      name: 'Moonlit Archive',
      base: 'neutral',
      roles: CURATED_PALETTE_ROLES.neutral,
    },
  });
  assert.equal(custom.manifestEntry.palette, 'custom');
  assert.equal(custom.manifestEntry.customPalette.name, 'Moonlit Archive');

  await assert.rejects(
    updateCampaign(root, campaignInput.id, {
      palette: 'custom',
      customPalette: {
        roles: { ...CURATED_PALETTE_ROLES.neutral, text: '#101318' },
      },
    }),
    /contrast is unsafe/,
  );

  await assert.rejects(
    updateCampaign(root, campaignInput.id, { palette: 'neon' }),
    /heroic, gothic, neutral or custom/,
  );
});

test('preserves a stored invalid custom draft while safely editing unrelated fields', async (t) => {
  const root = await fixture(t);
  await createCampaign(root, campaignInput);
  const manifestPath = join(root, 'src', 'campaigns', 'campaigns.json');
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  manifest[0].palette = 'custom';
  manifest[0].customPalette = { version: 1, roles: { background: '#000000' } };
  await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

  const updated = await updateCampaign(root, campaignInput.id, {
    campaign: { partyName: 'Still editable' },
  });
  assert.deepEqual(updated.manifestEntry.customPalette, manifest[0].customPalette);
  assert.equal(updated.campaign.partyName, 'Still editable');
});

test('manages characters, sessions and maps without editing manifests', async (t) => {
  const root = await fixture(t);
  await createCampaign(root, campaignInput);
  await saveEntity(root, campaignInput.id, 'characters', {
    id: 'aria',
    name: 'Aria',
    heightCm: 168,
    profileImageUrl: 'images/characters/aria-profile.webp',
    portraitImageUrl: 'images/characters/aria-portrait.webp',
    publicProfile: { hobbies: { en: 'Restoring lanterns.' } },
  });
  await saveEntity(root, campaignInput.id, 'sessions', {
    id: 'sessione-uno',
    title: { it: 'Il ponte', en: 'The bridge' },
  });
  await saveEntity(root, campaignInput.id, 'maps', {
    id: 'valle',
    name: { it: 'La Valle', en: 'The Valley' },
  });

  let campaign = await getCampaign(root, campaignInput.id);
  assert.equal(campaign.characters[0].name, 'Aria');
  assert.equal(campaign.characters[0].heightCm, 168);
  assert.equal(campaign.characters[0].profileImageUrl, 'images/characters/aria-profile.webp');
  assert.equal(campaign.characters[0].portraitImageUrl, 'images/characters/aria-portrait.webp');
  assert.equal(campaign.characters[0].publicProfile.hobbies.en, 'Restoring lanterns.');
  assert.equal(campaign.sessions[0].title.it, 'Il ponte');
  assert.equal(campaign.maps[0].name.en, 'The Valley');

  await deleteEntity(root, campaignInput.id, 'characters', 'aria');
  campaign = await getCampaign(root, campaignInput.id);
  assert.equal(campaign.characters.length, 0);
  const trash = await readFile(
    join(root, 'src', 'campaigns', campaignInput.id, 'data', 'characters', 'manifest.json'),
    'utf8',
  );
  assert.deepEqual(JSON.parse(trash), []);
});

test('round-trips multilingual pronouns while legacy characters remain unchanged', async (t) => {
  const root = await fixture(t);
  await createCampaign(root, {
    ...campaignInput,
    id: 'localized-pronouns',
    languages: ['en', 'it', 'fr'],
    defaultLanguage: 'en',
  });
  await saveEntity(root, 'localized-pronouns', 'characters', {
    id: 'explicit',
    name: 'Explicit Source',
    pronouns: { en: 'they/them', it: 'loro', fr: 'iel' },
  });
  await saveEntity(root, 'localized-pronouns', 'characters', {
    id: 'legacy',
    name: 'Legacy Record',
    sex: { en: 'Woman', it: 'Donna' },
  });

  const campaign = await getCampaign(root, 'localized-pronouns');
  const explicit = campaign.characters.find((character) => character.id === 'explicit');
  const legacy = campaign.characters.find((character) => character.id === 'legacy');
  assert.deepEqual(explicit.pronouns, { en: 'they/them', it: 'loro', fr: 'iel' });
  assert.equal(Object.hasOwn(legacy, 'pronouns'), false);
  assert.deepEqual(legacy.sex, { en: 'Woman', it: 'Donna' });
});

test('enforces one campaign-wide ID namespace under concurrent saves', async (t) => {
  const root = await fixture(t);
  await createCampaign(root, campaignInput);
  await saveEntity(root, campaignInput.id, 'characters', { id: 'test', name: 'First hero' });

  await assert.rejects(
    saveEntity(root, campaignInput.id, 'characters', { id: 'test', name: 'Second hero' }),
    /already used by a player character/,
  );
  await assert.rejects(
    saveEntity(root, campaignInput.id, 'npcs', { id: 'test', name: 'Test NPC' }),
    /already used by a player character/,
  );
  await assert.rejects(
    saveEntity(root, campaignInput.id, 'sessions', { id: 'test', title: 'Test session' }),
    /already used by a player character/,
  );
  await assert.rejects(
    saveEntity(root, campaignInput.id, 'maps', { id: 'test', name: 'Test map' }),
    /already used by a player character/,
  );

  await saveEntity(
    root,
    campaignInput.id,
    'characters',
    { id: 'test', name: 'Edited hero' },
    'test',
  );
  assert.equal((await getCampaign(root, campaignInput.id)).characters[0].name, 'Edited hero');

  const results = await Promise.allSettled([
    saveEntity(root, campaignInput.id, 'npcs', { id: 'simultaneous', name: 'NPC' }),
    saveEntity(root, campaignInput.id, 'maps', { id: 'simultaneous', name: 'Map' }),
  ]);
  assert.equal(results.filter((result) => result.status === 'fulfilled').length, 1);
  assert.equal(results.filter((result) => result.status === 'rejected').length, 1);
});

test('generates stable campaign-wide IDs when authors leave identity automatic', async (t) => {
  const root = await fixture(t);
  await createCampaign(root, campaignInput);
  const first = await saveEntity(root, campaignInput.id, 'characters', {
    name: 'Éowyn, Figlia di Éomund!',
  });
  const second = await saveEntity(root, campaignInput.id, 'npcs', {
    name: 'Éowyn, Figlia di Éomund!',
  });
  const unnamed = await saveEntity(root, campaignInput.id, 'maps', { name: { en: '' } });
  assert.equal(first.id, 'eowyn-figlia-di-eomund');
  assert.equal(second.id, 'eowyn-figlia-di-eomund-2');
  assert.equal(unnamed.id, 'map');

  const renamed = await saveEntity(
    root,
    campaignInput.id,
    'characters',
    { ...first, name: 'The White Lady' },
    first.id,
  );
  assert.equal(renamed.id, first.id);
});

test('exports, imports and recoverably deletes a campaign', async (t) => {
  const source = await fixture(t);
  const target = await fixture(t);
  await createCampaign(source, campaignInput);
  await saveEntity(source, campaignInput.id, 'npcs', { id: 'olmo', name: 'Olmo' });
  const bundle = await exportCampaign(source, campaignInput.id);
  const imported = await importCampaign(target, bundle);
  assert.equal(imported.npcs[0].name, 'Olmo');

  await assert.rejects(deleteCampaign(target, campaignInput.id, 'sbagliato'));
  await deleteCampaign(target, campaignInput.id, campaignInput.id);
  assert.equal((await getState(target)).campaigns.length, 0);
});

test('round-trips configured custom locale values through export and import', async (t) => {
  const source = await fixture(t);
  const target = await fixture(t);
  await createCampaign(source, {
    ...campaignInput,
    id: 'regional-locale',
    localeRegistry: {
      version: 1,
      locales: [
        { tag: 'de-CH-1996', direction: 'ltr' },
        { tag: 'en-x-table', direction: 'auto', fallbacks: ['de-CH-1996'] },
      ],
      defaultLocale: 'de-CH-1996',
      sourceLocale: 'de-CH-1996',
    },
    name: { 'de-CH-1996': 'Chronik', 'en-x-table': 'Table chronicle' },
    description: { 'de-CH-1996': 'Bewahrt.', 'en-x-table': 'Preserved.' },
  });
  const imported = await importCampaign(target, await exportCampaign(source, 'regional-locale'));
  assert.equal(imported.manifestEntry.name['en-x-table'], 'Table chronicle');
  assert.deepEqual(imported.manifestEntry.localeRegistry.locales, [
    { tag: 'de-CH-1996', direction: 'ltr' },
    { tag: 'en-x-table', direction: 'auto', fallbacks: ['de-CH-1996'] },
  ]);
});

test('rejects a colliding import before creating partial campaign files', async (t) => {
  const source = await fixture(t);
  const target = await fixture(t);
  await createCampaign(source, campaignInput);
  const bundle = await exportCampaign(source, campaignInput.id);
  bundle.characters = [{ id: 'shared', name: 'Hero' }];
  bundle.npcs = [{ id: 'shared', name: 'NPC' }];

  await assert.rejects(importCampaign(target, bundle), /unique across characters, NPCs/);
  assert.deepEqual((await getState(target)).campaigns, []);
});

test('supports arbitrary BCP-47 campaign languages and regional codes', async (t) => {
  const root = await fixture(t);
  const campaign = await createCampaign(root, {
    ...campaignInput,
    id: 'cronicas-del-mar',
    languages: ['es', 'ja', 'pt-BR'],
    defaultLanguage: 'es',
    name: { en: 'Chronicles of the Sea', es: 'Crónicas del Mar', ja: '海の年代記' },
  });

  assert.deepEqual(campaign.manifestEntry.languages, ['es', 'ja', 'pt-BR']);
  assert.equal(campaign.manifestEntry.defaultLanguage, 'es');
  assert.equal(campaign.manifestEntry.name.ja, '海の年代記');

  await assert.rejects(
    updateCampaign(root, campaign.manifestEntry.id, {
      languages: ['de', 'fr-CA'],
      defaultLanguage: 'fr-CA',
      name: { de: '', 'fr-CA': 'Chroniques de la mer' },
    }),
    /explicit archive option/,
  );

  const updated = await updateCampaign(root, campaign.manifestEntry.id, {
    localeRegistry: {
      version: 1,
      locales: [
        { tag: 'de', direction: 'ltr' },
        { tag: 'fr-CA', direction: 'auto', fallbacks: ['de'] },
      ],
      defaultLocale: 'fr-CA',
      sourceLocale: 'de',
    },
    name: { de: '', 'fr-CA': 'Chroniques de la mer' },
    localeRemovalResolutions: { es: 'archive', ja: 'archive', 'pt-BR': 'archive' },
  });
  assert.deepEqual(updated.campaign.languages, ['de', 'fr-CA']);
  assert.equal(updated.campaign.defaultLanguage, 'fr-CA');
  assert.equal(updated.campaign.localeRegistry.sourceLocale, 'de');
  assert.deepEqual(updated.campaign.localeRegistry.locales[1].fallbacks, ['de']);

  await assert.rejects(
    updateCampaign(root, campaign.manifestEntry.id, { languages: ['not a language'] }),
    /valid BCP-47/,
  );
  await assert.rejects(
    updateCampaign(root, campaign.manifestEntry.id, {
      languages: ['de', 'fr-CA'],
      defaultLanguage: 'it',
    }),
    /default language must be one of the selected/,
  );
});

test('canonicalizes valid custom language tags and removes duplicates', () => {
  assert.equal(normalizeLanguageTag('EN-us'), 'en-US');
  assert.equal(normalizeLanguageTag('sr-latn'), 'sr-Latn');
  assert.deepEqual(normalizeCampaignLanguages(['pt-br', 'pt-BR', 'zh-hant']), ['pt-BR', 'zh-Hant']);
  assert.throws(() => normalizeLanguageTag('not a language'), /valid BCP-47/);
});

test('allows partial secondary-language drafts but requires the default campaign name', async (t) => {
  const root = await fixture(t);
  const campaign = await createCampaign(root, {
    id: 'partial-translations',
    languages: ['it', 'en', 'fr'],
    defaultLanguage: 'it',
    name: { it: 'Cronache', en: '', fr: '' },
    description: { it: 'Testo completo', en: '', fr: '' },
  });

  assert.deepEqual(campaign.manifestEntry.name, { it: 'Cronache', en: '', fr: '' });
  const updated = await updateCampaign(root, 'partial-translations', { palette: 'gothic' });
  assert.equal(updated.manifestEntry.palette, 'gothic');
  assert.equal(updated.manifestEntry.name.en, '');

  await assert.rejects(
    updateCampaign(root, 'partial-translations', { defaultLanguage: 'fr' }),
    /Campaign name is required in the default language \(fr\)/,
  );
});

test('ending is explicit, survives a bundle transfer, and can be reopened', async (t) => {
  const root = await fixture(t);
  const target = await fixture(t);
  const id = campaignInput.id;
  await createCampaign(root, campaignInput);
  const session = { id: 'final', sessionNumber: 1, title: { it: 'Fiori' }, keyEvents: [] };
  const setEnding = (epilogueSessionId) =>
    updateCampaign(root, id, { campaign: { epilogueSessionId } });
  await assert.rejects(setEnding('missing'), /existing session/);
  await saveEntity(root, id, 'sessions', session);
  await setEnding('final');
  await updateCampaign(root, id, {});
  const imported = await importCampaign(target, await exportCampaign(root, id));
  assert.equal(imported.campaign.epilogueSessionId, 'final');
  await assert.rejects(deleteEntity(root, id, 'sessions', 'final'), /epilogue/);
  await assert.rejects(
    saveEntity(root, id, 'sessions', { ...session, id: 'renamed' }, 'final'),
    /epilogue/,
  );
  assert.equal((await setEnding(null)).campaign.epilogueSessionId, undefined);
  await deleteEntity(root, id, 'sessions', 'final');
});
