import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { reviewExtensionPermissions } from './extension-manifest.mjs';

const digestPattern = /^[a-f0-9]{64}$/;
export function readPortableRecords(archive) {
  if (
    archive?.format !== 1 ||
    typeof archive.id !== 'string' ||
    !archive.id ||
    !Array.isArray(archive.records)
  )
    throw new TypeError('Invalid portable archive');
  const ids = new Set();
  for (const record of archive.records) {
    if (
      !record ||
      [record.id, record.title, record.text].some(
        (value) => typeof value !== 'string' || !value.trim(),
      ) ||
      ids.has(record.id)
    )
      throw new TypeError('Portable records need unique IDs, titles and readable text');
    ids.add(record.id);
  }
  return archive.records.map(({ id, title, text }) => ({ id, title, text }));
}

/** Private Manager-side archive. Its absence or damage never prevents opening the campaign. */
export async function localExtensionArchives(configRoot, campaignId) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(campaignId)) throw new TypeError('Invalid campaign ID');
  try {
    const archives = JSON.parse(
      await readFile(join(configRoot, 'extension-archives', campaignId + '.json'), 'utf8'),
    );
    if (!Array.isArray(archives)) throw new TypeError('Expected archive list');
    return archives.map((archive) => {
      try {
        return { id: archive.id, records: readPortableRecords(archive) };
      } catch {
        return { unreadable: true };
      }
    });
  } catch (error) {
    return error.code === 'ENOENT' ? [] : [{ unreadable: true }];
  }
}

/** Review only. Package files are never imported or executed. */
export function reviewPinnedExtension(archive, candidate, bytes, environment, options = {}) {
  const records = readPortableRecords(archive);
  const fallback = (reason) => ({ mode: 'read-only', reason, records });
  if (!candidate || !bytes) return fallback('missing-package');
  if (
    candidate.id !== archive.id ||
    !digestPattern.test(candidate.sha256) ||
    createHash('sha256').update(bytes).digest('hex') !== candidate.sha256
  )
    return fallback('unverified-package');
  // The declared manifest must be the one inside the digest-verified JSON package.
  let embedded;
  try {
    embedded = JSON.parse(bytes.toString('utf8')).manifest;
  } catch {
    return fallback('invalid-package');
  }
  if (!embedded || embedded.id !== archive.id || embedded.version !== candidate.version)
    return fallback('manifest-mismatch');
  const { revoked = [], yanked = [], granted = [] } = options;
  if (
    ![revoked, yanked].every(
      (list) =>
        Array.isArray(list) &&
        list.every((hash) => typeof hash === 'string' && digestPattern.test(hash)),
    )
  )
    return fallback('invalid-policy');
  if (revoked.includes(candidate.sha256)) return fallback('revoked');
  if (yanked.includes(candidate.sha256)) return fallback('yanked');
  try {
    const permissions = reviewExtensionPermissions(embedded, environment, granted);
    return {
      mode: 'review',
      pin: { id: embedded.id, version: embedded.version, sha256: candidate.sha256 },
      permissions,
      approvalRequired: true,
      affected: records.map(({ id, title }) => ({ id, title })),
    };
  } catch (error) {
    return { ...fallback('incompatible'), detail: error.message };
  }
}

// A campaign owner can recover readable text even if the package or host disappeared.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [archivePath, packagePath, reviewPath] = process.argv.slice(2);
    const archive = JSON.parse(await readFile(archivePath, 'utf8'));
    let result;
    if (packagePath && reviewPath) {
      const review = JSON.parse(await readFile(reviewPath, 'utf8'));
      result = reviewPinnedExtension(
        archive,
        review.pin,
        await readFile(packagePath).catch((error) => {
          if (error.code === 'ENOENT') return null;
          throw error;
        }),
        review.environment,
        review.policy,
      );
    } else if (packagePath || reviewPath)
      throw new Error('Provide both the package and its local review file');
    else result = { mode: 'read-only', records: readPortableRecords(archive) };
    console.log(JSON.stringify(result, null, 2));
  } catch (error) {
    console.error('Cannot review extension archive:', error.message);
    process.exitCode = 1;
  }
}
