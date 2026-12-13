import { mkdir, readFile, rename, writeFile, rm } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { randomUUID } from 'node:crypto';

const pending = new Set();
function notePath(root, campaign, npc, area) {
  if (
    ![campaign, npc].every((id) => typeof id === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id))
  )
    throw new TypeError('Invalid dossier ID');
  if (!['npc-truth', 'session-prep'].includes(area)) throw Error('Unknown private area');
  return join(root, area, campaign, npc + '.json');
}
export async function readPrivateNote(root, campaign, npc, area) {
  try {
    const value = JSON.parse(await readFile(notePath(root, campaign, npc, area), 'utf8'));
    if (typeof value.text !== 'string' || typeof value.revision !== 'string')
      throw new Error('Unreadable private note');
    return { text: value.text, revision: value.revision };
  } catch (error) {
    if (error.code === 'ENOENT') return { text: '', revision: null };
    throw error;
  }
}
export async function savePrivateNote(root, campaign, npc, area, { text, revision }) {
  if (typeof text !== 'string' || text.length > 32000)
    throw new Error('Private note exceeds 32000 characters');
  const path = notePath(root, campaign, npc, area);
  if (pending.has(path)) throw new Error('Another editor is saving this note');
  pending.add(path);
  const next = { text, revision: randomUUID() };
  const temp = path + '.' + next.revision + '.tmp';
  try {
    if ((await readPrivateNote(root, campaign, npc, area)).revision !== revision)
      throw new Error('Note changed. Reopen it before saving.');
    await mkdir(dirname(path), { recursive: true, mode: 0o700 });
    await writeFile(temp, JSON.stringify(next), { flag: 'wx', mode: 0o600 });
    await rename(temp, path);
    return next;
  } finally {
    pending.delete(path);
    await rm(temp, { force: true });
  }
}
