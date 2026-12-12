import type { Character } from '../models/character.model';
import type { LocalizedText } from '../models/language.model';
import type { GameMap } from '../models/map.model';
import type { Npc } from '../models/npc.model';
import type { Quest } from '../models/quest.model';
import type { Session } from '../models/session.model';

export const CAMPAIGN_SEARCH_GROUPS = [
  'session',
  'character',
  'npc',
  'location',
  'clue',
  'quest',
] as const;
export type SearchGroup = (typeof CAMPAIGN_SEARCH_GROUPS)[number];

interface SearchSources {
  readonly sessions: ReadonlyArray<Session>;
  readonly characters: ReadonlyArray<Character>;
  readonly npcs: ReadonlyArray<Npc>;
  readonly maps: ReadonlyArray<GameMap>;
  readonly quests: ReadonlyArray<Quest>;
}

interface SearchDocument {
  readonly id: string;
  readonly group: SearchGroup;
  readonly title: string;
  readonly context: string;
  readonly fields: ReadonlyArray<string>;
  readonly route: ReadonlyArray<string>;
  readonly fragment?: string;
  readonly questId?: string;
}

interface IndexedDocument extends SearchDocument {
  readonly titleKey: string;
  readonly fieldKeys: ReadonlyArray<string>;
}

export interface SearchResult extends SearchDocument {
  readonly snippet: string;
}

/** Fold accents and punctuation without assuming a single campaign language. */
export function searchKey(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function plainText(value: string): string {
  return value
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/giu, ' ')
    .replace(/<[^>]*>/gu, ' ')
    .replace(/&nbsp;|&#160;/giu, ' ')
    .replace(/&amp;/giu, '&')
    .replace(/&(?:apos|#39);/giu, "'")
    .replace(/\s+/gu, ' ')
    .trim();
}

export function buildCampaignSearch(
  campaignId: string,
  source: SearchSources,
  localized: (text: LocalizedText | undefined) => string,
): ReadonlyArray<IndexedDocument> {
  const local = (...values: ReadonlyArray<LocalizedText | undefined>): ReadonlyArray<string> =>
    values.map(localized);
  const documents: SearchDocument[] = [];
  const root = ['/', campaignId];

  for (const session of source.sessions) {
    documents.push({
      id: 'session:' + session.id,
      group: 'session',
      title: localized(session.title),
      context: session.date,
      route: [...root, 'campaign', 'story', session.id],
      fields: local(
        session.summary,
        session.location,
        session.storySoFar,
        ...session.keyEvents.map((e) => e.description),
        session.prose,
      ),
    });
  }
  for (const character of source.characters) {
    const profile = character.publicProfile;
    documents.push({
      id: 'character:' + character.id,
      group: 'character',
      title: character.name,
      context: '',
      route: [...root, 'party', character.id],
      fields: local(
        profile.knownHistory,
        profile.backstory,
        profile.traits,
        profile.ideals,
        profile.bonds,
        profile.flaws,
        profile.hobbies,
      ),
    });
  }
  for (const npc of source.npcs) {
    documents.push({
      id: 'npc:' + npc.id,
      group: 'npc',
      title: npc.name,
      context: npc.title ?? localized(npc.profile.role),
      route: [...root, 'npcs', npc.id],
      fields: local(
        npc.profile.description,
        npc.profile.personality,
        npc.profile.location,
        npc.profile.knownHistory,
      ),
    });
  }
  for (const map of source.maps) {
    const title = localized(map.name);
    const route = [...root, 'maps', map.id];
    documents.push({
      id: 'location:' + map.id,
      group: 'location',
      title,
      context: localized(map.region),
      route,
      fields: local(map.description),
    });
    for (const [index, discovery] of map.discoveries.entries()) {
      documents.push({
        id: 'clue:' + map.id + ':' + index,
        group: 'clue',
        title: localized(discovery.title),
        context: title,
        route,
        fragment: 'discovery-' + index,
        fields: local(discovery.description),
      });
    }
  }
  return indexSearchDocuments([
    ...documents,
    ...questSearchDocuments(campaignId, source, localized),
  ]);
}

function questSearchDocuments(
  campaignId: string,
  source: SearchSources,
  localized: (text: LocalizedText | undefined) => string,
): ReadonlyArray<SearchDocument> {
  const local = (...values: ReadonlyArray<LocalizedText | undefined>): ReadonlyArray<string> =>
    values.map(localized);
  const documents: SearchDocument[] = [];
  const root = ['/', campaignId];
  const entityNames = new Map<string, string>([
    ...source.characters.map((item): [string, string] => [item.id, item.name]),
    ...source.npcs.map((item): [string, string] => [item.id, item.name]),
    ...source.maps.map((item): [string, string] => [item.id, localized(item.name)]),
    ...source.sessions.map((item): [string, string] => [item.id, localized(item.title)]),
  ]);
  for (const quest of source.quests) {
    if (quest.audience !== 'party') continue;
    const owner =
      quest.scope === 'character'
        ? source.characters.find(({ id }) => quest.ownerCharacterIds.includes(id))
        : undefined;
    if (quest.scope === 'character' && !owner) continue;
    documents.push({
      id: 'quest:' + quest.id,
      questId: quest.id,
      group: 'quest',
      title: localized(quest.title),
      context: owner?.name ?? '',
      route: owner ? [...root, 'party', owner.id] : [...root, 'campaign', 'quests'],
      fragment: owner ? 'personal-quests' : undefined,
      fields: [
        localized(quest.summary),
        ...quest.updates.flatMap(({ progress, nextObjective }) => local(progress, nextObjective)),
        ...(quest.related ?? []).flatMap(({ id }) => entityNames.get(id) ?? []),
        ...quest.updates.flatMap(({ evidence }) =>
          (evidence ?? []).flatMap(({ id }) => entityNames.get(id) ?? []),
        ),
      ],
    });
  }
  return documents;
}

export function buildCampaignQuestSearch(
  campaignId: string,
  source: SearchSources,
  localized: (text: LocalizedText | undefined) => string,
): ReadonlyArray<IndexedDocument> {
  return indexSearchDocuments(questSearchDocuments(campaignId, source, localized));
}

function indexSearchDocuments(
  documents: ReadonlyArray<SearchDocument>,
): ReadonlyArray<IndexedDocument> {
  return documents
    .filter(({ title }) => title.trim())
    .map((entry) => {
      const fields = [entry.context, ...entry.fields].map(plainText).filter(Boolean);
      return {
        ...entry,
        fields,
        titleKey: searchKey(entry.title),
        fieldKeys: fields.map(searchKey),
      };
    });
}

/** Browse the same public projection, without copying prose into the directory. */
export function exploreCampaign(
  index: ReadonlyArray<IndexedDocument>,
): ReadonlyArray<SearchResult> {
  return index.map(({ id, group, title, context, route, fragment, questId }) => ({
    id,
    group,
    title,
    context,
    route,
    fragment,
    questId,
    fields: [],
    snippet: '',
  }));
}

export function searchCampaign(
  index: ReadonlyArray<IndexedDocument>,
  value: string,
): ReadonlyArray<SearchResult> {
  const phrase = searchKey(value);
  if (!phrase) return [];
  const terms = [...new Set(phrase.split(' '))];
  return index
    .flatMap((entry) => {
      const weights = terms.map((term) =>
        entry.titleKey === term
          ? 12
          : entry.titleKey.includes(term)
            ? 6
            : entry.fieldKeys.some((field) => field.includes(term))
              ? 1
              : 0,
      );
      if (weights.includes(0)) return [];
      const score =
        weights.reduce<number>((sum, weight) => sum + weight, 0) +
        (entry.titleKey === phrase ? 24 : entry.titleKey.startsWith(phrase) ? 8 : 0);
      const fieldIndex = entry.fieldKeys.findIndex((field) =>
        terms.some((term) => field.includes(term)),
      );
      const field =
        entry.fields[fieldIndex] ?? entry.fields.find((item) => item !== entry.context) ?? '';
      const normalizedField = searchKey(field);
      const offsets = terms
        .map((term) => normalizedField.indexOf(term))
        .filter((offset) => offset >= 0);
      const start =
        offsets.length && field.length > 170 ? Math.max(0, Math.min(...offsets) - 48) : 0;
      const end = start + 168;
      const snippet =
        (start ? '…' : '') + field.slice(start, end).trim() + (field.length > end ? '…' : '');
      return [{ entry, score, snippet }];
    })
    .sort(
      (a, b) =>
        b.score - a.score ||
        a.entry.title.localeCompare(b.entry.title) ||
        a.entry.id.localeCompare(b.entry.id),
    )
    .map(({ entry, snippet }) => ({ ...entry, snippet }));
}

/** Navigation-only quest matches keep the index and formatting in the lazy search chunk. */
export function questNavigation(
  index: ReadonlyArray<IndexedDocument>,
  query: string,
  detail: string,
) {
  return searchCampaign(index, query)
    .slice(0, 8)
    .map((item) => {
      const path = '/' + item.route.slice(1).map(encodeURIComponent).join('/');
      const url =
        path +
        '?quest=' +
        encodeURIComponent(item.questId ?? '') +
        (item.fragment ? '#' + encodeURIComponent(item.fragment) : '');
      return {
        id: item.id,
        icon: '◇',
        title: item.title,
        detail,
        url,
        keywords: '',
        scope: 'current' as const,
      };
    });
}
