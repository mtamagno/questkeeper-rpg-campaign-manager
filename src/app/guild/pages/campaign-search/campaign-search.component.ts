import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { LanguageToggleComponent } from '@guild/components/language-toggle/language-toggle.component';
import { CampaignService } from '@guild/services/campaign.service';
import { CampaignLocaleService } from '@guild/services/campaignLocale.service';
import { DataService } from '@guild/services/data.service';
import { UiTextService } from '@guild/services/uiText.service';
import {
  buildCampaignSearch,
  exploreCampaign,
  CAMPAIGN_SEARCH_GROUPS,
  searchCampaign,
  searchKey,
  type SearchGroup,
  type SearchResult,
} from '@guild/utils/campaignSearch';

interface ResultGroup {
  readonly id: SearchGroup;
  readonly items: ReadonlyArray<SearchResult>;
}

@Component({
  selector: 'app-campaign-search',
  standalone: true,
  imports: [RouterLink, LanguageToggleComponent],
  templateUrl: './campaign-search.component.html',
  styleUrl: './campaign-search.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CampaignSearchComponent {
  private readonly campaign = inject(CampaignService);
  private readonly locale = inject(CampaignLocaleService);
  private readonly data = inject(DataService);
  readonly uiText = inject(UiTextService);
  readonly query = signal('');
  readonly selected = signal<SearchGroup | undefined>(undefined);
  readonly limit = signal(18);
  readonly ready = this.data.isCurrentCampaignLoaded;
  readonly problem = computed(() => this.data.state().error !== undefined);
  readonly hasQuery = computed(() => searchKey(this.query()).length > 0);

  private readonly index = computed(() => {
    const id = this.campaign.activeCampaignId();
    if (!id || !this.ready()) return [];
    return buildCampaignSearch(
      id,
      {
        sessions: this.data.sessions(),
        characters: this.data.characters(),
        npcs: this.data.npcs(),
        maps: this.data.maps(),
        quests: this.data.quests(),
      },
      (value) => this.locale.resolve(value),
    );
  });

  readonly matches = computed(() =>
    this.hasQuery() ? searchCampaign(this.index(), this.query()) : exploreCampaign(this.index()),
  );
  readonly campaignId = this.campaign.activeCampaignId;
  readonly collections = [
    ['timeline', 'campaign/timeline'],
    ['quests', 'campaign/quests'],
    ['clueBoard.title', 'campaign/clues'],
    ['commandBar.commands.partyBonds.title', 'party/relationships'],
    ['commandBar.commands.npcBonds.title', 'npcs/relationships'],
    ['relationshipDetail.sharedMemories', 'memories'],
    ['gallery', 'gallery'],
    ['tableMoments', 'campaign/table-moments'],
    ['storySoFar', 'campaign/story-so-far'],
    ['readingList', 'campaign/reading-list'],
  ].map(([label, path]) => ({
    label: label.includes('.') ? label : 'commandBar.routeLabels.' + label,
    path: path.split('/'),
  }));

  readonly groups = computed((): ReadonlyArray<ResultGroup> => {
    const results = new Map<SearchGroup, SearchResult[]>();
    for (const item of this.matches()) {
      const bucket = results.get(item.group) ?? [];
      bucket.push(item);
      results.set(item.group, bucket);
    }
    return CAMPAIGN_SEARCH_GROUPS.map((id) => ({ id, items: results.get(id) ?? [] }));
  });
  readonly visibleGroups = computed((): ReadonlyArray<ResultGroup> =>
    this.groups().filter(
      ({ id, items }) => items.length > 0 && (!this.selected() || id === this.selected()),
    ),
  );
  readonly visibleCount = computed((): number =>
    this.visibleGroups().reduce((count, { items }) => count + items.length, 0),
  );

  updateQuery(value: string): void {
    if (!this.hasQuery() && searchKey(value)) this.selected.set(undefined);
    this.query.set(value);
    this.limit.set(18);
  }

  selectGroup(group?: SearchGroup): void {
    this.selected.set(group);
    this.limit.set(18);
  }

  showMore(): void {
    this.limit.update((limit) => limit + 18);
  }

  groupLabel(group: SearchGroup): string {
    return this.uiText.text('campaignSearch.groups.' + group);
  }
}
