# Search the campaign

Open **Search the campaign** from the campaign sidebar or command palette.
Enter names, locations or words from a session. Matching ignores accents and
case, recognizes more than one word, and ranks titles ahead of body matches.
The index follows the current campaign content language and its fallback rules.

Results are grouped by session, character, NPC, place, clue and quest. The
overview shows up to four results per group. Select a group to browse more.
Results link back to the original record. Clues link to their discovery on a
map. Quest results in search and the command palette open the selected quest
in the party Quest Log or in the relevant character's profile.

Search runs in the browser over the current campaign's published records.
The search projection explicitly selects public profile fields and party-visible
quests. It excludes private profiles, character sheets, notebooks, raw notes,
owner-only quests and GM-only quests. Switching campaigns cancels pending
loads and suppresses results until the new records are ready.

## Verification

The shared regression fixtures cover accent folding, multiple terms, field and
title ranking, known quest references and protected records. The browser check
covers demo, legacy and active campaigns, the responsive group list, locale
changes, empty results and the link to a map discovery.

The campaign timeline can reuse the same data boundaries and canonical links.
It should keep its chronological structure and use recorded session order.

## World explorer

Leave the search field empty to open the world explorer. Browse the category
counts or follow a collection link to the timeline, quest log, clue board,
relationships, memories, gallery, table moments, recap or reading list.
Selecting a category lists public records without exposing their full text.
Entering a search term returns to ranked matches across the campaign.
