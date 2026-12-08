import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { inspectEventLedger } from './event-assertions.mjs';

const fields = {
  npc: ['name', 'role', 'encounter'],
  location: ['name', 'description', 'encounter'],
  session: ['title', 'date'],
  relationship: ['description', 'opinion'],
  quest: ['title', 'promise', 'status'],
};
const nonempty = (v) => typeof v === 'string' && !!v.trim();
const normalized = (s) => s.normalize('NFKC').trim().toLowerCase();

/** Private editorial output only. Exact citations come from the reviewed ledger, never from model text. */
export function proposeWorld(ledger, input) {
  inspectEventLedger(ledger);
  if (
    input.campaignId !== ledger.campaignId ||
    !Array.isArray(input.entities) ||
    (input.edits !== undefined && !Array.isArray(input.edits))
  )
    throw Error('Supply this campaign’s entity index and edits.');
  const origin = input.provider;
  if (
    origin &&
    (![origin.name, origin.model, origin.reviewedBy].every(nonempty) || origin.consent !== true)
  )
    throw Error('Record provider, model, reviewer and consent.');
  const provenance = origin
    ? { name: origin.name, model: origin.model, reviewedBy: origin.reviewedBy, consent: true }
    : { name: 'manual' };
  const evidence = new Map();
  for (const event of ledger.events)
    for (const c of event.assertions) {
      if (c.supersedes) evidence.delete(c.supersedes);
      if (c.kind !== 'withdrawal') evidence.set(c.id, c);
    }
  // An omitted edit list builds a first pass from reviewed event participants.
  // Leave the field mapping open if the source cannot identify the entity or operation.
  const edits =
    input.edits ??
    ledger.events.flatMap((event) =>
      event.assertions
        .filter((c) => evidence.has(c.id))
        .flatMap((c) => {
          const subjects = [...new Set([...event.actors, ...event.places])];
          return (subjects.length ? subjects : [event.id]).map((subject) => {
            const match = input.entities.find((entity) => entity.id === subject);
            return {
              kind: match?.kind ?? (event.places.includes(subject) ? 'location' : 'unclassified'),
              name: match?.name ?? subject,
              targetId: match?.id,
              field: 'encounter',
              after: c.statement,
              claimId: c.id,
              uncertainty: 'Confirm the subject and interpretation of this evidence.',
            };
          });
        }),
    );
  const ops = edits.map((edit) => {
    const claim = evidence.get(edit.claimId);
    if (
      !claim ||
      !nonempty(edit.field) ||
      !nonempty(edit.name) ||
      !nonempty(edit.kind) ||
      !Object.hasOwn(edit, 'after')
    )
      throw Error('A proposed field needs a name, value and current evidence.');
    const candidates = input.entities.filter(
      (entity) =>
        entity.kind === edit.kind &&
        (entity.id === edit.targetId || normalized(entity.name) === normalized(edit.name)),
    );
    const explicit = candidates.find((entity) => entity.id === edit.targetId);
    const target =
      explicit ?? (!edit.targetId && candidates.length === 1 ? candidates[0] : undefined);
    const supported = Object.hasOwn(fields, edit.kind) && fields[edit.kind].includes(edit.field);
    const concerns = [];
    if (!supported) concerns.push('unsupported-field');
    if (edit.targetId && !explicit) concerns.push('unknown-target');
    if (!target && candidates.length > 1) concerns.push('ambiguous-target');
    if (
      claim.confidence === 'unknown' ||
      claim.confidence === 'low' ||
      ['contradiction', 'theory', 'unknown', 'belief'].includes(claim.kind)
    )
      concerns.push('uncertain-evidence');
    if (nonempty(edit.uncertainty)) concerns.push(edit.uncertainty);
    return {
      operation: !supported
        ? 'unmapped'
        : target
          ? 'propose-change'
          : candidates.length || edit.targetId
            ? 'resolve-target'
            : 'propose-new',
      kind: edit.kind,
      name: edit.name,
      field: edit.field,
      targetId: target?.id ?? null,
      candidates: candidates.map((c) => c.id),
      before: target?.values?.[edit.field] ?? null,
      after: edit.after,
      concerns,
      evidence: {
        id: claim.id,
        statement: claim.statement,
        kind: claim.source.kind,
        locator: claim.source.locator,
        confidence: claim.confidence,
        audience: claim.audience,
        sourceAudience: claim.source.audience,
      },
      review: 'pending',
    };
  });
  return { version: 1, campaignId: ledger.campaignId, provenance, operations: ops };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [ledgerPath, inputPath, out] = process.argv.slice(2);
    const read = async (p) => JSON.parse(await readFile(p, 'utf8'));
    await writeFile(
      out,
      JSON.stringify(proposeWorld(await read(ledgerPath), await read(inputPath)), null, 2) + '\n',
      { flag: 'wx', mode: 0o600 },
    );
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
