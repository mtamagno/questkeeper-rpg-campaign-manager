import { readFile, realpath, stat, writeFile } from 'node:fs/promises';
import { resolve, relative, isAbsolute, sep } from 'node:path';
import { stagedImportId } from './staged-import.mjs';
export const unknownRights = {
  attribution: 'Source archive; review required',
  redistribution: 'unknown',
};
export function archiveStage(adapter, identity) {
  if (typeof identity !== 'string' || !identity.trim())
    throw Error('Supply a stable sourceIdentity.');
  return {
    version: 1,
    sourceIdentity: identity,
    adapter: { id: adapter, version: '1' },
    stagedAt: new Date().toISOString(),
    sources: [],
    records: [],
  };
}
export function archiveRow(stage, kind, key, file) {
  const id = stagedImportId(stage.adapter.id, stage.sourceIdentity, kind, key);
  if (!stage.sources.some((s) => s.id === file)) stage.sources.push({ id: file, label: file });
  const row = { kind, id, sourceKey: key, values: {}, links: {} };
  stage.records.push(row);
  return row;
}
export function value(file, pointer, raw, rights) {
  return {
    raw,
    value: raw,
    state: 'mapped',
    source: { id: file, pointer },
    transformation: 'literal local import',
    ...(rights ? { rights } : {}),
  };
}
export function issue(row, file, key, raw, reason) {
  row.values[key] = { ...value(file, key, raw), state: 'unmapped', reason };
}
export async function localFile(folder, name, limit = 8 * 1024 * 1024) {
  if (typeof name !== 'string' || isAbsolute(name) || /^[a-z][a-z0-9+.-]*:|\\/i.test(name))
    throw Error('Use a relative local file.');
  const root = await realpath(folder),
    file = await realpath(resolve(root, name)),
    rel = relative(root, file);
  if (rel === '..' || rel.startsWith('..' + sep) || isAbsolute(rel))
    throw Error('File is outside the archive.');
  const s = await stat(file);
  if (!s.isFile() || s.size > limit)
    throw Error('File is missing or exceeds the size limit: ' + name);
  return readFile(file);
}
export async function stageCommand(adapter) {
  try {
    const [folder, config, out] = process.argv.slice(2);
    const stage = await adapter(folder, JSON.parse(await readFile(config, 'utf8')));
    await writeFile(out, JSON.stringify(stage, null, 2), { flag: 'wx', mode: 0o600 });
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
