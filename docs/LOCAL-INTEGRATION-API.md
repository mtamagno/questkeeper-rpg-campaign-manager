# Local integration API v1

The optional API uses one UTF-8 JSON request and response per line on the standard streams of an explicitly launched process. It opens no HTTP port. The Manager and Companion work normally with it disabled. A client runs `node tools/campaign-manager/local-api.mjs serve` and closes standard input to stop it. Browser origins are rejected. Only trusted software on the owner's OS account should run integrations.

Use `grant CAMPAIGN read,propose 1` on the same CLI for a one-hour grant. Capture its token directly in your client's private credential store. The grant command prints the secret once; avoid terminal transcripts and CI logs. `revoke ID` takes effect on the next request, including an already running process. Limit grants to one campaign and the scopes needed, up to 24 hours. Private configuration lives in the owner's `.questkeeper/integration-api` directory. Restrict its OS permissions to the intended account.

## Contract

Every request includes version (integer 1), campaign, token, and op. Responses contain ok and either result or a fixed error code. Unsupported versions return **unsupported_version_use_v1**. Within v1, additional optional response fields are compatible. Breaking changes require a new version, an overlap period of at least one feature release and a migration note before retiring v1.

| Operation    | Scope and audience                             | Additional input and output                                                                                                               |
| ------------ | ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| capabilities | valid campaign grant                           | returns available scopes, expiry and public read audience                                                                                 |
| list         | read, explicitly published public records only | offset defaults to 0, limit to 25 (1–100). Returns kind, id, label and next offset or null.                                               |
| propose      | propose, private GM review                     | text plus stable key. Returns a pending receipt. Retrying identical input is safe. A changed request using that key returns key_conflict. |

The owner supplies a reviewed array in `catalogs/CAMPAIGN.json` in private configuration. Each record requires kind (campaign, entity, session, media or publication), id, public display label, `audience:"public"` and `published:true`. Start with an empty list. Keep labels spoiler-safe. Only those three display fields are returned. The GM reads pending suggestions under inbox; they do not update canon. Filesystem paths, original media bytes, deployment actions and private sheets are outside v1.

Unknown or revoked credentials and cross-campaign access return unauthorized. Missing scope returns forbidden. Invalid requests return invalid_page, invalid_proposal, unknown_operation or invalid_json. Storage failures return unavailable. Diagnostics contain neither credentials nor user content.

Research decision, 8 December 2026. A local pipe minimizes exposure and works offline. A listening HTTP gateway would require an additional transport security and origin policy. Treat bearer credentials as secrets at rest and in transit under the [bearer-token threat model](https://www.rfc-editor.org/rfc/rfc6750). This contract grants no network or multi-user security guarantees. Ready as one issue. Webhooks and MCP adapters remain separate.
