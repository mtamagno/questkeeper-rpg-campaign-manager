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
    sessions: [],
  };
  const images = {};
  for (const c of source.characters)
    draft.characters.push({
      id: c.id,
      title: localized(c.name),
      summary: localized(c.publicProfile?.traits ?? c.publicProfile?.backstory),
    });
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
  for (const m of source.maps) {
    const item = { id: m.id, title: localized(m.name), summary: localized(m.description) };
    const url = m.images?.[0]?.url;
    if (url && /^images\/[a-zA-Z0-9_/-]+\.(?:png|jpe?g|webp)$/i.test(url)) {
      const file = await realpath(join(folder, url));
      check(file.startsWith(folder + sep));
      const bytes = await picture((await readFile(file)).toString('base64'));
      item.image = hash(bytes);
      images[item.image] = bytes.toString('base64');
    }
    draft.maps.push(item);
  }
  return { slug, draft: normalizeDraft(draft), images };
}
export async function toLocal(root, slug, bundle) {
  validateId(slug);
  const ready = await prepareDraft('create', { slug, bundle });
  const projected = projectDraft(slug, ready.draft);
  const paths = new Map();
  for (const map of projected.maps)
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
