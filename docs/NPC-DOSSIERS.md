# NPC dossiers

Open an NPC in the Companion to read the party's perspective. Expand an encounter by session
to see observations, changes to bonds and the link to the original chapter. Entries come from
the published relationship records. Unpublished people and missing sessions are omitted.
In the local Manager, edit the NPC's apparent motive in any configured campaign language.
Describe only what the party heard or reasonably inferred and attribute uncertainty.

To keep the underlying truth, first save the NPC. Reopen it and expand **GM truth (this device)**.
Save the note with its own button. It is local to the GM installation and kept in the configuration
directory under `npc-truth/<campaign>/<npc>.json`. Back up this directory privately.
A second tab with an old revision must reload before overwriting the first editor's work.
Anyone with access to that operating-system account can read the stored note.

AI authors should use witnessed or attributed evidence for public motives. Put encounters and
changes in session-linked shared events and relationship evolution. Leave unsupported fields empty.
Never request private GM notes as implicit AI context. Public bundles do not include local notes.

![An open encounter in the example NPC dossier](images/npc-dossier.webp)
