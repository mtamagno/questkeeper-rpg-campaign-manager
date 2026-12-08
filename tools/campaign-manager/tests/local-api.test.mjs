import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { grant, revoke, localRequest } from '../local-api.mjs';
test('local integration v1 isolation, pagination, expiry, revocation and retries', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'qk-v1-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const { id, secret } = await grant(root, 'demo', ['read', 'propose']);
  const call = (opts) =>
    localRequest(root, { version: 1, campaign: 'demo', token: secret, ...opts });
  await mkdir(join(root, 'catalogs'));
  await writeFile(
    join(root, 'catalogs/demo.json'),
    JSON.stringify(
      ['a', 'b', 'hidden'].map((id) => ({
        id,
        kind: 'session',
        audience: id === 'hidden' ? 'gm' : 'public',
        label: id,
        published: true,
        privateNotes: 'secret text',
      })),
    ),
  );
  assert.equal((await call({ op: 'list', limit: 1 })).result.next, 1);
  const list = await call({ op: 'list', offset: 1 });
  assert.equal(list.result.items.length, 1);
  assert.doesNotMatch(JSON.stringify(list), /hidden|secret/);
  for (const [opts, error] of [
    [{ origin: 'https://example.invalid' }, 'origin_denied'],
    [{ version: 2 }, 'unsupported_version_use_v1'],
    [{ campaign: 'elsewhere' }, 'unauthorized'],
  ])
    assert.equal((await call(opts)).error, error);
  const p = { op: 'propose', key: 'bells', text: 'Record the bell' };
  const [a, b] = await Promise.all([call(p), call(p)]);
  assert.deepEqual(a, b);
  assert.equal(a.result.state, 'pending');
  assert.equal((await call({ ...p, text: 'different' })).error, 'key_conflict');
  const limited = await grant(root, 'demo', ['read']);
  assert.equal((await call({ ...p, token: limited.secret })).error, 'forbidden');
  const file = join(root, 'grants', id + '.json');
  const g = JSON.parse(await readFile(file));
  await writeFile(file, JSON.stringify({ ...g, expires: 0 }));
  assert.equal((await call({ op: 'list' })).error, 'unauthorized');
  await revoke(root, limited.id);
  const denial = await call({ op: 'list', token: limited.secret });
  assert.equal(denial.error, 'unauthorized');
  assert.ok(!JSON.stringify(denial).includes(limited.secret));
});
