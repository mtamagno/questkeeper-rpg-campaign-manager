import assert from 'node:assert/strict';
import test from 'node:test';
import { inspectPublicFixture, marker } from '../../../scripts/check-audience-fixture.mjs';
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  existsSync,
  rmSync,
  realpathSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';

import {
  projectPublicCampaigns,
  readRetiredQuestAssets,
} from '../../../scripts/project-public-campaigns.cjs';
import { removeRetiredQuestAssets } from '../publishing.mjs';
import { readPersonalQuestCopy } from '../../../src/app/guild/models/personal-quest-copy.model.ts';

const personal = {
  schemaVersion: 1,
  id: 'hidden-route',
  scope: 'character',
  ownerCharacterIds: ['mira', 'aria'],
  audience: 'owners',
  importance: 'major',
  title: { en: 'Protected heading' },
  summary: { en: 'Protected summary' },
  updates: [
    {
      id: 'heard',
      state: 'active',
      recordedAt: '2026-11-30',
      progress: { en: 'Protected progress' },
      nextObjective: { en: 'Protected objective' },
    },
  ],
};

test('public projection removes protected records and exclusive images, including old manifest entries', async (t) => {
  const temp = realpathSync(tmpdir());
  const root = mkdtempSync(join(temp, 'questkeeper-projection-'));
  t.after(() => {
    assert.match(relative(temp, realpathSync(root)), /^questkeeper-projection-[\w-]+$/);
    rmSync(root, { recursive: true, force: true });
  });
  const campaigns = join(root, 'src', 'campaigns');
  const put = (file, value) => {
    const target = join(campaigns, file);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, JSON.stringify(value));
  };
  put('campaigns.json', [{ id: 'test-campaign' }, { id: 'legacy' }]);
  put('legacy/data/campaign.json', { id: 'legacy' });
  put('test-campaign/data/campaign.json', { id: 'test-campaign' });
  const quest = {
    ...personal,
    summary: { en: marker('recipient') },
    updates: [{ ...personal.updates[0], image: { url: 'images/quests/private.png' } }],
  };
  const shared = {
    ...personal,
    id: 'shared',
    audience: 'party',
    title: { en: 'Public heading' },
    summary: { en: 'Public summary' },
    reviewEvidenceIds: ['test-hash'],
    updates: [
      {
        ...personal.updates[0],
        progress: { en: 'Public progress' },
        nextObjective: { en: 'Public objective' },
        image: { url: 'images/quests/shared.png' },
      },
    ],
  };
  put('test-campaign/data/quests/manifest.json', ['hidden-route.json', 'gm.json', 'shared.json']);
  put('test-campaign/data/quests/hidden-route.json', quest);
  put('test-campaign/data/quests/gm.json', {
    ...quest,
    id: 'gm',
    summary: { en: marker('gm') },
    audience: 'gm',
    updates: [{ ...quest.updates[0], image: { url: 'images/quests/shared.png' } }],
  });
  put('test-campaign/data/quests/shared.json', shared);
  put('test-campaign/data/quests/orphan.json', quest);
  for (const artifact of [
    'private.png',
    'display/private.jpg',
    'thumbs/private.png',
    'shared.png',
  ]) {
    put('test-campaign/images/quests/' + artifact, 'synthetic image');
  }
  const { destination, retired } = projectPublicCampaigns(root);
  assert.deepEqual(await inspectPublicFixture(destination), []);
  const projected = join(destination, 'test-campaign');
  const manifest = JSON.parse(readFileSync(join(projected, 'data/quests/manifest.json'), 'utf8'));
  assert.deepEqual(manifest, ['shared.json']);
  assert.ok(existsSync(join(destination, 'legacy/data/campaign.json')));
  assert.ok(!existsSync(join(destination, 'legacy/data/quests')));
  const publicFile = JSON.parse(readFileSync(join(projected, 'data/quests/shared.json'), 'utf8'));
  assert.equal(publicFile.audience, 'party');
  assert.equal(publicFile.reviewEvidenceIds, undefined);
  for (const name of ['hidden-route', 'gm', 'orphan']) {
    assert.ok(!existsSync(join(projected, 'data/quests', name + '.json')));
  }
  for (const hidden of ['private.png', 'display/private.jpg', 'thumbs/private.png']) {
    assert.ok(!existsSync(join(projected, 'images/quests', hidden)));
  }
  assert.ok(existsSync(join(projected, 'images/quests/shared.png')));
  assert.deepEqual(retired, readRetiredQuestAssets(root));
  assert.ok(retired.includes('campaigns/test-campaign/data/quests/hidden-route.json'));
  assert.ok(!retired.includes('campaigns/test-campaign/images/quests/shared.png'));
  put('test-campaign/data/quests/manifest.json', ['shared.json']);
  put('test-campaign/data/quests/shared.json', { ...shared, audience: 'owners' });
  projectPublicCampaigns(root);
  assert.ok(!existsSync(join(projected, 'data/quests/shared.json')));
});

test('personal copies work for each named owner and reject a different profile or GM content', () => {
  const bundle = {
    schema: 'questkeeper-owner-quests',
    version: 1,
    campaignId: 'test-campaign',
    ownerId: 'mira',
    quests: [personal],
  };
  assert.deepEqual(readPersonalQuestCopy(bundle, 'test-campaign', 'mira'), [personal]);
  assert.deepEqual(readPersonalQuestCopy({ ...bundle, ownerId: 'aria' }, 'test-campaign', 'aria'), [
    personal,
  ]);
  assert.throws(() => readPersonalQuestCopy(bundle, 'other-campaign', 'mira'));
  assert.throws(() => readPersonalQuestCopy(bundle, 'test-campaign', 'aria'));
  assert.throws(() =>
    readPersonalQuestCopy({ ...bundle, ownerId: 'intruder' }, 'test-campaign', 'intruder'),
  );
  assert.throws(() =>
    readPersonalQuestCopy(
      { ...bundle, quests: [{ ...personal, audience: 'gm' }] },
      'test-campaign',
      'mira',
    ),
  );
  assert.throws(() =>
    readPersonalQuestCopy({ ...bundle, quests: [personal, personal] }, 'test-campaign', 'mira'),
  );
});

test('FTP retirement deletes only existing paths in its selected destination', async () => {
  const directory = (name) => ({ name, isDirectory: true });
  const file = (name) => ({ name, isFile: true });
  const remote = new Map([
    ['/site', [directory('campaigns')]],
    ['/site/campaigns', [directory('test-campaign')]],
    ['/site/campaigns/test-campaign', [directory('data')]],
    ['/site/campaigns/test-campaign/data', [directory('quests')]],
    ['/site/campaigns/test-campaign/data/quests', [file('private.json'), file('public.json')]],
  ]);
  const removed = [];
  await removeRetiredQuestAssets(
    {
      list: async (folder) => {
        assert.ok(remote.has(folder));
        return remote.get(folder);
      },
      remove: async (path) => removed.push(path),
    },
    '/site',
    [
      'campaigns/test-campaign/data/quests/private.json',
      'campaigns/test-campaign/data/quests/missing.json',
      'campaigns/test-campaign/images/quests/missing.png',
    ],
  );
  assert.deepEqual(removed, ['/site/campaigns/test-campaign/data/quests/private.json']);
});
