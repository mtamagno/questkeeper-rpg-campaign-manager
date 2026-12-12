import { readFile, mkdtemp, mkdir, writeFile, cp, rename, lstat } from 'node:fs/promises';
import { join, resolve, relative, isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  digest,
  collectRelease,
  openPublicationHost,
  validateRelease,
  PublicationError,
} from './publication-authority.mjs';

async function inventory(root) {
  if (!root) return [];
  const items = JSON.parse(await readFile(join(root, 'campaigns.json'), 'utf8'));
  if (!Array.isArray(items)) throw new PublicationError(400);
  return Promise.all(
    items.map(async ({ id, campaignId }) => {
      if (!/^[a-z0-9_-]+$/.test(id) || !(await lstat(join(root, id))).isDirectory())
        throw new PublicationError(400);
      const release = await collectRelease(join(root, id));
      validateRelease(release);
      return { id, campaignId, hash: release.hash };
    }),
  );
}
export async function planMigration({ local, remote, backend, assignments = {} }) {
  const left = await inventory(local),
    right = await inventory(remote);
  const rows = [];
  for (const slug of new Set([...left, ...right].map((i) => i.id))) {
    const [a, b] = [left, right].map((list) => list.filter((item) => item.id === slug));
    const assignment = Object.hasOwn(assignments, slug) ? assignments[slug] : {};
    const { id, owner } = assignment;
    const stable = new Set([id, a[0]?.campaignId, b[0]?.campaignId].filter(Boolean));
    const conflict =
      a.length > 1 ||
      b.length > 1 ||
      stable.size > 1 ||
      [...left, ...right].some((i) => i.id !== slug && stable.has(i.campaignId)) ||
      Object.entries(assignments).some(([s, v]) => s !== slug && id && v.id === id) ||
      (a.length && b.length && a[0].hash !== b[0].hash);
    const outcome = conflict
      ? 'reconcile'
      : !b.length
        ? 'local-only'
        : !a.length
          ? 'read-only-copy'
          : backend !== 'managed'
            ? 'unsupported-legacy'
            : !id || !owner
              ? 'request-access'
              : 'verified-owner';
    rows.push({
      slug,
      local: a[0]?.hash,
      remote: b[0]?.hash,
      outcome,
      changes:
        outcome === 'verified-owner'
          ? ['backup-local', 'backup-remote', 'provision', 'retain-original-url']
          : [],
    });
  }
  return rows;
}
function external(root, path) {
  const rel = relative(resolve(root), resolve(path));
  return (
    isAbsolute(rel) ||
    rel === '..' ||
    rel.startsWith('..' + (process.platform === 'win32' ? '\\' : '/'))
  );
}
export async function migrate(config, slug, expected) {
  const plan = await planMigration(config);
  const row = plan.find((item) => item.slug === slug);
  if (row?.outcome !== 'verified-owner' || !expected || row.remote !== expected)
    throw new PublicationError(409);
  const { local, remote, backup, database } = config;
  if (![local, remote].every((root) => external(root, backup) && external(root, database)))
    throw new PublicationError(400);
  const { id, owner } = config.assignments[slug];
  const receipt = digest(JSON.stringify([slug, id, owner, expected]));
  const folder = join(backup, receipt);
  await mkdir(backup, { recursive: true, mode: 0o700 });
  let exists = false;
  try {
    await lstat(folder);
    exists = true;
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }
  if (!exists) {
    const tmp = await mkdtemp(join(backup, 'pending-'));
    for (const [name, root] of [
      ['local', local],
      ['remote', remote],
    ]) {
      const dest = join(tmp, name);
      await mkdir(dest);
      await cp(join(root, 'campaigns.json'), join(dest, 'campaigns.json'));
      await cp(join(root, slug), join(dest, slug), { recursive: true });
      if ((await collectRelease(join(dest, slug))).hash !== expected)
        throw new PublicationError(409);
    }
    await writeFile(join(tmp, 'receipt.json'), JSON.stringify({ id, slug, expected, receipt }), {
      mode: 0o600,
    });
    await rename(tmp, folder);
  }
  const release = await collectRelease(join(folder, 'remote', slug));
  if (
    release.hash !== expected ||
    (await collectRelease(join(folder, 'local', slug))).hash !== expected
  )
    throw new PublicationError(409);
  const host = openPublicationHost(database);
  try {
    return { receipt, revision: host.provision(id, owner, release, { receipt, slug }) };
  } finally {
    host.close();
  }
}
export async function rollback(config, receipt) {
  if (!/^[a-f0-9]{64}$/.test(receipt)) throw new PublicationError(400);
  const { id } = JSON.parse(await readFile(join(config.backup, receipt, 'receipt.json'), 'utf8'));
  const host = openPublicationHost(config.database);
  try {
    host.rollbackClaim(id, receipt);
  } finally {
    host.close();
  }
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    const [path, action = 'plan', slug, hash, confirm] = process.argv.slice(2);
    const config = JSON.parse(await readFile(path, 'utf8'));
    if (action === 'plan') console.log(JSON.stringify(await planMigration(config), null, 2));
    else if (action === 'apply' && confirm === '--confirm')
      console.log(JSON.stringify(await migrate(config, slug, hash)));
    else if (action === 'rollback' && hash === '--confirm') await rollback(config, slug);
    else throw new PublicationError(400);
  } catch (e) {
    console.error(
      e instanceof PublicationError
        ? e.message
        : 'Check private configuration, snapshots and backup paths.',
    );
    process.exitCode = 1;
  }
}
