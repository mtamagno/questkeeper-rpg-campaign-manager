# Extension package manifests

The version 1 contract for [#93](https://github.com/mtamagno/questkeeper-rpg-campaign-manager/issues/93)
is implemented by [extension-manifest.mjs](../tools/campaign-manager/extension-manifest.mjs).
It validates declarations and calculates the permissions a package asks for.
A separate installer, grant store and execution boundary are future work.

| Declaration                                  | What the install review shows                                                                                           |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `id`, `name`, `version`, `author`, `license` | Package identity, release and declared license.                                                                         |
| `provenance`, `support`, `updates`           | Source and revision, support URL and optional update channel. These declarations require verification by the installer. |
| `questkeeper`, `dependencies`                | Host and dependency intervals with an inclusive `min` and exclusive `before` using stable versions.                     |
| `kind`, `entry`                              | Data-only JSON for a theme or template, or a separately contained executable entry. All paths are package-relative.     |
| `permissions`                                | The exact operations to be approved on this device.                                                                     |

| Category   | Supported requests                                                                                              |
| ---------- | --------------------------------------------------------------------------------------------------------------- |
| Campaign   | Read public, party or character records through the host's campaign and audience checks. Write reviewed drafts. |
| Filesystem | Read package files, write isolated extension storage or read individually approved media.                       |
| Network    | One explicit HTTPS origin for each remote destination.                                                          |
| AI         | Local or remote text or image requests using host consent and provider controls.                                |
| UI         | A Manager or Companion panel placed by the host.                                                                |

An unlisted operation is denied. A requested capability still needs the
installation's grant and narrower resource check. The host enforces the active
campaign, actor, audience, media choice and provider rules for every operation.
The host broker must reject origin changes on redirects. Extension calls never
receive credentials or authority tokens.

Themes and templates use JSON entry points and can depend only on verified
data-only packages. Host schemas must treat their input as content and never
interpret a string as code, HTML or a script entry point. Executable packages
require containment before activation. A compatible manifest alone gives no
runtime isolation.

An install lists all requested capabilities. An update lists additions and
removals against the actual local grant. New privileges require explicit
approval before activation. The grant store must drop removed permissions.
If approval is declined, keep the previous verified package and grant.
Unknown versions and incompatible dependencies stop review before activation.
Credentials and machine-specific grants stay in local protected storage.
Campaign exports contain only portable data. The package manifest supplies
metadata for #96 packaging, #95 lifecycle and #94 execution isolation.

## Research decision · 4 December 2026

The contract uses stable compatibility bounds informed by [Semantic Versioning 2.0.0](https://semver.org/spec/v2.0.0.html).
The capability review follows the principle of showing separately requested access
used by [Chrome's extension permission declarations](https://developer.chrome.com/docs/extensions/develop/concepts/declare-permissions).
QuestKeeper adds campaign and AI scopes and checks the actual local grant on update.
Trusting package category or reusing permissions embedded in an archive would let
package authors assign access to themselves.

Both Managers validate the same portable declaration. The contract returns
the requested, added and removed scopes so a future accessible review screen can
show each change in text. Pass a grant list from the authenticated local store for
the exact package ID. A malformed grant stops review. Campaign data and exports
have no grant source. The installer will still need to verify provenance and
the executable runtime will need its own containment and independent review.

**Disposition** — #93 is one completed manifest contract issue. Packaging,
grant lifecycle and execution remain the existing #96, #95 and #94 issues.

See [Reading a campaign after an extension changes](EXTENSION-LIFECYCLE.md) for portable records, pin review, recovery and revocation.
