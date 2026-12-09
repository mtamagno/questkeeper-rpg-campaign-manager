import { type Routes } from '@angular/router';

import { spoilerConsentGuard } from './guild/guards/spoilerConsent.guard';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    loadComponent: () =>
      import('./guild/pages/campaign-selector/campaign-selector.component').then(
        (m) => m.CampaignSelectorComponent,
      ),
  },
  {
    path: 'settings',
    loadComponent: () =>
      import('./guild/pages/user-settings/user-settings.component').then(
        (m) => m.UserSettingsComponent,
      ),
  },
  {
    path: 'compendium',
    loadComponent: () =>
      import('./arcana/pages/baseline-compendium/baseline-compendium.component').then(
        (m) => m.BaselineCompendiumComponent,
      ),
  },
  {
    path: ':campaignId/offline',
    pathMatch: 'full',
    redirectTo: '/:campaignId/settings?section=offline',
  },
  {
    path: ':campaignId',
    canActivate: [spoilerConsentGuard],
    children: [
      {
        path: '',
        pathMatch: 'full',
        loadComponent: () =>
          import('./guild/pages/homepage/homepage.component').then((m) => m.HomepageComponent),
      },
      {
        path: 'settings',
        loadComponent: () =>
          import('./guild/pages/user-settings/user-settings.component').then(
            (m) => m.UserSettingsComponent,
          ),
      },
      {
        path: 'party',
        pathMatch: 'full',
        loadComponent: () =>
          import('./adventurers/pages/party-list/party-list.component').then(
            (m) => m.PartyListComponent,
          ),
      },
      {
        path: 'party/relationships',
        loadComponent: () =>
          import('./adventurers/pages/party-relationships/party-relationships.component').then(
            (m) => m.PartyRelationshipsComponent,
          ),
      },
      {
        path: 'party/:id',
        loadComponent: () =>
          import('./adventurers/pages/character-detail/character-detail.component').then(
            (m) => m.CharacterDetailComponent,
          ),
      },
      {
        path: 'npcs',
        loadComponent: () =>
          import('./bestiary/pages/npc-list/npc-list.component').then((m) => m.NpcListComponent),
      },
      {
        path: 'npcs/relationships',
        loadComponent: () =>
          import('./bestiary/pages/npc-relationships/npc-relationships.component').then(
            (m) => m.NpcRelationshipsComponent,
          ),
      },
      {
        path: 'npcs/:id',
        loadComponent: () =>
          import('./bestiary/pages/npc-detail/npc-detail.component').then(
            (m) => m.NpcDetailComponent,
          ),
      },
      {
        path: 'campaign',
        loadComponent: () =>
          import('./chronicle/pages/campaign-overview/campaign-overview.component').then(
            (m) => m.CampaignOverviewComponent,
          ),
      },
      {
        path: 'campaign/clues',
        loadComponent: () =>
          import('./chronicle/pages/clue-board/clue-board.component').then(
            (m) => m.ClueBoardComponent,
          ),
      },
      {
        path: 'campaign/timeline',
        loadComponent: () =>
          import('./chronicle/pages/campaign-timeline/campaign-timeline.component').then(
            (m) => m.CampaignTimelineComponent,
          ),
      },
      {
        path: 'campaign/reading-list',
        loadComponent: () =>
          import('./guild/pages/reading-list/reading-list.component').then(
            (m) => m.ReadingListComponent,
          ),
      },
      {
        path: 'campaign/search',
        loadComponent: () =>
          import('./guild/pages/campaign-search/campaign-search.component').then(
            (m) => m.CampaignSearchComponent,
          ),
      },
      {
        path: 'campaign/quests',
        loadComponent: () =>
          import('./chronicle/pages/quest-log/quest-log.component').then(
            (m) => m.QuestLogComponent,
          ),
      },
      {
        path: 'campaign/story-so-far',
        loadComponent: () =>
          import('./chronicle/pages/story-so-far/story-so-far.component').then(
            (m) => m.StorySoFarComponent,
          ),
      },
      {
        path: 'campaign/table-moments',
        loadComponent: () =>
          import('./chronicle/pages/table-moments/table-moments.component').then(
            (m) => m.TableMomentsComponent,
          ),
      },
      {
        path: 'campaign/story/:id',
        loadComponent: () =>
          import('./chronicle/pages/story-chapter/story-chapter.component').then(
            (m) => m.StoryChapterComponent,
          ),
      },
      {
        path: 'maps',
        loadComponent: () =>
          import('./cartography/pages/maps-overview/maps-overview.component').then(
            (m) => m.MapsOverviewComponent,
          ),
      },
      {
        path: 'maps/:id',
        loadComponent: () =>
          import('./cartography/pages/map-detail/map-detail.component').then(
            (m) => m.MapDetailComponent,
          ),
      },
      {
        path: 'relationships/:sourceId/:targetId',
        loadComponent: () =>
          import('./guild/pages/relationship-detail/relationship-detail.component').then(
            (m) => m.RelationshipDetailComponent,
          ),
      },
      {
        path: 'memories',
        loadComponent: () =>
          import('./guild/pages/memory-gallery/memory-gallery.component').then(
            (m) => m.MemoryGalleryComponent,
          ),
      },
      {
        path: 'memories/:memoryId',
        loadComponent: () =>
          import('./guild/pages/shared-memory-detail/shared-memory-detail.component').then(
            (m) => m.SharedMemoryDetailComponent,
          ),
      },
      {
        path: 'gallery',
        loadComponent: () =>
          import('./guild/pages/gallery/gallery.component').then((m) => m.GalleryComponent),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
