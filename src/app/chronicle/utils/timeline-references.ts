import type { Character } from '@guild/models/character.model';
import type { LocalizedText } from '@guild/models/language.model';
import type { GameMap } from '@guild/models/map.model';
import type { Npc } from '@guild/models/npc.model';
import type { Quest } from '@guild/models/quest.model';
import type { Relationship } from '@guild/models/relationship.model';

type LinkKind = 'character' | 'npc' | 'location' | 'clue' | 'quest' | 'relationship';

export interface TimelineLink {
  readonly id: string;
  readonly kind: LinkKind;
  readonly label: string;
  readonly route: ReadonlyArray<string>;
  readonly fragment?: string;
  readonly queryParams?: { readonly quest: string };
}

interface TimelineSources {
  readonly characters: ReadonlyArray<Character>;
  readonly npcs: ReadonlyArray<Npc>;
  readonly maps: ReadonlyArray<GameMap>;
  readonly quests: ReadonlyArray<Quest>;
  readonly relationships: ReadonlyArray<Relationship>;
}

/** Project only recorded, party-visible connections. Names in prose cannot create links. */
export function timelineReferences(
  campaignId: string,
  sessionIds: ReadonlyArray<string>,
  source: TimelineSources,
  localize: (value: LocalizedText | undefined) => string,
): ReadonlyMap<string, ReadonlyArray<TimelineLink>> {
  const links = new Map(sessionIds.map((id) => [id, new Map<string, TimelineLink>()]));
  const root = ['/', campaignId];
  const characters = new Map(source.characters.map(({ id, name }) => [id, name]));
  const npcs = new Map(source.npcs.map(({ id, name }) => [id, name]));
  const maps = new Map(source.maps.map(({ id, name }) => [id, localize(name)]));
  const add = (sessionId: string, link: TimelineLink): void => {
    if (link.label.trim()) links.get(sessionId)?.set(link.kind + ':' + link.id, link);
  };
  const entity = (sessionId: string, id: string, kind?: 'character' | 'npc' | 'location'): void => {
    const character = characters.get(id);
    const npc = npcs.get(id);
    const location = maps.get(id);
    if ((!kind || kind === 'character') && character !== undefined) {
      add(sessionId, { id, kind: 'character', label: character, route: [...root, 'party', id] });
    } else if ((!kind || kind === 'npc') && npc !== undefined) {
      add(sessionId, { id, kind: 'npc', label: npc, route: [...root, 'npcs', id] });
    } else if ((!kind || kind === 'location') && location !== undefined) {
      add(sessionId, { id, kind: 'location', label: location, route: [...root, 'maps', id] });
    }
  };

  for (const { id, diary } of source.characters) {
    for (const entry of diary ?? []) {
      if (!links.has(entry.sessionId)) continue;
      entity(entry.sessionId, id, 'character');
      for (const [kind, related] of [
        ['character', entry.relatedCharacterIds],
        ['npc', entry.relatedNpcIds],
        ['location', entry.relatedMapIds],
      ] as const) {
        for (const relatedId of related ?? []) entity(entry.sessionId, relatedId, kind);
      }
    }
  }
  for (const map of source.maps) {
    for (const [index, discovery] of map.discoveries.entries()) {
      if (!links.has(discovery.sessionId)) continue;
      entity(discovery.sessionId, map.id, 'location');
      add(discovery.sessionId, {
        id: map.id + ':' + index,
        kind: 'clue',
        label: localize(discovery.title),
        route: [...root, 'maps', map.id],
        fragment: 'discovery-' + index,
      });
    }
  }
  for (const edge of source.relationships) {
    const from = characters.get(edge.sourceId) ?? npcs.get(edge.sourceId);
    const to = characters.get(edge.targetId) ?? npcs.get(edge.targetId);
    if (from === undefined || to === undefined) continue;
    for (const { sessionId } of [
      ...(edge.sharedEvents ?? []),
      ...(edge.evolution ?? []),
      ...(edge.history ?? []),
      ...(edge.quotes ?? []),
      ...(edge.promiseHistory ?? []),
      ...(edge.sharedMemories ?? []),
    ]) {
      if (!links.has(sessionId)) continue;
      entity(sessionId, edge.sourceId);
      entity(sessionId, edge.targetId);
      add(sessionId, {
        id: edge.sourceId + ':' + edge.targetId,
        kind: 'relationship',
        label: from + ' · ' + to,
        route: [...root, 'relationships', edge.sourceId, edge.targetId],
      });
    }
  }
  for (const quest of source.quests) {
    if (quest.audience !== 'party') continue;
    const owner =
      quest.scope === 'character'
        ? source.characters.find(({ id }) => quest.ownerCharacterIds.includes(id))
        : undefined;
    if (quest.scope === 'character' && owner === undefined) continue;
    for (const update of quest.updates) {
      const sessionId = update.sessionId;
      if (!sessionId || !links.has(sessionId)) continue;
      add(sessionId, {
        id: quest.id,
        kind: 'quest',
        label: localize(quest.title),
        route: owner ? [...root, 'party', owner.id] : [...root, 'campaign', 'quests'],
        fragment: owner ? 'personal-quests' : undefined,
        queryParams: { quest: quest.id },
      });
      for (const reference of update.evidence ?? []) {
        if (reference.kind !== 'session') entity(sessionId, reference.id, reference.kind);
      }
    }
  }
  return new Map([...links].map(([id, entries]) => [id, [...entries.values()]]));
}
