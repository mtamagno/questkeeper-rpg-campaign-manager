# Staged campaign imports

The version 1 contract for [#73](https://github.com/mtamagno/questkeeper-rpg-campaign-manager/issues/73) lives in [staged-import.mjs](../tools/campaign-manager/staged-import.mjs).
An adapter produces one JSON document in a local staging workspace. A later
review and apply transaction decides which staged values become campaign canon.

| Field                   | Role                                                                                                          |
| ----------------------- | ------------------------------------------------------------------------------------------------------------- |
| `version`               | Stage format version, independent of campaign and adapter versions.                                           |
| `adapter`               | Stable adapter family ID and version used for this conversion.                                                |
| `sourceIdentity`        | Stable origin identifier for one archive or source workspace.                                                 |
| `stagedAt`, `sources[]` | Import time and source descriptors with local aliases, optional original timestamps and checksums.            |
| `records[]`             | Source-keyed people, characters, NPCs, places, sessions, relationships, media and notes.                      |
| `records[].values`      | Named fields with original value or local reference, source ID and pointer, and the adapter's transformation. |
| `records[].links`       | Named staged IDs for references. Relationships use `from` and `to`.                                           |

A field has state `mapped`, `unmapped`, `ambiguous` or `invalid`. Include
the mapped value for a mapped field. Preserve the reason, original value or
local reference, and any candidates for other states. A source pointer can be
a JSON pointer, row/cell or line range. Move large or restricted source assets
by reference. Export of the stage itself needs the same care as a source backup.
Media values and prose include attribution and explicit redistribution
status. Permission needs a license record. Unknown rights require review.

The ID derives from adapter family, stable archive identity, entity kind and
immutable source key. Editing a title, changing an adapter version or sorting
input preserves identity. Repeated source keys and collisions both mark every
affected row. Links to missing or colliding IDs stay unresolved. The validator
returns the conflicting row and field without applying changes.

The first version rejects unknown wrappers. Future versions require explicit,
lossless migration of known stages with the original copy retained. Campaign
schema upgrades and live writes are handled by the separate apply transaction.
Original JSON and text-ledger fixtures demonstrate provenance, rights,
unsupported values, collision handling and round trips.

## Research decision · 4 December 2026

The contract separates the original entity and source locator from the adapter
and its transformation, following the distinction between entities, derivations
and activities in [W3C PROV-DM](https://www.w3.org/TR/2013/REC-prov-dm-20130430/).
One versioned JSON stage supports review and round-trips in both Managers with
the same fixture. Direct conversion into live campaign files would discard
unresolved values. A full PROV interchange format would add a dependency and
give no immediate benefit to the review workflow.

The fixtures retain source values, pointers and transformations across a JSON
export and a text ledger. A media-only row needs a source value and a rights
record. Unknown rights stay unknown and fail review for redistribution until
the GM supplies evidence. Use local references and original fixture material
when testing either checkout. Export or apply screens should show conflicts in
text with the affected row and field.

**Disposition** — #73 is one completed contract issue. Preview and transactional
apply belong to #74. Source-specific extraction and licensing remain with the
adapter issues. Those adapters still need their own real-world fixture tests.

For provider-specific limits, permissions and migration decisions, see [Bringing notes from a hosted worldbuilder](HOSTED-MIGRATION.md).
