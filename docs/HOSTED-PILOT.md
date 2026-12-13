# Browser pilot · operator guide

Run this opt-in service separately from the local Manager. The local app keeps its existing offline access. Use an isolated HTTPS origin for each of the desk and the reader. Keep the database outside every static directory. Limit access to the operating system service account.

## Identity and recovery

Register a dedicated [GitHub OAuth app](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps) with the desk origin and exactly `/callback` as callback path. Configure a small allowlist of numeric GitHub IDs. The server verifies the browser challenge, exchanges a one-use code with PKCE and retrieves the provider identity. It requests no additional scopes. The OAuth token is discarded. Cookies are secure, HttpOnly and host-only. Each browser signs in separately for eight hours.

A participant first signs in and copies their opaque ID to the owner. The owner selects the role under Access and sends the single-use 24-hour code privately with the campaign ID. A player sees membership and published content only. Editor access includes the entire draft, including private notes. Grant it only to trusted co-authors. The GM can also promote and withdraw content. Only the owner manages membership and offers ownership. The recipient must accept within 24 hours. An owner can cancel a pending or expired transfer.

Recover a lost login through GitHub account recovery. A renamed account keeps the same numeric ID. Never reassign membership based on email or display name. For suspected compromise, stop the desk, remove the ID from the allowlist, clear the sessions table and revoke the OAuth grant at GitHub. Restart after rotating suspected exposed secrets. Ownership cannot be recovered automatically from a different identity. Keep controlled offline backups. Transfer or delete owned workspaces before erasing an account. Erasure removes the provider mapping, sessions and invitations and disables remaining memberships. Pseudonymous IDs persist in audit records. Never log codes, cookies, request bodies or callback queries.
