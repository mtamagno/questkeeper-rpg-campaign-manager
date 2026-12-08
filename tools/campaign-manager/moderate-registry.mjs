import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { openRegistry, checksum } from './package-registry.mjs';

const allowed = {
  listed: ['hidden', 'quarantined', 'delisted', 'revoked'],
  hidden: ['listed', 'quarantined', 'delisted', 'revoked'],
  quarantined: ['listed', 'delisted', 'revoked'],
  delisted: ['listed', 'revoked'],
  revoked: [],
};
export function applyModeration(registry, log) {
  const clean = structuredClone(registry);
  if (!Array.isArray(log)) throw new Error('Expected private decision log');
  for (const item of log) {
    const row = clean.records.find((r) => r.sha256 === item.pin);
    if (!row || row.state !== item.from || !allowed[row.state]?.includes(item.to))
      throw new Error('Invalid or stale disposition');
    if (
      ![item.caseId, item.reviewer, item.reason].every((v) => typeof v === 'string' && v.trim()) ||
      !['security', 'rights', 'conduct', 'quality'].includes(item.category) ||
      item.reviewer === item.reporter ||
      item.reviewer === item.subject
    )
      throw new Error('Independent review, case ID and private reason required');
    if (
      item.to === 'listed' &&
      (!item.secondReviewer ||
        [item.reviewer, item.subject, item.reporter].includes(item.secondReviewer))
    )
      throw new Error('Restoration requires a second independent reviewer');
    row.state = item.to;
  }
  return clean;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [snapshot, pin, decisions, newPath] = process.argv.slice(2);
    const registry = openRegistry(await readFile(snapshot), pin);
    const next = applyModeration(registry, JSON.parse(await readFile(decisions, 'utf8')));
    const bytes = Buffer.from(JSON.stringify(next, null, 2) + '\n');
    await writeFile(newPath, bytes, { flag: 'wx' });
    console.log('New snapshot SHA-256:', checksum(bytes));
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
