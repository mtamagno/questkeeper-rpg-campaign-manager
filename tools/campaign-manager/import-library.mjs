import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readdir, readFile, open, link, rm, statfs } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { inspectStagedImport } from './staged-import.mjs';

const hash = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const empty = { revision: 0, records: [], receipt: null };
const filename = (n) => String(n).padStart(10, '0') + '.json';
const fail = (message) => {
  throw Error(message);
};
export function libraryPath(campaign) {
  if (typeof campaign !== 'string' || !/^[a-z0-9][a-z0-9-]{0,80}$/.test(campaign))
    fail('Choose a campaign ID.');
  return join(homedir(), '.questkeeper', 'import-library', campaign);
}
async function revision(root, n) {
  if (n === 0) return empty;
  const { data, checksum } = JSON.parse(await readFile(join(root, filename(n)), 'utf8'));
  if (data.revision !== n || hash(data) !== checksum)
    fail('Damaged snapshot. Restore the private library from backup.');
  return data;
}
export async function readLibrary(root) {
  let names;
  try {
    names = await readdir(root);
  } catch (error) {
    if (error.code === 'ENOENT') return empty;
    throw error;
  }
  const latest = names
    .filter((s) => /^\d{10}\.json$/.test(s))
    .sort()
    .at(-1);
  return revision(root, latest ? Number.parseInt(latest, 10) : 0);
}
export function previewImport(current, stage, decisions = {}) {
  const findings = inspectStagedImport(stage);
  const records = new Map(current.records.map((r) => [r.id, r]));
  const changes = [],
    problems = [],
    renames = new Map();
  for (const row of stage.records) {
    const d = Object.hasOwn(decisions, row.id) ? decisions[row.id] : {};
    if (d.action === 'rename') {
      if (!/^[a-z0-9][a-z0-9-]{0,100}$/.test(d.id) || stage.records.some((r) => r.id === d.id))
        fail('Choose a distinct destination ID.');
      renames.set(row.id, d.id);
    }
  }
  if (new Set(renames.values()).size !== renames.size) fail('Two renames share a destination.');
  for (const [index, row] of stage.records.entries()) {
    const id = renames.get(row.id) ?? row.id;
    const d = Object.hasOwn(decisions, row.id) ? decisions[row.id] : {};
    const before = records.get(id);
    const fields = Object.entries(row.values);
    const omitted = fields
      .filter(([, v]) => v.state !== 'mapped')
      .map(([name, v]) => ({ name, reason: v.reason }));
    const values = Object.fromEntries(fields.filter(([, v]) => v.state === 'mapped'));
    const links = Object.fromEntries(
      Object.entries(row.links ?? {}).map(([k, v]) => [k, renames.get(v) ?? v]),
    );
    const next = {
      id,
      kind: row.kind,
      sourceIdentity: stage.sourceIdentity,
      sourceKey: row.sourceKey,
      adapter: stage.adapter,
      values,
      links,
    };
    let action = d.action ?? (!before ? 'add' : hash(before) === hash(next) ? 'keep' : 'conflict');
    if (!['add', 'keep', 'skip', 'replace', 'merge', 'rename', 'conflict'].includes(action))
      fail('Unknown import decision.');
    if (action !== 'skip' && !(action === 'keep' && before)) {
      if (
        action === 'keep' ||
        action === 'conflict' ||
        (action === 'add' && before) ||
        (action === 'rename' && before && hash(before) !== hash(next))
      )
        problems.push(id + ': choose keep, replace, merge, rename or skip.');
      for (const issue of findings.filter(
        (f) => f.index === index && !['unmapped', 'ambiguous', 'invalid'].includes(f.code),
      ))
        problems.push(id + ': ' + issue.code + ' ' + (issue.field ?? ''));
      if (!Object.keys(values).length)
        problems.push(id + ': no importable fields; skip this record.');
      if (omitted.length && d.omitUnmapped !== true) problems.push(id + ': review omissions.');
      if (action === 'merge' && before) {
        next.values = { ...before.values, ...next.values };
        next.links = { ...before.links, ...next.links };
      }
      records.set(id, next);
    }
    changes.push({ id, action, omitted });
  }
  for (const record of records.values())
    for (const target of Object.values(record.links))
      if (!records.has(target)) problems.push(record.id + ': missing target ' + target);
  const after = [...records.values()];
  const bytes = Buffer.byteLength(JSON.stringify(after));
  const plan = {
    revision: current.revision,
    source: stage.sourceIdentity,
    adapter: stage.adapter,
    changes,
    problems,
    bytes,
  };
  return { ...plan, digest: hash([stage, decisions, plan, after]), after };
}
export function checkImportSpace(available, bytes) {
  if (available < bytes + 65536) fail('Insufficient disk space for a complete snapshot.');
}
async function publishRevision(root, current, records, receipt) {
  await mkdir(root, { recursive: true, mode: 0o700 });
  const data = { revision: current.revision + 1, records, receipt };
  const body = JSON.stringify({ data, checksum: hash(data) });
  const disk = await statfs(root);
  checkImportSpace(disk.bavail * disk.bsize, Buffer.byteLength(body));
  const tmp = join(root, randomUUID() + '.pending');
  const f = await open(tmp, 'wx', 0o600);
  try {
    try {
      await f.writeFile(body);
      await f.sync();
    } finally {
      await f.close();
    }
    try {
      await link(tmp, join(root, filename(data.revision)));
    } catch (e) {
      if (e.code === 'EEXIST') fail('Library changed. Preview again.');
      throw e;
    }
  } finally {
    await rm(tmp, { force: true });
  }
  return data;
}
export async function applyImport(root, stage, choices, approved) {
  const current = await readLibrary(root);
  if (current.receipt?.digest === approved && current.receipt.input === hash([stage, choices]))
    return current;
  const plan = previewImport(current, stage, choices);
  if (plan.digest !== approved || plan.problems.length)
    fail('Stale plan or unresolved conflicts. Preview again.');
  if (hash(current.records) === hash(plan.after)) return current;
  return publishRevision(root, current, plan.after, {
    digest: approved,
    input: hash([stage, choices]),
    source: plan.source,
    adapter: plan.adapter,
    changes: plan.changes,
    previous: current.revision,
    time: new Date().toISOString(),
  });
}
async function undoStates(root, expected) {
  const current = await readLibrary(root);
  if (current.revision !== expected || !current.receipt?.digest)
    fail('Later edits or a rollback exist. Review the current revision first.');
  const prior = await revision(root, current.receipt.previous);
  return { current, prior };
}
export async function previewUndo(root, expected) {
  const { current, prior } = await undoStates(root, expected);
  const old = new Map(prior.records.map((r) => [r.id, r]));
  return {
    revision: expected,
    restoreFrom: prior.revision,
    removed: current.records.filter((r) => !old.has(r.id)).map((r) => r.id),
    restored: current.records
      .filter((r) => old.has(r.id) && hash(r) !== hash(old.get(r.id)))
      .map((r) => r.id),
  };
}
export async function undoImport(root, expected) {
  const { current, prior } = await undoStates(root, expected);
  return publishRevision(root, current, prior.records, {
    undo: expected,
    previous: current.revision,
    time: new Date().toISOString(),
  });
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    const [action, campaign, file, decisionFile, approval] = process.argv.slice(2);
    const root = libraryPath(campaign);
    const read = async (p) => JSON.parse(await readFile(p, 'utf8'));
    if (action === 'list') console.log(JSON.stringify(await readLibrary(root), null, 2));
    else if (action === 'preview-undo')
      console.log(JSON.stringify(await previewUndo(root, Number(file)), null, 2));
    else if (action === 'undo') console.log((await undoImport(root, Number(file))).receipt);
    else if (action === 'preview' || action === 'apply') {
      const stage = await read(file),
        choices = decisionFile && decisionFile !== '-' ? await read(decisionFile) : {};
      if (action === 'preview') {
        const { after, ...summary } = previewImport(await readLibrary(root), stage, choices);
        console.log(JSON.stringify(summary, null, 2));
      } else console.log((await applyImport(root, stage, choices, approval)).receipt);
    } else fail('Use preview, apply, list, preview-undo or undo.');
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
