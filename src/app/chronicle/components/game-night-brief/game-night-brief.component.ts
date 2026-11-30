import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, type Signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { SfxHoverDirective } from '@guild/directives/sfxHover.directive';
import { catchUpPartyQuests, gameNightCharacterQuests } from '@guild/models/quest.model';
import { type Session } from '@guild/models/session.model';
import { CampaignService } from '@guild/services/campaign.service';
import { DataService } from '@guild/services/data.service';
import { CampaignLocaleService } from '@guild/services/campaignLocale.service';
import { MyCharacterService } from '@guild/services/myCharacter.service';
import { UiTextService } from '@guild/services/uiText.service';

interface GameNightBrief {
  readonly latestSessionId: string;
  readonly latestSessionTitle: string;
  readonly latestSessionDate: string;
  readonly latestEvent: string;
  readonly currentLocation: string;
  readonly storySoFar: string;
  readonly characterId: string | undefined;
  readonly characterName: string | undefined;
  readonly characterThread: string | undefined;
}

/** Evidence-linked context shown before the chronological session archive. */
@Component({
  selector: 'app-game-night-brief',
  standalone: true,
  imports: [NgTemplateOutlet, RouterLink, SfxHoverDirective],
  templateUrl: './game-night-brief.component.html',
  styleUrl: './game-night-brief.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GameNightBriefComponent {
  private readonly dataService = inject(DataService);
  private readonly campaignService = inject(CampaignService);
  private readonly campaignLocale = inject(CampaignLocaleService);
  private readonly myCharacter = inject(MyCharacterService);
  readonly uiText = inject(UiTextService);
  readonly campaignId = this.campaignService.activeCampaignId;
  readonly party = this.dataService.characters;
  readonly selectedCharacterId = this.myCharacter.characterId;
  readonly partyQuests = computed(() => catchUpPartyQuests(this.dataService.quests()));
  readonly personalQuests = computed(() =>
    gameNightCharacterQuests(this.dataService.quests(), this.selectedCharacterId()),
  );

  private readonly latestSession: Signal<Session | undefined> = computed(() => {
    const sessions = this.dataService.sortedSessions();
    return sessions.length > 0 ? sessions[sessions.length - 1] : undefined;
  });

  /** Derives the brief from public campaign records; it never reads protected fields. */
  readonly brief: Signal<GameNightBrief | undefined> = computed(() => {
    const session = this.latestSession();
    const campaign = this.dataService.campaign();
    if (session === undefined || campaign === undefined) {
      return undefined;
    }

    const spotlight =
      this.myCharacter.character() ??
      this.dataService.characters().find((character) => character.diary.length > 0) ??
      this.dataService.characters()[0];
    const latestEvent = session.keyEvents.at(-1)?.description ?? session.summary;

    return {
      latestSessionId: session.id,
      latestSessionTitle: this.campaignLocale.resolve(session.title),
      latestSessionDate: session.date,
      latestEvent: this.campaignLocale.resolve(latestEvent),
      currentLocation: this.campaignLocale.resolve(session.location),
      storySoFar: this.campaignLocale.resolve(campaign.storySoFar),
      characterId: spotlight?.id,
      characterName: spotlight?.name,
      characterThread:
        spotlight === undefined
          ? undefined
          : this.campaignLocale.resolve(spotlight.publicProfile.bonds),
    };
  });
}
