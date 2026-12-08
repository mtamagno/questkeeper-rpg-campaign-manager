/**
 * Relationship detail page — shows the full history between two characters/NPCs.
 * Displays shared events timeline, quotes, and relationship evolution.
 * Route: /relationships/:sourceId/:targetId
 */

import { Component, ChangeDetectionStrategy, inject, computed, type Signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';

import { DataService } from '@guild/services/data.service';
import { UiTextService } from '@guild/services/uiText.service';
import { CampaignService } from '@guild/services/campaign.service';
import { CampaignLocaleService } from '@guild/services/campaignLocale.service';
import {
  type Relationship,
  type SharedEvent,
  type RelationshipQuote,
  type RelationshipEvolution,
  type RelationshipHistoryEntry,
  type RelationshipPromiseChange,
  type SharedRelationshipMemory,
  type RelationshipFeeling,
  PARTY_PERCEPTION_LABELS,
  RELATIONSHIP_TYPE_LABELS,
} from '@guild/models/relationship.model';
import { type Character, type ImageRef } from '@guild/models/character.model';
import { type Npc } from '@guild/models/npc.model';
import { getNpcDisplayName } from '@guild/utils/npcDisplay';
import { BilingualTextPipe } from '@guild/components/bilingual-text/bilingual-text.pipe';
import { LanguageToggleComponent } from '@guild/components/language-toggle/language-toggle.component';
import { DiceLoaderComponent } from '@guild/components/dice-loader/dice-loader.component';

/** Resolved entity info for display in the header. */
interface EntityInfo {
  readonly id: string;
  readonly name: string;
  readonly avatar: ImageRef;
  readonly profileImageUrl: string | undefined;
}

interface ResolvedRelationshipPerspective {
  readonly entity: EntityInfo;
  readonly feelings: ReadonlyArray<RelationshipFeeling>;
}

/**
 * Shows the detailed history of a relationship between two entities.
 * Loads data from route params :sourceId and :targetId.
 */
@Component({
  selector: 'app-relationship-detail',
  standalone: true,
  imports: [RouterLink, BilingualTextPipe, LanguageToggleComponent, DiceLoaderComponent],
  templateUrl: './relationship-detail.component.html',
  styleUrl: './relationship-detail.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RelationshipDetailComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly dataService = inject(DataService);
  readonly uiText = inject(UiTextService);
  private readonly campaignService = inject(CampaignService);
  private readonly campaignLocale = inject(CampaignLocaleService);

  /** Stable five-step scale shared by every feeling-strength meter. */
  readonly feelingScale = [1, 2, 3, 4, 5] as const;

  /** Active campaign ID for building route links. */
  readonly campaignId: Signal<string | undefined> = this.campaignService.activeCampaignId;

  /** Source entity ID from route. */
  private readonly sourceId: Signal<string | undefined> = toSignal(
    this.route.paramMap.pipe(map((params) => params.get('sourceId') ?? undefined)),
  );

  /** Target entity ID from route. */
  private readonly targetId: Signal<string | undefined> = toSignal(
    this.route.paramMap.pipe(map((params) => params.get('targetId') ?? undefined)),
  );

  /** The relationship data. */
  readonly relationship: Signal<Relationship | undefined> = computed(() => {
    const source = this.sourceId();
    const target = this.targetId();
    if (source === undefined || target === undefined) {
      return undefined;
    }
    return this.dataService.getRelationshipBetween(source, target)();
  });

  /** Localized relationship type label. */
  readonly relationshipTypeLabel: Signal<string> = computed(() => {
    const rel = this.relationship();
    if (rel === undefined) {
      return '';
    }
    const label = RELATIONSHIP_TYPE_LABELS[rel.type];
    return this.campaignLocale.resolve(label);
  });

  /** Localized evidence level for the party's public reading of the relationship. */
  readonly partyPerceptionLabel: Signal<string> = computed(() => {
    const perception = this.relationship()?.partyPerception;
    return perception === undefined
      ? ''
      : this.campaignLocale.resolve(PARTY_PERCEPTION_LABELS[perception.certainty]);
  });

  /** Source entity info (character or NPC). */
  readonly sourceEntity: Signal<EntityInfo | undefined> = computed(() => {
    const rel = this.relationship();
    if (rel === undefined) {
      return undefined;
    }
    return this.resolveEntity(rel.sourceId);
  });

  /** Target entity info (character or NPC). */
  readonly targetEntity: Signal<EntityInfo | undefined> = computed(() => {
    const rel = this.relationship();
    if (rel === undefined) {
      return undefined;
    }
    return this.resolveEntity(rel.targetId);
  });

  private readonly router = inject(Router);
  private readonly query = toSignal(this.route.queryParamMap);
  readonly historySessions = computed(() => {
    const bond = this.relationship();
    if (!bond) return [];
    const ids = new Set(
      [
        ...(bond.sharedEvents ?? []),
        ...(bond.quotes ?? []),
        ...(bond.history ?? []),
        ...(bond.evolution ?? []),
        ...(bond.promiseHistory ?? []),
        ...(bond.sharedMemories ?? []),
      ].map((row) => row.sessionId),
    );
    return this.dataService
      .sessions()
      .filter((session) => ids.has(session.id))
      .sort((a, b) => a.sessionNumber - b.sessionNumber);
  });
  readonly selectedSession = computed(() =>
    this.historySessions().find((session) => session.id === this.query()?.get('session')),
  );
  readonly hasHistory = computed(() => {
    const bond = this.relationship();
    return (
      !!bond &&
      [
        bond.sharedEvents,
        bond.quotes,
        bond.history,
        bond.evolution,
        bond.promiseHistory,
        bond.sharedMemories,
      ].some((entries) => entries?.length)
    );
  });
  readonly readingHistory = computed(
    () =>
      this.hasHistory() && (this.query()?.get('view') === 'history' || !!this.selectedSession()),
  );

  selectSession(id: string): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParamsHandling: 'merge',
      queryParams: { view: 'history', session: id || null },
    });
  }
  private inSession<T extends { readonly sessionId: string }>(
    entries: readonly T[] | undefined,
  ): readonly T[] {
    const selected = this.selectedSession();
    return selected
      ? (entries ?? []).filter((entry) => entry.sessionId === selected.id)
      : (entries ?? []);
  }

  /** Shared events, if any. */
  readonly sharedEvents: Signal<ReadonlyArray<SharedEvent>> = computed(() =>
    this.inSession(this.relationship()?.sharedEvents),
  );

  /** Quotes, if any. */
  readonly quotes: Signal<ReadonlyArray<RelationshipQuote>> = computed(() =>
    this.inSession(this.relationship()?.quotes),
  );

  /** Evolution notes, if any. */
  readonly evolution: Signal<ReadonlyArray<RelationshipEvolution>> = computed(() =>
    this.inSession(this.relationship()?.evolution),
  );

  /** Session-linked emotional snapshots, ordered as authored. */
  readonly history: Signal<ReadonlyArray<RelationshipHistoryEntry>> = computed(() =>
    this.inSession(this.relationship()?.history),
  );

  /** Dated changes to stable promises between the participants. */
  readonly promiseHistory: Signal<ReadonlyArray<RelationshipPromiseChange>> = computed(() =>
    this.inSession(this.relationship()?.promiseHistory),
  );

  /** Published shared memories anchored to this relationship and a canonical session. */
  readonly sharedMemories: Signal<ReadonlyArray<SharedRelationshipMemory>> = computed(() =>
    this.inSession(this.relationship()?.sharedMemories),
  );

  /** Directional emotional readings, resolved to the person who holds them. */
  readonly perspectives: Signal<ReadonlyArray<ResolvedRelationshipPerspective>> = computed(() => {
    const perspectives = this.relationship()?.perspectives ?? [];
    return perspectives.flatMap((perspective) => {
      const entity = this.resolveEntity(perspective.entityId);
      return entity === undefined ? [] : [{ entity, feelings: perspective.feelings }];
    });
  });

  /** Whether data is still loading. */
  readonly isLoading: Signal<boolean> = this.dataService.isLoading;

  /**
   * Resolves the name of a speaker by their entity ID.
   * @param speakerId - The entity ID of the speaker.
   * @returns The entity's display name.
   */
  getSpeakerName(speakerId: string): string {
    const entity = this.resolveEntity(speakerId);
    return entity?.name ?? speakerId;
  }

  /**
   * Formats a relationship type for bilingual display.
   * @param type - The relationship type to format.
   * @returns Localized type label.
   */
  formatEvolutionType(type: string): string {
    const labels = RELATIONSHIP_TYPE_LABELS;
    const label = labels[type as keyof typeof labels];
    if (label === undefined) {
      return type;
    }
    return this.campaignLocale.resolve(label);
  }

  /** Keeps author-provided feeling ratings inside the documented five-step scale. */
  normalizeFeelingIntensity(value: number): number {
    return Math.min(5, Math.max(1, Math.round(value)));
  }

  /** Keeps relationship-history dimensions inside their documented zero-to-five range. */
  normalizeHistoryValue(value: number | undefined): number {
    return Math.min(5, Math.max(0, Math.round(value ?? 0)));
  }

  /**
   * Resolves an entity ID to its display info (name + avatar).
   * Searches both characters and NPCs.
   * @param entityId - The character or NPC ID.
   * @returns Entity info or undefined if not found.
   */
  private resolveEntity(entityId: string): EntityInfo | undefined {
    const character: Character | undefined = this.dataService.getCharacterById(entityId)();
    if (character !== undefined) {
      return {
        id: character.id,
        name: character.name,
        avatar: character.avatar,
        profileImageUrl: character.profileImageUrl,
      };
    }

    const npc: Npc | undefined = this.dataService.getNpcById(entityId)();
    if (npc !== undefined) {
      return {
        id: npc.id,
        name: getNpcDisplayName(
          npc,
          this.campaignLocale.currentLocale(),
          this.campaignLocale.registry(),
        ),
        avatar: npc.avatar,
        profileImageUrl: npc.profileImageUrl,
      };
    }

    return undefined;
  }
}
