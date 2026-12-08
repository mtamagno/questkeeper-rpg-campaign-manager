/**
 * NPC detail page — shows profile, gallery for non-player characters.
 * Simpler than PC pages: no password protection, no character sheet.
 */

import {
  Component,
  ChangeDetectionStrategy,
  inject,
  computed,
  signal,
  effect,
  type Signal,
} from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';

import { DataService } from '@guild/services/data.service';
import { CampaignService } from '@guild/services/campaign.service';
import { CampaignLocaleService } from '@guild/services/campaignLocale.service';
import { UiTextService } from '@guild/services/uiText.service';
import { type Npc } from '@guild/models/npc.model';
import {
  PARTY_PERCEPTION_LABELS,
  RELATIONSHIP_TYPE_LABELS,
} from '@guild/models/relationship.model';
import { toDisplayUrl } from '@guild/services/imageUrl.service';
import { BilingualTextPipe } from '@guild/components/bilingual-text/bilingual-text.pipe';
import { LanguageToggleComponent } from '@guild/components/language-toggle/language-toggle.component';
import { DiceLoaderComponent } from '@guild/components/dice-loader/dice-loader.component';
import { ImageGalleryComponent } from '@guild/components/image-gallery/image-gallery.component';
import { AccordionComponent } from '@guild/components/accordion/accordion.component';

interface NpcRelationshipFeelingPreview {
  readonly label: string;
  readonly intensity: number;
  readonly reason: string;
}

interface NpcRelationshipPreview {
  readonly key: string;
  readonly otherId: string;
  readonly otherPath: 'party' | 'npcs';
  readonly otherName: string;
  readonly otherAvatarUrl: string;
  readonly otherIsNpc: boolean;
  readonly typeLabel: string;
  readonly description: string;
  readonly sourceId: string;
  readonly targetId: string;
  readonly sharedMemoryCount: number;
  readonly npcFeelings: ReadonlyArray<NpcRelationshipFeelingPreview>;
  readonly otherFeelings: ReadonlyArray<NpcRelationshipFeelingPreview>;
  readonly perception?: {
    readonly label: string;
    readonly basis: string;
  };
}

/**
 * Full NPC detail page.
 * Loads NPC by route param ID and displays profile + gallery.
 */
@Component({
  selector: 'app-npc-detail',
  standalone: true,
  imports: [
    BilingualTextPipe,
    LanguageToggleComponent,
    ImageGalleryComponent,
    AccordionComponent,
    RouterLink,
    DiceLoaderComponent,
  ],
  templateUrl: './npc-detail.component.html',
  styleUrl: './npc-detail.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NpcDetailComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly dataService = inject(DataService);
  private readonly campaignService = inject(CampaignService);
  private readonly campaignLocale = inject(CampaignLocaleService);
  readonly uiText = inject(UiTextService);

  /** Active campaign ID for safe relationship and entity routes. */
  readonly campaignId: Signal<string | undefined> = this.campaignService.activeCampaignId;

  /** Five-step narrative intensity scale shared by relationship cards. */
  readonly feelingScale = [1, 2, 3, 4, 5] as const;

  /** NPC ID from route params. */
  private readonly npcId: Signal<string | undefined> = toSignal(
    this.route.paramMap.pipe(map((params) => params.get('id') ?? undefined)),
  );

  /** The loaded NPC data. */
  readonly npc: Signal<Npc | undefined> = computed(() => {
    const id = this.npcId();
    if (id === undefined) {
      return undefined;
    }
    return this.dataService.getNpcById(id)();
  });

  /**
   * Public, party-perceived relationships involving this NPC.
   * The cards derive from canonical relationship records and skip unresolved
   * participants so private or unpublished entities cannot leak through labels.
   */
  readonly relationshipCards: Signal<ReadonlyArray<NpcRelationshipPreview>> = computed(() => {
    const npc = this.npc();
    if (npc === undefined) return [];

    const characters = new Map(
      this.dataService.characters().map((entry) => [
        entry.id,
        {
          name: entry.name,
          avatarUrl: entry.avatar.url,
          path: 'party' as const,
          isNpc: false,
        },
      ]),
    );
    const npcs = new Map(
      this.dataService.npcs().map((entry) => [
        entry.id,
        {
          name: entry.name,
          avatarUrl: entry.avatar.url,
          path: 'npcs' as const,
          isNpc: true,
        },
      ]),
    );
    return this.dataService
      .getRelationshipsForEntity(npc.id)()
      .flatMap((relationship): ReadonlyArray<NpcRelationshipPreview> => {
        const otherId =
          relationship.sourceId === npc.id ? relationship.targetId : relationship.sourceId;
        const other = characters.get(otherId) ?? npcs.get(otherId);
        if (other === undefined) return [];

        const feelingsFor = (entityId: string): ReadonlyArray<NpcRelationshipFeelingPreview> =>
          (relationship.perspectives ?? [])
            .find((perspective) => perspective.entityId === entityId)
            ?.feelings.map((feeling) => ({
              label: this.campaignLocale.resolve(feeling.label),
              intensity: this.normalizeFeelingIntensity(feeling.intensity),
              reason: this.campaignLocale.resolve(feeling.reason),
            })) ?? [];
        const perception = relationship.partyPerception;

        return [
          {
            key: `${relationship.sourceId}:${relationship.targetId}`,
            otherId,
            otherPath: other.path,
            otherName: other.name,
            otherAvatarUrl: toDisplayUrl(other.avatarUrl),
            otherIsNpc: other.isNpc,
            typeLabel: this.campaignLocale.resolve(RELATIONSHIP_TYPE_LABELS[relationship.type]),
            description: this.campaignLocale.resolve(relationship.description),
            sourceId: relationship.sourceId,
            targetId: relationship.targetId,
            sharedMemoryCount: relationship.sharedEvents?.length ?? 0,
            npcFeelings: feelingsFor(npc.id),
            otherFeelings: feelingsFor(otherId),
            perception:
              perception === undefined
                ? undefined
                : {
                    label: this.campaignLocale.resolve(
                      PARTY_PERCEPTION_LABELS[perception.certainty],
                    ),
                    basis: this.campaignLocale.resolve(perception.basis),
                  },
          },
        ];
      });
  });

  readonly dossier = computed(() => {
    const npc = this.npc();
    if (!npc) return [];
    const visible = new Set(
      [...this.dataService.characters(), ...this.dataService.npcs()].map((person) => person.id),
    );
    const entries = new Map<
      string,
      {
        encounters: Set<string>;
        changes: Set<string>;
        decisions: { source: string; target: string; choice: string; response: string }[];
      }
    >();
    for (const edge of this.dataService.getRelationshipsForEntity(npc.id)()) {
      if (!visible.has(edge.sourceId) || !visible.has(edge.targetId)) continue;
      const add = (sessionId: string, key: 'encounters' | 'changes', note: string) => {
        if (!note.trim()) return;
        const row = entries.get(sessionId) ?? {
          encounters: new Set<string>(),
          changes: new Set<string>(),
          decisions: [],
        };
        row[key].add(note);
        entries.set(sessionId, row);
      };
      for (const e of edge.sharedEvents ?? []) {
        add(e.sessionId, 'encounters', this.campaignLocale.resolve(e.description));
        if (e.decision)
          entries.get(e.sessionId)?.decisions.push({
            source: edge.sourceId,
            target: edge.targetId,
            choice: this.campaignLocale.resolve(e.decision.choice),
            response: this.campaignLocale.resolve(e.decision.response),
          });
      }
      for (const e of edge.evolution ?? [])
        add(e.sessionId, 'changes', this.campaignLocale.resolve(e.note ?? e.summary));
    }
    return this.dataService
      .sessions()
      .flatMap((session) => {
        const row = entries.get(session.id);
        return row
          ? [
              {
                session,
                encounters: [...row.encounters],
                changes: [...row.changes],
                decisions: row.decisions,
              },
            ]
          : [];
      })
      .sort((a, b) => b.session.sessionNumber - a.session.sessionNumber);
  });

  readonly perceivedMotive = computed(() =>
    this.campaignLocale.resolve(this.npc()?.profile.perceivedMotive),
  );

  /** Whether data is still loading. */
  readonly isLoading: Signal<boolean> = this.dataService.isLoading;

  /** Whether the profile image has finished loading. */
  readonly isProfileLoaded = signal(false);

  /** Whether the portrait image has finished loading. */
  readonly isPortraitLoaded = signal(false);

  /** Resets image loading state when the NPC changes. */
  private readonly resetLoadState = effect(() => {
    this.npc();
    this.isProfileLoaded.set(false);
    this.isPortraitLoaded.set(false);
  });

  /** Display-quality profile image URL (compressed for hero section). */
  readonly displayProfileUrl: Signal<string | undefined> = computed(() => {
    const npc = this.npc();
    return npc?.profileImageUrl !== undefined ? toDisplayUrl(npc.profileImageUrl) : undefined;
  });

  /** Display-quality portrait image URL (compressed for hero section). */
  readonly displayPortraitUrl: Signal<string | undefined> = computed(() => {
    const npc = this.npc();
    return npc?.portraitImageUrl !== undefined ? toDisplayUrl(npc.portraitImageUrl) : undefined;
  });

  /** Handles profile image load error — falls back to placeholder. */
  onProfileImageError(event: Event): void {
    const img = event.target;
    if (img instanceof HTMLImageElement) {
      img.src = 'assets/images/placeholders/placeholder-portrait.svg';
    }
  }

  /** Handles full-body portrait load error — hides the frame. */
  onPortraitImageError(event: Event): void {
    const img = event.target;
    if (img instanceof HTMLImageElement) {
      const frame = img.parentElement;
      if (frame) {
        frame.style.display = 'none';
      }
    }
  }

  /** Keeps authored feeling ratings inside the documented five-step scale. */
  normalizeFeelingIntensity(value: number): number {
    return Math.min(5, Math.max(1, Math.round(value)));
  }
}
