import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { inspectExtensionManifest } from './extension-manifest.mjs';

const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const present = (value) => typeof value === 'string' && !!value.trim();
const canonical = (value) =>
  Array.isArray(value)
    ? value.map(canonical)
    : value && typeof value === 'object'
      ? Object.fromEntries(
          Object.keys(value)
            .sort()
            .map((k) => [k, canonical(value[k])]),
        )
      : value;
const privateName =
  /(?:^|[\/_.-])(?:private|secrets?|credentials?|transcripts?|campaigns?|passwords?|tokens?|env)(?:$|[\/_.-])/i;

function inspectText(text, path) {
  if (
    /-----BEGIN [\w ]*PRIVATE KEY-----|(?:api[_-]?key|password|access[_-]?token|client[_-]?secret)["']?\s*[:=]\s*["'][^"']+|(?:gh[pousr]_|github_pat_|sk-proj-)[a-z\d_-]{12,}/i.test(
      text,
    )
  )
    throw new Error('Potential credential in ' + path);
}

function luminance(hex) {
  if (!/^#[a-f\d]{6}$/i.test(hex)) throw new Error('Expected a six-digit RGB color');
  const [r, g, b] = hex
    .slice(1)
    .match(/../g)
    .map((s) => parseInt(s, 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export async function buildPackage(root, environment) {
  const sources = new Map();
  async function visit(prefix) {
    for (const entry of await readdir(join(root, prefix), { withFileTypes: true })) {
      const path = prefix + entry.name;
      if (
        !/^[a-z0-9][a-z0-9._-]*$/.test(entry.name) ||
        privateName.test(path) ||
        entry.isSymbolicLink()
      )
        throw new Error('Forbidden package path: ' + path);
      if (entry.isDirectory()) await visit(path + '/');
      else if (entry.isFile() && /\.(?:json|mjs|txt|md|png|webp|jpg)$/.test(path)) {
        const bytes = await readFile(join(root, path));
        if (/\.(?:json|mjs|md|txt)$/.test(path)) {
          const content = new TextDecoder('utf-8', { fatal: true })
            .decode(bytes)
            .replace(/\r\n?/g, '\n');
          inspectText(content, path);
          sources.set(path, { encoding: 'utf8', content });
        } else sources.set(path, { encoding: 'base64', content: bytes.toString('base64') });
      } else throw new Error('Unsupported file: ' + path);
    }
  }
  await visit('');
  const metadata = JSON.parse(sources.get('package.json')?.content ?? 'null');
  sources.delete('package.json');
  if (!metadata?.files || Array.isArray(metadata.files) || typeof metadata.files !== 'object')
    throw new Error('Missing package.json file inventory');
  const { manifest } = metadata;
  const permissions = inspectExtensionManifest(manifest, environment);
  if (!sources.has(manifest.entry)) throw new Error('Missing entry ' + manifest.entry);
  if (Object.keys(metadata.files).some((p) => !sources.has(p)))
    throw new Error('Inventory references a missing file');
  const files = [];
  for (const path of [...sources.keys()].sort()) {
    const item = metadata.files[path];
    if (!present(item?.license) || !present(item?.source))
      throw new Error('Declare license and source for ' + path);
    const { content, encoding } = sources.get(path);
    if (path.endsWith('.mjs') && manifest.kind !== 'extension')
      throw new Error('Executable content in a data package');
    if (
      !Array.isArray(item.permissions ?? []) ||
      (item.permissions ?? []).some((p) => !permissions.includes(p))
    )
      throw new Error('Undeclared permission in ' + path);
    if (encoding === 'base64' && !present(item.alt) && item.decorative !== true)
      throw new Error('Missing image alt text: ' + path);
    files.push({
      path,
      encoding,
      content,
      license: item.license,
      source: item.source,
      alt: item.alt,
      decorative: item.decorative,
      permissions: item.permissions,
    });
  }
  if (['theme', 'template'].includes(manifest.kind)) {
    const entry = JSON.parse(sources.get(manifest.entry).content);
    if (!Array.isArray(entry.textStyles) || !entry.textStyles.length)
      throw new Error('Entry needs foreground/background textStyles');
    for (const { foreground, background } of entry.textStyles) {
      const [dark, light] = [luminance(foreground), luminance(background)].sort((a, b) => a - b);
      if ((light + 0.05) / (dark + 0.05) < 4.5) throw new Error('Insufficient text contrast');
    }
  }
  const bytes = Buffer.from(JSON.stringify(canonical({ format: 1, manifest, files })) + '\n');
  const sha256 = hash(bytes);
  const report = [
    manifest.name + ' ' + manifest.version,
    'SHA-256 ' + sha256,
    'Requested permissions: ' + (permissions.join(', ') || 'none'),
    ...files.map((f) => f.path + ' | ' + f.license + ' | ' + f.source),
  ].join('\n');
  return { bytes, sha256, report };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [root, hostVersion, output, dependencies] = process.argv.slice(2);
    if (!root || !hostVersion)
      throw new Error('Use SOURCE HOST-VERSION [NEW-ARCHIVE [DEPENDENCIES-JSON]]');
    const result = await buildPackage(root, {
      hostVersion,
      dependencies: dependencies ? JSON.parse(await readFile(dependencies, 'utf8')) : {},
    });
    if (output) await writeFile(output, result.bytes, { flag: 'wx' });
    console.log(result.report);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
