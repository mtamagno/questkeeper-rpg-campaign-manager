import { Injectable, inject } from '@angular/core';

import {
  DEFAULT_INTERFACE_LOCALE,
  UI_TEXT_CATALOG,
  UI_TEXT_DEPLOYMENT_OVERRIDES,
  resolveInterfaceLocale,
  type UiTextTree,
} from '@guild/i18n/uiCatalog';
import { LanguageService } from '@guild/services/language.service';
import { CampaignService } from '@guild/services/campaign.service';

type UiTextParameters = Readonly<Record<string, string | number>>;
type LocalizedInterfaceText = Readonly<Record<string, string | undefined>>;

function readPath(root: UiTextTree, path: string): string | undefined {
  let current: unknown = root;
  for (const segment of path.split('.')) {
    if (typeof current !== 'object' || current === null || !(segment in current)) return undefined;
    current = (current as Readonly<Record<string, unknown>>)[segment];
  }
  return typeof current === 'string' ? current : undefined;
}

function interpolate(template: string, parameters: UiTextParameters): string {
  return template.replace(/\{([A-Za-z][A-Za-z0-9_]*)\}/g, (placeholder, name: string) =>
    Object.prototype.hasOwnProperty.call(parameters, name) ? String(parameters[name]) : placeholder,
  );
}

/** Resolves product-owned interface copy from editable, versioned JSON catalogs. */
@Injectable({ providedIn: 'root' })
export class UiTextService {
  private readonly language = inject(LanguageService);
  private readonly campaign = inject(CampaignService);
  private readonly warnedKeys = new Set<string>();

  private localeOrder() {
    const requestedLocale =
      resolveInterfaceLocale(this.language.currentLanguage()) ?? DEFAULT_INTERFACE_LOCALE;
    const visited = new Set<string>();
    const appendLocale = (locale: string | undefined): void => {
      if (locale === undefined || visited.has(locale)) return;
      const catalog = UI_TEXT_CATALOG.locales[locale];
      if (catalog === undefined) return;
      visited.add(locale);
      for (const fallback of catalog.fallbacks) {
        appendLocale(resolveInterfaceLocale(fallback));
      }
    };
    appendLocale(requestedLocale);
    appendLocale(DEFAULT_INTERFACE_LOCALE);

    return visited;
  }
  text(key: string, parameters: UiTextParameters = {}): string {
    const campaignOverrides = this.campaign.activeInterfaceTextOverrides();
    for (const locale of this.localeOrder()) {
      const resolved =
        readPath(campaignOverrides[locale] ?? {}, key) ??
        readPath(UI_TEXT_DEPLOYMENT_OVERRIDES.locales[locale] ?? {}, key) ??
        readPath(UI_TEXT_CATALOG.locales[locale].texts, key);
      if (resolved !== undefined) return interpolate(resolved, parameters);
    }
    if (!this.warnedKeys.has(key)) {
      this.warnedKeys.add(key);
      console.warn(`[QuestKeeper] Missing UI text catalog key: ${key}`);
    }
    return key === 'common.unavailable' ? '…' : this.text('common.unavailable');
  }

  /** Resolves data-owned labels through the interface locale fallback chain. */
  localized(value: LocalizedInterfaceText): string {
    for (const locale of [...this.localeOrder(), ...Object.keys(value)]) {
      const candidate = value[locale];
      if (typeof candidate === 'string' && candidate.trim().length > 0) return candidate;
    }
    return '';
  }
}
