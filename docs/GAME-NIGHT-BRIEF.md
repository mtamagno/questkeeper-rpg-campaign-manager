# Game-night campaign brief

**Classification:** shared  
**Roadmap:** Day 07 — richer player journey  
**Goals:** GN-02, GN-03 and GN-07

The campaign chronicle presents a shared brief above its session timeline.

1. **What changed** opens the latest chapter from its final key event.
2. **Where you are** opens the atlas from the latest recorded location.
3. **What matters now** opens the complete campaign recap.

A fourth card appears when **User Settings → Character** contains a valid
selection for this campaign. The card links to that character's profile and
shows the public bond when available. The full party remains in a separate
roster. A missing or cleared selection leaves the shared brief in place.

The brief derives from existing public records. It introduces no duplicate
campaign state, reads no protected profile field and does not claim that a
summary is a new source of truth. A campaign with no completed chapter keeps its
existing pre-session empty state instead of showing invented context.

## Interaction contract

- English and Italian interface labels ship together; campaign text uses the
  configured language fallback.
- Cards form a labelled section with ordinary route links. The grid fits the
  available width whether the personal card is present or absent.
- Brief cards use the active palette. Session recaps and chapters pair the
  foreground, accent and surface of their narrative mood. Their fallback uses
  the active campaign palette.
- Every summary links to its supporting chapter, map collection, character or
  complete recap.
- The persistent Campaign menu names this destination **Session Chronicles** /
  **Cronache delle sessioni**; the global command palette uses the same label
  and describes it as the home of the briefing and key events.
- Campaign home remains a concise cover with its identity, one party voice and
  four linked metrics. It does not duplicate the chronicle brief, global recent
  pages and favourites, or the persistent navigation.
- The feature coexists with recent pages, favourites, offline preparation and
  guided-tour progress; none is required before using the brief.

Run `npm run test:game-night-brief` to protect the derivation, evidence routes,
bilingual copy and responsive structure.
