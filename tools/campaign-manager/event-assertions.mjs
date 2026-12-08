import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { stagedImportId } from './staged-import.mjs';

const audiences = new Set(['public', 'party', 'gm']);
const kinds = new Set([
  'canon',
  'belief',
  'theory',
  'contradiction',
  'correction',
  'unknown',
  'withdrawal',
]);
const sources = new Set([
  'manual',
  'session',
  'relationship',
  'transcript',
  'image',
  'import',
  'ai',
]);

function requireValue(condition, reason) {
  if (!condition) throw new TypeError(reason);
}

function text(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function localized(value) {
  return (
    text(value) ||
    (value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      Object.keys(value).length > 0 &&
      Object.values(value).every(text))
  );
}

function audience(value) {
  return (
    audiences.has(value) ||
    (typeof value === 'string' && /^character:[a-z0-9][a-z0-9-]*$/.test(value))
  );
}

function timestamp(value) {
  return (
    text(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value
  );
}

/** Validate the local, append-only evidence ledger. Nothing here authorizes publication. */
export function inspectEventLedger(ledger) {
  requireValue(
    ledger?.version === 1 && text(ledger.campaignId) && Array.isArray(ledger.events),
    'Invalid ledger header',
  );
  const eventIds = new Set();
  const claimIds = new Set();
  for (const event of ledger.events) {
    requireValue(text(event.id) && !eventIds.has(event.id), 'Duplicate or missing event ID');
    eventIds.add(event.id);
    for (const field of ['actors', 'places']) {
      requireValue(Array.isArray(event[field]) && event[field].every(text), 'Invalid ' + field);
    }
    requireValue(event.worldTime === null || localized(event.worldTime), 'Invalid in-world time');
    requireValue(
      Array.isArray(event.assertions) && event.assertions.length,
      'Event needs testimony',
    );
    const history = new Map();
    for (const claim of event.assertions) {
      requireValue(text(claim.id) && !claimIds.has(claim.id), 'Duplicate or missing assertion ID');
      requireValue(
        kinds.has(claim.kind) && text(claim.author) && timestamp(claim.recordedAt),
        'Invalid testimony metadata',
      );
      requireValue(
        audience(claim.audience) && ['unknown', 'low', 'medium', 'high'].includes(claim.confidence),
        'Invalid audience or confidence',
      );
      requireValue(localized(claim.statement), 'Missing statement or withdrawal reason');
      if (claim.learnedAt !== undefined && claim.learnedAt !== null)
        requireValue(timestamp(claim.learnedAt), 'Invalid acquisition timestamp');
      const source = claim.source;
      requireValue(
        sources.has(source?.kind) && text(source.locator) && audience(source.audience),
        'Invalid source reference',
      );
      requireValue(
        source.kind === 'manual' || text(source.reviewedBy),
        'A non-manual source needs an explicit reviewer',
      );
      if (claim.supersedes !== undefined || ['correction', 'withdrawal'].includes(claim.kind)) {
        const previous = history.get(claim.supersedes);
        requireValue(
          previous && previous.recordedAt <= claim.recordedAt,
          'Correction requires an earlier assertion in this event',
        );
      }
      claimIds.add(claim.id);
      history.set(claim.id, claim);
    }
  }
  return ledger;
}

/**
 * A local editorial preview. The caller must acquire the viewer grant separately.
 * Exclude event-level labels and actor/source IDs which may identify hidden people.
 */
export function knowledgeAt(ledger, viewer, cutoff, onVisible) {
  inspectEventLedger(ledger);
  requireValue(audience(viewer) && timestamp(cutoff), 'Supply a valid viewer and UTC cutoff');
  const permits = (scope) =>
    viewer === 'gm' ||
    scope === 'public' ||
    scope === viewer ||
    (scope === 'party' && viewer.startsWith('character:'));
  const facts = [];
  for (const event of ledger.events) {
    const current = new Map();
    const removed = new Set();
    for (const claim of event.assertions) {
      // Inspect recording AND acquisition times: backdated edits cannot leak into past views.
      const learned = claim.learnedAt === undefined ? claim.recordedAt : claim.learnedAt;
      if (
        !learned ||
        learned > cutoff ||
        claim.recordedAt > cutoff ||
        !permits(claim.audience) ||
        !permits(claim.source.audience)
      )
        continue;
      if (claim.supersedes) removed.add(claim.supersedes);
      if (claim.kind !== 'withdrawal')
        current.set(claim.id, {
          kind: claim.kind,
          statement: claim.statement,
          confidence: claim.confidence,
          learnedAt: learned,
          recordedAt: claim.recordedAt,
          source: { kind: claim.source.kind, locator: claim.source.locator },
        });
    }
    for (const [id, fact] of current) {
      if (removed.has(id)) continue;
      facts.push(fact);
      onVisible?.(id, fact);
    }
  }
  return { cutoff, viewer, facts, datePolicy: 'Unknown acquisition dates are omitted.' };
}

/** Snapshot existing reviewed records on demand. No mutation or automatic canonization. */
export function legacyEventLedger({
  campaignId,
  sessions,
  relationships = [],
  reviewer,
  recordedAt,
}) {
  requireValue(text(reviewer) && timestamp(recordedAt), 'Supply reviewer and actual review time');
  const events = new Map();
  function append(kind, recordKey, locator, statement, actors, worldTime, claimKind) {
    const id = stagedImportId('legacy-evidence-v1', campaignId, kind, recordKey);
    if (!events.has(id)) events.set(id, { id, actors, places: [], worldTime, assertions: [] });
    const event = events.get(id);
    event.assertions.push({
      id: id + '-account-' + (event.assertions.length + 1),
      kind: claimKind,
      author: reviewer,
      recordedAt,
      audience: 'gm',
      confidence: 'unknown',
      statement: structuredClone(statement),
      source: { kind, locator, reviewedBy: reviewer, audience: 'gm' },
    });
  }
  for (const session of sessions) {
    for (const [index, event] of (session.keyEvents ?? []).entries()) {
      const locator = session.id + '/keyEvents/' + index;
      append('session', locator, locator, event.description, [], session.date || null, 'canon');
    }
  }
  for (const [index, bond] of relationships.entries()) {
    const locator = JSON.stringify([bond.sourceId, bond.targetId]);
    append(
      'relationship',
      locator,
      'relationships/' + index + '/' + locator,
      bond.description,
      [bond.sourceId, bond.targetId],
      null,
      'belief',
    );
  }
  return inspectEventLedger({ version: 1, campaignId, events: [...events.values()] });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [command, sourcePath, destinationPath, reviewer] = process.argv.slice(2);
    if (command === 'as-of') {
      console.log(
        JSON.stringify(
          knowledgeAt(JSON.parse(await readFile(sourcePath, 'utf8')), destinationPath, reviewer),
          null,
          2,
        ),
      );
    } else if (command === 'inspect') {
      const ledger = inspectEventLedger(JSON.parse(await readFile(sourcePath, 'utf8')));
      console.log('Validated events:', ledger.events.length);
    } else if (command === 'snapshot' && destinationPath && reviewer) {
      const bundle = JSON.parse(await readFile(sourcePath, 'utf8'));
      if (bundle.format !== 'campaign-companion-bundle' || bundle.version !== 1)
        throw new TypeError('Expected a v1 Manager campaign export');
      const ledger = legacyEventLedger({
        campaignId: bundle.manifestEntry.id,
        sessions: bundle.sessions,
        relationships: [...(bundle.partyRelationships ?? []), ...(bundle.npcRelationships ?? [])],
        reviewer,
        recordedAt: new Date().toISOString(),
      });
      await writeFile(destinationPath, JSON.stringify(ledger, null, 2) + '\n', {
        flag: 'wx',
        mode: 0o600,
      });
      console.log('Saved private snapshot. Events:', ledger.events.length);
    } else
      throw new Error(
        'Use as-of LEDGER VIEWER UTC, inspect LEDGER or snapshot LOCAL-BUNDLE NEW-PRIVATE-FILE REVIEWER',
      );
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
