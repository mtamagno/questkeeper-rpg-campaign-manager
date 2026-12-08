import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { isDeepStrictEqual } from 'node:util';
import { pathToFileURL } from 'node:url';
import { inspectExtensionManifest } from './extension-manifest.mjs';
import { reviewPinnedExtension } from './extension-lifecycle.mjs';

export const checksum = (bytes) => createHash('sha256').update(bytes).digest('hex');
const digest = /^[a-f0-9]{64}$/;
const channels = ['curated', 'community', 'local'];
const states = ['listed', 'hidden', 'quarantined', 'delisted', 'revoked'];
export function openRegistry(bytes, trustedDigest) {
  if (!digest.test(trustedDigest) || checksum(bytes) !== trustedDigest)
    throw new Error('Untrusted registry snapshot');
  const registry = JSON.parse(bytes);
  if (registry.version !== 1 || !Array.isArray(registry.records))
    throw new Error('Unknown registry format');
  const keys = new Set();
  for (const record of registry.records) {
    const m = record.manifest;
    const key = m?.id + '@' + m?.version;
    if (
      keys.has(key) ||
      !digest.test(record.sha256) ||
      !channels.includes(record.channel) ||
      !states.includes(record.state)
    )
      throw new Error('Invalid registry entry ' + key);
    inspectExtensionManifest(m, {
      hostVersion: m.questkeeper.min,
      dependencies: record.dependencies,
    });
    if (
      !Array.isArray(record.rights) ||
      !record.rights.length ||
      new Set(record.rights.map((file) => file?.path)).size !== record.rights.length ||
      record.rights.some(
        (f) => ![f.path, f.license, f.source].every((v) => typeof v === 'string' && v.trim()),
      )
    )
      throw new Error('Missing per-file rights');
    keys.add(key);
  }
  return registry;
}
export function searchRegistry(registry, { query = '', license, source, channel } = {}) {
  return registry.records
    .filter(
      (r) =>
        r.state === 'listed' &&
        (channel ? r.channel === channel : r.channel !== 'local') &&
        (!license ||
          (r.rights.every((f) => f.license === license) && r.manifest.license === license)) &&
        (!source ||
          r.manifest.provenance.source === source ||
          r.rights.some((f) => f.source === source)) &&
        (r.manifest.name + ' ' + r.manifest.id).toLowerCase().includes(query.toLowerCase()),
    )
    .map(({ manifest, sha256, rights, channel, state }) => ({
      manifest,
      sha256,
      rights,
      channel,
      state,
      reportGuide:
        'https://github.com/mtamagno/questkeeper-rpg-campaign-manager/blob/main/docs/SHOWCASE-REPORTS.md',
    }));
}
export function previewRegistryPackage(registry, id, version, bytes, environment, installed) {
  const r = registry.records.find(
    (row) => row.manifest.id === id && row.manifest.version === version,
  );
  const archive = { format: 1, id, records: installed?.records ?? [] };
  const recovery = 'Keep the local archive. Export readable records using extension-lifecycle.mjs.';
  if (!r || r.state !== 'listed')
    return { mode: 'read-only', reason: r?.state ?? 'absent', recovery };
  const result = reviewPinnedExtension(
    archive,
    { id, version, sha256: r.sha256 },
    bytes,
    environment,
    { granted: installed?.granted ?? [] },
  );
  if (result.mode === 'read-only') return { ...result, recovery };
  const pkg = JSON.parse(bytes);
  if (
    !Array.isArray(pkg.files) ||
    pkg.files.length !== r.rights.length ||
    r.rights.some(
      (f) =>
        !pkg.files.some(
          (entry) =>
            entry.path === f.path && entry.source === f.source && entry.license === f.license,
        ),
    ) ||
    !isDeepStrictEqual(pkg.manifest, r.manifest)
  )
    throw new Error('Catalog declaration differs from pinned archive');
  return {
    ...result,
    previousCompatibility: installed?.compatibility ?? null,
    compatibility: r.manifest.questkeeper,
    rights: r.rights,
  };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [action, file, pin, ...args] = process.argv.slice(2);
    const registry = openRegistry(await readFile(file), pin);
    let result;
    if (action === 'search') result = searchRegistry(registry, JSON.parse(args[0] ?? '{}'));
    else if (action === 'review') {
      const [id, version, archive, hostVersion, local] = args;
      const context = local ? JSON.parse(await readFile(local, 'utf8')) : {};
      result = previewRegistryPackage(
        registry,
        id,
        version,
        await readFile(archive).catch((error) => {
          if (error.code === 'ENOENT') return null;
          throw error;
        }),
        { hostVersion, dependencies: context.dependencies },
        context.installed,
      );
    } else
      throw new Error(
        'Use search REGISTRY TRUSTED-HASH [FILTER-JSON] or review REGISTRY TRUSTED-HASH ID VERSION ARCHIVE HOST-VERSION [LOCAL-CONTEXT]',
      );
    console.log(JSON.stringify(result, null, 2));
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
