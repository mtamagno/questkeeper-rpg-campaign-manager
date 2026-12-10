import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createCampaignAuthority,
  grantCampaignMembership,
  revokeCampaignMembership,
} from '../campaign-authority.mjs';
import { campaignEntryResponse } from '../campaign-entry.mjs';
test('entry is scoped to the selected registry and never returns its membership roster', async () => {
  const owner = 'person_alex-000001',
    other = 'person_blair-00001';
  const a = createCampaignAuthority({ campaignId: 'campaign_lamp-000001', ownerSubjectId: owner });
  let b = createCampaignAuthority({ campaignId: 'campaign_moon-000001', ownerSubjectId: other });
  const view = async (registry, subjectId, now) => {
    const response = campaignEntryResponse({
      registry,
      campaignId: registry.campaignId,
      subjectId,
      now,
      managePath: '/manager',
    });
    assert.match(response.headers.get('cache-control'), /no-store/);
    return response.json();
  };
  assert.equal((await view(b)).mode, 'anonymous');
  assert.equal((await view(a, owner)).managePath, '/manager');
  for (const role of ['gm', 'editor', 'player', 'viewer']) {
    const granted = grantCampaignMembership(b, {
      actorSubjectId: other,
      subjectId: owner,
      role,
      now: '2026-01-01',
      expiresAt: '2027-01-01',
    });
    const entry = await view(granted, owner, '2026-12-10');
    assert.equal(entry.mode, role);
    assert.equal(Boolean(entry.managePath), ['gm', 'editor'].includes(role));
    assert(!JSON.stringify(entry).includes(owner));
    assert.equal((await view(granted, owner, '2028-01-01')).mode, 'inactive');
    const revoked = revokeCampaignMembership(granted, {
      actorSubjectId: other,
      subjectId: owner,
      now: '2026-12-10',
    });
    assert.equal((await view(revoked, owner)).mode, 'inactive');
  }
});
