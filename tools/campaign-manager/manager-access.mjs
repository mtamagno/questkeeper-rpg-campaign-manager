import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { collectRelease, PublicationError } from './publication-authority.mjs';
import { remoteAction } from './publication-client.mjs';

export async function bindings(filename = process.env.QK_MANAGER_GRANTS) {
  if (!filename) return new Map();
  try {
    const { campaigns } = JSON.parse(await readFile(filename, 'utf8'));
    if (
      !campaigns ||
      typeof campaigns !== 'object' ||
      Array.isArray(campaigns) ||
      !Object.keys(campaigns).length
    )
      throw Error();
    const map = new Map();
    for (const [id, binding] of Object.entries(campaigns)) {
      if (!/^[a-z0-9_-]+$/.test(id) || !binding || typeof binding !== 'object') throw Error();
      map.set(id, binding);
    }
    return map;
  } catch {
    throw new PublicationError(403);
  }
}
export async function accessFor(binding) {
  if (!binding) return null;
  if (binding.copyOnly === true) return { mode: 'copy', capabilities: [] };
  try {
    const access = await remoteAction(binding);
    if (!Array.isArray(access.capabilities)) throw Error();
    return access;
  } catch {
    return { mode: 'offline', capabilities: [] };
  }
}
export async function withAccess(state, map) {
  await Promise.all(
    state.campaigns.map(async (item) => {
      const binding = map.get(item.id);
      if (binding) item.access = await accessFor(binding);
    }),
  );
  return state;
}
export async function campaignGate(map, id, method, path) {
  if (!map.size) return;
  if (!/^[a-z0-9_-]+$/.test(id)) throw new PublicationError(403);
  const binding = map.get(id);
  if (!binding) return;
  const access = await accessFor(binding);
  if (path[0] === 'preparation' && !['owner', 'gm'].includes(access.mode))
    throw new PublicationError(403);
  if (method === 'GET' && !path.length) return access;
  if (
    !access.capabilities.includes('editContent') ||
    access.deleted ||
    (!path.length && method === 'DELETE')
  )
    throw new PublicationError(403);
}
export async function sharingAction(
  binding,
  { action, base, confirm, subjectId, role, revision, hash },
  directory,
) {
  if (
    !binding ||
    binding.copyOnly ||
    ![
      'review',
      'publish',
      'request',
      'invite',
      'acceptInvite',
      'revoke',
      'transfer',
      'cancel',
      'acceptTransfer',
      'restore',
      'unpublish',
      'delete',
    ].includes(action)
  )
    throw new PublicationError(403);
  const input = { confirm, subjectId, role, revision };
  if (action === 'review' || action === 'publish') {
    const access = await accessFor(binding);
    if (!access.capabilities.includes('publish') || access.deleted) throw new PublicationError(403);
    if (base !== access.revision) throw new PublicationError(412);
    let release;
    try {
      release = await collectRelease(directory);
    } catch {
      throw new PublicationError(400);
    }
    if (action === 'review')
      return {
        hash: release.hash,
        count: release.files.length,
        live: access.releases?.find((r) => r.revision === access.live)?.hash,
      };
    if (hash !== release.hash) throw new PublicationError(412);
    input.release = release;
  }
  return remoteAction(binding, action, input, base);
}
