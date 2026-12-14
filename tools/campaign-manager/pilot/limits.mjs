import { check, hash } from './accounts.mjs';
import { DatabaseSync } from 'node:sqlite';
import { normalizeDraft, mediaItems } from './draft.mjs';
import { validateCampaignAuthority } from '../campaign-authority.mjs';
import {
  readFileSync,
  writeFileSync,
  existsSync,
  chmodSync,
  unlinkSync,
  realpathSync,
  lstatSync,
} from 'node:fs';
import { basename, dirname, join, relative, resolve, isAbsolute, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { schema } from './reader.mjs';

export function privateDatabase(file, roots) {
  check(isAbsolute(file));
  const existing = lstatSync(file, { throwIfNoEntry: false });
  check(!existing || (existing.isFile() && existing.nlink === 1));
  const location = join(realpathSync(dirname(file)), basename(file));
  for (const root of roots) {
    const path = relative(realpathSync(root), location);
    check(isAbsolute(path) || path.startsWith('..' + sep));
  }
  return location;
}

export const MiB = 1024 * 1024;
export function limiter(limit = 40, windowMs = 60000, now = Date.now) {
  const buckets = new Map();
  return (id) => {
    const time = now();
    for (const [key, bucket] of buckets) if (bucket.end <= time) buckets.delete(key);
    const b = buckets.get(id) ?? { end: time + windowMs, count: 0 };
    check(b.count < limit && (buckets.has(id) || buckets.size < 256), 'busy', 429);
    b.count++;
    buckets.set(id, b);
  };
}
export function limits({ campaign = 12 * MiB, global = 48 * MiB, count = 10 } = {}) {
  return ({ one, all, run, now }) => {
    const used = (slug) =>
      one('SELECT COALESCE(sum(length(bytes)),0) AS size FROM media WHERE slug=?', slug).size;
    return {
      actions: {},
      after(action, { slug }, result) {
        if (action === 'open')
          result.usage = { used: Math.ceil((used(slug) / MiB) * 100) / 100, limit: campaign / MiB };
        if (!['save', 'create', 'publish', 'rollback'].includes(action)) return;
        run('DELETE FROM reviews WHERE expires<=?', now());
        run('DELETE FROM invites WHERE expires<=?', now());
        check(one('SELECT count(*) AS n FROM workspaces').n <= count, 'quota', 413);
        run(
          `DELETE FROM releases WHERE slug=? AND digest NOT IN
 (SELECT digest FROM history WHERE slug=? AND event!='withdraw' GROUP BY digest ORDER BY max(revision) DESC LIMIT 3)`,
          slug,
          slug,
        );
        run(
          'DELETE FROM history WHERE slug=? AND revision NOT IN (SELECT revision FROM history WHERE slug=? ORDER BY revision DESC LIMIT 50)',
          slug,
          slug,
        );
        const keep = new Set(
          mediaItems(JSON.parse(one('SELECT draft FROM workspaces WHERE slug=?', slug).draft)).map(
            (m) => m.image,
          ),
        );
        for (const row of all('SELECT content FROM releases WHERE slug=?', slug))
          for (const id of JSON.parse(row.content).media) keep.add(id);
        for (const { id } of all('SELECT id FROM media WHERE slug=?', slug))
          if (!keep.has(id)) run('DELETE FROM media WHERE slug=? AND id=?', slug, id);
        check(
          used(slug) <= campaign &&
            one('SELECT coalesce(sum(length(bytes)),0) AS size FROM media').size <= global,
          'quota',
          413,
        );
      },
    };
  };
}
function inspect(db) {
  const all = (sql) => db.prepare(sql).all();
  check(
    all('PRAGMA integrity_check')[0].integrity_check === 'ok' &&
      !all('PRAGMA foreign_key_check').length,
    'invalid',
    400,
  );
  const rows = all('SELECT * FROM workspaces');
  for (const row of rows) {
    validateCampaignAuthority(JSON.parse(row.authority));
    const draft = normalizeDraft(JSON.parse(row.draft));
    const images = new Set();
    for (const { id, bytes } of db.prepare('SELECT * FROM media WHERE slug=?').all(row.slug)) {
      check(hash(bytes) === id, 'media', 400);
      images.add(id);
    }
    check(
      mediaItems(draft).every((m) => !m.image || images.has(m.image)),
      'media',
      400,
    );
    const releases = db.prepare('SELECT * FROM releases WHERE slug=?').all(row.slug);
    check(!row.live || releases.some((r) => r.digest === row.live), 'invalid', 400);
    for (const release of releases) {
      const snapshot = JSON.parse(release.content);
      check(
        hash(release.content) === release.digest &&
          snapshot.slug === row.slug &&
          snapshot.schema === schema &&
          snapshot.media.every((id) => images.has(id)),
        'invalid',
        400,
      );
    }
  }
  return rows.length;
}
// Run offline. Destination must be new. A backup never carries valid sign-in sessions.
export function copyDesk(source, destination, restore = false) {
  const target = resolve(destination),
    sum = target + '.sha256';
  check(!existsSync(target) && !existsSync(sum), 'taken', 409);
  if (restore)
    check(
      hash(readFileSync(source)) === readFileSync(source + '.sha256', 'utf8').trim(),
      'invalid',
      400,
    );
  const db = new DatabaseSync(source, { readOnly: true });
  try {
    inspect(db);
    db.prepare('VACUUM INTO ?').run(target);
  } finally {
    db.close();
  }
  try {
    chmodSync(target, 0o600);
    const post = new DatabaseSync(target);
    let count;
    try {
      post.exec(
        'PRAGMA secure_delete=ON; DELETE FROM sessions; DELETE FROM reviews; DELETE FROM invites; VACUUM;',
      );
      count = inspect(post);
    } finally {
      post.close();
    }
    if (!restore) writeFileSync(sum, hash(readFileSync(target)), { flag: 'wx', mode: 0o600 });
    return count;
  } catch (error) {
    unlinkSync(target);
    throw error;
  }
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const [operation, source, destination] = process.argv.slice(2);
  check(['backup', 'restore'].includes(operation) && source && destination);
  console.log(copyDesk(source, destination, operation === 'restore'), 'workspaces verified');
}
