import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { readFile, mkdir, rm, writeFile, link } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createInterface } from 'node:readline';
const hash = (v) => createHash('sha256').update(v).digest('hex');
const slug = (v) => typeof v === 'string' && /^[a-z0-9][a-z0-9-]{0,80}$/.test(v);
const scopes = ['read', 'propose'];
const fail = (code) => {
  throw Error(code);
};
const read = async (p) => JSON.parse(await readFile(p, 'utf8'));
async function dir(root, name) {
  const path = join(root, name);
  await mkdir(path, { recursive: true, mode: 0o700 });
  return path;
}
export async function grant(root, campaign, allowed, hours = 1) {
  if (
    !slug(campaign) ||
    !Array.isArray(allowed) ||
    !allowed.length ||
    allowed.some((v) => !scopes.includes(v)) ||
    !Number.isFinite(hours) ||
    hours <= 0 ||
    hours > 24
  )
    fail('invalid_grant');
  const secret = randomBytes(32).toString('hex');
  const id = hash(secret);
  await writeFile(
    join(await dir(root, 'grants'), id + '.json'),
    JSON.stringify({
      campaign,
      scopes: [...new Set(allowed)],
      expires: Date.now() + hours * 3600000,
    }),
    { flag: 'wx', mode: 0o600 },
  );
  return { id, secret };
}
export async function revoke(root, id) {
  if (!/^[a-f0-9]{64}$/.test(id)) fail('invalid_grant');
  await rm(join(root, 'grants', id + '.json'), { force: true });
}
async function request(root, r) {
  if (!r || typeof r !== 'object' || Object.hasOwn(r, 'origin')) fail('origin_denied');
  if (r.version !== 1) fail('unsupported_version_use_v1');
  if (typeof r.token !== 'string' || !/^[a-f0-9]{64}$/.test(r.token)) fail('unauthorized');
  const id = hash(r.token);
  const access = await read(join(root, 'grants', id + '.json')).catch(() => fail('unauthorized'));
  if (access.expires <= Date.now() || r.campaign !== access.campaign) fail('unauthorized');
  if (r.op === 'capabilities')
    return { version: 1, scopes: access.scopes, audience: 'public', expires: access.expires };
  if (!['list', 'propose'].includes(r.op)) fail('unknown_operation');
  if (!access.scopes.includes(r.op === 'list' ? 'read' : 'propose')) fail('forbidden');
  if (r.op === 'list') {
    const offset = r.offset ?? 0,
      limit = r.limit ?? 25;
    if (
      !Number.isSafeInteger(offset) ||
      offset < 0 ||
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 100
    )
      fail('invalid_page');
    let catalog;
    try {
      catalog = await read(join(root, 'catalogs', access.campaign + '.json'));
    } catch (e) {
      if (e.code === 'ENOENT') return { items: [], next: null };
      throw e;
    }
    const items = catalog.filter(
      (i) =>
        i.audience === 'public' &&
        i.published === true &&
        ['campaign', 'entity', 'session', 'media', 'publication'].includes(i.kind) &&
        slug(i.id) &&
        typeof i.label === 'string',
    );
    return {
      items: items
        .slice(offset, offset + limit)
        .map(({ kind, id, label }) => ({ kind, id, label })),
      next: offset + limit < items.length ? offset + limit : null,
    };
  }
  if (!slug(r.key) || typeof r.text !== 'string' || !r.text.trim() || r.text.length > 4000)
    fail('invalid_proposal');
  const receipt = hash(JSON.stringify([id, access.campaign, r.key]));
  const inbox = await dir(root, 'inbox'),
    dest = join(inbox, receipt + '.json'),
    temp = join(inbox, randomUUID() + '.tmp');
  const body = JSON.stringify({
    version: 1,
    receipt,
    campaign: access.campaign,
    text: r.text,
    state: 'pending',
  });
  await writeFile(temp, body, { mode: 0o600, flag: 'wx' });
  try {
    await link(temp, dest);
  } catch (e) {
    if (e.code !== 'EEXIST') throw e;
    if ((await readFile(dest, 'utf8')) !== body) fail('key_conflict');
  } finally {
    await rm(temp, { force: true });
  }
  return { receipt, state: 'pending' };
}
const errors = new Set([
  'origin_denied',
  'unsupported_version_use_v1',
  'unauthorized',
  'unknown_operation',
  'forbidden',
  'invalid_page',
  'invalid_proposal',
  'key_conflict',
]);
export async function localRequest(root, r) {
  try {
    return { ok: true, result: await request(root, r) };
  } catch (e) {
    return { ok: false, error: errors.has(e.message) ? e.message : 'unavailable' };
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = join(homedir(), '.questkeeper', 'integration-api');
  try {
    const [op, ...args] = process.argv.slice(2);
    if (op === 'grant') {
      const g = await grant(root, args[0], args[1]?.split(','), Number(args[2] ?? 1));
      console.log(JSON.stringify({ id: g.id, token: g.secret }));
    } else if (op === 'revoke') await revoke(root, args[0]);
    else if (op === 'serve') {
      for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
        let reply;
        try {
          reply =
            line.length > 16384
              ? { ok: false, error: 'too_large' }
              : await localRequest(root, JSON.parse(line));
        } catch {
          reply = { ok: false, error: 'invalid_json' };
        }
        console.log(JSON.stringify(reply));
      }
    } else fail('Use grant CAMPAIGN read,propose HOURS, revoke ID, or serve.');
  } catch {
    console.error('Local API operation failed. Check arguments and private configuration.');
    process.exitCode = 1;
  }
}
