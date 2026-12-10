import { effectiveCampaignCapabilities } from './campaign-authority.mjs';
// Mount on the trusted same-origin server after its session middleware. Only the server
// supplies the verified subject, resolved registry and optional authorized Manager URL.
export function campaignEntryResponse({
  campaignId,
  registry,
  subjectId,
  managePath,
  now = new Date(),
}) {
  const caps = effectiveCampaignCapabilities(registry, { subjectId, now });
  const membership =
    subjectId &&
    registry.memberships.find(
      (m) =>
        m.subjectId === subjectId &&
        m.status === 'active' &&
        (!m.expiresAt || Date.parse(m.expiresAt) > new Date(now).getTime()),
    );
  const hadGrant = subjectId && registry.memberships.some((m) => m.subjectId === subjectId);
  const data = { campaignId, mode: membership?.role ?? (hadGrant ? 'inactive' : 'anonymous') };
  if (membership?.expiresAt) data.expiresAt = membership.expiresAt;
  if (caps.includes('editContent') && managePath) data.managePath = managePath;
  return Response.json(data, {
    headers: { 'Cache-Control': 'private, no-store', Vary: 'Cookie, Authorization' },
  });
}

/** Same-origin Fetch handler. Both callbacks are host-side trusted dependencies. */
export async function serveCampaignEntry(request, { campaignId, lookupCampaign, sessionSubject }) {
  const headers = { 'Cache-Control': 'private, no-store', Vary: 'Cookie, Authorization' };
  if (request.method !== 'GET')
    return new Response(null, { status: 405, headers: { ...headers, Allow: 'GET' } });
  const campaign = await lookupCampaign(campaignId);
  if (!campaign) return new Response(null, { status: 404, headers });
  const subjectId = await sessionSubject(request);
  return campaignEntryResponse({
    campaignId,
    registry: campaign.registry,
    managePath: campaign.managePath,
    subjectId,
  });
}
