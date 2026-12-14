import { illustrations } from './illustrations.mjs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { openDesk, check } from './accounts.mjs';
import { workspaces, prepareDraft } from './draft.mjs';
import { publications, previewReader, liveLookup } from './publications.mjs';
import { publicReader, loadShell } from './reader.mjs';
import { domains } from './domains.mjs';
import { destinations } from './destinations.mjs';
import { handouts } from './handouts.mjs';
import { deskServer } from './server.mjs';

import { limits, limiter, privateDatabase } from './limits.mjs';
const env = process.env;
const origin = env.QK_DESK_ORIGIN,
  readerOrigin = env.QK_READER_ORIGIN;
check(
  origin !== readerOrigin &&
    new URL(readerOrigin).origin === readerOrigin &&
    readerOrigin.startsWith('https://'),
);
const shell = loadShell(env.QK_READER_BUILD);
const file = privateDatabase(env.QK_DESK_DB, [
  fileURLToPath(new URL('../../../', import.meta.url)),
  env.QK_READER_BUILD,
]);
const accounts = new Set(
  env.QK_GITHUB_USERS.split(',')
    .map((id) => id.trim())
    .filter((id) => /^[1-9]\d*$/.test(id)),
);
check(accounts.size);
const googleClientId = env.QK_GOOGLE_CLIENT_ID?.trim();
const googleUsers = new Set(
  (env.QK_GOOGLE_USERS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
);
check(!googleUsers.size || googleClientId);
check(!googleClientId || /^[a-zA-Z0-9-]+\.apps\.googleusercontent\.com$/.test(googleClientId));
const aliases = domains(JSON.parse(env.QK_DOMAINS || '[]'), readerOrigin);
check(!env.QK_DOMAINS || env.QK_SERVICE !== 'desk');
const delivery = destinations(shell, JSON.parse(env.QK_TARGETS || '[]'));
const art = illustrations({ account: env.QK_ART_ACCOUNT, token: env.QK_ART_TOKEN });
const desk = openDesk(file, {
  googleClientId,
  googleUsers,
  accounts,
  extensions: [
    workspaces,
    art.install,
    publications,
    handouts,
    delivery.install,
    aliases.install,
    limits(),
  ],
});
const api = deskServer(desk, {
  googleClientId,
  origin,
  dispatch: {
    illustrate: art.illustrate,
    deliver: delivery.deliver,
    activateDomain: aliases.activate,
  },
  readerOrigin,
  reader: previewReader(shell),
  admit: limiter(),
  prepare: prepareDraft,
  clientId: env.QK_GITHUB_ID,
  clientSecret: env.QK_GITHUB_SECRET,
  accounts,
});
const site = createServer(aliases.wrap(desk, publicReader(shell, liveLookup(desk.db))));
const remote = env.QK_SERVICE === 'desk';
const bind = remote ? '::' : '127.0.0.1';
api.listen(remote ? Number(env.PORT || 8080) : 4192, bind);
site.listen(4191, bind);
