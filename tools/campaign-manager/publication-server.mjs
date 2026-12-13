import { serveCampaignEntry } from './campaign-entry.mjs';
import { createServer } from 'node:http';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { join, extname, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { randomBytes } from 'node:crypto';
import {
  digest,
  openPublicationHost,
  maxUpload,
  PublicationError,
} from './publication-authority.mjs';

export function issueGrant(campaignId, subjectId) {
  const token = randomBytes(32).toString('hex');
  return {
    token,
    grant: {
      campaignId,
      subjectId,
      tokenHash: digest(token),
      expiresAt: new Date(Date.now() + 3600000).toISOString(),
    },
  };
}
const types = {
  json: 'application/json',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  avif: 'image/avif',
  webp: 'image/webp',
};
function requireValid(value) {
  if (!value) throw new PublicationError(400);
}
// A bounded JSON header followed by raw file bodies. Never use client paths on disk.
async function receive(request, dir, upload) {
  const chunks = request[Symbol.asyncIterator]();
  let remaining = Buffer.alloc(0);
  async function take(size) {
    const out = Buffer.allocUnsafe(size);
    let offset = 0;
    while (offset < size) {
      if (!remaining.length) {
        const chunk = await chunks.next();
        requireValid(!chunk.done);
        remaining = chunk.value;
      }
      const n = remaining.copy(out, offset);
      remaining = remaining.subarray(n);
      offset += n;
    }
    return out;
  }
  const size = (await take(4)).readUInt32BE();
  requireValid(size > 0 && size <= (upload ? 8 * 1024 * 1024 : 16384));
  const input = JSON.parse((await take(size)).toString());
  if (upload) {
    const list = input.release?.files;
    requireValid(Array.isArray(list) && list.length <= 25000);
    let total = 0;
    for (const [index, file] of list.entries()) {
      requireValid(
        Number.isSafeInteger(file.size) && file.size > 0 && file.size <= 64 * 1024 * 1024,
      );
      total += file.size;
      if (total > maxUpload) throw new PublicationError(413);
      const target = join(dir, String(index));
      await writeFile(target, await take(file.size), { mode: 0o600 });
      file.read = () => readFileSync(target);
    }
  }
  requireValid(!remaining.length && (await chunks.next()).done);
  return input;
}

async function companionEntry(host, req, slug, loadEntry) {
  const { routes, sessions } = await loadEntry();
  const route = Object.hasOwn(routes, slug) ? routes[slug] : undefined;
  const registry = route && host.entryRegistry(route.campaignId);
  const managePath = /^\/[a-z0-9_-]+(?:\/[a-z0-9_-]+)*\/?$/i.test(route?.managePath)
    ? route.managePath
    : undefined;
  return serveCampaignEntry(new Request('https://localhost' + req.url, { method: req.method }), {
    campaignId: slug,
    lookupCampaign: () => (registry ? { registry, managePath } : undefined),
    sessionSubject: () => {
      const cookies = (req.headers.cookie ?? '')
        .split(';')
        .map((c) => c.trim())
        .filter((c) => c.startsWith('__Host-qk-entry='));
      const token =
        cookies.length === 1 && /^__Host-qk-entry=([a-f0-9]{64})$/.exec(cookies[0])?.[1];
      if (!token) return;
      return sessions.find(
        (s) => s.tokenHash === digest(token) && Date.parse(s.expiresAt) > Date.now(),
      )?.subjectId;
    },
  });
}
export function publicationServer(host, loadGrants, loadEntry) {
  return createServer(async (req, res) => {
    let dir,
      actor,
      id,
      action,
      delegated = false;
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'");
    res.setHeader('Content-Type', 'application/json');
    try {
      const slug = /^\/api\/campaign-entry\/([a-z0-9_-]+)$/.exec(req.url)?.[1];
      if (slug) {
        if (!loadEntry) {
          res.writeHead(404).end();
          return;
        }
        const response = await companionEntry(host, req, slug, loadEntry);
        res
          .writeHead(response.status, Object.fromEntries(response.headers))
          .end(await response.text());
        return;
      }
      const match = /^\/v1\/(campaign_[a-z0-9][a-z0-9_-]{5,127})\/([a-zA-Z]+)(?:\/(.+))?$/.exec(
        req.url,
      );
      requireValid(match);
      [, id, action] = match;
      if (action === 'live' && req.method === 'GET') {
        const bytes = host.readLive(id, match[3]);
        if (!bytes) {
          res.writeHead(404).end();
          return;
        }
        res.setHeader('Content-Type', types[extname(match[3]).slice(1).toLowerCase()]);
        res.end(bytes);
        return;
      }
      requireValid(
        !match[3] && req.method === (['access', 'audit'].includes(action) ? 'GET' : 'POST'),
      );
      async function authenticate() {
        const token = /^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization)?.[1];
        const grant = token && (await loadGrants()).find((g) => g.tokenHash === digest(token));
        if (!grant || !(Date.parse(grant.expiresAt) > Date.now())) throw new PublicationError(401);
        actor = grant.subjectId;
        if (id !== grant.campaignId) throw new PublicationError(403);
        return grant;
      }
      let grant = await authenticate(),
        input = {};
      if (req.method === 'POST') {
        if (action === 'publish') {
          if (!host.apply(id, grant, 'access').capabilities.includes('publish'))
            throw new PublicationError(403);
          dir = await mkdtemp(join(tmpdir(), 'qk-stage-'));
        }
        input = await receive(req, dir, action === 'publish');
        grant = await authenticate();
      }
      const base = /^"([a-f0-9-]{36})"$/.exec(req.headers['if-match'])?.[1];
      delegated = true;
      const result = host.apply(id, grant, action, input, base);
      if (result.revision) res.setHeader('ETag', '"' + result.revision + '"');
      res.end(JSON.stringify(result));
    } catch (e) {
      const status = e instanceof PublicationError ? e.status : 400;
      if (id && !delegated)
        host.audit(
          id,
          actor || 'anonymous',
          action === 'publish' ? 'publish' : 'request',
          null,
          status,
        );
      res.writeHead(status).end(JSON.stringify({ error: new PublicationError(status).message }));
    } finally {
      if (dir) await rm(dir, { recursive: true, force: true });
    }
  });
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const [db, grants, port = '4919'] = process.argv.slice(2);
  if (!db || !grants) throw Error('Provide private database and grant file paths.');
  const entry = process.env.QK_COMPANION_ENTRY;
  const loader = (file) => async () => JSON.parse(await readFile(file, 'utf8'));
  publicationServer(
    openPublicationHost(db),
    loader(grants),
    entry ? loader(entry) : undefined,
  ).listen(Number(port), '127.0.0.1');
}
