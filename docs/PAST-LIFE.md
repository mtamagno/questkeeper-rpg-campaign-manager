# Bring a remembered promise to another campaign

Use the local `node tools/campaign-manager/past-life.mjs preview LEDGER SELECTION` command with the original [reviewed ledger](EVENT-ASSERTIONS.md). Choose an endpoint, a destination label, a random portable UUID, the source system, a locale and the character whose knowledge is being reviewed.

```json
{
  "viewer": "character:ash",
  "cutoff": "2026-12-08T00:00:00.000Z",
  "locale": "en",
  "destination": "North table",
  "system": "Original",
  "portableId": "45a23334-fbc3-4481-a023-e56e1947ffaa",
  "items": [
    {
      "claimId": "bell",
      "kind": "promise",
      "title": "The bell",
      "credit": "Ash and Robin",
      "license": "Private use at North table",
      "additionalAuthors": ["Robin"],
      "selected": false,
      "grants": []
    }
  ]
}
```

Include the authors of quoted contributions or artwork in additionalAuthors. The ledger author is always required. The preview is private. It identifies exactly what will travel, whose contributions it contains, the audience and the destination. Review each contributor's permission outside the tool. Enter their exact author alias, the preview revision and allow true in grants; select each approved item. Denial or withdrawal excludes that revision. Edits to text, attribution, destination or media require fresh consent. For an image supply base64 image and descriptive alt.

Use `pack LEDGER SELECTION NEW.json` for the [portable character archive](CHARACTER-LEGACY.md), or `page LEDGER SELECTION NEW.html` for a standalone accessible **Past life** section. Both create new files. In the destination Manager, edit the character, open **Past life** and select the imported archive. The reader opens it on this device only. Closing the editor clears the preview. On correction or withdrawal, preview the differences alongside the previous edition, roll back the exact old imported archive, then import the newly approved edition. Ask the destination owner to retire out-of-date copies. Previously distributed copies cannot be recalled remotely. Destination notes and current-campaign people stay separate even after a rename.

Research decision, 8 December 2026. Reuse temporal knowledge and portable archives. Keep consent specific to the contributor, material and intended use, as in the [W3C permissions model](https://www.w3.org/TR/odrl-model/). Local review avoids transferring a complete source campaign. Ready as one issue.
