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

## Trace a change to the table

The relationship opens on its current description and feelings. Expand a feeling to read its explanation. Open the history view for a list of sessions, most recent first. Select a session to read its events, changes and memories, or follow its chapter link. Use All sessions to return to the list. Older entries without a published chapter remain available under their recorded session ID.

When a player's choice prompted an observable response, enter both in the shared event. In the Manager, the format is `session ID | title | description | player choice | perceived response`. The last two columns are optional together. Use a published session ID and keep corresponding events in the same order across languages. Describe what the party saw or heard. A later revelation can have its own dated entry.

AI authors should use the same pair of localized fields, `decision.choice` and `decision.response`. Leave the pair absent when the source establishes only a coincidence. A perceived response is evidence available to the party. The NPC's hidden intention belongs in the GM's private notes.
