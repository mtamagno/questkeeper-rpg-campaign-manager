# Campaign audiences and publication boundaries

Decision record for [#70](https://github.com/mtamagno/questkeeper-rpg-campaign-manager/issues/70) · 2 December 2026.

Current Companion deployments send static campaign assets to the browser. A
spoiler dialog or character password controls presentation. Anyone with access
to the host may retrieve the files the host serves. Selecting **My character**
is a preference on this device. Campaign Manager's publishing capabilities
control writes where an authoritative backend enforces them. Reading audiences
require their own enforcement.

## Data and audiences

| Class                                                                 | Steward                              | Intended audience                                  | Source storage and publishing rule                                                                                                              |
| --------------------------------------------------------------------- | ------------------------------------ | -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Published canon, media and attribution                                | GM and contributing creators         | Anyone with access to the site                     | Campaign records. Publish reviewed fields and media with redistribution rights.                                                                 |
| Spoilers and public party notes                                       | GM                                   | Visitors who choose to continue                    | Static campaign records may use an interstitial. Treat their bytes as public.                                                                   |
| Invited-party material                                                | GM or delegated editor               | Members with a current grant for this campaign     | Keep the source in the GM workspace until authenticated delivery can enforce membership.                                                        |
| Character-private journal, sheet, or message                          | Player and the GM where agreed       | Named recipients and any explicitly authorized GM  | Keep sensitive originals in a restricted workspace. A legacy spoiler-protected sheet or journal shipped statically is public at the file level. |
| GM truth, future encounters and session source                        | GM and recording participants        | GM and explicitly approved editors                 | Local workspace or authenticated GM scope. Review any excerpts before creating separately authored public canon.                                |
| Real names, contact details, recordings and participant handles       | Participants and authorized recorder | Only the consented audience for the stated purpose | Keep outside campaign output by default. Share only the agreed minimum. Public per-campaign display aliases are separate records.               |
| Provider keys, publisher credentials, private keys and session grants | Account or installation owner        | Service or operation requiring that credential     | Protected configuration. Never include in artifacts, snapshots, normal exports, diagnostics or issue attachments.                               |

Roles are campaign-specific. An anonymous reader receives public records. A
party membership applies only to its campaign. A character selection grants no
access. A grant for one character never grants access to another. A GM's
publishing capability is distinct from an author's permission to publish
contributed prose, audio or art.

## Where a copy can go

1. **Workspace to artifact.** Campaign Manager reads source locally and builds
   an artifact. Its future audience filter needs one allowlist covering JSON,
   indexes, generated links, images, thumbnails, PDFs and file paths.
   Missing audience or unclear mixed-visibility references stop a restricted
   publication until reviewed. A missing permission never widens the audience.
2. **Artifact to browser.** Public sites, CDNs, search indexes and browser
   caches can keep addressable material. URLs are locators. A share link that
   grants access requires a server-verified scope, expiry and revocation path.
   Public PWA offline packs use a limited public projection. Restricted material
   stays out of service-worker caches, client search and public print/export.
3. **Workspace to export or backup.** A public export uses the publish
   projection. A source backup may include private content and needs separate
   handling, access and retention. Restoring a backup must not publish it
   or re-enable revoked grants. Plain files and exported PDFs can be copied.
4. **Workspace to local or remote tools.** A parser or model receives only the
   data it needs. Keep raw transcripts separate from approved summaries.
   Remote AI jobs identify the destination and show the actual stage inputs
   before approval. A remote provider's own retention policy applies after
   sending. Logs and diagnostics identify the stage and outcome using redacted
   metadata. Keep filenames, prompts, headers and private context out by default.

## Threats, decisions and recovery

| Risk                                                            | Control and residual exposure                                                                                                                                                                                                     |
| --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Reading a spoiler-hidden payload or an old URL                  | Build-time exclusion of sensitive bytes is the next static publishing milestone. Existing static bytes can still be downloaded.                                                                                                   |
| Leaks through derived files, previews or caches                 | Scan the complete built artifact and public snapshots. Rebuild derived files from the same authorized projection. Private authenticated responses should use appropriate cache directives and stay out of service-worker storage. |
| Cross-campaign reads or replay of a revoked link                | Authenticated delivery should verify current server-side grants on each restricted read, including files and generated previews. Revocation controls future reads. Previously saved copies may still exist.                       |
| Publishing from the wrong machine or stale backup               | Require the selected campaign authority and revision at the publish boundary. Restore locally, validate the artifact, then publish explicitly. Recover the previous verified revision when available.                             |
| Losing a device, mishandling a backup, or sending data remotely | Protect local workspaces and backups, revoke affected access and rotate exposed keys. Redact diagnostics. Request deletion from configured providers where possible and follow the table's incident process.                      |

**Near term.** Keep static hosting and ordinary offline use for public data.
Implement build-time omission in #71. Omission gives an inspectable artifact
and requires neither accounts nor key distribution. Client-side hiding is
useful for casual spoilers. It cannot provide that artifact boundary.

**Long term.** Use optional authenticated delivery to support revocable
membership and named recipients. Host, API, media delivery and caching need the
same policy. Encrypted offline packages in #72 require a defined threat model
for local storage, recovery, key ownership and expiry. Treat them as a separate
explicit export. Encryption alone cannot recall a copy or replace reader
authorization. Keep ordinary public reading account-free.

**Incident procedure.** Stop publication, remove affected files and regenerate
indexes, media derivatives and service-worker manifests. Invalidate controlled
host caches and revoke affected links or grants. Rotate exposed credentials at
their providers. Tell affected participants what was shared and which copies
can be withdrawn. Restore only from a reviewed backup and recheck the complete
artifact before putting it back online.

## Verification for the next implementation

- Use original synthetic sentinels for party-only, character-only, GM,
  personal and credential records. Check bytes, paths, filenames, URLs,
  source maps, manifests, search results, media derivatives, print/export and
  offline snapshots. Fail if a sentinel crosses its audience.
- Exercise an anonymous reader, two campaigns with different grants, a revoked
  reader and a user returning from offline. Include a restored backup, a
  remote-preview cancellation and an interrupted publish.
- The original template demo is the redistributable fixture. Completed
  Phandelver tests legacy data. Active Curse of Strahd tests that the documented
  distinction between hidden UI and hosted assets matters for real campaigns.
  Inspect field names and configuration only in shared evidence. Preserve
  campaign-specific canon and sensitive values in the production workspace.
- Record a separate sign-off when #71 or authenticated delivery adds an
  enforcement claim. Check the implemented policy against the matrix and
  run the same absence assertions against the release artifact.

Method references. [OWASP threat modeling](https://devguide.owasp.org/en/04-design/01-threat-modeling/).
[RFC 9111 §5.2.2.5 on no-store](https://www.rfc-editor.org/rfc/rfc9111.html#section-5.2.2.5).

## Boundary review · 10 December 2026

Reviewed the earlier decision against the static delivery guide, the role contract and the OWASP Authorization Cheat Sheet. Browser passwords and the local character selector can reveal already downloaded data. Treat names in search suggestions, map thumbnails, PDF metadata, source maps, service-worker caches and archived installations as disclosures even if the primary page looks empty. A logged-in recipient can copy an authorized response. A host operator can read server-side plaintext. A local tool inherits only the operator-approved files; a configured remote provider receives only the explicitly previewed subset. Each transfer needs separate consent, retention and deletion handling.

Adopt build-time exclusion for public artifacts. Require current campaign and recipient grants for future private online delivery. Defer private offline exports until #72 evaluates recovery and recipient keys. A restored backup is a private draft: publication requires review and a new authorization check. Downloaded copies cannot be recalled. The user-facing action at publication should identify who can download the output, including offline copies. See [OWASP authorization guidance](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html).

For #71, seed one original record and derived asset per restricted class using the synthetic markers in `scripts/check-audience-fixture.mjs`. Build the fixture, unpack downloads, extract PDF text and metadata, then run `node scripts/check-audience-fixture.mjs <extracted-directory>` on each public output. Include a positive control by inserting a marker into a file and its name. The scanner detects literal seeded values, including gzip/Brotli; successful results alone do not prove an unseeded real campaign is safe. Run HTTP tests for expiry, withdrawal, cached responses and direct media requests at the serving boundary. Keep protected review samples local.
