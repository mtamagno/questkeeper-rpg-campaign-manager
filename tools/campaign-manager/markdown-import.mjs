import { readdir } from 'node:fs/promises';
import { join, posix } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parse } from 'yaml';
import {
  archiveStage,
  archiveRow,
  localFile,
  value,
  unknownRights,
  issue,
  stageCommand,
} from './archive-source.mjs';
const media = /\.(?:png|jpe?g|webp|gif|mp3|ogg|pdf)$/i;
const fold = (s) => s.normalize('NFC').toLowerCase();
async function inventory(root, folder = '') {
  const files = [];
  for (const item of await readdir(join(root, folder), { withFileTypes: true })) {
    if (item.name.startsWith('.') || item.isSymbolicLink()) continue;
    const name = posix.join(folder, item.name);
    if (item.isDirectory()) files.push(...(await inventory(root, name)));
    else if (item.isFile()) files.push(name);
  }
  return files.sort();
}
function kindFor(file, front, options) {
  const tags = [front.tags ?? []].flat();
  return (
    options.templates?.[front.template] ??
    tags.map((t) => options.tags?.[t]).find(Boolean) ??
    Object.entries(options.folders ?? {})
      .filter(([dir]) => file.startsWith(dir + '/'))
      .sort(([a], [b]) => b.length - a.length)[0]?.[1] ??
    'note'
  );
}
export async function markdownStage(root, config) {
  const stage = archiveStage('markdown', config.sourceIdentity),
    paths = new Map(),
    notes = [];
  for (const file of await inventory(root)) {
    if (!/\.md$/i.test(file) && !media.test(file)) continue;
    const data = await localFile(root, file);
    let row;
    if (media.test(file)) {
      row = archiveRow(stage, 'media', file, file);
      row.values.content = value(file, 'file', data.toString('base64'), unknownRights);
      row.values.filename = value(file, 'name', posix.basename(file), unknownRights);
    } else {
      const source = data.toString('utf8').replace(/^\uFEFF/, '');
      const header = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(source);
      if (/^---\r?\n/.test(source) && !header) throw Error('Unclosed YAML in ' + file);
      const front = header ? (parse(header[1], { schema: 'core', maxAliasCount: 0 }) ?? {}) : {};
      if (typeof front !== 'object' || Array.isArray(front))
        throw Error('Expected YAML fields in ' + file);
      const body = source.slice(header?.[0].length ?? 0);
      row = archiveRow(stage, kindFor(file, front, config), String(front.id ?? file), file);
      row.values.title = value(file, 'title', String(front.title ?? posix.basename(file, '.md')));
      row.values.prose = value(file, 'body', body, unknownRights);
      row.values.frontMatter = value(file, 'front matter', front);
      notes.push({ file, row, body });
    }
    paths.set(file, row);
  }
  const entries = [...paths.keys()];
  for (const [file, row] of paths) {
    if (entries.filter((p) => fold(p) === fold(file)).length > 1)
      issue(row, file, 'caseCollision', file, 'Rename colliding paths.');
  }
  for (const { file, row, body } of notes) {
    if (/<\/?[a-z][^>]*>|^```(?:dataview|dataviewjs|javascript)|\!\[\[[^\]]+\.canvas/i.test(body))
      issue(
        row,
        file,
        'unsupportedMarkup',
        'HTML, query or embed',
        'Retained as inert text. Review before reuse.',
      );
    const links = body.matchAll(/!?\[\[([^\]]+)\]\]|!?\[[^\]]*\]\(([^)]+)\)/g);
    for (const [i, m] of [...links].entries()) {
      let name = (m[1] ?? m[2]).split('|')[0].split('#')[0].trim();
      if (!name) continue;
      try {
        name = decodeURIComponent(name);
      } catch {
        issue(row, file, 'link' + i, name, 'Invalid link encoding.');
        continue;
      }
      const targets = [name, ...(!posix.extname(name) ? [name + '.md'] : [])];
      const relative = targets.map((t) => posix.normalize(posix.join(posix.dirname(file), t)));
      let found = entries.filter((f) => relative.includes(f));
      if (!found.length && m[1]) found = entries.filter((f) => targets.includes(f));
      if (!found.length && m[1] && !name.includes('/'))
        found = entries.filter((f) => targets.includes(posix.basename(f)));
      if (found.length === 1) row.links['link' + i] = paths.get(found[0]).id;
      else
        issue(
          row,
          file,
          'link' + i,
          name,
          found.length ? 'Ambiguous note name.' : 'Missing or external target.',
        );
    }
  }
  return stage;
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)
  await stageCommand(markdownStage);
