# Review narrative continuity locally

Run `node tools/campaign-manager/continuity.mjs LEDGER ANNOTATIONS` on the GM device.
Keep both files in the private workspace. The report contains source citations for each side.
Use assertion IDs from the evidence ledger. A minimal annotations file is

```json
{ "version": 1, "campaignId": "demo", "observations": [], "links": [], "reviews": [] }
```

Add an observation with `claim`, `subject`, `kind` and `value`. For an identity use the
person ID as subject and their alias as value. For a location use a person and place.
For a fact add a single-valued `property` to compare. For a dated interval use
`kind: "interval"`. Optional start/end are precise UTC ISO instants with milliseconds.
Ambiguous dates stay absent. Times refer to the events being described, including flashbacks.

An interval whose end precedes its start produces a deterministic warning.
A shared alias, overlapping locations or overlapping incompatible accounts produces a
heuristic prompt. A deliberate lie, time travel and mistaken identification are legitimate
reasons to dismiss a prompt. An unindexed passage produces no finding.

To remember a decision append `{key,action,reason,reviewer}` to reviews using the
reported key. Actions are dismiss, defer, confirm and correct. Reviewed findings stay in
the review history. Changed supporting evidence prompts a fresh review. Correct records
the editor's intention; apply any canon change separately. To connect two sources append
`{from,to,kind,reason,reviewer}` to links. Use decision, promise or consequence as the kind.

Before promoting automatic indexing, target at least 95% precision for deterministic flags
and 80% recall on a separately labelled corpus. Curated fixtures exercise each rule and
intentional exceptions. Human evaluation on live campaigns remains necessary for promotion.
