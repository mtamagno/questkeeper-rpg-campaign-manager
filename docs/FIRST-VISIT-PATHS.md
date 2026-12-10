# Campaign-first entry

The Companion opens on the campaign library. Choose any campaign from the
available cards, or follow a direct link you already have. The campaign's
usual spoiler decision applies on entry.

The **2-minute tour** and **Manager demo** are optional actions below the
library. The tour starts from the library and can remember its progress.
The Manager demo is a separate, public walkthrough of the authoring tool.

A single person can read one campaign and manage another. The library treats
each visit as campaign selection. Older saved Player or Game Master orientation
values are ignored. Campaign capabilities are defined in the
[publishing authority contract](PUBLISHING-AUTHORITY.md).

## Verification

Run `npm run test:first-visit` and `npm run test:guided-tour`. Cover the empty
library, one and several campaigns, a direct campaign link, the spoiler prompt,
and tour launch and recovery on mobile and desktop.

## Managed campaign entry

A deployment can set `managedEntry: true` for one campaign after it mounts a same-origin GET handler at `api/campaign-entry/<campaign-slug>` relative to the application base. Resolve that slug to its registry on the server and derive the subject from the authenticated session. Use `serveCampaignEntry(request, {campaignId, lookupCampaign, sessionSubject})` with these trusted lookup functions. It returns a non-cacheable Fetch response. Its projection is `campaignEntryResponse` in `tools/campaign-manager/campaign-entry.mjs`. Supply a same-origin workspace link only when that workspace exists. Never use a request-supplied identity or role. Every protected read and write still needs authorization at its own endpoint.

The optional access disclosure accompanies the selected campaign, including direct links. It refreshes on campaign change, reconnect, window focus and expiry. Public legacy campaigns make no service request. The production accounts service is tracked by #174; enable the integration only on hosts that supply it.
