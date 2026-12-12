import { PublicationError } from './publication-authority.mjs';
export async function* encodeAction(input) {
  const header = Buffer.from(JSON.stringify(input));
  const size = Buffer.alloc(4);
  size.writeUInt32BE(header.length);
  yield size;
  yield header;
  for (const file of input.release?.files ?? []) yield file.read();
}
export async function remoteAction(binding, action = 'access', input = {}, base) {
  try {
    const { url, campaignId, token } = binding;
    const endpoint = new URL(url);
    if (
      endpoint.href !== endpoint.origin + '/' ||
      !(
        endpoint.protocol === 'https:' ||
        (endpoint.protocol === 'http:' && ['127.0.0.1', '[::1]'].includes(endpoint.hostname))
      ) ||
      !/^campaign_[a-z0-9][a-z0-9_-]{5,127}$/.test(campaignId) ||
      !/^[a-zA-Z]+$/.test(action)
    )
      throw new PublicationError(403);
    const read = ['access', 'audit'].includes(action);
    const response = await fetch(endpoint.origin + '/v1/' + campaignId + '/' + action, {
      method: read ? 'GET' : 'POST',
      redirect: 'error',
      headers: {
        Authorization: 'Bearer ' + token,
        ...(base ? { 'If-Match': '"' + base + '"' } : {}),
      },
      ...(!read ? { body: encodeAction(input), duplex: 'half' } : {}),
      signal: AbortSignal.timeout(action === 'publish' ? 600000 : 10000),
    });
    if (!response.ok)
      throw new PublicationError(
        [400, 401, 403, 409, 412, 413].includes(response.status) ? response.status : 409,
      );
    return await response.json();
  } catch (error) {
    throw error instanceof PublicationError ? error : new PublicationError(409);
  }
}
