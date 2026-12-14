# Browser pilot · operator guide

Check the [capacity decision and recovery procedure](HOSTED-CAPACITY.md) first. Run this opt-in service separately from the local Manager. The local app keeps its existing offline access. Use an isolated HTTPS origin for each of the desk and the reader. Keep the database outside every static directory. Limit access to the operating system service account.

## Identity and recovery

Register a dedicated [GitHub OAuth app](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps) with the desk origin and exactly `/callback` as callback path. Configure a small allowlist of numeric GitHub IDs. The server verifies the browser challenge, exchanges a one-use code with PKCE and retrieves the provider identity. It requests no additional scopes. The OAuth token is discarded. Cookies are secure, HttpOnly and host-only. Each browser signs in separately for eight hours.

### Optional Google sign-in

Create a dedicated Web application client in [Google Auth Platform](https://console.cloud.google.com/auth/clients). Set the authorized redirect URI to the exact desk origin plus `/callback/google`. Configure the consent screen and test users for your pilot. Set only the public client ID in `QK_GOOGLE_CLIENT_ID`. Leave it unset to keep the GitHub-only UI. Never send a client secret to the desk.

Existing players first sign in with GitHub, open **Account & invites**, choose **Link Google** and select their own Google account. This grants access to the existing profile and its campaign roles. A GitHub session can unlink the account and revoke its Google sessions. Revoking the GitHub allowlist entry also blocks linked access. To provision a separate Google-only profile, the operator can optionally allow a known Google subject in `QK_GOOGLE_USERS` before first sign-in. Do not separately provision an identity intended for linking.

The dedicated callback clears the fragment before submitting the ID token to the same origin. The desk verifies Google's signature, issuer, audience, freshness, browser proof and single-use nonce, then identifies the account by the hashed provider and subject. Sign-in requests only `openid`. No email matching, provider token storage or access to Google files. Exclude callback bodies from request tracing. The Google sign-in icon comes from the [official button assets](https://developers.google.com/identity/branding-guidelines) and is used only for that action.

### Invitations and recovery

A participant first signs in and copies their opaque ID to the owner. The owner selects the role under Access and sends the single-use 24-hour code privately with the campaign ID. A player sees membership and published content only. Editor access includes the entire draft, including private notes. Grant it only to trusted co-authors. The GM can also promote and withdraw content. Only the owner manages membership and offers ownership. The recipient must accept within 24 hours. An owner can cancel a pending or expired transfer.

Restarting the service after removing an ID invalidates all its browser sessions. Ownership remains recorded for recovery. Recover a lost login through GitHub account recovery. A renamed account keeps the same numeric ID. Never reassign membership based on email or display name. For suspected compromise, stop the desk, remove the ID from the allowlist, clear the sessions table and revoke the OAuth grant at GitHub. Restart after rotating suspected exposed secrets. Ownership cannot be recovered automatically from a different identity. Keep controlled offline backups. Transfer or delete owned workspaces before erasing an account. Erasure removes the provider mapping, sessions and invitations and disables remaining memberships. Pseudonymous IDs persist in audit records. Never log codes, cookies, request bodies or callback queries.

## Private workspace and exchange

Enter a name. The desk reserves a stable URL automatically, including when restoring a private copy. Duplicate names receive a suffix and retired URLs stay unavailable. Renaming a campaign or record preserves its identifier. Select linked records by title under references. Removing a linked record requires confirmation and clears the links to it. Enter locales in order, starting with the default. The pilot supports titles, descriptions, character summaries, dated sessions with chapters, locations, key events and recaps and a raster image per map. Keep the title and description player-safe. Each record starts private. Editors can read all notes. Only explicitly shared records enter a preview. Uploaded map images are decoded, stripped of metadata and saved as PNG. Check images for visible spoilers. Character sheets have placeholder values only.

Save compares the revision on the server. If another user has saved, download a private copy before reopening. Restore that copy as a separate campaign to compare. Private downloads include notes and hidden records. Store them outside any website. Membership and sign-in state stay on the host.

For local exchange, run these commands from the respective project root with the local Manager stopped. Use a fresh target ID. Keep the private original until you verify the copy.

```sh
node tools/campaign-manager/pilot/exchange.mjs export original-id /private/copy.json
node tools/campaign-manager/pilot/exchange.mjs import-reviewed fresh-id /private/reviewed.json
```

Export prepares the supported subset of a local campaign for **Restore private copy**. All imported records start unshared. Only the first compatible map image is carried over. The reverse command imports the reviewed subset of a downloaded workspace via the local Manager store. It excludes private notes and unshared records. The workspace copy preserves the complete pilot draft. These conversions cannot migrate full local campaigns losslessly.

Keep advanced sheets, lore, quest and bond editing, notebooks, custom themes, PDFs, direct AI provider connections, transcription, compendia and general-purpose external publishing in the local Manager. The [delivery guide](HOSTED-DELIVERY.md) covers the limited, operator-provisioned destinations and live handouts. These need explicit parity and consent reviews before expanding the pilot.

## Session from notes

Open a campaign as an editor and choose **Session from notes**. Paste up to 38,000 characters or load a UTF-8 text or Markdown file. The editor uses the campaign’s default locale for the first draft. Keep a separate copy of the input. Raw input and previews are temporary, and leaving the page discards them.

- **Local AI** runs Qwen3 1.7B in a WebGPU worker via [WebLLM](https://webllm.mlc.ai/). The first run downloads roughly 1 GB of model resources from Hugging Face and GitHub. Browser storage eviction may require another download. Allow about 3 GB of GPU memory. The host supplies the runtime. No provider key is needed. The worker splits long input into consecutive sections and combines the suggestions. Check transitions and names carefully.
- **Quick outline** extracts sentences directly on the device. It works without a model and preserves the wording of the original notes, including any spoilers.
- **External AI** prepares a prompt containing your input and the requested output format. Only paste it into a provider you trust after removing sensitive material. Paste its JSON reply back into the editor.

Check the date, number, names, locations, chapter, recap and events. Generated text can be inaccurate or include private information. Leads for NPCs, relationships and quests go into notes visible to co-editors. The tool does not modify other records. Adding a proposal creates a private session in the editor. Save the draft, switch content languages as needed and review the audience separately before publishing. The private download includes these notes. Shared releases omit the notes field.

## Runtime publication schema 1

Use a stock Companion build as the shell. Only named application scripts, styles, icons, manifest and index are served. The server supplies a mount-specific base, a minimal web manifest, a scoped offline worker and the version 1 campaign tree at runtime. The shell digest is independent of the content digest. Use the redistributable public build for any shared service.

The stable reader entry is `BASE/slug`. Bookmark the resolved revision URL for offline use. The worker installs the complete allowlisted snapshot before taking control. Existing cached copies may remain readable after withdrawal. Clear this origin's site data to remove them. Browsers can evict offline copies. Preview responses are private with no HTTP storage and no worker. Avoid saving a preview on a shared device.

Supported content is an explicit version 1 projection with a locale registry, campaign and entity manifests, JSON records and hash-addressed PNG files. Incompatible input fails before promotion. Restore a compatible export or run the last compatible application release if a future schema is required.

## Run and publish

Build the redistributable Companion with `npm run build`. Use the Node version required by the checkout and install dependencies including sharp. Set the following variables through the server environment and run `node tools/campaign-manager/pilot/start.mjs`.

| Variable                          | Operator value                                                                 |
| --------------------------------- | ------------------------------------------------------------------------------ |
| QK_DESK_ORIGIN                    | HTTPS origin without a trailing slash, proxied to loopback port 4192           |
| QK_READER_ORIGIN                  | Different HTTPS origin without a trailing slash, proxied to loopback port 4191 |
| QK_READER_BUILD                   | Trusted compiled browser directory, e.g. dist/campaign-companion/browser       |
| QK_DESK_DB                        | Absolute private SQLite path outside both project and build directories        |
| QK_GITHUB_ID and QK_GITHUB_SECRET | OAuth application client ID and server secret                                  |
| QK_GOOGLE_CLIENT_ID               | Optional public Google Web client ID                                           |
| QK_GOOGLE_USERS                   | Optional comma-separated standalone Google subject identifiers                 |
| QK_GITHUB_USERS                   | Comma-separated numeric provider IDs                                           |

Keep private URLs and response data out of proxy logs and intermediate caches. Never point a wildcard static file handler at the distribution. Serve only the designated listener for each origin. Keep the local Manager on loopback.

Choose **Review publication** and verify included titles, excluded titles, the image count and the actual player view. Inspect prose and images manually for indirect spoilers. A shared record referencing the same file as a hidden map blocks release. Confirm the snapshot to publish. Shared content becomes public without sign-in. A concurrent change or expired preview requires fresh review. Check history for the actor, operation, digest and timestamp. Rollback reactivates a retained public snapshot. Withdraw cuts off future requests to the host. Previously saved copies remain outside its control.

## Railway packaging

Use the public checkout only. Run `npm ci` and `npm run build` on a trusted machine. Create two fresh directories outside the project with `node scripts/prepare-railway.mjs PATH desk` and `node scripts/prepare-railway.mjs OTHER_PATH reader`. Deploy each directory as its own Docker service with the matching service name in one project. Never upload the checkout. The reader connects to the private desk hostname on port 4191. Expose only PORT on each service. Mount a persistent volume at /data on desk before its first start. The wrapper supplies the build and database paths. Supply both HTTPS origins, the allowed numeric IDs and GitHub client credentials to desk only. Register the callback at the desk origin followed by /callback.

Check /health on both services and test a published slug after a redeploy. A reader health response alone does not verify the upstream. Keep one desk replica backed by the same volume and preserve a private database backup before upgrades. Repeat packaging and deployment for approved updates. A merge alone does not redeploy the two services.
