/**
 * Story So Far page — a compact cumulative recap across all sessions.
 * Reads the optional `storySoFar` snippet from each session and renders them
 * in chronological order. Each snippet is kept short (a few lines) so that
 * the whole page stays around ~20 lines total of dense, spoiler-free narrative.
 */

import { DOCUMENT } from '@angular/common';
import {
  Component,
  ChangeDetectionStrategy,
  inject,
  computed,
  signal,
  type Signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { DataService } from '@guild/services/data.service';
import { CampaignService } from '@guild/services/campaign.service';
import { CampaignLocaleService } from '@guild/services/campaignLocale.service';
import { UiTextService } from '@guild/services/uiText.service';
import { LanguageToggleComponent } from '@guild/components/language-toggle/language-toggle.component';
import { DiceLoaderComponent } from '@guild/components/dice-loader/dice-loader.component';
import { BilingualTextPipe } from '@guild/components/bilingual-text/bilingual-text.pipe';
import { AccordionComponent } from '@guild/components/accordion/accordion.component';
import { type BilingualText } from '@guild/models/language.model';
import { type Session } from '@guild/models/session.model';
import { type Campaign } from '@guild/models/campaign.model';
import { catchUpPartyQuests } from '@guild/models/quest.model';
import { resolveNarrativeMood, type NarrativeMood } from '@guild/models/narrativeMood.model';

/** A session entry that has a populated `storySoFar` snippet. */
interface StorySoFarEntry {
  readonly id: string;
  readonly sessionNumber: number;
  readonly title: BilingualText;
  readonly date: string;
  readonly storySoFar: BilingualText;
  readonly mood: NarrativeMood;
}

type RecapPanel = 'recap' | 'latest' | 'quests';

/**
 * Selects only sessions that have a non-empty `storySoFar` recap.
 * @param sessions - All sessions in chronological order.
 * @returns Entries ready to render, preserving order.
 */
function selectRecapEntries(
  campaign: Campaign | undefined,
  sessions: ReadonlyArray<Session>,
): ReadonlyArray<StorySoFarEntry> {
  const entries: StorySoFarEntry[] = [];
  for (const session of sessions) {
    const recap = session.storySoFar;
    if (recap !== undefined && Object.values(recap).some((value) => value.trim().length > 0)) {
      entries.push({
        id: session.id,
        sessionNumber: session.sessionNumber,
        title: session.title,
        date: session.date,
        storySoFar: recap,
        mood: resolveNarrativeMood(campaign, sessions, session, 'storySoFar'),
      });
    }
  }
  return entries;
}

@Component({
  selector: 'app-story-so-far',
  standalone: true,
  imports: [
    LanguageToggleComponent,
    BilingualTextPipe,
    AccordionComponent,
    DiceLoaderComponent,
    RouterLink,
  ],
  templateUrl: './story-so-far.component.html',
  styleUrl: './story-so-far.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:fullscreenchange)': 'updateFullscreenState()' },
})
export class StorySoFarComponent {
  private readonly dataService = inject(DataService);
  private readonly campaignLocale = inject(CampaignLocaleService);
  private readonly document = inject(DOCUMENT);
  private readonly queryParams = toSignal(inject(ActivatedRoute).queryParamMap);
  readonly campaignId = inject(CampaignService).activeCampaignId;
  readonly uiText = inject(UiTextService);

  readonly isLoading: Signal<boolean> = this.dataService.isLoading;
  private readonly view = computed(() => this.queryParams()?.get('view'));
  readonly isPresentation = computed(() => this.view() === 'previously-on');
  readonly isCatchUp = computed(() => this.view() === 'catch-up' || this.isPresentation());
  readonly viewTitle = computed(() =>
    this.isPresentation()
      ? 'chronicle.catchUp.presentation'
      : this.isCatchUp()
        ? 'chronicle.catchUp.title'
        : 'chronicle.storySoFar.title',
  );
  readonly latestSession = computed(() => this.dataService.sortedSessions().at(-1));
  readonly activePartyQuests = computed(() => catchUpPartyQuests(this.dataService.quests()));
  readonly catchUpRecap = computed(() => {
    const campaign = this.campaignRecap();
    const chapter = this.latestSession()?.storySoFar;
    return (
      this.campaignLocale.resolve(campaign).trim() || this.campaignLocale.resolve(chapter).trim()
    );
  });
  private readonly requestedSlide = signal(0);
  readonly presentationPanels = computed<ReadonlyArray<RecapPanel>>(() => {
    const panels: RecapPanel[] = [];
    if (this.catchUpRecap()) panels.push('recap');
    if (this.latestSession()) panels.push('latest');
    if (this.activePartyQuests().length > 0) panels.push('quests');
    return panels.length > 0 ? panels : ['latest'];
  });
  readonly slideIndex = computed(() =>
    Math.min(this.requestedSlide(), this.presentationPanels().length - 1),
  );
  readonly fullscreenAvailable = this.document.fullscreenEnabled;
  readonly fullscreen = signal(false);
  readonly fullscreenError = signal(false);

  showPanel(panel: RecapPanel): boolean {
    return !this.isPresentation() || this.presentationPanels()[this.slideIndex()] === panel;
  }

  changeSlide(offset: number): void {
    this.requestedSlide.set(
      Math.max(0, Math.min(this.slideIndex() + offset, this.presentationPanels().length - 1)),
    );
  }

  restartPresentation(): void {
    this.requestedSlide.set(0);
  }

  onPresentationKey(event: KeyboardEvent): void {
    if (!this.isPresentation() || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    this.changeSlide(event.key === 'ArrowLeft' ? -1 : 1);
  }

  updateFullscreenState(): void {
    this.fullscreen.set(this.document.fullscreenElement !== null);
  }

  async toggleFullscreen(canvas: HTMLElement): Promise<void> {
    this.fullscreenError.set(false);
    try {
      if (this.document.fullscreenElement === canvas) await this.document.exitFullscreen();
      else await canvas.requestFullscreen();
    } catch {
      this.fullscreenError.set(true);
    }
  }

  /** Cumulative campaign-wide recap shown at the top of the page. */
  readonly campaignRecap: Signal<BilingualText | undefined> = computed(
    () => this.dataService.campaign()?.storySoFar,
  );

  readonly campaignMood: Signal<NarrativeMood> = computed(() =>
    resolveNarrativeMood(this.dataService.campaign(), this.dataService.sortedSessions()),
  );

  readonly entries: Signal<ReadonlyArray<StorySoFarEntry>> = computed(() =>
    selectRecapEntries(this.dataService.campaign(), this.dataService.sortedSessions()),
  );

  /**
   * Builds the localized accordion title for a session entry.
   * @param entry - The session recap entry.
   * @returns A plain string usable as accordion title.
   */
  readonly entryAccordionTitle = (entry: StorySoFarEntry): string => {
    const localizedTitle = this.campaignLocale.resolve(entry.title);
    if (entry.sessionNumber === 0) {
      return this.uiText.text('chronicle.common.prologueTitle', { title: localizedTitle });
    }
    return this.uiText.text('chronicle.common.sessionTitle', {
      number: entry.sessionNumber,
      title: localizedTitle,
    });
  };
}
