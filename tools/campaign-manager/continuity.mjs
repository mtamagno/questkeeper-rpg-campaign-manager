import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { inspectEventLedger } from './event-assertions.mjs';

const nonempty = (value) => typeof value === 'string' && !!value.trim();
const stamp = (value) =>
  /^[0-9]{4}-[0-9]{2}-[0-9]{2}T/.test(value) &&
  Number.isFinite(Date.parse(value)) &&
  new Date(value).toISOString() === value;
const states = new Set(['dismiss', 'defer', 'confirm', 'correct']);
const kinds = new Set(['identity', 'location', 'fact', 'interval']);

// Local GM editorial view. Reviews and observations live outside the campaign bundle.
export function reviewContinuity(ledger, annotations) {
  inspectEventLedger(ledger);
  if (annotations.version !== 1 || annotations.campaignId !== ledger.campaignId)
    throw new Error('Review file must match this campaign and format');
  const claims = new Map(ledger.events.flatMap((event) => event.assertions.map((a) => [a.id, a])));
  const evidence = (id) => {
    const claim = claims.get(id);
    if (!claim) throw new Error('Unknown assertion: ' + id);
    return { id, source: claim.source, statement: claim.statement };
  };
  const observations = annotations.observations ?? [];
  const findings = [];
  const add = (rule, level, rows) => {
    const sorted = rows.toSorted((a, b) => (a.claim < b.claim ? -1 : a.claim > b.claim ? 1 : 0));
    const citations = sorted.map((row) => evidence(row.claim));
    const key = createHash('sha256')
      .update(JSON.stringify([ledger.campaignId, rule, sorted, citations]))
      .digest('hex');
    findings.push({ key, rule, level, citations });
  };
  const buckets = new Map();
  for (const row of observations) {
    evidence(row.claim);
    if (
      !kinds.has(row.kind) ||
      !nonempty(row.subject) ||
      !nonempty(row.value) ||
      (row.kind === 'fact' && !nonempty(row.property))
    )
      throw new Error('Invalid indexed observation');
    for (const key of ['start', 'end'])
      if (row[key] != null && !stamp(row[key]))
        throw new Error('Use exact UTC instants or omit uncertain dates');
    if (row.start && row.end && row.end < row.start) {
      add('end-before-start', 'deterministic', [row]);
      continue;
    }
    const key = JSON.stringify([
      row.kind,
      row.kind === 'identity' ? row.value.toLowerCase() : row.subject,
      row.property ?? '',
    ]);
    const prior = buckets.get(key) ?? [];
    for (const other of prior) {
      if (row.claim === other.claim) continue;
      if (row.kind === 'identity' && row.subject !== other.subject)
        add('possible-shared-identity', 'heuristic', [other, row]);
      // Half-open intervals: adjacent visits are legitimate. Unknown dates cannot prove overlap.
      const simultaneous =
        row.start &&
        row.end &&
        other.start &&
        other.end &&
        row.start < row.end &&
        other.start < other.end &&
        row.start < other.end &&
        other.start < row.end;
      if (simultaneous && row.value !== other.value && ['fact', 'location'].includes(row.kind))
        add(row.kind === 'fact' ? 'conflicting-accounts' : 'overlapping-places', 'heuristic', [
          other,
          row,
        ]);
    }
    prior.push(row);
    buckets.set(key, prior);
  }
  const decisions = new Map();
  for (const d of annotations.reviews ?? []) {
    if (
      !/^[a-f0-9]{64}$/.test(d.key) ||
      !states.has(d.action) ||
      !nonempty(d.reason) ||
      !nonempty(d.reviewer)
    )
      throw new Error('Review needs a finding key, action, reviewer and reason');
    decisions.set(d.key, d);
  }
  const links = (annotations.links ?? []).map(({ from, to, kind, reason, reviewer }) => {
    if (
      from === to ||
      !['decision', 'promise', 'consequence'].includes(kind) ||
      !nonempty(reason) ||
      !nonempty(reviewer)
    )
      throw new Error('Link needs distinct assertions, kind, reviewer and reason');
    return { from: evidence(from), to: evidence(to), kind, reason, reviewer };
  });
  return {
    pending: findings.filter((f) => !decisions.has(f.key)),
    reviewed: findings
      .filter((f) => decisions.has(f.key))
      .map((f) => ({ ...f, decision: decisions.get(f.key) })),
    links,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [ledger, annotations] = await Promise.all(
      process.argv.slice(2).map(async (p) => JSON.parse(await readFile(p, 'utf8'))),
    );
    console.log(JSON.stringify(reviewContinuity(ledger, annotations), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
