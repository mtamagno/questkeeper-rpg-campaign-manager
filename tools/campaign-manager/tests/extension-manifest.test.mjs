import assert from 'node:assert/strict';
import test from 'node:test';
import { inspectExtensionManifest, reviewExtensionPermissions } from '../extension-manifest.mjs';

const environment = { hostVersion: '1.2.1' };
const theme = {
  manifestVersion: 1,
  id: 'original.thimble',
  version: '1.0.0',
  kind: 'theme',
  name: 'Thimble',
  author: 'QuestKeeper fixture',
  license: 'CC0-1.0',
  provenance: { source: 'https://example.test/questkeeper-fixture', revision: 'original' },
  support: 'https://example.test/support',
  questkeeper: { min: '1.2.0', before: '2.0.0' },
  entry: 'content/theme.json',
};
const executable = {
  ...theme,
  id: 'original.loom',
  kind: 'extension',
  entry: 'src/loom.mjs',
  permissions: { campaign: ['read:public'], network: ['https://example.test'] },
};

test('minimal themes declare no runtime permissions and present no grant changes', () => {
  assert.deepEqual(inspectExtensionManifest(theme, environment), []);
  assert.deepEqual(reviewExtensionPermissions(theme, environment), {
    requested: [],
    added: [],
    removed: [],
    approvalRequired: false,
  });
  assert.throws(
    () => inspectExtensionManifest({ ...theme, entry: 'src/loom.mjs' }, environment),
    /entry/,
  );
  assert.throws(
    () => inspectExtensionManifest({ ...theme, permissions: executable.permissions }, environment),
    /data packages cannot request/,
  );
});

test('install and permission expansions need an explicit local approval regardless of declaration order', () => {
  const before = reviewExtensionPermissions(executable, environment);
  assert.ok(before.approvalRequired);
  const after = reviewExtensionPermissions(
    {
      ...executable,
      version: '1.1.0',
      permissions: { campaign: ['write:draft', 'read:public'], ai: ['remote:text'] },
    },
    environment,
    before.requested,
  );
  assert.deepEqual(after, {
    requested: ['ai:remote:text', 'campaign:read:public', 'campaign:write:draft'],
    added: ['ai:remote:text', 'campaign:write:draft'],
    removed: ['network:https://example.test'],
    approvalRequired: true,
  });
  assert.equal(
    reviewExtensionPermissions(executable, environment, before.requested.toReversed())
      .approvalRequired,
    false,
  );
});

test('unknown, overbroad and machine-owned fields fail validation', () => {
  for (const [extra, expected] of [
    [{ manifestVersion: 2 }, /unsupported format/],
    [{ permissions: { filesystem: ['read:home'] } }, /unknown permission/],
    [{ permissions: { network: ['https://example.test/any'] } }, /exact HTTPS origin/],
    [{ permissions: { network: ['https://*.example.test'] } }, /HTTPS origin/],
    [{ entry: '../loom.mjs' }, /package-relative/],
    [{ machineGrant: 'must stay locally stored' }, /unrecognized field/],
    [{ support: 'https://example.test/?access=private' }, /URL tokens/],
  ]) {
    assert.throws(
      () => inspectExtensionManifest({ ...executable, ...extra }, environment),
      expected,
    );
  }
});

test('dependencies and compatibility are checked before permission review', () => {
  const dependent = {
    ...theme,
    dependencies: { 'original.loom': { min: '1.0.0', before: '2.0.0' } },
  };
  assert.throws(
    () => inspectExtensionManifest(theme, { hostVersion: '2.0.0' }),
    /compatibility interval/,
  );
  assert.throws(() => inspectExtensionManifest(dependent, environment), /dependency is missing/);
  assert.throws(
    () =>
      inspectExtensionManifest(dependent, {
        ...environment,
        dependencies: { 'original.loom': null },
      }),
    /dependencies.original.loom: expected object/,
  );
  assert.throws(
    () =>
      inspectExtensionManifest(dependent, {
        ...environment,
        dependencies: { 'original.loom': executable },
      }),
    /verified data-only dependency/,
  );
  assert.deepEqual(
    inspectExtensionManifest(dependent, {
      ...environment,
      dependencies: { 'original.loom': { kind: 'theme', version: '1.1.0' } },
    }),
    [],
  );
});

test('permission review rejects an invalid local grant instead of comparing substrings', () => {
  for (const granted of ['campaign:read:public network:https://example.test', [undefined]]) {
    assert.throws(() => reviewExtensionPermissions(executable, environment, granted), /granted:/);
  }
});
