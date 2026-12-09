# Review an archive import

The local Manager keeps imported material in a separate private library for each campaign. Run these commands from the project directory. Replace CAMPAIGN with its ID. Originals can contain GM-only notes or third-party media. Review permissions and audience again before turning an excerpt into a published campaign entry.

1. Run `node tools/campaign-manager/import-library.mjs preview CAMPAIGN stage.json`. Inspect additions, collisions, unresolved links, omitted fields and the approximate size of the new snapshot.
2. Resolve a collision in a choices JSON file keyed by the staged record ID. Each decision has an action of keep, replace, merge, rename or skip. Merge retains prior fields and links that the incoming record omits. Rename requires a new id. Accept listed unmapped-field omissions explicitly with omitUnmapped set to true. Fix broken references in the source stage or skip the complete dependent group. Review the stage for the actual mapped values.
3. Preview again with the choices file as the last argument. Then run `node tools/campaign-manager/import-library.mjs apply CAMPAIGN stage.json choices.json DIGEST`. Use a dash for default choices. The digest covers the proposed state, decisions reflected in the plan and the current revision.
4. Use `list CAMPAIGN` to read the imported records and receipt. Under your home directory, .questkeeper/import-library contains complete, checksummed snapshots. Each apply verifies the preceding snapshot and reserves space for the new one. The final filesystem operation creates a new revision exclusively. Failed or competing writes leave the previous version readable. Use a local filesystem supporting hard links.
5. To undo the latest import, run `undo CAMPAIGN REVISION`. This replaces its changes with the previous snapshot and preserves the audit trail. A later change requires a fresh review. Back up the entire private library. Abandoned .pending files can be removed with all library processes stopped. Imported media bytes, when included by an adapter, remain in the private snapshots.

[Stage format](STAGED-IMPORT.md)
