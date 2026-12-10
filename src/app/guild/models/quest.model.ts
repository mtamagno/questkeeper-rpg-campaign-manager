import type { LocalizedText } from './language.model';

export type QuestScope = 'party' | 'character';
export type QuestAudience = 'party' | 'owners' | 'gm';
export type QuestState = 'rumour' | 'active' | 'paused' | 'completed' | 'failed' | 'abandoned';
export type QuestImportance = 'minor' | 'standard' | 'major' | 'critical';
export type QuestReferenceKind = 'session' | 'character' | 'npc' | 'location';

export interface QuestReference {
  readonly kind: QuestReferenceKind;
  readonly id: string;
}

export interface QuestUpdateImage {
  readonly url: string;
  readonly alt: LocalizedText;
  readonly caption?: LocalizedText;
}

export interface QuestUpdate {
  readonly id: string;
  readonly recordedAt: string;
  readonly sessionId?: string;
  readonly state: QuestState;
  readonly consequence?: LocalizedText;
  readonly progress: LocalizedText;
  readonly nextObjective: LocalizedText;
  readonly evidence?: ReadonlyArray<QuestReference>;
  readonly image?: QuestUpdateImage;
}

export interface Quest {
  readonly schemaVersion: 1;
  readonly id: string;
  readonly scope: QuestScope;
  readonly ownerCharacterIds: ReadonlyArray<string>;
  readonly audience: QuestAudience;
  readonly importance: QuestImportance;
  readonly commitment?: {
    readonly type: 'promise' | 'obligation';
    readonly responsible?: ReadonlyArray<QuestReference>;
    readonly owedTo?: ReadonlyArray<QuestReference>;
  };
  readonly kind?: string;
  readonly title: LocalizedText;
  readonly summary: LocalizedText;
  readonly related?: ReadonlyArray<QuestReference>;
  readonly updates: ReadonlyArray<QuestUpdate>;
}

export interface QuestProjection {
  readonly quest: Quest;
  readonly current: QuestUpdate;
}

/** One deterministic chronology for reader, Manager and future AI proposals. */
export function orderedQuestUpdates(quest: Quest): ReadonlyArray<QuestUpdate> {
  return [...quest.updates].sort(
    (left, right) =>
      left.recordedAt.localeCompare(right.recordedAt) || left.id.localeCompare(right.id),
  );
}

export function projectQuest(quest: Quest): QuestProjection | undefined {
  const updates = orderedQuestUpdates(quest);
  const current = updates.at(-1);
  return current === undefined ? undefined : { quest, current };
}

export const ACTIVE_QUEST_STATES: ReadonlySet<QuestState> = new Set(['rumour', 'active', 'paused']);

const QUEST_PRIORITY: Record<QuestImportance, number> = {
  critical: 0,
  major: 1,
  standard: 2,
  minor: 3,
};

function activeQuestPreview(quests: ReadonlyArray<Quest>): ReadonlyArray<QuestProjection> {
  return quests
    .flatMap((quest) => {
      const projection = projectQuest(quest);
      return projection?.current.state === 'active' ? [projection] : [];
    })
    .sort(
      (left, right) =>
        QUEST_PRIORITY[left.quest.importance] - QUEST_PRIORITY[right.quest.importance] ||
        right.current.recordedAt.localeCompare(left.current.recordedAt) ||
        left.quest.id.localeCompare(right.quest.id),
    )
    .slice(0, 3);
}

/** Ongoing quests that can be shared with the whole table. */
export function catchUpPartyQuests(quests: ReadonlyArray<Quest>): ReadonlyArray<QuestProjection> {
  return activeQuestPreview(
    quests.filter((quest) => quest.scope === 'party' && quest.audience === 'party'),
  );
}

/** Selecting a character on this device is a preference, not an access grant. */
export function gameNightCharacterQuests(
  quests: ReadonlyArray<Quest>,
  characterId: string | undefined,
): ReadonlyArray<QuestProjection> {
  if (characterId === undefined) return [];
  return activeQuestPreview(
    quests.filter(
      (quest) =>
        quest.scope === 'character' &&
        quest.audience === 'party' &&
        quest.ownerCharacterIds.includes(characterId),
    ),
  );
}

export const QUEST_FACETS = [
  'state',
  'importance',
  'kind',
  'session',
  'person',
  'location',
] as const;
export type QuestFacet = (typeof QUEST_FACETS)[number];
export type QuestFacetFilters = Partial<Record<QuestFacet, string>>;

function uniqueQuestReferences(
  references: ReadonlyArray<QuestReference>,
): ReadonlyArray<QuestReference> {
  return [...new Map(references.map((ref) => [ref.kind + ':' + ref.id, ref])).values()];
}

export function questUpdateReferences(update: QuestUpdate): ReadonlyArray<QuestReference> {
  const session: QuestReference[] = update.sessionId
    ? [{ kind: 'session', id: update.sessionId }]
    : [];
  return uniqueQuestReferences([...session, ...(update.evidence ?? [])]);
}

export function questFacetValues({
  quest,
  current,
}: QuestProjection): Record<QuestFacet, ReadonlyArray<string>> {
  const references = uniqueQuestReferences([
    ...(quest.related ?? []),
    ...quest.ownerCharacterIds.map((id): QuestReference => ({ kind: 'character', id })),
    ...quest.updates.flatMap(questUpdateReferences),
  ]);
  return {
    state: [current.state],
    importance: [quest.importance],
    kind: [
      ...new Set([quest.kind, quest.commitment?.type].filter((kind): kind is string => !!kind)),
    ],
    session: references.filter((ref) => ref.kind === 'session').map((ref) => ref.id),
    person: [
      ...references,
      ...(quest.commitment?.responsible ?? []),
      ...(quest.commitment?.owedTo ?? []),
    ]
      .filter((ref) => ref.kind === 'character' || ref.kind === 'npc')
      .map((ref) => ref.kind + ':' + ref.id),
    location: references.filter((ref) => ref.kind === 'location').map((ref) => ref.id),
  };
}
