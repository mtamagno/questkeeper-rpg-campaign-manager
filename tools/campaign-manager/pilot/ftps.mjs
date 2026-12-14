import { Client } from 'basic-ftp';
import { isIPv4 } from 'node:net';
import { Readable, Writable } from 'node:stream';
import { check, secret } from './accounts.mjs';
import { dirname } from 'node:path/posix';

export function publicAddress(ip) {
  check(typeof ip === 'string' && isIPv4(ip));
  const [a, b, c] = ip.split('.').map(Number);
  check(
    a > 0 &&
      a < 224 &&
      ![10, 127].includes(a) &&
      !(a === 100 && b >= 64 && b < 128) &&
      !(a === 169 && b === 254) &&
      !(a === 172 && b >= 16 && b <= 31) &&
      !(a === 192 && [0, 88, 168].includes(b)) &&
      !(a === 198 && [18, 19, 51].includes(b)) &&
      !(a === 203 && b === 0 && c === 113),
  );
  return ip;
}
export async function ftps(target, artifact, guard) {
  const { ip, host, user, password } = target;
  check(/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(host) && user && password);
  const client = new Client(20000, { allowSeparateTransferHost: false });
  try {
    await client.access({
      host: publicAddress(ip),
      user,
      password,
      secure: true,
      secureOptions: { servername: host, rejectUnauthorized: true, minVersion: 'TLSv1.2' },
    });
    await transfer(client, target, artifact, guard);
  } finally {
    client.close();
  }
}
export async function transfer(client, { marker, slug }, artifact, guard) {
  await client.send('PROT P');
  check((await client.pwd()) === '/');
  let proof = '';
  await client.downloadTo(
    new Writable({
      write(chunk, _, done) {
        proof += chunk.toString();
        done(proof.length > 256 ? Error('marker') : undefined);
      },
    }),
    '/.questkeeper',
  );
  check(proof.trim() === slug + ' ' + marker);
  if (!artifact) return;
  const upload = async (data, path) => {
    await client.uploadFrom(Readable.from([data]), '/' + path);
    check((await client.size('/' + path)) === data.length);
  };
  const folders = new Set();
  for (const [path, data] of artifact.files) {
    if (path === artifact.index) continue;
    const dir = dirname(path);
    if (!folders.has(dir)) {
      await client.ensureDir('/' + dir);
      folders.add(dir);
    }
    await upload(data, path);
  }
  const staging = artifact.root + '/pending-' + secret() + '.html';
  await upload(artifact.files.get(artifact.index), staging);
  guard();
  await client.rename('/' + staging, '/' + artifact.index);
}
