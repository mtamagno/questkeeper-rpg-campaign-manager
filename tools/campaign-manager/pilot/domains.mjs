import { check, secret, Fault } from './accounts.mjs';
import { resolveTxt, resolve4 } from 'node:dns/promises';
import { get } from 'node:https';
import { publicAddress } from './ftps.mjs';

export async function proof({ host, ip, nonce }) {
  const records = await resolveTxt('_questkeeper.' + host);
  check(records.some((values) => values.join('') === nonce));
  const addresses = await resolve4(host);
  check(addresses.length === 1 && addresses[0] === ip);
  await new Promise((resolve, reject) => {
    const req = get(
      {
        hostname: ip,
        servername: host,
        headers: { Host: host },
        minVersion: 'TLSv1.2',
        rejectUnauthorized: true,
        path: '/.well-known/questkeeper',
        signal: AbortSignal.timeout(8000),
      },
      (res) => {
        const ok = res.statusCode === 204 && res.headers['x-questkeeper'] === nonce;
        res.destroy();
        if (ok) resolve();
        else reject(Error('TLS route'));
      },
    );
    req.on('error', reject);
  });
}
export function domains(config, readerOrigin, verify = proof, clock = Date.now) {
  const hosts = new Map(),
    normal = new URL(readerOrigin).host;
  for (const t of config) {
    check(
      /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(t.host) &&
        t.host !== normal &&
        !hosts.has(t.host) &&
        publicAddress(t.ip),
    );
    hosts.set(t.host, t);
  }
  const install = ({ db, run, one }) => {
    db.exec(`CREATE TABLE IF NOT EXISTS domainClaims(host TEXT PRIMARY KEY, slug TEXT REFERENCES workspaces(slug) ON DELETE CASCADE, nonce TEXT, owner TEXT, valid INTEGER);
 CREATE TABLE IF NOT EXISTS domainReservations(host TEXT PRIMARY KEY,slug TEXT);`);
    return {
      actions: {
        domainOptions({ allow, slug, person }) {
          allow('manageMembers');
          return [...hosts.values()]
            .filter((t) => t.slug === slug)
            .map(({ host, ip }) => {
              const row = one(
                'SELECT nonce,valid FROM domainClaims WHERE host=? AND slug=? AND owner=?',
                host,
                slug,
                person,
              );
              return { host, ip, ...row, active: row?.valid > clock() };
            });
        },
        claim({ allow, slug, person, input, fresh }) {
          allow('manageMembers');
          fresh();
          const { host } = input;
          check(hosts.get(host)?.slug === slug);
          run('INSERT OR IGNORE INTO domainReservations VALUES(?,?)', host, slug);
          check(one('SELECT slug FROM domainReservations WHERE host=?', host).slug === slug);
          run('INSERT OR IGNORE INTO domainClaims VALUES(?,?,?,?,0)', host, slug, secret(), person);
          return {};
        },
        detach({ allow, slug, input, fresh }) {
          allow('manageMembers');
          fresh();
          run('DELETE FROM domainClaims WHERE host=? AND slug=?', input.host, slug);
          return {};
        },
      },
      after(action, { slug }, result) {
        if (action === 'home')
          for (const table of result.tables)
            if (table.members && [...hosts.values()].some((t) => t.slug === table.slug))
              table.hasDomains = true;
        if (action === 'accept') run('DELETE FROM domainClaims WHERE slug=?', slug);
      },
    };
  };
  const lookup = (desk, host) =>
    desk.db
      .prepare('SELECT * FROM domainClaims WHERE host=? AND slug=?')
      .get(host, hosts.get(host).slug);
  async function renew(desk, host) {
    const row = lookup(desk, host);
    check(row);
    const set = (value) =>
      desk.db
        .prepare('UPDATE domainClaims SET valid=? WHERE host=? AND nonce=?')
        .run(value, host, row.nonce);
    try {
      await verify({ ...hosts.get(host), nonce: row.nonce });
      check(set(clock() + 3600000).changes);
    } catch {
      set(0);
      throw new Fault('domainError', 409);
    }
    return {};
  }
  async function activate(desk, key, input) {
    const opts = desk.command(key, 'domainOptions', input);
    check(opts.some((t) => t.host === input.host && t.nonce));
    return renew(desk, input.host);
  }
  const wrap = (desk, reader) => {
    if (!hosts.size) return reader;
    const timer = setInterval(async () => {
      for (const host of hosts.keys())
        if (lookup(desk, host)?.valid) await renew(desk, host).catch(() => {});
    }, 900000);
    timer.unref();
    return (req, res) => {
      const host = req.headers.host;
      if (host === normal) return reader(req, res);
      const row = hosts.has(host) && lookup(desk, host);
      res.setHeader('Cache-Control', 'no-store');
      if (row && req.method === 'GET') {
        if (req.url === '/.well-known/questkeeper') {
          res.writeHead(204, { 'X-QuestKeeper': row.nonce });
          res.end();
          return;
        }
        if (row.valid > clock()) {
          if (req.url === '/') {
            res.writeHead(302, { Location: '/' + row.slug });
            res.end();
            return;
          }
          if (req.url.split('?')[0].split('/')[1] === row.slug) {
            res.setHeader(
              'Link',
              '<' +
                readerOrigin +
                req.url.split('?')[0].replace(/[^a-zA-Z0-9./_-]/g, '') +
                '>; rel="canonical"',
            );
            return reader(req, res);
          }
        }
      }
      res.writeHead(404);
      res.end();
    };
  };
  return { install, activate, wrap };
}
