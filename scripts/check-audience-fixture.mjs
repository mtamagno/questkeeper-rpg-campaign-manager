import { readdir, readFile } from 'node:fs/promises';
import { join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gunzipSync, brotliDecompressSync } from 'node:zlib';

// Deliberately synthetic: never collect or print real player material.
export const classes = ['invited', 'recipient', 'gm', 'participant', 'credential'];
export const marker = kind => 'qk-audience-fixture-' + kind + '-91b2';
export async function inspectPublicFixture(root) {
  const findings = [];
  async function visit(dir) {
    for (const entry of await readdir(dir,{withFileTypes:true})) {
      const file = join(dir,entry.name), name = relative(root,file);
      if (entry.isSymbolicLink()) throw Error('Use an isolated artifact without symbolic links.');
      if (entry.isDirectory()) {await visit(file);continue;}
      let bytes = await readFile(file);
      if (file.endsWith('.gz')) bytes = gunzipSync(bytes);
      if (file.endsWith('.br')) bytes = brotliDecompressSync(bytes);
      for (const kind of classes)
        if (name.includes(marker(kind)) || bytes.includes(marker(kind))) findings.push(kind);
    }
  }
  await visit(root);
  return [...new Set(findings)].sort();
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  if (!process.argv[2]) throw Error('Supply the extracted public artifact directory.');
  const hits = await inspectPublicFixture(resolve(process.argv[2]));
  if (hits.length) throw Error('Synthetic private markers in public output: '+hits.join(', '));
  console.log('No seeded private markers found.');
}
