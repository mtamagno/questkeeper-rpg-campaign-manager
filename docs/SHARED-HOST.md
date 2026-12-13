# Shared campaign host

Optional, for an operator who controls the publishing server. Direct FTP, FTPS,
GitHub Pages and local copies stay owner-managed. Anyone holding those write
credentials can bypass this service if the destination is also writable through
them. Remove that access before switching a route.

Run Node 24 LTS or newer under a dedicated service account. Keep the database,
temporary directory, grants and backups outside the web root and repository,
readable only by the service account. Start
`node tools/campaign-manager/publication-server.mjs PRIVATE_DB PRIVATE_GRANTS 4919`.
Proxy HTTPS to loopback, limit concurrent uploads and request size, disable body
and authorization logging and allow sufficient upload time. Disable proxy caching
on these routes. Serve the reviewed static application separately. Map each
public campaign's data and images to its fixed `/v1/campaign_ID/live/` prefix.
Only public JSON and raster assets belong here. Keep the catalog and application
shell under operator control. This service does not hide previously downloaded
copies or provide private content hosting.

Provision through the trusted operator using `openPublicationHost(db).provision(id,owner)`
or the migration procedure. Verify identity independently. Use the exported
`issueGrant(id,subject)` in a private admin process. Append only its grant object
to the private JSON array, atomically replace that file and deliver the token to
the verified person over a private channel. One hour lifetime. Delete the grant
to revoke it immediately. Membership is checked again on every change and after
upload. No self-service account creation.

Read access and the owner audit with authenticated GET requests to
`/v1/campaign_ID/access` and `/audit` under that campaign. The Manager client
sends confirmed POST actions with the reviewed revision as quoted If-Match.
Staging uses an unsigned four-byte big-endian header length, a UTF-8 JSON
manifest and the files in order. Limits are 8 MiB for the manifest, 64 MiB per
file and 2 GiB total. Every file and the manifest are checked by SHA-256.
Keep space for staging, database journals and immutable release history.
Stop the service before copying the SQLite database and removing abandoned
qk-stage directories after a crash. Test restoring that copy on a separate host.

Incomplete uploads leave the previous live pointer intact. After a lost reply,
compare the live release hash before retrying. On 412 preserve a local copy,
refresh access, compare the live files with your build and reconcile differences
before reviewing and confirming again. Never auto-retry against a newer base.
Restore switches to a retained release under a new revision. Unpublish removes
the live pointer. Delete retires the campaign and reserves its ID for recovery
by its owner. Neither purges history. Keep backups under the same access policy.

## Local Manager

Set `QK_MANAGER_GRANTS` to an absolute, private JSON file outside the repository
and all backup paths. Restrict its permissions to your OS account. Import or renew
a verified grant by replacing its entry and refreshing the library.

```json
{
  "campaigns": {
    "sample": {
      "url": "https://publisher.example.org",
      "campaignId": "campaign_example",
      "token": "replace-with-the-issued-token"
    },
    "archive": { "copyOnly": true }
  }
}
```

A missing environment variable preserves owner-managed local use. An invalid
file fails closed. Bind each slug explicitly. The library separates local,
read-only and editable campaigns. Open Campaign access to request membership,
accept an invitation, manage grants or hand over ownership. Only a verified
operator can provision the initial owner. Build the public projection locally,
check the selected campaign in preview and compare its hash before confirming.
Installation-wide FTP and bulk backup/import actions are blocked while bound.
Device settings and the public Companion are independent. Local files already
held on a computer remain under its operator's control even after revocation.

## Migrating an existing publication

Freeze writes and take two private snapshots. Use a reviewed local public build
and a mounted copy of the complete remote campaigns directory. Both include
campaigns.json. Back up the authoring workspace separately. Never point this
tool at unprojected sources. The operator must independently verify each owner
before adding an assignment. A common FTP password, a display name and a slug
prove nothing. Without administrative control stay owner-managed.

Prepare a private configuration outside both copies, using absolute paths.

```json
{
  "local": "/private/build/campaigns",
  "remote": "/private/snapshot/campaigns",
  "database": "/private/host.db",
  "backup": "/private/recovery",
  "backend": "managed",
  "assignments": {
    "sample": { "id": "campaign_example", "owner": "person_example" }
  }
}
```

From tools/campaign-manager run `node migrate-host.mjs CONFIG plan`.
The dry run reads both catalogs and projected releases without opening a
database. Treat output as private. Local-only campaigns keep working. For a
remote-only copy use copyOnly. Without a verified assignment request a grant.
Any backend other than managed stays unsupported for shared ownership.
Resolve duplicate IDs or different content offline and repeat the plan.
Excluded non-raster files remain in the backup for operator review.

For each verified row run
`node migrate-host.mjs CONFIG apply SLUG REMOTE_SHA256 --confirm`.
This saves both catalogs and campaign trees before creating the registry and
first release. Keep the receipt. The original snapshots are never modified.
Repeat the exact command after interruption. A different claim, reused slug,
changed release or newer registry revision stops the operation. Remove abandoned
pending directories only while the utility is stopped. Check the live projection
before switching the proxy at the original URL. Revoke legacy write access.

To undo before subsequent changes, switch the proxy back to the untouched
snapshot, remove the issued grants and run
`node migrate-host.mjs CONFIG rollback RECEIPT --confirm`. The ID is sealed
and its history retained. After newer writes, reconcile with the current owner
and restore a reviewed revision instead. Never replace a live shared database
with an older copy to resolve one campaign.

## Companion entry on the same host

For managed campaigns set `managedEntry` to true on their public catalog rows.
Proxy the Companion's relative `api/campaign-entry/SLUG` to the service at
`/api/campaign-entry/SLUG`. Set `QK_COMPANION_ENTRY` to a separate private
JSON file maintained by the trusted sign-in service.

```json
{
  "routes": { "sample": { "campaignId": "campaign_example", "managePath": "/manager/sample" } },
  "sessions": []
}
```

After verifying the user, the sign-in service sets an independent random
32-byte hex session cookie named `__Host-qk-entry` with Secure, HttpOnly,
Path=/ and SameSite=Strict. Store only its SHA-256 hex tokenHash, verified
subjectId and ISO expiresAt in sessions. Remove it on logout. Never reuse
Manager grants. This adapter does not provide sign-in or authorize editing.
The host reads the current publication registry on each request. Retired and
unpublished campaigns have no entry. Anonymous readers can use public routes.
Omit managePath unless the site serves its own authenticated Manager landing
page. Keep all private configuration out of the public catalog.
