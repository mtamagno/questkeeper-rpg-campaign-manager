import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { migrate, planMigration, rollback } from '../migrate-host.mjs';
import { openPublicationHost } from '../publication-authority.mjs';
import { issueGrant } from '../publication-server.mjs';
test('operator inventory is read only, detects collisions and resumes only a matching receipt', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'qk-migration-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const [local, remote, backup, database] = ['local', 'remote', 'private', 'db'].map((n) =>
    join(root, n),
  );
  const id = 'campaign_sample',
    owner = 'person_sample';
  const cfg = {
    local,
    remote,
    backup,
    database,
    backend: 'ftp',
    assignments: { demo: { owner, id } },
  };
  async function fixture(dir, name, ids = ['demo']) {
    const data = join(dir, 'demo', 'data');
    for (const n of ['characters', 'npcs', 'sessions']) {
      await mkdir(join(data, n), { recursive: true });
      await writeFile(join(data, n, 'manifest.json'), '[]');
    }
    await writeFile(join(data, 'campaign.json'), JSON.stringify({ name }));
    await writeFile(join(dir, 'campaigns.json'), JSON.stringify(ids.map((id) => ({ id }))));
  }
  await fixture(local, 'private-canary');
  await fixture(remote, 'private-canary');
  const [row] = await planMigration(cfg);
  assert.equal(row.outcome, 'unsupported-legacy');
  assert.ok(!JSON.stringify(row).includes('canary'));
  await assert.rejects(migrate(cfg, 'demo', row.remote));
  assert.deepEqual((await readdir(root)).sort(), ['local', 'remote']);
  cfg.backend = 'managed';
  await fixture(remote, 'private-canary', ['demo', 'demo']);
  await assert.rejects(migrate(cfg, 'demo', row.remote));
  await fixture(remote, 'newer');
  assert.equal((await planMigration(cfg))[0].outcome, 'reconcile');
  await fixture(remote, 'private-canary');
  const claim = await migrate(cfg, 'demo', row.remote);
  assert.deepEqual(await migrate(cfg, 'demo', row.remote), claim);
  await assert.rejects(
    migrate({ ...cfg, assignments: { demo: { id, owner: 'person_another' } } }, 'demo', row.remote),
    { status: 409 },
  );
  await rollback(cfg, claim.receipt);
  await rollback(cfg, claim.receipt);
  const host = openPublicationHost(database);
  try {
    assert.equal(host.readLive(id, 'data/campaign.json'), undefined);
    assert.throws(() => host.apply(id, issueGrant(id, owner).grant, 'access'), { status: 403 });
  } finally {
    host.close();
  }
  assert.equal((await planMigration(cfg))[0].remote, row.remote);
});
