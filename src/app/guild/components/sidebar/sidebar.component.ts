/**
 * Main sidebar navigation component.
 * Displays party members, NPCs, and section links with fantasy styling.
 */

import {
  Component,
  ChangeDetectionStrategy,
  inject,
  input,
  output,
  computed,
  type Signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { filter, map } from 'rxjs';

import { DiceLoaderComponent } from '@guild/components/dice-loader/dice-loader.component';
import { DataService } from '@guild/services/data.service';
import { CampaignService } from '@guild/services/campaign.service';
import { type Character } from '@guild/models/character.model';
import { type Npc } from '@guild/models/npc.model';
import { CampaignLocaleService } from '@guild/services/campaignLocale.service';
import { UiTextService } from '@guild/services/uiText.service';

/** Simple group of NPCs by category for the sidebar. */
interface NpcCategoryGroup {
  readonly category: string;
  readonly npcs: ReadonlyArray<Npc>;
}

/**
 * Groups NPCs by their category field.
 * @param npcs - The full NPC list.
 * @returns Array of category groups, sorted alphabetically by category name.
 */
function groupNpcsByCategory(
  npcs: ReadonlyArray<Npc>,
  fallbackCategory: string,
): ReadonlyArray<NpcCategoryGroup> {
  const categoryMap = new Map<string, Array<Npc>>();

  for (const npc of npcs) {
    const category = npc.category ?? fallbackCategory;
    const existing = categoryMap.get(category);
    if (existing) {
      existing.push(npc);
    } else {
      categoryMap.set(category, [npc]);
    }
  }

  return Array.from(categoryMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([category, npcs]): NpcCategoryGroup => ({ category, npcs }));
}

/**
 * Sidebar navigation with character lists and section links.
 * Shows PC avatars and names, NPC avatars and names, and section navigation.
 * Collapsible on mobile via hamburger toggle.
 */
@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, DiceLoaderComponent],
  templateUrl: './sidebar.component.html',
  styleUrl: './sidebar.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SidebarComponent {
  private readonly dataService = inject(DataService);
  private readonly router = inject(Router);
  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );
  private readonly campaignService = inject(CampaignService);
  private readonly campaignLocale = inject(CampaignLocaleService);
  readonly uiText = inject(UiTextService);

  readonly currentGroup = computed(() => {
    const [, , section, detail] = this.url().split(/[?#]/u, 1)[0].split('/');
    switch (section) {
      case 'campaign':
        return detail === 'search' || detail === 'quests' ? undefined : 'chronicle';
      case 'party':
        return 'party';
      case 'npcs':
        return 'people';
      case 'relationships': {
        const segments = this.router.parseUrl(this.url()).root.children['primary']?.segments;
        return this.npcs().some(
          ({ id }) => id === segments?.[2]?.path || id === segments?.[3]?.path,
        )
          ? 'people'
          : 'party';
      }
      case 'maps':
      case 'gallery':
      case 'memories':
        return 'world';
      default:
        return undefined;
    }
  });

  /** Active campaign ID for building route links. */
  readonly activeCampaignId: Signal<string | undefined> = this.campaignService.activeCampaignId;

  /** Campaign title from loaded data, or fallback for sidebar header. */
  readonly campaignTitle: Signal<string> = computed(() => {
    const campaign = this.dataService.campaign();
    if (campaign === undefined) {
      return this.uiText.text('common.productName');
    }
    return this.campaignLocale.resolve(campaign.name);
  });

  /** All player characters for the party section. */
  readonly characters: Signal<ReadonlyArray<Character>> = this.dataService.characters;

  /** All NPCs for the bestiary section. */
  readonly npcs: Signal<ReadonlyArray<Npc>> = this.dataService.npcs;

  /** Whether the sidebar is open on mobile (controlled by parent). */
  readonly isOpen = input<boolean>(false);

  /** Whether data is still loading. */
  readonly isLoading: Signal<boolean> = this.dataService.isLoading;

  /** Count of alive NPCs for display. */
  readonly aliveNpcCount: Signal<number> = computed(
    () => this.npcs().filter((n) => n.isAlive).length,
  );

  /** Prevents linking to a fabricated chapter before the first session exists. */
  readonly hasSessions: Signal<boolean> = computed(() => this.dataService.sessions().length > 0);

  /** NPCs grouped by category for the sidebar. Minor NPCs are excluded here but remain listed in the full NPC page. */
  readonly npcGroups: Signal<ReadonlyArray<NpcCategoryGroup>> = computed(() =>
    groupNpcsByCategory(
      this.npcs().filter((n) => n.isMinor !== true),
      this.uiText.text('common.other'),
    ),
  );

  /** Route to the latest story chapter (last session by number). */
  readonly latestChapterRoute: Signal<ReadonlyArray<string>> = computed(
    (): ReadonlyArray<string> => {
      const campaignId = this.activeCampaignId();
      if (campaignId === undefined) {
        return ['/'];
      }
      const sessions = this.dataService.sortedSessions();
      const lastSession = sessions[sessions.length - 1];
      return lastSession
        ? ['/', campaignId, 'campaign', 'story', lastSession.id]
        : ['/', campaignId, 'campaign'];
    },
  );

  readonly sidebarClose = output<boolean>();

  close(restoreFocus = false): void {
    this.sidebarClose.emit(restoreFocus);
  }
}
