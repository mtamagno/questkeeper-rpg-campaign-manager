# Take a character's story to another table

Run the following local commands with `node tools/campaign-manager/character-legacy.mjs`.
Choose a private working directory. Every item starts deselected. The source character ID,
GM notes, passwords, private sheets and campaign directories are excluded from the draft.

1. `draft CHARACTER.json LOCALE "Origin system" NEW-DRAFT.json` prepares name, public backstory
   and keepsake candidates. Read each excerpt. Edit the prose freely, especially names of other people.
2. In the draft select individual rows with `selected: true`, confirm `owned: true`,
   `reuse: "permitted"`, and provide human-readable credit and license/permission. You may add
   rows of kind identity, portrait, level, relationship, keepsake or memory with title and text.
   Supply imageFile for a locally owned PNG, JPEG or WebP portrait. The text is its description.
   Write only the level snapshot you want to carry. A shared relationship also requires
   otherPartyConsent. Confirm ownership and recipients with the original contributors.
3. `pack DRAFT.json NEW-PACKAGE.json` exports the reviewed selection. The readable JSON includes
   credit, permission and any portrait bytes. Browse it before handing it to the next GM.
4. `preview PACKAGE.json PRIVATE-DESTINATION CHARACTER-SLOT "New system"` lists every addition,
   its source credit, any slot conflict and level records needing manual mapping. A character
   slot is an explicit local slug. Choose another slot when an existing character already has
   a different legacy archive. Store the archive under the new campaign's private configuration.
5. `import` with the same arguments writes that archive. Repeating it preserves identical content.
   `rollback` with the same package removes its exact archive. Character statistics are never
   converted automatically. Read the resulting JSON in any text editor, even without QuestKeeper.

If an interrupted import leaves a slot busy, verify the process identified in its adjacent
`.legacy.lock` file has exited before removing that lock. Preview again before retrying.

Research decision · 8 December 2026. A full export risks carrying GM material and incompatible rules.
An explicit portable excerpt with source attribution keeps selection and mapping reviewable.
The evidence ledger and staged import contracts introduced provenance and reviewed reuse. Here a
random portable ID also keeps source identifiers out of the envelope. Source credit follows
the [W3C provenance model](https://www.w3.org/TR/prov-dm/) at the level of each excerpt.
Disposition: ready as one issue. Broader memory transfer and destination canon review belong to #100.
