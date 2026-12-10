import type { Quest, QuestUpdate } from './quest.model';

const validId = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const states = new Set(['rumour', 'active', 'paused', 'completed', 'failed', 'abandoned']);
const priorities = new Set(['minor', 'standard', 'major', 'critical']);
const types = new Set(['session', 'character', 'npc', 'location']);

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function localized(value: unknown): boolean {
  return object(value) && Object.values(value).every((text) => typeof text === 'string');
}

function id(value: unknown): value is string {
  return typeof value === 'string' && validId.test(value);
}

function references(value: unknown): boolean {
  return (
    value === undefined ||
    (Array.isArray(value) &&
      value.every((ref) => object(ref) && types.has(String(ref['kind'])) && id(ref['id'])))
  );
}

function commitment(value: unknown): boolean {
  if (value === undefined) return true;
  if (!object(value) || !['promise', 'obligation'].includes(String(value['type']))) return false;
  return ['responsible', 'owedTo'].every((key) => {
    const people = value[key];
    return (
      people === undefined ||
      (Array.isArray(people) &&
        references(people) &&
        people.every((ref) => ref.kind === 'npc' || ref.kind === 'character'))
    );
  });
}
function update(value: unknown): value is QuestUpdate {
  return (
    object(value) &&
    id(value['id']) &&
    typeof value['recordedAt'] === 'string' &&
    /^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(value['recordedAt']) &&
    states.has(String(value['state'])) &&
    (value['consequence'] === undefined || localized(value['consequence'])) &&
    localized(value['progress']) &&
    localized(value['nextObjective']) &&
    (value['sessionId'] === undefined || id(value['sessionId'])) &&
    references(value['evidence']) &&
    value['image'] === undefined
  );
}

function isOwnerQuest(value: unknown, ownerId: string): value is Quest {
  return (
    object(value) &&
    value['schemaVersion'] === 1 &&
    id(value['id']) &&
    value['scope'] === 'character' &&
    value['audience'] === 'owners' &&
    Array.isArray(value['ownerCharacterIds']) &&
    value['ownerCharacterIds'].every(id) &&
    value['ownerCharacterIds'].includes(ownerId) &&
    commitment(value['commitment']) &&
    priorities.has(String(value['importance'])) &&
    (value['kind'] === undefined || typeof value['kind'] === 'string') &&
    localized(value['title']) &&
    localized(value['summary']) &&
    references(value['related']) &&
    Array.isArray(value['updates']) &&
    value['updates'].length > 0 &&
    value['updates'].every(update) &&
    new Set(value['updates'].map((entry) => entry.id)).size === value['updates'].length
  );
}

export const MAX_PERSONAL_QUEST_COPY_BYTES = 2 * 1024 * 1024;

export function readPersonalQuestCopy(
  value: unknown,
  campaignId: string,
  ownerId: string,
): ReadonlyArray<Quest> {
  if (
    !object(value) ||
    value['schema'] !== 'questkeeper-owner-quests' ||
    value['version'] !== 1 ||
    value['campaignId'] !== campaignId ||
    value['ownerId'] !== ownerId ||
    !Array.isArray(value['quests']) ||
    value['quests'].length === 0 ||
    !value['quests'].every((quest) => isOwnerQuest(quest, ownerId)) ||
    new Set(value['quests'].map((quest) => quest.id)).size !== value['quests'].length
  ) {
    throw new Error('Invalid personal quest copy.');
  }
  return value['quests'];
}
