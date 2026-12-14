# Online delivery and rehearsal · 14 December 2026

This is an opt-in extension of the [two-origin pilot](HOSTED-PILOT.md). The desktop workflow remains available. The only required provider access is GitHub sign-in for allowed accounts. It grants no repository writes. Neither this feature nor a project release automatically enables external access.

## What to share

Set the visibility of each profile, session and map. Public records go to the account-free reader. Party review adds party records. GM review adds the remaining records and requires publication rights. Both expanded reviews stay in the authenticated desk for 15 minutes. Editors can already edit the draft. Co-author notes never enter the reader. Choose the audience in review, inspect the included and excluded list and file paths, and open the preview. Only a public review enables confirmation. Changing the reviewed audience, revision or actor invalidates the approval. Only the current public revision can be sent externally.

Explicit references such as `maps/dock` must resolve within the audience. Separate shared and hidden image files. Correct any narrative spoilers by hand. A projection cannot detect allusions in free text or pixels. The hosted schema has no PDF pipeline, bundled search database or imported local campaign tree. The offline list is generated from the same public projection. Closing #71 requires separate review of richer local artifacts and the threat model in #70.

## Live handouts · #105

Save a private GM map with a title and an accessible description in the main language. For a letter, omit the image. Select **Live handout**, choose the saved record, all current players or a single player's invitation ID, and a duration. Check the preview and audience before revealing. A shared screen may show just the preview. A signed-in player can follow the screen link or open the same panel in the desk. A player who signs in after following the link can reopen it after sign-in.

The desk polls while visible every six seconds. The public Companion never subscribes. There is no anonymous bearer link, persistent player cache or read receipt. If connectivity fails the client clears the card and offers retry. Only the most recent reveal is available, for 5, 30 or 120 minutes. Hiding, replacing, editing the draft or changing table membership can end access sooner. Correct a mistake by hiding and reviewing again. The last 20 availability windows record the audience and time. Anyone who saw a handout may retain a copy.

## Operator-provisioned destinations · #178 and #179

Use a secret store to inject `QK_TARGETS`, a JSON array, into the desk only. Omit for no external publishing. Never put it in a campaign, client, git, logs, remote marker or bug report. Allow one entry per dedicated destination. Obtain the owner's opaque invitation ID in the desk. A transfer disconnects bindings. Changing a credential requires a fresh probe. Revoke at the provider, retire the old configuration and restart the desk. A disconnect alone stops new deliveries through this desk.

| Field           | Provisioning rule                                                                                                            |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| id, slug, owner | Unique target ID, exact workspace slug, current owner person ID                                                              |
| kind, base      | `pages` or `ftps` and the public HTTPS directory ending in a slash, including its project path                               |
| marker          | Public random identifier of 24–120 letters, digits, underscores or hyphens. Never use a credential                           |
| pin             | Exact shell digest from publication.json or explicit `stable` to follow the build installed by the operator on the next send |
| Pages           | repo as owner/name, token limited to that one dedicated repository with Contents write and Pages read                        |
| FTPS            | DNS host for certificate checks, fixed public IPv4 ip, chroot user and password restricted to this campaign                  |

The owner selects **External publishing** and tests the destination. The GM can then send the reviewed live version. A versioned folder contains the shell, scoped worker, data, media and nested entry pages. The stable link is `BASE/qk-SLUG/`. Test a profile and chapter in a fresh browser without access to the desk. Serve directory indexes and HTTPS. The latest five outcomes show build and content digests. Submission indicates remote acceptance. Verify the actual site after propagation. Retry uncertain outcomes after checking the destination. To roll back, restore a retained managed revision and send it again. Prior files and Git history persist. Never use external publishing for material requiring revocation.

For Pages, prepare [branch publishing](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site) from the root of gh-pages, a root .nojekyll and `qk-SLUG/.questkeeper` containing the marker plus one LF. Match the exact [Pages URL](https://docs.github.com/en/rest/pages/pages). The [Git tree](https://docs.github.com/en/rest/git/trees) retains unrelated paths and promotion is a non-forced ref update. A pinned build mismatch stops delivery. No automatic release trigger is installed. Exercise a separate repository and two example campaigns before general rollout.

### Transfer decision · #179 · ready as one issue

A GM with existing hosting needs an independent site without handing the browser unrestricted file access. Reviewed [RFC 4217](https://www.rfc-editor.org/rfc/rfc4217) and [basic-ftp](https://github.com/patrickjuchli/basic-ftp) on 14 December 2026. A destination-side pull avoids storing a remote password but requires a scheduler and deployment runtime many shared hosts lack. Explicit FTPS reuses an existing account and requires no extra QuestKeeper subscription. Hosting, storage of each version and outgoing traffic consume provider quotas. A free outbound connection is not guaranteed. No plain FTP, arbitrary user hosts or shared home directories.

Require port 21, TLS 1.2 or newer, trusted certificate, protected passive data on the same host, SIZE, directory creation, absolute paths and atomic rename over an existing file. Pin outbound access at the network layer. Verify the HTTPS directory maps exactly to the jailed home, without writable symlinks. Place the slug, one space and marker in `/.questkeeper`. The client checks this before writes. Do not expose credentials to access logs. Deny directory listing. On failure preserve the old entry page. Never delete it to work around an incompatible server.

Local rehearsal used an isolated TLS server, a test CA, required TLS on both channels and atomic replacement. An untrusted certificate failed. Two revisions and rollback matched all 107 files each, with unrelated data preserved. A server returning 550 on replacement is incompatible. The automated suite covers interruption and retry, authority loss, blocked network ranges and cross-target failures. Recheck these conditions on any proposed provider using only redistributable fixtures.

## Managed aliases · #181 · ready as one issue for self-hosting

A GM who owns a domain can retain the managed workflow without keeping a second copy. Reviewed [Railway Free](https://docs.railway.com/pricing/free-plan) and [Caddy automatic HTTPS](https://caddyserver.com/docs/automatic-https) on 14 December 2026. No-go on free Railway containers. Custom container domains require a paid plan. The pilot uses provider addresses. Self-hosting with an existing reverse proxy avoids a new software subscription but still requires DNS control, domain registration, compute and certificate renewal. No wildcard, shared tenant domain, arbitrary DNS target or automated purchase.

On a separate self-hosted reader configure `QK_DOMAINS` as a JSON list of host, slug and fixed public IPv4 ip. Reserve a dedicated lowercase hostname with a single A record. Proxy that explicit host to the reader port, preserve Host, use separate cache keys per host and path, and never proxy to the desk. Restrict the default desk and reader origins separately. Provision and renew a trusted certificate on the proxy. The owner requests a challenge and adds the displayed TXT under _questkeeper. Keep both records. Activation requires TXT, matching A and successful HTTPS proof at the pinned IP. Rechecks run every 15 minutes. Failure blocks the alias and requires reactivation. Authorization expires after one hour without renewal. The canonical address stays on the default reader.

Detach first, verify the default URL still works, then remove DNS and proxy configuration. The hostname reservation persists across detach and deletion. A transfer invalidates the old challenge. The new owner must prove control again. Existing downloaded data can survive. Automated checks simulate verification and test isolation and expiry. Before promising support, exercise real certificate issuance, renewal, failed renewal and removal on a dedicated test hostname. This is a separate operator gate from the free deployment.

Run `node --test tools/campaign-manager/tests/online-delivery.test.mjs tools/campaign-manager/tests/hosted-pilot.test.mjs` in each checkout. Use only original material in public rehearsals.
