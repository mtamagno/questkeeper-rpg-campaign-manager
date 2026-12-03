/**
 * Centralized data service for loading and exposing all static JSON data.
 * All components access campaign data through this service — never load JSON directly.
 *
 * Data files live under each campaign's folder (`campaigns/{id}/data/`).
 * The active campaign is determined by CampaignService, and data reloads
 * automatically when the campaign changes.
 */

import {
  Injectable,
  inject,
  signal,
  computed,
  effect,
  type Signal,
  type WritableSignal,
} from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { type Observable, type Subscription, forkJoin, catchError, of, switchMap } from 'rxjs';

import { type Character } from '@guild/models/character.model';
import { localizeNpc, type Npc, type NpcSource } from '@guild/models/npc.model';
import { type Session } from '@guild/models/session.model';
import { type GameMap } from '@guild/models/map.model';
import { type Relationship, type SharedRelationshipMemory } from '@guild/models/relationship.model';
import { type Campaign } from '@guild/models/campaign.model';
import { type Quest } from '@guild/models/quest.model';
import { CampaignService } from '@guild/services/campaign.service';
import { CampaignLocaleService } from '@guild/services/campaignLocale.service';

/**
 * Campaign JSON is not fingerprinted like the compiled application bundles.
 * A per-load query string prevents browsers and CDNs from serving stale story
 * data after a new deployment while still allowing requests within one visit
 * to share the same cache key.
 */
const DATA_REQUEST_VERSION = Date.now().toString(36);

function versionedDataUrl(path: string): string {
  if (path.endsWith('/campaign.json')) {
    return path;
  }
  return `${path}?v=${DATA_REQUEST_VERSION}`;
}

/** Tracks the loading state of the data layer. */
interface DataState {
  readonly isLoading: boolean;
  readonly isLoaded: boolean;
  readonly error: string | undefined;
}

/**
 * Recursively resolves campaign-relative image paths in JSON data.
 * Replaces any string value starting with `images/` with the full path
 * (e.g., `images/hero/avatar.jpg` → `campaigns/example-campaign/images/hero/avatar.jpg`).
 *
 * @param data - The data to process (can be any JSON-compatible value).
 * @param imagesBasePath - The base path to prepend (e.g., `campaigns/example-campaign`).
 * @returns A deep copy with resolved image paths.
 */
function resolveImagePaths<T>(data: T, imagesBasePath: string): T {
  if (typeof data === 'string') {
    if (data.startsWith('images/')) {
      return `${imagesBasePath}/${data}` as unknown as T;
    }
    return data;
  }

  if (Array.isArray(data)) {
    return data.map((item: unknown) => resolveImagePaths(item, imagesBasePath)) as unknown as T;
  }

  if (data !== null && typeof data === 'object') {
    const resolved: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(data)) {
      resolved[key] = resolveImagePaths(value, imagesBasePath);
    }
    return resolved as T;
  }

  return data;
}

/**
 * Centralized data access layer.
 * Loads all JSON files when a campaign becomes active and exposes typed signals.
 * Data reloads automatically when the active campaign changes.
 *
 * @example
 * ```typescript
 * private readonly dataService = inject(DataService);
 * readonly characters = this.dataService.characters;
 * ```
 */
@Injectable({ providedIn: 'root' })
export class DataService {
  private readonly http = inject(HttpClient);
  private readonly campaignService = inject(CampaignService);
  private readonly campaignLocale = inject(CampaignLocaleService);

  private readonly _characters: WritableSignal<ReadonlyArray<Character>> = signal([]);
  private readonly _npcs: WritableSignal<ReadonlyArray<NpcSource>> = signal([]);
  private readonly _sessions: WritableSignal<ReadonlyArray<Session>> = signal([]);
  private readonly _maps: WritableSignal<ReadonlyArray<GameMap>> = signal([]);
  private readonly _partyRelationships: WritableSignal<ReadonlyArray<Relationship>> = signal([]);
  private readonly _npcRelationships: WritableSignal<ReadonlyArray<Relationship>> = signal([]);
  private readonly _campaign: WritableSignal<Campaign | undefined> = signal(undefined);
  private readonly _quests: WritableSignal<ReadonlyArray<Quest>> = signal([]);

  private readonly loadedBasePath = signal<string | undefined>(undefined);

  private readonly _state: WritableSignal<DataState> = signal({
    isLoading: false,
    isLoaded: false,
    error: undefined,
  });

  /** All player characters. */
  readonly characters: Signal<ReadonlyArray<Character>> = this._characters.asReadonly();

  /** All non-player characters with labels in the active campaign language. */
  readonly npcs: Signal<ReadonlyArray<Npc>> = computed(() =>
    this._npcs().map((npc) => localizeNpc(npc, (value) => this.campaignLocale.resolve(value))),
  );

  /** All campaign sessions. */
  readonly sessions: Signal<ReadonlyArray<Session>> = this._sessions.asReadonly();

  /** All visited maps / locations. */
  readonly maps: Signal<ReadonlyArray<GameMap>> = this._maps.asReadonly();

  /** Party member relationships. */
  readonly partyRelationships: Signal<ReadonlyArray<Relationship>> =
    this._partyRelationships.asReadonly();

  /** Set of IDs of minor NPCs, hidden from relationship views. */
  private readonly minorNpcIds: Signal<ReadonlySet<string>> = computed(
    () =>
      new Set(
        this._npcs()
          .filter((n) => n.isMinor === true)
          .map((n) => n.id),
      ),
  );

  /** NPC-to-party relationships (minor NPCs are filtered out). */
  readonly npcRelationships: Signal<ReadonlyArray<Relationship>> = computed(() => {
    const minorIds = this.minorNpcIds();
    return this._npcRelationships().filter(
      (r) => !minorIds.has(r.sourceId) && !minorIds.has(r.targetId),
    );
  });

  /** Campaign metadata. */
  readonly campaign: Signal<Campaign | undefined> = this._campaign.asReadonly();

  /** Shared and character-owned quests. Legacy campaigns expose an empty list. */
  readonly quests: Signal<ReadonlyArray<Quest>> = this._quests.asReadonly();

  /** Current loading state. */
  readonly state: Signal<DataState> = this._state.asReadonly();

  /** Whether data has finished loading (successfully or with error). */
  readonly isLoaded: Signal<boolean> = computed(() => this._state().isLoaded);

  readonly isCurrentCampaignLoaded = computed(() => {
    const path = this.campaignService.dataBasePath();
    return path !== undefined && this.loadedBasePath() === path && this.isLoaded();
  });

  /** Whether data is currently being fetched. */
  readonly isLoading: Signal<boolean> = computed(() => this._state().isLoading);

  constructor() {
    effect((onCleanup) => {
      const basePath = this.campaignService.dataBasePath();
      if (basePath !== undefined) {
        const request = this.loadAllData(basePath);
        onCleanup(() => request.unsubscribe());
      } else {
        this.clearAllData();
      }
    });
  }

  /**
   * Finds a player character by ID.
   * @param id - The unique character identifier.
   * @returns The matching character, or undefined if not found.
   */
  getCharacterById(id: string): Signal<Character | undefined> {
    return computed(() => this._characters().find((c) => c.id === id));
  }

  /**
   * Finds an NPC by ID.
   * @param id - The unique NPC identifier.
   * @returns The matching NPC, or undefined if not found.
   */
  getNpcById(id: string): Signal<Npc | undefined> {
    return computed(() => this.npcs().find((n) => n.id === id));
  }

  /**
   * Finds a session by ID.
   * @param id - The unique session identifier.
   * @returns The matching session, or undefined if not found.
   */
  getSessionById(id: string): Signal<Session | undefined> {
    return computed(() => this._sessions().find((s) => s.id === id));
  }

  /**
   * Returns all sessions sorted by session number (ascending).
   * @returns Sorted readonly array of sessions.
   */
  readonly sortedSessions: Signal<ReadonlyArray<Session>> = computed(() =>
    [...this._sessions()].sort((a, b) => a.sessionNumber - b.sessionNumber),
  );

  /** Canonical party memories, flattened once from their owning relationship edges. */
  readonly sharedMemories: Signal<ReadonlyArray<SharedRelationshipMemory>> = computed(() =>
    this._partyRelationships().flatMap((relationship) => relationship.sharedMemories ?? []),
  );

  /**
   * Finds a map/location by ID.
   * @param id - The unique map identifier.
   * @returns The matching map, or undefined if not found.
   */
  getMapById(id: string): Signal<GameMap | undefined> {
    return computed(() => this._maps().find((m) => m.id === id));
  }

  /**
   * Returns all relationships involving a specific character or NPC.
   * Searches both party and NPC relationships.
   * @param entityId - The character or NPC ID to search for.
   * @returns Filtered readonly array of relationships.
   */
  getRelationshipsForEntity(entityId: string): Signal<ReadonlyArray<Relationship>> {
    return computed(() => {
      const minorIds = this.minorNpcIds();
      const party = this._partyRelationships().filter(
        (r) => r.sourceId === entityId || r.targetId === entityId,
      );
      const npc = this._npcRelationships().filter(
        (r) =>
          (r.sourceId === entityId || r.targetId === entityId) &&
          !minorIds.has(r.sourceId) &&
          !minorIds.has(r.targetId),
      );
      return [...party, ...npc];
    });
  }

  /**
   * Finds a specific relationship between two entities.
   * Searches both party and NPC relationships, checking both directions.
   * @param entityA - The first entity ID.
   * @param entityB - The second entity ID.
   * @returns The matching relationship, or undefined if not found.
   */
  getRelationshipBetween(entityA: string, entityB: string): Signal<Relationship | undefined> {
    return computed(() => {
      const minorIds = this.minorNpcIds();
      const allRelationships = [
        ...this._partyRelationships(),
        ...this._npcRelationships().filter(
          (r) => !minorIds.has(r.sourceId) && !minorIds.has(r.targetId),
        ),
      ];
      return allRelationships.find(
        (r) =>
          (r.sourceId === entityA && r.targetId === entityB) ||
          (r.sourceId === entityB && r.targetId === entityA),
      );
    });
  }

  /** Finds one shared character memory by its campaign-wide stable ID. */
  getSharedMemoryById(id: string): Signal<SharedRelationshipMemory | undefined> {
    return computed(() => this.sharedMemories().find((memory) => memory.id === id));
  }

  /** Returns authored shared memories involving one player character. */
  getSharedMemoriesForEntity(entityId: string): Signal<ReadonlyArray<SharedRelationshipMemory>> {
    return computed(() =>
      this.sharedMemories().filter((memory) => memory.participantIds.includes(entityId)),
    );
  }

  /**
   * Clears all data signals when no campaign is active.
   */
  private clearAllData(): void {
    this.loadedBasePath.set(undefined);
    this._characters.set([]);
    this._npcs.set([]);
    this._sessions.set([]);
    this._maps.set([]);
    this._partyRelationships.set([]);
    this._npcRelationships.set([]);
    this._campaign.set(undefined);
    this._quests.set([]);
    this._state.set({ isLoading: false, isLoaded: false, error: undefined });
  }

  /**
   * Loads all JSON data files in parallel for the given campaign base path.
   * Characters, NPCs, and sessions are loaded from individual files via manifests.
   * Image paths in loaded data are resolved to full paths.
   * @param basePath - The campaign data base path (e.g., `campaigns/example-campaign/data`).
   */
  private loadAllData(basePath: string): Subscription {
    this.loadedBasePath.set(undefined);
    this._state.set({ isLoading: true, isLoaded: false, error: undefined });

    const imagesBase = basePath.replace(/\/data$/, '');

    return forkJoin({
      characters: this.loadFromManifest<Character>(`${basePath}/characters`),
      npcs: this.loadFromManifest<NpcSource>(`${basePath}/npcs`),
      sessions: this.loadFromManifest<Session>(`${basePath}/sessions`),
      maps: this.loadJson<ReadonlyArray<GameMap>>(`${basePath}/maps.json`),
      partyRelationships: this.loadJson<ReadonlyArray<Relationship>>(
        `${basePath}/party-relationships.json`,
      ),
      npcRelationships: this.loadJson<ReadonlyArray<Relationship>>(
        `${basePath}/npc-relationships.json`,
      ),
      campaign: this.loadJson<Campaign>(`${basePath}/campaign.json`),
      quests: this.loadFromManifest<Quest>(`${basePath}/quests`),
    }).subscribe({
      next: (data) => {
        this._characters.set(resolveImagePaths(data.characters, imagesBase));
        this._npcs.set(resolveImagePaths(data.npcs, imagesBase));
        this._sessions.set(resolveImagePaths(data.sessions, imagesBase));
        this._maps.set(resolveImagePaths(data.maps, imagesBase));
        this._partyRelationships.set(data.partyRelationships);
        this._npcRelationships.set(data.npcRelationships);
        this._campaign.set(resolveImagePaths(data.campaign, imagesBase));
        this._quests.set(
          resolveImagePaths(
            data.quests.filter((quest) => quest.audience === 'party'),
            imagesBase,
          ),
        );
        this.loadedBasePath.set(basePath);
        this._state.set({ isLoading: false, isLoaded: true, error: undefined });
      },
      error: (err: unknown) => {
        const message = err instanceof Error ? err.message : 'Failed to load campaign data';
        this._state.set({ isLoading: false, isLoaded: false, error: message });
      },
    });
  }

  /**
   * Loads a single JSON file with error handling.
   * @param path - Relative path to the JSON asset.
   * @returns Observable of the parsed JSON data, or empty array on error.
   */
  private loadJson<T>(path: string): Observable<T> {
    return this.http.get<T>(versionedDataUrl(path)).pipe(catchError(() => of([] as unknown as T)));
  }

  /**
   * Loads individual entity JSON files from a manifest.
   * Reads `{folder}/manifest.json` (an array of filenames), then loads each file in parallel.
   * @param folder - The folder path (e.g. `assets/data/characters`).
   * @returns Observable of the combined array of entities.
   */
  private loadFromManifest<T>(folder: string): Observable<ReadonlyArray<T>> {
    return this.http.get<ReadonlyArray<string>>(versionedDataUrl(`${folder}/manifest.json`)).pipe(
      switchMap((filenames: ReadonlyArray<string>) => {
        if (filenames.length === 0) {
          return of([] as ReadonlyArray<T>);
        }
        const fileLoads: ReadonlyArray<Observable<T>> = filenames.map((filename: string) =>
          this.http.get<T>(versionedDataUrl(`${folder}/${filename}`)),
        );
        return forkJoin([...fileLoads]);
      }),
      catchError(() => of([] as ReadonlyArray<T>)),
    );
  }
}
