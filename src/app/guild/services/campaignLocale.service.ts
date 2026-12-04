import { Injectable, computed, inject, signal, type Signal } from '@angular/core';
import { Router } from '@angular/router';

import { type CampaignManifestEntry } from '@guild/models/campaignConfig.model';
import {
  type CampaignLocaleRegistry,
  type LocalizedText,
  type ResolvedLocalizedText,
  campaignLocaleRegistryFromManifest,
  canonicalLocale,
  resolveLocalizedText,
} from '@guild/models/language.model';
import { CampaignService } from '@guild/services/campaign.service';

const STORAGE_PREFIX = 'questkeeper:campaign-content-locale:v1:';
export const CAMPAIGN_LOCALE_NAVIGATION = Symbol('campaign locale');

function configuredLocale(
  registry: CampaignLocaleRegistry,
  locale: string | null | undefined,
): string | undefined {
  const canonical = locale == null ? undefined : canonicalLocale(locale.trim());
  return registry.locales.find(({ tag }) => tag === canonical)?.tag;
}

/** Campaign-scoped authored-content locale, independent from QuestKeeper UI language. */
@Injectable({ providedIn: 'root' })
export class CampaignLocaleService {
  private readonly campaigns = inject(CampaignService);
  private readonly router = inject(Router);
  private readonly preferences = signal<ReadonlyMap<string, string>>(new Map());
  private readonly queryLocale = computed(() =>
    this.router.lastSuccessfulNavigation()?.finalUrl?.queryParamMap.get('lang'),
  );

  readonly activeCampaign = computed(() => {
    const id = this.campaigns.activeCampaignId();
    return this.campaigns.manifest().find((entry) => entry.id === id);
  });

  readonly registry: Signal<CampaignLocaleRegistry> = computed(() =>
    campaignLocaleRegistryFromManifest(this.activeCampaign()),
  );

  readonly locales = computed(() => this.registry().locales);
  readonly currentLocale = computed(() => {
    const campaign = this.activeCampaign();
    return campaign ? this.localeForCampaign(campaign) : this.registry().defaultLocale;
  });
  readonly direction = computed(() => {
    const configuredDirection = this.locales().find(
      ({ tag }) => tag === this.currentLocale(),
    )?.direction;
    return configuredDirection ?? 'auto';
  });

  setLocale(locale: string): void {
    const campaign = this.activeCampaign();
    const selected = configuredLocale(this.registry(), locale);
    if (campaign === undefined || selected === undefined) return;
    this.preferences.update((preferences) => new Map(preferences).set(campaign.id, selected));
    this.save(campaign.id, selected);
    void this.router.navigate([], {
      queryParams: { lang: selected },
      queryParamsHandling: 'merge',
      preserveFragment: true,
      replaceUrl: true,
      scroll: 'manual',
      info: CAMPAIGN_LOCALE_NAVIGATION,
    });
  }

  resolve(value: LocalizedText | undefined): string {
    return this.resolveDetailed(value).value;
  }

  resolveDetailed(value: LocalizedText | undefined): ResolvedLocalizedText {
    return resolveLocalizedText(value, this.currentLocale(), this.registry());
  }

  registryForCampaign(campaign: CampaignManifestEntry): CampaignLocaleRegistry {
    return campaignLocaleRegistryFromManifest(campaign);
  }

  localeForCampaign(campaign: CampaignManifestEntry): string {
    const registry = this.registryForCampaign(campaign);
    const query = campaign.id === this.campaigns.activeCampaignId() ? this.queryLocale() : null;
    const preferred = this.preferences().get(campaign.id) ?? this.load(campaign.id);
    return (
      configuredLocale(registry, query) ??
      configuredLocale(registry, preferred) ??
      registry.defaultLocale
    );
  }

  resolveForCampaign(campaign: CampaignManifestEntry, value: LocalizedText | undefined): string {
    return resolveLocalizedText(
      value,
      this.localeForCampaign(campaign),
      this.registryForCampaign(campaign),
    ).value;
  }

  private load(campaignId: string): string | null {
    try {
      return localStorage.getItem(`${STORAGE_PREFIX}${campaignId}`);
    } catch {
      return null;
    }
  }

  private save(campaignId: string, locale: string): void {
    try {
      localStorage.setItem(`${STORAGE_PREFIX}${campaignId}`, locale);
    } catch {
      // The in-memory choice still applies while storage is unavailable.
    }
  }
}
