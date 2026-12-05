# Evidence and conflicting testimony

The v1 ledger is a local Manager contract for #78. A campaign event identifies a subject in history. Each assertion records a separate account, author, source locator, reviewer, audience, confidence and UTC recording time. World time may be approximate text or unknown. Actors and places use campaign entity IDs. A manual author can cite their own entry. An AI draft, transcript, image or imported note requires named human review. Keep excerpts in their reviewed source and use an opaque locator for a redacted source.

An event may contain several incompatible accounts. Beliefs and party theories coexist with canon. Append a correction or withdrawal with a fresh ID, reason and the superseded assertion ID. The earlier account and its timestamp stay available for historical reads. Withdrawal is a logical tombstone. A privacy erasure is a separate stewarded operation on source, archive and backups. Never reassign an ID. Unknown versions fail closed.

The Manager adapter snapshots existing session key events (also used by the timeline) and directed relationship descriptions. Supply the actual reviewer and timestamp. The first snapshot derives IDs from campaign and original source coordinates. Keep the assigned IDs on later edits or reorders and append corrections against them. A renamed or ambiguous source needs human reconciliation. Preserve the source-language text. A party perception enters as a belief. Candidate events and raw notes require review before entering this contract.

After reviewing the original sessions and relationships, run `node tools/campaign-manager/event-assertions.mjs snapshot campaign-export.json private-ledger.json "Editor alias"` from the project directory. Choose a destination outside the published project. The command refuses to overwrite an existing ledger. Use `node tools/campaign-manager/event-assertions.mjs inspect private-ledger.json` after adding testimony or corrections.

Every imported assertion starts GM-only. Event envelopes, participant IDs, earlier claims and hidden locators can themselves disclose information. Keep the whole ledger outside static campaign output. A later audience projection must intersect source and assertion permissions, then separately approve any public derivative under the [audience contract](CAMPAIGN-AUDIENCE.md). Existing readers keep their published session and relationship records. #79 owns proposal generation and #81 owns audience-aware temporal reads.

Decision on 5 December 2026: ready as one model issue. Tracking authors, sources and revisions borrows from [W3C PROV-DM](https://www.w3.org/TR/prov-dm/). A single mutable fact would lose the old testimony. Adopting RDF for the whole archive would introduce a second storage system. This contract keeps review and revision explicit in ordinary JSON.

## Knowledge at a moment

On the GM's device run `node tools/campaign-manager/event-assertions.mjs as-of LEDGER VIEWER UTC`.
Supply an ISO UTC instant including milliseconds, for example `2026-12-06T20:00:00.000Z`.
The viewer may be public, party, gm or character:<id>. A character inherits public and party testimony.
Both the statement and its evidence must be visible. Unknown, belief and theory keep their recorded confidence.
A correction or withdrawal ends the previous account only for viewers who learned that revision.
A historical query before the revision still returns the earlier account and citation.
Acquisition begins at the later of recording and learnedAt. Omitted learnedAt means the recording
instant. Explicit null means unknown and is withheld. In-world dates never stand in for acquisition.
Imported legacy claims start GM-only at their actual review time. An as-of view is a local editorial preview.
Publishing it to a restricted audience requires a separately verified grant.

### Research decision · 6 December 2026

A single public/private flag loses acquisition history and a per-session snapshot duplicates
every account. Use dated assertions with separately reviewed evidence and a local as-of view.
The existing audience matrix (#70) defines the visibility boundary. The local ledger predates
authenticated delivery. Keep publication and server authorization under their own issues.
This is ready as one issue (#81). Compare the timestamp representation with
[RFC 3339](https://www.rfc-editor.org/rfc/rfc3339) and the distinction between an assertion
and its provenance with the [W3C provenance model](https://www.w3.org/TR/prov-dm/).
