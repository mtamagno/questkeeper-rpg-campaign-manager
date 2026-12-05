# Reading a campaign after an extension changes

Lifecycle contract for #95. A local extension may supplement a campaign. Keep ordinary session, quest, character and timeline records in their native formats so that opening the Companion never requires downloading or executing the extension. Keep extension-specific data alongside a **portable archive** in the GM's private workspace. Record IDs are stable. Titles and plain-text descriptions must remain meaningful on their own. Retain the original structured source separately.

```json
{
  "format": 1,
  "id": "original.lantern",
  "records": [{ "id": "lamp", "title": "Gate lantern", "text": "The lantern went dark at dawn." }]
}
```

To show these records automatically when the GM opens the campaign, put a JSON array of these archives in `extension-archives/<campaign-id>.json` under the local Manager configuration folder. The Overview opens even if an archive is damaged and exposes readable records in keyboard-accessible disclosures. This configuration stays outside the Companion build and campaign bundle. Back it up separately.

Open this JSON directly, or run `node tools/campaign-manager/extension-lifecycle.mjs archive.json` for the text-only read-only view. This also previews the affected records before disabling or removing a package. Disable its local grant first. Keep both data copies when uninstalling. A campaign export for another audience needs independent publication review.

## Updating and rolling back

A local package review takes three paths: `node tools/campaign-manager/extension-lifecycle.mjs archive.json package.json review.json`. The package envelope includes its `manifest`. Obtain the approved digest independently from a trusted source. The local review file contains `pin: {id, version, sha256}`, `environment: {hostVersion, dependencies}` and `policy: {granted, revoked, yanked}`. The two advisory lists contain exact SHA-256 digests. Never take grants or trust policy from the candidate. A matching checksum binds bytes to the chosen pin. The review does not install code.

Verify the embedded manifest, host and dependency intervals, data format and capability changes for **every** replacement, including downgrades. Manifest format 1 supports its documented host interval; unknown manifest or portable archive major versions require migration. No extension gets a separate runtime API until #94 defines containment. Preserve the prior verified pin, grant and portable snapshot. Accepting a replacement is a deliberate installation decision. Preview the previous bytes through the same gate to roll back. Never restore revoked privileges or run a revoked binary to recover data.

Deprecation announces the last maintained version, replacement and data migration before removal. An abandoned package stays pinned locally and readable offline. Maintainer transfer requires independent review of the successor identity and a freshly approved pin. Yanking stops new selection. A known security revocation blocks selection and rollback even for an installed copy, while leaving its bytes available for offline recovery. Offline review knows only the advisories supplied locally. Re-check advisories before changing a pin. No background update fetches are needed.

#96 owns archive distribution and #94 owns actual executable activation. The lifecycle preview works on a local directory with no registry or network access.

Decision on 5 December 2026: ready as one lifecycle contract. Stable version intervals follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html). The distinction between maintenance notices and withdrawal draws on [npm deprecation](https://docs.npmjs.com/cli/v11/commands/npm-deprecate/). Fresh online resolution would make an offline campaign dependent on registry availability. The owner instead reviews exact bytes and can always read the portable text.
