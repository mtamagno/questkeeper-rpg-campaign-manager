import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { currentQuestUpdate, QUEST_STATES } from './quest-contract.mjs';

const reviewKey = randomBytes(32);
const terminal = new Set(['completed', 'failed', 'abandoned']);

export function questProposalToken(campaignId, language, proposal) {
  return createHmac('sha256', reviewKey)
    .update(JSON.stringify([campaignId, language, proposal]))
    .digest('hex');
}

export function requireQuestProposalToken(campaignId, language, proposal, token) {
  const valid = questProposalToken(campaignId, language, proposal);
  if (
    !/^[a-f0-9]{64}$/.test(token ?? '') ||
    !timingSafeEqual(Buffer.from(valid, 'hex'), Buffer.from(token, 'hex'))
  ) {
    throw new Error('Review the original quest proposal again before applying it.');
  }
}

function reviewValue(value, label, limit, required = true) {
  const text = typeof value === 'string' ? value.trim() : '';
  if ((required && !text) || text.length > limit) {
    throw new Error(
      label + ' must contain ' + (required ? '1 to ' : 'up to ') + limit + ' characters.',
    );
  }
  return text;
}

function sourceKey(proposal) {
  const excerpt = proposal.evidence.normalize('NFKC').replace(/\s+/gu, ' ').trim().toLowerCase();
  return createHash('sha256').update(excerpt).digest('hex');
}

function combineReferences(left, right) {
  return [
    ...new Map([...left, ...right].map((item) => [item.kind + ':' + item.id, item])).values(),
  ];
}

/** Convert the reviewed input into a normal quest record while holding the campaign write lock. */
export function prepareQuestProposal(campaign, { proposal, language, edits, sessionDate }) {
  const registry = campaign.localeContract.registry;
  const primary = registry.defaultLocale;
  if (!registry.locales.some(({ tag }) => tag === language)) {
    throw new Error('Choose a configured campaign language for this quest proposal.');
  }
  const key = sourceKey(proposal);
  const existing = (campaign.quests ?? []).find((quest) => quest.id === proposal.questId);
  const isCreate = proposal.operation === 'create';
  const duplicates = isCreate
    ? (campaign.quests ?? []).find((quest) => quest.reviewEvidenceIds?.includes(key))
    : existing?.reviewEvidenceIds?.includes(key)
      ? existing
      : undefined;
  if (duplicates) return { duplicate: duplicates };

  if (
    !isCreate &&
    (!existing || existing.scope !== proposal.scope || existing.audience !== 'party')
  ) {
    throw new Error('The quest changed or is no longer available for this proposal.');
  }
  const current = existing && currentQuestUpdate(existing);
  if (
    !isCreate &&
    (!current ||
      terminal.has(current.state) ||
      current.id !== proposal.baseUpdateId ||
      current.state !== proposal.baseState)
  ) {
    throw new Error(
      'The quest history changed. Generate fresh proposals before applying this one.',
    );
  }
  if (proposal.operation === 'link') {
    const related = combineReferences(existing.related ?? [], proposal.references);
    if (related.length === (existing.related ?? []).length) return { duplicate: existing };
    return {
      previousId: existing.id,
      entity: {
        ...existing,
        related,
        reviewEvidenceIds: [...(existing.reviewEvidenceIds ?? []), key],
      },
    };
  }

  const state = String(edits.state ?? proposal.state);
  if (
    !QUEST_STATES.includes(state) ||
    (isCreate && !['rumour', 'active'].includes(state)) ||
    (proposal.operation === 'close' ? !terminal.has(state) : terminal.has(state))
  ) {
    throw new Error('Choose a valid quest state for this operation.');
  }
  if (proposal.operation === 'close' && edits.outcomeConfirmed !== true) {
    throw new Error('Confirm the notes explicitly support this outcome.');
  }
  if (isCreate && proposal.scope === 'character' && edits.ownershipConfirmed !== true) {
    throw new Error('Confirm the notes explicitly support these quest owners.');
  }
  const progress = reviewValue(edits.progress, 'Quest progress', 1000);
  const nextObjective = reviewValue(edits.nextObjective, 'Next objective', 500, false);
  const recordedAt = String(sessionDate ?? '');
  const parsedDate = new Date(recordedAt + 'T00:00:00Z');
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(recordedAt) ||
    !Number.isFinite(parsedDate.getTime()) ||
    parsedDate.toISOString().slice(0, 10) !== recordedAt
  ) {
    throw new Error('Enter a valid session date before applying this proposal.');
  }
  if (current && recordedAt < current.recordedAt.slice(0, 10)) {
    throw new Error('The proposed update predates the current quest update.');
  }
  const updateId = 'review-' + key;
  const consequence = String(edits.consequence ?? proposal.consequence ?? '')
    .trim()
    .slice(0, 500);
  const commitmentType = edits.commitmentType ?? proposal.commitmentType;
  const revision = {
    ...(consequence ? { consequence: { [language]: consequence } } : {}),
    id: updateId,
    // Preserve the submitted date in a sortable timestamp; late updates on that day sort after the prior entry.
    recordedAt: current?.recordedAt.startsWith(recordedAt)
      ? new Date(Date.parse(current.recordedAt) + 1).toISOString()
      : recordedAt,
    state,
    progress: { [language]: progress },
    nextObjective: { [language]: nextObjective },
    evidence: proposal.references,
  };

  if (existing) {
    return {
      previousId: existing.id,
      entity: {
        ...existing,
        updates: [...existing.updates, revision],
        reviewEvidenceIds: [...(existing.reviewEvidenceIds ?? []), key],
      },
    };
  }

  const title = { [language]: reviewValue(edits.title, 'Quest title', 180) };
  const summary = { [language]: reviewValue(edits.summary, 'Quest summary', 1000) };
  if (language !== primary) {
    title[primary] = reviewValue(edits.primaryTitle, 'Quest title in ' + primary, 180);
    summary[primary] = reviewValue(edits.primarySummary, 'Quest summary in ' + primary, 1000);
  }
  return {
    entity: {
      schemaVersion: 1,
      scope: proposal.scope,
      ...(['promise', 'obligation'].includes(commitmentType)
        ? { commitment: { type: commitmentType } }
        : {}),
      ownerCharacterIds: proposal.ownerCharacterIds,
      audience: proposal.scope === 'character' ? 'owners' : 'party',
      importance: 'standard',
      title,
      summary,
      related: proposal.references,
      updates: [revision],
      reviewEvidenceIds: [key],
    },
  };
}
