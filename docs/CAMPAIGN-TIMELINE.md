# Campaign timeline

Open **Chronicle → Campaign timeline** in the sidebar. Choose an arc to see its
sessions in play order, five at a time. Expand a session's key events to follow
one into the chapter. The chapter shows that specific event and links back to
the arc that contains it. Open **Related records** to reach the people, places,
discoveries, visible quests and bonds linked to that session.

Expand the session count under the selected arc for a complete chapter index,
including sessions beyond the current page. An arc completes when the next
published arc begins or the published epilogue belongs to it. Set optional
`completed` to true or false on an authored arc to override this default.
A future boundary with no published chapter has no effect.

## Authoring

The timeline reads the existing published sessions and their key events.
It preserves the session number and the order of the event list. To add
editorial arc names, put an optional list in the campaign's
`data/campaign.json`. Use stable IDs from the published session manifest and
provide titles in the campaign's configured locales.

```json
{
  "timelineArcs": [
    { "startsAtSessionId": "session-2", "title": { "en": "The harbour", "it": "Il porto" } }
  ]
}
```

Arc settings preserve normal editing, backup and import because they live in
campaign metadata. Defining an arc does not change the visual mood of a
session. A legacy campaign can use its existing narrative phase boundaries,
and campaigns with neither declaration use a prologue if present and a single
adventure arc. References to unpublished sessions do not create visible arcs.

A key-event link highlights the current event at that position in its
published session. Changing the event order changes which event an older
numbered link selects. The link still reaches the same session.

## Related records

Session IDs in the public diary, map discoveries, relationship history and
party-visible quest updates supply the associations. The timeline links to the
actual chapter, public profile, map discovery, bond or quest entry. The links
describe the session as a whole. A name in prose does not establish an
association with an individual event. Missing destinations are omitted.
Private profile fields, notebooks, authoring notes and owner-only or GM-only
quests are outside this projection.

Use the same canonical session and record links for Day 26 reading lists.
Day 29 dossiers and Day 31 maps can contribute through explicit published
session references when they add new records.

## Campaign epilogue

In Manager, edit a campaign and select its published final session under **Your table ? Campaign epilogue**. The Session Chronicles then open with the final chapter title, localized summary and a link to read the entire story. The archive and printable briefing stay accessible. Clear the selection to reopen the chronicle without losing sessions. The optional campaign field is `epilogueSessionId`. Translated status labels and the date of the latest session never close a campaign automatically.

The [evidence ledger](EVENT-ASSERTIONS.md) documents how the Manager can adapt published key events without altering the timeline.
