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
