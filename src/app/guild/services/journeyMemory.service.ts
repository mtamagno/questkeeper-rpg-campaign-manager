import { DestroyRef, Injectable, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs/operators';

const STORAGE_KEY = 'campaign-companion:journey-memory:v1';
const MAX_RECENT_PAGES = 12;
const MAX_FAVORITE_PAGES = 50;

export interface JourneyPage {
  readonly campaignId: string;
  readonly url: string;
  readonly title: string;
  readonly visitedAt: number;
}

interface JourneyMemoryState {
  readonly version: 1;
  readonly recent: ReadonlyArray<JourneyPage>;
  readonly favorites: ReadonlyArray<JourneyPage>;
}

function normalizeUrl(url: string): string {
  const path = url.split(/[?#]/)[0].replace(/\/+$/, '');
  return path.length === 0 ? '/' : path;
}

function journeyUrl(url: string): string {
  const path = normalizeUrl(url);
  const query = new URLSearchParams(url.split('#')[0].split('?')[1] ?? '');
  const event = query.get('event');
  if (/^\/[^/]+\/campaign\/story\/[^/]+$/.test(path) && /^[1-9]\d{0,5}$/.test(event ?? '')) {
    return path + '?event=' + event;
  }
  const session = query.get('session');
  if (/^\/[^/]+\/campaign\/timeline$/.test(path) && /^[\w-]{1,100}$/.test(session ?? '')) {
    return path + '?session=' + session;
  }
  const fragment = url.split('#')[1];
  if (/^\/[^/]+\/maps\/[^/]+$/.test(path) && /^discovery-\d{1,5}$/.test(fragment ?? '')) {
    return path + '#' + fragment;
  }
  return path;
}

function campaignIdFromUrl(url: string): string | undefined {
  return normalizeUrl(url).split('/').filter(Boolean)[0];
}

function isReadableCampaignPage(url: string): boolean {
  const [, campaign, section, page] = normalizeUrl(url).split('/');
  return Boolean(
    campaign &&
    section &&
    !['settings', 'dm-tools', 'offline'].includes(section) &&
    !(section === 'campaign' && ['search', 'reading-list'].includes(page)) &&
    !(section === 'party' && page === 'generate') &&
    !(section === 'gazette' && page === 'forge'),
  );
}

function isReadingDestination(url: string): boolean {
  const [, , section, page, detail] = normalizeUrl(url).split('/');
  if (section === 'campaign') return page === 'story' && Boolean(detail);
  return Boolean(
    page &&
    page !== 'relationships' &&
    ['party', 'npcs', 'maps', 'memories', 'relationships', 'gazette'].includes(section),
  );
}

function isJourneyPage(value: unknown): value is JourneyPage {
  if (value === null || typeof value !== 'object') return false;
  const page = value as Record<string, unknown>;
  return (
    typeof page['campaignId'] === 'string' &&
    typeof page['url'] === 'string' &&
    isReadableCampaignPage(page['url']) &&
    campaignIdFromUrl(page['url']) === page['campaignId'] &&
    typeof page['title'] === 'string' &&
    page['title'].trim().length > 0 &&
    typeof page['visitedAt'] === 'number' &&
    Number.isFinite(page['visitedAt'])
  );
}

function readPages(value: unknown, limit: number): ReadonlyArray<JourneyPage> {
  const pages = Array.isArray(value) ? value.filter(isJourneyPage) : [];
  return [
    ...new Map(
      pages.map((page) => {
        const url = journeyUrl(page.url);
        return [url, { ...page, url }] as const;
      }),
    ).values(),
  ].slice(0, limit);
}

function readState(): JourneyMemoryState {
  const fallback: JourneyMemoryState = { version: 1, recent: [], favorites: [] };
  if (typeof localStorage === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) return fallback;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (parsed['version'] !== 1) return fallback;
    return {
      version: 1,
      recent: readPages(parsed['recent'], MAX_RECENT_PAGES),
      favorites: readPages(parsed['favorites'], MAX_FAVORITE_PAGES),
    };
  } catch {
    return fallback;
  }
}

function pageTitle(url: string): string {
  const heading = document.querySelector<HTMLElement>('#main-content h1');
  const visibleTitle = heading?.textContent?.replace(/\s+/g, ' ').trim();
  if (visibleTitle !== undefined && visibleTitle.length > 0) return visibleTitle.slice(0, 120);
  const segment = normalizeUrl(url).split('/').filter(Boolean).at(-1) ?? 'QuestKeeper';
  return segment
    .replace(/[-_]/g, ' ')
    .replace(/\b\w/g, (letter): string => letter.toUpperCase())
    .slice(0, 120);
}

@Injectable({ providedIn: 'root' })
export class JourneyMemoryService {
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly state = signal<JourneyMemoryState>(readState());
  private readonly currentUrl = signal(journeyUrl(this.router.url));
  private initialized = false;

  readonly activeCampaignId = computed((): string | undefined =>
    campaignIdFromUrl(this.currentUrl()),
  );
  readonly canRememberCurrent = computed((): boolean => isReadableCampaignPage(this.currentUrl()));
  readonly recentPages = computed((): ReadonlyArray<JourneyPage> => {
    const campaignId = this.activeCampaignId();
    return campaignId === undefined
      ? []
      : this.state().recent.filter((page): boolean => page.campaignId === campaignId);
  });
  readonly favoritePages = computed((): ReadonlyArray<JourneyPage> => {
    const campaignId = this.activeCampaignId();
    return campaignId === undefined
      ? []
      : this.state().favorites.filter((page): boolean => page.campaignId === campaignId);
  });
  readonly continuePage = computed((): JourneyPage | undefined => {
    const currentPath = normalizeUrl(this.currentUrl());
    return this.recentPages().find(
      (page) => normalizeUrl(page.url) !== currentPath && isReadingDestination(page.url),
    );
  });
  readonly isCurrentFavorite = computed((): boolean => {
    const url = this.currentUrl();
    return this.state().favorites.some((page): boolean => page.url === url);
  });

  constructor() {
    effect((): void => {
      if (typeof localStorage === 'undefined') return;
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state()));
      } catch {
        // Storage can be unavailable in private mode; in-memory navigation still works.
      }
    });
  }

  initialize(): void {
    if (this.initialized) return;
    this.initialized = true;
    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((event): void => {
        const url = journeyUrl(event.urlAfterRedirects);
        this.currentUrl.set(url);
        if (isReadableCampaignPage(url)) {
          setTimeout((): void => this.remember(url));
        }
      });
    const initialUrl = journeyUrl(this.router.url);
    if (isReadableCampaignPage(initialUrl)) {
      setTimeout((): void => this.remember(initialUrl));
    }
  }

  toggleCurrentFavorite(): void {
    const url = this.currentUrl();
    const campaignId = campaignIdFromUrl(url);
    if (campaignId === undefined || !isReadableCampaignPage(url)) return;
    const known = this.state().recent.find((page): boolean => page.url === url);
    this.toggleFavorite(
      known ?? {
        campaignId,
        url,
        title: pageTitle(url),
        visitedAt: Date.now(),
      },
    );
  }

  /** Returns whether one normalized campaign URL is in the local favourites list. */
  isFavoriteUrl(url: string): boolean {
    const normalized = journeyUrl(url);
    return this.state().favorites.some((page): boolean => page.url === normalized);
  }

  /** Toggles an explicitly identified readable campaign page without navigating to it first. */
  toggleFavorite(page: JourneyPage): void {
    const url = journeyUrl(page.url);
    if (!isJourneyPage({ ...page, url }) || !isReadableCampaignPage(url)) return;
    this.state.update((current): JourneyMemoryState => {
      if (current.favorites.some((page): boolean => page.url === url)) {
        return {
          ...current,
          favorites: current.favorites.filter((page): boolean => page.url !== url),
        };
      }
      const known = current.recent.find((candidate): boolean => candidate.url === url);
      const nextPage: JourneyPage = known ?? {
        campaignId: page.campaignId,
        url,
        title: page.title,
        visitedAt: page.visitedAt,
      };
      return {
        ...current,
        favorites: [nextPage, ...current.favorites].slice(0, MAX_FAVORITE_PAGES),
      };
    });
  }

  removeFavorite(url: string): void {
    this.state.update((current) => ({
      ...current,
      favorites: current.favorites.filter((page) => page.url !== journeyUrl(url)),
    }));
  }

  clearRecent(): void {
    const campaignId = this.activeCampaignId();
    if (campaignId === undefined) return;
    this.state.update((current): JourneyMemoryState => ({
      ...current,
      recent: current.recent.filter((page): boolean => page.campaignId !== campaignId),
    }));
  }

  private remember(url: string): void {
    const campaignId = campaignIdFromUrl(url);
    if (campaignId === undefined || this.currentUrl() !== url) return;
    const page: JourneyPage = { campaignId, url, title: pageTitle(url), visitedAt: Date.now() };
    this.state.update((current): JourneyMemoryState => ({
      version: 1,
      recent: [page, ...current.recent.filter((item): boolean => item.url !== url)].slice(
        0,
        MAX_RECENT_PAGES,
      ),
      favorites: current.favorites.map((item): JourneyPage =>
        item.url === url ? { ...item, title: page.title, visitedAt: page.visitedAt } : item,
      ),
    }));
  }
}
