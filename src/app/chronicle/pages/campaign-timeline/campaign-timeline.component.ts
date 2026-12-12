import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { LanguageToggleComponent } from '@guild/components/language-toggle/language-toggle.component';
import type { Session } from '@guild/models/session.model';
import { CampaignService } from '@guild/services/campaign.service';
import { CampaignLocaleService } from '@guild/services/campaignLocale.service';
import { DataService } from '@guild/services/data.service';
import { UiTextService } from '@guild/services/uiText.service';

import { arcCompleted, campaignTimeline, type TimelineArc } from '../../utils/campaign-timeline';
import { timelineReferences, type TimelineLink } from '../../utils/timeline-references';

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
  readonly linkLabelKeys = {
    character: 'campaignSearch.groups.character',
    npc: 'campaignSearch.groups.npc',
    location: 'campaignSearch.groups.location',
    clue: 'mapDetail.discoveries',
    quest: 'campaignSearch.groups.quest',
    relationship: 'commandBar.routeLabels.relationships',
  } as const;
  private readonly query = toSignal(inject(ActivatedRoute).queryParamMap);
  private readonly requestedSession = computed(() => this.query()?.get('session'));
  private readonly selection = signal({ campaignId: '', arcId: '', page: 0, target: '' });
  private readonly activeSelection = computed(() => {
    const selection = this.selection();
    return selection.campaignId === this.campaignId() &&
      selection.target === (this.requestedSession() ?? '')
      ? selection
      : undefined;
  });

  readonly arcs = computed(() =>
    this.loaded() ? campaignTimeline(this.data.sessions(), this.data.campaign()) : [],
  );
  private readonly requested = computed(() => {
    const sessionId = this.requestedSession();
    if (!sessionId) return undefined;
    for (const arc of this.arcs()) {
      const index = arc.sessions.findIndex(({ id }) => id === sessionId);
      if (index >= 0) return { arc, page: Math.floor(index / PAGE_SIZE) };
    }
    return undefined;
  });
  readonly activeArc = computed(() => {
    const selection = this.activeSelection();
    return (
      this.arcs().find(({ id }) => selection?.arcId === id) ??
      this.requested()?.arc ??
      this.arcs()[0]
    );
  });
  readonly pages = computed(() => Math.ceil((this.activeArc()?.sessions.length ?? 0) / PAGE_SIZE));
  readonly page = computed(() => {
    const selection = this.activeSelection();
    return selection && selection.arcId === this.activeArc()?.id
      ? Math.min(selection.page, Math.max(0, this.pages() - 1))
      : (this.requested()?.page ?? 0);
  });
  readonly visibleSessions = computed(() => {
    const start = this.page() * PAGE_SIZE;
    return this.activeArc()?.sessions.slice(start, start + PAGE_SIZE) ?? [];
  });
  readonly references = computed<ReadonlyMap<string, ReadonlyArray<TimelineLink>>>(() => {
    const id = this.campaignId();
    if (!id || !this.loaded()) return new Map();
    return timelineReferences(
      id,
      this.visibleSessions().map(({ id: sessionId }) => sessionId),
      {
        characters: this.data.characters(),
        npcs: this.data.npcs(),
        maps: this.data.maps(),
        quests: this.data.quests(),
        relationships: [...this.data.partyRelationships(), ...this.data.npcRelationships()],
      },
      (value) => this.locale.resolve(value),
    );
  });

  selectArc(arcId: string): void {
    this.selectPage(arcId, 0);
  }

  changePage(change: number): void {
    const arc = this.activeArc();
    const page = this.page() + change;
    if (arc && page >= 0 && page < this.pages()) {
      this.selectPage(arc.id, page);
    }
  }

  private selectPage(arcId: string, page: number): void {
    this.selection.set({
      campaignId: this.campaignId() ?? '',
      arcId,
      page,
      target: this.requestedSession() ?? '',
    });
  }

  arcState(arc: TimelineArc): string {
    return this.uiText.text(
      arcCompleted(arc, this.arcs(), this.data.campaign())
        ? 'chronicle.timeline.finished'
        : 'campaignSelector.inProgress',
    );
  }

  arcTitle(arc: TimelineArc): string {
    return (
      this.locale.resolve(arc.title) ||
      this.uiText.text(
        arc.id === 'prologue' ? 'chronicle.common.prologue' : 'chronicle.timeline.defaultArc',
      )
    );
  }

  sessionLabel(session: Session): string {
    return this.uiText.text(
      session.sessionNumber === 0 ? 'chronicle.common.prologue' : 'chronicle.common.sessionNumber',
      { number: session.sessionNumber },
    );
  }
}
