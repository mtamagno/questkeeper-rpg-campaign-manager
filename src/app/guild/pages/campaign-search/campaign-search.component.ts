import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { LanguageToggleComponent } from '@guild/components/language-toggle/language-toggle.component';
import { CampaignService } from '@guild/services/campaign.service';
import { CampaignLocaleService } from '@guild/services/campaignLocale.service';
import { DataService } from '@guild/services/data.service';
import { UiTextService } from '@guild/services/uiText.service';
import { buildCampaignSearch, searchCampaign, searchKey } from '@guild/utils/campaignSearch';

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

  readonly matches = computed(() => searchCampaign(this.index(), this.query()));
}
