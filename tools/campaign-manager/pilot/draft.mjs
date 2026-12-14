import sharp from 'sharp';
import { check, hash } from './accounts.mjs';
import { assertCampaignEntityIds } from '../entity-identity.mjs';
import {
  localeRegistryFromLanguages,
  legacyFieldsFromLocaleRegistry,
  normalizeLocaleRegistry,
} from '../campaign-locales.mjs';
import { normalizeGameSystem } from '../ruleset-profiles.mjs';
export const collections = ['characters', 'sessions', 'maps'];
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
    check(Array.isArray(value[kind]), 'invalid', 400);
    result[kind] = value[kind].map((item) => {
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
        ...(item.shared !== true && item.party === true ? { party: true } : {}),
        ...(item.references?.length
          ? {
              references: item.references.map((ref) => {
                check(
                  typeof ref === 'string' &&
                    /^(characters|sessions|maps)\/[a-z0-9-]{1,80}$/.test(ref),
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
      if (kind === 'maps' && image) {
        check(typeof image === 'string' && /^[a-f0-9]{64}$/.test(image), 'invalid', 400);
        record.image = image;
      }
      return record;
    });
  }
  assertCampaignEntityIds(result);
  check(Buffer.byteLength(JSON.stringify(result)) <= 1000000, 'quota', 413);
  return result;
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
  const hiddenImages = new Set(draft.maps.filter((m) => !m.shared && m.image).map((m) => m.image));
  for (const kind of collections)
    for (const item of draft[kind]) {
      if (!item.shared) continue;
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
    .map(({ id, sessionNumber, date, title, summary, prose, location, keyEvents, storySoFar }) => ({
      id,
      sessionNumber,
      date,
      title,
      summary,
      prose: withFallback(prose, summary),
      location: location ?? {},
      keyEvents: keyEvents ?? [],
      images: [],
      storySoFar: withFallback(storySoFar, summary),
    }));
  const maps = visible('maps').map(({ id, title, summary, image }) => ({
    id,
    name: title,
    description: summary,
    images: image
      ? [{ url: 'images/maps/' + image + '.png', alt: title[settings.defaultLanguage] }]
      : [],
    discoveries: [],
    explorationStatus: 'visited',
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
    npcs: [],
    quests: [],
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
  for (const item of draft.maps) {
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
    for (const { image } of draft.maps) {
      if (!image) continue;
      const bytes = input.images?.get(image);
      if (bytes && hash(bytes) === image)
        run('INSERT OR IGNORE INTO media VALUES (?,?,?)', slug, image, bytes);
      check(one('SELECT id FROM media WHERE slug=? AND id=?', slug, image), 'media', 400);
    }
    run('UPDATE workspaces SET draft=? WHERE slug=?', JSON.stringify(draft), slug);
  }
  function open({ allow, row, slug }) {
    allow('editContent');
    const draft = JSON.parse(row.draft);
    const images = {};
    for (const { image } of draft.maps)
      if (image && !images[image])
        images[image] = Buffer.from(
          one('SELECT bytes FROM media WHERE slug=? AND id=?', slug, image).bytes,
        ).toString('base64');
    return { draft, images, revision: row.revision };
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
        persist(ctx.slug, ctx.input);
        run('UPDATE workspaces SET revision=revision+1 WHERE slug=?', ctx.slug);
        return { revision: ctx.row.revision + 1 };
      },
    },
  };
}
