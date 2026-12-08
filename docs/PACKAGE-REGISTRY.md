# Original package registry

The original **Paper** theme is the first curated entry. Its package ID is `original.paper`,
version `1.0.0`. [Report an issue with this entry privately](SHOWCASE-REPORTS.md). It requests no permissions. The archive is produced by the [creator preflight](CREATOR-PREFLIGHT.md).
Download a trusted revision of the example registry and take its SHA-256 from an independently trusted
release or source checkout. A checksum delivered only by the mirror cannot authenticate that mirror.
The registry CLI accepts the pinned snapshot and prints search results or an update review.

```text
node tools/campaign-manager/package-registry.mjs search REGISTRY TRUSTED-HASH
node tools/campaign-manager/package-registry.mjs review REGISTRY TRUSTED-HASH original.paper 1.0.0 ARCHIVE 1.3.0
```

Search accepts a final JSON object with query, license, source or channel. Curated and community
are discoverable. Device-local entries require an explicit local-channel search and must be kept in
a separate private snapshot. Review accepts an optional final JSON file with installed grants,
compatibility and dependency metadata. A new version gets a new immutable checksum. Compare the
compatibility interval and newly requested permissions before explicit installation. Never reassign
an existing ID/version to different bytes. Mirrors may supply identical bytes only.

If the registry is unavailable, the last trusted snapshot can be used offline. It cannot establish
that a newer advisory does not exist. Recheck a fresh trusted snapshot before installing externally
sourced updates. Hide and delist stop discovery and new installs. Quarantine stops review pending
investigation. Revocation blocks a known unsafe version. Existing local archives remain recoverable.
The maintainer must publish an updated pinned snapshot and notice after every withdrawal or restoration.

Research decision, 8 December 2026: adopt a pinned offline registry for the original pilot. A
live marketplace would require permanent hosting, moderation and key operations. Keep public submissions
closed until an independent reviewer and a staffed reporting channel are in place. The trust model was
compared with [TUF metadata roles](https://theupdateframework.io/docs/metadata/). TUF key rotation
and rollback-resistant network updates are outside this offline format. Disposition: ready as one issue.
