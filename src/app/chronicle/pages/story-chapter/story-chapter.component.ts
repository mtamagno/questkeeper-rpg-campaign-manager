/**
 * Story chapter page — displays a session's prose narrative
 * in book-style typography (serif, wide margins, elegant layout).
 * Supports inline session images positioned between prose sections.
 */

import { NgTemplateOutlet } from '@angular/common';
import {
  Component,
  ChangeDetectionStrategy,
  inject,
  computed,
  linkedSignal,
  type Signal,
} from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { fromEvent, map } from 'rxjs';

import { DataService } from '@guild/services/data.service';
import { CampaignService } from '@guild/services/campaign.service';
import { CampaignLocaleService } from '@guild/services/campaignLocale.service';
import { UiTextService } from '@guild/services/uiText.service';
import { toDisplayUrl } from '@guild/services/imageUrl.service';
import { LanguageToggleComponent } from '@guild/components/language-toggle/language-toggle.component';
import { DiceLoaderComponent } from '@guild/components/dice-loader/dice-loader.component';
import { ImageLightboxComponent } from '@guild/components/image-lightbox/image-lightbox.component';
import { type ImageRef } from '@guild/models/character.model';
import { BilingualTextPipe } from '@guild/components/bilingual-text/bilingual-text.pipe';
import { type Session, type SessionImage } from '@guild/models/session.model';
import { resolveNarrativeMood } from '@guild/models/narrativeMood.model';

/** Regex to split prose HTML at &lt;hr&gt; scene breaks. */
const PROSE_SECTION_SEPARATOR = /<hr\s*\/?>/gi;

/** Keep short passages above their art so a float never dominates the scene. */
const MIN_WRAP_TEXT_LENGTH = 500;

interface ProseChunk {
  readonly html: string;
  readonly leadImage?: SessionImage;
  readonly followingImages: ReadonlyArray<SessionImage>;
}

/**
 * Groups session images by their `afterSection` index.
 * @param images - The session images array.
 * @returns A record mapping section index to its images.
 */
function groupImagesBySection(
  images: ReadonlyArray<SessionImage>,
): Readonly<Record<number, ReadonlyArray<SessionImage>>> {
  const result: Record<number, Array<SessionImage>> = {};
  for (const image of images) {
    if (image.afterSection !== undefined) {
      const existing = result[image.afterSection];
      if (existing !== undefined) {
        existing.push(image);
      } else {
        result[image.afterSection] = [image];
      }
    }
  }
  return result;
}

/**
 * Renders a single session's prose narrative as a literary chapter.
 * Loads session by route param `:id` and displays the `prose` field
 * with inline images positioned between prose sections.
 */
@Component({
  selector: 'app-story-chapter',
  standalone: true,
  imports: [
    RouterLink,
    NgTemplateOutlet,
    LanguageToggleComponent,
    BilingualTextPipe,
    DiceLoaderComponent,
    ImageLightboxComponent,
  ],
  templateUrl: './story-chapter.component.html',
  styleUrl: './story-chapter.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StoryChapterComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly dataService = inject(DataService);
  private readonly campaignService = inject(CampaignService);
  private readonly campaignLocale = inject(CampaignLocaleService);
  private readonly wideChapter = window.matchMedia('screen and (min-width: 1200px)');
  private readonly canWrap = toSignal(
    fromEvent<MediaQueryListEvent>(this.wideChapter, 'change').pipe(map((event) => event.matches)),
    { initialValue: this.wideChapter.matches },
  );
  readonly uiText = inject(UiTextService);

  /** Active campaign ID for building route links. */
  readonly campaignId: Signal<string | undefined> = this.campaignService.activeCampaignId;

  /** Session ID from route params. */
  private readonly sessionId: Signal<string | undefined> = toSignal(
    this.route.paramMap.pipe(map((params) => params.get('id') ?? undefined)),
  );

  /** The loaded session data. */
  readonly session: Signal<Session | undefined> = computed(() => {
    const id = this.sessionId();
    if (id === undefined) {
      return undefined;
    }
    return this.dataService.getSessionById(id)();
  });

  private readonly query = toSignal(this.route.queryParamMap);
  readonly linkedEvent = computed(() => {
    const value = this.query()?.get('event');
    if (!value || !/^[1-9]\d*$/.test(value) || !this.dataService.isCurrentCampaignLoaded()) {
      return undefined;
    }
    return this.session()?.keyEvents[Number(value) - 1];
  });

  /** Whether data is still loading. */
  readonly isLoading: Signal<boolean> = this.dataService.isLoading;

  readonly chapterMood = computed(() =>
    resolveNarrativeMood(
      this.dataService.campaign(),
      this.dataService.sortedSessions(),
      this.session(),
    ),
  );

  readonly proseMood = computed(() =>
    resolveNarrativeMood(
      this.dataService.campaign(),
      this.dataService.sortedSessions(),
      this.session(),
      'prose',
    ),
  );

  /** Full localized chapter label; session zero is the prologue. */
  readonly chapterHeading: Signal<string> = computed(() => {
    const session = this.session();
    if (session === undefined) {
      return '';
    }
    if (session.sessionNumber === 0) {
      return this.uiText.text('chronicle.common.prologue');
    }
    return this.uiText.text('chronicle.chapter.heading', {
      number: toRomanNumeral(session.sessionNumber),
    });
  });

  /** Prose split into sections at scene breaks, paired with inline images. */
  readonly proseChunks: Signal<ReadonlyArray<ProseChunk>> = computed(() => {
    const session = this.session();
    if (session?.prose === undefined) {
      return [];
    }
    const sections = this.campaignLocale.resolve(session.prose).split(PROSE_SECTION_SEPARATOR);
    const imagesBySection = groupImagesBySection(session.images ?? []);
    const canWrap = this.canWrap();

    return sections.map((html, index) => {
      const images = imagesBySection[index] ?? [];
      if (
        canWrap &&
        images.length > 0 &&
        html.replace(/<[^>]*>/g, '').trim().length >= MIN_WRAP_TEXT_LENGTH
      ) {
        return { html, leadImage: images[0], followingImages: images.slice(1) };
      }
      return { html, followingImages: images };
    });
  });

  /** Images without a section placement — shown in the gallery at the end. */
  readonly galleryImages: Signal<ReadonlyArray<SessionImage>> = computed(() => {
    const session = this.session();
    if (session?.images === undefined) {
      return [];
    }
    return session.images.filter((image) => image.afterSection === undefined);
  });

  private readonly chapterImages = computed(() => [
    ...this.proseChunks().flatMap(({ leadImage, followingImages }) =>
      leadImage ? [leadImage, ...followingImages] : followingImages,
    ),
    ...this.galleryImages(),
  ]);

  readonly lightboxImages = computed<ReadonlyArray<ImageRef>>(() =>
    this.chapterImages().map(({ url, alt, caption }) => ({
      url,
      alt: this.campaignLocale.resolve(alt),
      caption: caption ? this.campaignLocale.resolve(caption) : undefined,
    })),
  );
  readonly lightboxIndex = linkedSignal({ source: this.session, computation: () => -1 });

  previewUrl(url: string): string {
    return /\.(?:png|jpe?g|webp)$/i.test(url) ? toDisplayUrl(url) : url;
  }

  openImage(image: SessionImage): void {
    this.lightboxIndex.set(this.chapterImages().indexOf(image));
  }
}

/**
 * Converts a number (1-20) to a Roman numeral string.
 * @param value - The positive integer to convert.
 * @returns The Roman numeral representation.
 */
function toRomanNumeral(value: number): string {
  const numerals: ReadonlyArray<readonly [number, string]> = [
    [10, 'X'],
    [9, 'IX'],
    [5, 'V'],
    [4, 'IV'],
    [1, 'I'],
  ];
  let result = '';
  let remaining = value;
  for (const [threshold, symbol] of numerals) {
    while (remaining >= threshold) {
      result += symbol;
      remaining -= threshold;
    }
  }
  return result;
}
