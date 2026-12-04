export const EXTENSION_MANIFEST_VERSION = 1;
const packageIdPattern = /^[a-z0-9][a-z0-9-]*(\.[a-z0-9][a-z0-9-]*)+$/;
const entryPathPattern = /^(?:[a-z0-9][a-z0-9_-]*\/)*[a-z0-9][a-z0-9_-]*\.(?:json|mjs)$/i;
const knownPermissions = {
  campaign: ['read:public', 'read:party', 'read:character', 'write:draft'],
  filesystem: ['read:package', 'write:extension-storage', 'read:approved-media'],
  ai: ['local:text', 'local:image', 'remote:text', 'remote:image'],
  ui: ['manager:panel', 'companion:panel'],
  network: [],
};

function assertField(condition, field, reason) {
  if (!condition) throw new TypeError(`${field}: ${reason}`);
}

function object(value, field) {
  assertField(
    value !== null && typeof value === 'object' && !Array.isArray(value),
    field,
    'expected object',
  );
}

function exactFields(value, allowed, field) {
  object(value, field);
  for (const key of Object.keys(value)) {
    assertField(allowed.includes(key), field + '.' + key, 'unrecognized field');
  }
}

function versionParts(value, field) {
  const match =
    typeof value === 'string' && /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.exec(value);
  assertField(match, field, 'use a stable MAJOR.MINOR.PATCH version');
  const parts = match.slice(1).map(Number);
  assertField(parts.every(Number.isSafeInteger), field, 'version component is too large');
  return parts;
}

function compare(left, right) {
  const difference = left.findIndex((value, index) => value !== right[index]);
  return difference < 0 ? 0 : Math.sign(left[difference] - right[difference]);
}

function satisfies(value, range, field) {
  exactFields(range, ['min', 'before'], field);
  const min = versionParts(range.min, field + '.min');
  const before = versionParts(range.before, field + '.before');
  assertField(compare(min, before) < 0, field, 'minimum must precede the exclusive ceiling');
  return compare(value, min) >= 0 && compare(value, before) < 0;
}

function httpsUrl(value, field, originOnly = false) {
  assertField(typeof value === 'string', field, 'expected HTTPS URL');
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new TypeError(field + ': expected HTTPS URL');
  }
  assertField(
    url.protocol === 'https:' &&
      !url.hostname.includes('*') &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash &&
      (!originOnly || url.origin === value),
    field,
    originOnly
      ? 'use an exact HTTPS origin without path or credentials'
      : 'use HTTPS without credentials or URL tokens',
  );
}

/** Returns the capabilities to present for review. Only a separate, local grant can authorize them. */
export function inspectExtensionManifest(manifest, { hostVersion, dependencies = {} }) {
  exactFields(
    manifest,
    [
      'manifestVersion',
      'id',
      'version',
      'kind',
      'name',
      'author',
      'license',
      'provenance',
      'support',
      'updates',
      'questkeeper',
      'dependencies',
      'permissions',
      'entry',
    ],
    'manifest',
  );
  assertField(
    manifest.manifestVersion === EXTENSION_MANIFEST_VERSION,
    'manifestVersion',
    'unsupported format; use a compatible QuestKeeper version',
  );
  assertField(
    typeof manifest.id === 'string' && packageIdPattern.test(manifest.id),
    'id',
    'use a namespaced package ID',
  );
  versionParts(manifest.version, 'version');
  for (const field of ['name', 'author', 'license']) {
    assertField(typeof manifest[field] === 'string' && manifest[field].trim(), field, 'required');
  }
  const dataOnly = manifest.kind === 'theme' || manifest.kind === 'template';
  assertField(dataOnly || manifest.kind === 'extension', 'kind', 'unknown extension kind');
  assertField(
    typeof manifest.entry === 'string' &&
      entryPathPattern.test(manifest.entry) &&
      manifest.entry.endsWith(dataOnly ? '.json' : '.mjs'),
    'entry',
    'use a package-relative entry of the declared kind',
  );
  exactFields(manifest.provenance, ['source', 'revision'], 'provenance');
  httpsUrl(manifest.provenance.source, 'provenance.source');
  assertField(
    typeof manifest.provenance.revision === 'string' && manifest.provenance.revision.trim(),
    'provenance.revision',
    'required',
  );
  httpsUrl(manifest.support, 'support');
  if (manifest.updates !== undefined) httpsUrl(manifest.updates, 'updates');
  assertField(
    satisfies(versionParts(hostVersion, 'hostVersion'), manifest.questkeeper, 'questkeeper'),
    'questkeeper',
    'installed QuestKeeper version is outside the compatibility interval',
  );
  if (manifest.dependencies !== undefined) object(manifest.dependencies, 'dependencies');
  for (const [id, range] of Object.entries(manifest.dependencies ?? {})) {
    assertField(
      packageIdPattern.test(id) && id !== manifest.id,
      'dependencies.' + id,
      'invalid dependency ID',
    );
    assertField(Object.hasOwn(dependencies, id), 'dependencies.' + id, 'dependency is missing');
    const dependency = dependencies[id];
    object(dependency, 'dependencies.' + id);
    assertField(
      !dataOnly || ['theme', 'template'].includes(dependency.kind),
      'dependencies.' + id,
      'data packages require a verified data-only dependency',
    );
    assertField(
      satisfies(
        versionParts(dependency.version, 'dependencies.' + id),
        range,
        'dependencies.' + id,
      ),
      'dependencies.' + id,
      'incompatible installed dependency',
    );
  }
  if (manifest.permissions !== undefined)
    exactFields(manifest.permissions, Object.keys(knownPermissions), 'permissions');
  const requested = new Set();
  for (const [category, entries] of Object.entries(manifest.permissions ?? {})) {
    assertField(Array.isArray(entries), 'permissions.' + category, 'expected a list');
    for (const [index, grant] of entries.entries()) {
      const field = `permissions.${category}[${index}]`;
      assertField(!dataOnly, field, 'data packages cannot request runtime permissions');
      if (category === 'network') httpsUrl(grant, field, true);
      else assertField(knownPermissions[category].includes(grant), field, 'unknown permission');
      const permission = `${category}:${grant}`;
      assertField(!requested.has(permission), field, 'duplicate permission');
      requested.add(permission);
    }
  }
  return [...requested].sort();
}

/** Compare against permissions actually granted on this device. A manifest is a request. */
export function reviewExtensionPermissions(manifest, environment, granted = []) {
  const requested = inspectExtensionManifest(manifest, environment);
  assertField(
    Array.isArray(granted) && granted.every((permission) => typeof permission === 'string'),
    'granted',
    'expected the local permission list for this package',
  );
  const added = requested.filter((permission) => !granted.includes(permission));
  const removed = granted.filter((permission) => !requested.includes(permission));
  return { requested, added, removed, approvalRequired: added.length > 0 };
}
