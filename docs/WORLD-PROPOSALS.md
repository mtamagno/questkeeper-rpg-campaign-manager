# Turn reviewed notes into world changes

A GM can prepare a private review bundle with `node tools/campaign-manager/world-proposals.mjs LEDGER.json INPUT.json NEW-PROPOSALS.json`. Use the reviewed [event ledger](EVENT-ASSERTIONS.md). Prepare a local entity index and one edit for each suggested field. Examples:

```json
{
  "campaignId": "demo",
  "entities": [{ "kind": "npc", "id": "fern", "name": "Fern", "values": { "role": "guard" } }],
  "edits": [
    {
      "kind": "npc",
      "name": "Fern",
      "field": "role",
      "after": "key keeper",
      "claimId": "a-reviewed-claim",
      "uncertainty": "Was the appointment permanent?"
    }
  ]
}
```

Omit the edits array for an automatic first pass over reviewed participants, places and current claims. Unresolved subjects remain visible for the GM to map.

Set `targetId` to resolve an ambiguous name explicitly. Include existing public names in the index; similar spellings can be supplied manually by ID. Every output line contains a before/after value, exact reviewed source excerpt, source locator, confidence and uncertainty. Unknown fields and duplicate candidates remain pending. A superseded or withdrawn assertion cannot supply new evidence. To edit, revise the input and generate a fresh file.

Manual use needs no provider. For edits drafted with a provider, record `provider: {name,model,reviewedBy,consent:true}` after reviewing the disclosure. If a provider fails, keep the input and draft manually. Store output in private local storage; it can contain GM-only evidence. An approved application transaction belongs to #80.

Research decision, 8 December 2026. Preserve the distinction between evidence, attribution and derived suggestions described by [W3C PROV-DM](https://www.w3.org/TR/prov-dm/). One local review format serves both sources and both Managers. Direct agent writes would lose those boundaries. Ready as one issue.
