import { readFile, writeFile, realpath } from 'node:fs/promises';
import { join, sep, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { campaignsRoot, getCampaign, importCampaign, validateId } from '../store.mjs';
import { normalizeDraft, prepareDraft, picture, projectDraft } from './draft.mjs';
import { check, hash } from './accounts.mjs';
export async function toDesk(root, slug) {
  const source = await getCampaign(root, slug);
  const registry = source.localeContract.registry;
  const localized = (v) => (typeof v === 'string' ? { [registry.defaultLocale]: v } : v);
  const draft = {
    version: 1,
    registry,
    name: localized(source.manifestEntry.name),
    description: localized(source.manifestEntry.description),
    characters: [],
    maps: [],
    npcs: [],
    quests: [],
    sessions: [],
  };
  const images = {};
  for (const c of source.characters)
    draft.characters.push({
      id: c.id,
      title: localized(c.name),
      summary: localized(c.publicProfile?.traits ?? c.publicProfile?.backstory),
      ...Object.fromEntries(
        ['backstory', 'ideals', 'bonds', 'flaws']
          .filter((k) => c.publicProfile?.[k])
          .map((k) => [k, localized(c.publicProfile[k])]),
      ),
    });
  for (const n of source.npcs ?? []) {
    const profile = n.profile ?? {};
    draft.npcs.push({
      id: n.id,
      title: localized(n.name),
      summary: localized(profile.description),
      allegiance:
        { hostile: 'enemy', 'temporary ally': 'ally' }[n.allegiance] ??
        (['ally', 'enemy'].includes(n.allegiance) ? n.allegiance : 'neutral'),
      sex: localized(n.sex),
      isAlive: n.isAlive,
      isNamed: n.isNamed,
      ...Object.fromEntries(
        ['location', 'role', 'personality', 'knownHistory', 'perceivedMotive'].map((k) => [
          k,
          localized(profile[k]),
        ]),
      ),
    });
  }
  const refTypes = { session: 'sessions', character: 'characters', npc: 'npcs', location: 'maps' };
  for (const q of source.quests ?? []) {
    if (q.audience !== 'party') continue;
    draft.quests.push({
      id: q.id,
      title: localized(q.title),
      summary: localized(q.summary),
      importance: q.importance,
      ownerCharacterIds: q.ownerCharacterIds,
      references: (q.related ?? []).map((r) => refTypes[r.kind] + '/' + r.id),
      updates: q.updates.map((u) => ({
        id: u.id,
        sessionId: u.sessionId,
        state: u.state,
        recordedAt: u.recordedAt.slice(0, 10),
        progress: localized(u.progress),
        nextObjective: localized(u.nextObjective),
      })),
    });
  }
  for (const s of source.sessions)
    draft.sessions.push({
      id: s.id,
      title: localized(s.title),
      summary: localized(s.summary),
      prose: localized(s.prose),
      location: localized(s.location),
      storySoFar: localized(s.storySoFar),
      keyEvents: (s.keyEvents ?? []).map((e) => ({ description: localized(e.description) })),
      date: s.date,
      sessionNumber: s.sessionNumber,
    });
  const folder = await realpath(join(campaignsRoot(root), validateId(slug)));
  async function attach(item, media) {
    const url = media?.url;
    if (url && /^images\/[a-zA-Z0-9_/-]+\.(?:png|jpe?g|webp)$/i.test(url)) {
      const file = await realpath(join(folder, url));
      check(file.startsWith(folder + sep));
      const bytes = await picture((await readFile(file)).toString('base64'));
      item.image = hash(bytes);
      images[item.image] = bytes.toString('base64');
      if (item.sessionNumber !== undefined && media.alt) item.alt = localized(media.alt);
    }
  }
  for (const [index, s] of source.sessions.entries()) {
    if (/^images\/maps\/[a-f0-9]{64}\.png$/.test(s.images?.[0]?.url))
      await attach(draft.sessions[index], s.images[0]);
  }
  for (const m of source.maps) {
    const item = { id: m.id, title: localized(m.name), summary: localized(m.description) };
    if (['unexplored', 'in-progress', 'completed'].includes(m.explorationStatus))
      item.explorationStatus = m.explorationStatus;
    await attach(item, m.images?.[0]);
    draft.maps.push(item);
  }
  return { slug, draft: normalizeDraft(draft), images };
}
export async function toLocal(root, slug, bundle) {
  validateId(slug);
  const ready = await prepareDraft('create', { slug, bundle });
  const projected = projectDraft(slug, ready.draft);
  const paths = new Map();
  for (const map of [...projected.maps, ...projected.sessions])
    for (const { url } of map.images) {
      const bytes = ready.images.get(url.split('/').at(-1).split('.')[0]);
      check(bytes, 'media', 400);
      paths.set(url, bytes);
    }
  await importCampaign(root, projected);
  for (const [url, bytes] of paths)
    await writeFile(join(campaignsRoot(root), slug, url), bytes, { flag: 'wx' });
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const [direction, slug, file] = process.argv.slice(2);
  if (direction === 'export')
    await writeFile(file, JSON.stringify(await toDesk(process.cwd(), slug)), {
      flag: 'wx',
      mode: 0o600,
    });
  else if (direction === 'import-reviewed')
    await toLocal(process.cwd(), slug, JSON.parse(await readFile(file, 'utf8')));
  else throw Error('Use export or import-reviewed, a campaign ID and a private file path.');
}
