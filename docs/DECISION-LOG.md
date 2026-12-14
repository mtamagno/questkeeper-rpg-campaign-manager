# QuestKeeper Decision Log

This is the project's durable memory. Completed tasks remain inputs to future
planning, implementation and review: a checked roadmap item means its result is
available and authoritative, not that it has stopped mattering.

Use this log for decisions that affect more than one task, constrain future
work or change how the roadmap should be interpreted. Keep detailed requirements
in their source document and link them here instead of duplicating them.

## How to maintain this log

- Read relevant active decisions before starting a task.
- Add or amend an entry when new evidence changes a durable decision.
- Never silently delete an old decision. Mark it `Superseded` and link its
  replacement so the reasoning remains traceable.
- During weekly review, check whether completed work changes dependencies,
  priority, acceptance criteria or scope of future tasks.
- A decision is `Active`, `Superseded` or `Retired`. A temporary exception also
  records an owner and review date.

## Decisions

### QK-001 — Completed work remains active project context

**Date:** 18 October 2026

**Status:** Active

**Decision:** Every completed task must leave reusable evidence and be considered
when planning, reviewing or implementing later tasks. Closure records what
changed downstream, which assumptions became true or false and which future
items need adjustment.

**Why:** Treating tasks as isolated checkboxes creates contradictory features,
repeated analysis and a roadmap that ignores what the project has learned.

**Consequences:** The working agreement, pull request template and weekly review
all require continuity and downstream-impact checks. A roadmap checkbox links
to its authoritative result whenever practical.

**Revisit when:** The project adopts an issue or product-management system that
provides equal or stronger traceability automatically.

### QK-002 — Game Night Edition optimizes readiness, not engagement

**Date:** 18 October 2026

**Status:** Active

**Decision:** QuestKeeper 1.5 prioritizes reducing the time between opening the
Companion and making the next informed decision at the table. Its north-star
outcome is meaningful play within five minutes after a four-week break.

**Why:** Page views and time spent would reward a denser archive, while the user
need is faster shared understanding.

**Consequences:** Future 1.5 tasks must support a numbered product goal, protect
a release guardrail or unlock another scheduled goal.

**Source:** [Game Night Edition product goals](GAME-NIGHT-EDITION-GOALS.md)

**Revisit when:** Validation shows that the five-minute outcome is either
unrealistic or too weak to represent table readiness.

### QK-003 — Acceptance journeys are the release contract

**Date:** 18 October 2026

**Status:** Active

**Decision:** Presence of a feature does not make it complete. QuestKeeper 1.5
must pass its critical player, GM and end-to-end journeys in two consecutive
validation rounds.

**Why:** Repeatable outcomes make design and implementation decisions comparable
and prevent isolated features from passing without a coherent experience.

**Consequences:** Pull requests identify affected journey IDs; weekly planning
prioritizes failed journeys; the release scorecard records evidence rather than
subjective confidence.

**Source:**
[Player and GM acceptance journeys](GAME-NIGHT-ACCEPTANCE-JOURNEYS.md)

**Revisit when:** A goal changes or evidence demonstrates that a journey no
longer measures the intended outcome.

### QK-004 — Product evidence must preserve local-first trust

**Date:** 18 October 2026

**Status:** Active

**Decision:** QuestKeeper does not add analytics by default. Validation uses
consented usability sessions, anonymous scorecards, accessibility review,
opt-in campaign feedback and CI evidence.

**Why:** Measuring success must not contradict the product's privacy promise.

**Consequences:** New measurement proposals disclose every transfer and require
an explicit user benefit and opt-in. Test evidence contains no private campaign
content or participant identity.

**Source:** [Game Night Edition product goals](GAME-NIGHT-EDITION-GOALS.md)

**Revisit when:** A privacy-preserving measurement approach offers meaningful
new evidence and users can make an informed choice.

### QK-005 — Shared product work has two delivery targets

**Date:** 18 October 2026

**Status:** Active

**Decision:** Maintainer work on reusable QuestKeeper behavior is evaluated for
both this public template and the maintained production Campaign Companion that
hosts existing campaigns. A shared change is complete only after compatible
implementations are verified in both repositories, or an explicit target-specific
exception is recorded.

**Why:** The public template and the real campaign site must inform each other.
Otherwise the template can promise unproven behavior while active campaigns
miss improvements or break when changes eventually arrive.

**Consequences:** Every maintainer task is classified as `shared`, `public-only`
or `campaign-only`. Shared work records the corresponding commits and validation
in both repositories. Campaign data, credentials, transcripts, licensed content
and private integrations never flow into the public template.

**Source:** Maintainer continuity rule in the
[working agreement](WORKING-AGREEMENT.md)

**Revisit when:** The repositories adopt an automated, privacy-safe upstream
and downstream release process with equivalent compatibility evidence.

### QK-006 — Mobile releases are first-class QuestKeeper experiences

**Date:** 18 October 2026

**Status:** Active

**Decision:** QuestKeeper will release on Android and iOS for both phones and
tablets. Portrait phone and landscape tablet use are separate first-class
layouts, not accidental adaptations of the desktop interface.

**Why:** Players reach for different devices during preparation, at the table
and while reading between sessions. A usable mobile release must respect those
contexts instead of merely fitting within the viewport.

**Consequences:** Shared navigation, offline, persistence, touch targets and
content layouts must anticipate native packaging. Release validation will
cover portrait phones and landscape tablets on both platforms while preserving
the self-hosted, portable campaign model.

**Source:** [QuestKeeper annual roadmap](../ROADMAP.md)

**Revisit when:** Device testing or distribution constraints require a revised
platform scope without weakening the two layout experiences.

### QK-007 — A finished campaign can become an owned Campaign Book

**Date:** 18 October 2026

**Status:** Active

**Decision:** At campaign closure, QuestKeeper will offer a Campaign Book
studio with cover, chapters and supporting material. Groups can author it
manually, semi-automatically, automatically with local AI or automatically with
an explicitly chosen remote AI provider.

**Why:** The lasting value of a completed campaign is its shared memory. The
group should be able to turn that memory into an editable keepsake without
surrendering authorship, privacy or control of the archive.

**Consequences:** Session data, artwork and credits need book-ready provenance.
Generated prose remains editable and requires approval. Remote processing is
opt-in with a clear preview of shared data; local AI remains available; manual
authoring never becomes a second-class path.

**Source:** [QuestKeeper annual roadmap](../ROADMAP.md)

**Revisit when:** Real completed campaigns reveal that the authoring modes,
book structure or export formats do not support how groups preserve their
stories.

### QK-008 — Character backgrounds are illustrated chapter sequences

**Date:** 18 October 2026

**Status:** Active

**Decision:** A substantial public character background may be presented as an
ordered sequence of illustrated `loreChapters`. The ordinary backstory remains
a concise summary and fallback; private facts remain exclusively in the
protected profile.

**Why:** A long biography is difficult to scan and gives every memory the same
visual weight. Chapters let players understand a character through distinct
turning points while giving campaign art a narrative purpose.

**Consequences:** Every chapter requires a focused public scene, localized
title and body, accessible alt text and an optional emotional caption. Images,
captions and alt text must be reviewed for accidental spoilers. Campaigns that
do not define chapters keep the existing backstory presentation unchanged.

**Source:** [Campaign content guide](CONTENT-GUIDE.md#characters)

**Revisit when:** Character histories become large enough to need pagination,
reordering tools or chapter-level visibility controls.

## New decision template

### QK-009 — One consent-first AI setup and one reviewable draft path

**Date:** 18 October 2026

**Status:** Active

**Decision:** Campaign Manager owns a single AI configuration for manual,
local and remote creation. Ollama provides local structured prose, ComfyUI
provides local images and OpenAI is the initial opt-in remote provider. Raw
notes become an editable session draft; no prose, suggestion or relationship
change is published without the Game Master's explicit save.

**Why:** Separate scripts and hidden configuration make a useful workflow feel
technical and encourage inconsistent privacy behavior. A visible installer can
recommend models from hardware, explain image-generation constraints and keep
the same consent boundary from setup through every processing task.

**Consequences:** AI setup remains a permanent provider and model library after
onboarding. A session run independently selects its prose model, its text model
for visual prompts and its image-rendering model. Secrets remain in the
Git-ignored local manager directory; local endpoints are restricted to
localhost; remote tasks require per-action consent; local failure never
triggers cloud fallback. Image placement is explicit, reviewable and bound to
real prose scenes. Future AI features must extend the same draft, evidence and
review model. Downloaded checkpoints are never committed and their licenses
remain the user's responsibility.

**Source:** [AI setup and session-draft workflow](AI-SETUP.md)

**Revisit when:** A second remote provider, cross-device secret storage or
archive-wide automatic edits require a broader provider and approval model.

### QK-010 — Publishing may bypass GitHub without bypassing safeguards

**Date:** 18 October 2026

**Status:** Active

**Decision:** Campaign Manager can publish a fresh production build directly
to a configured FTPS destination. GitHub Pages remains supported but is not a
required intermediary. Plain FTP is a deliberately discouraged compatibility
option that requires explicit acknowledgement before each connection or
upload.

**Why:** Many Game Masters already pay for ordinary web hosting and should not
need to understand GitHub Actions or copy build artifacts manually to keep a
chronicle current.

**Consequences:** Host, remote folder and credentials live only in the
Git-ignored local manager directory. The browser never receives a saved
password. Every upload starts with a validated production build, overwrites
matching files and leaves unrelated remote files untouched. Future publishing
providers must preserve this local-secret and build-before-upload boundary.

**Source:** [Deployment guide](DEPLOYMENT.md#direct-ftps-from-campaign-manager)

**Revisit when:** SFTP, managed hosting or encrypted OS-level secret storage is
added.

### QK-011 — AI imports evidence into an editable character draft

**Date:** 18 October 2026

**Status:** Active

**Decision:** Character and NPC creation can begin from sheet photos,
screenshots or a public/shared Roll20 print-view URL when the selected provider
supports browsing. Extraction populates the normal editor but never saves the
entry automatically. Manual authoring remains a complete first-class path.

**Why:** Re-entering existing sheets is slow and error-prone, while direct
automation without review can silently invent statistics, identities or secret
history.

**Consequences:** The GM chooses the extraction model and language, reviews
uncertainties and edits every field before saving. Private or signed-in Roll20
sheets use deliberately supplied screenshots; QuestKeeper does not borrow the
user's authenticated browser session. Visual appearance is not evidence for
sensitive character facts. Future imports from PDFs or other VTTs extend this
same draft-and-review contract.

**Source:** [AI setup and privacy guide](AI-SETUP.md#import-player-characters-and-npcs)

**Revisit when:** A provider-independent browser connector or structured VTT
export format can supply stronger source attribution.

### QK-012 — Every Manager workflow ships in English and Italian

**Date:** 19 October 2026

**Status:** Active

**Decision:** The local Campaign Manager exposes an always-visible English /
Italian interface selector, detects the browser language on first use and
remembers the choice. New Manager screens and guidance must add both languages
in the same delivery. Campaign-content languages remain an independent choice.

**Why:** Installation, AI consent and publishing are the moments in which
unclear copy creates the greatest risk. A translated README is not enough when
the actual controls still require technical English.

**Consequences:** Every future Manager feature must include translated labels,
help text, warnings, empty states and action feedback. Automated checks protect
the catalog and script order; Chrome review covers language switching and the
critical guided journeys. Switching the interface must never rewrite campaign
content or provider configuration.

**Source:** [AI setup guide](AI-SETUP.md#open-the-interactive-installer)

**Revisit when:** A third complete Manager interface catalog is ready or the
project adopts a framework-level internationalization system.

### QK-013 — The README is a doorway, not the rulebook

**Date:** 19 October 2026

**Status:** Active

**Decision:** The root README presents QuestKeeper's value, live experiences
and shortest setup path. Installation, player-facing Companion behavior and
Game Master workflows each live in a focused guide with clear cross-links.
Original high-fantasy guide characters identify those paths consistently.

**Why:** A single exhaustive README made the project feel difficult before a
new player or GM understood what it offered. Task-oriented guides preserve the
detail while giving the repository landing page a fast, inviting reading path.

**Consequences:** New detailed instructions belong in the appropriate guide or
specialist reference rather than accumulating in the README. README changes
must keep the live Companion, Manager demo, installation and roadmap visible
without requiring a long scroll. Guide art must remain original, readable on
light and dark GitHub themes, optimized for the web and decorative rather than
instruction-bearing.

**Source:** [Project README](../README.md) and the
[Installation](INSTALLATION-GUIDE.md), [Companion](COMPANION-GUIDE.md) and
[Manager](MANAGER-GUIDE.md) guides.

**Revisit when:** User testing shows that an essential first-run question is
not reachable from the landing page in one obvious choice.

### QK-014 — Shared UI consumes a semantic runtime token layer

**Date:** 19 October 2026

**Status:** Active

**Decision:** QuestKeeper separates raw SCSS values, semantic runtime `--qk-*`
tokens and framework-agnostic UI primitives. Campaign identity changes the
semantic accent tier; shared components do not acquire campaign-specific
selectors for ordinary theming.

**Why:** Compile-time color variables and repeated component styles cannot
support multiple coherent campaign palettes without drift. A semantic runtime
contract allows one accessible component implementation to serve the public
demo, Phandelver, Curse of Strahd and future campaigns.

**Consequences:** New reusable controls begin with the documented `qk-*`
primitives or extend them. New tokens describe purpose rather than a particular
color. Status colors, focus, touch size, contrast preferences and reduced motion
remain stable across campaign palettes. Existing components migrate when they
are changed rather than through an unsafe bulk rewrite.

**Source:** [QuestKeeper Interface Foundations](DESIGN-SYSTEM.md)

**Revisit when:** Native applications require a generated cross-platform token
artifact or browser support allows a safer typed custom-property contract.

### QK-015 — Campaign identity uses three curated palette presets

**Date:** 19 October 2026

**Status:** Active

**Decision:** QuestKeeper provides `heroic`, `gothic` and `neutral` campaign
palettes. Campaign manifests choose a preset; product pages without an active
campaign use `neutral`, while manifests without a choice fall back to
`heroic` for backward compatibility.

**Why:** A small set of tested visual identities gives campaigns atmosphere
without reintroducing arbitrary component colors or making every Game Master
responsible for contrast and interaction states.

**Consequences:** Palette selection is available in Campaign Manager, shared
components inherit it through semantic tokens, and campaign IDs do not define
ordinary theme colors. Every preset must maintain WCAG AA contrast for body
text and text on primary accents. Free-form palette editing remains reserved
for the later Theme Studio with automatic contrast guidance.

**Source:**
[Curated campaign palettes](DESIGN-SYSTEM.md#curated-campaign-palettes)

**Revisit when:** Theme Studio can validate custom choices as reliably as the
curated presets or a light color scheme becomes a committed product outcome.

### QK-016 — First-visit roles orient; they never authorize

**Date:** 19 October 2026

**Status:** Active

**Decision:** A first-time visitor may choose a Player or Game Master path.
QuestKeeper remembers that preference only on the current device and uses it to
offer a clearer next action. It never hides capabilities, grants campaign access
or represents an authenticated identity.

**Why:** Players and Game Masters arrive with different immediate questions,
but forcing accounts or ambiguous role-based access would undermine the local,
portable and self-hosted product promise.

**Consequences:** Every role-aware surface must keep a visible reset, explain
local storage and preserve the full product. Guided tours may personalize their
opening from this preference, while protected content continues to use its own
explicit access mechanism.

**Source:** [First-visit paths](FIRST-VISIT-PATHS.md)

**Revisit when:** QuestKeeper introduces optional multi-user accounts with a
documented permission model.

### QK-017 — Stable releases are immutable verified archives

**Date:** 19 October 2026

**Status:** Active

**Decision:** QuestKeeper stable tags match the package semantic version and
produce versioned ZIP and TAR.GZ archives exclusively from tracked public files.
Every release reruns the full verification suite and publishes SHA-256 checksums.

**Why:** A downloadable release should start reliably without Git knowledge and
must never inherit private campaigns, credentials or local workspace debris.
Immutable tags keep bug reports, documentation and upgrades reproducible.

**Consequences:** Release notes are committed before tagging, setup installs
locked dependencies on first launch, and a published tag is never moved to
different code. Future roadmap versions advance from the 1.0.0 public baseline.

**Source:** [Releasing QuestKeeper](RELEASING.md)

**Revisit when:** Native installers replace source archives as the primary
desktop distribution.

### QK-018 — Every public version has a fantasy identity and companion

**Date:** 19 October 2026

**Status:** Active

**Decision:** Every stable QuestKeeper tag receives a permanent fantasy
codename, a plain-language chapter title and one new original release companion.
This includes patch releases, whose companion may use a smaller familiar-scale
presentation. The identity is recorded in the root Release Codex and that
version's notes before tagging.

**Why:** Version numbers are precise but forgettable. A consistent cast turns
the project's evolution into an inviting journey that players and Game Masters
can recognize without hiding the practical outcome of each release.

**Consequences:** Release verification requires a codename, companion block and
version-prefixed art asset. Published identities are never reused or renamed;
art remains original, accessible and independent of commercial fantasy worlds.
The already-published 1.0.0 archives and tag stay immutable while its companion
is documented in the living release catalog.

**Source:** [The QuestKeeper Release Codex](../RELEASES.md)

**Revisit when:** The cast becomes difficult to distinguish at a glance or the
project adopts a different public release cadence.

### QK-019 — The demo tour guides without taking control

**Date:** 20 October 2026

**Status:** Active

**Decision:** The live-demo tour is a five-stop, non-modal guide whose progress
is validated and remembered only in the current browser. It may personalize
copy from the first-visit Player/GM preference, but the visitor chooses the
campaign, grants spoiler consent normally and can pause, deviate or restart at
any time.

**Why:** A useful tour should shorten the path to understanding without
replacing exploration, hiding the real interface or implying permissions that
do not exist. Remembered progress prevents an interrupted introduction from
becoming repeated friction.

**Consequences:** Tour steps use stable product destinations rather than brittle
element spotlights. Route deviations offer recovery instead of forced
navigation. PWA and offline work must preserve the versioned state and handle
unavailable stops honestly; future navigation remains usable without completing
the tour.

**Source:** [Guided live-demo tour](GUIDED-DEMO-TOUR.md)

**Revisit when:** Moderated first-visit sessions show that the five stops do not
help at least four of five visitors explain and navigate the Companion within
two minutes.

### QK-020 — Close the day before moving the calendar

**Date:** 20 October 2026

**Status:** Superseded by
[QK-068](#qk-068--daily-delivery-balances-planned-progress-feedback-and-reflection)

**Decision:** The two dated items in the 60-day plan define the scheduled scope
for that day. A third work block is normally a closeout review that tests the
combined journey, corrects gaps, connects durable decisions and updates future
task assumptions. Work assigned to a later date moves forward only through an
explicit re-plan recorded in the roadmap.

**Why:** Fast implementation can make adjacent features look complete in
isolation while leaving contradictory labels, stale state, missing focus or
outdated documentation between them. Pulling later work forward hides those
integration costs and makes the calendar unreliable.

**Consequences:** Daily reviews use the reusable closeout template, may produce
a focused refinement commit and must record downstream impact. Spare capacity
is spent strengthening today's outcome before tomorrow's scope is opened.

**Source:** [Daily closeout template](templates/DAILY-CLOSEOUT.md) and
[Day 03 integration review](reviews/2026-10-20-day-03-closeout.md)

**Revisit when:** A weekly review deliberately adopts a different cadence and
updates both the 60-day plan and working agreement.

### QK-021 — Windows setup begins with choices, not prerequisites

**Date:** 20 October 2026

**Status:** Superseded by QK-022

**Decision:** Windows users begin with a bilingual graphical bootstrap that
works before Node.js exists. It can install the supported Node.js 24 release,
prepare locked dependencies and create separate Manager and Companion desktop
shortcuts. Every machine-changing option is visible before execution.

**Why:** Asking a Game Master to interpret missing-runtime errors and terminal
commands makes local ownership feel harder than a cloud account. The bootstrap
can remove that friction without hiding trust decisions.

**Consequences:** Node.js is downloaded only from `nodejs.org`, matched against
the official SHA-256 manifest and installed only after the user starts the
selected setup and accepts Windows elevation. AI models remain outside this
bootstrap. macOS and Linux keep their existing launchers until equivalent
native, verifiable flows are designed.

**Source:** [Installation Guide](INSTALLATION-GUIDE.md)

**Revisit when:** See QK-022.

### QK-022 — One verified setup path across desktop platforms

**Date:** 20 October 2026

**Status:** Active

**Decision:** Stable releases contain standalone graphical setup builds for
Windows x64, Linux x64, macOS Intel and macOS Apple Silicon. The same local,
bilingual browser UI prepares a private Node.js 24 runtime, locked dependencies
and optional Manager/Companion desktop launchers. Source scripts remain fallback
developer entries rather than the recommended player path.

**Why:** A Game Master should not have to install a programming runtime or learn
terminal commands before seeing the Manager. An application-owned runtime also
keeps version support consistent without making system-wide changes.

**Consequences:** Platform binaries are built as Node.js Single Executable
Applications on matching GitHub runners. Runtime archives come only from
`nodejs.org` and must pass the published SHA-256 check. The local setup server
binds to loopback and requires a random token. Unsigned first-release binaries
must disclose SmartScreen/Gatekeeper warnings; signing and notarization are a
future trust improvement. The explicit re-plan moves 1.1.0 forward but does not
move Day 04 PWA/offline work.

**Source:** [Installation Guide](INSTALLATION-GUIDE.md) and
[QuestKeeper 1.1.0 release notes](releases/v1.1.0.md)

**Revisit when:** Signing credentials are available, another desktop
architecture has demonstrated demand, or Node SEA leaves active development.

### QK-023 — Installation is progressive; offline availability is explicit

**Date:** 21 October 2026

**Status:** Active

**Decision:** QuestKeeper ships one hosting-path-independent web app manifest,
branded standard and maskable icons, and a production-only Angular service
worker. Its bilingual in-app Install action appears only after the browser
raises `beforeinstallprompt`; other browsers retain their native install or
home-screen path. This first delivery caches only the application shell and
brand assets, not campaign records.

**Why:** An unavailable install button erodes trust, while silently caching an
undefined subset of campaign content creates dangerous confidence before a
game night. Relative manifest scope lets the same shared implementation work at
the public root and production's `/DnD/` path.

**Consequences:** Normal browser reading remains the fallback. Development
builds do not register the service worker. The second Day 04 task must add a
visible, testable preparation state for recent characters and recaps rather
than broad background caching, and must not expose protected data that was
never deliberately unlocked.

**Source:** [PWA installation guide](PWA-INSTALLATION.md), GN-05 and acceptance
journey P-06.

**Revisit when:** Browser installation events change materially, native shells
replace the web install path, or offline journey evidence requires a different
scope.

### QK-024 — Offline readiness is a public-only, user-prepared snapshot

**Date:** 21 October 2026

**Status:** Active

**Decision:** Each campaign offers a visible offline pack that the participant
prepares and removes explicitly. It stores selected public character identity
and profile fields plus at most the three newest concise recaps in versioned
local browser storage. The service worker caches only the public campaign
directory, campaign metadata and public artwork needed to reopen that pack;
character and session source JSON remain outside its data cache.

**Why:** Static character files also contain protected sheets and secrets.
Caching them wholesale would violate the trust boundary even when the visible
page was public. A small rendered snapshot is easier to explain, inspect,
refresh and remove, and gives an honest answer to “what works at the table?”

**Consequences:** The offline library shows preparation time and exact counts,
works in every configured campaign language, and never claims an unprepared
page is available. Preparing again replaces only that campaign's pack. Browser
storage is a convenience copy rather than an archive. Future offline work must
extend the sanitized snapshot schema or introduce an equally reviewable
boundary; it may not broaden service-worker patterns to protected JSON.

**Source:** [Offline game-night guide](OFFLINE-GAME-NIGHT.md), GN-05 and
acceptance journey P-06.

**Revisit when:** User testing shows that three recaps are insufficient, a
secure encrypted vault is designed, or native storage provides a clearer
equivalent boundary.

### QK-025 — Issues record observed and released versions separately

**Date:** 21 October 2026

**Status:** Active

**Decision:** Every actionable issue records the released version in which the
feedback was observed with both a body field and a `reported-in:x.y.z` label.
The resolved version remains unset until a published artifact containing the
change passes its required compatibility checks and a release smoke test. Only
then is `resolved-in:x.y.z` applied and the issue closed.

**Why:** A merged commit is not necessarily available to players, and “reported
in” does not prove that a release introduced the behavior. Keeping observation,
implementation and verified distribution separate makes regressions and
release notes traceable without rewriting history.

**Consequences:** Bug and feature templates request the observed version;
parent/child dependencies remain linked when feedback needs several deliveries;
and issue bodies must exclude secrets, private campaign material and protected
rules text. Maintainers update the first containing version during the release
workflow rather than guessing a future target during triage.

**Source:** [Issue and release traceability](ISSUE-TRACKING.md)

**Revisit when:** GitHub provides an equally explicit native field for both
observed and first-released versions, or the project adopts a different public
release tracker.

### QK-026 — Ecosystem freshness is reviewed on a fixed evidence cadence

**Date:** 21 October 2026

**Status:** Active

**Decision:** Every weekly closeout records dependency, security, build-tool and
Node runtime health. The first weekly review of each month also compares the AI
provider/model landscape using official evidence and updates the provider
research matrix. Findings receive an explicit adopt, experiment, watch,
deprecate or no-action decision; nothing is upgraded or added merely because it
is newer.

**Why:** QuestKeeper packages a private runtime, local authoring services and
optional fast-changing AI integrations. Ad-hoc checks can miss security or
deprecation deadlines, while automatic novelty-driven updates can break
downloadable builds, change costs or weaken the user's privacy expectations.

**Consequences:** Weekly notes contain a repeatable runtime/dependency table and
the monthly review records capabilities, privacy, price shape, regional and
hardware constraints, licenses and deprecations. Material findings become
focused issues. Runtime changes are verified in downloadable artifacts; shared
provider work follows the dual-repository contract and never silently changes a
configured model or sends campaign data remotely.

**Source:** [Working Agreement](WORKING-AGREEMENT.md),
[weekly review template](templates/WEEKLY-REVIEW.md),
[monthly ecosystem review](templates/MONTHLY-ECOSYSTEM-REVIEW.md) and public
issue #15.

**Revisit when:** Dependency and provider monitoring is automated with equally
clear human decisions, the release cadence changes, or a supported runtime
enters end-of-life before the next scheduled review.

### QK-027 — The command palette indexes routes, not private content

**Date:** 22 October 2026

**Status:** Active

**Decision:** The persistent **Go to… / Vai a…** control is QuestKeeper's global
keyboard-first navigation palette. It exposes current-campaign destinations,
campaign switching and global product areas; supports `Ctrl/Command+K`, arrow,
boundary, Enter, Escape and trapped-Tab navigation; restores focus on close;
and sends focus to the main landmark after navigation. It indexes stable routes
and bilingual navigation keywords only.

**Why:** A route palette shortens in-play retrieval without pretending to be
full-text search or reading protected campaign records. A single predictable
interaction also scales better than adding more permanent controls to the
responsive command bar.

**Consequences:** Route guards and spoiler consent remain authoritative. The
palette may label the current route and production-only destinations, but it
must not expose protected sheets, GM notes or campaign canon in the public
template. Day 05's recent/favourite work extends the palette as explicit local
actions; later content search requires a separate visibility-aware index.

**Source:** [Global command palette](GLOBAL-COMMAND-PALETTE.md), GN-03, GN-05
and acceptance journey P-04.

**Revisit when:** Full-text search ships, route volume makes grouping
insufficient, or user testing shows that keyboard and touch discovery need
different entry points.

### QK-028 — Operational state comes from one verified readiness model

**Date:** 22 October 2026

**Status:** Active

**Decision:** Setup, launchers and Manager controls must describe the same
observed operational state: configured, detected, starting, ready, conflicting,
failed or safely falling back. A process spawn, saved preference or existing
file is not by itself proof that a capability is ready.

**Why:** Field feedback exposed the same failure family in several forms: an
installed Node.js runtime was ignored, Companion controls disagreed about
whether the site could open, palette selection appeared inert until a reload,
and valid partial translations were treated as invalid finished translations.
Each bug came from presenting an inferred state instead of the user-relevant
state and transition.

**Consequences:** Runtime selection validates the exact executable, version,
architecture and npm; local services use active readiness probes and actionable
port-conflict states; visual settings pair preview with an explicit application
boundary; translation health distinguishes missing required source content from
an intentionally unfinished secondary-language draft. Future health dashboards
reuse these contracts instead of implementing new boolean checks.

**Source:** Public issues #4, #5, #6 and #10; the 22 October field-feedback
constraints in the [60-day plan](ROADMAP-60-DAYS.md).

**Revisit when:** A persistent background service can provide a typed health
protocol shared across setup, Manager, Companion and Session Scribe, or user
testing shows that the state vocabulary is still ambiguous.

### QK-029 — Reading memory stores navigation metadata, never campaign content

**Date:** 23 October 2026

**Status:** Active

**Decision:** Recent pages, favourites and continue-reading state are stored
locally per campaign as a bounded list of normalized URLs, visible page titles
and visit timestamps. Campaign landing pages do not replace the last readable
destination. The same state powers the campaign home and command palette.

**Why:** Players need a quick return path, but copying rendered prose or private
records into another browser store would create a hidden content cache with an
unclear spoiler and security boundary.

**Consequences:** Reading memory remains device-local, capped at twelve recent
and twelve favourite pages per product store, and never inspects protected
fields, page text or passwords. Route guards remain authoritative. A future
account or contribution system must migrate this metadata explicitly rather
than silently synchronizing browser history.

**Source:** [Global command palette](GLOBAL-COMMAND-PALETTE.md), roadmap Day 05
and acceptance journeys P-04/P-06.

**Revisit when:** Cross-device profiles ship, route identities change during a
schema migration, or user testing requires an explicit history-disable option.

### QK-030 — Route focus and modal focus belong to the shared shell

**Date:** 23 October 2026

**Status:** Active

**Decision:** Every in-app navigation announces its destination and moves focus
to the new routed heading after the initial load. Every modal contains Tab focus,
supports Escape and restores its launcher. These behaviors use shared shell and
focus utilities rather than per-page workarounds.

**Why:** A visually successful route change can leave keyboard and screen-reader
users operating controls from the previous page. Independently implemented
overlays also drift in Escape, Tab and restoration behavior.

**Consequences:** Routed pages keep one meaningful `h1`; persistent navigation
must not introduce another. New dialogs use the shared focus helper. Visual
focus must survive campaign palettes, increased contrast and forced colours.

**Source:** [Accessibility contract](ACCESSIBILITY.md), roadmap Day 06 and all
published player/GM acceptance journeys.

**Revisit when:** Native mobile shells define an equivalent navigation-focus
API or automated browser accessibility checks can replace part of the static
guard without reducing coverage.

### QK-031 — Performance limits are executable product contracts

**Date:** 23 October 2026

**Status:** Active

**Decision:** Initial HTML, JavaScript and CSS, request count, deferred chunks,
optimized images and font loading each have repository-specific ceilings that
are measured after a production build.

**Why:** A feature can appear correct while quietly making every session slower,
especially on game-night Wi-Fi and mobile devices. Review-only guidance cannot
prevent gradual regressions.

**Consequences:** Every image declares loading and decoding intent, only the hero
receives high fetch priority, and fonts cannot block first text. Budget increases
require measured evidence and a recorded decision; the public and production
ceilings may differ while their policy and verifier remain equivalent.

**Source:** [Performance budgets](PERFORMANCE-BUDGETS.md), roadmap Day 06 and the
mobile/offline acceptance journeys.

**Revisit when:** Real-user measurements justify a tighter ceiling, a self-hosted
font package replaces the current provider, or native shells need separate
budgets.

### QK-032 — Node.js 26 is the single supported runtime line

**Date:** 23 October 2026

**Status:** Active

**Decision:** QuestKeeper development, CI, native setup construction, private
runtime downloads and compatible system-runtime selection all require Node.js 26. QuestKeeper 1.1.3 may be branded LTS independently, but documentation must
describe Node.js 26 as Current until its scheduled upstream LTS transition on
28 October 2026.

**Why:** One major across every execution path removes misleading detection and
build differences. Moving before the upstream transition lets the release be
validated against the exact runtime it will carry, without making a false LTS
claim.

**Consequences:** `package.json`, `.nvmrc`, Actions, source launchers, the setup
wizard and native builders enforce major 26. Historical release notes remain
unchanged. Weekly ecosystem reviews verify the newest 26.x patch and reassess
the baseline only through a recorded decision.

**Source:** [Node.js 26 runtime contract](NODE-26-RUNTIME.md), official Node.js
release schedule and QuestKeeper 1.1.3 release gate.

**Revisit when:** Node.js 26 nears maintenance or end-of-life, a supported
dependency changes its runtime floor, or a newer even-numbered LTS is proven in
all native packages.

### QK-033 — Voice capture must be monitored, recoverable, and visible

**Date:** 24 October 2026

**Status:** Active

**Decision:** An active Session Scribe entry is not proof that audio is still
being captured. Every running voice session must continuously verify both the
Discord connection and Pycord recording state, attempt bounded automatic
reconnection into the same transcript, mark interruptions and recoveries in
that file, and privately notify the operator when capture stops or resumes.

**Why:** A Discord voice handshake can terminate while the bot process and its
in-memory session remain alive. Treating the session dictionary as health
silently lost roughly twenty minutes of a real game session.

**Consequences:** `/stato` reports the real capture state and recovery count;
`/ferma` also closes local workers when no voice client remains; recovery gets a
fresh audio sink but preserves the existing buffer, participant names and file.
Tests must distinguish connected, recording, wrong-channel and disconnected
states without using the network.

**Source:** Production incident logs from the 23 October 2026 session and the
[Discord Scribe guide](../discord-transcriber/README.md).

**Revisit when:** Pycord exposes a supported recording-disconnect callback with
stronger guarantees, or field evidence shows that connection/recording checks
cannot detect a class of silent audio loss.

### QK-034 — Campaign briefs derive from public evidence

**Date:** 24 October 2026

**Status:** Active

**Decision:** The game-night brief in the campaign chronicle is a derived
reading path, not a second campaign state. Each item must be built from public
campaign, session, map or character fields and link back to the record that
supports it. Protected notes, inferred secrets and unpublished drafts are never
eligible inputs.

**Why:** A player needs a fast answer to what changed, where the party is, which
personal thread matters and what remains unresolved. Duplicating those answers
would let the homepage drift away from the campaign chronicle and could expose
information that the player-facing source deliberately hides.

**Consequences:** New brief items require an evidence route and a public-data
test. Empty campaigns retain their honest pre-session state. Future automation
may suggest or rank public evidence, but cannot silently publish a new truth or
read protected character fields.

**Source:** [Game-night campaign brief](GAME-NIGHT-BRIEF.md) and
[Lantern Road demo journey](LANTERN-ROAD-DEMO.md).

**Revisit when:** A versioned campaign-state model can prove authorship,
visibility and reconciliation without duplicating or weakening the chronicle.

### QK-035 — Campaign home is a cover, not a dashboard

**Date:** 24 October 2026

**Status:** Active

**Decision:** Campaign home contains only campaign identity, one optional party
voice and a compact pulse whose four metrics link to adventurers, NPCs,
sessions and places. Story preparation belongs in the campaign chronicle;
personal reading memory belongs in the global command palette; persistent
navigation is not repeated as a card grid.

**Why:** Stacking recap, reading history, player shortcuts and route cards below
the cover made the entry point slower to scan and obscured the four destinations
players actually need. Each capability remains useful, but not at the same
level of the information hierarchy.

**Consequences:** New homepage sections require evidence that they represent
campaign identity or a primary destination. Counts are real links with visible
keyboard focus. Briefs, favourites, recent pages and utilities must live in the
focused surface that owns them instead of being duplicated on home.

**Source:** User review of the Day 07 campaign home and
[Game-night campaign brief](GAME-NIGHT-BRIEF.md).

**Revisit when:** User research shows that a missing primary destination cannot
be reached quickly through the pulse, persistent navigation or command palette.

### QK-036 — Table memories are not campaign canon

**Date:** 24 October 2026

**Status:** Active

**Decision:** Memorable out-of-character jokes and comments live in the
dedicated Around the Table page through optional `Session.tableMoments` data.
They remain visibly separate from key events, character dialogue, story prose
and cumulative recaps. Only words actually said and approved for publication
may appear as quotations.

**Why:** A campaign is also remembered through the people playing it, but
placing table talk inside the chronicle would create false canon and could
publish a real person's words without the intended context or consent.

**Consequences:** Every table moment carries a stable ID, a public speaker name,
bilingual quotation and optional context. AI may identify candidates for human
review but cannot fabricate, silently rewrite or auto-publish quotations. An
empty collection is an honest supported state.

**Source:** User experience review and [Around the Table memories](TABLE-MOMENTS.md).

**Revisit when:** The Manager gains a review workflow that can preserve an
original transcript excerpt, explicit approval and translated presentation as
separate provenance fields.

### QK-037 — Character notebooks are optional, personal artifacts

**Date:** 25 October 2026

**Status:** Active

**Decision:** Any player character may optionally own a password-gated
illustrated notebook. All notebooks share one reader and one data contract, but
each character owns separate covers, pages, reflections and art directives.
Campaign Manager supports equivalent manual and AI-assisted authoring paths.
AI planning and rendering remain separate selectable roles and return an
editable draft rather than publishing automatically.

**Why:** The first production notebook proved that an in-world artifact can
preserve a character's subjective memory better than an objective chronicle. Making the
capability reusable avoids a one-character component, while keeping it opt-in
prevents every profile from acquiring an artifact that does not fit its owner.

**Consequences:** Covers use 2:3 portrait assets, interior images are complete
3:2 spreads, and every automatic draft needs character-specific style
directives. The planner receives public character context only unless the Game
Master deliberately types additional facts into the brief. Manual editing,
remote-consent checks, review and explicit save remain available at every step.

**Source:** [Campaign content guide](CONTENT-GUIDE.md#characters),
[Manager guide](MANAGER-GUIDE.md#optional-character-notebooks) and
[design guide](DESIGN-AND-ART-GUIDE.md#personal-journals-and-notebooks).

**Revisit when:** Multiple volumes, collaborative journals or per-page access
rules become a demonstrated player need.

### QK-038 — Character profiles are derived story maps

**Date:** 25 October 2026

**Status:** Active

**Decision:** A player-character profile opens with a compact at-a-glance identity,
then progresses through personal chapters, a horizontal relationship carousel and
a known-story section immediately before the diary. The view derives its copy and
links from existing public profile, relationship, lore, notebook, quote and diary
records instead of storing a second summary model.

**Why:** The former accordion stack exposed every field but did not answer the
player's first questions, but presenting all three answers in one large opening
surface displaced the familiar summary and repeated later sections. Progressive
disclosure keeps identity immediate while placing bonds and memories beside the
artifacts that give them context.

**Consequences:** Relationship previews include both party and NPC connections in
one scrollable rail; known history links back to its supporting artifacts; missing
content receives an honest empty state. Protected profiles, sheets and GM notes
are forbidden inputs. The Day 08 quick-facts task may add compact facts but cannot
replace the opening identity summary with a statistics dashboard.

**Source:** [Character story profiles](CHARACTER-STORY-PROFILES.md).

**Revisit when:** Player testing shows that a different first question is more
important, or versioned memory data can improve the overview without creating a
competing source of truth.

### QK-039 — Relationships separate bond type, feelings and party knowledge

**Date:** 25 October 2026

**Status:** Active

**Decision:** Every relationship has one canonical bond type, while each
participant may hold any number of directional feelings with its own strength
and evidence-based reason. NPC-to-party and NPC-to-NPC relationships may appear
only as the party's current reading, labelled as observed, reported or inferred
and accompanied by the event evidence that supports it.

**Why:** A single label such as friendship or distrust describes the social
shape of a bond but cannot express mixed or asymmetric emotions. NPC networks
also become accidental Game Master spoilers when deductions are presented as
omniscient facts.

**Consequences:** Character profiles use a closable card carousel; relationship
details show one perspective card per participant and every recorded feeling.
AI-assisted note processing may propose PC-PC, PC-NPC and NPC-NPC links, but it
must preserve uncertainty, cite visible evidence and never expose private canon.
Missing feelings or uncertain links remain missing instead of being invented.

**Source:** [Character story profiles](CHARACTER-STORY-PROFILES.md) and
[campaign content guide](CONTENT-GUIDE.md#relationships).

**Revisit when:** The product gains explicit Game Master-only relationship
layers or players need to compare how the perceived relationship changed over
time.

### QK-040 — Story highlights are authored, subjective and evidence-linked

**Date:** 25 October 2026

**Status:** Active

**Decision:** Character profiles may add optional quick facts, signature items
and favourite moments. These are public authored records with stable IDs;
favourite moments always cite a typed public story source, while signature items
remain distinct from mechanical inventory.

**Why:** Small personal details make profiles worth revisiting, but deriving them
from statistics, equipment or dramatic events would turn interpretation into
false canon and repeat information already owned elsewhere.

**Consequences:** Quick facts remain inside the compact opening; items and moments
share one closable section. Manager and assisted import use the same editable
contract, and AI cannot infer preference or story significance. Day 12 equipment
storytelling and Day 17 party memories must extend these IDs and evidence links
rather than introduce competing fields.

**Source:** [Character story highlights](CHARACTER-STORY-HIGHLIGHTS.md).

**Revisit when:** Players need private favourites, per-player disagreement or a
campaign-wide memory curation workflow.

### QK-041 — NPC dossiers derive the party's perceived relationship context

**Date:** 25 October 2026

**Status:** Active

**Decision:** Every public NPC dossier derives its relationship cards from the
canonical party/NPC relationship collections. It shows both recorded
perspectives together, labels NPC feelings as the party's current reading and
displays certainty plus evidence for NPC-to-NPC links. It never stores a second
NPC-local relationship summary.

**Why:** Requiring readers to leave an NPC dossier and reconstruct its edges
from a full graph hides useful context. Copying that context into the NPC would
solve discoverability by creating conflicting sources and could expose private
Game Master truth as fact.

**Consequences:** Unresolved or unpublished participants are skipped completely;
an NPC without public links has an honest empty state. Cards link to the other
public profile, the complete relationship record and the NPC network. Manager
and AI workflows continue to edit canonical relationship records only.

**Source:** [Issue #39](https://github.com/mtamagno/questkeeper-rpg-campaign-manager/issues/39),
[character story profiles](CHARACTER-STORY-PROFILES.md) and
[campaign content guide](CONTENT-GUIDE.md#relationships).

**Revisit when:** A Game Master-only relationship layer is introduced or player
testing shows that two perspectives need progressive disclosure on very dense
NPC networks.

### QK-042 — My Character is an explicit device-local identity shortcut

**Date:** 26 October 2026

**Status:** Active

**Decision:** A player explicitly chooses one public character per campaign and
device. QuestKeeper stores only campaign/entity IDs and exposes one-action
profile links in the Companion and Campaign Manager. It never infers ownership
from a name, image, recent visit or protected data.

**Why:** Returning players need a stable answer to “where is my character?” but
QuestKeeper has no account system and must not convert navigation history into
identity or copy private-sheet content into preference storage.

**Consequences:** Missing selections lead to the party chooser; invalid IDs are
ignored; changing or clearing the choice is visible. Day 09 reading-position
memory may key safe anchors by the selected public ID but must remain a separate
preference and preserve the same content boundary.

**Source:** [My Character quick return](MY-CHARACTER.md) and acceptance journey
P-03 in [Game Night acceptance journeys](GAME-NIGHT-ACCEPTANCE-JOURNEYS.md).

**Revisit when:** QuestKeeper gains user accounts, shared player packages or
device synchronization with an explicit identity and privacy model.

### QK-043 — Node owns npm process launches; shell shims do not

**Date:** 26 October 2026

**Status:** Active

**Decision:** Campaign Manager resolves the active runtime's `npm-cli.js` and
executes it with that exact Node binary and an argument array. It never spawns
`npm.cmd` directly and never enables `shell: true`. This contract covers setup,
preview, builds and direct publishing.

**Why:** Windows command shims can fail with `spawn EINVAL`, especially in
packaged/private runtimes and paths containing spaces. Shell parsing would hide
the immediate defect while introducing quoting and injection risks.

**Consequences:** System and private runtime layouts share one resolver;
unsupported runtimes fail before launch with an actionable setup message.
Spawn diagnostics may expose the runtime and safe internal command but never
environment values or secrets. Duplicate preview requests reuse one job and
shutdown owns the full process tree.

**Source:** [Issue #19](https://github.com/mtamagno/questkeeper-rpg-campaign-manager/issues/19)
and [Campaign Manager guide](MANAGER-GUIDE.md#local-runtime-and-preview-reliability).

**Revisit when:** Node exposes a stable cross-platform package-manager launch
API or QuestKeeper replaces npm for distributed runtime jobs.

### QK-044 — Optional AI setup is a remembered choice, not a navigation gate

**Date:** 26 October 2026

**Status:** Active

**Decision:** QuestKeeper persists an explicit AI setup state: unseen,
deferred, manual, draft or complete. Only the first explicit application entry
may open the choice screen automatically. Background state refreshes never
change the active workspace.

**Why:** A single `setupComplete` boolean made optional AI behave like a
mandatory prerequisite and redirected Game Masters after unrelated saves.

**Consequences:** Manual authoring is permanently usable without provider
configuration; partial provider work can be saved as a draft; navigation shows
non-blocking status and errors; reset reopens the choice without erasing stored
provider details or secrets.

**Source:** [Issue #20](https://github.com/mtamagno/questkeeper-rpg-campaign-manager/issues/20)
and [Campaign Manager guide](MANAGER-GUIDE.md#optional-ai-setup).

**Revisit when:** QuestKeeper adds accounts or a cross-device preference model.

### QK-045 — Protected reading memory stores coordinates, never content

**Date:** 26 October 2026

**Status:** Active

**Decision:** Character reading memory is a separate device-local preference
containing only campaign ID, character ID, an allow-listed sheet anchor, an
optional notebook slide index and a timestamp. Restoration happens only after
the ordinary protected component has been unlocked.

**Why:** Players should return to the page they were reading without turning
navigation history into a copy of protected notes or an authentication bypass.

**Consequences:** Accordions may reopen to reveal the normal lock screen, but
QuestKeeper never persists passwords, unlock state, titles, prose or images.
Malformed anchors are discarded and page indices are clamped to current data.
This preference remains independent from My Character and general journey
history.

**Source:** [Character reading position](CHARACTER-READING-POSITION.md).

**Revisit when:** Account-backed synchronization introduces an explicit threat
model and encrypted storage contract for private campaign data.

### QK-046 — Human campaign choices own technical identity

**Date:** 26 October 2026

**Status:** Active

**Decision:** New campaign IDs are generated once from the default-language
name and receive a numeric collision suffix when needed. The normal editor
hides the ID; Advanced mode may override it only before first save and may
inspect the stable value later. Known ruleset profiles own their display
edition, while free text remains available only to Generic/custom systems.

**Why:** Campaign setup should ask for table meaning, not storage formatting or
the same game system twice.

**Consequences:** Create and import share the store normalizer; existing IDs
never follow later name edits; Unicode-only names use a deterministic hashed
fallback; legacy edition-only data is inferred at read time without rewriting
source files. Custom systems retain their edition label.

**Source:** [Issue #22](https://github.com/mtamagno/questkeeper-rpg-campaign-manager/issues/22).

**Revisit when:** Campaign identity moves to a database-backed account model or
ruleset profiles gain explicit user-selectable editions.

### QK-047 — Lightbox semantics follow the selected asset lifecycle

**Date:** 26 October 2026

**Status:** Active

**Decision:** Each lightbox selection owns a monotonically numbered request.
QuestKeeper clears the prior bitmap before presenting new caption semantics,
announces loading politely, and accepts load/error events only from the current
request.

**Why:** Source changes alone allow slow or failed media to leave old pixels
under a new caption and position, especially during rapid keyboard navigation.

**Consequences:** Cached images still reveal through their load event; slow
images show a skeleton; failures expose retry and adjacent navigation; stale
events cannot overwrite current state. Gallery and notebook consumers share
the same component and contract.

**Source:** [Issue #33](https://github.com/mtamagno/questkeeper-rpg-campaign-manager/issues/33)
and [Lightbox image lifecycle](LIGHTBOX-LIFECYCLE.md).

**Revisit when:** The application adopts a centralized media loader with
cancelable requests and decoded-image caching.

### QK-048 — Level comparison preserves row correspondence

**Date:** 26 October 2026

**Status:** Active

**Decision:** Historical character sheets compare two independently selected,
immutable level snapshots in one row-aligned table. Narrow screens preserve the
same two value columns through a labelled horizontal reading region while the
level selectors stack above it.

**Why:** Replacing the whole sheet makes exact historical values hard to scan,
while stacking complete snapshots separates related fields and obscures which
values belong together.

**Consequences:** This first layer stays neutral and factual; Day 10's second
task owns gained, lost and changed emphasis. Characters need two unique level
snapshots before comparison appears, and duplicate levels fail validation.

**Source:** [Side-by-side level history](LEVEL-HISTORY-COMPARISON.md).

**Revisit when:** A future ruleset requires non-tabular values that cannot keep
meaningful row correspondence.

### QK-049 — User data outlives the application

**Date:** 26 October 2026

**Status:** Active

**Decision:** Installed releases store campaigns, original media, transcripts,
settings, secrets and backups in a per-user data contract. Portable mode keeps
the same separation under `.questkeeper/user-data/`; source checkouts retain a
legacy mode. A single resolver owns these paths, and builds consume a validated,
replaceable mirror.

**Why:** Updating the application or its private Node runtime must not risk the
only copy of a table's history. The same contract must remain testable across
Windows, macOS and Linux without making Git a prerequisite.

**Consequences:** The 1.1.4 migration copies, validates and atomically adopts
the new campaign root while preserving the original. Export remains a portable
content operation; full backup preserves media as well. UI and documentation
must distinguish protected data from replaceable application files.

**Source:** [Issue #24](https://github.com/mtamagno/questkeeper-rpg-campaign-manager/issues/24)
and [Data lifecycle](DATA-LIFECYCLE.md).

**Revisit when:** Account synchronization or encrypted operating-system vaults
change the ownership and recovery model.

### QK-050 — Storage safety is visible and actionable

**Date:** 26 October 2026

**Status:** Active

**Decision:** Campaign Manager exposes the resolved storage roots, active Node
runtime, safe folder access, complete local backup and all-campaign export in a
single recovery panel. Successful setup reports what remains running and then
stops its own loopback process automatically.

**Why:** Separation on disk is not sufficient when a GM cannot tell what an
update may replace or where recovery copies live. Hidden setup processes also
undermine trust and interfere with later launches.

**Consequences:** Diagnostic responses include paths and runtime identity but
never secret values. Backups include media; JSON export deliberately does not.
Browsers that refuse scripted tab closure keep a bilingual, safe-to-close final
screen after the local setup service has ended.

**Source:** [Issue #25](https://github.com/mtamagno/questkeeper-rpg-campaign-manager/issues/25)
and [Data lifecycle](DATA-LIFECYCLE.md).

**Revisit when:** Native installers gain an operating-system window lifecycle
or cloud backup changes the recovery surface.

### QK-051 — Character evolution is derived and explicit

**Date:** 27 October 2026

**Status:** Active

**Decision:** QuestKeeper derives level evolution from two immutable character
sheet snapshots. Numeric changes expose direction and signed delta; spells,
features, skills and equipment expose their actual gained and lost entries.
Every state has a textual label, not colour alone.

**Why:** Comparing only totals hides replacements, while storing a second set
of hand-authored diff data can drift from the historical sheets. Players need
to understand both mechanical growth and meaningful losses at a glance.

**Consequences:** Entry comparison ignores surrounding whitespace and casing,
deduplicates repeated values, and keeps equal-count replacements visible.
Campaigns with one truthful snapshot keep the existing empty state. Future
manual and AI imports must preserve full collections rather than generating
opaque summaries.

**Source:** [Side-by-side level history](LEVEL-HISTORY-COMPARISON.md).

**Revisit when:** A supported ruleset needs structured resources whose identity
cannot be represented safely by normalized display names.

### QK-052 — Local cross-navigation requires an ephemeral handshake

**Date:** 27 October 2026

**Status:** Active

**Decision:** Campaign Manager opens a local Companion with a one-use,
60-second loopback handshake. Only that verified session may expose “Open
Manager”; hosted Companions never show the control. Manager, Companion and all
local services have separate, explicit stop scopes.

**Why:** A convenient two-way link must not advertise or trust an arbitrary
local management endpoint, and closing one window must not silently kill a
different service.

**Consequences:** Cross-links preserve the campaign ID, process trees are
stopped rather than only parent shells, and shutdown confirmations name exactly
what remains running.

**Source:** [Issue #28](https://github.com/mtamagno/questkeeper-rpg-campaign-manager/issues/28).

**Revisit when:** Manager and Companion share a signed native-app transport.

### QK-053 — Campaign selection and Campaign Library navigation are distinct

**Date:** 27 October 2026

**Status:** Active

**Decision:** Campaign Manager starts on a neutral, persistent Campaign Library.
Returning Home clears the workspace mode without deleting the last selected
campaign, and search state is shared with the sidebar.

**Why:** Automatically opening the first campaign hides the collection model and
traps multi-campaign users inside an arbitrary workspace.

**Consequences:** Campaign cards own open, edit and backup actions; empty,
filtered, coverless and multi-campaign states use the same home surface.

**Source:** [Issue #29](https://github.com/mtamagno/questkeeper-rpg-campaign-manager/issues/29).

**Revisit when:** Accounts or shared libraries introduce remote collection
states.

### QK-054 — Ruleset storage identity and public display identity are separate

**Date:** 27 October 2026

**Status:** Active

**Decision:** Internal ruleset IDs continue to drive terminology, while one
canonical display resolver supplies localized system and edition names to the
Manager and Companion. Generic systems show the author's label; unknown data
falls back to Custom RPG rather than D&D.

**Why:** Storage keys are stable implementation details, not meaningful public
labels, and a false D&D default misrepresents imported or legacy campaigns.

**Consequences:** Existing campaign files are not rewritten. Selector cards,
campaign Home and Manager views expose the same readable identity and wrap long
custom labels safely.

**Source:** [Issue #30](https://github.com/mtamagno/questkeeper-rpg-campaign-manager/issues/30).

**Revisit when:** Ruleset plugins own their own localized product metadata.

### QK-055 — Wide shells expand while reading measures stay bounded

**Date:** 27 October 2026

**Status:** Active

**Decision:** Manager and Companion use centered route shells up to 1920 pixels,
adaptive card grids and balanced ultrawide gutters. Prose, forms and dialogs
retain narrower task-specific limits.

**Why:** Fixed desktop shells waste large monitors, while stretching every
component makes reading and editing worse.

**Consequences:** The release matrix includes 1366, 1920, 2560 and 3440 pixel
desktop widths; new full-page views inherit the centered shell and choose an
explicit readable inner width.

**Source:** [Issue #34](https://github.com/mtamagno/questkeeper-rpg-campaign-manager/issues/34)
and [wide-layout regression matrix](qa/WIDE-LAYOUT-MATRIX.md).

**Revisit when:** Container queries replace the current page-level breakpoint
contract.

### QK-056 — User preferences have one home and an explicit scope

**Date:** 27 October 2026

**Status:** Active

**Decision:** Companion user preferences are edited from one User Settings
destination. Every preference declares whether it is global to the device or
scoped to one campaign. Navigation shortcuts may reflect a preference, but do
not become a second editing surface.

**Why:** Audio and My Character controls had accumulated in unrelated sidebar
and party surfaces. A durable home makes new preferences predictable without
turning primary navigation into a settings drawer.

**Consequences:** Audio is a global setting; My Character is stored separately
for each campaign. The sidebar contains one Settings entry, the party page only
identifies the current character, and an unset quick-return action opens the
relevant settings section. Future preferences must define scope, persistence,
privacy, defaults and migration before adding UI. Manager administration and
campaign authoring remain separate from player-owned Companion preferences.

**Source:** [User Settings contract](USER-SETTINGS.md) and
`scripts/verify-user-settings.cjs`.

**Revisit when:** Accounts, cloud sync or native apps introduce preferences
that must move safely between devices.

### QK-057 — Character rules libraries are derived, not duplicated

**Date:** 27 October 2026

**Status:** Active

**Decision:** Each character's searchable spell and ability library is a
projection over the selected sheet snapshot and the existing local Compendium.
The sheet decides membership; an exact catalog match may enrich and link a
spell, while an unresolved name remains an honest sheet record.

**Why:** A second character-specific rules model would drift from level history,
obscure provenance and create a route for protected text to enter the public
template.

**Consequences:** Search and filters never mutate campaign data. Public builds
remain useful with an empty redistributable catalog. Prepared/favourite state,
notes, references and future custom packages must extend this projection and
preserve visible source ownership.

**Source:** [Character rule library contract](CHARACTER-RULE-LIBRARY.md) and
`scripts/verify-character-rule-library.cjs`.

**Revisit when:** A namespaced custom-compendium platform can resolve abilities
as well as spells without weakening the sheet-owned membership boundary.

### QK-058 — Compendium identity and permission travel with packages

**Date:** 28 October 2026

**Status:** Active

**Decision:** Compendium entries resolve through `namespace:type:id`. Every
package declares version, owner/source, ruleset/edition, locales, visibility
and explicit license/redistribution metadata. Local content is private by
default and may replace another entry only through an explicit qualified
`overrideOf` reference.

**Why:** Bundled open material and table-owned notes need the same search and
reference mechanics without allowing load order, an absent license or a
coincidental ID to imply ownership, publication permission or precedence.

**Consequences:** Ordinary exports omit private and non-redistributable
packages. Publication uses an allow-list and fails closed. Existing sheet data
continues to own character membership; packages enrich references rather than
rewrite sheets. Baseline research and local authoring extend this contract.

**Source:** [Issue #35](https://github.com/mtamagno/questkeeper-rpg-campaign-manager/issues/35)
and [package contract](COMPENDIUM-PACKAGES.md).

**Revisit when:** A signed package registry or remote marketplace requires
stronger authenticity and trust metadata.

### QK-059 — Redistributable sources are pinned and fail closed

**Date:** 28 October 2026

**Status:** Active

**Decision:** QuestKeeper bundles a rules reference only when its exact upstream
version, official source URL, license, permitted transformations, review date and
update policy are recorded in the source matrix. Importers reject unapproved or
changed sources instead of silently falling back to a similar edition.

**Why:** A familiar game name or an open-license family does not prove that a
specific document, translation or edition is redistributable. Version drift can
also change both rules and attribution requirements without changing a friendly
product label.

**Consequences:** The initial baseline is pinned to the officially published SRD
5.2.1 under CC BY 4.0. Commercial rulebooks are excluded. ORC candidates remain
research-only until the exact product notice and Reserved Material boundaries
are reviewed. Every published entry keeps a visible citation and attribution.

**Source:** [Issue #36](https://github.com/mtamagno/questkeeper-rpg-campaign-manager/issues/36)
and [source matrix](COMPENDIUM-SOURCE-MATRIX.md).

**Revisit when:** An upstream version changes, an official localization is added,
or a newly reviewed source has a complete redistribution and attribution chain.

### QK-060 — Local compendia remain user-owned and private by default

**Date:** 28 October 2026

**Status:** Active

**Decision:** User-authored compendium packages live in protected data outside
the replaceable application tree. They are private by default, keep stable
qualified IDs and enter or leave QuestKeeper only through a validation preview
with explicit conflict, reference and overwrite decisions.

**Why:** Foundry-like extensibility is useful only if an application update
cannot erase table material and a convenient export cannot accidentally publish
content whose license was never reviewed.

**Consequences:** Sharing exports exclude local packages. Recovery backups may
include them but carry a private-data warning. A local namespace cannot reuse a
bundled namespace. Manual authoring works without AI; any future extraction is a
review-only draft and cannot infer redistribution rights.

**Source:** [Issue #37](https://github.com/mtamagno/questkeeper-rpg-campaign-manager/issues/37)
and [local compendium contract](LOCAL-COMPENDIA.md).

**Revisit when:** Accounts, package signing or remote registries require an
explicit trust and synchronization model for user-owned packages.

### QK-061 — Pronouns are explicit presentation data

**Date:** 28 October 2026

**Status:** Active

**Decision:** Characters may store optional localized pronouns independently
from the existing sex/gender value. Ruleset profiles own the label and
visibility of both fields, while imports copy pronouns only from an explicit
source statement.

**Why:** A portrait, name, voice or sex/gender value does not establish how a
person wants to be addressed. Combining the fields also prevents rulesets from
keeping their own sheet terminology.

**Consequences:** Blank pronouns create no Companion or PDF placeholder. The
Manager preserves hidden legacy fields, custom rulesets may rename or hide each
presentation field, and AI review prompts prohibit inference. Existing
campaigns require no migration.

**Source:** [Issue #26](https://github.com/mtamagno/questkeeper-rpg-campaign-manager/issues/26).

**Revisit when:** A campaign requires structured grammatical agreement beyond
a localized free-text form of address.

### QK-XXX — Short decision title

**Date:** YYYY-MM-DD

**Status:** Active

**Decision:** What the project will do.

**Why:** Evidence and trade-off behind the choice.

**Consequences:** Tasks, behavior, constraints and future work affected.

**Source:** Link to the authoritative artifact, issue or pull request.

**Revisit when:** Concrete evidence or date that should trigger reconsideration.

### QK-063 — Entity translation is a recoverable reviewed batch

**Date:** 2026-10-28

**Status:** Active

**Source:** [Issue #27](https://github.com/mtamagno/questkeeper-rpg-campaign-manager/issues/27)

**Decision:** Entity localization is planned from stable entity/field keys,
saved outside campaign content, explicitly reviewed, and applied as one guarded
batch. Missing/stale fields are the default scope. Existing target prose needs
overwrite consent; changed source prose invalidates its draft. Remote engines
receive only checked fields after provider/model-specific consent.

**Why:** A long multilingual campaign needs resumable work without silently
overwriting prose, translating identities or exposing unrelated private canon.

### QK-064 — Personal rule annotations have one private editor

**Date:** 2026-10-28

**Status:** Active

**Decision:** Prepared and favourite state, usage notes and personal rule
references are edited only in User Settings. The character library displays
and filters that state without becoming a second settings surface. Preferences
use stable campaign, character and rule-entry keys in bounded device-local
storage; personal links are explicitly unverified and restricted to HTTP(S).

**Why:** Table-side annotations should survive level snapshots without changing
campaign canon, leaking private notes into publication, or scattering competing
editors across the Companion.

**Consequences:** Campaign JSON, archived sheets and exported public content stay
unchanged. Other views may consume the state read-only. Any future account sync
or export needs an explicit privacy and portability decision.

**Source:** [Character rule library](CHARACTER-RULE-LIBRARY.md) and
[User Settings contract](USER-SETTINGS.md).

**Revisit when:** Account sync, shared table annotations or native apps require
preferences to leave the current device.

### QK-065 — Table memories scale by session, not by page length

**Date:** 2026-10-29

**Status:** Active

**Decision:** Around the Table groups approved out-of-character memories by
session and presents one quote card at a time in an independent accessible
carousel. Every carousel supports labelled previous/next controls, direct
position indicators and left/right arrow keys. Its surfaces use semantic
campaign tokens instead of a fixed parchment treatment.

**Why:** A stacked quote grid becomes visually noisy as a campaign grows, and
fixed light surfaces can make inherited campaign text colours unreadable.
Session-scoped carousels preserve chronology, reduce page length and keep one
memory legible without mixing it into canon.

**Consequences:** New sessions may add any reasonable number of approved table
moments without expanding the page into an unbroken wall of cards. Future
themes must preserve semantic contrast, and future carousel changes must keep
mouse, touch, keyboard and assistive-technology controls equivalent.

**Source:** [Around the Table memories](TABLE-MOMENTS.md).

**Revisit when:** User testing shows that comparing multiple quotes at once is
more valuable than the current compact reading flow.

### QK-066 — Page quality is a release prerequisite

**Date:** 31 October 2026

**Status:** Active

**Decision:** QuestKeeper pauses feature expansion from 4 through 17 November
for a route-by-route UI, UX and accessibility audit. Every new or substantially
changed page thereafter inherits the same hierarchy, density, visual-finish,
responsive, zoom, keyboard, screen-reader, contrast and state-completeness
rubric. Shared findings are implemented in both the public template and
production Companion.

**Why:** Individually useful features can still produce an exhausting product
when primary actions compete, sections grow without structure, controls are
duplicated or visual polish and accessibility vary by route. A dedicated audit
creates evidence before more surfaces are added and prevents “works on desktop”
from becoming the default definition of done.

**Consequences:** Normal delivery pauses through 3 November. The original
feature backlog is preserved but moves by 19 calendar days, with QuestKeeper
1.5 targeting 4 January 2027 and the annual destination extending to November 2027. The fortnight records page-level evidence against the public example,
completed Phandelver and active Curse of Strahd; blockers and high-severity
accessibility findings must be resolved or explicitly owned before feature work
resumes.

**Source:**
[UI, UX and accessibility quality fortnight](UI-UX-ACCESSIBILITY-FORTNIGHT.md)
and the [extended delivery plan](ROADMAP-60-DAYS.md).

**Revisit when:** The 17 November exit review shows that the route inventory is
complete and remaining findings are safely prioritised, or real user evidence
requires extending the quality window.

### QK-067 — Character navigation and preference ownership stay separate

**Date:** 1 November 2026

**Status:** Active

**Decision:** Complete character profiles use four task-oriented areas —
Profile, Story & bonds, Sheet and Journal — represented by accessible tabs and
a shareable URL state. Tabs and direct content actions are navigation, not
settings. Durable player choices keep one editor in User Settings and must name
their global, campaign or character scope before implementation.

**Why:** A complete profile had become one long stack, while the sticky command
bar risked becoming a second settings surface. Stable task categories reduce
scroll and competing actions without deleting authored content, duplicating
private preference editors or hiding PDF export away from the sheet it acts on.

**Consequences:** Existing landmarks must open the tab that owns them; tabs
support arrow, Home and End keys; inactive content remains discoverable; PDF
export stays in Sheet; audio, My Character and personal rule annotations remain
in User Settings. The command bar is audited by frequency and context rather
than treating every persistent choice as a shortcut. The Sheet area receives a
dedicated preservation refactor on 3 November: every datum, state and action is
inventoried before layout changes, and content/function parity across the public
demo, Phandelver and Curse of Strahd is an exit condition rather than an
assumption.

**Source:** [Character and Settings UX Focus Week](CHARACTER-SETTINGS-UX-WEEK.md).

**Revisit when:** Usability evidence shows a category is consistently missed,
the native apps require a different navigation model, or account sync changes
the scope and persistence contract for player preferences.

### QK-068 — Daily delivery balances planned progress, feedback and reflection

**Date:** 2 November 2026

**Status:** Active

**Decision:** Each active delivery day uses a `2 + 1 + 1` cadence: the two
tasks already assigned by the extended plan, one prioritized GitHub issue or
independently verifiable slice of a larger issue, and one cross-cutting
analysis. The analysis reviews the combined user journey and updates affected
tests, documentation, decisions and future work; it is not another feature.

**Why:** Roadmap-only work can postpone real field feedback, while reacting
only to issues can dissolve the product sequence. A separate analysis slot
prevents fast AI-assisted delivery from treating tasks as isolated work that
stops influencing the project after merge.

**Consequences:** Issue selection favors blockers, data loss, security,
high-severity regressions and current-milestone evidence before low-priority
future ideas. Large issues remain open unless their complete acceptance
criteria are met. Neither the issue slot nor spare capacity may silently pull a
future-dated task forward. The daily closeout and weekly review preserve the
evidence and downstream plan effects. An issue labelled `needs-research` first
produces a sourced recommendation and explicit disposition; it becomes an epic
only when several independently deliverable, ordered outcomes are required.

**Source:** [Working agreement](WORKING-AGREEMENT.md),
[extended delivery plan](ROADMAP-60-DAYS.md) and
[daily closeout template](templates/DAILY-CLOSEOUT.md).

**Revisit when:** Four consecutive weekly reviews show that the cadence delays
urgent recovery work, creates artificial slicing or leaves analysis findings
without an actionable owner.

### QK-069 — Shared publishing requires server-enforced campaign authority

**Date:** 3 November 2026

**Status:** Accepted; implementation remains tracked by #113

**Decision:** Keep direct FTP/FTPS, GitHub and local publication as explicit
owner-managed trust modes. Multi-Manager publishing requires a trusted service
that verifies a short-lived campaign-scoped grant, canonical destination and
strong current revision before atomically activating a release. Per-directory
SFTP/WebDAV or GitHub App integrations may be adapters when their provider
enforces equivalent scope; they do not replace QuestKeeper's role, transfer and
recovery contract.

**Why:** Identical unrestricted hosting credentials give every holder identical
authority. UI roles, installation identifiers or signed files on the same raw
FTP destination cannot stop accidental or crafted cross-campaign publication.
FTPS encrypts that authority but does not narrow it.

**Consequences:** Legacy FTPS remains compatible but is labelled a single trust
domain. Shared mode derives paths from campaign identity, rejects stale writes
with a strong revision precondition, keeps hosting credentials away from local
Managers and records redacted audit evidence. #120 defines identities and
capabilities; #121 implements enforcement and conflicts; #122-#124 consume the
contract in UI, entry flow and migration.

**Source:** [Publishing authority and shared hosting](PUBLISHING-AUTHORITY.md).

**Revisit when:** A supported hosting provider can prove equivalent
per-campaign authorization, conflict, revocation, transfer and audit guarantees
without a QuestKeeper-operated service.

### QK-070 — Campaign content locales belong to a versioned campaign registry

**Date:** 3 November 2026

**Status:** Accepted; implementation remains tracked by #115–#118

**Decision:** Separate product-interface language from campaign-authored
content language. Every campaign owns a versioned, ordered registry of one or
more canonical BCP 47 tags, an explicit default locale, an explicit authoring
source locale and optional acyclic fallbacks. Localized values remain portable
locale-keyed maps. A shared resolver returns the requested and actual locale,
value, fallback state and missing state; it never assumes English, Italian or
the first object property.

**Why:** The Manager already accepts dynamic tags while reusable types, reader
state, search, PDFs and offline output still contain fixed EN/IT behavior. A
selector-only fix would create campaigns that can be authored but not read or
exported consistently. Existing Phandelver and Curse of Strahd content also
needs a lossless read-through path before metadata is written.

**Consequences:** #115 provides the registry, resolver and previewed legacy
migration first. #116 and #117 then make authoring and reading dynamic in
coordinated slices; #118 consumes their registry and fallback/status contracts
for independent source/target translation jobs. UI chrome remains a separate
user preference. Routes and entity IDs stay locale-neutral, preferences become
campaign-scoped, and fallback content is marked with its actual language.

**Source:** [Dynamic campaign locales](DYNAMIC-CAMPAIGN-LOCALES.md) and
[research issue #114](https://github.com/mtamagno/questkeeper-rpg-campaign-manager/issues/114).

**Revisit when:** A real campaign needs structured variant negotiation beyond
the explicit fallback graph, or migration evidence shows that locale-keyed maps
cannot round-trip safely across supported QuestKeeper versions.

### QK-071 — Global commands follow frequency, context and persistence

**Date:** 4 November 2026

**Status:** Active

**Decision:** The sticky command bar has one responsive hierarchy. Continue
reading, My Character and quick navigation are conditional primary actions.
Campaign switching, current-page favourites, local Manager access,
installation and guided-tour recovery live in one ordered overflow at every
width. Durable preference editing stays in User Settings; artifact-specific
actions stay on the page that owns them.

**Why:** Flattening every available action across a wide desktop made rare
setup and authoring controls compete with recovery and wayfinding. A
mobile-only overflow also encoded a breakpoint instead of stable action
ownership and left dismissal behavior incomplete.

**Consequences:** New global controls must declare frequency, context,
persistence and compact placement before entering the bar. The overflow closes
on action, route change, outside pointer and Escape; Escape restores its trigger
and opening the command palette closes the overflow. Breadcrumbs remain
wide-screen orientation, while compact layouts use the sidebar and quick
navigation without deleting destinations.

**Source:** [4 November global shell and command-bar audit](reviews/2026-11-04-global-shell-command-bar-audit.md).

**Revisit when:** Player evidence shows a primary action is consistently missed,
native applications require a different shell, or account synchronization
changes preference ownership.

### QK-072 — Accessible interface copy has one data owner

**Date:** 17 November 2026

**Status:** Active; remaining migration tracked by #142 and #139

**Decision:** Product-owned visible copy, accessible names, titles,
placeholders, status and recovery messages belong to the versioned `ui.json`
registry. Campaign prose and licensed/data-owned localized fields stay outside
that registry. Repository guards reject new literal template copy; only a
small reviewed list of notation, keyboard tokens, document formats, proper
module names and syntax examples may remain literal.

**Why:** A page is not truly translated or customizable when its visual label
uses the catalog but its screen-reader name, placeholder or failure state is
fixed in component code. Treating those strings separately also lets new debt
enter already-audited routes unnoticed.

**Consequences:** New UI text is added to every declared interface locale with
placeholder parity. Literal exceptions need an explicit reason in the guard.
Existing dynamic EN/IT branches remain visible migration debt and are ranked
by complete user journey rather than converted piecemeal. A rules module that
selects localized data is classified before migration instead of being assumed
to own interface chrome.

**Source:** [17 November quality-fortnight exit review](reviews/2026-11-17-quality-fortnight-exit.md)
and issue #142.

**Revisit when:** The interface catalog is replaced by a generated localization
pipeline, or a supported extension contract needs independently versioned UI
namespaces with equivalent validation.

### QK-073 — Favourite memories are local views over canonical evidence

**Date:** 22 November 2026

**Status:** Active

**Decision:** Campaign-wide memory discovery reads the stable shared-memory IDs
owned by party relationships. Favourite state reuses Journey Memory and stores
only campaign-scoped route metadata in the current browser. It never creates a
second campaign-content collection or writes preference state into published
campaign JSON.

**Why:** Relationship history already owns the common facts, attributed
viewpoints, disagreements and source session. A parallel gallery archive would
drift from that evidence, while a second preference store would give the same
reader two incompatible favourite systems.

**Consequences:** Gallery filters are projections over referenced participants
and sessions. A favourite can be toggled on a card or detail page without
changing canon. Empty campaigns remain valid. Day 18 chronology stays in the
existing Character Journal and links to these stable IDs; future keepsakes may
reference them but cannot duplicate their facts.

**Source:** [Campaign memory gallery](CAMPAIGN-MEMORY-GALLERY.md) and
[Day 17 closeout](reviews/2026-11-22-memory-gallery-closeout.md).

**Revisit when:** Preference synchronization becomes account-based, or a
cross-campaign anthology needs an explicit export contract that preserves
campaign ownership and privacy.

### QK-074 — Interface copy enforcement follows ownership, not file type

**Date:** 22 November 2026

**Status:** Active

**Decision:** Product-owned visible copy, accessible names, state messages and
PDF/offline chrome resolve through the versioned interface registry. The
repository-wide guard checks both Angular templates and TypeScript language
branches. Authored campaign prose, ruleset display data and compendium records
remain outside that registry and require an explicit, reviewed exception.

**Why:** Template-only checks left command construction and generated documents
able to reintroduce fixed English/Italian branches. Conversely, treating every
localized rules field as interface chrome would move licensed or campaign-owned
content into the wrong persistence and distribution boundary.

**Consequences:** New product copy must be added to every declared interface
locale with placeholder parity. PDF labels use the interface locale while
campaign prose uses the campaign locale. Reviewed data boundaries carry exact
markers or a documented production-only prefix; an unclassified branch fails
`test:ui-texts`.

**Source:** [UI text catalogs](UI-TEXT-CATALOGS.md),
[22 November closeout](reviews/2026-11-22-ui-catalog-final-closeout.md) and issue
#142.

**Revisit when:** Independently versioned extensions need their own UI catalog
namespace, or generated localization tooling can provide equivalent ownership,
parity and diagnostics guarantees.

### QK-075 — Campaign roles are scoped grants, not global personas

**Date:** 23 November 2026

**Status:** Active; release and service enforcement tracked by #120-#124

**Decision:** Stable person identities receive one active role per campaign.
Roles explain the interface, while protected actions check deterministic
capabilities from a versioned authority registry. Local installation identity is
provenance, not ownership. Legacy campaigns remain explicitly unclaimed until a
separate proof flow succeeds.

**Why:** One person can own one campaign, GM another and play a third. Global
Player/GM choices, folder names and shared FTP credentials cannot represent or
enforce that reality.

**Consequences:** Membership, revocation, expiry and two-party ownership
transfer are campaign-scoped and audited. Public Companion artifacts receive
only a privacy-safe authority summary. The local model must never be presented
as remote security; authoritative mutations still require the trusted service
boundary in #121.

**Source:** [Campaign authority model](CAMPAIGN-AUTHORITY.md),
[publishing authority decision](PUBLISHING-AUTHORITY.md) and issue #120.

**Revisit when:** Account recovery, organization ownership or independently
hosted authority services need a new schema version.

### QK-076 — Quest progress is one evidence-linked narrative history

**Date:** 26 November 2026

**Status:** Active; delivery tracked by #154-#160

**Decision:** Party and personal Quest Logs are projections over one versioned,
manifested quest entity. Ordered updates own state and objective changes, and
the current view is derived from the latest valid update. Personal ownership,
audience, campaign locales and entity references remain explicit. Game Night,
character profiles, search and later promise/obligation work consume this
record instead of creating parallel trackers.

Manual Manager authoring is the complete baseline. Optional local or remote AI
may propose `create`, `append-update`, `link` or `close` operations only with a
short evidence excerpt. Every proposal remains editable and uses the same
validation/save path; it never mutates or publishes campaign canon by itself.

**Why:** Sessions currently contain quest progress only as prose, so players
cannot quickly recover shared goals or a character's personal motivations.
Duplicating a current-status field across sessions, dashboards and profiles
would drift, while a flat checklist would erase the campaign history that gives
an objective meaning.

**Consequences:** The critical epic is delivered in dependency order: portable
data, manual Manager authoring, party reader, personal reader, AI proposals and
Game Night integration. Legacy campaigns without quest files remain valid.
Day 22 becomes a consumer of the new tracker; Day 33 extends its vocabulary and
consequence presentation. The GM Preparation Assistant may read approved quest
records later but cannot become their authority.

**Source:** [Party and personal Quest Logs](QUEST-TRACKER.md) and
[epic #154](https://github.com/mtamagno/questkeeper-rpg-campaign-manager/issues/154).

**Revisit when:** Real campaign evidence requires branching/conditional quest
histories that cannot be expressed as ordered updates, or a trusted remote
authority changes how owner-only material is projected.

## 30 November 2026 ? Campaign selection precedes role

The Companion opens on the campaign library with optional tour and Manager demo
actions. This supersedes the global orientation choice from October because
players can have different roles in different campaigns. The tour retains its
saved campaign and step. See [campaign-first entry](FIRST-VISIT-PATHS.md) and
[the publishing authority contract](PUBLISHING-AUTHORITY.md) for role resolution.

## 5 December 2026 ? The GM chooses the closing chapter

Resolve a campaign ending from a selected published session ID. This lets a GM reopen the chronicle and keeps translations, summaries and links tied to their source. Keep private testimony and extension recovery data in the local workspace. [Delivery and follow-up decisions](reviews/2026-12-05-day-28.md).

## 2026-12-14 · Automatic authoring IDs

Campaign and record creation forms now assign IDs automatically in both hosted and local workflows. This supersedes the earlier advanced-mode override for new records. Existing links and IDs remain stable. Local integrations and explicit imports retain their existing ability to supply IDs subject to validation. A restored hosted campaign gets a fresh URL and preserves internal references.
