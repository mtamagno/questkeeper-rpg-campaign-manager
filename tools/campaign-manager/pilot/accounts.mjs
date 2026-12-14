import { profiles } from './profiles.mjs';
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
export function openDesk(
  path,
  { now = Date.now, extensions = [], accounts, googleClientId, googleUsers = new Set() } = {},
) {
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000; PRAGMA secure_delete=ON;
 CREATE TABLE IF NOT EXISTS accounts (identity TEXT PRIMARY KEY, id TEXT UNIQUE NOT NULL);
 CREATE TABLE IF NOT EXISTS sessions (key TEXT PRIMARY KEY, person TEXT REFERENCES accounts(id) ON DELETE CASCADE, expires INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS google_links (subject TEXT PRIMARY KEY, person TEXT UNIQUE NOT NULL REFERENCES accounts(id) ON DELETE CASCADE);
 CREATE TABLE IF NOT EXISTS google_sessions (key TEXT PRIMARY KEY REFERENCES sessions(key) ON DELETE CASCADE, client TEXT NOT NULL);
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
  const directory = profiles(env, check);
  const features = extensions.map((install) => install(env));
  // The host reloads its provider allowlist at startup. Drop sessions on every device
  // for removed identities, while retaining ownership for operator-assisted recovery.
  const githubAllowed = accounts && new Set([...accounts].map((id) => hash('github:' + id)));
  const googleAllowed = new Set(
    googleClientId ? [...googleUsers].map((id) => hash('google:' + id)) : [],
  );
  if (accounts) {
    const permitted = new Set([...githubAllowed, ...googleAllowed]);
    tx(() => {
      run(
        'DELETE FROM sessions WHERE key IN (SELECT key FROM google_sessions WHERE client<>?)',
        googleClientId || '',
      );
      for (const { id, identity } of all('SELECT id, identity FROM accounts')) {
        if (!permitted.has(identity)) run('DELETE FROM sessions WHERE person=?', id);
      }
    });
  }
  function login(identity) {
    if (accounts) check(typeof identity === 'string' && accounts.has(identity.slice(7)));
    check(typeof identity === 'string' && /^github:[1-9]\d*$/.test(identity));
    return tx(() => {
      run('INSERT OR IGNORE INTO accounts VALUES (?,?)', hash(identity), createPersonId());
      return issueSession(one('SELECT id FROM accounts WHERE identity=?', hash(identity)).id);
    });
  }
  function issueSession(id) {
    const key = secret();
    run('DELETE FROM sessions WHERE expires<=?', now());
    run(
      'DELETE FROM sessions WHERE person=? AND key NOT IN (SELECT key FROM sessions WHERE person=? ORDER BY expires DESC LIMIT 7)',
      id,
      id,
    );
    run('INSERT INTO sessions VALUES (?,?,?)', hash(key), id, now() + 8 * hour);
    return key;
  }
  function githubOwner(key) {
    const current = one(
      'SELECT a.id,a.identity FROM accounts a JOIN sessions s ON a.id=s.person LEFT JOIN google_sessions g ON s.key=g.key WHERE s.key=? AND s.expires>? AND g.key IS NULL',
      hash(key || ''),
      now(),
    );
    check(current && githubAllowed?.has(current.identity));
    return current.id;
  }
  // Only the verified OpenID callback may supply a Google subject.
  function acceptGoogle(sub, linkKey) {
    check(googleClientId && typeof sub === 'string' && /^[!-~]{1,255}$/.test(sub));
    return tx(() => {
      const subject = hash('google:' + sub);
      const linked = one(
        'SELECT a.id,a.identity FROM accounts a JOIN google_links g ON a.id=g.person WHERE g.subject=?',
        subject,
      );
      if (linkKey) {
        const person = githubOwner(linkKey);
        check(
          !linked &&
            !one('SELECT 1 FROM accounts WHERE identity=?', subject) &&
            !one('SELECT 1 FROM google_links WHERE person=?', person),
          'googleConflict',
          409,
        );
        run('INSERT INTO google_links VALUES (?,?)', subject, person);
        return;
      }
      let id;
      if (linked) {
        check(githubAllowed?.has(linked.identity));
        id = linked.id;
      } else {
        check(googleAllowed.has(subject), 'googleDenied', 403);
        run('INSERT OR IGNORE INTO accounts VALUES (?,?)', subject, createPersonId());
        id = one('SELECT id FROM accounts WHERE identity=?', subject).id;
      }
      const key = issueSession(id);
      run('INSERT INTO google_sessions VALUES (?,?)', hash(key), googleClientId);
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
    if (Object.hasOwn(directory.actions, action)) return directory.actions[action](person, input);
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
            .map(({ subjectId, role }) => ({ subjectId, role, name: directory.label(subjectId) }));
          info.pending = Boolean(registry.pendingTransfer);
          info.invites = all(
            'SELECT recipient,role,expires FROM invites WHERE slug=? AND expires>?',
            row.slug,
            now(),
          ).map((i) => ({ ...i, name: directory.label(i.recipient) }));
        }
        tables.push(info);
      }
      const viaGoogle = !!one('SELECT 1 FROM google_sessions WHERE key=?', hash(key));
      const linked = !!one('SELECT 1 FROM google_links WHERE person=?', person);
      return {
        person,
        tables,
        ...directory.home(person),
        ...(googleClientId || linked
          ? { google: viaGoogle ? 'signedIn' : linked ? 'linked' : 'available' }
          : {}),
      };
    }
    if (action === 'unlinkGoogle') {
      githubOwner(key);
      check(input.confirm === true);
      run('DELETE FROM google_links WHERE person=?', person);
      run(
        'DELETE FROM sessions WHERE person=? AND key IN (SELECT key FROM google_sessions)',
        person,
      );
      return {};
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
    if (action === 'join') {
      check(typeof input.code === 'string' && input.code.length === 43);
      const ticket = one(
        'SELECT slug FROM invites WHERE code=? AND recipient=? AND expires>?',
        hash(input.code),
        person,
        now(),
      );
      check(ticket && (input.slug === undefined || input.slug === ticket.slug));
      input = { ...input, slug: ticket.slug };
    }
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
      if (handler)
        return handler({
          person,
          row,
          registry,
          allow,
          fresh,
          input,
          slug,
          capabilities,
          label: directory.label,
        });
    }
    allow('manageMembers');
    fresh();
    if (action === 'delete') {
      check(input.confirm === slug);
      run('DELETE FROM workspaces WHERE slug=?', slug);
      return {};
    }
    if (action === 'changeRole') {
      const member = registry.memberships.find(
        (m) => m.subjectId === recipient && m.status === 'active',
      );
      check(
        !registry.pendingTransfer &&
          member &&
          member.role !== 'owner' &&
          member.role !== input.role &&
          ['player', 'viewer', 'editor', 'gm'].includes(input.role),
      );
      const revoked = revokeCampaignMembership(registry, { ...actor, subjectId: recipient });
      return update(
        grantCampaignMembership(revoked, { ...actor, subjectId: recipient, role: input.role }),
      );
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
  return { db, login, command, acceptGoogle, close: () => db.close() };
}
