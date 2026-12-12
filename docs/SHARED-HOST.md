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
