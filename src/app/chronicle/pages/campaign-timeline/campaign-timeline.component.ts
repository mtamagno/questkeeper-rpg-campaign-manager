import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { LanguageToggleComponent } from '@guild/components/language-toggle/language-toggle.component';
import type { Session } from '@guild/models/session.model';
import { CampaignService } from '@guild/services/campaign.service';
import { CampaignLocaleService } from '@guild/services/campaignLocale.service';
import { DataService } from '@guild/services/data.service';
import { UiTextService } from '@guild/services/uiText.service';

import { campaignTimeline, type TimelineArc } from '../../utils/campaign-timeline';

const PAGE_SIZE = 5;

@Component({
  selector: 'app-campaign-timeline',
  imports: [LanguageToggleComponent, RouterLink],
  templateUrl: './campaign-timeline.component.html',
  styleUrl: './campaign-timeline.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CampaignTimelineComponent {
  private readonly data = inject(DataService);
  readonly campaignId = inject(CampaignService).activeCampaignId;
  readonly locale = inject(CampaignLocaleService);
  readonly uiText = inject(UiTextService);
  readonly dataState = this.data.state;
  readonly loaded = this.data.isCurrentCampaignLoaded;
  private readonly selection = signal({ campaignId: '', arcId: '', page: 0 });

  readonly arcs = computed(() =>
    this.loaded() ? campaignTimeline(this.data.sessions(), this.data.campaign()) : [],
  );
  readonly activeArc = computed(() => {
    const selection = this.selection();
    return (
      this.arcs().find(
        ({ id }) => selection.campaignId === this.campaignId() && selection.arcId === id,
      ) ?? this.arcs()[0]
    );
  });
  readonly pages = computed(() => Math.ceil((this.activeArc()?.sessions.length ?? 0) / PAGE_SIZE));
  readonly page = computed(() => {
    const selection = this.selection();
    return selection.campaignId === this.campaignId() && selection.arcId === this.activeArc()?.id
      ? Math.min(selection.page, Math.max(0, this.pages() - 1))
      : 0;
  });
  readonly visibleSessions = computed(() => {
    const start = this.page() * PAGE_SIZE;
    return this.activeArc()?.sessions.slice(start, start + PAGE_SIZE) ?? [];
  });

  selectArc(arcId: string): void {
    this.selection.set({ campaignId: this.campaignId() ?? '', arcId, page: 0 });
  }

  changePage(change: number): void {
    const arc = this.activeArc();
    const page = this.page() + change;
    if (arc && page >= 0 && page < this.pages()) {
      this.selection.set({ campaignId: this.campaignId() ?? '', arcId: arc.id, page });
    }
  }

  arcTitle(arc: TimelineArc): string {
    return (
      this.locale.resolve(arc.title) ||
      this.uiText.text(
        arc.id === 'prologue' ? 'chronicle.timeline.prologueArc' : 'chronicle.timeline.defaultArc',
      )
    );
  }

  sessionLabel(session: Session): string {
    return this.uiText.text(
      session.sessionNumber === 0
        ? 'chronicle.timeline.prologueArc'
        : 'chronicle.common.sessionNumber',
      { number: session.sessionNumber },
    );
  }
}
