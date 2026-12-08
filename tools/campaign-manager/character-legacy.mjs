import { createHash, randomUUID } from 'node:crypto';
import { link, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const kinds = [
  'identity',
  'portrait',
  'level',
  'relationship',
  'keepsake',
  'memory',
  'promise',
  'epilogue',
];
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const present = (v) => typeof v === 'string' && v.trim().length > 0;
const digest = (b) => createHash('sha256').update(b).digest('hex');
const jsonFile = async (path) => JSON.parse(await readFile(path, 'utf8'));
export function startLegacyDraft(character, locale, system) {
  const local = (v) => (typeof v === 'string' ? v : v?.[locale]);
  const rows = [];
  const add = (kind, title, text) => {
    if (present(text))
      rows.push({
        kind,
        title,
        text,
        selected: false,
        owned: false,
        reuse: 'unknown',
        credit: '',
        license: '',
      });
  };
  add('identity', 'Name', local(character.name));
  add('identity', 'Public backstory', local(character.publicProfile?.backstory));
  for (const item of character.publicProfile?.signatureItems ?? [])
    add('keepsake', local(item.name), local(item.description));
  return { version: 1, portableId: randomUUID(), system, rows };
}
function portableRow(row) {
  if (!kinds.includes(row.kind) || ![row.title, row.text, row.credit, row.license].every(present))
    throw new Error('Missing content, credit or license');
  const clean = {
    kind: row.kind,
    title: row.title,
    text: row.text,
    credit: row.credit,
    license: row.license,
  };
  if (row.kind === 'portrait') {
    const b = Buffer.from(row.image ?? '', 'base64');
    if (
      !b.length ||
      b.length > 8 * 1024 * 1024 ||
      b.toString('base64') !== row.image ||
      !(
        b.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')) ||
        b.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex')) ||
        (b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP')
      )
    )
      throw new Error('Missing or unsupported portable portrait');
    clean.image = row.image;
  }
  return clean;
}
function checked(pkg) {
  if (
    pkg?.version !== 1 ||
    pkg.format !== 'character-legacy' ||
    !uuid.test(pkg.portableId) ||
    !present(pkg.system) ||
    !Array.isArray(pkg.records) ||
    !pkg.records.length
  )
    throw new Error('Invalid character legacy');
  return {
    format: 'character-legacy',
    version: 1,
    portableId: pkg.portableId,
    system: pkg.system,
    records: pkg.records.map(portableRow),
  };
}
export function exportLegacy(draft) {
  if (draft.version !== 1) throw new Error('Unsupported draft');
  const selected = draft.rows.filter((r) => r.selected === true);
  for (const row of selected)
    if (
      row.owned !== true ||
      row.reuse !== 'permitted' ||
      row.audience === 'gm' ||
      (row.kind === 'relationship' && row.otherPartyConsent !== true)
    )
      throw new Error('Selected material lacks ownership, consent or redistribution rights');
  return checked({
    format: 'character-legacy',
    version: 1,
    portableId: draft.portableId,
    system: draft.system,
    records: selected,
  });
}
export async function legacyDestination(action, pkg, dir, slot, system) {
  if (
    !['preview', 'import', 'rollback'].includes(action) ||
    !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slot)
  )
    throw new Error('Invalid operation or destination slot');
  if (action === 'preview') return reviewOrApply(action, pkg, dir, slot, system);
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const lock = join(dir, slot + '.legacy.lock');
  await writeFile(lock, String(process.pid), { flag: 'wx', mode: 0o600 }).catch((e) => {
    if (e.code === 'EEXIST') throw new Error('Character slot is busy');
    throw e;
  });
  try {
    return await reviewOrApply(action, pkg, dir, slot, system);
  } finally {
    await rm(lock, { force: true });
  }
}
async function reviewOrApply(action, pkg, dir, slot, system) {
  const clean = checked(pkg);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slot) || !present(system))
    throw new Error('Choose a destination character slot and system');
  const bytes = Buffer.from(JSON.stringify(clean, null, 2) + '\n');
  const path = join(dir, slot + '.legacy.json');
  const existing = await readFile(path).catch((e) => {
    if (e.code !== 'ENOENT') throw e;
    return null;
  });
  const state = !existing ? 'new' : digest(existing) === digest(bytes) ? 'identical' : 'conflict';
  const review = {
    state,
    slot,
    sha256: digest(bytes),
    system: clean.system,
    records: clean.records.map(({ image, ...r }) => ({
      ...r,
      hasPortrait: !!image,
      mappingRequired: r.kind === 'level' && clean.system !== system,
    })),
  };
  if (action === 'preview') return review;
  if (action === 'rollback') {
    if (state === 'conflict') throw new Error('A different archive occupies this slot');
    if (existing) await rm(path);
  } else if (action === 'import') {
    if (state === 'conflict') throw new Error('Choose another slot or review the existing archive');
    if (!existing) {
      await mkdir(dir, { recursive: true, mode: 0o700 });
      const tmp = join(dir, '.' + randomUUID() + '.tmp');
      try {
        await writeFile(tmp, bytes, { flag: 'wx', mode: 0o600 });
        await link(tmp, path);
      } catch (e) {
        if (e.code !== 'EEXIST' || digest(await readFile(path)) !== digest(bytes)) throw e;
      } finally {
        await rm(tmp, { force: true });
      }
    }
  } else throw new Error('Unsupported action');
  return review;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [action, input, ...args] = process.argv.slice(2);
    const data = await jsonFile(input);
    if (action === 'draft')
      await writeFile(args[2], JSON.stringify(startLegacyDraft(data, args[0], args[1]), null, 2), {
        flag: 'wx',
        mode: 0o600,
      });
    else if (action === 'pack') {
      for (const row of data.rows.filter(
        (r) => r.kind === 'portrait' && r.selected === true && present(r.imageFile),
      ))
        row.image = (await readFile(resolve(row.imageFile))).toString('base64');
      await writeFile(args[0], JSON.stringify(exportLegacy(data), null, 2), {
        flag: 'wx',
        mode: 0o600,
      });
    } else console.log(JSON.stringify(await legacyDestination(action, data, ...args), null, 2));
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
