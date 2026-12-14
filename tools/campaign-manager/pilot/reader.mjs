import { readFileSync, readdirSync } from 'node:fs';
import { join, extname } from 'node:path';
import { hash, check } from './accounts.mjs';
import { projectDraft } from './draft.mjs';

export const schema = 1;
export function snapshot(slug, draft, audience = 'public') {
  const { manifestEntry, campaign, characters, sessions, maps, npcs, quests } = projectDraft(
    slug,
    draft,
    audience,
  );
  const paths = { 'campaigns/campaigns.json': [manifestEntry] };
  const data = 'campaigns/' + slug + '/data/';
  paths[data + 'campaign.json'] = campaign;
  for (const [kind, items] of Object.entries({ characters, sessions, npcs, quests })) {
    paths[data + kind + '/manifest.json'] = items.map((item) => item.id + '.json');
    for (const item of items) paths[data + kind + '/' + item.id + '.json'] = item;
  }
  paths[data + 'maps.json'] = maps;
  for (const group of ['party', 'npc']) paths[data + group + '-relationships.json'] = [];
  const media = [
    ...new Set(
      [...maps, ...sessions].flatMap((m) =>
        m.images.map((i) => i.url.split('/').pop().split('.')[0]),
      ),
    ),
  ].sort();
  return { schema, slug, paths, media, ...(audience === 'public' ? {} : { audience }) };
}
const types = {
  '.html': 'text/html; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.json': 'application/json',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};
export function loadShell(dir) {
  const assets = new Map();
  for (const file of readdirSync(dir)) {
    if (
      /^(?:(?:chunk|main|polyfills)-[\w-]+\.js|styles-[\w-]+\.css|favicon\.(svg|ico)|manifest.webmanifest)$/.test(
        file,
      )
    )
      assets.set(file, readFileSync(join(dir, file)));
  }
  for (const icon of readdirSync(join(dir, 'icons')))
    if (/^[\w-]+\.png$/.test(icon))
      assets.set('icons/' + icon, readFileSync(join(dir, 'icons', icon)));
  const html = readFileSync(join(dir, 'index.html'), 'utf8')
    .replace(/<link[^>]*https:\/\/fonts\.[^>]+>/g, '')
    .replace(/media="print" onload="[^"]+"/g, 'media="all"');
  check(
    html.includes('<base href="') && [...assets.keys()].some((n) => n.startsWith('main-')),
    'schema',
    422,
  );
  const app = hash(
    JSON.stringify([hash(html), ...[...assets].map(([key, data]) => [key, hash(data)])]),
  );
  return { assets, html, app };
}
// The reader never serves a directory. Only the exact projection and the application allowlist exist.
export function deliver(res, shell, entry, mount, path, preview = false) {
  const { revision, content, readImage } = entry;
  check(
    content.schema === schema &&
      (preview || !content.audience) &&
      /^[a-f0-9]{64}$/.test(revision) &&
      /^\/(?:[a-zA-Z0-9_-]+\/)*$/.test(mount),
    'schema',
    422,
  );
  const { slug, media, paths } = content;
  const imageNames = media.map((id) => 'campaigns/' + slug + '/images/maps/' + id + '.png');
  const offline = [
    'index.html',
    ...shell.assets.keys(),
    ...Object.keys(paths),
    ...imageNames,
    'publication.json',
  ];
  const worker = path === 'ngsw-worker.js';
  if (preview && worker) {
    res.writeHead(404);
    res.end();
    return;
  }
  let bytes;
  if (worker) {
    const cache = 'qk:' + hash(mount + revision + shell.app);
    bytes =
      'const version=' +
      JSON.stringify(cache) +
      ',files=' +
      JSON.stringify(offline) +
      ';\n' +
      workerCode;
  } else if (path === 'publication.json')
    bytes = JSON.stringify({ schema, app: shell.app, slug, revision, media });
  else if (Object.hasOwn(paths, path)) bytes = JSON.stringify(paths[path]);
  else if (imageNames.includes(path)) bytes = readImage(media[imageNames.indexOf(path)]);
  else if (path === 'manifest.webmanifest')
    bytes = JSON.stringify({
      name: 'QuestKeeper',
      start_url: './' + slug,
      scope: './',
      display: 'standalone',
    });
  else if (shell.assets.has(path)) bytes = shell.assets.get(path);
  else if (
    !path ||
    path === 'index.html' ||
    ((path === slug || path.startsWith(slug + '/')) && !extname(path))
  ) {
    path = 'index.html';
    bytes = shell.html.replace(/<base href="[^"]*"/, '<base href="' + mount + '"');
  }
  if (!bytes) {
    res.writeHead(404);
    res.end();
    return;
  }
  res.setHeader('Cache-Control', preview ? 'private, no-store' : 'no-cache');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; frame-ancestors 'none'; object-src 'none'; base-uri 'self'; worker-src " +
      (preview ? "'none'" : "'self'"),
  );
  res.setHeader('Content-Type', types[extname(path)] || 'application/octet-stream');
  res.end(bytes);
}

const workerCode = `
const base=self.registration.scope;
const known=new Set(files.map(p=>new URL(p,base).href));
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const store=await caches.open(version);
 await store.addAll([...known]);
 await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
 const url=new URL(e.request.url);
 if(e.request.method!=='GET'||!url.href.startsWith(base))return;
 url.search='';
 const key=e.request.mode==='navigate'&&!known.has(url.href)?new URL('index.html',base).href:url.href;
 if(!known.has(key))return;
 e.respondWith(caches.open(version).then(async s=>await s.match(key)||fetch(e.request)));
});`;
export function publicReader(shell, resolve, base = '/') {
  check(/^\/(?:[a-z0-9_-]+\/)*$/.test(base));
  return (req, res) => {
    try {
      if (req.method !== 'GET' || !req.url.startsWith(base)) throw Error();
      const [slug, ref, ...rest] = req.url.slice(base.length).split('?')[0].split('/');
      if (!/^[a-z][a-z0-9-]{1,39}$/.test(slug)) throw Error();
      const entry = resolve(slug);
      if (!entry) throw Error();
      const mount = base + slug + '/' + entry.revision + '/';
      if (ref !== entry.revision) {
        if (ref && /^[a-f0-9]{64}$/.test(ref)) {
          if (!req.headers.accept?.includes('text/html')) throw Error();
        } else if (ref) throw Error();
        res.writeHead(302, { Location: mount + slug, 'Cache-Control': 'no-store' });
        res.end();
        return;
      }
      deliver(res, shell, entry, mount, rest.join('/'));
    } catch {
      res.writeHead(404, { 'Cache-Control': 'no-store' });
      res.end();
    }
  };
}
