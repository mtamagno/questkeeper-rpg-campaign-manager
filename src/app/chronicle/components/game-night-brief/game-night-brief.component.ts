import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  model,
  signal,
  type Signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { SfxHoverDirective } from '@guild/directives/sfxHover.directive';
import { catchUpPartyQuests, gameNightCharacterQuests } from '@guild/models/quest.model';
import { type Session } from '@guild/models/session.model';
import { CampaignService } from '@guild/services/campaign.service';
import { DataService } from '@guild/services/data.service';
import { CampaignLocaleService } from '@guild/services/campaignLocale.service';
import { MyCharacterService } from '@guild/services/myCharacter.service';
import { UiTextService } from '@guild/services/uiText.service';
import { printRegion } from '@guild/utils/printRegion';

interface GameNightBrief {
  readonly campaignName: string;
  readonly latestSessionId: string;
  readonly latestSessionTitle: string;
  readonly latestSessionDate: string;
  readonly latestEvent: string;
  readonly recentEvents: readonly string[];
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
  private readonly document = inject(DOCUMENT);
  private readonly wakeLockApi = this.document.defaultView?.navigator.wakeLock;
  private wakeLock: WakeLockSentinel | undefined;
  private wakeRequest = 0;
  readonly tableMode = model(false);
  readonly canKeepAwake = this.wakeLockApi !== undefined;
  readonly wakeState = signal<'off' | 'pending' | 'active' | 'paused'>('off');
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

    const selectedCharacter = this.myCharacter.character();
    const latestEvent = session.keyEvents.at(-1)?.description ?? session.summary;

    return {
      campaignName: this.campaignLocale.resolve(campaign.name),
      latestSessionId: session.id,
      latestSessionTitle: this.campaignLocale.resolve(session.title),
      latestSessionDate: session.date,
      latestEvent: this.campaignLocale.resolve(latestEvent),
      recentEvents: session.keyEvents
        .slice(-3)
        .map((event) => this.campaignLocale.resolve(event.description))
        .filter(Boolean),
      currentLocation: this.campaignLocale.resolve(session.location),
      storySoFar: this.campaignLocale.resolve(campaign.storySoFar),
      characterId: selectedCharacter?.id,
      characterName: selectedCharacter?.name,
      characterThread:
        selectedCharacter === undefined
          ? undefined
          : this.campaignLocale.resolve(selectedCharacter.publicProfile.bonds),
    };
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.releaseWakeLock());
  }

  printPacket(region: HTMLElement): void {
    printRegion(this.document, region);
  }

  toggleTableMode(): void {
    this.tableMode.update((active) => !active);
    if (!this.tableMode()) this.releaseWakeLock();
  }

  async toggleWakeLock(): Promise<void> {
    if (this.wakeLock) {
      this.releaseWakeLock();
      return;
    }
    if (!this.wakeLockApi || !this.tableMode() || this.wakeState() === 'pending') return;

    const request = ++this.wakeRequest;
    this.wakeState.set('pending');
    try {
      const lock = await this.wakeLockApi.request('screen');
      if (request !== this.wakeRequest) {
        await lock.release();
        return;
      }
      if (lock.released) {
        this.wakeState.set('paused');
        return;
      }
      this.wakeLock = lock;
      this.wakeState.set('active');
      lock.addEventListener(
        'release',
        () => {
          if (this.wakeLock !== lock) return;
          this.wakeLock = undefined;
          this.wakeState.set('paused');
        },
        { once: true },
      );
    } catch {
      if (request === this.wakeRequest) this.wakeState.set('paused');
    }
  }

  private releaseWakeLock(): void {
    this.wakeRequest++;
    const lock = this.wakeLock;
    this.wakeLock = undefined;
    this.wakeState.set('off');
    void lock?.release().catch(() => undefined);
  }
}
