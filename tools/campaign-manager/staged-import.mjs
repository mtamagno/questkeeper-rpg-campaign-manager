import { createHash } from 'node:crypto';

export const STAGED_IMPORT_VERSION = 1;
const kinds = [
  'person',
  'character',
  'npc',
  'location',
  'session',
  'relationship',
  'media',
  'note',
];
const valueStates = ['mapped', 'unmapped', 'ambiguous', 'invalid'];
const reuseStates = ['permitted', 'restricted', 'unknown'];

function check(test, path, message) {
  if (!test) throw new TypeError(`${path}: ${message}`);
}

function record(value, path) {
  check(
    value !== null && typeof value === 'object' && !Array.isArray(value),
    path,
    'expected object',
  );
}

function nonempty(value, path) {
  check(typeof value === 'string' && value.trim().length > 0, path, 'expected non-empty text');
}

function records(value, path) {
  check(Array.isArray(value), path, 'expected array');
  return value;
}

function timestamp(value, path) {
  check(
    typeof value === 'string' &&
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) &&
      Number.isFinite(Date.parse(value)) &&
      new Date(value).toISOString() === value,
    path,
    'use a UTC ISO timestamp with milliseconds',
  );
}

/** Stable through rearrangement, renames and adapter upgrades. */
export function stagedImportId(adapterId, sourceIdentity, kind, sourceKey) {
  const hash = createHash('sha256')
    .update(JSON.stringify([adapterId, sourceIdentity, kind, sourceKey]))
    .digest('hex');
  return `${kind}-${hash.slice(0, 24)}`;
}

/** Validates the wrapper and returns conflicts without losing source values. */
export function inspectStagedImport(stage) {
  record(stage, 'stage');
  check(stage.version === STAGED_IMPORT_VERSION, 'version', 'unsupported staged import version');
  record(stage.adapter, 'adapter');
  nonempty(stage.adapter.id, 'adapter.id');
  nonempty(stage.adapter.version, 'adapter.version');
  nonempty(stage.sourceIdentity, 'sourceIdentity');
  timestamp(stage.stagedAt, 'stagedAt');
  const sources = new Set();
  for (const [index, source] of records(stage.sources, 'sources').entries()) {
    const path = `sources[${index}]`;
    record(source, path);
    nonempty(source.id, path + '.id');
    nonempty(source.label, path + '.label');
    check(!sources.has(source.id), path + '.id', 'duplicate source descriptor');
    if (source.digest !== undefined) {
      check(/^[0-9a-f]{64}$/.test(source.digest), path + '.digest', 'expected SHA-256 digest');
    }
    if (source.recordedAt !== undefined) timestamp(source.recordedAt, path + '.recordedAt');
    sources.add(source.id);
  }
  const issues = [];
  const idCounts = new Map();
  const rows = records(stage.records, 'records');
  for (const [index, row] of rows.entries()) {
    const path = `records[${index}]`;
    record(row, path);
    check(kinds.includes(row.kind), path + '.kind', 'unsupported entity kind');
    nonempty(row.sourceKey, path + '.sourceKey');
    const id = stagedImportId(stage.adapter.id, stage.sourceIdentity, row.kind, row.sourceKey);
    check(row.id === id, path + '.id', 'ID does not match the stable source identity');
    idCounts.set(id, (idCounts.get(id) ?? 0) + 1);
    record(row.values, path + '.values');
    const values = Object.entries(row.values);
    if (row.kind === 'media') {
      check(values.length > 0, path + '.values', 'media requires a value with a rights record');
    }
    for (const [name, field] of values) {
      nonempty(name, path + '.values key');
      const fieldPath = `${path}.values.${name}`;
      record(field, fieldPath);
      check(valueStates.includes(field.state), fieldPath + '.state', 'unsupported mapping state');
      record(field.source, fieldPath + '.source');
      check(sources.has(field.source.id), fieldPath + '.source.id', 'unknown source descriptor');
      nonempty(field.source.pointer, fieldPath + '.source.pointer');
      nonempty(field.transformation, fieldPath + '.transformation');
      check(Object.hasOwn(field, 'raw'), fieldPath + '.raw', 'missing original value or reference');
      if (field.state === 'mapped') {
        check(Object.hasOwn(field, 'value'), fieldPath + '.value', 'missing mapped value');
      } else {
        nonempty(field.reason, fieldPath + '.reason');
        issues.push({ code: field.state, index, field: name });
      }
      if (field.rights !== undefined) {
        record(field.rights, fieldPath + '.rights');
        check(
          reuseStates.includes(field.rights.redistribution),
          fieldPath + '.rights.redistribution',
          'unknown redistribution status',
        );
        nonempty(field.rights.attribution, fieldPath + '.rights.attribution');
        if (field.rights.redistribution === 'permitted') {
          nonempty(field.rights.license, fieldPath + '.rights.license');
        }
      }
      if (row.kind === 'media' || name === 'prose') {
        check(field.rights !== undefined, fieldPath + '.rights', 'rights record required');
      }
    }
    if (row.links !== undefined) record(row.links, path + '.links');
    if (row.kind === 'relationship') {
      for (const direction of ['from', 'to'])
        nonempty(row.links?.[direction], path + '.' + direction);
    }
    for (const [field, target] of Object.entries(row.links ?? {})) {
      nonempty(target, path + '.links.' + field);
    }
  }
  for (const [index, row] of rows.entries()) {
    if (idCounts.get(row.id) > 1) issues.push({ code: 'duplicate-id', index });
    for (const [field, target] of Object.entries(row.links ?? {})) {
      const count = idCounts.get(target) ?? 0;
      if (count !== 1) {
        issues.push({
          code: count === 0 ? 'broken-reference' : 'ambiguous-reference',
          index,
          field,
        });
      }
    }
  }
  return issues;
}
