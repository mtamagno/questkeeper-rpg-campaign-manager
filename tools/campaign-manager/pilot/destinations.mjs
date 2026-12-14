import { check, hash, Fault } from './accounts.mjs';
import { liveLookup } from './publications.mjs';
import { standalone } from './static.mjs';
import { pages } from './pages.mjs';
import { ftps } from './ftps.mjs';

export function destinations(shell, config, adapters = { pages, ftps }) {
  const targets = new Map(),
    busy = new Set();
  for (const target of config) {
    const { id, kind, base, marker, pin } = target;
    const url = new URL(base);
    check(
      /^[\w-]{1,60}$/.test(id) &&
        !targets.has(id) &&
        ['pages', 'ftps'].includes(kind) &&
        /^[\w-]{24,120}$/.test(marker) &&
        url.protocol === 'https:' &&
        base === url.origin + url.pathname &&
        /^\/(?:[\w-]+\/)*$/.test(url.pathname) &&
        (pin === 'stable' || /^[a-f0-9]{64}$/.test(pin)),
    );
    check(![...targets.values()].some((t) => t.base === base && t.slug === target.slug));
    targets.set(id, { ...target, binding: hash(JSON.stringify(target)) });
  }
  const eligible = (t, slug, registry) =>
    t &&
    t.slug === slug &&
    registry.memberships.some(
      (m) => m.role === 'owner' && m.status === 'active' && m.subjectId === t.owner,
    );
  const install = ({ db, run, one, all }) => {
    db.exec(`CREATE TABLE IF NOT EXISTS destinations(slug TEXT REFERENCES workspaces(slug) ON DELETE CASCADE,binding TEXT PRIMARY KEY);
 CREATE TABLE IF NOT EXISTS deliveries(slug TEXT REFERENCES workspaces(slug) ON DELETE CASCADE,binding TEXT,app TEXT,digest TEXT,outcome TEXT,stamp INTEGER);
 UPDATE deliveries SET outcome='interrupted' WHERE outcome='sending';`);
    const connected = (t) => !!one('SELECT 1 FROM destinations WHERE binding=?', t.binding);
    return {
      actions: {
        destinations({ slug, registry, allow }) {
          allow('publish');
          return [...targets.values()]
            .filter((t) => eligible(t, slug, registry))
            .map((t) => ({
              id: t.id,
              base: t.base + 'qk-' + slug + '/',
              pin: t.pin,
              app: shell.app,
              connected: connected(t),
              busy: busy.has(t.id),
              history: all(
                'SELECT app,digest,outcome,stamp FROM deliveries WHERE binding=? ORDER BY rowid DESC LIMIT 5',
                t.binding,
              ),
            }));
        },
        destinationAccess({ slug, input, registry, row, allow, fresh }) {
          const t = targets.get(input.target);
          check(eligible(t, slug, registry));
          fresh();
          allow('publish');
          if (input.operation === 'send') {
            check(
              connected(t) &&
                row.live &&
                row.live === input.digest &&
                input.confirm === true &&
                (t.pin === 'stable' || t.pin === shell.app),
            );
          } else {
            allow('manageMembers');
            check(input.operation === 'probe');
          }
          return {};
        },
        disconnect({ slug, registry, input, allow, fresh }) {
          allow('manageMembers');
          fresh();
          const t = targets.get(input.target);
          check(eligible(t, slug, registry) && !busy.has(t.id));
          run('DELETE FROM destinations WHERE binding=?', t.binding);
          return {};
        },
      },
      after(action, { slug }, result) {
        if (action === 'home')
          for (const table of result.tables)
            if (
              table.capabilities.includes('publish') &&
              [...targets.values()].some((t) => t.slug === table.slug)
            )
              table.hasDestinations = true;
        if (action === 'accept') run('DELETE FROM destinations WHERE slug=?', slug);
      },
    };
  };
  async function deliver(desk, key, input) {
    const guard = () => desk.command(key, 'destinationAccess', input);
    guard();
    const t = targets.get(input.target);
    check(!busy.has(t.id), 'busy', 429);
    busy.add(t.id);
    const run = (sql, ...args) => desk.db.prepare(sql).run(...args);
    const send = input.operation === 'send';
    let job;
    try {
      const artifact = send
        ? standalone(shell, liveLookup(desk.db)(t.slug), new URL(t.base).pathname)
        : null;
      if (send) {
        run(
          'DELETE FROM deliveries WHERE binding=? AND rowid NOT IN (SELECT rowid FROM deliveries WHERE binding=? ORDER BY rowid DESC LIMIT 19)',
          t.binding,
          t.binding,
        );
        job = run(
          "INSERT INTO deliveries VALUES(?,?,?,?,'sending',?)",
          t.slug,
          t.binding,
          shell.app,
          input.digest,
          Date.now(),
        ).lastInsertRowid;
      }
      await adapters[t.kind](t, artifact, guard);
      if (send) run("UPDATE deliveries SET outcome='submitted' WHERE rowid=?", job);
      else {
        guard();
        run('INSERT OR IGNORE INTO destinations VALUES(?,?)', t.slug, t.binding);
      }
      return {};
    } catch {
      if (job) run("UPDATE deliveries SET outcome='interrupted' WHERE rowid=?", job);
      throw new Fault('deliveryError', 502);
    } finally {
      busy.delete(t.id);
    }
  }
  return { install, deliver };
}
