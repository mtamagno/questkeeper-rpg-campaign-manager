import { createServer } from 'node:http';
import { resolve, isAbsolute } from 'node:path';
import { openDesk, check } from './accounts.mjs';
import { workspaces, prepareDraft } from './draft.mjs';
import { publications, previewReader, liveLookup } from './publications.mjs';
import { publicReader, loadShell } from './reader.mjs';
import { deskServer } from './server.mjs';

import { limits, limiter } from './limits.mjs';
const env = process.env;
const origin = env.QK_DESK_ORIGIN,
  readerOrigin = env.QK_READER_ORIGIN;
check(
  isAbsolute(env.QK_DESK_DB) &&
    !resolve(env.QK_DESK_DB).startsWith(process.cwd()) &&
    origin !== readerOrigin &&
    new URL(readerOrigin).origin === readerOrigin &&
    readerOrigin.startsWith('https://'),
);
const shell = loadShell(env.QK_READER_BUILD);
const desk = openDesk(env.QK_DESK_DB, { extensions: [workspaces, publications, limits()] });
const api = deskServer(desk, {
  origin,
  readerOrigin,
  reader: previewReader(shell),
  admit: limiter(),
  prepare: prepareDraft,
  clientId: env.QK_GITHUB_ID,
  clientSecret: env.QK_GITHUB_SECRET,
  accounts: new Set(
    env.QK_GITHUB_USERS.split(',')
      .map((id) => id.trim())
      .filter((id) => /^[1-9]\d*$/.test(id)),
  ),
});
const site = createServer(publicReader(shell, liveLookup(desk.db)));
api.listen(4190, '127.0.0.1');
site.listen(4191, '127.0.0.1');
