# Hosted pilot review · 13 December 2026

## Scope and outcomes

Five shared issues advance #173. This is a separate, optional two-origin service. The offline Manager and existing sites need no account or configuration changes.

| Issue | What to reproduce                                                                                                                                                                         | Expected outcome                                                                                                                                  |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| #174  | Swap the owners and players on two original campaigns. Try to open, modify or publish the other draft. Revoke a membership and restart without one identity.                              | Each owner sees controls only for their own table. Direct calls also enforce access. Both sessions of the removed identity expire.                |
| #175  | Create a multilingual draft with a character, session and map. Reopen with an independent login. Save a stale revision and submit a broken file. Export and restore the supported subset. | The original remains intact. IDs, locales, summary and map bytes survive. Local exchange omits private notes.                                     |
| #176  | Use the same build at the root and a nested path. Read a profile, switch language, follow a chapter link and open a map offline. Add a second session.                                    | Both datasets work without rebuilding. Three distinct caches cover two campaigns and two revisions. Repeat with the v1.4.0 shell.                 |
| #177  | Include a hidden map and note. Inspect the preview, interrupt promotion, retry, roll back and withdraw.                                                                                   | Only reviewed data reaches the reader. A repeated submission records one operation. An aborted transaction leaves the previous snapshot readable. |
| #180  | Exhaust both storage ceilings, release space, throttle requests and recover database and media into a fresh path.                                                                         | The previous draft survives quota errors. Restored data matches the original, sessions expire and damaged backups fail.                           |

## Evidence

Run `node --test tools/campaign-manager/tests/hosted-pilot.test.mjs` for the nine automated checks. The browser rehearsal used synthetic data on local HTTPS for the desk, with 320 and 1280 pixel layouts, two identities and separate login sessions. The reader ran on loopback with offline network emulation. The OAuth exchange used simulated GitHub responses. No external accounts or tenants were connected.

The public verification sequence passed with automatic Windows line ending detection. The final public Manager run passed 187 tests. The production build and the template build stayed within budget.

## Release and operational gates

Keep all five issues open until verification against a downloadable release. Repeat the owner/player, quota, rollback, restore and offline flows on that artifact. Review the [operator guide](../HOSTED-PILOT.md) and [capacity decision](../HOSTED-CAPACITY.md) before enabling real invitations. Real GitHub authentication, proxy ceilings and recovery on the target host remain operator checks. No registration service is enabled by merging these changes.
