# QuestKeeper — Extended AI-Accelerated Delivery Plan

**Period:** 18 October 2026–6 January 2027

**Target:** QuestKeeper 1.5 · Game Night Edition

**Cadence:** two planned delivery tasks, one prioritized issue slice and one
cross-cutting analysis per active day; 60 original delivery days plus a 14-day
UI, UX and accessibility quality fortnight.

This plan assumes AI-assisted implementation, testing, writing and asset
preparation. The increased speed is used to ship broader player-facing slices,
not to remove review or quality checks. Every commit must keep the build usable,
include the tests appropriate to its risk and avoid private or copyrighted
campaign content.

Delivery follows the [QuestKeeper working agreement](WORKING-AGREEMENT.md).
Every week begins with one player/GM outcome and closes with the reusable
[weekly review](templates/WEEKLY-REVIEW.md): shipped evidence, product health,
decisions, risks and deliberate re-planning. The two scheduled task commits are
a target, never a reason to split broken work or bypass `npm run verify`. The
issue and analysis slots may require separate atomic commits, but activity count
never outranks a complete, releasable outcome. This file keeps its historical
path so existing issues, reviews and release notes do not lose their links.

## Week 1 — A compelling first experience

| Day         | Commit 1                                                                               | Commit 2                                                                                                   |
| ----------- | -------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| 01 · 18 Oct | [x] [`docs: define the Game Night Edition product goals`](GAME-NIGHT-EDITION-GOALS.md) | [x] [`docs: publish player and GM acceptance journeys`](GAME-NIGHT-ACCEPTANCE-JOURNEYS.md)                 |
| 02 · 19 Oct | [x] [`style: ship unified fantasy design tokens and components`](DESIGN-SYSTEM.md)     | [x] [`style: add heroic gothic and neutral campaign palettes`](DESIGN-SYSTEM.md#curated-campaign-palettes) |
| 03 · 20 Oct | [x] [`feat: add separate first-visit paths for players and GMs`](FIRST-VISIT-PATHS.md) | [x] [`feat: add a guided live-demo tour with remembered progress`](GUIDED-DEMO-TOUR.md)                    |
| 04 · 21 Oct | [x] [`feat: make the Companion installable as a PWA`](PWA-INSTALLATION.md)             | [x] [`feat: cache recent characters and recaps for offline reading`](OFFLINE-GAME-NIGHT.md)                |
| 05 · 22 Oct | [x] [`feat: introduce global command palette navigation`](GLOBAL-COMMAND-PALETTE.md)   | [x] [`feat: add recent pages favourites and continue-reading actions`](GLOBAL-COMMAND-PALETTE.md)          |
| 06 · 23 Oct | [x] [`a11y: complete keyboard focus and landmark overhaul`](ACCESSIBILITY.md)          | [x] [`perf: enforce image font and initial-load budgets`](PERFORMANCE-BUDGETS.md)                          |
| 07 · 24 Oct | [x] [`feat: publish a richer Lantern Road player journey`](LANTERN-ROAD-DEMO.md)       | [x] `release: ship QuestKeeper 1.1 Lanternwake` (moved to 20 Oct by explicit re-plan)                      |

### Field-feedback constraints carried forward · 22 October

The 1.1.2 correction batch did more than close isolated defects. Its findings
now constrain later work without pulling those future tasks into Day 05:

- Day 37's campaign health dashboard must distinguish required default-language
  content from valid partial secondary-language drafts, and link directly to
  the later translation completeness workflow on Day 51.
- Day 41's Theme Studio must show the selected palette on real representative
  surfaces, explain when a published Companion refreshes, and run contrast
  checks before a custom theme can be approved.
- Day 43's diagnostics must reuse one readiness model for Manager, Companion,
  Session Scribe, ports and launchers rather than inferring health from a
  button click or process start.
- Runtime diagnostics must show the exact active Node executable, version,
  architecture and npm state, allow a later safe switch between compatible
  system and private runtimes, and preserve the verified fallback path.
- Ruleset-aware terminology work must carry explicit ruleset provenance and
  review state so a label such as “2024” cannot silently describe legacy or
  unaudited content.

These are acceptance constraints for the listed tasks, not extra calendar
commits. Weekly review may split a constraint into a focused issue when its
parent task reaches Definition of Ready.

## Week 2 — Characters that grow with the story

Day 03 closed with the
[first-visit and guided-tour integration review](reviews/2026-10-20-day-03-closeout.md).
It corrected the combined journey without pulling Day 04 PWA work forward.
An explicit user-requested re-plan first added the Windows bootstrap and then
expanded it into the [cross-platform graphical setup](INSTALLATION-GUIDE.md),
bringing the 1.1 Lanternwake release forward from Day 07. The Day 04 PWA/offline
scope and date remain unchanged; they are not included in the immutable 1.1.0
tag. The focused 1.1.1 Hearthkey patch followed on 20 Oct to make Windows
shortcut creation safe for user names and installation paths containing spaces;
1.1.2 Hearthrest then added explicit clean shutdown of the local setup process.
Both are corrective release work, not borrowed scope from a later roadmap day.

| Day         | Commit 1                                                                                        | Commit 2                                                                                             |
| ----------- | ----------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| 08 · 25 Oct | [x] [`feat: redesign profiles around identity bonds and memories`](CHARACTER-STORY-PROFILES.md) | [x] [`feat: add quick facts signature items and favourite moments`](CHARACTER-STORY-HIGHLIGHTS.md)   |
| 09 · 26 Oct | [x] [`feat: add instant return-to-my-character flow`](MY-CHARACTER.md)                          | [x] [`feat: remember private-sheet and journal reading position`](CHARACTER-READING-POSITION.md)     |
| 10 · 27 Oct | [x] [`feat: build side-by-side level history comparison`](LEVEL-HISTORY-COMPARISON.md)          | [x] [`feat: highlight gained spells abilities gear and stat changes`](LEVEL-HISTORY-COMPARISON.md)   |
| 11 · 28 Oct | [x] [`feat: add searchable spell and ability library per character`](CHARACTER-RULE-LIBRARY.md) | [x] [`feat: add prepared favourites usage notes and external references`](CHARACTER-RULE-LIBRARY.md) |
| 12 · 29 Oct | [x] `feat: redesign combat resources currency and inventory`                                    | [x] `feat: add signature equipment and attunement storytelling`                                      |
| 13 · 30 Oct | [x] `feat: add optional protected character notebooks`                                          | ↪ `feat: connect journal entries to sessions people and places` — rescheduled to 18 Nov              |
| 14 · 19 Nov | [x] [`feat: generate complete fantasy character dossiers`](CHARACTER-PDF-EXPORTS.md)            | [x] [`feat: add print share and compact game-night PDF variants`](CHARACTER-PDF-EXPORTS.md)          |

Days 09-12 are also the integrated stabilization window for
[QuestKeeper 1.1.5 Storyforge](releases/v1.1.5-plan.md). The release plan maps
all open 1.1.4 feedback issues onto these existing outcomes, keeps one issue per
PR and adds a hard Thursday verification/freeze gate without borrowing the Day
13 or Day 14 work.

## Planned pause and quality rebaseline

The project has no normal feature-expansion quota from **31 October through 3
November**. The maintainer may use 1–3 November for the targeted
[Character and Settings UX Focus Week](CHARACTER-SETTINGS-UX-WEEK.md): this is
quality work with its own acceptance evidence, not permission to pull later
features forward or silently count unfinished backlog items as complete.

From **4 through 17 November**, feature expansion gives way to the shared
[UI, UX and accessibility quality fortnight](UI-UX-ACCESSIBILITY-FORTNIGHT.md).
Its 14 page-by-page audit days add 28 coherent review/remediation commits to the
plan. Every Companion route and Manager workspace is checked for hierarchy,
density, visual finish, responsive behavior, keyboard access, screen-reader
semantics, contrast, zoom, touch and complete loading/error states against the
public example, Phandelver and Curse of Strahd.

The focus week front-loads the matching character, command-bar and User Settings
evidence. The 7 November closeout marks which fortnight entries are already
satisfied and reassigns only the freed audit capacity; completed work is not
repeated to manufacture a second commit.

On **18 November**, delivery resumes with the deferred Day 13 journal-linking
outcome plus a combined character-story integration review. Day 14 then resumes
on 19 November. All later original delivery days move by 19 calendar days; no
planned feature is deleted to create the quality window.

| Recovery day | Commit 1                                                                                  | Commit 2                                                                                                                      |
| ------------ | ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| **18 Nov**   | [x] [`feat: connect journal entries to sessions people and places`](CHARACTER-JOURNAL.md) | [x] [`review: close the complete character-story journey and re-plan downstream work`](CHARACTER-STORY-INTEGRATION-REVIEW.md) |

The integration review keeps the later outcomes but removes duplicate surface
work: relationship history extends the existing map, shared and party memories
reference canonical diary/session evidence, and notebook chronology stays inside
the current lazy Journal workspace.

## Week 3 — The party remembers together

| Day         | Commit 1                                                                             | Commit 2                                                                                         |
| ----------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| 15 · 20 Nov | [x] `feat: redesign party bonds as a living relationship map`                        | [x] [`feat: add trust tension affection and promise histories`](RELATIONSHIP-HISTORY.md)         |
| 16 · 21 Nov | [x] [`feat: add character-to-character shared memory pages`](SHARED-MEMORIES.md)     | [x] [`feat: surface conflicting versions of the same event`](SHARED-MEMORIES.md)                 |
| 17 · 22 Nov | [x] [`feat: introduce favourite campaign memories`](CAMPAIGN-MEMORY-GALLERY.md)      | [x] [`feat: build a party-wide memory gallery and filters`](CAMPAIGN-MEMORY-GALLERY.md)          |
| 18 · 23 Nov | [x] [`feat: create notebook table of contents and chronology`](CHARACTER-JOURNAL.md) | [x] [`feat: add mood session character and secrecy filters`](CHARACTER-JOURNAL.md)               |
| 19 · 26 Nov | [x] [`feat: add letters sketches handouts and keepsakes`](CHARACTER-KEEPSAKES.md)    | [x] [`feat: create accessible lightbox and print layouts for keepsakes`](CHARACTER-KEEPSAKES.md) |
| 20 · 27 Nov | [x] `style: ship multiple parchment and handwriting moods`                           | [x] `feat: adapt journal styling to narrator and emotional state`                                |
| 21 · 28 Nov | [ ] `feat: add character epilogues and legacy pages`                                 | [ ] `review: prepare the Quest Log release candidate plan`                                       |

### 26 November recovery and critical Quest Log promotion

Days 19 and 20 were not delivered on their original calendar dates. They remain
unchecked and resume in sequence from 26 November; no missed task is marked
complete or silently replaced. Every later unfinished delivery day moves by two
calendar days, so the extended plan now closes on 6 January 2027.

Field feedback on QuestKeeper 1.2.1 also exposed a missing core journey: there
is no party-wide or character-personal quest tracker. The work is promoted as
critical epic [#154](https://github.com/mtamagno/questkeeper-rpg-campaign-manager/issues/154)
and uses the prioritized issue slot beside the recovered scheduled tasks:

| Date   | Scheduled pair                        | Critical issue slice                                                                                                                                                                                                                                          |
| ------ | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 26 Nov | Day 19 keepsakes                      | [#154](https://github.com/mtamagno/questkeeper-rpg-campaign-manager/issues/154) contract, decomposition and re-plan                                                                                                                                           |
| 27 Nov | Day 20 journal moods                  | [#155](https://github.com/mtamagno/questkeeper-rpg-campaign-manager/issues/155) quest data, derivation and portability                                                                                                                                        |
| 28 Nov | Day 21 epilogues and release planning | [#156](https://github.com/mtamagno/questkeeper-rpg-campaign-manager/issues/156) complete manual Manager authoring                                                                                                                                             |
| 29 Nov | Day 22 Game Night foundations         | [#157](https://github.com/mtamagno/questkeeper-rpg-campaign-manager/issues/157) party Quest Log                                                                                                                                                               |
| 30 Nov | Day 23 catch-up views                 | [#158](https://github.com/mtamagno/questkeeper-rpg-campaign-manager/issues/158) personal character Quest Logs                                                                                                                                                 |
| 01 Dec | Day 24 campaign search                | [#159](https://github.com/mtamagno/questkeeper-rpg-campaign-manager/issues/159) evidence-backed local/remote AI proposals                                                                                                                                     |
| 02 Dec | Day 25 campaign timeline              | [#70](https://github.com/mtamagno/questkeeper-rpg-campaign-manager/issues/70), [#73](https://github.com/mtamagno/questkeeper-rpg-campaign-manager/issues/73), [#93](https://github.com/mtamagno/questkeeper-rpg-campaign-manager/issues/93) contract delivery |

The issue slices do not borrow or erase the scheduled pair. If a critical slice
cannot complete honestly in one day, it carries forward and the epic stays
open. The shared data, UI and AI contract is documented in
[Party and personal Quest Logs](QUEST-TRACKER.md).

## Week 4 — Game Night command centre

| Day         | Commit 1                                                                              | Commit 2                                                                     |
| ----------- | ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| 22 · 29 Nov | [x] [Game Night brief with party and location state](CAMPAIGN-CATCH-UP.md)            | [x] [Canonical active quest objectives](QUEST-TRACKER.md)                    |
| 23 · 30 Nov | [x] [Five-minute campaign catch-up](CAMPAIGN-CATCH-UP.md)                             | [x] [Previously-on presentation](CAMPAIGN-CATCH-UP.md)                       |
| 24 · 01 Dec | [x] [Campaign-wide full-text search](CAMPAIGN-SEARCH.md)                              | [x] [Grouped results and discovery deep links](CAMPAIGN-SEARCH.md)           |
| 25 · 02 Dec | [x] [Campaign timeline with arcs and key events](CAMPAIGN-TIMELINE.md)                | [x] [Connect timeline events to published records](CAMPAIGN-TIMELINE.md)     |
| 26 · 03 Dec | [x] [Campaign bookmarks and exact reading links](GLOBAL-COMMAND-PALETTE.md)           | [x] [History-aware reading recommendations](GLOBAL-COMMAND-PALETTE.md)       |
| 27 · 04 Dec | [x] [Printable game-night packet](CAMPAIGN-CATCH-UP.md#table-mode-and-session-packet) | [x] [Compact table mode](CAMPAIGN-CATCH-UP.md#table-mode-and-session-packet) |
| 28 · 05 Dec | [x] [Campaign ending and epilogue](CAMPAIGN-TIMELINE.md#campaign-epilogue)            | [x] [Moonmoot release advanced to 03 Dec](releases/v1.3.0.md)                |

The 30 November issue slot completed the personal reader preference follow-up
for [#158](https://github.com/mtamagno/questkeeper-rpg-campaign-manager/issues/158).
The additional 30 November delivery recovered the Day 22 Game Night brief and
brought forward independently testable slices of #159 and #160. Their dates
above still carry the remaining acceptance work. #123 also removes the global
role choice from Companion entry while campaign membership work continues.

Game Night and the printable recap can share the public quest projection used
by the catch-up. Include rumours and paused leads only where their status is
visible. The [brand exploration](BRAND-DIRECTION.md) is deferred.

On 1 December the two search tasks were completed in source. The same delivery
completed and verified #159 (quest proposal review, explicit apply and remote
image-stage approval) and #160 (direct quest links, offline objectives and
printing). The objectives printout gives the Day 27 packet an existing
component. The broader packet and mobile table mode remain on Day 27.

The 2 December timeline uses canonical session order and public references.
Day 26 bookmarks should preserve an exact chapter event selection when present.
Day 29 dossiers and Day 31 maps can contribute through their published session
references. The same delivery completed the staged import and extension
manifest contracts and documented the audience boundary. The last of these
needs independent security review before a stronger publication claim.

The 4 December delivery puts the packet and table mode in the Session
Chronicles briefing. The import and manifest contracts are ready for release
verification under #73 and #93. Quest history identifies entries with no
linked evidence, and #154 tracks the remaining Quest Log release check.

## Week 5 — A connected living world

| Day         | Commit 1                                                            | Commit 2                                                             |
| ----------- | ------------------------------------------------------------------- | -------------------------------------------------------------------- |
| 29 · 06 Dec | [x] `feat: expand NPC dossiers with encounters motives and changes` | [x] `feat: add public knowledge versus GM truth presentation`        |
| 30 · 07 Dec | [x] `feat: create interactive NPC relationship histories`           | [x] `feat: connect NPC opinions to sessions and player choices`      |
| 31 · 08 Dec | [x] `feat: add annotated maps with discovered markers`              | [x] `feat: connect map markers to sessions NPCs clues and galleries` |
| 32 · 09 Dec | [x] `feat: build clue board for evidence suspects and questions`    | [x] `feat: add spoiler-aware connections and theory tracking`        |
| 33 · 10 Dec | [x] `feat: extend quests with promises and obligations`             | [x] `feat: show consequences and ownership without task-app clutter` |
| 34 · 11 Dec | [x] [Chapter collections and completion](CAMPAIGN-TIMELINE.md)      | [ ] `feat: generate arc-level recaps and cast lists`                 |
| 35 · 12 Dec | [x] [World explorer](CAMPAIGN-SEARCH.md)                            | [x] [Waywhisper release advanced to 10 Dec](releases/v1.4.0.md)      |

[Day 35 review](reviews/2026-12-12-day-35.md) covers shared publication and the carried-over chapter index.

## Week 6 — The Game Master's creative studio

| Day         | Commit 1                                                        | Commit 2                                                                  |
| ----------- | --------------------------------------------------------------- | ------------------------------------------------------------------------- |
| 36 · 13 Dec | [x] [Campaign creation journey](reviews/2026-12-13-day-36.md)   | [x] [Original starters and guided examples](reviews/2026-12-13-day-36.md) |
| 37 · 14 Dec | [ ] `feat: add campaign health dashboard and repair actions`    | [ ] `feat: explain missing translations images links and required data`   |
| 38 · 15 Dec | [ ] `feat: add live preview to character and NPC editors`       | [ ] `feat: add duplicate rename archive and bulk-update workflows`        |
| 39 · 16 Dec | [ ] `feat: create visual session and story-arc editor`          | [ ] `feat: add reusable mystery journey social and battle structures`     |
| 40 · 17 Dec | [ ] `feat: build media library for portraits maps and handouts` | [ ] `feat: add crop focal-point replacement and usage tracking`           |
| 41 · 18 Dec | [ ] `feat: add visual theme studio with instant preview`        | [ ] `feat: guard readability with automatic contrast suggestions`         |
| 42 · 19 Dec | [ ] `feat: add complete campaign import export and cloning`     | [ ] `feat: add preview-before-import and conflict resolution`             |

## Week 7 — Session Scribe and local creative AI

The October foundation already supplies a permanent provider/model catalog,
local-model discovery, independent prose/prompt/image engine selection,
scene-aware typed-notes-to-session drafts and reviewable character/NPC imports
from sheet images or public/shared Roll20 print views. It also provides direct
FTPS publishing after a clean production build. Week 7 therefore builds on
that shipped path: it improves evidence, correction and multi-source review
rather than introducing a second AI workflow.

| Day         | Commit 1                                                          | Commit 2                                                                     |
| ----------- | ----------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| 43 · 20 Dec | [ ] `feat: ship guided Discord Scribe setup and consent flow`     | [ ] `feat: add reliable launch status diagnostics and recovery`              |
| 44 · 21 Dec | [ ] `feat: improve speaker identity and party-name mapping`       | [ ] `fix: filter silence repetition and common transcription hallucinations` |
| 45 · 22 Dec | [ ] `feat: build transcript review desk with fast corrections`    | [ ] `feat: add speaker merge search highlights and chapter markers`          |
| 46 · 23 Dec | [ ] `feat: suggest key moments quotes NPCs places and clues`      | [ ] `feat: show transcript evidence behind every suggestion`                 |
| 47 · 24 Dec | [ ] `feat: draft quick full and GM-only recap variants`           | [ ] `feat: preserve narrator voice with reviewable tone profiles`            |
| 48 · 25 Dec | [ ] `feat: import typed notes and photos of handwritten pages`    | [ ] `feat: merge multiple note sources into one review queue`                |
| 49 · 26 Dec | [ ] `feat: apply approved archive suggestions as an atomic batch` | [ ] `feat: add draft discard cleanup and complete provenance history`        |

## Week 8 — Collaboration, languages and longevity

| Day         | Commit 1                                                          | Commit 2                                                             |
| ----------- | ----------------------------------------------------------------- | -------------------------------------------------------------------- |
| 50 · 27 Dec | [ ] `feat: add portable player contribution packages`             | [ ] `feat: build GM review inbox for journals memories and updates`  |
| 51 · 28 Dec | [ ] `feat: separate interface and campaign translation workflows` | [ ] `feat: add completeness reports and translation review packages` |
| 52 · 29 Dec | [ ] `feat: support custom system terminology and character facts` | [ ] `feat: add right-to-left foundations and broader script testing` |
| 53 · 30 Dec | [ ] `feat: add automatic versioned campaign backups`              | [ ] `feat: create visual preview-before-restore workflow`            |
| 54 · 31 Dec | [ ] `feat: add guided migrations for older campaign formats`      | [ ] `feat: validate complete transfer between machines and hosts`    |
| 55 · 01 Jan | [ ] `feat: add local campaign consistency assistant`              | [ ] `feat: flag conflicting names dates heights and known facts`     |
| 56 · 02 Jan | [ ] `feat: add original template and theme sharing format`        | [ ] `docs: publish creator legal accessibility and privacy guides`   |

## Final four days — QuestKeeper 1.5 launch

| Day         | Commit 1                                                           | Commit 2                                                             |
| ----------- | ------------------------------------------------------------------ | -------------------------------------------------------------------- |
| 57 · 03 Jan | [ ] `feat: rebuild Lantern Road as complete 1.5 showcase`          | [ ] `docs: capture new player GM Scribe and mobile demo journeys`    |
| 58 · 04 Jan | [ ] `test: run full player GM recovery and accessibility journeys` | [ ] `perf: complete mobile offline gallery and large-campaign audit` |
| 59 · 05 Jan | [ ] `fix: resolve release-candidate feedback and regressions`      | [ ] `docs: publish migration guide changelog and launch story`       |
| 60 · 06 Jan | [ ] `release: publish QuestKeeper 1.5 Game Night Edition`          | [ ] `docs: open the 2027 public feedback and roadmap cycle`          |

## Parallel AI-accelerated tracks

These run throughout the sixty days and do not replace the two daily planned
tasks:

- generate test fixtures and edge cases for every new content flow;
- maintain English and Italian interface copy together;
- audit visual consistency and accessibility after each design change;
- prepare original demo content, image briefs and alt text;
- keep schemas, examples and documentation synchronized;
- summarize feedback into reviewable proposals rather than automatic changes.

## Daily working agreement

- Each commit must deliver a coherent capability, not a partial broken layer.
- Tests and documentation travel with the feature whenever practical.
- The second daily commit should usually deepen the first, not merely rename it.
- The two dated commits are the day's scheduled scope. Do not borrow tomorrow's
  work simply because today's work finished early.
- After the two scheduled tasks, complete one prioritized issue slot. Prefer a
  blocker, data-loss/security risk, high-severity regression or current
  milestone feedback. If the issue is too large, deliver and document one
  independently verifiable slice without falsely closing the parent issue.
- Finish with one cross-cutting analysis of the three delivery slots: exercise
  their combined journey, find mistakes, close gaps, connect prior decisions
  and update downstream tasks using the
  [daily closeout](templates/DAILY-CLOSEOUT.md). The analysis is not another
  feature slot.
- Moving a future-dated task earlier requires an explicit re-plan and a visible
  roadmap update; neither spare capacity nor an issue that overlaps it grants
  implicit permission.
- Build and focused tests run before every push.
- The second push of the day is verified on GitHub Pages in Chrome and mobile view.
- A working release candidate is tagged at the end of every week.
- Public examples use only original or legally redistributable material.
- Private campaign data, tokens, transcripts and passwords never enter this repository.

## Definition of done for QuestKeeper 1.5

- Players can resume a campaign, find their character and understand active
  threads in under five minutes.
- Character profiles preserve progression, relationships, journals, memories
  and printable sheets.
- Sessions connect naturally to people, places, clues, quests and story arcs.
- The Campaign Manager supports creation, previews, media and recovery without
  manual data-file editing.
- Discord, typed and handwritten notes can become reviewable session drafts.
- Local AI suggestions show their sources and never publish automatically.
- Campaigns remain portable, backed up, multilingual and usable on mobile.
- The public demo shows the complete experience before installation.
