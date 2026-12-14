import { availableId, slugifyIdentity } from '../entity-identity.mjs';
import { DatabaseSync } from 'node:sqlite';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import {
  createCampaignAuthority,
  createPersonId,
  effectiveCampaignCapabilities,
  grantCampaignMembership,
  revokeCampaignMembership,
  beginOwnershipTransfer,
  cancelOwnershipTransfer,
  acceptOwnershipTransfer,
} from '../campaign-authority.mjs';

export const hash = (data) => createHash('sha256').update(data).digest('hex');
export const secret = () => randomBytes(32).toString('base64url');
export class Fault extends Error {
  constructor(code, status) {
    super(code);
    this.status = status;
  }
}
export function check(ok, code = 'denied', status = 403) {
  if (!ok) throw new Fault(code, status);
}
const reserved = new Set([
  'compendium',
  'settings',
  'assets',
  'campaigns',
  'icons',
  'api',
  'constructor',
]);
function campaignSlug(draft, exists) {
  const name = draft?.name?.[draft.registry?.defaultLocale];
  check(typeof name === 'string' && name.trim(), 'badSlug', 400);
  const label = slugifyIdentity(name, 40);
  const base = /^[a-z].+/.test(label) ? label : slugifyIdentity('campaign-' + label, 40);
  return availableId(base, (id) => reserved.has(id) || exists(id), 40);
}
const hour = 3600000;
export function openDesk(path, { now = Date.now, extensions = [], accounts } = {}) {
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000; PRAGMA secure_delete=ON;
 CREATE TABLE IF NOT EXISTS accounts (identity TEXT PRIMARY KEY, id TEXT UNIQUE NOT NULL);
 CREATE TABLE IF NOT EXISTS sessions (key TEXT PRIMARY KEY, person TEXT REFERENCES accounts(id) ON DELETE CASCADE, expires INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS workspaces (slug TEXT PRIMARY KEY, authority TEXT NOT NULL, revision INTEGER DEFAULT 1, draft TEXT, live TEXT);
 CREATE TABLE IF NOT EXISTS invites (code TEXT PRIMARY KEY, slug TEXT REFERENCES workspaces(slug) ON DELETE CASCADE, recipient TEXT REFERENCES accounts(id) ON DELETE CASCADE, role TEXT, expires INTEGER);
 `);
  const run = (sql, ...args) => db.prepare(sql).run(...args);
  const one = (sql, ...args) => db.prepare(sql).get(...args);
  const all = (sql, ...args) => db.prepare(sql).all(...args);
  const tx = (work) => {
    db.exec('BEGIN IMMEDIATE');
    try {
      const value = work();
      db.exec('COMMIT');
      return value;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  };
  const env = { db, run, one, all, now };
  const features = extensions.map((install) => install(env));
  // The host reloads its provider allowlist at startup. Drop sessions on every device
  // for removed identities, while retaining ownership for operator-assisted recovery.
  if (accounts) {
    const permitted = new Set([...accounts].map((id) => hash('github:' + id)));
    tx(() => {
      for (const { id, identity } of all('SELECT id, identity FROM accounts')) {
        if (!permitted.has(identity)) run('DELETE FROM sessions WHERE person=?', id);
      }
    });
  }
  function login(identity) {
    if (accounts) check(typeof identity === 'string' && accounts.has(identity.slice(7)));
    check(typeof identity === 'string' && /^github:[1-9]\d*$/.test(identity));
    return tx(() => {
      const key = secret();
      run('DELETE FROM sessions WHERE expires<=?', now());
      run('INSERT OR IGNORE INTO accounts VALUES (?,?)', hash(identity), createPersonId());
      const { id } = one('SELECT id FROM accounts WHERE identity=?', hash(identity));
      run(
        'DELETE FROM sessions WHERE person=? AND key NOT IN (SELECT key FROM sessions WHERE person=? ORDER BY expires DESC LIMIT 7)',
        id,
        id,
      );
      run('INSERT INTO sessions VALUES (?,?,?)', hash(key), id, now() + 8 * hour);
      return key;
    });
  }
  function access(row, person) {
    const registry = JSON.parse(row.authority);
    const capabilities = effectiveCampaignCapabilities(registry, {
      subjectId: person,
      now: new Date(now()),
    });
    const member = registry.memberships.find(
      (m) => m.subjectId === person && m.status === 'active',
    );
    return { registry, capabilities, role: member?.role };
  }
  function command(key, action, input = {}) {
    return tx(() => {
      const result = execute(key, action, input);
      if (action === 'create') input = { ...input, slug: result.slug };
      for (const feature of features) feature.after?.(action, input, result);
      return result;
    });
  }
  function execute(key, action, input) {
    const session = one(
      'SELECT person FROM sessions WHERE key=? AND expires>?',
      hash(key || ''),
      now(),
    );
    check(session, 'signin', 401);
    const { person } = session;
    const time = new Date(now()),
      actor = { actorSubjectId: person, now: time };
    const expiry = new Date(now() + 24 * hour).toISOString();
    const rows = () => all('SELECT slug,authority,revision,live FROM workspaces');
    if (action === 'home') {
      const tables = [];
      for (const row of rows()) {
        const { registry, capabilities, role } = access(row, person);
        if (!capabilities.length) continue;
        const info = {
          slug: row.slug,
          role,
          capabilities,
          revision: row.revision,
          live: row.live,
          transfer: registry.pendingTransfer?.toSubjectId === person,
        };
        if (capabilities.includes('manageMembers')) {
          info.members = registry.memberships
            .filter((m) => m.status === 'active')
            .map(({ subjectId, role }) => ({ subjectId, role }));
          info.pending = Boolean(registry.pendingTransfer);
          info.invites = all(
            'SELECT recipient,role,expires FROM invites WHERE slug=? AND expires>?',
            row.slug,
            now(),
          );
        }
        tables.push(info);
      }
      return { person, tables };
    }
    if (action === 'logout') {
      run('DELETE FROM sessions WHERE key=?', hash(key));
      return {};
    }
    if (action === 'erase') {
      for (const row of rows()) {
        const { registry, capabilities } = access(row, person);
        check(
          !capabilities.includes('transferOwnership') &&
            registry.pendingTransfer?.toSubjectId !== person,
          'transferFirst',
          409,
        );
        if (capabilities.length) {
          const owner = registry.memberships.find(
            (m) => m.role === 'owner' && m.status === 'active',
          );
          const next = revokeCampaignMembership(registry, {
            ...actor,
            actorSubjectId: owner.subjectId,
            subjectId: person,
          });
          run(
            'UPDATE workspaces SET authority=?,revision=revision+1 WHERE slug=?',
            JSON.stringify(next),
            row.slug,
          );
        }
      }
      run('DELETE FROM accounts WHERE id=?', person);
      return {};
    }
    const { recipient } = input;
    const slug =
      action === 'create' && input.slug === undefined
        ? campaignSlug(
            input.draft,
            (id) =>
              one('SELECT 1 FROM workspaces WHERE slug=?', id) ||
              features.some((f) => f.retired?.(id)),
          )
        : input.slug;
    check(
      typeof slug === 'string' &&
        /^[a-z][a-z0-9-]{1,39}$/.test(slug) &&
        !slug.endsWith('-') &&
        !slug.includes('--') &&
        !reserved.has(slug),
      'badSlug',
      400,
    );
    const row = one('SELECT * FROM workspaces WHERE slug=?', slug);
    if (action === 'create') {
      check(!row, 'taken', 409);
      const registry = createCampaignAuthority({
        campaignId: 'campaign_' + randomUUID(),
        ownerSubjectId: person,
        now: time,
      });
      run('INSERT INTO workspaces(slug,authority) VALUES (?,?)', slug, JSON.stringify(registry));
      for (const feature of features) feature.init?.(slug, { ...input, slug }, person);
      return { slug };
    }
    check(row);
    const { registry, capabilities } = access(row, person);
    const allow = (cap) => check(capabilities.includes(cap));
    const fresh = () => check(input.revision === row.revision, 'conflict', 409);
    const update = (next) => {
      run(
        'UPDATE workspaces SET authority=?,revision=revision+1 WHERE slug=?',
        JSON.stringify(next),
        slug,
      );
      return {};
    };
    if (action === 'join') {
      const code = hash(input.code);
      const invite = one(
        'SELECT * FROM invites WHERE slug=? AND code=? AND recipient=? AND expires>?',
        slug,
        code,
        person,
        now(),
      );
      check(invite);
      const owner = registry.memberships.find((m) => m.role === 'owner' && m.status === 'active');
      run('DELETE FROM invites WHERE code=?', code);
      return update(
        grantCampaignMembership(registry, {
          ...actor,
          actorSubjectId: owner.subjectId,
          subjectId: person,
          role: invite.role,
        }),
      );
    }
    check(capabilities.length);
    if (action === 'accept') {
      fresh();
      run('DELETE FROM invites WHERE slug=?', slug);
      return update(acceptOwnershipTransfer(registry, actor));
    }
    for (const feature of features) {
      const handler = Object.hasOwn(feature.actions, action) && feature.actions[action];
      if (handler) return handler({ person, row, registry, allow, fresh, input, slug });
    }
    allow('manageMembers');
    fresh();
    if (action === 'delete') {
      check(input.confirm === slug);
      run('DELETE FROM workspaces WHERE slug=?', slug);
      return {};
    }
    if (action === 'invite') {
      check(
        ['player', 'gm', 'editor', 'viewer'].includes(input.role) &&
          one('SELECT id FROM accounts WHERE id=?', recipient) &&
          !effectiveCampaignCapabilities(registry, { subjectId: recipient, now: time }).length,
        'recipient',
        400,
      );
      const token = secret();
      run(
        'DELETE FROM invites WHERE expires<=? OR (slug=? AND recipient=?)',
        now(),
        slug,
        recipient,
      );
      run(
        'INSERT INTO invites VALUES (?,?,?,?,?)',
        hash(token),
        slug,
        recipient,
        input.role,
        now() + 24 * hour,
      );
      update(registry);
      return { code: token };
    }
    if (action === 'cancelInvite') {
      run('DELETE FROM invites WHERE slug=? AND recipient=?', slug, recipient);
      return update(registry);
    }
    if (action === 'remove' && !registry.pendingTransfer)
      return update(revokeCampaignMembership(registry, { ...actor, subjectId: recipient }));
    if (action === 'transfer')
      return update(
        beginOwnershipTransfer(registry, { ...actor, toSubjectId: recipient, expiresAt: expiry }),
      );
    if (action === 'cancel') return update(cancelOwnershipTransfer(registry, actor));
    throw new Fault('invalid', 400);
  }
  return { db, login, command, close: () => db.close() };
}
