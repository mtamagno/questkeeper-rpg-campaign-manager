import { mkdir, copyFile, writeFile, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { loadShell } from '../tools/campaign-manager/pilot/reader.mjs';

const [dest, kind] = process.argv.slice(2);
if (!dest || !['reader', 'desk'].includes(kind))
  throw Error('Use a new private destination and reader or desk.');
const folder = resolve(dest);
await mkdir(folder);
const mgr = 'tools/campaign-manager/';
const copy = async (file) => {
  await mkdir(join(folder, file, '..'), { recursive: true });
  await copyFile(file, join(folder, file));
};
const source = JSON.parse(await readFile('package.json', 'utf8'));
if (source.name !== 'questkeeper-rpg-campaign-manager') throw Error('Use the public checkout');
for (const name of ['host.mjs', 'edge.mjs']) await copy(mgr + 'pilot/' + name);
let install = '';
if (kind === 'desk') {
  for (const name of [
    'campaign-authority',
    'entity-identity',
    'quest-contract',
    'campaign-locales',
    'language-catalog',
    'ruleset-profiles',
  ])
    await copy(mgr + name + '.mjs');
  for (const name of [
    'index.html',
    'desk.js',
    'google-return.js',
    'google-signin.png',
    'labels.json',
    'desk.css',
    'scribe.mjs',
    'scribe-worker.mjs',
    'coast.svg',
    'accounts.mjs',
    'profiles.mjs',
    'illustrations.mjs',
    'draft.mjs',
    'server.mjs',
    'limits.mjs',
    'publications.mjs',
    'reader.mjs',
    'start.mjs',
    'domains.mjs',
    'handouts.mjs',
    'static.mjs',
    'destinations.mjs',
    'pages.mjs',
    'ftps.mjs',
  ])
    await copy(mgr + 'pilot/' + name);
  const shell = loadShell('dist/campaign-companion/browser');
  await mkdir(join(folder, 'browser/icons'), { recursive: true });
  for (const [name, bytes] of shell.assets) await writeFile(join(folder, 'browser', name), bytes);
  await writeFile(join(folder, 'browser/index.html'), shell.html);
  const lock = JSON.parse(await readFile('package-lock.json', 'utf8'));
  const dependencies = Object.fromEntries(
    ['sharp', 'basic-ftp', 'jose', '@mlc-ai/web-llm'].map((name) => [
      name,
      lock.packages['node_modules/' + name].version,
    ]),
  );
  await writeFile(
    join(folder, 'package.json'),
    JSON.stringify({
      name: 'questkeeper-host',
      version: source.version,
      private: true,
      dependencies,
    }),
  );
  install = 'RUN npm install --omit=dev --no-audit --no-fund';
}
await writeFile(
  join(folder, 'Dockerfile'),
  [
    'FROM node:26-bookworm-slim',
    'WORKDIR /app',
    'COPY . .',
    install,
    'ENV QK_SERVICE=' + kind,
    'CMD ["node","tools/campaign-manager/pilot/host.mjs"]',
    '',
  ].join('\n'),
);
