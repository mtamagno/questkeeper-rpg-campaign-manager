import { deliver } from './reader.mjs';
import { check, hash } from './accounts.mjs';

// A promotion only replaces the entry page. Earlier trees remain addressable,
// so hosts must be dedicated to material approved for permanent publication.
export function standalone(shell, entry, base) {
  const { slug, paths, media } = entry.content;
  check(
    !entry.content.audience &&
      /^[a-z][a-z0-9-]{1,39}$/.test(slug) &&
      hash(JSON.stringify(entry.content)) === entry.revision,
  );
  const root = 'qk-' + slug,
    version = hash(shell.app + entry.revision),
    prefix = root + '/' + version + '/';
  const mount = base + prefix;
  const files = new Map();
  function add(name, bytes) {
    check(/^(?:[\w-]+\/)*[\w-]+(?:\.[\w-]+)*$/.test(name) && bytes);
    files.set(name, Buffer.from(bytes));
  }
  for (const path of new Set([
    'index.html',
    'publication.json',
    'ngsw-worker.js',
    ...shell.assets.keys(),
    ...Object.keys(paths),
    ...media.map((id) => 'campaigns/' + slug + '/images/maps/' + id + '.png'),
  ])) {
    deliver(
      {
        setHeader() {},
        writeHead() {
          throw Error('Missing asset');
        },
        end(bytes) {
          if (path.endsWith('.png') && path.startsWith('campaigns/'))
            check(path.endsWith('/' + hash(bytes) + '.png'));
          add(prefix + path, bytes);
        },
      },
      shell,
      entry,
      mount,
      path,
    );
  }
  const html = files.get(prefix + 'index.html');
  const routes = [
    '',
    'party',
    'party/relationships',
    'npcs',
    'npcs/relationships',
    'campaign',
    'campaign/clues',
    'campaign/timeline',
    'campaign/reading-list',
    'campaign/search',
    'campaign/quests',
    'campaign/rules',
    'campaign/story-so-far',
    'campaign/table-moments',
    'maps',
    'memories',
    'gallery',
    'settings',
  ];
  const data = 'campaigns/' + slug + '/data/';
  for (const [collection, path] of [
    ['characters', 'party'],
    ['sessions', 'campaign/story'],
  ])
    for (const name of paths[data + collection + '/manifest.json'])
      routes.push(path + '/' + name.slice(0, -5));
  for (const map of paths[data + 'maps.json']) routes.push('maps/' + map.id);
  for (const route of routes)
    add(prefix + slug + '/' + (route ? route + '/' : '') + 'index.html', html);
  const start = mount + slug + '/';
  const index = root + '/index.html';
  add(
    index,
    '<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=' +
      start +
      '"><title>QuestKeeper</title><a href="' +
      start +
      '">QuestKeeper</a>',
  );
  return { files, index, root, start, version };
}
