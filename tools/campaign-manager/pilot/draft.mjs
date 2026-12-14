import { validateQuest } from '../quest-contract.mjs';
import { isDeepStrictEqual } from 'node:util';
import sharp from 'sharp';
import { check, hash } from './accounts.mjs';
import { assertCampaignEntityIds, ENTITY_TYPES } from '../entity-identity.mjs';
import {
  localeRegistryFromLanguages,
  legacyFieldsFromLocaleRegistry,
  normalizeLocaleRegistry,
} from '../campaign-locales.mjs';
import { normalizeGameSystem } from '../ruleset-profiles.mjs';
export const collections = ENTITY_TYPES;
export const mediaItems = (draft) => [...draft.maps, ...draft.sessions];
const imageUrl = (hash) => 'images/maps/' + hash + '.png';
const text = (s = '', max = 40000) => {
  check(typeof s === 'string' && s.length <= max, 'invalid', 400);
  return s.trim();
};
export function newDraft({ languages, name }) {
  const registry = localeRegistryFromLanguages(languages);
  return {
    version: 1,
    registry,
    name: { [registry.defaultLocale]: name },
    characters: [],
    sessions: [],
    maps: [],
    npcs: [],
    quests: [],
  };
}
export function normalizeDraft(value) {
  check(value?.version === 1, 'schema', 422);
  const registry = normalizeLocaleRegistry(value.registry);
  const { languages, defaultLanguage } = legacyFieldsFromLocaleRegistry(registry);
  function localized(v, required = false) {
    const result = Object.fromEntries(
      languages.map((tag) => [tag, text(v?.[tag], required ? 160 : 40000)]),
    );
    check(!required || result[defaultLanguage], 'invalid', 400);
    return result;
  }
  const result = {
    version: 1,
    registry,
    name: localized(value.name, true),
    description: localized(value.description),
    notes: text(value.notes),
  };
  const numbers = new Set();
  for (const kind of collections) {
    const entries =
      value[kind] === undefined && ['npcs', 'quests'].includes(kind) ? [] : value[kind];
    check(Array.isArray(entries), 'invalid', 400);
    result[kind] = entries.map((item) => {
      const { id, sessionNumber, date, image } = item;
      check(
        typeof id === 'string' &&
          /^[a-z0-9]+(-[a-z0-9]+)*$/.test(id) &&
          id.length <= 80 &&
          id !== 'manifest',
        'invalid',
        400,
      );
      const record = {
        id,
        title: localized(item.title, true),
        summary: localized(item.summary),
        notes: text(item.notes),
        shared: item.shared === true,
        ...(item.locked === true ? { locked: true } : {}),
        ...(item.shared !== true && item.party === true ? { party: true } : {}),
        ...(item.references?.length
          ? {
              references: item.references.map((ref) => {
                check(
                  typeof ref === 'string' &&
                    /^(characters|sessions|maps|npcs|quests)\/[a-z0-9-]{1,80}$/.test(ref),
                  'badReference',
                  400,
                );
                return ref;
              }),
            }
          : {}),
      };
      if (kind === 'sessions') {
        check(
          Number.isSafeInteger(sessionNumber) &&
            sessionNumber >= 0 &&
            !numbers.has(sessionNumber) &&
            typeof date === 'string' &&
            /^\d{4}-\d\d-\d\d$/.test(date) &&
            new Date(date).toISOString().startsWith(date),
          'invalid',
          400,
        );
        numbers.add(sessionNumber);
        Object.assign(record, { sessionNumber, date });
        for (const key of ['location', 'prose', 'storySoFar']) {
          if (item[key] !== undefined) record[key] = localized(item[key]);
        }
        if (item.keyEvents !== undefined) {
          check(Array.isArray(item.keyEvents) && item.keyEvents.length <= 100, 'invalid', 400);
          record.keyEvents = item.keyEvents.map((e) => {
            const description = localized(e?.description);
            check(description[defaultLanguage], 'invalid', 400);
            return { description };
          });
        }
      }
      if (kind === 'characters') {
        for (const k of ['backstory', 'ideals', 'bonds', 'flaws'])
          if (item[k] !== undefined) record[k] = localized(item[k]);
      }
      if (kind === 'maps' && item.explorationStatus !== undefined) {
        check(
          ['unexplored', 'in-progress', 'completed'].includes(item.explorationStatus),
          'invalid',
          400,
        );
        record.explorationStatus = item.explorationStatus;
      }
      if (kind === 'npcs') {
        for (const k of [
          'location',
          'role',
          'personality',
          'knownHistory',
          'perceivedMotive',
          'sex',
        ])
          record[k] = localized(item[k]);
        record.isAlive = item.isAlive !== false;
        record.isNamed = item.isNamed !== false;
        record.allegiance = item.allegiance ?? 'neutral';
        check(['ally', 'enemy', 'neutral'].includes(record.allegiance), 'invalid', 400);
      }
      if (kind === 'quests') {
        record.importance = item.importance ?? 'standard';
        check(
          ['minor', 'standard', 'major', 'critical'].includes(record.importance),
          'invalid',
          400,
        );
        check(
          Array.isArray(item.updates) && item.updates.length > 0 && item.updates.length <= 100,
          'questInvalid',
          400,
        );
        record.ownerCharacterIds = item.ownerCharacterIds ?? [];
        check(
          Array.isArray(record.ownerCharacterIds) &&
            new Set(record.ownerCharacterIds).size === record.ownerCharacterIds.length,
          'questInvalid',
          400,
        );
        record.updates = item.updates.map((u) => {
          const progress = localized(u.progress);
          check(
            progress[defaultLanguage] &&
              typeof u.id === 'string' &&
              u.id.length <= 80 &&
              typeof u.recordedAt === 'string' &&
              /^\d{4}-\d\d-\d\d$/.test(u.recordedAt) &&
              Number.isFinite(Date.parse(u.recordedAt)) &&
              new Date(u.recordedAt).toISOString().startsWith(u.recordedAt),
            'questInvalid',
            400,
          );
          return {
            id: u.id,
            recordedAt: u.recordedAt,
            state: u.state,
            progress,
            nextObjective: localized(u.nextObjective),
            ...(u.sessionId ? { sessionId: u.sessionId } : {}),
          };
        });
      }
      if (['maps', 'sessions'].includes(kind) && image) {
        check(typeof image === 'string' && /^[a-f0-9]{64}$/.test(image), 'invalid', 400);
        record.image = image;
        if (kind === 'sessions' && item.alt !== undefined) record.alt = localized(item.alt);
      }
      return record;
    });
  }
  assertCampaignEntityIds(result);
  for (const quest of result.quests) {
    try {
      validateQuest(questView(quest), { ...result, manifestEntry: { defaultLanguage } });
    } catch {
      check(false, 'questInvalid', 400);
    }
  }
  check(Buffer.byteLength(JSON.stringify(result)) <= 1000000, 'quota', 413);
  return result;
}
function questView({
  id,
  title,
  summary,
  importance,
  ownerCharacterIds,
  updates,
  references = [],
}) {
  const refKinds = { characters: 'character', maps: 'location', sessions: 'session', npcs: 'npc' };
  const related = references
    .map((ref) => ref.split('/'))
    .filter(([k]) => refKinds[k])
    .map(([k, id]) => ({ kind: refKinds[k], id }));
  return {
    schemaVersion: 1,
    id,
    title,
    summary,
    importance,
    ownerCharacterIds,
    updates,
    related,
    scope: ownerCharacterIds.length ? 'character' : 'party',
    audience: 'party',
  };
}
export function audienceDraft(value, audience = 'public') {
  check(['public', 'party', 'gm'].includes(audience), 'invalid', 400);
  const draft = normalizeDraft(value);
  const visible = new Set();
  for (const kind of collections)
    for (const item of draft[kind]) {
      item.shared =
        item.shared || audience === 'gm' || (audience === 'party' && item.party === true);
      if (item.shared) visible.add(kind + '/' + item.id);
    }
  const hiddenImages = new Set(
    mediaItems(draft)
      .filter((m) => !m.shared && m.image)
      .map((m) => m.image),
  );
  for (const kind of collections)
    for (const item of draft[kind]) {
      if (!item.shared) continue;
      if (kind === 'quests') {
        check(
          item.ownerCharacterIds.every((id) => visible.has('characters/' + id)) &&
            item.updates.every((u) => !u.sessionId || visible.has('sessions/' + u.sessionId)),
          'badReference',
          409,
        );
      }
      check(!hiddenImages.has(item.image), 'mixed', 409);
      check(!item.references?.some((ref) => !visible.has(ref)), 'badReference', 409);
    }
  return draft;
}
export function projectDraft(slug, value, audience = 'public') {
  const draft = audienceDraft(value, audience);
  const localeRegistry = draft.registry,
    settings = { localeRegistry, ...legacyFieldsFromLocaleRegistry(localeRegistry) };
  const { name, description } = draft;
  const gameSystem = normalizeGameSystem({ id: 'generic' });
  const visible = (kind) => draft[kind].filter((item) => item.shared);
  const characters = visible('characters').map((item) => ({
    id: item.id,
    name: item.title[settings.defaultLanguage],
    playerName: '',
    avatar: '',
    gallery: [],
    profileImageUrl: '',
    portraitImageUrl: '',
    publicProfile: {
      backstory: {},
      traits: item.summary,
      ideals: {},
      bonds: {},
      flaws: {},
      knownHistory: {},
    },
    diary: [],
    quotes: [],
    sessionKnowledge: [],
    sheet: {
      level: 1,
      race: '',
      classType: '',
      background: '',
      alignment: '',
      experiencePoints: 0,
      hitPoints: 0,
      maxHitPoints: 0,
      armorClass: 0,
      speed: 0,
      proficiencyBonus: 0,
      abilityScores: Object.fromEntries(
        ['strength', 'dexterity', 'constitution', 'intelligence', 'wisdom', 'charisma'].map((a) => [
          a,
          10,
        ]),
      ),
      savingThrows: [],
      skills: [],
      languages: [],
      equipment: [],
      features: [],
      currency: {},
    },
  }));
  const withFallback = (values, summary) =>
    Object.fromEntries(settings.languages.map((tag) => [tag, values?.[tag] || summary[tag]]));
  const sessions = visible('sessions')
    .sort((a, b) => a.sessionNumber - b.sessionNumber)
    .map(
      ({
        id,
        sessionNumber,
        date,
        title,
        summary,
        prose,
        location,
        keyEvents,
        storySoFar,
        image,
        alt,
      }) => ({
        id,
        sessionNumber,
        date,
        title,
        summary,
        prose: withFallback(prose, summary),
        location: location ?? {},
        keyEvents: keyEvents ?? [],
        images: image ? [{ url: imageUrl(image), alt: withFallback(alt ?? {}, title) }] : [],
        storySoFar: withFallback(storySoFar, summary),
      }),
    );
  const maps = visible('maps').map(({ id, title, summary, image, explorationStatus }) => ({
    id,
    name: title,
    description: summary,
    images: image ? [{ url: imageUrl(image), alt: title[settings.defaultLanguage] }] : [],
    discoveries: [],
    explorationStatus: explorationStatus ?? 'in-progress',
  }));
  return {
    format: 'campaign-companion-bundle',
    version: 1,
    manifestEntry: {
      ...settings,
      id: slug,
      name,
      description,
      gameSystem,
      palette: 'heroic',
      thumbnail: '',
      status: {},
    },
    campaign: {
      ...settings,
      name,
      description,
      gameSystem,
      storySoFar: sessions.at(-1)?.storySoFar ?? {},
      heroImages: [],
      partyName: '',
      dungeonMaster: '',
      startDate: sessions[0]?.date ?? '',
      edition: '',
    },
    characters,
    sessions,
    maps,
    npcs: visible('npcs').map(
      ({
        id,
        title,
        summary,
        sex,
        isAlive,
        isNamed,
        allegiance,
        location,
        role,
        personality,
        knownHistory,
        perceivedMotive,
      }) => ({
        id,
        name: title,
        sex,
        isAlive,
        isNamed,
        allegiance,
        avatar: { url: '', alt: title[settings.defaultLanguage] },
        gallery: [],
        profile: {
          description: summary,
          role,
          personality,
          location,
          knownHistory,
          perceivedMotive,
        },
      }),
    ),
    quests: visible('quests').map(questView),
    partyRelationships: [],
    npcRelationships: [],
  };
}
export async function picture(encoded) {
  check(typeof encoded === 'string' && encoded.length <= 11200000, 'quota', 413);
  const bytes = Buffer.from(encoded, 'base64');
  const image = sharp(bytes, { limitInputPixels: 16000000, failOn: 'warning' });
  const meta = await image.metadata();
  check(['png', 'jpeg', 'webp'].includes(meta.format) && !meta.pages, 'invalid', 400);
  const clean = await image.rotate().png({ compressionLevel: 8 }).toBuffer();
  check(clean.length <= 8 * 1024 * 1024, 'quota', 413);
  return clean;
}
export async function prepareDraft(action, input, desk, key) {
  if (!['save', 'create'].includes(action)) return input;
  if (action === 'save') desk.command(key, 'open', { slug: input.slug });
  const draft = normalizeDraft(
    action === 'create' && !input.bundle ? newDraft(input) : input.bundle?.draft,
  );
  const files = new Map();
  let total = 0;
  for (const item of mediaItems(draft)) {
    const encoded = input.bundle?.images?.[item.image];
    if (item.image && encoded && !files.has(item.image)) {
      const bytes = await picture(encoded);
      check(hash(Buffer.from(encoded, 'base64')) === item.image, 'invalid', 400);
      total += bytes.length;
      check(total <= 12 * 1024 * 1024, 'quota', 413);
      files.set(item.image, bytes);
    }
    if (item.image && files.has(item.image)) item.image = hash(files.get(item.image));
  }
  return {
    slug: input.slug,
    revision: input.revision,
    draft,
    images: new Map([...files.values()].map((data) => [hash(data), data])),
  };
}
export function workspaces({ db, run, one }) {
  db.exec(
    'CREATE TABLE IF NOT EXISTS media(slug TEXT REFERENCES workspaces(slug) ON DELETE CASCADE,id TEXT,bytes BLOB NOT NULL,PRIMARY KEY(slug,id))',
  );
  function persist(slug, input) {
    const draft = normalizeDraft(input.draft);
    for (const { image } of mediaItems(draft)) {
      if (!image) continue;
      const bytes = input.images?.get(image);
      if (bytes && hash(bytes) === image)
        run('INSERT OR IGNORE INTO media VALUES (?,?,?)', slug, image, bytes);
      check(one('SELECT id FROM media WHERE slug=? AND id=?', slug, image), 'media', 400);
    }
    run('UPDATE workspaces SET draft=? WHERE slug=?', JSON.stringify(draft), slug);
  }
  function open({ allow, row, slug, capabilities }) {
    allow('editContent');
    const draft = normalizeDraft(JSON.parse(row.draft));
    const images = {};
    for (const { image } of mediaItems(draft))
      if (image && !images[image])
        images[image] = Buffer.from(
          one('SELECT bytes FROM media WHERE slug=? AND id=?', slug, image).bytes,
        ).toString('base64');
    return { draft, images, revision: row.revision, manage: capabilities.includes('publish') };
  }
  return {
    init: persist,
    after(action, _input, result) {
      if (action !== 'home') return;
      for (const table of result.tables) {
        if (!table.capabilities.includes('editContent')) continue;
        const { name, registry, sessions, characters, maps } = JSON.parse(
          one('SELECT draft FROM workspaces WHERE slug=?', table.slug).draft,
        );
        table.overview = {
          name: name[registry.defaultLocale],
          sessions: sessions.length,
          characters: characters.length,
          maps: maps.length,
        };
      }
    },
    actions: {
      open,
      save(ctx) {
        ctx.allow('editContent');
        ctx.fresh();
        if (!ctx.capabilities.includes('publish')) {
          const before = normalizeDraft(JSON.parse(ctx.row.draft)),
            after = normalizeDraft(ctx.input.draft);
          check(isDeepStrictEqual(before.registry, after.registry), 'restricted');
          for (const kind of collections) {
            const originals = new Map(before[kind].map((item) => [item.id, item]));
            for (const item of after[kind]) {
              const old = originals.get(item.id);
              check(
                item.shared === !!old?.shared &&
                  !!item.party === !!old?.party &&
                  !!item.locked === !!old?.locked,
                'restricted',
              );
              if (old?.locked) check(isDeepStrictEqual(old, item), 'restricted');
              originals.delete(item.id);
            }
            for (const old of originals.values())
              check(!old.locked && !old.shared && !old.party, 'restricted');
          }
        }
        persist(ctx.slug, ctx.input);
        run('UPDATE workspaces SET revision=revision+1 WHERE slug=?', ctx.slug);
        return { revision: ctx.row.revision + 1 };
      },
    },
  };
}
