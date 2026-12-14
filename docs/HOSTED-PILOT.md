# Browser pilot · operator guide

Check the [capacity decision and recovery procedure](HOSTED-CAPACITY.md) first. Run this opt-in service separately from the local Manager. The local app keeps its existing offline access. Use an isolated HTTPS origin for each of the desk and the reader. Keep the database outside every static directory. Limit access to the operating system service account.

## Identity and recovery

Register a dedicated [GitHub OAuth app](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps) with the desk origin and exactly `/callback` as callback path. Configure a small allowlist of numeric GitHub IDs. The server verifies the browser challenge, exchanges a one-use code with PKCE and retrieves the provider identity. It requests no additional scopes. The OAuth token is discarded. Cookies are secure, HttpOnly and host-only. Each browser signs in separately for eight hours.

### Optional Google sign-in

Create a dedicated Web application client in [Google Auth Platform](https://console.cloud.google.com/auth/clients). Set the authorized redirect URI to the exact desk origin plus `/callback/google`. Configure the consent screen and test users for your pilot. Set only the public client ID in `QK_GOOGLE_CLIENT_ID`. Leave it unset to keep the GitHub-only UI. Never send a client secret to the desk.

Existing players first sign in with GitHub, open **My profile**, choose **Link Google** and select their own Google account. This grants access to the existing profile and its campaign roles. A GitHub session can unlink the account and revoke its Google sessions. Revoking the GitHub allowlist entry also blocks linked access. To provision a separate Google-only profile, the operator can optionally allow a known Google subject in `QK_GOOGLE_USERS` before first sign-in. Do not separately provision an identity intended for linking.

The dedicated callback clears the fragment before submitting the ID token to the same origin. The desk verifies Google's signature, issuer, audience, freshness, browser proof and single-use nonce, then identifies the account by the hashed provider and subject. Sign-in requests only `openid`. No email matching, provider token storage or access to Google files. Exclude callback bodies from request tracing. The Google sign-in icon comes from the [official button assets](https://developers.google.com/identity/branding-guidelines) and is used only for that action.

### Invitations and recovery

Both users sign in first. In **My profile**, choose a display name and an optional introduction. Share a contact code privately. Only its digest is stored. Creating another code invalidates the first. Codes expire after 24 hours and work once. Follow back to make a friendship, or remove a follower. Only mutual contacts see introductions. The short mark next to a name distinguishes people with similar names. Neither a name nor a friendship authorizes campaign access.

Owners select a friend and role in **Access** and send the invitation code privately. The recipient signs in and enters only the code. Each code is bound to the recipient and the campaign for 24 hours. An existing invitation with a campaign ID still works. Verify the recipient before granting editor or GM access. Owners can change roles or revoke access independently of contacts. Removing a follower does not remove a membership. Ownership transfer requires acceptance by the other person. An owner may cancel a transfer.

Viewers see published content. Players can also receive live handouts. Editors read the full draft including co-author notes. They can add private records and edit unlocked records. They cannot change audiences, delete shared records, override locks or publish. Owners and GMs can lock individual records, assign audiences, publish and withdraw. A lock limits edits. It does not hide notes from co-authors. Party and GM previews stay private. A publication is public.

Restarting the service after removing an ID invalidates all its browser sessions. Ownership remains recorded for recovery. Recover a lost login through GitHub account recovery. A renamed account keeps the same numeric ID. Never reassign membership based on email or display name. For suspected compromise, stop the desk, remove the ID from the allowlist, clear the sessions table and revoke the OAuth grant at GitHub. Restart after rotating suspected exposed secrets. Ownership cannot be recovered automatically from a different identity. Keep controlled offline backups. Transfer or delete owned workspaces before erasing an account. Erasure removes the profile, contacts, codes, provider mapping, sessions and invitations and disables remaining memberships. Pseudonymous IDs persist in audit records. Never log codes, cookies, request bodies or callback queries.

## Private workspace and exchange

Enter a name. The desk reserves a stable URL automatically, including when restoring a private copy. Duplicate names receive a suffix and retired URLs stay unavailable. Renaming a campaign or record preserves its identifier. Select linked records by title under references. Removing a linked record requires confirmation and clears the links to it. Enter locales in order, starting with the default. The pilot supports character profiles, NPCs, maps, dated chapters and party or character quests. Each quest needs a summary and chronological progress. Select owners by name and sessions by title. An empty owner list means a party quest. Owners describe the story and do not determine visibility. Unlink quest owners and history before deleting their records. Finish a quest only when its last step is final. Keep the title and description player-safe. Each record starts private. Editors can read all notes. Only explicitly shared records enter a preview. Uploaded map and chapter images are decoded, stripped of metadata and saved as PNG. Check images for visible spoilers. Character sheets have placeholder values only.

Save compares the revision on the server. If another user has saved, download a private copy before reopening. Restore that copy as a separate campaign to compare. Private downloads include notes and hidden records. Store them outside any website. Membership and sign-in state stay on the host.

For local exchange, run these commands from the respective project root with the local Manager stopped. Use a fresh target ID. Keep the private original until you verify the copy.

```sh
node tools/campaign-manager/pilot/exchange.mjs export original-id /private/copy.json
node tools/campaign-manager/pilot/exchange.mjs import-reviewed fresh-id /private/reviewed.json
```

Export prepares the supported subset of a local campaign for **Restore private copy**. All imported records start unshared. The exchange includes the first compatible map image, a pilot-format chapter image, public NPC fields and party-audience quest steps. Owner-only and GM quests stay local. Attachments, detailed quest evidence and commitments need separate review. The reverse command imports the reviewed subset of a downloaded workspace via the local Manager store. It excludes private notes and unshared records. The workspace copy preserves the complete pilot draft. These conversions cannot migrate full local campaigns losslessly.

Keep advanced sheets, lore, advanced quest and bond editing, notebooks, custom themes, PDFs, direct AI provider connections, transcription, compendia and general-purpose external publishing in the local Manager. The [delivery guide](HOSTED-DELIVERY.md) covers the limited, operator-provisioned destinations and live handouts. These need explicit parity and consent reviews before expanding the pilot.

## Session from notes

Open a campaign as an editor and choose **Session from notes**. Paste up to 38,000 characters or load a UTF-8 text or Markdown file. The editor uses the campaign’s default locale for the first draft. Keep a separate copy of the input. Raw input and previews are temporary, and leaving the page discards them.

- **Local AI** runs Qwen3 1.7B in a WebGPU worker via [WebLLM](https://webllm.mlc.ai/). The first run downloads roughly 1 GB of model resources from Hugging Face and GitHub. Browser storage eviction may require another download. Allow about 3 GB of GPU memory. The host supplies the runtime. No provider key is needed. The worker splits long input into consecutive sections and combines the suggestions. Check transitions and names carefully.
- **Quick outline** extracts sentences directly on the device. It works without a model and preserves the wording of the original notes, including any spoilers.
- **External AI** prepares a prompt containing your input and the requested output format. Only paste it into a provider you trust after removing sensitive material. Paste its JSON reply back into the editor.

Check the date, number, names, locations, chapter, recap and events. Generated text can be inaccurate or include private information. Leads for NPCs, relationships and quests go into notes visible to co-editors. The tool does not modify other records. Adding a proposal creates a private session in the editor. Save the draft, switch content languages as needed and review the audience separately before publishing. The private download includes these notes. Shared releases omit the notes field.

### Optional illustrations

Use **Session illustration** to prepare a scene from a reviewed chapter. Edit the text before copying or sharing. Upload PNG, JPEG or WebP and add translated alternative text. The session controls visibility of its illustration. Shared media cannot also appear on a hidden record.

The optional [FLUX.1 Schnell adapter](https://developers.cloudflare.com/workers-ai/models/flux-1-schnell/) requires the operator's Cloudflare account ID in `QK_ART_ACCOUNT` and a restricted Workers AI token in `QK_ART_TOKEN` on the private desk service. Leave both unset for manual use. Check [provider quotas](https://developers.cloudflare.com/workers-ai/platform/pricing/) before enabling it. Generation requires a publishing role, revision check and explicit confirmation. Only the displayed prompt goes to the provider. The service counts eight attempts per UTC day across all tables, including failed attempts. This local budget is independent of the provider's plan. A preview is temporary until chosen and saved.

### Upgrade and recovery

Back up the private database and verify a restore before deploying. Profile, contact, contact-code and optional usage tables are additive. Older drafts open with empty NPC and quest lists. Keep the new database offline if reverting to an older writer, which cannot preserve the new fields. Restore the pre-upgrade backup with the previous build. Never back up private data into the repository.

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

Choose **Review publication** and verify included titles, excluded titles, the image count and the actual player view. Inspect prose and images manually for indirect spoilers. A shared record referencing the same file as a hidden record blocks release. Confirm the snapshot to publish. Shared content becomes public without sign-in. A concurrent change or expired preview requires fresh review. Check history for the actor, operation, digest and timestamp. Rollback reactivates a retained public snapshot. Withdraw cuts off future requests to the host. Previously saved copies remain outside its control.

## Railway packaging

Use the public checkout only. Run `npm ci` and `npm run build` on a trusted machine. Create two fresh directories outside the project with `node scripts/prepare-railway.mjs PATH desk` and `node scripts/prepare-railway.mjs OTHER_PATH reader`. Deploy each directory as its own Docker service with the matching service name in one project. Never upload the checkout. The reader connects to the private desk hostname on port 4191. Expose only PORT on each service. Mount a persistent volume at /data on desk before its first start. The wrapper supplies the build and database paths. Supply both HTTPS origins, the allowed numeric IDs and GitHub client credentials to desk only. Register the callback at the desk origin followed by /callback.

Check /health on both services and test a published slug after a redeploy. A reader health response alone does not verify the upstream. Keep one desk replica backed by the same volume and preserve a private database backup before upgrades. Repeat packaging and deployment for approved updates. A merge alone does not redeploy the two services.
