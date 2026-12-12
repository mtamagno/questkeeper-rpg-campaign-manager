/**
 * Campaign metadata model.
 */

import {
  type BilingualText,
  type CampaignLocaleRegistry,
  type LocalizedText,
} from '@guild/models/language.model';
import { type CampaignGameSystem } from '@guild/models/rulesetProfile.model';
import { type CampaignNarrativeMood } from '@guild/models/narrativeMood.model';

export interface CampaignTimelineArc {
  readonly completed?: boolean;
  readonly startsAtSessionId: string;
  readonly title: LocalizedText;
}

/** Top-level campaign information. */
export interface Campaign {
  /** Versioned authored-content locale contract. */
  readonly localeRegistry?: CampaignLocaleRegistry;
  /** Content language codes available for this campaign. */
  readonly languages?: ReadonlyArray<string>;
  /** Preferred language when a visitor has no compatible saved choice. */
  readonly defaultLanguage?: string;
  readonly name: BilingualText;
  readonly description: BilingualText;
  readonly edition: string;
  readonly gameSystem?: CampaignGameSystem;
  readonly startDate: string;
  readonly dungeonMaster: string;
  readonly partyName: string;
  /** Hero images displayed on the campaign homepage (campaign-relative paths). */
  readonly heroImages: ReadonlyArray<string>;
  /**
   * Cumulative campaign-wide recap shown at the top of the Story So Far page.
   * A short, dense, spoiler-free digest of every session played so far.
   * Must be updated every time a session's prose is written or modified.
   */
  readonly storySoFar?: BilingualText;
  /** Optional semantic presentation; phases activate only from published session IDs. */
  readonly narrativeMood?: CampaignNarrativeMood;
  /** Published final chapter selected explicitly by the GM. */
  readonly epilogueSessionId?: string;
  /** Optional editorial groupings. Only a published starting session activates an arc. */
  readonly timelineArcs?: ReadonlyArray<CampaignTimelineArc>;
}
