import { edge } from './edge.mjs';
import { statSync } from 'node:fs';

const env = process.env;
if (env.QK_SERVICE === 'reader') edge().listen(Number(env.PORT || 8080), '::');
else {
  if (
    env.QK_SERVICE !== 'desk' ||
    env.RAILWAY_VOLUME_MOUNT_PATH !== '/data' ||
    statSync('/data').dev === statSync('/').dev
  )
    throw Error('A dedicated Railway volume at /data is required.');
  process.umask(0o077);
  env.QK_DESK_DB = '/data/desk.sqlite';
  env.QK_READER_BUILD = '/app/browser';
  await import('./start.mjs');
}
