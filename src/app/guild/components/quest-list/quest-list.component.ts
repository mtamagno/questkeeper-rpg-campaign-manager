import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  type ElementRef,
  HostListener,
  type OnDestroy,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs/operators';

import {
  ACTIVE_QUEST_STATES,
  QUEST_FACETS,
  type QuestFacet,
  type QuestFacetFilters,
  type Quest,
  type QuestImportance,
  type QuestProjection,
  type QuestReference,
  type QuestState,
  orderedQuestUpdates,
  projectQuest,
  questFacetValues,
  questUpdateReferences,
} from '@guild/models/quest.model';
import { CampaignService } from '@guild/services/campaign.service';
import { DataService } from '@guild/services/data.service';
import { toDisplayUrl } from '@guild/services/imageUrl.service';
import { UiTextService } from '@guild/services/uiText.service';
import { activeElement, restoreFocus, trapTabKey } from '@guild/utils/focusTrap';

type QuestFilter = 'active' | 'archive' | 'all';

interface PersonalQuestView {
  readonly filter: QuestFilter;
  readonly questId?: string;
}

@Component({
  selector: 'app-quest-list',
  standalone: true,
  imports: [RouterLink, NgTemplateOutlet],
  templateUrl: './quest-list.component.html',
  styleUrl: './quest-list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class QuestListComponent implements OnDestroy {
  readonly quests = input.required<ReadonlyArray<Quest>>();
  readonly emptyTextKey = input('questLog.emptyDescription');
  readonly variant = input<'campaign' | 'personal'>('campaign');
  readonly profileId = input<string>();
  readonly emptySelectionImage = input('images/quests/quest-log-empty-party.png');
  readonly uiText = inject(UiTextService);
  private readonly data = inject(DataService);
  private readonly campaigns = inject(CampaignService);
  private readonly document = inject(DOCUMENT);
  private readonly linkedQuestId = toSignal(
    inject(ActivatedRoute).queryParamMap.pipe(map((params) => params.get('quest'))),
  );
  private openedLink: string | undefined;
  private readonly dialog = viewChild<ElementRef<HTMLElement>>('questDialog');
  private readonly closeButton = viewChild<ElementRef<HTMLButtonElement>>('closeButton');
  private previouslyFocused: HTMLElement | null = null;
  private previousBodyOverflow = '';
  private readerScope: string | undefined;

  private readonly preferenceKey = computed(() => {
    const campaignId = this.campaigns.activeCampaignId();
    const profileId = this.profileId();
    return this.variant() === 'personal' && campaignId && profileId
      ? `questkeeper:personal-quest-view:v1:${campaignId}/${profileId}`
      : undefined;
  });

  readonly filter = signal<QuestFilter>('active');
  readonly modalOpen = signal(false);
  readonly selectedQuestId = signal<string | undefined>(undefined);

  readonly projections = computed(() =>
    this.quests().flatMap((quest) => {
      const projection = projectQuest(quest);
      return projection === undefined ? [] : [projection];
    }),
  );

  readonly counts = computed(() => {
    const all = this.projections();
    const active = all.filter((projection) =>
      ACTIVE_QUEST_STATES.has(projection.current.state),
    ).length;
    return { active, archive: all.length - active, all: all.length };
  });

  readonly facetFilters = signal<QuestFacetFilters>({});
  readonly facets = QUEST_FACETS;
  readonly updateReferences = questUpdateReferences;

  private readonly indexedProjections = computed(() =>
    this.projections().map((projection) => ({ projection, values: questFacetValues(projection) })),
  );

  readonly facetChoices = computed(() => {
    const entries = this.indexedProjections();
    return new Map(
      QUEST_FACETS.map(
        (facet) =>
          [
            facet,
            [...new Set(entries.flatMap(({ values }) => values[facet]))]
              .map((value) => ({ value, label: this.facetLabel(facet, value) }))
              .sort((a, b) => a.label.localeCompare(b.label)),
          ] as const,
      ),
    );
  });

  readonly visibleProjections = computed(() => {
    const range = this.filter();
    const facets = this.facetFilters();
    return this.indexedProjections()
      .filter(({ projection, values }) => {
        const active = ACTIVE_QUEST_STATES.has(projection.current.state);
        return (
          (range === 'all' || (range === 'active' ? active : !active)) &&
          QUEST_FACETS.every((facet) => !facets[facet] || values[facet].includes(facets[facet]))
        );
      })
      .map(({ projection }) => projection);
  });

  setFacet(facet: QuestFacet, value: string): void {
    this.facetFilters.update((filters) => ({ ...filters, [facet]: value }));
    if (!this.selectedProjection()) this.selectedQuestId.set(undefined);
  }
  clearFacets(): void {
    this.facetFilters.set({});
  }
  peopleNames(people: ReadonlyArray<QuestReference>): string {
    return people.map((person) => this.referenceLabel(person)).join(', ');
  }

  responsibleNames(quest: Quest): string {
    const people = quest.commitment?.responsible;
    if (people?.length) return this.peopleNames(people);
    return quest.scope === 'character'
      ? this.ownerNames(quest.ownerCharacterIds)
      : this.uiText.text('questLog.partyResponsibility');
  }

  private facetLabel(facet: QuestFacet, value: string): string {
    if (facet === 'state') return this.stateLabel(value as QuestState);
    if (facet === 'importance') return this.importanceLabel(value as QuestImportance);
    if (facet === 'kind')
      return value === 'promise' || value === 'obligation'
        ? this.uiText.text('questLog.' + value)
        : value;
    if (facet === 'person') {
      const [kind, id] = value.split(':');
      return this.referenceLabel({ kind: kind === 'npc' ? 'npc' : 'character', id });
    }
    return this.referenceLabel({ kind: facet, id: value });
  }

  readonly selectedProjection = computed<QuestProjection | undefined>(() => {
    const selectedId = this.selectedQuestId();
    if (selectedId === undefined) return undefined;
    return this.visibleProjections().find((projection) => projection.quest.id === selectedId);
  });

  constructor() {
    effect(() => {
      if (this.preferenceKey() !== this.readerScope && this.modalOpen()) this.closeReader();
    });
    effect(() => {
      const id = this.linkedQuestId();
      const campaignId = this.campaigns.activeCampaignId();
      if (!id) {
        this.openedLink = undefined;
        return;
      }
      if (!campaignId || !this.data.isCurrentCampaignLoaded()) return;
      const link = [campaignId, this.variant(), this.profileId(), id].join('/');
      const selected = this.projections().find(
        ({ quest }) => quest.id === id && quest.audience === 'party',
      );
      if (!selected || this.openedLink === link) return;
      this.openedLink = link;
      untracked(() => {
        if (!this.modalOpen()) this.openReader();
        this.clearFacets();
        this.filter.set(ACTIVE_QUEST_STATES.has(selected.current.state) ? 'active' : 'archive');
        this.selectQuest(selected.quest.id);
      });
    });
  }

  ngOnDestroy(): void {
    if (this.modalOpen()) this.releaseModal();
  }

  text(value: Readonly<Record<string, string | undefined>>): string {
    return this.uiText.localized(value);
  }

  stateLabel(state: QuestState): string {
    return this.uiText.text(`questLog.states.${state}`);
  }

  importanceLabel(importance: QuestImportance): string {
    return this.uiText.text(`questLog.importance.${importance}`);
  }

  readerTitle(): string {
    return this.uiText.text(
      this.variant() === 'personal' ? 'questLog.personalTitle' : 'questLog.title',
    );
  }

  displayImageUrl(url: string): string {
    return toDisplayUrl(url);
  }

  updates(quest: Quest) {
    return orderedQuestUpdates(quest);
  }

  setFilter(filter: QuestFilter): void {
    this.filter.set(filter);
    this.selectedQuestId.set(undefined);
    this.rememberPersonalView();
  }

  openReader(): void {
    this.clearFacets();
    this.previouslyFocused = activeElement();
    this.previousBodyOverflow = this.document.body.style.overflow;
    this.document.body.style.overflow = 'hidden';
    this.readerScope = this.preferenceKey();
    this.selectedQuestId.set(undefined);
    if (this.readerScope) {
      const view = this.readPersonalView(this.readerScope);
      this.filter.set(view?.filter ?? 'active');
      const quest = this.visibleProjections().find(
        (entry) => entry.quest.id === view?.questId && entry.quest.audience === 'party',
      );
      this.selectedQuestId.set(quest?.quest.id);
    }
    this.modalOpen.set(true);
    setTimeout(() => this.closeButton()?.nativeElement.focus());
  }

  closeReader(): void {
    if (!this.modalOpen()) return;
    this.modalOpen.set(false);
    this.selectedQuestId.set(undefined);
    this.releaseModal();
  }

  selectQuest(id: string): void {
    this.selectedQuestId.set(id);
    this.rememberPersonalView();
  }

  onBackdropClick(event: Event): void {
    if (event.target === event.currentTarget) this.closeReader();
  }

  ownerNames(ids: ReadonlyArray<string>): string {
    return ids
      .map((id) => this.data.characters().find((item) => item.id === id)?.name ?? id)
      .join(', ');
  }

  referenceLabel(reference: QuestReference): string {
    if (reference.kind === 'session') {
      const session = this.data.sessions().find((item) => item.id === reference.id);
      return session ? this.text(session.title) : reference.id;
    }
    if (reference.kind === 'character') {
      return this.data.characters().find((item) => item.id === reference.id)?.name ?? reference.id;
    }
    if (reference.kind === 'npc') {
      return this.data.npcs().find((item) => item.id === reference.id)?.name ?? reference.id;
    }
    const location = this.data.maps().find((item) => item.id === reference.id);
    return location ? this.text(location.name) : reference.id;
  }

  referenceExists(reference: QuestReference): boolean {
    const { kind, id } = reference;
    if (kind === 'session') return this.data.sessions().some((item) => item.id === id);
    if (kind === 'character') return this.data.characters().some((item) => item.id === id);
    if (kind === 'npc') return this.data.npcs().some((item) => item.id === id);
    return this.data.maps().some((item) => item.id === id);
  }

  referenceRoute(reference: QuestReference): ReadonlyArray<string> {
    const campaignId = this.campaigns.activeCampaignId() ?? '';
    if (reference.kind === 'session') return ['/', campaignId, 'campaign', 'story', reference.id];
    if (reference.kind === 'character') return ['/', campaignId, 'party', reference.id];
    if (reference.kind === 'npc') return ['/', campaignId, 'npcs', reference.id];
    return ['/', campaignId, 'maps', reference.id];
  }

  @HostListener('document:keydown', ['$event'])
  onKeydown(event: KeyboardEvent): void {
    if (!this.modalOpen()) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      this.closeReader();
      return;
    }
    if (event.key === 'Tab') {
      const dialog = this.dialog()?.nativeElement;
      if (dialog) trapTabKey(dialog, event);
    }
  }

  private releaseModal(): void {
    this.document.body.style.overflow = this.previousBodyOverflow;
    restoreFocus(this.previouslyFocused);
    this.previouslyFocused = null;
  }

  private readPersonalView(key: string): PersonalQuestView | undefined {
    try {
      const saved = JSON.parse(this.document.defaultView?.localStorage.getItem(key) ?? 'null') as {
        filter?: unknown;
        questId?: unknown;
      } | null;
      const filter = saved?.filter;
      if (filter !== 'active' && filter !== 'archive' && filter !== 'all') return undefined;
      return { filter, questId: typeof saved?.questId === 'string' ? saved.questId : undefined };
    } catch {
      return undefined;
    }
  }

  private rememberPersonalView(): void {
    const key = this.preferenceKey();
    if (!key || key !== this.readerScope) return;
    const quest = this.selectedProjection()?.quest;
    const view: PersonalQuestView = {
      filter: this.filter(),
      questId: quest?.audience === 'party' ? quest.id : undefined,
    };
    try {
      this.document.defaultView?.localStorage.setItem(key, JSON.stringify(view));
    } catch {
      // The reader also works when this device blocks storage.
    }
  }
}
