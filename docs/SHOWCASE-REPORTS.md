# Report a showcase entry

Include the package ID, version, checksum and a short description. Keep names, private correspondence
and attachments out of public issues. Choose the channel that fits the report.

| Concern                                                  | Private route                                                                                                              | Initial handling                                                                                                                                     |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unsafe executable, exposed secret or suspicious download | [Private security report](https://github.com/mtamagno/questkeeper-rpg-campaign-manager/security/advisories/new)            | Request quarantine and review the pinned artifact. Rotate exposed credentials through the owner.                                                     |
| Harassment or impersonation                              | [Report abuse privately to GitHub](https://support.github.com/contact/report-abuse)                                        | Preserve the item link, hide harmful content and apply the project's Code of Conduct. Bypass implicated maintainers.                                 |
| Copied art, text or disputed rights                      | [GitHub copyright reporting process](https://docs.github.com/en/site-policy/content-removal-policies/dmca-takedown-policy) | Identify the asset and claimed source, hide pending provenance review and involve the rights holder. Formal notices have their own disclosure rules. |
| Quality or accessibility                                 | [Open a private case or appeal](#private-quality-case-or-appeal).                                                          | Attempt reproduction and notify the creator. Quality alone does not justify security revocation.                                                     |

The pilot lists original curated content. Before accepting community submissions the owner must
appoint a backup reviewer, provide a monitored confidential quality/appeal mailbox and verify
both can handle the queue. Target urgent quarantine within one day, other acknowledgements
within three days, and review updates within a week. These are pilot targets, not a staffed SLA.

## Private quality case or appeal

For this curated pilot a reporter with a GitHub account can create a **new private repository**
containing only their case. Confirm the lock icon before adding a minimal reproduction, the
entry checksum and the desired outcome to an issue. Invite the project owner **mtamagno** as
a collaborator using that repository’s access settings. GitHub delivers the invitation directly.
Use a dedicated empty repository so the invitation cannot grant access to existing projects.
Only the participants and the hosting provider can access the case. The reporter controls
retention and can remove access after the case is complete. Do not send credentials, original
campaign files or other people's private messages. Use the independent GitHub conduct channel
above when the report concerns the owner. For an appeal, reference the original case privately
and request the second reviewer. A monitored mailbox remains a prerequisite for open submissions.

## Maintainer decisions and appeals

Keep evidence and the decision log encrypted in the maintainers' restricted workspace, outside
source control, campaign directories, public notices and AI inputs. Store the minimum necessary.
Use case references, restricted reviewer aliases and time of action. Recheck access after any
role change. Review evidence for deletion 30 days after the appeal window closes unless retention
is needed for an ongoing case. Keep only the redacted decision history afterward.

Run `node tools/campaign-manager/moderate-registry.mjs SNAPSHOT TRUSTED-PIN PRIVATE-DECISIONS NEW-SNAPSHOT`
on a trusted checkout. A decision array entry contains pin, caseId, category, from, to,
reviewer and reason. Record reporter/subject aliases when known to detect conflicts.
The command writes only the package state to a fresh catalog. Publish the new digest through
the trusted release channel. A quarantine blocks new reviews immediately for readers using that
snapshot. Communicate a security notice to existing users with the affected checksum and recovery
instructions. A revoked digest stays blocked. Local files and offline copies remain under user control.

Privately acknowledge the reporter, notify the creator of the action and sanitized rationale,
and offer an appeal through the original channel within 30 days. A conflicted maintainer steps
aside. Route abuse involving the maintainer to GitHub Support. Require independent second review
for restoration, record both reviewers and publish a new snapshot. Never identify the reporter
in public notices. Public conduct and security procedures are in the project's
[Code of Conduct](https://github.com/mtamagno/questkeeper-rpg-campaign-manager/blob/main/CODE_OF_CONDUCT.md)
and [security policy](https://github.com/mtamagno/questkeeper-rpg-campaign-manager/security/policy).

## Tabletop review · 8 December 2026

Malware goes to immediate checksum quarantine. Copied art goes to rights review and delisting until
ownership is clarified. Harassment triggers hiding and a separate conduct investigation. A mistaken
report can be reversed by two independent reviewers. An implicated maintainer must recuse.
A corrected unsafe package needs a new digest. The tested state transitions cover blocking and
restoration and check that private evidence never enters the published decision output.

Decision: ready as one issue for the curated pilot. The moderation queue and public submission
launch remain conditional on funded reviewer capacity. We chose the existing private provider
channels over collecting sensitive evidence inside the Companion.
