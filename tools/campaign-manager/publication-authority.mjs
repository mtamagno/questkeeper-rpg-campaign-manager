import { createHash, randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { readFile, readdir, lstat } from 'node:fs/promises';
import { join } from 'node:path';
import {
  createCampaignAuthority,
  effectiveCampaignCapabilities,
  grantCampaignMembership,
  revokeCampaignMembership,
  beginOwnershipTransfer,
  acceptOwnershipTransfer,
  cancelOwnershipTransfer,
} from './campaign-authority.mjs';

export const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
export const maxUpload = 2048 * 1024 * 1024;
const required = new Map(
  Object.entries({
    publish: 'publish',
    restore: 'restoreCampaign',
    unpublish: 'unpublish',
    delete: 'deleteCampaign',
    invite: 'manageMembers',
    revoke: 'manageMembers',
    transfer: 'transferOwnership',
    cancel: 'transferOwnership',
    acceptTransfer: 'readPublished',
    audit: 'manageMembers',
    access: 'readPublished',
    acceptInvite: 'readPublished',
    request: 'readPublished',
  }),
);
const messages = {
  400: 'Invalid request or incomplete release.',
  401: 'Sign in again or renew your campaign grant.',
  403: 'Access denied. Ask the campaign owner for access.',
  409: 'The campaign or grant has changed. Refresh and review it.',
  412: 'Newer revision available. Compare your copy before confirming a new base.',
  413: 'Release exceeds the configured limit.',
};
export class PublicationError extends Error {
  constructor(status) {
    super(messages[status]);
    this.status = status;
  }
}
function check(condition, status = 400) {
  if (!condition) throw new PublicationError(status);
}
function validPath(path) {
  return (
    typeof path === 'string' &&
    path.length <= 350 &&
    /^(data\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.json|images\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_.-]+\.(?:png|webp|jpe?g|gif|avif))$/i.test(
      path,
    ) &&
    !path.includes('..')
  );
}

export async function collectRelease(directory) {
  const files = [];
  let bytes = 0;
  async function visit(prefix) {
    check((await lstat(join(directory, prefix))).isDirectory());
    for (const entry of await readdir(join(directory, prefix), { withFileTypes: true })) {
      const path = prefix + '/' + entry.name;
      if (entry.isDirectory()) {
        await visit(path);
        continue;
      }
      check(entry.isFile());
      if (prefix.startsWith('images') && !/\.(?:png|webp|jpe?g|gif|avif)$/i.test(path)) continue;
      check(validPath(path));
      const data = await readFile(join(directory, path));
      bytes += data.length;
      check(bytes <= maxUpload, 413);
      files.push({
        path,
        hash: digest(data),
        size: data.length,
        read: () => readFileSync(join(directory, path)),
      });
    }
  }
  await visit('data');
  try {
    await visit('images');
  } catch (e) {
    if (e.code !== 'ENOENT' || e.path !== join(directory, 'images')) throw e;
  }
  files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  return { files, hash: digest(JSON.stringify(files.map((f) => [f.path, f.hash]))) };
}

export function validateRelease(release, store) {
  check(Array.isArray(release?.files) && release.files.length <= 25000);
  const seen = new Set(),
    jsonFiles = new Map();
  let length = 0;
  for (const file of release.files) {
    check(validPath(file?.path) && typeof file.read === 'function');
    const key = file.path.toLowerCase();
    check(!seen.has(key));
    seen.add(key);
    const raw = file.read();
    length += raw.length;
    check(length <= maxUpload, 413);
    check(raw.length && raw.length === file.size && digest(raw) === file.hash);
    if (key.endsWith('.json')) {
      const data = JSON.parse(raw.toString('utf8').replace(/^\uFEFF/, ''));
      if (key.startsWith('data/quests/') && !key.endsWith('/manifest.json'))
        check(data?.audience === 'party');
      jsonFiles.set(file.path, data);
    }
    store?.(file.path, raw);
  }
  check(release.hash === digest(JSON.stringify(release.files.map((f) => [f.path, f.hash]))));
  check(jsonFiles.get('data/campaign.json')?.name);
  for (const name of ['characters', 'npcs', 'sessions', 'quests']) {
    const prefix = 'data/' + name + '/';
    const list = jsonFiles.get(prefix + 'manifest.json');
    if (name === 'quests' && !list) continue;
    check(Array.isArray(list) && new Set(list).size === list.length);
    for (const file of list)
      check(/^[a-z0-9_-]+\.json$/i.test(file) && jsonFiles.has(prefix + file));
  }
}

// The registry, immutable releases, live pointer and audit share one durable transaction.
export function openPublicationHost(filename) {
  const db = new DatabaseSync(filename);
  db.exec(`PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS claims(slug TEXT PRIMARY KEY,id TEXT UNIQUE,receipt TEXT,initial TEXT);
    CREATE TABLE IF NOT EXISTS campaigns(id TEXT PRIMARY KEY,registry TEXT,revision TEXT,live TEXT,deleted INTEGER DEFAULT 0);
    CREATE TABLE IF NOT EXISTS releases(campaign TEXT,revision TEXT,hash TEXT,PRIMARY KEY(campaign,revision));
    CREATE TABLE IF NOT EXISTS files(campaign TEXT,revision TEXT,path TEXT,bytes BLOB,PRIMARY KEY(campaign,revision,path));
    CREATE TABLE IF NOT EXISTS journal(campaign TEXT,actor TEXT,action TEXT,revision TEXT,status INTEGER,at TEXT);
    CREATE TABLE IF NOT EXISTS invitations(campaign TEXT,subject TEXT,role TEXT,issuer TEXT,expires INTEGER,PRIMARY KEY(campaign,subject));`);
  function audit(id, subject, action, revision, status) {
    db.prepare('INSERT INTO journal VALUES(?,?,?,?,?,?)').run(
      id,
      subject,
      action,
      revision,
      status,
      new Date().toISOString(),
    );
  }
  const lookup = (id) => db.prepare('SELECT * FROM campaigns WHERE id=?').get(id);
  function stage(id, revision, release) {
    db.prepare('INSERT INTO releases VALUES(?,?,?)').run(id, revision, release.hash);
    const insert = db.prepare('INSERT INTO files VALUES(?,?,?,?)');
    validateRelease(release, (path, raw) => insert.run(id, revision, path, raw));
  }
  // Operator-only provisioning. Never exposed as an HTTP claim-by-name endpoint.
  function provision(id, owner, release, migration) {
    const registry = createCampaignAuthority({ campaignId: id, ownerSubjectId: owner });
    db.exec('BEGIN IMMEDIATE');
    try {
      if (migration) {
        const claim = db
          .prepare('SELECT * FROM claims WHERE slug=? OR id=?')
          .get(migration.slug, id);
        if (claim) {
          check(
            claim.receipt === migration.receipt &&
              claim.id === id &&
              lookup(id)?.revision === claim.initial,
            409,
          );
          db.exec('COMMIT');
          return claim.initial;
        }
      }
      check(!lookup(id), 409);
      const revision = randomUUID();
      if (release) stage(id, revision, release);
      db.prepare('INSERT INTO campaigns(id,registry,revision,live) VALUES(?,?,?,?)').run(
        id,
        JSON.stringify(registry),
        revision,
        release ? revision : null,
      );
      if (migration)
        db.prepare('INSERT INTO claims VALUES(?,?,?,?)').run(
          migration.slug,
          id,
          migration.receipt,
          revision,
        );
      audit(id, owner, 'provision', revision, 201);
      db.exec('COMMIT');
      return revision;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
  function apply(id, grant, action, input = {}, base) {
    check(/^campaign_[a-z0-9][a-z0-9_-]{5,127}$/.test(id) && required.has(action));
    const actor = grant?.subjectId;
    check(
      /^person_[a-z0-9][a-z0-9_-]{5,127}$/.test(actor) && Date.parse(grant.expiresAt) > Date.now(),
      401,
    );
    db.exec('BEGIN IMMEDIATE');
    try {
      const row = lookup(id);
      check(row && row.deleted !== 2 && grant.campaignId === id, 403);
      let registry = JSON.parse(row.registry);
      const caps = effectiveCampaignCapabilities(registry, { subjectId: actor });
      const invite = db
        .prepare('SELECT * FROM invitations WHERE campaign=? AND subject=? AND expires>?')
        .get(id, actor, Date.now());
      const allowed = caps.includes(required.get(action));
      check(
        allowed || ['access', 'request'].includes(action) || (action === 'acceptInvite' && invite),
        403,
      );
      check(
        !row.deleted ||
          (['access', 'audit', 'restore'].includes(action) && caps.includes('transferOwnership')),
        403,
      );
      const member = registry.memberships.find(
        (m) =>
          m.subjectId === actor &&
          m.status === 'active' &&
          (!m.expiresAt || Date.parse(m.expiresAt) > Date.now()),
      );
      if (action === 'access') {
        const result = {
          mode: member?.role ?? 'inactive',
          capabilities: caps,
          invited: Boolean(invite?.role),
          transfer: registry.pendingTransfer?.toSubjectId === actor,
        };
        if (allowed) {
          result.revision = row.revision;
          result.live = row.live;
          result.deleted = Boolean(row.deleted);
          if (caps.includes('restoreCampaign'))
            result.releases = db
              .prepare(
                'SELECT revision,hash FROM releases WHERE campaign=? ORDER BY rowid DESC LIMIT 25',
              )
              .all(id);
          if (caps.includes('manageMembers')) {
            result.pending = Boolean(registry.pendingTransfer);
            result.members = registry.memberships
              .filter((m) => m.status === 'active')
              .map((m) => ({ subjectId: m.subjectId, role: m.role }));
            result.invitations = db
              .prepare(
                'SELECT subject,role FROM invitations WHERE campaign=? AND role IS NOT NULL AND expires>?',
              )
              .all(id, Date.now());
            result.requests = db
              .prepare(
                'SELECT subject FROM invitations WHERE campaign=? AND role IS NULL AND expires>?',
              )
              .all(id, Date.now());
          }
        }
        db.exec('COMMIT');
        return result;
      }
      if (action === 'audit') {
        const rows = db
          .prepare('SELECT * FROM journal WHERE campaign=? ORDER BY rowid DESC LIMIT 200')
          .all(id);
        db.exec('COMMIT');
        return rows;
      }
      check(input.confirm === true);
      if (action === 'request' || action === 'acceptInvite') {
        check(!member, 409);
        if (action === 'request') {
          check(!invite?.role, 409);
          db.prepare('INSERT OR REPLACE INTO invitations VALUES(?,?,NULL,?,?)').run(
            id,
            actor,
            actor,
            Date.now() + 604800000,
          );
          audit(id, actor, action, row.revision, 200);
          db.exec('COMMIT');
          return { requested: true };
        }
        registry = grantCampaignMembership(registry, {
          actorSubjectId: invite.issuer,
          subjectId: actor,
          role: invite.role,
        });
        db.prepare('DELETE FROM invitations WHERE campaign=? AND subject=?').run(id, actor);
      } else {
        check(!input.path && !input.destination && !input.campaignId && !input.actorSubjectId);
        if (
          action === 'publish' &&
          row.live &&
          row.live === row.revision &&
          input.release?.hash ===
            db
              .prepare('SELECT hash FROM releases WHERE campaign=? AND revision=?')
              .get(id, row.live)?.hash
        ) {
          validateRelease(input.release);
          audit(id, actor, action, row.revision, 200);
          db.exec('COMMIT');
          return { revision: row.revision };
        }
        check(row.revision === base, 412);
      }
      let live = row.live,
        deleted = row.deleted;
      const revision = randomUUID();
      const subject = input.subjectId;
      switch (action) {
        case 'publish':
          stage(id, revision, input.release);
          live = revision;
          break;
        case 'unpublish':
          live = null;
          break;
        case 'delete':
          deleted = 1;
          live = null;
          break;
        case 'restore':
          check(
            db
              .prepare('SELECT 1 FROM releases WHERE campaign=? AND revision=?')
              .get(id, input.revision),
          );
          live = input.revision;
          deleted = 0;
          break;
        case 'invite':
          check(
            /^person_[a-z0-9][a-z0-9_-]{5,127}$/.test(subject) &&
              ['editor', 'gm', 'viewer', 'player'].includes(input.role),
          );
          check(!effectiveCampaignCapabilities(registry, { subjectId: subject }).length, 409);
          db.prepare('INSERT OR REPLACE INTO invitations VALUES(?,?,?,?,?)').run(
            id,
            subject,
            input.role,
            actor,
            Date.now() + 172800000,
          );
          break;
        case 'revoke':
          if (
            !db.prepare('DELETE FROM invitations WHERE campaign=? AND subject=?').run(id, subject)
              .changes
          )
            registry = revokeCampaignMembership(registry, {
              actorSubjectId: actor,
              subjectId: subject,
            });
          break;
        case 'transfer':
          registry = beginOwnershipTransfer(registry, {
            actorSubjectId: actor,
            toSubjectId: subject,
            expiresAt: new Date(Date.now() + 86400000),
          });
          break;
        case 'acceptTransfer':
          registry = acceptOwnershipTransfer(registry, { actorSubjectId: actor });
          db.prepare('DELETE FROM invitations WHERE campaign=?').run(id);
          break;
        case 'cancel':
          registry = cancelOwnershipTransfer(registry, { actorSubjectId: actor });
          break;
      }
      db.prepare('UPDATE campaigns SET registry=?,revision=?,live=?,deleted=? WHERE id=?').run(
        JSON.stringify(registry),
        revision,
        live,
        deleted,
        id,
      );
      audit(id, actor, action, revision, 200);
      db.exec('COMMIT');
      return { revision };
    } catch (error) {
      db.exec('ROLLBACK');
      const status = error.status ?? 400;
      audit(id, actor, action, lookup(id)?.revision ?? null, status);
      throw new PublicationError(status);
    }
  }
  function readLive(id, path) {
    if (!validPath(path)) return;
    return db
      .prepare(
        'SELECT bytes FROM files JOIN campaigns ON campaigns.id=files.campaign AND campaigns.live=files.revision WHERE campaigns.id=? AND files.path=? AND deleted=0',
      )
      .get(id, path)?.bytes;
  }
  function rollbackClaim(id, receipt) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const claim = db.prepare('SELECT * FROM claims WHERE id=? AND receipt=?').get(id, receipt);
      const row = lookup(id);
      check(claim && row && (row.deleted === 2 || row.revision === claim.initial), 409);
      if (row.deleted !== 2) {
        const rev = randomUUID();
        db.prepare('UPDATE campaigns SET deleted=2,live=NULL,revision=? WHERE id=?').run(rev, id);
        audit(id, 'operator', 'rollback', rev, 200);
      }
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
  // Server-side only. Resolve fresh on every entry, including after a transfer.
  function entryRegistry(id) {
    const row = lookup(id);
    return row && !row.deleted && row.live ? JSON.parse(row.registry) : undefined;
  }
  return {
    provision,
    rollbackClaim,
    apply,
    readLive,
    entryRegistry,
    audit,
    close: () => db.close(),
  };
}
