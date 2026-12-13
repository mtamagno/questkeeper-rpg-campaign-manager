const token = document.querySelector('meta[name="manager-token"]').content;
const content = document.querySelector('#content');
const campaignList = document.querySelector('#campaign-list');
const dialog = document.querySelector('#editor-dialog');
const editorForm = document.querySelector('#editor-form');
const fields = document.querySelector('#dialog-fields');
const dialogError = document.querySelector('#dialog-error');
const mobileMenu = document.querySelector('#mobile-menu');
const serviceDialog = document.querySelector('#service-dialog');
const managerSettingsDialog = document.querySelector('#manager-settings-dialog');
const MY_CHARACTERS_KEY = 'questkeeper-manager-my-characters:v1';
const MANAGER_THEME_KEY = 'questkeeper-manager-theme:v1';
const PROJECT_VIEW_KEY = 'questkeeper-manager-project-view:v1';
const MANAGER_THEMES = ['system', 'light', 'dark', 'contrast'];
const PROJECT_VIEWS = ['local', 'recovery', 'publishing', 'appearance'];
const managerThemeMedia = window.matchMedia('(prefers-color-scheme: light)');
const initialCampaignId = new URL(window.location.href).searchParams.get('campaign');

function managerThemePreference() {
  const value = document.documentElement.dataset.managerThemePreference;
  return MANAGER_THEMES.includes(value) ? value : 'system';
}

function resolvedManagerTheme(preference) {
  return preference === 'system' ? (managerThemeMedia.matches ? 'light' : 'dark') : preference;
}

function syncManagerThemeUi() {
  const preference = managerThemePreference();
  const radio = document.querySelector(`[name="managerTheme"][value="${preference}"]`);
  if (radio) radio.checked = true;
  const labels = {
    system: 'System',
    light: 'Light',
    dark: 'Dark',
    contrast: 'High contrast',
  };
  const summary = document.querySelector('#manager-theme-summary');
  if (summary) {
    summary.textContent = `Appearance · ${labels[preference]}`;
    window.managerI18n?.translateTree?.(summary);
  }
}

function setManagerTheme(preference, persist = true) {
  const next = MANAGER_THEMES.includes(preference) ? preference : 'system';
  document.documentElement.dataset.managerThemePreference = next;
  document.documentElement.dataset.managerTheme = resolvedManagerTheme(next);
  if (persist) {
    try {
      if (next === 'system') localStorage.removeItem(MANAGER_THEME_KEY);
      else localStorage.setItem(MANAGER_THEME_KEY, next);
    } catch {}
  }
  syncManagerThemeUi();
}

managerThemeMedia.addEventListener('change', () => {
  if (managerThemePreference() === 'system') setManagerTheme('system', false);
});

function readMyCharacters() {
  try {
    const parsed = JSON.parse(localStorage.getItem(MY_CHARACTERS_KEY) || '{}');
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return Object.fromEntries(
      Object.entries(parsed).filter(
        ([campaignId, characterId]) =>
          campaignId.trim() && typeof characterId === 'string' && characterId.trim(),
      ),
    );
  } catch {
    return {};
  }
}

const state = {
  campaigns: [],
  campaign: null,
  selectedId: null,
  tab: 'overview',
  libraryMode: true,
  projectMode: false,
  scribeMode: false,
  aiMode: false,
  compendiumMode: false,
  compendia: { packages: [], entries: [], conflicts: [] },
  compendiumImport: null,
  compendiumSearch: '',
  entityTranslations: null,
  aiConfigureExpanded: false,
  firstRunEvaluated: false,
  advancedMode: localStorage.getItem('questkeeper-manager-advanced') === 'true',
  projectView: PROJECT_VIEWS.includes(sessionStorage.getItem(PROJECT_VIEW_KEY))
    ? sessionStorage.getItem(PROJECT_VIEW_KEY)
    : 'local',
  projectOutcome: null,
  myCharacters: readMyCharacters(),
  project: {
    dependenciesReady: false,
    companion: { action: 'prepare', label: 'Start Companion', status: 'Preparation required' },
    transcriber: { configured: false, environmentReady: false },
    jobs: {},
    ai: null,
    languageCatalog: [],
    rulesetProfiles: [],
    storage: null,
  },
  editor: null,
  editorDirty: false,
};

function selectedMyCharacter() {
  const characterId = state.selectedId ? state.myCharacters[state.selectedId] : undefined;
  return state.campaign?.characters?.find((character) => character.id === characterId);
}

function setMyCharacter(characterId) {
  if (!state.selectedId) return;
  if (state.myCharacters[state.selectedId] === characterId) {
    delete state.myCharacters[state.selectedId];
  } else {
    state.myCharacters[state.selectedId] = characterId;
  }
  localStorage.setItem(MY_CHARACTERS_KEY, JSON.stringify(state.myCharacters));
  render();
}

function myCharacterCompanionUrl(baseUrl) {
  if (!state.selectedId) return baseUrl;
  const url = new URL(baseUrl, window.location.href);
  const character = selectedMyCharacter();
  url.pathname = character
    ? `/${encodeURIComponent(state.selectedId)}/party/${encodeURIComponent(character.id)}`
    : `/${encodeURIComponent(state.selectedId)}`;
  return url.toString();
}

function escapeHtml(value = '') {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function localized(value, language = 'en') {
  if (typeof value === 'string') return value;
  return value?.[language] || value?.en || Object.values(value ?? {}).find(Boolean) || '';
}

function updateNpcLabel(previous, submitted, locale) {
  if (!previous || typeof previous !== 'object') return submitted;
  return submitted === localized(previous, locale)
    ? previous
    : { ...previous, [locale]: submitted };
}

function slugify(value) {
  return String(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.method && options.method !== 'GET' ? { 'X-Manager-Token': token } : {}),
      ...options.headers,
    },
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(translate(result.error || `Error ${response.status}`));
  return result;
}

function toast(message, error = false) {
  const element = document.createElement('div');
  element.className = `toast${error ? ' error' : ''}`;
  element.textContent = message;
  document.querySelector('#toast-region').append(element);
  setTimeout(() => element.remove(), 4200);
}

function clearDialogError() {
  dialogError.hidden = true;
  dialogError.textContent = '';
}

function showDialogError(message, invalidField) {
  const safeMessage = String(message || translate('The entry could not be saved.')).slice(0, 500);
  dialogError.innerHTML = `<strong>${escapeHtml(translate('Could not save your changes'))}</strong><p>${escapeHtml(safeMessage)}</p>`;
  if (invalidField) {
    invalidField.id ||= `dialog-invalid-${Date.now()}`;
    const link = document.createElement('a');
    link.href = `#${invalidField.id}`;
    link.textContent = translate('Review the first invalid field');
    link.addEventListener('click', (event) => {
      event.preventDefault();
      invalidField.focus();
    });
    dialogError.append(link);
  }
  dialogError.hidden = false;
  dialogError.focus();
}

function translate(message) {
  return window.managerI18n?.translate?.(message) ?? message;
}

async function quitManager(scope = 'all') {
  const confirmation = translate(
    scope === 'all'
      ? 'Stop all local QuestKeeper services? Manager, Companion and every service started here will close.'
      : 'Quit only the Campaign Manager? The local Companion will keep running until you stop it separately.',
  );
  if (!confirm(confirmation)) return;
  const button = document.querySelector('#quit-manager');
  button.disabled = true;
  button.textContent = translate('Stopping local services…');
  const result = await api('/api/shutdown', {
    method: 'POST',
    body: JSON.stringify({ confirmation: 'quit', scope }),
  });
  document.body.innerHTML = `<main class="shutdown-screen" role="status" aria-live="polite"><div class="shutdown-screen__sigil" aria-hidden="true">✦</div><h1>QuestKeeper is closed</h1><p>The Campaign Manager and the local services it started have stopped safely.</p><p>You can close this browser tab. Your published Companion remains online.</p></main>`;
  if (scope === 'manager') {
    document.body.innerHTML = `<main class="shutdown-screen" role="status" aria-live="polite"><div class="shutdown-screen__sigil" aria-hidden="true">&#10022;</div><h1>Campaign Manager is closed</h1><p>The Campaign Manager has stopped. Your local Companion is still available.</p><p>You can close this browser tab. Your published Companion remains online.</p></main>`;
  }
  window.managerI18n?.translateTree?.();
  document.title = result.message;
}

async function openLocalCompanion() {
  const handshake = await api('/api/companion-handshake', {
    method: 'POST',
    body: JSON.stringify({ campaignId: state.selectedId }),
  });
  window.open(myCharacterCompanionUrl(handshake.url), '_blank', 'noopener');
}

async function stopCompanion() {
  if (!confirm(translate('Stop the local Companion? The Campaign Manager will remain open.'))) {
    return;
  }
  await api('/api/actions/preview-stop', { method: 'POST', body: '{}' });
  serviceDialog.close();
  toast('The local Companion is stopping.');
  void refreshJobs();
}

function setMenuOpen(open) {
  document.body.classList.toggle('menu-open', open);
  mobileMenu.setAttribute('aria-expanded', String(open));
}

async function loadState({ selectFirst = false, allowFirstRunPrompt = false } = {}) {
  const result = await api('/api/state');
  state.campaigns = result.campaigns;
  state.sharingText = result.sharingText;
  state.studioText = result.studioText;
  const importButton = document.querySelector('#import-campaign');
  importButton.disabled = result.managed;
  importButton.title = result.managed ? accessText('bulk') : '';
  state.managed = result.managed;
  state.project = {
    dependenciesReady: result.dependenciesReady,
    companion: result.companion,
    transcriber: result.transcriber,
    jobs: result.jobs,
    ai: result.ai,
    languageCatalog: result.languageCatalog ?? [],
    rulesetProfiles: result.rulesetProfiles ?? [],
    publishing: result.publishing,
    storage: result.storage,
  };
  const requestedCampaign = result.campaigns.find((campaign) => campaign.id === initialCampaignId);
  if ((selectFirst || requestedCampaign) && !state.selectedId && result.campaigns.length) {
    state.selectedId = requestedCampaign?.id ?? result.campaigns[0].id;
    state.campaign = await api(`/api/campaigns/${encodeURIComponent(state.selectedId)}`);
    state.libraryMode = false;
  }
  if (allowFirstRunPrompt && !state.firstRunEvaluated) {
    state.firstRunEvaluated = true;
    if ((result.ai?.config?.setupState ?? 'unseen') === 'unseen') {
      state.aiConfigureExpanded = false;
    }
  }
  renderSidebar();
  render();
}

async function selectCampaign(id) {
  state.selectedId = id;
  state.projectMode = false;
  state.scribeMode = false;
  state.aiMode = false;
  state.compendiumMode = false;
  state.libraryMode = false;
  state.campaign = await api(`/api/campaigns/${encodeURIComponent(id)}`);
  state.entityTranslations = null;
  state.tab = 'overview';
  setMenuOpen(false);
  renderSidebar();
  render();
}

function renderSidebar() {
  const campaigns = filteredCampaigns();
  campaignList.innerHTML = campaigns.length
    ? campaigns
        .map(
          (item) => `
          <button class="campaign-link ${item.id === state.selectedId && !state.libraryMode && !state.projectMode && !state.scribeMode && !state.aiMode && !state.compendiumMode ? 'active' : ''}" data-campaign="${escapeHtml(item.id)}">
            <span class="campaign-link__sigil">${escapeHtml(localized(item.name).charAt(0).toUpperCase() || '✦')}</span>
            <span><strong>${escapeHtml(localized(item.name, item.defaultLanguage ?? 'en'))}</strong><small>${escapeHtml(localized(item.status, item.defaultLanguage ?? 'en') || 'Campaign')}</small></span>
            <span class="campaign-link__count">${item.counts.characters}</span>
          </button>`,
        )
        .join('')
    : '<div class="empty">No campaigns found.</div>';
  document.querySelector('#show-library').classList.toggle('active', state.libraryMode);
  document.querySelector('#show-compendia').classList.toggle('active', state.compendiumMode);
  renderAiSetupNavigation();
}

function filteredCampaigns() {
  const query = document.querySelector('#campaign-search').value.trim().toLowerCase();
  return state.campaigns.filter((item) =>
    `${localized(item.name)} ${localized(item.description)} ${localized(item.status)}`
      .toLowerCase()
      .includes(query),
  );
}

function rulesetPublicLabel(gameSystem, legacyEdition = '', language = 'en') {
  const authoredLabel = String(gameSystem?.edition ?? legacyEdition).trim();
  const legacy = String(legacyEdition).toLowerCase();
  const inferredId =
    gameSystem?.id ||
    (legacy.includes('2024') || legacy.includes('5.5')
      ? 'dnd-2024'
      : legacy.includes('d&d') || legacy.includes('dungeons & dragons') || legacy.includes('5e')
        ? 'dnd-2014'
        : legacy.includes('pathfinder')
          ? 'pf2e-remaster'
          : legacy.includes('cthulhu')
            ? 'coc7e'
            : 'generic');
  const labels = {
    'dnd-2014': {
      en: 'Dungeons & Dragons · 5th Edition (2014)',
      it: 'Dungeons & Dragons · 5a Edizione (2014)',
    },
    'dnd-2024': {
      en: 'Dungeons & Dragons · 5th Edition (2024)',
      it: 'Dungeons & Dragons · 5a Edizione (2024)',
    },
    'pf2e-remaster': {
      en: 'Pathfinder · Second Edition Remaster',
      it: 'Pathfinder · Seconda Edizione Remaster',
    },
    coc7e: { en: 'Call of Cthulhu · 7th Edition', it: 'Call of Cthulhu · 7a Edizione' },
  };
  const known = labels[inferredId];
  if (known) return known[language] ?? known.en;
  return authoredLabel || (language === 'it' ? 'GDR personalizzato' : 'Custom RPG');
}

function showLibrary() {
  state.libraryMode = true;
  state.projectMode = false;
  state.scribeMode = false;
  state.aiMode = false;
  state.compendiumMode = false;
  setMenuOpen(false);
  renderSidebar();
  render();
}

function renderAiSetupNavigation() {
  const button = document.querySelector('#show-ai-setup');
  const status = document.querySelector('#ai-setup-state');
  if (!button || !status) return;
  const setupState = state.project.ai?.config?.setupState ?? 'unseen';
  const hasError = Object.entries(state.project.jobs ?? {}).some(
    ([kind, job]) => kind.startsWith('ai-') && job?.status === 'failed',
  );
  const labels = {
    unseen: 'Choose setup',
    deferred: 'Remind me later',
    manual: 'Manual mode',
    draft: 'Draft saved',
    complete: 'Ready',
  };
  status.textContent = hasError ? 'Needs attention' : (labels[setupState] ?? labels.unseen);
  button.dataset.setupState = hasError ? 'error' : setupState;
  button.classList.toggle('is-incomplete', setupState !== 'complete');
  button.classList.toggle('is-error', hasError);
}

function renderCompanionAction() {
  const control = state.project.companion ?? {
    action: 'prepare',
    label: 'Start Companion',
    status: 'Preparation required',
  };
  const button = document.querySelector('#open-companion');
  const status = document.querySelector('#companion-state');
  const stopButton = document.querySelector('#stop-companion');
  button.textContent = control.label;
  if (control.action === 'open' && selectedMyCharacter()) {
    button.textContent = 'Open my character';
  }
  button.dataset.companionAction = control.action;
  button.disabled = control.action === 'wait';
  button.title = control.status;
  status.textContent = control.status;
  status.className = `companion-state companion-state--${control.action}`;
  stopButton.hidden = control.canStop !== true;
  document.querySelector('#service-stop-companion').disabled = control.canStop !== true;
}

function render() {
  renderCompanionAction();
  if (state.aiMode) {
    renderAiSetup();
    return;
  }
  if (state.compendiumMode) {
    renderCompendia();
    return;
  }
  if (state.scribeMode) {
    renderScribe();
    return;
  }
  if (state.projectMode) {
    renderProject();
    return;
  }
  if (state.libraryMode) {
    renderLibrary();
    return;
  }
  if (!state.campaign) {
    document.querySelector('#page-title').textContent = 'Your adventure archive';
    content.innerHTML = `
      <div class="welcome"><div class="welcome__inner">
        <div class="welcome__icon">✦</div>
        <span class="eyebrow">No JSON. No folders to copy.</span>
        <h2>Your next campaign starts here</h2>
        <p>Create a world, gather the party and chronicle each session through friendly forms. Campaign Companion prepares the files for you.</p>
        <div class="welcome__actions"><button class="primary-button" data-action="new-campaign">Create your first campaign</button><button class="secondary-button" data-action="import">Import a backup</button></div>
      </div></div>`;
    return;
  }
  renderCampaign();
}

function renderLibrary() {
  const campaigns = filteredCampaigns();
  document.querySelector('#page-title').textContent = 'Campaign Library';
  if (state.campaigns.length === 0) {
    content.innerHTML = `<div class="welcome"><div class="welcome__inner"><div class="welcome__icon" aria-hidden="true">&#10022;</div><span class="eyebrow">No JSON. No folders to copy.</span><h2>Your next campaign starts here</h2><p>Create a world, gather the party and chronicle each session through friendly forms.</p><div class="welcome__actions"><button class="primary-button" data-action="new-campaign">Create your first campaign</button><button class="secondary-button" data-action="import">Import a backup</button></div></div></div>`;
    return;
  }
  content.innerHTML = `
    <section class="library" aria-labelledby="library-title">
      <header class="library__header"><div><span class="eyebrow">Choose your table</span><h2 id="library-title">Your campaign library</h2><p>Open a chronicle or manage it without losing your place in the archive.</p></div><button class="primary-button" data-action="new-campaign">New campaign</button></header>
      ${
        campaigns.length
          ? `<div class="library-grid">${campaigns
              .map((item) => {
                const language = item.defaultLanguage ?? item.languages?.[0] ?? 'en';
                const name = localized(item.name, language) || 'Untitled campaign';
                const cover = item.thumbnail ? campaignAssetFor(item.id, item.thumbnail) : '';
                return `<article class="library-card">
            <div class="library-card__cover">${cover ? `<img src="${escapeHtml(cover)}" alt="" />` : `<span aria-hidden="true">${escapeHtml(name.charAt(0).toUpperCase() || '✦')}</span>`}</div>
            <div class="library-card__body"><div><span class="status-pill">${escapeHtml(localized(item.status, language) || 'Campaign')}</span><span class="library-card__ruleset">${escapeHtml(rulesetPublicLabel(item.gameSystem, item.details?.edition, language))}</span><h3>${escapeHtml(name)}</h3><p>${escapeHtml(localized(item.description, language) || 'A campaign ready to be chronicled.')}</p></div>
            <dl class="library-card__metrics"><div><dt>Party</dt><dd>${item.counts.characters}</dd></div><div><dt>NPCs</dt><dd>${item.counts.npcs}</dd></div><div><dt>Sessions</dt><dd>${item.counts.sessions}</dd></div><div><dt>Places</dt><dd>${item.counts.maps}</dd></div></dl>
            ${sharingPanel(item)}
            <footer class="library-card__actions"><button class="primary-button" data-library-action="open" data-id="${escapeHtml(item.id)}">Open campaign</button><details class="library-card__menu" ${sharedReadOnly(item) ? 'hidden' : ''}><summary aria-label="More actions for ${escapeHtml(name)}">•••</summary><div><button type="button" data-library-action="edit" data-id="${escapeHtml(item.id)}">Edit details</button><button type="button" data-library-action="backup" data-id="${escapeHtml(item.id)}">Download backup</button></div></details></footer></div>
          </article>`;
              })
              .join('')}</div>`
          : '<div class="library-empty"><strong>No matching campaigns</strong><p>Try another search or create a new adventure.</p></div>'
      }
    </section>`;
}

async function showCompendia() {
  state.libraryMode = false;
  state.projectMode = false;
  state.scribeMode = false;
  state.aiMode = false;
  state.compendiumMode = true;
  setMenuOpen(false);
  await loadCompendia();
  renderSidebar();
  renderCompendia();
}

async function loadCompendia() {
  state.compendia = await api(
    `/api/compendia${state.compendiumSearch ? `?q=${encodeURIComponent(state.compendiumSearch)}` : ''}`,
  );
}

function compendiumEntryCard(entry = {}, index = 0, primaryLocale = 'en') {
  const name = localized(entry.name, primaryLocale);
  const summary = localized(entry.summary ?? entry.description, primaryLocale);
  return `<article class="compendium-entry-editor" data-compendium-entry>
    <div class="compendium-entry-editor__header"><strong>Entry ${index + 1}</strong><button class="quiet-button" type="button" data-compendium-remove-entry>Remove</button></div>
    <div class="form-grid">
      ${field('compendiumEntryId', 'Stable entry ID', entry.id ?? '', { required: true, hint: 'Lowercase letters, numbers, dots, underscores and hyphens.' })}
      ${field('compendiumEntryType', 'Type', entry.type ?? 'rule', { required: true, hint: 'Examples: spell, item, class, ability or rule.' })}
      ${field('compendiumEntryName', `Name · ${primaryLocale}`, name, { required: true })}
      ${field('compendiumEntrySummary', `Summary / table notes · ${primaryLocale}`, summary, { type: 'textarea', wide: true })}
      ${field('compendiumEntryReferences', 'Qualified references', (entry.references ?? []).join('\n'), { type: 'textarea', hint: 'Optional, one per line: namespace:type:id.' })}
      ${field('compendiumEntryOverride', 'Explicit override target', entry.overrideOf ?? '', { hint: 'Optional advanced reference: namespace:type:id. Never inferred.' })}
      <details class="field field--wide compendium-localizations"><summary>Other language values</summary><p>Optional JSON objects preserve translations when this package has several locales.</p>${field('compendiumEntryNameJson', 'Localized names', JSON.stringify(entry.name ?? {}, null, 2), { type: 'textarea', wide: true })}${field('compendiumEntrySummaryJson', 'Localized summaries', JSON.stringify(entry.summary ?? entry.description ?? {}, null, 2), { type: 'textarea', wide: true })}</details>
    </div>
  </article>`;
}

function compendiumPackageForm(pkg) {
  const manifest = pkg?.manifest ?? {};
  const source = manifest.source ?? {};
  const license = manifest.license ?? {};
  const locales = manifest.locales ?? ['en'];
  const primaryLocale = locales[0] ?? 'en';
  const suggestedNamespace = `table.${state.selectedId || 'my-table'}`.replace(/[^a-z0-9.-]/g, '-');
  return [
    `<section class="compendium-editor-intro field--wide"><strong>Private by default</strong><p>QuestKeeper stores this package in protected user data. Publication and redistribution rights are never inferred from a title, game or source.</p></section>`,
    section('Package identity'),
    field('compendiumNamespace', 'Stable namespace', manifest.namespace ?? suggestedNamespace, {
      required: true,
      hint: 'Example: table.night-owls. It cannot be renamed after the first save.',
    }),
    field('compendiumVersion', 'Version', manifest.version ?? '1.0.0', {
      required: true,
      hint: 'Semantic version, for example 1.0.0.',
    }),
    field('compendiumOwner', 'Owner / author', manifest.owner ?? '', { required: true }),
    field('compendiumLocales', 'Languages', locales.join(', '), {
      required: true,
      hint: 'BCP-47 language tags separated by commas, for example en, it.',
    }),
    section('Source and ruleset'),
    field('compendiumSourceName', 'Source name', source.name ?? 'Personal table notes', {
      required: true,
    }),
    field('compendiumSourceUrl', 'Source URL or local URI', source.url ?? '', {
      hint: 'Leave empty for a private questkeeper://local/... URI.',
    }),
    field('compendiumRuleset', 'Game system ID', manifest.ruleset?.id ?? 'generic', {
      required: true,
    }),
    field('compendiumEdition', 'System / edition', manifest.ruleset?.edition ?? 'House rules', {
      required: true,
    }),
    section('Sharing permission'),
    field('compendiumVisibility', 'Package visibility', manifest.visibility ?? 'private', {
      type: 'select',
      values: [
        ['private', 'Private · keep on this device'],
        ['public', 'Public · eligible only after license review'],
      ],
    }),
    `<label class="consent-check field--wide"><input name="compendiumRedistributable" type="checkbox" ${license.redistributable ? 'checked' : ''} /> I own or have verified permission to redistribute this material. QuestKeeper will not infer this right.</label>`,
    field('compendiumLicenseId', 'License identifier', license.id ?? 'All-Rights-Reserved', {
      required: true,
    }),
    field('compendiumLicenseUrl', 'License URL or local URI', license.url ?? ''),
    field(
      'compendiumAttribution',
      'Required attribution',
      license.attribution ?? manifest.owner ?? '',
      {
        required: true,
      },
    ),
    field(
      'compendiumTransformations',
      'Permitted transformations',
      (license.permittedTransformations ?? []).join('\n'),
      { type: 'textarea', hint: 'One per line. Leave empty when no permission was granted.' },
    ),
    section('Entries'),
    `<div class="compendium-entry-heading field--wide"><div><strong>Package entries</strong><small>Namespaced references prevent one package from silently hijacking another.</small></div><button class="secondary-button" type="button" data-compendium-add-entry>Add entry</button></div>`,
    `<div class="compendium-entry-list field--wide" data-compendium-entries>${(pkg?.entries ?? []).map((entry, index) => compendiumEntryCard(entry, index, primaryLocale)).join('')}</div>`,
  ].join('');
}

function openCompendiumEditor(pkg) {
  openDialog({
    title: pkg ? 'Edit local compendium' : 'New local compendium',
    eyebrow: 'Private rules & notes',
    html: compendiumPackageForm(pkg),
    editor: { kind: 'compendium', previousNamespace: pkg?.manifest?.namespace, original: pkg },
  });
  const namespace = fields.querySelector('[name="compendiumNamespace"]');
  if (pkg && namespace) namespace.readOnly = true;
}

function parseLocalizedJson(value, label) {
  try {
    const parsed = JSON.parse(value || '{}');
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error();
    return parsed;
  } catch {
    throw new Error(`${label} must be a JSON object keyed by language.`);
  }
}

function buildCompendiumPackage(form) {
  const namespace = form.get('compendiumNamespace').toString().trim();
  const locales = form
    .get('compendiumLocales')
    .toString()
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
  const primaryLocale = locales[0] || 'en';
  const sourceUrl =
    form.get('compendiumSourceUrl').toString().trim() || `questkeeper://local/${namespace}`;
  const licenseUrl = form.get('compendiumLicenseUrl').toString().trim() || sourceUrl;
  const sourceName = form.get('compendiumSourceName').toString().trim();
  const entries = [...fields.querySelectorAll('[data-compendium-entry]')].map((card) => {
    const name = parseLocalizedJson(
      card.querySelector('[name="compendiumEntryNameJson"]').value,
      'Localized names',
    );
    const summary = parseLocalizedJson(
      card.querySelector('[name="compendiumEntrySummaryJson"]').value,
      'Localized summaries',
    );
    name[primaryLocale] = card.querySelector('[name="compendiumEntryName"]').value.trim();
    summary[primaryLocale] = card.querySelector('[name="compendiumEntrySummary"]').value.trim();
    const overrideOf = card.querySelector('[name="compendiumEntryOverride"]').value.trim();
    return {
      id: card.querySelector('[name="compendiumEntryId"]').value.trim(),
      type: card.querySelector('[name="compendiumEntryType"]').value.trim(),
      name,
      summary,
      references: card
        .querySelector('[name="compendiumEntryReferences"]')
        .value.split('\n')
        .map((value) => value.trim())
        .filter(Boolean),
      ...(overrideOf ? { overrideOf } : {}),
      citations: [{ label: sourceName, url: sourceUrl }],
    };
  });
  return {
    manifest: {
      schemaVersion: 1,
      namespace,
      version: form.get('compendiumVersion').toString().trim(),
      kind: 'local',
      visibility: form.get('compendiumVisibility').toString(),
      owner: form.get('compendiumOwner').toString().trim(),
      source: {
        name: sourceName,
        url: sourceUrl,
        upstreamVersion: form.get('compendiumVersion').toString().trim(),
        reviewedOn: new Date().toISOString().slice(0, 10),
        updatePolicy: 'Manual review through QuestKeeper Campaign Manager.',
      },
      ruleset: {
        id: form.get('compendiumRuleset').toString().trim(),
        edition: form.get('compendiumEdition').toString().trim(),
      },
      locales,
      license: {
        id: form.get('compendiumLicenseId').toString().trim(),
        url: licenseUrl,
        attribution: form.get('compendiumAttribution').toString().trim(),
        redistributable: form.get('compendiumRedistributable') === 'on',
        permittedTransformations: form
          .get('compendiumTransformations')
          .toString()
          .split('\n')
          .map((value) => value.trim())
          .filter(Boolean),
      },
    },
    entries,
  };
}

function renderCompendia() {
  document.querySelector('#page-title').textContent = 'Local compendia';
  const data = state.compendia ?? { packages: [], entries: [], conflicts: [] };
  const pending = state.compendiumImport;
  content.innerHTML = `
    <div class="compendium-workspace">
      <section class="project-panel compendium-hero"><div><span class="eyebrow">Private rules & table notes</span><h2>Your local compendia</h2><p>Create or import versioned packages without changing bundled rules. Local material stays on this device and sharing exports exclude it by default.</p></div><div class="action-row"><button class="primary-button" data-compendium-action="new">New package</button><button class="secondary-button" data-compendium-action="choose-import">Preview import</button></div></section>
      <ol class="workflow-strip" aria-label="Compendium workflow"><li><strong>1 · Create or preview</strong><span>Start manually or inspect a package before writing.</span></li><li><strong>2 · Verify rights</strong><span>Review source, license and attribution.</span></li><li><strong>3 · Resolve</strong><span>Fix conflicts and invalid references before import.</span></li></ol>
      ${pending ? `<section class="project-panel compendium-import-review"><span class="eyebrow">Import preview · nothing written yet</span><h2>${escapeHtml(pending.preview.namespace || 'Invalid package')}</h2><dl class="compendium-preview-metrics"><div><dt>Entries</dt><dd>${pending.preview.entries}</dd></div><div><dt>Version</dt><dd>${escapeHtml(pending.preview.incomingVersion || '—')}</dd></div><div><dt>Conflicts</dt><dd>${pending.preview.conflicts.length}</dd></div><div><dt>Invalid links</dt><dd>${pending.preview.invalidLinks.length}</dd></div></dl>${pending.preview.errors.length ? `<div class="dialog__error"><strong>Validation errors</strong><ul>${pending.preview.errors.map((error) => `<li>${escapeHtml(error)}</li>`).join('')}</ul></div>` : ''}${pending.preview.invalidLinks.length ? `<div class="dialog__error"><strong>References to review</strong><ul>${pending.preview.invalidLinks.map((item) => `<li><code>${escapeHtml(item.entry)}</code> → <code>${escapeHtml(item.reference)}</code> (${escapeHtml(item.reason)})</li>`).join('')}</ul></div>` : ''}${pending.preview.overwriteRequired ? '<label class="consent-check"><input type="checkbox" data-compendium-overwrite /> Replace the installed namespace only after this preview.</label>' : ''}<div class="action-row"><button class="primary-button" data-compendium-action="confirm-import" ${pending.preview.valid ? '' : 'disabled'}>Import reviewed package</button><button class="secondary-button" data-compendium-action="cancel-import">Cancel</button></div></section>` : ''}
      <section class="project-panel"><div class="compendium-search-heading"><div><span class="eyebrow">Installed packages</span><h2>${data.packages.length} local package${data.packages.length === 1 ? '' : 's'}</h2></div><label class="search compendium-search"><span aria-hidden="true">⌕</span><input data-compendium-search type="search" value="${escapeHtml(state.compendiumSearch)}" placeholder="Search names, types or qualified IDs" /></label></div>${data.packages.length ? `<div class="compendium-package-grid">${data.packages.map((pkg) => `<article class="compendium-package-card"><div><span class="status-pill">${escapeHtml(pkg.visibility)}</span><span class="compendium-package-card__version">v${escapeHtml(pkg.version)}</span><h3>${escapeHtml(pkg.namespace)}</h3><p>${escapeHtml(pkg.source.name)} · ${escapeHtml(pkg.ruleset.edition)}</p></div><dl><div><dt>Entries</dt><dd>${pkg.entries}</dd></div><div><dt>Languages</dt><dd>${pkg.locales.map(escapeHtml).join(', ')}</dd></div><div><dt>License</dt><dd>${escapeHtml(pkg.license)}</dd></div></dl><footer><button class="secondary-button" data-compendium-action="edit" data-namespace="${escapeHtml(pkg.namespace)}">Edit</button><button class="secondary-button" data-compendium-action="export" data-namespace="${escapeHtml(pkg.namespace)}" data-private="${pkg.visibility === 'private'}">Export</button></footer></article>`).join('')}</div>` : '<div class="library-empty"><strong>No local packages yet</strong><p>Create personal rules or preview a package before importing it.</p></div>'}</section>
      <section class="project-panel"><span class="eyebrow">Resolved search</span><h2>${data.entries.length} matching entr${data.entries.length === 1 ? 'y' : 'ies'}</h2>${
        data.entries.length
          ? `<div class="compendium-result-list">${data.entries
              .slice(0, 100)
              .map(
                (entry) =>
                  `<article><code>${escapeHtml(entry.qualifiedId)}</code><h3>${escapeHtml(localized(entry.name))}</h3><p>${escapeHtml(localized(entry.summary) || entry.type)} · ${escapeHtml(entry.source)}</p></article>`,
              )
              .join('')}</div>`
          : '<p>No matching entries. Search includes bundled and local packages while preserving qualified identity.</p>'
      }</section>
    </div>`;
}

function downloadJson(value, fileName) {
  const blob = new Blob([`${JSON.stringify(value, null, 2)}\n`], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

async function previewCompendiumFile(file) {
  const pkg = JSON.parse(await file.text());
  const preview = await api('/api/compendia/import-preview', {
    method: 'POST',
    body: JSON.stringify(pkg),
  });
  state.compendiumImport = { package: preview.package, preview };
  renderCompendia();
}

async function saveCompendium(form) {
  const pkg = buildCompendiumPackage(form);
  const namespace = state.editor.previousNamespace || pkg.manifest.namespace;
  const path = state.editor.previousNamespace
    ? `/api/compendia/${encodeURIComponent(namespace)}`
    : '/api/compendia/import';
  await api(path, {
    method: state.editor.previousNamespace ? 'PUT' : 'POST',
    body: JSON.stringify({ package: pkg, overwriteConfirmed: false }),
  });
  await loadCompendia();
}

function campaignAssetFor(campaignId, path) {
  if (!path || !campaignId) return '';
  const prefix = `campaigns/${campaignId}/`;
  const relativePath = path.startsWith(prefix) ? path.slice(prefix.length) : path;
  return `/campaign-assets/${encodeURIComponent(campaignId)}/${relativePath
    .split('/')
    .map(encodeURIComponent)
    .join('/')}`;
}

function campaignAsset(path) {
  return campaignAssetFor(state.selectedId, path);
}

function renderCampaign() {
  const data = state.campaign;
  const item = state.campaigns.find((c) => c.id === state.selectedId);
  if (data.readOnly) {
    document.querySelector('#page-title').textContent = localized(
      data.manifestEntry.name,
      data.manifestEntry.defaultLanguage,
    );
    content.innerHTML =
      '<section class="project-panel"><p>' +
      escapeHtml(accessText('readonly')) +
      '</p>' +
      sharingPanel({ ...item, access: data.access }) +
      '</section>';
    return;
  }
  const displayLanguage =
    data.manifestEntry.defaultLanguage ?? data.manifestEntry.languages?.[0] ?? 'en';
  const title = localized(data.manifestEntry.name, displayLanguage);
  document.querySelector('#page-title').textContent = title;
  const heroPath = data.manifestEntry.thumbnail || data.campaign.heroImages?.[0];
  const tabs = [
    ['overview', 'Overview'],
    ...(!item?.access || ['owner', 'gm'].includes(item.access.mode)
      ? [['preparation', studioText('prep')]]
      : []),
    ['characters', `Characters · ${data.characters.length}`],
    ['npcs', `NPCs · ${data.npcs.length}`],
    ['sessions', `Sessions · ${data.sessions.length}`],
    ['maps', `Locations · ${data.maps.length}`],
    ['quests', `Quest Log · ${(data.quests ?? []).length}`],
    [
      'relationships',
      `Relationships · ${(data.partyRelationships?.length ?? 0) + (data.npcRelationships?.length ?? 0)}`,
    ],
    ['translations', 'Translations'],
  ];
  content.innerHTML = `
    <section class="campaign-hero">
      ${heroPath ? `<img class="campaign-hero__art" src="${escapeHtml(campaignAsset(heroPath))}" alt="" />` : ''}
      <div class="campaign-hero__scrim"></div>
      <div class="campaign-hero__actions"><button class="secondary-button" data-action="edit-campaign">Edit</button><button class="secondary-button" data-action="export">Backup</button><button class="secondary-button danger-button" data-action="delete-campaign" ${item?.access ? 'hidden' : ''}>Delete</button></div>
      <div class="campaign-hero__copy"><span class="status-pill">${escapeHtml(localized(data.manifestEntry.status, displayLanguage) || 'Campaign')}</span><h2>${escapeHtml(title)}</h2><p>${escapeHtml(localized(data.manifestEntry.description, displayLanguage))}</p></div>
    </section>
    <nav class="tabs" aria-label="Campaign sections">${tabs.map(([id, label]) => `<button class="tab ${state.tab === id ? 'active' : ''}" data-tab="${id}">${escapeHtml(label)}</button>`).join('')}</nav>
    <div id="tab-content">${renderTab()}</div>`;
}

function renderTab() {
  switch (state.tab) {
    case 'preparation':
      return preparationPanel();
    case 'characters':
      return renderEntities('characters', 'Characters', 'Add character');
    case 'npcs':
      return renderEntities('npcs', 'Non-player characters', 'Add NPC');
    case 'sessions':
      return renderEntities('sessions', 'Session chronicles', 'Add session');
    case 'maps':
      return renderEntities('maps', 'Locations and maps', 'Add location');
    case 'quests':
      return renderEntities('quests', 'Quest Log', 'Add quest');
    case 'relationships':
      return renderRelationships();
    case 'translations':
      return renderEntityTranslations();
    default:
      return renderOverview();
  }
}

function translationEntityOptions() {
  const groups = [
    ['characters', state.campaign?.characters ?? []],
    ['npcs', state.campaign?.npcs ?? []],
    ['sessions', state.campaign?.sessions ?? []],
    ['maps', state.campaign?.maps ?? []],
  ];
  return groups.flatMap(([type, items]) =>
    items.map((item) => ({ type, id: item.id, label: `${type} · ${entityName(type, item)}` })),
  );
}

function renderEntityTranslations() {
  const languages = campaignLanguages();
  if (languages.length < 2) {
    return '<section class="project-panel"><h2>Entity translations</h2><p>Add at least two campaign languages before opening a translation batch.</p></section>';
  }
  const workspace = state.entityTranslations;
  const drafts = workspace?.drafts ?? {};
  const source =
    workspace?.sourceLanguage ??
    state.campaign.manifestEntry.localeRegistry?.sourceLocale ??
    state.campaign.manifestEntry.defaultLanguage ??
    languages[0];
  const draftTargets = Object.keys(drafts).filter((language) => languages.includes(language));
  const target = draftTargets.includes(state.entityTranslationTarget)
    ? state.entityTranslationTarget
    : (workspace?.activeTarget ?? draftTargets[0]);
  state.entityTranslationTarget = target;
  const draft = target ? drafts[target] : undefined;
  const entities = translationEntityOptions();
  const counts = (draft?.items ?? []).reduce(
    (result, item) => ({ ...result, [item.status]: (result[item.status] ?? 0) + 1 }),
    {},
  );
  const targetChoices = languages
    .filter((language) => language !== source)
    .map(
      (language) =>
        `<label class="consent-check"><input type="checkbox" data-translation-target value="${escapeHtml(language)}" ${workspace?.targetLanguages?.includes(language) || !workspace ? 'checked' : ''} /> ${escapeHtml(languageName(language))} (${escapeHtml(language)})</label>`,
    )
    .join('');
  const targetReview = draftTargets.length
    ? `<label class="field"><span>Target under review</span><select data-translation-review-target>${draftTargets.map((language) => `<option value="${escapeHtml(language)}" ${language === target ? 'selected' : ''}>${escapeHtml(languageName(language))} · ${escapeHtml(drafts[language].status)}</option>`).join('')}</select></label>`
    : '';
  return `<section class="section-heading"><div><span class="eyebrow">Reviewed localization</span><h2>Entity translations</h2><p>Scan one field, one entity, one type or a selected batch. Missing and stale fields are selected by default.</p></div></section>
    <ol class="workflow-strip" aria-label="Translation workflow"><li><strong>1 · Scan</strong><span>Choose source, targets and scope.</span></li><li><strong>2 · Review</strong><span>Edit every draft; AI is optional.</span></li><li><strong>3 · Apply</strong><span>Publish only explicitly reviewed targets.</span></li></ol>
    <section class="project-panel translation-batch" data-entity-translations>
      <div class="form-grid">
        <label class="field"><span>Source language</span><select data-translation-source>${languages.map((language) => `<option value="${escapeHtml(language)}" ${language === source ? 'selected' : ''}>${escapeHtml(languageName(language))}</option>`).join('')}</select></label>
        <label class="field"><span>Scope</span><select data-translation-scope><option value="all">All entity types</option><option value="characters">Characters</option><option value="npcs">NPCs</option><option value="sessions">Sessions</option><option value="maps">Locations</option><option value="party-relationships">Party relationships</option><option value="npc-relationships">NPC relationships</option><option value="entity">One entity</option></select></label>
        <label class="field"><span>Entity (optional)</span><select data-translation-entity><option value="">Choose after selecting “One entity”</option>${entities.map((item) => `<option value="${escapeHtml(`${item.type}:${item.id}`)}">${escapeHtml(item.label)}</option>`).join('')}</select></label>
        ${targetReview}
      </div>
      <fieldset class="field field--wide"><legend>Target languages to plan</legend><div class="translation-targets">${targetChoices}</div></fieldset>
      <div class="action-row"><button class="primary-button" data-translation-action="plan">Scan translatable fields</button></div>
      ${draft ? `<div class="translation-statuses"><span class="translation-status translation-status--missing">Missing ${counts.missing ?? 0}</span><span class="translation-status translation-status--stale">Stale ${counts.stale ?? 0}</span><span class="translation-status translation-status--current">Current ${counts.current ?? 0}</span><span class="tag">Draft: ${escapeHtml(draft.status)}</span></div>` : '<p>Your recoverable draft will appear here.</p>'}
      ${
        draft?.items?.length
          ? `<div class="translation-batch__items">${draft.items.map((item, index) => `<article class="translation-field"><label class="consent-check"><input type="checkbox" data-translation-selected="${index}" ${item.selected ? 'checked' : ''} /> <strong>${escapeHtml(item.entityType)} / ${escapeHtml(item.entityId)}</strong> · ${escapeHtml(item.path)} <span class="tag">${escapeHtml(item.status)}</span></label><p><strong>${escapeHtml(source)}:</strong> ${escapeHtml(item.source)}</p><label class="field"><span>${escapeHtml(target)} draft</span><textarea data-translation-value="${index}">${escapeHtml(item.draft ?? item.target ?? '')}</textarea></label></article>`).join('')}</div>
        <div class="ai-engine-grid">${engineSelect('entityTranslationEngine', 'Translation model', 'prose', 'Local engines stay on this computer; remote engines receive only checked fields.')}</div>
        <p class="notice">Exact AI scope: ${escapeHtml(defaultEngineValue('prose'))} · ${escapeHtml(source)} → ${escapeHtml(target)} · ${draft.items.filter((item) => item.selected).length} selected fields listed above.</p>
        <label class="consent-check"><input type="checkbox" data-translation-consent /> I consent to sending the exact checked fields to the explicitly selected remote provider/model. Pricing and retention follow that provider's account.</label>
        <label class="consent-check"><input type="checkbox" data-translation-overwrite /> Allow reviewed drafts to replace non-empty target text.</label>
        <div class="action-row"><button class="secondary-button" data-translation-action="ai">Create AI draft for ${escapeHtml(target)}</button><button class="secondary-button" data-translation-action="ai-all">Create missing target drafts</button><button class="secondary-button" data-translation-action="review">Save ${escapeHtml(target)} as reviewed</button><button class="primary-button" data-translation-action="apply" ${draft.status === 'reviewed' ? '' : 'disabled'}>Apply reviewed ${escapeHtml(target)}</button></div>`
          : ''
      }
      ${workspace?.lastReports?.[target] ? `<p class="notice">Completed for ${escapeHtml(target)}: ${workspace.lastReports[target].applied.length} fields applied; ${workspace.lastReports[target].skipped.length} skipped.</p>` : ''}
      ${
        workspace?.lastRun && Object.keys(workspace.lastRun.failures ?? {}).length
          ? `<p class="notice notice--error">Retry needed: ${escapeHtml(
              Object.entries(workspace.lastRun.failures)
                .map(([language, message]) => `${language}: ${message}`)
                .join(' · '),
            )}</p>`
          : ''
      }
    </section>`;
}

function collectEntityTranslationDraft(status) {
  const target = state.entityTranslationTarget;
  const draft = structuredClone(state.entityTranslations?.drafts?.[target]);
  if (!draft) return null;
  for (const [index, item] of draft.items.entries()) {
    item.selected =
      content.querySelector(`[data-translation-selected="${index}"]`)?.checked === true;
    item.draft =
      content.querySelector(`[data-translation-value="${index}"]`)?.value ?? item.draft ?? '';
  }
  draft.status = status ?? draft.status;
  return draft;
}

async function runEntityTranslationAction(action) {
  const base = `/api/campaigns/${encodeURIComponent(state.selectedId)}`;
  if (action === 'plan') {
    const scope = content.querySelector('[data-translation-scope]').value;
    const entityValue = content.querySelector('[data-translation-entity]').value;
    if (scope === 'entity' && !entityValue) throw new Error('Choose the entity to scan.');
    const [entityType, entityId] = entityValue.split(':');
    const entityTypes = scope === 'all' || scope === 'entity' ? undefined : [scope];
    const targetLanguages = [...content.querySelectorAll('[data-translation-target]:checked')].map(
      (input) => input.value,
    );
    state.entityTranslations = await api(`${base}/translations/plan`, {
      method: 'POST',
      body: JSON.stringify({
        sourceLanguage: content.querySelector('[data-translation-source]').value,
        targetLanguages,
        entityTypes: scope === 'entity' && entityType ? [entityType] : entityTypes,
        entityIds: scope === 'entity' && entityId ? [entityId] : [],
      }),
    });
    state.entityTranslationTarget = state.entityTranslations.activeTarget;
    renderCampaign();
    return;
  }
  const reviewed = action === 'review' || action === 'apply';
  const draft = collectEntityTranslationDraft(reviewed ? 'reviewed' : 'draft');
  if (draft && action !== 'ai-all') {
    state.entityTranslations = await api(`${base}/translations/draft`, {
      method: 'PUT',
      body: JSON.stringify({ draft, targetLanguage: state.entityTranslationTarget }),
    });
  }
  if (action === 'ai' || action === 'ai-all') {
    const engineValue = content.querySelector('[name="entityTranslationEngine"]')?.value;
    const targetLanguages =
      action === 'ai-all'
        ? Object.entries(state.entityTranslations.drafts ?? {})
            .filter(([, item]) => !['draft', 'reviewed', 'applied'].includes(item.status))
            .map(([language]) => language)
        : [state.entityTranslationTarget];
    state.entityTranslations = await api(`${base}/ai/translate-entities`, {
      method: 'POST',
      body: JSON.stringify({
        sourceLanguage: state.entityTranslations.sourceLanguage,
        targetLanguages,
        ...(action === 'ai' ? { draft, regenerate: true } : {}),
        engine: parseEngineValue(engineValue),
        remoteConsent: content.querySelector('[data-translation-consent]')?.checked === true,
      }),
    });
  } else if (action === 'apply') {
    const result = await api(`${base}/translations/apply`, {
      method: 'POST',
      body: JSON.stringify({
        sourceLanguage: draft.sourceLanguage,
        targetLanguage: draft.targetLanguage,
        overwrite: content.querySelector('[data-translation-overwrite]')?.checked === true,
      }),
    });
    state.entityTranslations = result.workspace;
    state.campaign = result.campaign;
  }
  renderCampaign();
  toast(
    action === 'apply' ? 'Translation batch completed.' : 'Recoverable translation draft saved.',
  );
}

function renderOverview() {
  const { campaign, characters, npcs, sessions, maps } = state.campaign;
  const myCharacter = selectedMyCharacter();
  return `
    <div class="metrics">
      ${[
        ['Characters', characters.length],
        ['NPCs', npcs.length],
        ['Sessions', sessions.length],
        ['Locations', maps.length],
      ]
        .map(
          ([label, value]) =>
            `<div class="metric"><strong>${value}</strong><span>${label}</span></div>`,
        )
        .join('')}
    </div>
    ${starterLibrary()}
    <div class="overview-grid">
      <section class="project-panel my-character-panel"><span class="eyebrow">Quick return</span><h3>${myCharacter ? escapeHtml(entityName('characters', myCharacter)) : 'Choose my character'}</h3><p>${myCharacter ? 'The Manager will open this profile directly whenever the Companion is ready.' : 'Choose your character once from the Characters tab to make every return immediate.'}</p>${myCharacter ? `<button class="primary-button" data-action="open-my-character">Open my character</button>` : `<button class="secondary-button" data-action="show-characters">Choose from the party</button>`}</section>
      <section class="project-panel"><span class="eyebrow">The story so far</span><h2>${escapeHtml(localized(campaign.name))}</h2><p>${escapeHtml(localized(campaign.storySoFar) || 'Your running campaign recap will appear here.')}</p></section>
      ${(state.campaign.extensionArchives ?? [])
        .map((archive) =>
          archive.unreadable
            ? '<p class="project-panel" role="status">A local extension archive needs repair. Your campaign is still available.</p>'
            : `<details class="project-panel"><summary><span>Extension archive (read only)</span> ? ${escapeHtml(archive.id)}</summary><dl class="detail-list">${archive.records.map((record) => `<div><dt>${escapeHtml(record.title)}</dt><dd>${escapeHtml(record.text)}</dd></div>`).join('')}</dl></details>`,
        )
        .join('')}
      <section class="project-panel"><h3>Table details</h3><dl class="detail-list"><div><dt>Game Master</dt><dd>${escapeHtml(campaign.dungeonMaster)}</dd></div><div><dt>Party</dt><dd>${escapeHtml(campaign.partyName)}</dd></div><div><dt>System</dt><dd>${escapeHtml(rulesetPublicLabel(campaign.gameSystem, campaign.edition, state.campaign.manifestEntry.defaultLanguage ?? 'en'))}</dd></div><div><dt>Started</dt><dd>${escapeHtml(campaign.startDate)}</dd></div></dl></section>
    </div>`;
}

function entityName(type, item) {
  if (type === 'sessions' || type === 'quests') return localized(item.title);
  return localized(item.name);
}

function entityDescription(type, item) {
  if (type === 'characters') return localized(item.publicProfile?.backstory);
  if (type === 'npcs') return localized(item.profile?.description);
  if (type === 'sessions') return localized(item.summary);
  if (type === 'quests') return localized(item.summary);
  return localized(item.description);
}

function entityTags(type, item) {
  if (type === 'characters') return [item.sheet?.classType, `Level ${item.sheet?.level ?? 1}`];
  if (type === 'npcs') return [localized(item.profile?.role), item.allegiance];
  if (type === 'sessions') return [`Session ${item.sessionNumber}`, item.date];
  if (type === 'quests') return [item.scope, item.updates?.at(-1)?.state, item.importance];
  return [localized(item.region), item.explorationStatus];
}

function ownerQuestExportPanel(items) {
  const ownerIds = new Set(
    items
      .filter((quest) => quest.audience === 'owners')
      .flatMap((quest) => quest.ownerCharacterIds),
  );
  const options = state.campaign.characters
    .filter((character) => ownerIds.has(character.id))
    .map((character) => [character.id, localized(character.name) || character.id]);
  if (!options.length) return '';
  return (
    '<details class="project-panel"><summary>Export a private quest copy</summary>' +
    '<p>Share this file privately with the chosen character owner. Anyone with the file can read its quests.</p>' +
    field('questCopyOwner', 'Character owner', options[0][0], { type: 'select', values: options }) +
    '<button type="button" class="secondary-button" data-action="export-owner-quests">Download private quest copy</button></details>'
  );
}

function renderEntities(type, title, addLabel) {
  const items = state.campaign[type];
  return `
    <div class="section-heading"><div><span class="eyebrow">Archive</span><h2>${title}</h2><p>Add, revise or remove every entry without opening a single data file.</p></div><button class="primary-button" data-action="add-entity" data-type="${type}">${addLabel}</button></div>
    ${type === 'quests' ? ownerQuestExportPanel(items) : ''}
    ${
      items.length
        ? `<div class="card-grid">${items
            .map(
              (item) => `
      <article class="card ${type === 'characters' && selectedMyCharacter()?.id === item.id ? 'card--my-character' : ''}"><div class="card__top"><span class="card__avatar">${escapeHtml(entityName(type, item).charAt(0).toUpperCase() || '✦')}</span><div class="card__menu"><button data-action="edit-entity" data-type="${type}" data-id="${escapeHtml(item.id)}">Edit</button>${type === 'quests' ? `<button type="button" data-action="duplicate-quest" data-id="${escapeHtml(item.id)}">Duplicate</button>` : ''}<button data-action="delete-entity" data-type="${type}" data-id="${escapeHtml(item.id)}">Remove</button></div></div><h3>${escapeHtml(entityName(type, item))}</h3><p>${escapeHtml(entityDescription(type, item)).slice(0, 180)}</p><div class="card__meta">${entityTags(
        type,
        item,
      )
        .filter(Boolean)
        .map((tag) => `<span class="tag">${escapeHtml(tag)}</span>`)
        .join(
          '',
        )}</div>${type === 'characters' ? `<button class="card__my-character" data-action="set-my-character" data-id="${escapeHtml(item.id)}" aria-pressed="${selectedMyCharacter()?.id === item.id}">${selectedMyCharacter()?.id === item.id ? 'My character · change' : 'This is my character'}</button>` : ''}</article>`,
            )
            .join('')}</div>`
        : `<div class="empty">Nothing here yet. Choose “${addLabel}” to begin.</div>`
    }`;
}

const RELATIONSHIP_TYPES = [
  'friendship',
  'rivalry',
  'alliance',
  'romance',
  'family',
  'mentor',
  'enemy',
  'neutral',
  'distrust',
  'respect',
];

function relationshipEntityChoices(kind = 'npc') {
  const characters = (state.campaign?.characters ?? []).map((item) => [
    item.id,
    `Character · ${localized(item.name)}`,
  ]);
  if (kind === 'party') return characters;
  return [
    ...characters,
    ...(state.campaign?.npcs ?? []).map((item) => [item.id, `NPC · ${localized(item.name)}`]),
  ];
}

function relationshipEntityName(id) {
  const entity = [...(state.campaign?.characters ?? []), ...(state.campaign?.npcs ?? [])].find(
    (item) => item.id === id,
  );
  return localized(entity?.name) || id;
}

function renderRelationshipCollection(kind, title, description) {
  const property = kind === 'party' ? 'partyRelationships' : 'npcRelationships';
  const items = state.campaign?.[property] ?? [];
  return `<section class="relationship-collection"><div class="section-heading"><div><span class="eyebrow">${kind === 'party' ? 'Party bonds' : 'Known network'}</span><h2>${escapeHtml(title)}</h2><p>${escapeHtml(description)}</p></div><button class="primary-button" data-action="add-relationship" data-kind="${kind}">Add relationship</button></div>
    ${
      items.length
        ? `<div class="card-grid">${items
            .map(
              (item, index) =>
                `<article class="card relationship-card"><div class="card__top"><span class="card__avatar" aria-hidden="true">→</span><div class="card__menu"><button data-action="edit-relationship" data-kind="${kind}" data-index="${index}">Edit</button><button data-action="delete-relationship" data-kind="${kind}" data-index="${index}">Remove</button></div></div><h3>${escapeHtml(relationshipEntityName(item.sourceId))} → ${escapeHtml(relationshipEntityName(item.targetId))}</h3><p>${escapeHtml(localized(item.description)).slice(0, 180)}</p><div class="card__meta"><span class="tag">${escapeHtml(item.type)}</span>${item.isBidirectional ? '<span class="tag">Bidirectional</span>' : ''}${item.partyPerception?.certainty ? `<span class="tag">${escapeHtml(item.partyPerception.certainty)}</span>` : ''}</div></article>`,
            )
            .join('')}</div>`
        : '<div class="empty">No relationships in this collection yet.</div>'
    }</section>`;
}

function renderRelationships() {
  return `<section class="section-heading"><div><span class="eyebrow">Relationship editor</span><h2>Connections and changing feelings</h2><p>Record one relationship type, any number of directional feelings, and only evidence the party can know.</p></div></section>${renderRelationshipCollection('party', 'Party relationships', 'Bonds between player characters, including their current feelings and shared history.')}${renderRelationshipCollection('npc', 'NPC relationships', 'Party-to-NPC and perceived NPC-to-NPC connections. This is never hidden GM truth.')}`;
}

function field(name, label, value = '', options = {}) {
  const wide = options.wide ? ' field--wide' : '';
  const required = options.required ? ' required' : '';
  const hint = options.hint ? `<small>${escapeHtml(options.hint)}</small>` : '';
  if (options.type === 'textarea') {
    return `<label class="field${wide}"><span>${escapeHtml(label)}</span><textarea name="${name}"${required}>${escapeHtml(value)}</textarea>${hint}</label>`;
  }
  if (options.type === 'select') {
    return `<label class="field${wide}"><span>${escapeHtml(label)}</span><select name="${name}">${options.values.map(([id, text]) => `<option value="${escapeHtml(id)}" ${id === value ? 'selected' : ''}>${escapeHtml(text)}</option>`).join('')}</select>${hint}</label>`;
  }
  if (options.type === 'file') {
    return `<label class="field${wide}"><span>${escapeHtml(label)}</span><input name="${name}" type="file" accept="image/png,image/jpeg,image/webp" />${hint}</label>`;
  }
  return `<label class="field${wide}"><span>${escapeHtml(label)}</span><input name="${name}" type="${options.type || 'text'}" value="${escapeHtml(value)}"${required}${options.min !== undefined ? ` min="${options.min}"` : ''} />${hint}</label>`;
}

function section(label) {
  return `<h3 class="form-section">${escapeHtml(label)}</h3>`;
}

const INVENTORY_CATEGORIES = new Set([
  'weapon',
  'armor',
  'consumable',
  'tool',
  'quest',
  'gear',
  'other',
]);
const RESOURCE_RECOVERY = new Set(['short-rest', 'long-rest', 'dawn', 'manual']);
const ATTUNEMENT_STATES = new Set(['not-required', 'required', 'attuned']);

function stableLineId(prefix, name, index) {
  const slug = String(name || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  return `${prefix}-${slug || 'entry'}-${index + 1}`;
}

function inventoryEditorValue(sheet = {}) {
  const entries = sheet.inventory?.length
    ? sheet.inventory
    : (sheet.equipment ?? []).map((name) => ({ name }));
  return entries
    .map((item) =>
      [
        item.name,
        item.quantity ?? 1,
        item.category ?? 'gear',
        item.equipped ? 'yes' : 'no',
        item.attunement ?? 'not-required',
        item.signatureItemId ?? '',
        item.note ?? '',
      ].join(' | '),
    )
    .join('\n');
}

function resourceEditorValue(resources = []) {
  return resources
    .map((resource) =>
      [
        resource.name,
        `${resource.current ?? 0}/${resource.maximum ?? 0}`,
        resource.recovery ?? 'manual',
        resource.note ?? '',
      ].join(' | '),
    )
    .join('\n');
}

function parseInventory(value, previous = []) {
  const previousByName = new Map(previous.map((item) => [item.name.trim().toLowerCase(), item]));
  return String(value || '')
    .split('\n')
    .map((line) => line.split('|').map((part) => part.trim()))
    .filter(([name]) => name)
    .map(([name, quantity, category, equipped, attunement, signatureItemId, note], index) => {
      const old = previousByName.get(name.toLowerCase());
      const parsedQuantity = Number.parseInt(quantity, 10);
      return {
        id: old?.id || stableLineId('item', name, index),
        name,
        quantity: Number.isFinite(parsedQuantity) ? Math.max(1, parsedQuantity) : 1,
        category: INVENTORY_CATEGORIES.has(category) ? category : 'gear',
        equipped: /^(yes|true|1|equipped)$/i.test(equipped),
        attunement: ATTUNEMENT_STATES.has(attunement) ? attunement : 'not-required',
        ...(signatureItemId ? { signatureItemId } : {}),
        ...(note ? { note } : {}),
      };
    });
}

function parseResources(value, previous = []) {
  const previousByName = new Map(previous.map((item) => [item.name.trim().toLowerCase(), item]));
  return String(value || '')
    .split('\n')
    .map((line) => line.split('|').map((part) => part.trim()))
    .filter(([name]) => name)
    .map(([name, amount, recovery, note], index) => {
      const [rawCurrent, rawMaximum] = String(amount || '').split('/');
      const maximum = Math.max(0, Number.parseInt(rawMaximum, 10) || 0);
      const current = Math.min(maximum, Math.max(0, Number.parseInt(rawCurrent, 10) || 0));
      const old = previousByName.get(name.toLowerCase());
      return {
        id: old?.id || stableLineId('resource', name, index),
        name,
        current,
        maximum,
        recovery: RESOURCE_RECOVERY.has(recovery) ? recovery : 'manual',
        ...(note ? { note } : {}),
      };
    });
}

const MOOD_OPTIONS = [
  ['default', 'Default · inherit'],
  ['light', 'Light · open and warm'],
  ['dark', 'Dark · tense and intimate'],
];

function moodField(name, label, value = 'default', hint = '') {
  return `<div class="mood-field">${field(name, label, value, { type: 'select', values: MOOD_OPTIONS, hint })}<div class="mood-field__preview" aria-hidden="true"><i data-mood="default"></i><i data-mood="light"></i><i data-mood="dark"></i></div></div>`;
}

function moodPhaseCard(phase = {}, index = 0) {
  return `<article class="mood-phase" data-mood-phase><header><strong>Published phase</strong><button type="button" class="icon-button" data-mood-phase-remove aria-label="Remove phase">×</button></header><div class="form-grid">${field(`moodPhaseId__${index}`, 'Stable phase ID', phase.id || `phase-${index + 1}`)}${field(`moodPhaseLabel__${index}`, 'Editor label', phase.label || '')}${field(`moodPhaseStart__${index}`, 'Starts at published session ID', phase.startsAtSessionId || '', { hint: 'The phase activates only when this public session exists.' })}${moodField(`moodPhaseMood__${index}`, 'Phase mood', phase.mood || 'default')}</div></article>`;
}

function campaignMoodEditor(narrativeMood = {}) {
  const phases = narrativeMood.phases ?? [];
  return `<section class="mood-editor field--wide" data-mood-editor><div><strong>Narrative mood</strong><p>Presentation only. It never changes canon or reads hidden notes.</p></div>${moodField('campaignMoodDefault', 'Campaign default', narrativeMood.default || 'default')}<div class="mood-phase-list" data-mood-phase-list>${phases.map(moodPhaseCard).join('')}</div><button type="button" class="secondary-button" data-mood-phase-add>Add published phase</button></section>`;
}

function narrativeMoodFromFields() {
  const phases = [...fields.querySelectorAll('[data-mood-phase]')]
    .map((card) => ({
      id: card.querySelector('[name^="moodPhaseId__"]')?.value.trim(),
      label: card.querySelector('[name^="moodPhaseLabel__"]')?.value.trim() || undefined,
      startsAtSessionId: card.querySelector('[name^="moodPhaseStart__"]')?.value.trim(),
      mood: card.querySelector('[name^="moodPhaseMood__"]')?.value || 'default',
    }))
    .filter((phase) => phase.id && phase.startsAtSessionId);
  return {
    default: fields.querySelector('[name="campaignMoodDefault"]')?.value || 'default',
    ...(phases.length ? { phases } : {}),
  };
}

const PALETTE_ROLE_LABELS = {
  background: 'Background',
  surface: 'Surface',
  text: 'Text',
  accent: 'Accent and focus',
  border: 'Borders',
  success: 'Success',
  warning: 'Warning',
  danger: 'Danger',
};

const PALETTE_PRESETS = {
  heroic: {
    background: '#0A0A0F',
    surface: '#222233',
    text: '#F0EADB',
    accent: '#F4D96D',
    border: '#6E6E8B',
    success: '#73D69E',
    warning: '#F2C96D',
    danger: '#F08A8A',
  },
  gothic: {
    background: '#0D0B0E',
    surface: '#222638',
    text: '#F0E7E1',
    accent: '#E7A0AD',
    border: '#858DAB',
    success: '#79D29C',
    warning: '#EFC36A',
    danger: '#F08C99',
  },
  neutral: {
    background: '#101318',
    surface: '#1D242D',
    text: '#F0EDE6',
    accent: '#C6D9E7',
    border: '#78899A',
    success: '#75D4A0',
    warning: '#EBC66F',
    danger: '#EC9191',
  },
};

const PALETTE_CONTRAST_PAIRS = [
  ['text', 'background', 4.5],
  ['text', 'surface', 4.5],
  ['accent', 'background', 4.5],
  ['accent', 'surface', 4.5],
  ['border', 'background', 3],
  ['border', 'surface', 3],
  ['success', 'background', 4.5],
  ['warning', 'background', 4.5],
  ['danger', 'background', 4.5],
];

function paletteLuminance(color) {
  const channels = [1, 3, 5].map((index) => {
    const value = Number.parseInt(color.slice(index, index + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

function paletteContrast(first, second) {
  const light = Math.max(paletteLuminance(first), paletteLuminance(second));
  const dark = Math.min(paletteLuminance(first), paletteLuminance(second));
  return (light + 0.05) / (dark + 0.05);
}

function paletteDraftFromFields() {
  const studio = fields.querySelector('[data-palette-studio]');
  if (!studio) return null;
  return {
    version: 1,
    name: studio.querySelector('[name="customPaletteName"]')?.value.trim() || 'Custom palette',
    base: studio.querySelector('[name="customPaletteBase"]')?.value || 'heroic',
    roles: Object.fromEntries(
      Object.keys(PALETTE_ROLE_LABELS).map((role) => [
        role,
        studio.querySelector(`[name="paletteRole__${role}"]`)?.value.toUpperCase(),
      ]),
    ),
  };
}

function paletteContrastReport(roles) {
  return PALETTE_CONTRAST_PAIRS.map(([foreground, background, minimum]) => {
    const ratio = paletteContrast(roles[foreground], roles[background]);
    return { foreground, background, minimum, ratio, passes: ratio >= minimum };
  });
}

function customPaletteStudio(customPalette, selectedPalette) {
  const base = ['heroic', 'gothic', 'neutral'].includes(customPalette?.base)
    ? customPalette.base
    : ['heroic', 'gothic', 'neutral'].includes(selectedPalette)
      ? selectedPalette
      : 'heroic';
  const roles = { ...PALETTE_PRESETS[base], ...(customPalette?.roles ?? {}) };
  return `<section class="palette-studio" data-palette-studio ${selectedPalette === 'custom' ? '' : 'hidden'}>
    <header><div><strong>Custom Companion palette</strong><small>Semantic roles keep every screen consistent.</small></div><div class="palette-studio__preset-actions">${Object.keys(
      PALETTE_PRESETS,
    )
      .map(
        (id) =>
          `<button type="button" class="secondary-button" data-palette-duplicate="${id}">Duplicate ${id}</button>`,
      )
      .join('')}</div></header>
    <input type="hidden" name="customPaletteBase" value="${escapeHtml(base)}" />
    ${field('customPaletteName', 'Palette name', customPalette?.name || 'Custom palette', { wide: true })}
    <div class="palette-studio__roles">${Object.entries(PALETTE_ROLE_LABELS)
      .map(
        ([role, label]) =>
          `<label class="palette-role"><span>${escapeHtml(label)}</span><span class="palette-role__controls"><input type="color" name="paletteRole__${role}" value="${escapeHtml(roles[role])}" /><output data-palette-value="${role}">${escapeHtml(roles[role])}</output><button type="button" class="icon-button" data-palette-reset="${role}" aria-label="Reset ${escapeHtml(label)}">↺</button></span></label>`,
      )
      .join('')}</div>
    <div class="palette-preview" data-palette-preview>
      <nav><strong>QuestKeeper</strong><a href="#" onclick="return false">Chronicle</a><a href="#" onclick="return false">Characters</a></nav>
      <article><span class="eyebrow">Representative Companion preview</span><h3>A card, a choice and a secret</h3><p>Body text and supporting information remain readable on campaign surfaces.</p><div><button type="button">Primary action</button><button type="button" class="preview-secondary">Secondary</button></div><aside tabindex="0"><strong>Protected content</strong><span>Focus and dialog boundaries stay visible.</span></aside><div class="palette-preview__states"><span data-state="success">Success</span><span data-state="warning">Warning</span><span data-state="danger">Danger</span></div></article>
    </div>
    <div class="palette-contrast" data-palette-contrast role="status" aria-live="polite"></div>
    <div class="action-row"><button type="button" class="secondary-button" data-palette-export>Export palette</button><button type="button" class="secondary-button" data-palette-import>Import palette</button><input type="file" accept="application/json,.json" data-palette-import-file hidden /></div>
  </section>`;
}

function palettePicker(value = 'heroic', customPalette) {
  const choices = [
    ['heroic', 'Heroic', 'Gold and midnight'],
    ['gothic', 'Gothic', 'Burgundy and fog'],
    ['neutral', 'Neutral', 'Slate and silver'],
    ['custom', 'Custom', 'Your accessible semantic roles'],
  ];
  return `<fieldset class="field field--wide palette-picker"><legend>Companion appearance</legend><p>Styles the published player Companion, not this Manager.</p><div class="palette-picker__grid">${choices
    .map(
      ([id, name, description]) =>
        `<label class="palette-choice palette-choice--${id}"><input type="radio" name="palette" value="${id}" ${id === value ? 'checked' : ''} /><span class="palette-choice__swatch" aria-hidden="true"><i></i><i></i><i></i></span><span><strong>${name}</strong><small>${description}</small></span></label>`,
    )
    .join(
      '',
    )}</div><small>Previewed here and applied when the Companion tab reloads or regains focus.</small>${customPaletteStudio(customPalette, value)}</fieldset>`;
}

function refreshPaletteStudio() {
  const studio = fields.querySelector('[data-palette-studio]');
  if (!studio) return;
  const selected = fields.querySelector('[name="palette"]:checked')?.value ?? 'heroic';
  studio.hidden = selected !== 'custom';
  const save = document.querySelector('#dialog-save');
  if (selected !== 'custom') {
    save.disabled = false;
    return;
  }
  const draft = paletteDraftFromFields();
  const preview = studio.querySelector('[data-palette-preview]');
  for (const [role, color] of Object.entries(draft.roles)) {
    preview.style.setProperty(`--preview-${role}`, color);
    studio.querySelector(`[data-palette-value="${role}"]`).textContent = color;
  }
  const report = paletteContrastReport(draft.roles);
  const failures = report.filter((entry) => !entry.passes);
  studio.querySelector('[data-palette-contrast]').innerHTML = report
    .map(
      (entry) =>
        `<span class="palette-contrast__item ${entry.passes ? 'pass' : 'fail'}"><strong>${entry.passes ? 'Pass' : 'Fix'}</strong> ${escapeHtml(PALETTE_ROLE_LABELS[entry.foreground])} / ${escapeHtml(PALETTE_ROLE_LABELS[entry.background])}: ${entry.ratio.toFixed(2)}:1 (min ${entry.minimum.toFixed(1)}:1)</span>`,
    )
    .join('');
  save.disabled = failures.length > 0;
}

function normalizeLanguageCodes(value) {
  const normalized = String(value ?? '')
    .split(/[\s,]+/)
    .map((code) => code.trim())
    .filter(Boolean)
    .map((code) => {
      try {
        return Intl.getCanonicalLocales(code)[0];
      } catch {
        return code;
      }
    });
  return [...new Set(normalized)];
}

function campaignLanguages() {
  const entry = state.campaign?.manifestEntry;
  const inferred = Object.keys(entry?.name ?? {});
  return entry?.languages?.length ? entry.languages : inferred.length ? inferred : ['en'];
}

function languageName(code) {
  try {
    const locale = window.managerI18n?.language === 'it' ? 'it' : 'en';
    return new Intl.DisplayNames([locale], { type: 'language' }).of(code) ?? code.toUpperCase();
  } catch {
    return code.toUpperCase();
  }
}

function campaignLanguagePicker(languages, defaultLanguage, registry = null) {
  const catalog = state.project.languageCatalog ?? [];
  const locale = window.managerI18n?.language === 'it' ? 'it' : 'en';
  const datalistId = `campaign-language-catalog-${state.editor?.editing ? 'edit' : 'create'}`;
  const current = registry ?? state.campaign?.localeContract?.registry;
  const currentByTag = new Map((current?.locales ?? []).map((entry) => [entry.tag, entry]));
  const sourceLanguage = languages.includes(current?.sourceLocale)
    ? current.sourceLocale
    : defaultLanguage;
  const selected = languages
    .map((code, index) => {
      const configured = currentByTag.get(code) ?? { tag: code, direction: 'auto', fallbacks: [] };
      const fallbacks = configured.fallbacks ?? [];
      const completeness = campaignLocaleCompleteness(code);
      return `<li data-language-row="${escapeHtml(code)}"><div class="language-picker__identity"><span><strong>${escapeHtml(languageName(code))}</strong><small>${escapeHtml(code)}</small></span><span class="translation-status translation-status--${completeness.status}">${completeness.label}</span></div><div class="language-picker__row-actions"><button type="button" class="icon-button" data-language-move="up" data-language-code="${escapeHtml(code)}" ${index === 0 ? 'disabled' : ''} aria-label="Move ${escapeHtml(languageName(code))} earlier">↑</button><button type="button" class="icon-button" data-language-move="down" data-language-code="${escapeHtml(code)}" ${index === languages.length - 1 ? 'disabled' : ''} aria-label="Move ${escapeHtml(languageName(code))} later">↓</button><button type="button" class="icon-button" data-language-remove="${escapeHtml(code)}" aria-label="Remove ${escapeHtml(languageName(code))}">×</button></div><label class="field"><span>Text direction</span><select data-locale-direction="${escapeHtml(code)}"><option value="auto" ${configured.direction === 'auto' ? 'selected' : ''}>Automatic</option><option value="ltr" ${configured.direction === 'ltr' ? 'selected' : ''}>Left to right</option><option value="rtl" ${configured.direction === 'rtl' ? 'selected' : ''}>Right to left</option></select></label><fieldset class="language-picker__fallbacks"><legend>Fallbacks, in order</legend>${
        languages
          .filter((fallback) => fallback !== code)
          .map(
            (fallback) =>
              `<label><input type="checkbox" data-locale-fallback="${escapeHtml(code)}" value="${escapeHtml(fallback)}" ${fallbacks.includes(fallback) ? 'checked' : ''} /> ${escapeHtml(languageName(fallback))}</label>`,
          )
          .join('') || '<small>No other configured language.</small>'
      }</fieldset></li>`;
    })
    .join('');
  return `<fieldset class="field field--wide language-picker" data-language-picker><legend>Campaign content languages</legend><p>Order controls selectors and exports. Default and original-writing languages are independent; fallbacks are used only when a translation is missing.</p><div class="language-picker__add"><label class="field"><span>Find a language</span><input data-language-search list="${datalistId}" autocomplete="off" placeholder="English, Italiano, pt-BR…" /></label><button type="button" class="secondary-button" data-language-add>Add language</button></div><datalist id="${datalistId}">${catalog.map((item) => `<option value="${escapeHtml(item.code)}">${escapeHtml(item.names?.[locale] || item.names?.en || item.code)}</option>`).join('')}</datalist><ul class="language-picker__selected" data-language-selected>${selected}</ul><input type="hidden" name="languages" value="${escapeHtml(languages.join(','))}" /><div class="language-picker__roles"><label class="field"><span>Default reading language</span><select name="defaultLanguage">${languages.map((code) => `<option value="${escapeHtml(code)}" ${code === defaultLanguage ? 'selected' : ''}>${escapeHtml(languageName(code))} (${escapeHtml(code)})</option>`).join('')}</select></label><label class="field"><span>Original writing language</span><select name="sourceLanguage">${languages.map((code) => `<option value="${escapeHtml(code)}" ${code === sourceLanguage ? 'selected' : ''}>${escapeHtml(languageName(code))} (${escapeHtml(code)})</option>`).join('')}</select></label></div><details><summary>Add a custom BCP-47 tag</summary><div class="language-picker__add"><label class="field"><span>Custom language tag</span><input data-language-custom autocomplete="off" placeholder="sr-Latn or en-GB" /></label><button type="button" class="secondary-button" data-language-add-custom>Add custom language</button></div><small>Use this for a valid language or regional variant not listed above.</small></details><p class="language-picker__message" data-language-message role="status" aria-live="polite"></p></fieldset>`;
}

function campaignLocaleCompleteness(code) {
  const values = state.editor?.campaignDraftValues ?? {
    name: state.campaign?.manifestEntry?.name ?? {},
    description: state.campaign?.manifestEntry?.description ?? {},
    status: state.campaign?.manifestEntry?.status ?? {},
    story: state.campaign?.campaign?.storySoFar ?? {},
  };
  const entries = Object.values(values);
  const present = entries.filter((entry) => String(entry?.[code] ?? '').trim()).length;
  if (present === entries.length) return { status: 'reviewed', label: 'Complete' };
  if (present > 0) return { status: 'manual', label: `${present}/${entries.length} fields` };
  return { status: 'missing', label: 'Missing' };
}

function campaignLocalizedBlock(values, languages, defaultLanguage, includeStory = true) {
  return `<div class="campaign-localized-fields field--wide" data-campaign-localized-fields>${section('Name and introduction')}${localizedFields('name', 'Campaign name', values.name, languages, { required: true, requiredLanguage: defaultLanguage, hint: 'Required only in the default language; other translations may remain drafts.' }).join('')}${localizedFields('description', 'Description', values.description, languages, { type: 'textarea' }).join('')}${localizedFields('status', 'Status', values.status, languages).join('')}${includeStory ? `${section('Running recap')}${localizedFields('story', 'Story so far', values.story, languages, { type: 'textarea' }).join('')}` : ''}</div>`;
}

function translationWorkspace(languages) {
  if (languages.length < 2) return '';
  const source =
    state.campaign?.manifestEntry?.localeRegistry?.sourceLocale ??
    state.campaign?.manifestEntry?.defaultLanguage ??
    languages[0];
  const drafts = state.editor?.translationDrafts ?? {};
  const translationState = state.campaign?.campaign?.translationState ?? {};
  const badges = languages
    .filter((language) => language !== source)
    .map((language) => {
      const values = storedCampaignValuesForLanguage(language);
      const record = translationState[language];
      const status = Object.values(values).some((value) => String(value || '').trim())
        ? record?.sourceSnapshot &&
          record.sourceSnapshot !== JSON.stringify(storedCampaignValuesForLanguage(source))
          ? 'stale'
          : record?.status || 'manual'
        : 'missing';
      return `<span class="translation-status translation-status--${status}">${escapeHtml(languageName(language))}: ${escapeHtml(status)}</span>`;
    })
    .join('');
  const targets = languages.filter((language) => language !== source);
  const targetChoices = targets
    .map(
      (language) =>
        `<label class="consent-check"><input name="translationTargets" type="checkbox" value="${escapeHtml(language)}" ${drafts[language] ? '' : 'checked'} /> ${escapeHtml(languageName(language))} (${escapeHtml(language)})</label>`,
    )
    .join('');
  return `<section class="translation-workspace field--wide" data-campaign-translation>
    <div><strong>Translation workspace</strong><p>Write manually above, or create editable drafts for any configured target subset. Existing text is never overwritten without confirmation.</p><div class="translation-statuses">${badges}</div></div>
    <div class="ai-engine-grid">
      <label class="field"><span>Source language</span><select name="translationSource">${languages.map((language) => `<option value="${escapeHtml(language)}" ${language === source ? 'selected' : ''}>${escapeHtml(languageName(language))}</option>`).join('')}</select></label>
      ${engineSelect('translationEngine', 'Translation model', 'prose', 'Choose a configured local or remote structured-text model.')}
    </div>
    <fieldset class="field field--wide"><legend>Target languages</legend><div class="translation-targets">${targetChoices}</div></fieldset>
    <label class="consent-check"><input name="translationRegenerate" type="checkbox" /> Regenerate targets that already have a recoverable draft.</label>
    <label class="consent-check"><input name="translationRemoteConsent" type="checkbox" /> I consent to sending the exact previewed fields to the selected engine when it is Remote. Pricing and retention follow that provider's account.</label>
    <details class="translation-execution-plan" open><summary>Exact execution plan</summary><output data-translation-plan></output><pre data-translation-content-preview></pre></details>
    <div class="action-row"><button type="button" class="primary-button" data-translate-campaign>Create target drafts</button></div>
    <div class="ai-review" data-translation-review ${Object.keys(drafts).length ? '' : 'hidden'}>${renderCampaignTranslationDrafts(drafts)}</div>
  </section>`;
}

function renderCampaignTranslationDrafts(drafts = {}) {
  return Object.entries(drafts)
    .map(
      ([targetLanguage, record]) =>
        `<article class="translation-field" data-campaign-translation-draft="${escapeHtml(targetLanguage)}"><strong>${escapeHtml(languageName(targetLanguage))} · ${escapeHtml(record.status ?? 'draft')}</strong>${record.error ? `<p class="notice notice--error">${escapeHtml(record.error)}</p>` : ''}${record.draft ? `<p>Review every field. Applying fills the form; nothing is written until Save.</p>${['name', 'description', 'status', 'story'].map((key) => `<label class="field"><span>${escapeHtml(key)}</span><textarea data-translation-draft-field="${key}" data-translation-target="${escapeHtml(targetLanguage)}">${escapeHtml(record.draft[key] ?? '')}</textarea></label>`).join('')}<button type="button" class="secondary-button" data-apply-translation="${escapeHtml(targetLanguage)}">Apply reviewed ${escapeHtml(targetLanguage)} draft</button>` : ''}</article>`,
    )
    .join('');
}

function storedCampaignValuesForLanguage(language) {
  const entry = state.campaign?.manifestEntry ?? {};
  const campaign = state.campaign?.campaign ?? {};
  return {
    name: entry.name?.[language] ?? '',
    description: entry.description?.[language] ?? '',
    status: entry.status?.[language] ?? '',
    story: campaign.storySoFar?.[language] ?? '',
  };
}

function currentCampaignValuesForLanguage(language) {
  const values = currentCampaignLocalizedValues();
  return Object.fromEntries(
    ['name', 'description', 'status', 'story'].map((key) => [key, values[key]?.[language] ?? '']),
  );
}

function refreshCampaignTranslationPlan() {
  const workspace = fields.querySelector('[data-campaign-translation]');
  if (!workspace || state.editor?.kind !== 'campaign') return;
  const form = new FormData(editorForm);
  const sourceLanguage = String(form.get('translationSource') || '');
  const targetLanguages = form
    .getAll('translationTargets')
    .map(String)
    .filter((language) => language !== sourceLanguage);
  const engine = parseEngineValue(form.get('translationEngine'));
  const source = currentCampaignValuesForLanguage(sourceLanguage);
  workspace.querySelector('[data-translation-plan]').textContent = engine
    ? `${engine.provider}/${engine.model} · ${sourceLanguage} → ${targetLanguages.join(', ') || 'no targets'} · fields: name, description, status, story`
    : `No compatible model selected · ${sourceLanguage} → ${targetLanguages.join(', ') || 'no targets'}`;
  workspace.querySelector('[data-translation-content-preview]').textContent = JSON.stringify(
    source,
    null,
    2,
  );
}

function rulesetProfile(id) {
  const profiles = state.project.rulesetProfiles ?? [];
  return (
    profiles.find((profile) => profile.id === id) ??
    profiles.at(-1) ?? { fields: [], presentationFields: [] }
  );
}

function campaignRuleset(campaign = state.campaign) {
  return campaign?.campaign?.gameSystem ?? campaign?.manifestEntry?.gameSystem ?? { id: 'generic' };
}

function rulesetPicker(value = { id: 'generic', customLabels: {} }) {
  const profiles = state.project.rulesetProfiles ?? [];
  const labels = value.customLabels ?? {};
  return `${field('gameSystemId', 'Game system', value.id || 'generic', { type: 'select', values: profiles.map((profile) => [profile.id, profile.names?.en || profile.id]), hint: 'Controls terminology and authoring fields without changing stored character values.' })}<details class="field field--wide"><summary>Custom terminology</summary><p>Used by the Generic / custom profile. Leave a label blank to hide that identity or presentation field.</p><div class="form-grid">${[
    ['ancestry', 'Origin / ancestry'],
    ['class', 'Role / archetype'],
    ['specialization', 'Specialization'],
    ['background', 'Background'],
    ['sex', 'Sex / gender'],
    ['pronouns', 'Pronouns'],
  ]
    .map(([key, fallback]) => field(`rulesetLabel__${key}`, fallback, labels[key] ?? fallback))
    .join('')}</div></details>`;
}

function customEditionField(value = '', rulesetId = 'generic') {
  return `<div class="field field--wide" data-custom-edition ${rulesetId === 'generic' ? '' : 'hidden'}>${field('edition', 'Custom system / edition', value, { hint: 'Only needed for a generic or homebrew ruleset.' })}</div>`;
}

function activeIdentityFields() {
  const system = campaignRuleset();
  const profile = rulesetProfile(system.id);
  return (profile.fields ?? [])
    .map((definition) => ({
      ...definition,
      label:
        profile.id === 'generic' && system.customLabels?.[definition.key] !== undefined
          ? system.customLabels[definition.key]
          : definition.labels?.en || definition.key,
    }))
    .filter((definition) => definition.label);
}

function activePresentationFields() {
  const system = campaignRuleset();
  const profile = rulesetProfile(system.id);
  return (profile.presentationFields ?? [])
    .map((definition) => ({
      ...definition,
      label:
        profile.id === 'generic' && system.customLabels?.[definition.key] !== undefined
          ? system.customLabels[definition.key]
          : definition.labels?.en || definition.key,
    }))
    .filter((definition) => definition.label);
}

function rulesetIdentityField(definition, sheet = {}) {
  const value = sheet?.[definition.storageKey] ?? '';
  const options = definition.options ?? [];
  const known = options.find((option) => option.value === value);
  const listId = `ruleset-${definition.key}-options`;
  const stateLabel = known
    ? `${known.provenance?.source || 'Profile catalog'} · ${known.provenance?.license || 'licensed'}`
    : value
      ? 'Custom or imported value · preserved exactly'
      : 'Choose a suggestion or type a custom value';
  return `<label class="field ruleset-combobox"><span>${escapeHtml(definition.label)}</span><input name="${escapeHtml(definition.storageKey)}" value="${escapeHtml(value)}" list="${listId}" autocomplete="off" aria-describedby="${listId}-hint" /><datalist id="${listId}">${options.map((option) => `<option value="${escapeHtml(option.value)}"></option>`).join('')}</datalist><small id="${listId}-hint" class="ruleset-combobox__state ${value && !known ? 'is-custom' : ''}">${escapeHtml(stateLabel)}</small></label>`;
}

function localizedFields(prefix, label, value, languages, options = {}) {
  const requiredLanguage = options.requiredLanguage ?? campaignLanguages()[0];
  return languages.map((language) => {
    const fieldOptions = {
      ...options,
      required: Boolean(options.required && language === requiredLanguage),
    };
    delete fieldOptions.requiredLanguage;
    return field(
      `loc__${prefix}__${language}`,
      `${label} · ${languageName(language)} (${language})`,
      value?.[language] ?? '',
      fieldOptions,
    );
  });
}

function engineValue(provider, model) {
  return `${provider}::${model}`;
}

function parseEngineValue(value) {
  const separator = String(value || '').indexOf('::');
  if (separator < 1) return null;
  return { provider: value.slice(0, separator), model: value.slice(separator + 2) };
}

const AI_ROLE_CAPABILITIES = {
  prose: ['text', 'structured-output'],
  extraction: ['text', 'structured-output', 'vision'],
  imagePrompt: ['text', 'structured-output', 'image-prompt'],
  image: ['image-generation'],
};

function engineChoices(role) {
  const config = state.project.ai?.config;
  if (!config) return [];
  const local =
    role === 'image'
      ? (config.image.comfyCheckpoints ?? []).map((model) => ({
          value: engineValue('comfyui', model),
          label: `Local · ComfyUI · ${model}`,
        }))
      : (config.text.ollamaModels ?? []).map((model) => ({
          value: engineValue('ollama', model),
          label: `Local · Ollama · ${model}`,
        }));
  const required = AI_ROLE_CAPABILITIES[role] ?? [];
  const remote = (state.project.ai.registry ?? []).flatMap((provider) => {
    const saved = config.providers?.[provider.id];
    if (!saved?.keyConfigured) return [];
    return (saved.models ?? [])
      .filter((model) => required.every((capability) => model.capabilities?.includes(capability)))
      .map((model) => ({
        value: engineValue(provider.id, model.id),
        label: `Remote · ${provider.label} · ${model.id}`,
      }));
  });
  return [...local, ...remote];
}

function defaultEngineValue(role) {
  const config = state.project.ai?.config;
  if (!config) return '';
  const configured = config.roles?.[role];
  if (configured?.provider && configured.provider !== 'off' && configured.model) {
    return engineValue(configured.provider, configured.model);
  }
  return engineChoices(role)[0]?.value ?? '';
}

function engineSelect(name, label, role, hint) {
  const choices = engineChoices(role);
  const selected = defaultEngineValue(role);
  return `<label class="field"><span>${escapeHtml(label)}</span><select name="${name}">${choices.length ? choices.map((item) => `<option value="${escapeHtml(item.value)}" ${item.value === selected ? 'selected' : ''}>${escapeHtml(item.label)}</option>`).join('') : '<option value="">Configure a model first</option>'}</select><small>${escapeHtml(hint)}</small></label>`;
}

const NOTEBOOK_MOODS = [
  'joyful',
  'tender',
  'calm',
  'hopeful',
  'mysterious',
  'wary',
  'uneasy',
  'fractured',
  'grief',
  'guilt',
  'memory',
  'time',
  'music',
  'renewal',
];
const NOTEBOOK_PAPER_STYLES = ['classic', 'weathered', 'moonlit', 'ash', 'botanical'];
const NOTEBOOK_HANDWRITING_STYLES = ['measured', 'flowing', 'compact', 'angular', 'ornate'];
const NOTEBOOK_NARRATOR_STYLES = ['observer', 'chronicler', 'scholar', 'confessor', 'cartographer'];

function notebookStyleOptions(values) {
  return values.map((value) => [value, value.charAt(0).toUpperCase() + value.slice(1)]);
}

function notebookLocalizedFields(prefix, label, value, languages, options = {}) {
  return languages
    .map((language) =>
      field(
        `notebook__${prefix}__${language}`,
        `${label} · ${languageName(language)} (${language})`,
        localized(value, language),
        options,
      ),
    )
    .join('');
}

function notebookPageEditor(page = {}, languages = campaignLanguages(), index = 0) {
  const pageId = page.id || `page-${index + 1}`;
  const defaultLanguage = state.campaign?.manifestEntry?.defaultLanguage ?? languages[0];
  const sessions = state.campaign?.sessions ?? [];
  const characters = state.campaign?.characters ?? [];
  const sessionOptions = [
    ['', 'No linked session'],
    ...sessions.map((session) => [
      session.id,
      `${session.sessionNumber ?? '—'} · ${localized(session.title, defaultLanguage) || session.id}`,
    ]),
  ];
  return `<article class="notebook-page-card" data-notebook-page>
    <div class="notebook-page-card__header"><strong>Spread ${index + 1}</strong><button class="quiet-button" type="button" data-notebook-remove-page>Remove page</button></div>
    <div class="form-grid">
      ${field('notebookPageId', 'Page ID', pageId, { hint: 'Stable identifier. It must be unique inside this notebook.' })}
      ${field('notebookPageMood', 'Mood', page.mood || 'memory', { type: 'select', values: NOTEBOOK_MOODS.map((mood) => [mood, mood.charAt(0).toUpperCase() + mood.slice(1)]) })}
      ${field('notebookPageRecordedAt', 'Chronology date', page.recordedAt || '', { type: 'date', hint: 'Optional. Used for oldest/newest notebook ordering.' })}
      ${field('notebookPageSessionId', 'Linked session', page.sessionId || '', { type: 'select', values: sessionOptions })}
      ${field('notebookPageSecrecy', 'Secrecy', page.secrecy || 'private', {
        type: 'select',
        values: [
          ['private', 'Private'],
          ['party', 'Shared with the party'],
          ['public', 'Public'],
        ],
      })}
      ${diaryMultiSelect('notebookPageCharacters', 'People in this spread', page.relatedCharacterIds, characters)}
      ${notebookLocalizedFields('pageTitle', 'Page title', page.title, languages)}
      ${notebookLocalizedFields('pageEra', 'Era / chapter', page.era, languages)}
      ${notebookLocalizedFields('pageReflection', 'Owner reflection', page.reflection, languages, { type: 'textarea', wide: true })}
      ${field('notebookPageImage', 'Illustrated spread', '', { type: 'file', hint: 'Landscape 3:2 image containing the complete two-page spread.' })}
      ${field('notebookPageAlt', 'Accessibility text', page.image?.alt || '', { wide: true })}
      <input type="hidden" name="notebookPagePath" value="${escapeHtml(page.image?.url || '')}" />
      ${page.image?.url ? `<figure class="notebook-asset-preview field--wide"><img src="${escapeHtml(campaignAsset(page.image.url))}" alt="${escapeHtml(page.image.alt || '')}" /><figcaption>Current spread · upload a file only to replace it.</figcaption></figure>` : ''}
    </div>
  </article>`;
}

function notebookEditor(item = {}, languages = campaignLanguages()) {
  const notebook = item.notebook ?? {};
  const enabled = Boolean(item.notebook);
  const covers = [
    ['front', 'Front cover', notebook.frontCover],
    ['back', 'Back cover', notebook.backCover],
  ];
  return `<section class="notebook-editor field--wide" data-notebook-editor>
    <div class="notebook-editor__header"><div><strong>Personal notebook</strong><small>Optional illustrated journal owned by this character.</small></div><label class="notebook-toggle"><input name="notebookEnabled" type="checkbox" ${enabled ? 'checked' : ''} data-notebook-toggle /> Give this character a notebook</label></div>
    <div class="notebook-editor__body" data-notebook-body ${enabled ? '' : 'hidden'}>
      <div class="form-grid">
        ${notebookLocalizedFields('title', 'Notebook title', notebook.title, languages)}
        ${notebookLocalizedFields('description', 'Short description', notebook.description, languages, { type: 'textarea', wide: true })}
        ${field('notebookPassword', 'Notebook password', notebook.password || 'cambiami', { hint: 'Discourages casual spoilers; this is not encryption.' })}
        ${field('notebookPaperStyle', 'Paper mood', notebook.presentation?.paper || 'classic', { type: 'select', values: notebookStyleOptions(NOTEBOOK_PAPER_STYLES), hint: 'Changes the reader surface without recolouring the authored artwork.' })}
        ${field('notebookHandwritingStyle', 'Handwriting mood', notebook.presentation?.handwriting || 'measured', { type: 'select', values: notebookStyleOptions(NOTEBOOK_HANDWRITING_STYLES), hint: 'Uses readable system-font fallbacks; the page image remains authoritative.' })}
        ${field('notebookNarratorStyle', 'Narrator voice', notebook.presentation?.narrator || 'observer', { type: 'select', values: notebookStyleOptions(NOTEBOOK_NARRATOR_STYLES), hint: 'Frames the notebook owner’s voice without inventing facts or emotions.' })}
        ${field('notebookStyleDirectives', 'Character-specific art direction', notebook.styleDirectives || '', { type: 'textarea', wide: true, hint: 'Describe this owner’s medium, palette, handwriting, recurring symbols and how mood should alter the pages.' })}
      </div>
      <div class="notebook-cover-grid">${covers
        .map(
          ([key, label, cover]) =>
            `<section class="notebook-cover-card"><strong>${label}</strong>${field(`notebook${key}Cover`, 'Cover image', '', { type: 'file', hint: 'Portrait 2:3. Front spine on the left; back spine on the right.' })}${field(`notebook${key}CoverAlt`, 'Accessibility text', cover?.alt || '')}<input type="hidden" name="notebook${key}CoverPath" value="${escapeHtml(cover?.url || '')}" />${cover?.url ? `<img src="${escapeHtml(campaignAsset(cover.url))}" alt="${escapeHtml(cover.alt || '')}" />` : ''}</section>`,
        )
        .join('')}</div>
      <div class="notebook-pages-heading"><div><strong>Interior spreads</strong><small>Each image is one complete landscape opening.</small></div><button class="secondary-button" type="button" data-notebook-add-page>Add page</button></div>
      <div class="notebook-page-list" data-notebook-pages>${(notebook.pages ?? []).map((page, index) => notebookPageEditor(page, languages, index)).join('')}</div>
      <div class="ai-compose notebook-ai"><div><strong>Create an editable notebook with AI</strong><small>The result remains a draft. Nothing replaces this form until you review and save it.</small></div><div class="form-grid">${field('notebookBrief', 'Notebook subject', '', { type: 'textarea', wide: true, hint: 'Describe the memories, events or themes the pages may contain. Include private facts only if you intend to send them to the selected provider.' })}${field('notebookPageCount', 'Number of spreads', Math.max(1, notebook.pages?.length || 2), { type: 'number', min: 1 })}<label class="field"><span>Draft language</span><select name="notebookLanguage">${languages.map((language) => `<option value="${escapeHtml(language)}">${escapeHtml(languageName(language))} (${escapeHtml(language)})</option>`).join('')}</select></label></div><div class="ai-engine-grid">${engineSelect('notebookImagePromptEngine', 'Prompt writer', 'imagePrompt', 'Plans covers, page content and placement.')}${engineSelect('notebookImageEngine', 'Image renderer', 'image', 'Renders the cover and complete spreads.')}</div><label class="consent-check"><input name="notebookRemoteConsent" type="checkbox" /> I consent to sending this character context and notebook brief to any selected engine labelled <strong>Remote</strong>.</label><div class="action-row"><button class="primary-button" type="button" data-ai-notebook>Generate notebook draft with images</button></div><div class="ai-review" data-notebook-review hidden></div></div>
    </div>
  </section>`;
}

const STORY_SOURCE_KINDS = [
  ['none', 'No linked source'],
  ['chapter', 'Personal chapter'],
  ['notebook', 'Notebook'],
  ['diary', 'Session diary'],
  ['quote', 'Character quote'],
  ['chronicle', 'Campaign chronicle'],
];

const KEEPSAKE_KINDS = [
  ['letter', 'Letter'],
  ['sketch', 'Sketch'],
  ['handout', 'Handout'],
  ['memento', 'Memento'],
];

function storyLocalizedFields(prefix, label, value, languages, options = {}) {
  return languages
    .map((language) =>
      field(
        `story__${prefix}__${language}`,
        `${label} Â· ${languageName(language)} (${language})`,
        localized(value, language),
        options,
      ),
    )
    .join('');
}

function keepsakeEditor(keepsake = {}, languages = campaignLanguages(), index = 0) {
  const sessions = state.campaign?.sessions ?? [];
  const sessionOptions = [
    ['', 'No direct session'],
    ...sessions.map((session) => [session.id, `${session.sessionNumber ?? '—'} · ${session.id}`]),
  ];
  const source = keepsake.source ?? {};
  return `<article class="notebook-page-card" data-keepsake>
    <div class="notebook-page-card__header"><strong>Keepsake ${index + 1}</strong><button class="quiet-button" type="button" data-keepsake-remove>Remove keepsake</button></div>
    <div class="form-grid">
      ${field('keepsakeId', 'Stable ID', keepsake.id || `keepsake-${index + 1}`, { hint: 'Lowercase letters, numbers and hyphens. This ID remains stable when the title changes.' })}
      ${field('keepsakeKind', 'Kind', keepsake.kind || 'memento', { type: 'select', values: KEEPSAKE_KINDS })}
      ${field('keepsakeRecordedAt', 'Date recorded', keepsake.recordedAt || '', { type: 'date' })}
      ${field('keepsakeSessionId', 'Session', keepsake.sessionId || '', { type: 'select', values: sessionOptions })}
      ${storyLocalizedFields('keepsakeTitle', 'Title', keepsake.title, languages)}
      ${storyLocalizedFields('keepsakeDescription', 'Why it matters', keepsake.description, languages, { type: 'textarea', wide: true })}
      ${field('keepsakeImage', 'Image', '', { type: 'file', hint: 'PNG, JPEG, WebP or SVG. Uploading a file replaces the current image.' })}
      ${field('keepsakeImageAlt', 'Accessibility text', keepsake.image?.alt || '', { wide: true })}
      <input type="hidden" name="keepsakeImagePath" value="${escapeHtml(keepsake.image?.url || '')}" />
      ${field('keepsakeSourceKind', 'Published source', source.kind || 'diary', { type: 'select', values: STORY_SOURCE_KINDS.filter(([value]) => value !== 'none') })}
      ${field('keepsakeSourceId', 'Source ID', source.id || '', { hint: 'Required stable chapter, notebook page, session, quote or chronicle ID.' })}
      ${storyLocalizedFields('keepsakeSourceLabel', 'Source link label', source.label, languages)}
      ${keepsake.image?.url ? `<figure class="notebook-asset-preview field--wide"><img src="${escapeHtml(campaignAsset(keepsake.image.url))}" alt="${escapeHtml(keepsake.image.alt || '')}" /><figcaption>Current keepsake · upload a file only to replace it.</figcaption></figure>` : ''}
    </div>
  </article>`;
}

function keepsakesEditor(item = {}, languages = campaignLanguages()) {
  return `<section class="notebook-editor field--wide" data-keepsakes-editor>
    <div class="notebook-pages-heading"><div><strong>Letters and keepsakes</strong><small>Party-visible evidence only. Every item must point to a published source; private notebook pages are rejected.</small></div><button class="secondary-button" type="button" data-keepsake-add>Add keepsake</button></div>
    <div class="notebook-page-list" data-keepsake-list>${(item.keepsakes ?? []).map((keepsake, index) => keepsakeEditor(keepsake, languages, index)).join('')}</div>
  </section>`;
}

function diaryMultiSelect(
  name,
  label,
  selectedIds = [],
  entries = [],
  labelForEntry = (item) => item.name,
) {
  const selected = new Set(selectedIds);
  return `<label class="field"><span>${escapeHtml(label)}</span><select name="${escapeHtml(name)}" multiple size="${Math.min(6, Math.max(3, entries.length))}">${entries.map((item) => `<option value="${escapeHtml(item.id)}" ${selected.has(item.id) ? 'selected' : ''}>${escapeHtml(labelForEntry(item))}</option>`).join('')}</select><small>Optional. Use Ctrl/Cmd to select more than one.</small></label>`;
}

function diaryEntryEditor(entry = {}, languages = campaignLanguages(), index = 0) {
  const defaultLanguage = state.campaign?.manifestEntry?.defaultLanguage ?? languages[0];
  const sessions = state.campaign?.sessions ?? [];
  const characters = state.campaign?.characters ?? [];
  const npcs = state.campaign?.npcs ?? [];
  const maps = state.campaign?.maps ?? [];
  const sessionOptions = sessions.map((session) => [
    session.id,
    `${session.sessionNumber ?? '—'} · ${localized(session.title, defaultLanguage) || session.id}`,
  ]);
  return `<article class="diary-editor__entry" data-diary-entry>
    <div class="notebook-page-card__header"><strong>Memory ${index + 1}</strong><button class="quiet-button" type="button" data-diary-remove-entry>Remove memory</button></div>
    <div class="form-grid">
      ${field('diarySessionId', 'Session', entry.sessionId || sessionOptions[0]?.[0] || '', { type: 'select', values: sessionOptions })}
      ${field('diaryDate', 'Date', entry.date || '', { type: 'date' })}
      ${storyLocalizedFields('diaryTitle', 'Memory title', entry.title, languages)}
      ${storyLocalizedFields('diaryContent', 'Reflection', entry.content, languages, { type: 'textarea', wide: true })}
      ${diaryMultiSelect('diaryRelatedCharacters', 'Party members', entry.relatedCharacterIds, characters)}
      ${diaryMultiSelect('diaryRelatedNpcs', 'Known NPCs', entry.relatedNpcIds, npcs)}
      ${diaryMultiSelect('diaryRelatedMaps', 'Places', entry.relatedMapIds, maps, (map) => localized(map.name, defaultLanguage) || map.id)}
    </div>
  </article>`;
}

function diaryEditor(item = {}, languages = campaignLanguages()) {
  return `<section class="diary-editor field--wide" data-diary-editor>
    <div class="notebook-pages-heading"><div><strong>Session memories</strong><small>Connect each reflection to its session, people and places. Links appear beneath the published entry.</small></div><button class="secondary-button" type="button" data-diary-add-entry>Add memory</button></div>
    <div class="diary-editor__list" data-diary-entries>${(item.diary ?? []).map((entry, index) => diaryEntryEditor(entry, languages, index)).join('')}</div>
  </section>`;
}

function storyHighlightCard(kind, item = {}, languages = campaignLanguages(), index = 0) {
  const source = item.source ?? {};
  const definitions = {
    quickFacts: {
      title: `Quick fact ${index + 1}`,
      fields: `${storyLocalizedFields('label', 'Label', item.label, languages)}${storyLocalizedFields('value', 'Value', item.value, languages)}`,
    },
    signatureItems: {
      title: `Signature item ${index + 1}`,
      fields: `${storyLocalizedFields('name', 'Item name', item.name, languages)}${storyLocalizedFields('description', 'Why it matters', item.description, languages, { type: 'textarea', wide: true })}${field('storySourceKind', 'Public story source', source.kind ?? 'none', { type: 'select', values: STORY_SOURCE_KINDS })}${field('storySourceId', 'Source ID', source.id ?? '', { hint: 'Optional chapter, notebook page, session or chronicle ID.' })}${storyLocalizedFields('sourceLabel', 'Source link label', source.label, languages)}`,
    },
    favouriteMoments: {
      title: `Favourite moment ${index + 1}`,
      fields: `${storyLocalizedFields('title', 'Moment title', item.title, languages)}${storyLocalizedFields('summary', 'Why it matters', item.summary, languages, { type: 'textarea', wide: true })}${field('storySourceKind', 'Public story source', source.kind ?? 'diary', { type: 'select', values: STORY_SOURCE_KINDS.filter(([value]) => value !== 'none') })}${field('storySourceId', 'Source ID', source.id ?? '', { hint: 'Optional chapter, notebook page, session or chronicle ID.' })}${storyLocalizedFields('sourceLabel', 'Source link label', source.label, languages)}`,
    },
  };
  const definition = definitions[kind];
  return `<article class="story-highlight-card" data-story-card data-story-kind="${kind}">
    <div class="story-highlight-card__header"><strong>${definition.title}</strong><button class="quiet-button" type="button" data-story-remove>Remove</button></div>
    <input type="hidden" name="storyId" value="${escapeHtml(item.id || '')}" />
    <div class="form-grid">${definition.fields}</div>
  </article>`;
}

function storyHighlightsEditor(item = {}, languages = campaignLanguages()) {
  const profile = item.publicProfile ?? {};
  const groups = [
    ['quickFacts', 'Quick facts', 'Short non-mechanical details for the profile opening.'],
    [
      'signatureItems',
      'Signature items',
      'Meaningful possessions, separate from mechanical inventory.',
    ],
    [
      'favouriteMoments',
      'Favourite moments',
      'Subjective memories that always point to a public source.',
    ],
  ];
  return `<section class="story-highlights-editor field--wide" data-story-highlights-editor>
    <div class="story-highlights-editor__intro"><strong>Story highlights</strong><small>Optional details that make the public profile personal without turning it into a statistics dashboard.</small></div>
    ${groups
      .map(
        ([kind, title, hint]) => `<section class="story-highlight-group">
          <div class="story-highlight-group__header"><div><strong>${title}</strong><small>${hint}</small></div><button class="secondary-button" type="button" data-story-add="${kind}">Add</button></div>
          <div class="story-highlight-list" data-story-list="${kind}">${(profile[kind] ?? []).map((entry, index) => storyHighlightCard(kind, entry, languages, index)).join('')}</div>
        </section>`,
      )
      .join('')}
  </section>`;
}

function entityAiImportPanel(type, languages) {
  return `<details class="ai-compose entity-ai-import field--wide"><summary><strong>Optional AI import</strong><span>Photos, screenshots or a shared print view</span></summary><div class="optional-workspace"><p>Use AI only when it saves time. The manual fields remain the source of truth and every extracted value stays editable.</p><div class="ai-source-grid">${engineSelect('entityEngine', 'Extraction model', 'extraction', 'Only configured models with structured output and vision appear here. Public URL access also requires web capability.')}<label class="field"><span>Draft language</span><select name="entityLanguage">${languages.map((language) => `<option value="${escapeHtml(language)}">${escapeHtml(languageName(language))} (${escapeHtml(language)})</option>`).join('')}</select></label><label class="field field--wide"><span>Sheet photos or screenshots</span><input name="aiSourceImages" type="file" accept="image/png,image/jpeg,image/webp" multiple /><small>Up to four images. Private/authenticated Roll20 sheets should be imported this way.</small></label><label class="field field--wide"><span>Public Roll20 print view or source URL</span><input name="aiSourceUrl" type="url" placeholder="https://app.roll20.net/…" /><small>Optional. Signed-in pages cannot be read remotely; use screenshots instead.</small></label></div><label class="consent-check"><input name="entityRemoteConsent" type="checkbox" /> I consent to sending these sources to the selected engine when it is labelled <strong>Remote</strong>.</label><div class="action-row"><button class="primary-button" type="button" data-ai-entity="${type}">Extract editable draft</button></div><div class="ai-review" data-ai-entity-review hidden></div></div></details>`;
}

function openDialog({ title, eyebrow, html, editor }) {
  clearDialogError();
  document.querySelector('#dialog-title').textContent = title;
  document.querySelector('#dialog-eyebrow').textContent = eyebrow;
  fields.innerHTML = `<div class="form-grid">${html}</div>`;
  state.editor = editor;
  state.editorDirty = false;
  syncEditorDraftState();
  const creating = fields.querySelector('[data-journey]');
  if (!creating) enhanceDialogSectionNavigation();
  dialog.showModal();
  showCreationStep(0);
  if (creating) return;
  fields.querySelector('input, textarea, select')?.focus();
}

function enhanceDialogSectionNavigation() {
  const sections = [...fields.querySelectorAll('.form-section')];
  if (sections.length < 2) return;
  const navigation = document.createElement('nav');
  navigation.className = 'dialog-section-nav';
  navigation.setAttribute('aria-label', translate('Form sections'));
  const label = document.createElement('strong');
  label.textContent = translate('Jump to');
  navigation.append(label);
  for (const [index, heading] of sections.entries()) {
    heading.id = `dialog-form-section-${index + 1}`;
    heading.tabIndex = -1;
    const link = document.createElement('a');
    link.href = `#${heading.id}`;
    link.textContent = heading.textContent;
    link.addEventListener('click', (event) => {
      event.preventDefault();
      heading.scrollIntoView({ block: 'start' });
      heading.focus({ preventScroll: true });
    });
    navigation.append(link);
  }
  fields.prepend(navigation);
}

function syncEditorDraftState() {
  const indicator = document.querySelector('#dialog-draft-state');
  indicator.hidden = !state.editorDirty;
}

function closeEditorIfSafe() {
  if (
    state.editorDirty &&
    !confirm(
      translate('Discard unsaved changes? The information entered in this form will be lost.'),
    )
  ) {
    return false;
  }
  clearQuestDraft();
  state.editorDirty = false;
  syncEditorDraftState();
  clearDialogError();
  dialog.close();
  return true;
}

function localeRegistryFromPicker() {
  const picker = fields.querySelector('[data-language-picker]');
  if (!picker) return null;
  const languages = normalizeLanguageCodes(picker.querySelector('[name="languages"]').value);
  return {
    version: 1,
    locales: languages.map((tag) => {
      const fallbacks = [
        ...picker.querySelectorAll(`[data-locale-fallback="${CSS.escape(tag)}"]:checked`),
      ].map((input) => input.value);
      return {
        tag,
        direction:
          picker.querySelector(`[data-locale-direction="${CSS.escape(tag)}"]`)?.value ?? 'auto',
        ...(fallbacks.length ? { fallbacks } : {}),
      };
    }),
    defaultLocale: picker.querySelector('[name="defaultLanguage"]').value,
    sourceLocale: picker.querySelector('[name="sourceLanguage"]').value,
  };
}

function localeRegistryForEditor(languages, defaultLanguage) {
  const pickerRegistry = localeRegistryFromPicker();
  if (pickerRegistry) return pickerRegistry;
  const current = state.campaign?.localeContract?.registry;
  const currentByTag = new Map((current?.locales ?? []).map((locale) => [locale.tag, locale]));
  const configured = new Set(languages);
  const sourceLocale = configured.has(current?.sourceLocale)
    ? current.sourceLocale
    : defaultLanguage;
  return {
    version: 1,
    locales: languages.map((tag) => {
      const existing = currentByTag.get(tag);
      const fallbacks = (existing?.fallbacks ?? []).filter((fallback) => configured.has(fallback));
      return {
        tag,
        direction: existing?.direction ?? 'auto',
        ...(fallbacks.length ? { fallbacks } : {}),
      };
    }),
    defaultLocale: defaultLanguage,
    sourceLocale,
  };
}

function campaignLocaleMigrationPanel(campaign) {
  const contract = campaign?.localeContract;
  if (!contract?.migration?.required) return '';
  const tags = contract.registry.locales.map(({ tag }) => tag);
  const orphaned = contract.migration.orphanLocaleKeys ?? [];
  return `<aside class="ai-review field--wide" data-locale-migration-panel>
    <strong>Review the campaign language upgrade</strong>
    <p>This campaign still uses legacy language metadata. QuestKeeper detected <strong>${tags.map(escapeHtml).join(', ')}</strong>. Review the original writing language before creating the versioned locale registry.</p>
    <label class="field"><span>Original writing language</span><select name="localeMigrationSource">${tags.map((tag) => `<option value="${escapeHtml(tag)}"${tag === contract.registry.sourceLocale ? ' selected' : ''}>${escapeHtml(languageName(tag))} (${escapeHtml(tag)})</option>`).join('')}</select><small>This controls translation provenance; it does not rewrite campaign prose.</small></label>
    ${orphaned.length ? `<p class="notice">Unregistered locale keys need review: ${orphaned.map(escapeHtml).join(', ')}.</p>` : ''}
    <p><small>The migration updates only <code>campaigns.json</code> and <code>data/campaign.json</code>, after creating a full recovery backup.</small></p>
    <div class="action-row"><button class="primary-button" type="button" data-locale-migration>Preview and migrate</button></div>
  </aside>`;
}

function campaignForm(campaign) {
  const entry = campaign?.manifestEntry ?? {};
  const details = campaign?.campaign ?? {};
  const editing = Boolean(campaign);
  if (!editing) {
    const initial = window.managerI18n?.language || state.project.languageCatalog[0]?.code || 'en';
    const languages = [initial];
    return creationJourney([
      [
        campaignLanguagePicker(languages, initial, {
          version: 1,
          locales: [{ tag: initial, direction: 'auto' }],
          defaultLocale: initial,
          sourceLocale: initial,
        }),
      ],
      [
        state.advancedMode
          ? field('id', 'Campaign ID override', '', {
              hint: 'Optional before first save. Leave blank to generate it from the campaign name.',
            })
          : '',
        field('startDate', 'Start date', new Date().toISOString().slice(0, 10), { type: 'date' }),
        starterLibrary(true),
        campaignLocalizedBlock(
          {
            name: {},
            description: {},
            status: { [initial]: studioText('journeyStatus') },
            story: {},
          },
          languages,
          initial,
          false,
        ),
        section('Your table'),
        field('dungeonMaster', 'Game Master', ''),
        field('partyName', 'Party name', ''),
      ],
      [
        section('Game system'),
        rulesetPicker({ id: 'generic', customLabels: {} }),
        customEditionField('', 'generic'),
        palettePicker('heroic'),
        section('Narrative presentation'),
        campaignMoodEditor({}),
        field('cover', 'Cover image', '', { type: 'file', hint: 'PNG, JPEG or WebP · up to 8 MB' }),
      ],
      ['<dl class="field--wide" data-summary></dl>'],
    ]);
  }
  const languages = campaignLanguages();
  const gameSystem = campaignRuleset(campaign);
  return [
    state.advancedMode
      ? field('id', 'Campaign ID', entry.id ?? '', {
          hint: 'Stable after creation. Shown for integrations and troubleshooting.',
        })
      : '',
    field('startDate', 'Start date', details.startDate ?? new Date().toISOString().slice(0, 10), {
      type: 'date',
    }),
    campaignLocaleMigrationPanel(campaign),
    section('Languages'),
    campaignLanguagePicker(
      languages,
      entry.defaultLanguage ?? languages[0],
      campaign.localeContract?.registry,
    ),
    campaignLocalizedBlock(
      {
        name: entry.name,
        description: entry.description,
        status: entry.status,
        story: details.storySoFar,
      },
      languages,
      entry.defaultLanguage ?? languages[0],
    ),
    translationWorkspace(languages),
    section('Game system'),
    rulesetPicker(gameSystem),
    customEditionField(details.edition ?? gameSystem.edition ?? '', gameSystem.id),
    palettePicker(entry.palette ?? 'heroic', entry.customPalette),
    section('Narrative presentation'),
    campaignMoodEditor(details.narrativeMood ?? {}),
    section('Your table'),
    field('dungeonMaster', 'Game Master', details.dungeonMaster ?? ''),
    field('partyName', 'Party name', details.partyName ?? ''),
    field('epilogueSessionId', 'Campaign epilogue', details.epilogueSessionId ?? '', {
      type: 'select',
      values: [
        ['', 'No session linked'],
        ...campaign.sessions.map((session) => [
          session.id,
          localized(session.title, entry.defaultLanguage),
        ]),
      ],
    }),
    field('cover', 'Cover image', '', { type: 'file', hint: 'PNG, JPEG or WebP · up to 8 MB' }),
  ].join('');
}

function openCampaignEditor(editing = false) {
  openDialog({
    title: editing ? 'Edit campaign' : 'New campaign',
    eyebrow: editing ? 'Overview' : 'A new adventure',
    html: campaignForm(editing ? state.campaign : null),
    editor: { kind: 'campaign', editing },
  });
  if (editing && fields.querySelector('[name="id"]')) {
    fields.querySelector('[name="id"]').disabled = true;
  }
  fields
    .querySelector('[data-locale-migration]')
    ?.addEventListener('click', () =>
      migrateCampaignLocales().catch((error) => toast(error.message, true)),
    );
  refreshPaletteStudio();
  refreshCampaignTranslationPlan();
}

async function editCampaignFromLibrary(id) {
  state.selectedId = id;
  state.campaign = await api(`/api/campaigns/${encodeURIComponent(id)}`);
  renderSidebar();
  openCampaignEditor(true);
  state.editor.returnToLibrary = true;
}

async function migrateCampaignLocales() {
  const campaignId = state.selectedId;
  const preview = await api(`/api/campaigns/${encodeURIComponent(campaignId)}/locale-migration`);
  if (!preview.required) {
    toast('The campaign language registry is already current.');
    return;
  }
  const sourceLocale = fields.querySelector('[name="localeMigrationSource"]')?.value;
  const summary = [
    `Create locale registry v${preview.registry.version} for ${preview.registry.locales.map(({ tag }) => tag).join(', ')}?`,
    `Original writing language: ${sourceLocale}.`,
    `Files: ${preview.affectedFiles.join(', ')}.`,
    'A full backup will be created. Campaign prose will not be rewritten.',
  ].join('\n\n');
  if (!confirm(summary)) return;
  const result = await api(`/api/campaigns/${encodeURIComponent(campaignId)}/locale-migration`, {
    method: 'POST',
    body: JSON.stringify({ revision: preview.revision, sourceLocale }),
  });
  state.campaign = result.campaign;
  openCampaignEditor(true);
  toast(
    result.changed
      ? `Language registry created. Recovery backup: ${result.backup?.destination}`
      : 'The campaign language registry was already current.',
  );
}

function currentCampaignLocalizedValues() {
  const original = state.editor?.editing
    ? {
        name: state.campaign?.manifestEntry?.name ?? {},
        description: state.campaign?.manifestEntry?.description ?? {},
        status: state.campaign?.manifestEntry?.status ?? {},
        story: state.campaign?.campaign?.storySoFar ?? {},
      }
    : { name: {}, description: {}, status: {}, story: {} };
  const values = structuredClone(state.editor?.campaignDraftValues ?? original);
  for (const input of fields.querySelectorAll('[name^="loc__"]')) {
    const [, prefix, language] = input.name.split('__');
    values[prefix] ??= {};
    values[prefix][language] = input.value;
  }
  return values;
}

function canonicalLanguage(value) {
  try {
    return Intl.getCanonicalLocales(String(value || '').trim())[0] || '';
  } catch {
    return '';
  }
}

function languagePickerMessage(message, error = false) {
  const element = fields.querySelector('[data-language-message]');
  if (!element) return;
  element.textContent = translate(message);
  element.classList.toggle('is-error', error);
}

function refreshCampaignLanguages(languages, defaultLanguage) {
  const values = currentCampaignLocalizedValues();
  const registry = localeRegistryFromPicker() ?? state.editor.localeRegistryDraft;
  state.editor.campaignDraftValues = values;
  state.editor.localeRegistryDraft = {
    version: 1,
    locales: languages.map(
      (tag) =>
        registry?.locales?.find((locale) => locale.tag === tag) ?? {
          tag,
          direction: 'auto',
        },
    ),
    defaultLocale: defaultLanguage,
    sourceLocale: languages.includes(registry?.sourceLocale)
      ? registry.sourceLocale
      : defaultLanguage,
  };
  const picker = fields.querySelector('[data-language-picker]');
  const localizedBlock = fields.querySelector('[data-campaign-localized-fields]');
  picker.outerHTML = campaignLanguagePicker(
    languages,
    defaultLanguage,
    state.editor.localeRegistryDraft,
  );
  localizedBlock.outerHTML = campaignLocalizedBlock(
    values,
    languages,
    defaultLanguage,
    Boolean(state.editor?.editing),
  );
  window.managerI18n?.translateTree?.(fields);
}

function resolveCatalogLanguage(value) {
  const requested = String(value || '')
    .trim()
    .toLocaleLowerCase();
  const locale = window.managerI18n?.language === 'it' ? 'it' : 'en';
  const match = (state.project.languageCatalog ?? []).find(
    (item) =>
      item.code.toLocaleLowerCase() === requested ||
      item.names?.[locale]?.toLocaleLowerCase() === requested ||
      item.names?.en?.toLocaleLowerCase() === requested,
  );
  return match?.code ?? '';
}

function addCampaignLanguage(custom = false) {
  const picker = fields.querySelector('[data-language-picker]');
  const input = picker?.querySelector(custom ? '[data-language-custom]' : '[data-language-search]');
  const code = canonicalLanguage(custom ? input?.value : resolveCatalogLanguage(input?.value));
  if (!code) {
    languagePickerMessage(
      custom
        ? 'Enter a valid BCP-47 language tag, such as sr-Latn or en-GB.'
        : 'Choose a language from the list, or use the custom language path.',
      true,
    );
    input?.focus();
    return;
  }
  const languages = normalizeLanguageCodes(picker.querySelector('[name="languages"]').value);
  if (languages.includes(code)) {
    languagePickerMessage('That language is already selected.', true);
    input?.focus();
    return;
  }
  refreshCampaignLanguages(
    [...languages, code],
    picker.querySelector('[name="defaultLanguage"]').value,
  );
  languagePickerMessage('Language added. Its translation fields are ready below.');
}

function removeCampaignLanguage(code) {
  const picker = fields.querySelector('[data-language-picker]');
  const languages = normalizeLanguageCodes(picker.querySelector('[name="languages"]').value);
  if (languages.length === 1) {
    languagePickerMessage('A campaign needs at least one language.', true);
    return;
  }
  const values = currentCampaignLocalizedValues();
  const hasContent =
    Object.values(values).some((localized) => String(localized?.[code] || '').trim()) ||
    campaignContainsLocalizedContent(state.campaign, code);
  if (
    hasContent &&
    !confirm(
      translate(
        'This language is referenced by campaign content. Remove it from the active registry and archive its existing values without deleting them?',
      ),
    )
  ) {
    return;
  }
  if (hasContent) {
    state.editor.localeRemovalResolutions ??= {};
    state.editor.localeRemovalResolutions[code] = 'archive';
  }
  const next = languages.filter((language) => language !== code);
  const currentDefault = picker.querySelector('[name="defaultLanguage"]').value;
  refreshCampaignLanguages(next, currentDefault === code ? next[0] : currentDefault);
  languagePickerMessage(
    hasContent
      ? 'Language removed from the campaign list; its existing text is preserved.'
      : 'Language removed.',
  );
}

function moveCampaignLanguage(code, direction) {
  const picker = fields.querySelector('[data-language-picker]');
  const languages = normalizeLanguageCodes(picker.querySelector('[name="languages"]').value);
  const index = languages.indexOf(code);
  const target = direction === 'up' ? index - 1 : index + 1;
  if (index < 0 || target < 0 || target >= languages.length) return;
  [languages[index], languages[target]] = [languages[target], languages[index]];
  refreshCampaignLanguages(languages, picker.querySelector('[name="defaultLanguage"]').value);
  languagePickerMessage('Language order updated.');
}

function campaignContainsLocalizedContent(value, language, visited = new Set()) {
  if (!value || typeof value !== 'object' || visited.has(value)) return false;
  visited.add(value);
  if (Object.prototype.hasOwnProperty.call(value, language)) {
    const localized = value[language];
    if (typeof localized === 'string' && localized.trim()) return true;
    if (Array.isArray(localized) && localized.length > 0) return true;
    if (localized && typeof localized === 'object' && Object.keys(localized).length > 0) {
      return true;
    }
  }
  return Object.values(value).some((entry) =>
    campaignContainsLocalizedContent(entry, language, visited),
  );
}

function relationshipLines(item, kind, language) {
  if (kind === 'perspectives') {
    return (item.perspectives ?? []).flatMap((perspective) =>
      (perspective.feelings ?? []).map((feeling) =>
        [
          perspective.entityId,
          localized(feeling.label, language),
          feeling.intensity ?? 1,
          localized(feeling.reason, language),
        ].join(' | '),
      ),
    );
  }
  if (kind === 'events') {
    return (item.sharedEvents ?? []).map((entry) =>
      [
        entry.sessionId,
        localized(entry.title, language),
        localized(entry.description, language),
        ...(entry.decision
          ? [
              localized(entry.decision.choice, language),
              localized(entry.decision.response, language),
            ]
          : []),
      ].join(' | '),
    );
  }
  if (kind === 'quotes') {
    return (item.quotes ?? []).map((entry) =>
      [entry.sessionId, entry.speakerId, localized(entry.text, language)].join(' | '),
    );
  }
  if (kind === 'history') {
    return (item.history ?? []).map((entry) =>
      [
        entry.sessionId,
        entry.trust ?? '',
        entry.tension ?? '',
        entry.affection ?? '',
        localized(entry.note, language),
      ].join(' | '),
    );
  }
  if (kind === 'promises') {
    return (item.promiseHistory ?? []).map((entry) =>
      [
        entry.sessionId,
        entry.promiseId,
        entry.status,
        localized(entry.label, language),
        localized(entry.note, language),
      ].join(' | '),
    );
  }
  if (kind === 'memories') {
    return (item.sharedMemories ?? []).map((entry) =>
      [
        entry.id,
        entry.sessionId,
        entry.participantIds.join(','),
        localized(entry.title, language),
        localized(entry.sharedFacts, language),
      ].join(' | '),
    );
  }
  if (kind === 'memoryViewpoints') {
    return (item.sharedMemories ?? []).flatMap((entry) =>
      (entry.viewpoints ?? []).map((viewpoint) =>
        [entry.id, viewpoint.entityId, localized(viewpoint.account, language)].join(' | '),
      ),
    );
  }
  if (kind === 'memoryDifferences') {
    return (item.sharedMemories ?? []).flatMap((entry) =>
      (entry.differences ?? []).flatMap((difference) =>
        difference.accounts.map((account) =>
          [
            entry.id,
            localized(difference.topic, language),
            account.entityId,
            localized(account.account, language),
          ].join(' | '),
        ),
      ),
    );
  }
  return (item.evolution ?? []).map((entry) =>
    [
      entry.sessionId,
      entry.fromType ?? '',
      entry.toType ?? '',
      localized(entry.note ?? entry.summary, language),
    ].join(' | '),
  );
}

function relationshipForm(kind, item = {}) {
  const languages = campaignLanguages();
  const choices = relationshipEntityChoices(kind);
  return [
    section('People and relationship'),
    field('relationshipSource', 'From', item.sourceId ?? choices[0]?.[0] ?? '', {
      type: 'select',
      values: choices,
    }),
    field('relationshipTarget', 'To', item.targetId ?? choices[1]?.[0] ?? choices[0]?.[0] ?? '', {
      type: 'select',
      values: choices,
    }),
    field('relationshipType', 'Relationship type', item.type ?? 'neutral', {
      type: 'select',
      values: RELATIONSHIP_TYPES.map((value) => [
        value,
        value.charAt(0).toUpperCase() + value.slice(1),
      ]),
    }),
    `<label class="consent-check field--wide"><input name="relationshipBidirectional" type="checkbox" ${item.isBidirectional ? 'checked' : ''} /> This relationship is mutual or shared.</label>`,
    section('Public meaning'),
    ...localizedFields('relationshipDescription', 'Description', item.description, languages, {
      type: 'textarea',
      required: true,
    }),
    section('Directional feelings'),
    `<p class="field field--wide form-hint">One feeling per line: entity ID | feeling | intensity 1-5 | evidence-based reason. Keep the same line order in every language.</p>`,
    ...languages.map((language) =>
      field(
        `perspectives__${language}`,
        `Feelings · ${languageName(language)} (${language})`,
        relationshipLines(item, 'perspectives', language).join('\n'),
        { type: 'textarea', wide: true },
      ),
    ),
    section('Shared history'),
    ...languages.flatMap((language) => [
      field(
        `relationshipEvents__${language}`,
        `Shared events · ${languageName(language)} (${language})`,
        relationshipLines(item, 'events', language).join('\n'),
        {
          type: 'textarea',
          hint: 'Session ID | title | description | player choice (optional) | perceived response (optional).',
          wide: true,
        },
      ),
      field(
        `relationshipQuotes__${language}`,
        `Quotes · ${languageName(language)} (${language})`,
        relationshipLines(item, 'quotes', language).join('\n'),
        { type: 'textarea', hint: 'One per line: session ID | speaker ID | quote.', wide: true },
      ),
      field(
        `relationshipEvolution__${language}`,
        `Evolution · ${languageName(language)} (${language})`,
        relationshipLines(item, 'evolution', language).join('\n'),
        {
          type: 'textarea',
          hint: 'One per line: session ID | previous type (optional) | new type | note.',
          wide: true,
        },
      ),
    ]),
    section('Shared memories'),
    ...languages.flatMap((language) => [
      field(
        `relationshipMemories__${language}`,
        `Memory pages · ${languageName(language)} (${language})`,
        relationshipLines(item, 'memories', language).join('\n'),
        {
          type: 'textarea',
          hint: 'One per line: stable memory ID | session ID | participant IDs separated by commas | title | shared facts.',
          wide: true,
        },
      ),
      field(
        `relationshipMemoryViewpoints__${language}`,
        `Memory viewpoints · ${languageName(language)} (${language})`,
        relationshipLines(item, 'memoryViewpoints', language).join('\n'),
        {
          type: 'textarea',
          hint: 'One per line: memory ID | participant ID | that person’s account.',
          wide: true,
        },
      ),
      field(
        `relationshipMemoryDifferences__${language}`,
        `Conflicting recollections · ${languageName(language)} (${language})`,
        relationshipLines(item, 'memoryDifferences', language).join('\n'),
        {
          type: 'textarea',
          hint: 'One per line: memory ID | point of difference | participant ID | that participant’s version.',
          wide: true,
        },
      ),
    ]),
    section('Trust, tension, affection and promises'),
    ...languages.flatMap((language) => [
      field(
        `relationshipHistory__${language}`,
        `Bond history · ${languageName(language)} (${language})`,
        relationshipLines(item, 'history', language).join('\n'),
        {
          type: 'textarea',
          hint: 'One per line: session ID | trust 0-5 | tension 0-5 | affection 0-5 | evidence-based note.',
          wide: true,
        },
      ),
      field(
        `relationshipPromises__${language}`,
        `Promise history · ${languageName(language)} (${language})`,
        relationshipLines(item, 'promises', language).join('\n'),
        {
          type: 'textarea',
          hint: 'One per line: session ID | stable promise ID | made/kept/broken/released | label | note.',
          wide: true,
        },
      ),
    ]),
    section('Party knowledge boundary'),
    field('perceptionCertainty', 'How the party knows', item.partyPerception?.certainty ?? '', {
      type: 'select',
      values: [
        ['', 'Not needed / direct participant bond'],
        ['observed', 'Observed'],
        ['reported', 'Reported'],
        ['inferred', 'Inferred'],
      ],
      hint:
        kind === 'npc'
          ? 'Required for NPC-to-NPC claims. Record only what the party can reasonably know.'
          : 'Optional for party relationships.',
    }),
    ...localizedFields(
      'perceptionBasis',
      'Evidence available to the party',
      item.partyPerception?.basis,
      languages,
      { type: 'textarea', wide: true },
    ),
  ].join('');
}

function openRelationshipEditor(kind, index) {
  const property = kind === 'party' ? 'partyRelationships' : 'npcRelationships';
  const item = Number.isInteger(index) ? state.campaign?.[property]?.[index] : undefined;
  openDialog({
    title: `${item ? 'Edit' : 'New'} relationship`,
    eyebrow: kind === 'party' ? 'Party relationship' : 'NPC relationship',
    html: relationshipForm(kind, item),
    editor: {
      kind: 'relationship',
      relationshipKind: kind,
      relationshipIndex: index,
      original: item,
    },
  });
}

function entityForm(type, item = {}) {
  const languages = campaignLanguages();
  const common = state.advancedMode
    ? [
        `<details class="field field--wide advanced-identity" open><summary>Advanced identity</summary>${field('id', 'Entry ID', item.id ?? '', { hint: item.id ? 'Stable after creation. Renaming this entry will not change it.' : 'Optional. Leave blank to generate a unique stable ID automatically.' })}</details>`,
      ]
    : [];
  if (type === 'characters') {
    const identityFields = activeIdentityFields();
    const presentationFields = activePresentationFields();
    return [
      ...common,
      section('Identity and presentation'),
      field('name', 'Name', item.name, { required: true }),
      field('playerName', 'Player', item.playerName),
      ...presentationFields.flatMap((definition) =>
        localizedFields(
          definition.storageKey,
          definition.label,
          item[definition.storageKey],
          languages,
        ),
      ),
      field('heightCm', 'Height (cm)', item.heightCm ?? '', {
        type: 'number',
        min: 1,
        hint: 'Optional. Used on the profile and as an artwork proportion reference.',
      }),
      entityAiImportPanel(type, languages),
      section('Past life'),
      '<details class="field--wide"><summary>Read an inherited character archive</summary><label class="field"><span>Choose a private legacy JSON file</span><input type="file" accept=".json,application/json" data-legacy-reader></label><div data-legacy-preview aria-live="polite"></div></details>',
      section('Character sheet'),
      field('level', 'Level', item.sheet?.level ?? 1, { type: 'number', min: 1 }),
      ...identityFields.map((definition) => rulesetIdentityField(definition, item.sheet)),
      field('alignment', 'Alignment / outlook', item.sheet?.alignment),
      field('hitPoints', 'Current hit points', item.sheet?.hitPoints ?? 10, {
        type: 'number',
        min: 0,
      }),
      field('maxHitPoints', 'Maximum hit points', item.sheet?.maxHitPoints ?? 10, {
        type: 'number',
        min: 1,
      }),
      field('armorClass', 'Armor class', item.sheet?.armorClass ?? 10, {
        type: 'number',
        min: 0,
      }),
      field('speed', 'Speed', item.sheet?.speed ?? 30, { type: 'number', min: 0 }),
      field('proficiencyBonus', 'Proficiency bonus', item.sheet?.proficiencyBonus ?? 2, {
        type: 'number',
        min: 0,
      }),
      ...['strength', 'dexterity', 'constitution', 'intelligence', 'wisdom', 'charisma'].map(
        (ability) =>
          field(
            `ability__${ability}`,
            ability.charAt(0).toUpperCase() + ability.slice(1),
            item.sheet?.abilityScores?.[ability] ?? 10,
            { type: 'number', min: 1 },
          ),
      ),
      field(
        'savingThrows',
        'Saving throw proficiencies',
        (item.sheet?.savingThrows ?? []).join('\n'),
        {
          type: 'textarea',
          hint: 'One per line.',
        },
      ),
      field('skills', 'Skill proficiencies', (item.sheet?.skills ?? []).join('\n'), {
        type: 'textarea',
        hint: 'One per line.',
      }),
      field('languages', 'Languages', (item.sheet?.languages ?? []).join('\n'), {
        type: 'textarea',
        hint: 'One per line.',
      }),
      section('Equipment and resources'),
      field('inventory', 'Inventory', inventoryEditorValue(item.sheet), {
        type: 'textarea',
        wide: true,
        hint: 'One per line: name | quantity | category | yes/no equipped | not-required/required/attuned | optional signature-item ID | optional note.',
      }),
      field(
        'combatResources',
        'Combat resources',
        resourceEditorValue(item.sheet?.combatResources),
        {
          type: 'textarea',
          wide: true,
          hint: 'One per line: name | current/maximum | short-rest/long-rest/dawn/manual | optional note.',
        },
      ),
      field('features', 'Features and traits', (item.sheet?.features ?? []).join('\n'), {
        type: 'textarea',
        hint: 'One per line.',
      }),
      section('Artwork and access'),
      field('password', 'Spoiler password', item.password ?? 'cambiami', {
        hint: 'Discourages casual spoilers; this is not encryption.',
      }),
      field('profileImage', 'Square profile image', '', {
        type: 'file',
        hint: 'Face or bust crop; square images work best.',
      }),
      field('portraitImage', 'Full portrait image', '', {
        type: 'file',
        hint: 'Optional full-body art; a 2:3 portrait works best.',
      }),
      section('Public profile'),
      ...localizedFields('backstory', 'Backstory', item.publicProfile?.backstory, languages, {
        type: 'textarea',
      }),
      ...localizedFields('traits', 'Personality traits', item.publicProfile?.traits, languages, {
        type: 'textarea',
      }),
      ...localizedFields('ideals', 'Ideals', item.publicProfile?.ideals, languages, {
        type: 'textarea',
      }),
      ...localizedFields('bonds', 'Bonds', item.publicProfile?.bonds, languages, {
        type: 'textarea',
      }),
      ...localizedFields('flaws', 'Flaws', item.publicProfile?.flaws, languages, {
        type: 'textarea',
      }),
      ...localizedFields('known', 'Known history', item.publicProfile?.knownHistory, languages, {
        type: 'textarea',
      }),
      ...localizedFields(
        'hobbies',
        'Interests and habits',
        item.publicProfile?.hobbies,
        languages,
        {
          type: 'textarea',
        },
      ),
      section('Story highlights'),
      storyHighlightsEditor(item, languages),
      section('Session diary'),
      diaryEditor(item, languages),
      section('Letters and keepsakes'),
      keepsakesEditor(item, languages),
      section('Personal notebook'),
      notebookEditor(item, languages),
      section('Private notes'),
      ...localizedFields(
        'secret',
        'Secrets and notes',
        item.privateProfile?.secretBackstory,
        languages,
        { type: 'textarea', wide: true },
      ),
    ].join('');
  }
  if (type === 'npcs') {
    const sourceLocale =
      state.campaign?.localeContract?.registry?.sourceLocale ??
      state.campaign?.manifestEntry?.defaultLanguage ??
      languages[0];
    return [
      ...common,
      section('Identity and role'),
      field('name', 'Name', localized(item.name, sourceLocale), { required: true }),
      field('title', 'Title', localized(item.title, sourceLocale)),
      field('category', 'Group / location', item.category),
      field('npcIdentity', 'NPC name status', item.isNamed === false ? 'unnamed' : 'named', {
        type: 'select',
        values: [
          ['named', 'Known name'],
          ['unnamed', 'Name not yet known'],
        ],
      }),
      field('allegiance', 'Allegiance', item.allegiance ?? 'neutral', {
        type: 'select',
        values: [
          ['ally', 'Ally'],
          ['neutral', 'Neutral'],
          ['enemy', 'Enemy'],
        ],
      }),
      field('image', 'Profile image', '', { type: 'file', wide: true }),
      entityAiImportPanel(type, languages),
      section('Profile'),
      ...localizedFields('description', 'Description', item.profile?.description, languages, {
        type: 'textarea',
      }),
      ...localizedFields('role', 'Role', item.profile?.role, languages),
      ...localizedFields('personality', 'Personality', item.profile?.personality, languages, {
        type: 'textarea',
      }),
      ...localizedFields('location', 'Location', item.profile?.location, languages),
      ...(item.id
        ? [
            `<details class="field--wide" data-gm-dossier>
        <summary>GM truth (this device)</summary>
        <p>Saved separately from the public profile and campaign export.</p>
        <label><span>Private GM note</span><textarea data-note maxlength="32000" disabled></textarea></label>
        <button type="button" class="button" data-save-note disabled>Save private note</button>
        <span role="status" data-note-status></span>
      </details>`,
          ]
        : []),
      ...localizedFields(
        'perceivedMotive',
        'Apparent motive (public)',
        item.profile?.perceivedMotive,
        languages,
        { type: 'textarea' },
      ),
      ...localizedFields('history', 'Known history', item.profile?.knownHistory, languages, {
        type: 'textarea',
        wide: true,
      }),
    ].join('');
  }
  if (type === 'sessions') {
    return [
      ...common,
      section('Session details'),
      field(
        'sessionNumber',
        'Session number',
        item.sessionNumber ?? state.campaign.sessions.length + 1,
        { type: 'number', min: 1 },
      ),
      field('date', 'Date', item.date ?? new Date().toISOString().slice(0, 10), { type: 'date' }),
      section('Optional notes processing'),
      `<details class="ai-compose session-ai-workspace field--wide"><summary><strong>Turn private notes into a draft</strong><span>Manual, local AI or an explicitly selected remote model</span></summary><div class="optional-workspace">`,
      field('rawNotes', 'Paste or write the session notes', '', {
        type: 'textarea',
        wide: true,
        hint: 'These notes are sent only when you choose a processing button and are not saved in the public campaign file.',
      }),
      field(
        'aiLanguage',
        'Draft language',
        state.campaign.manifestEntry.defaultLanguage ?? languages[0],
        {
          type: 'select',
          values: languages.map((language) => [
            language,
            `${languageName(language)} (${language})`,
          ]),
          hint: 'The chosen translation is populated; the others remain available for review or later translation.',
        },
      ),
      `<div class="ai-compose field--wide"><div><strong>Turn notes into a reviewable draft</strong><small>Choose the engine for each job. Nothing is saved until you review and choose Save.</small></div><div class="ai-engine-grid">${engineSelect('proseEngine', 'Prose writer', 'prose', 'Turns raw notes into the editable chronicle.')}${engineSelect('imagePromptEngine', 'Visual prompt writer', 'imagePrompt', 'Plans what to illustrate and where it belongs.')}${engineSelect('imageEngine', 'Image renderer', 'image', 'Renders the approved visual prompts.')}</div><div class="action-row"><button class="secondary-button" type="button" data-ai-notes="text">Process notes</button><button class="primary-button" type="button" data-ai-notes="images">Process notes with images</button></div><section class="ai-remote-preview" data-ai-remote-preview tabindex="-1" aria-labelledby="ai-remote-preview-title" hidden><h3 id="ai-remote-preview-title">Review what leaves this device</h3><ul data-ai-remote-steps></ul><label class="consent-check"><input name="remoteConsent" type="checkbox" /> I consent to sending this content to the listed remote models.</label><small>Select the same processing action again to continue.</small></section><section class="ai-remote-preview" data-ai-artwork-review tabindex="-1" hidden></section><div class="ai-review" data-ai-review tabindex="-1" hidden></div></div>`,
      `</div></details>`,
      section('Review and edit the chronicle'),
      section('Narrative presentation'),
      moodField(
        'sessionMood',
        'Chapter mood',
        item.mood ?? 'default',
        'Inherits the campaign or published phase when left on Default.',
      ),
      moodField(
        'summaryMood',
        'Summary block mood',
        item.blockMoods?.summary ?? 'default',
        'Optional override for the session summary only.',
      ),
      moodField(
        'storyMood',
        'Story-so-far mood',
        item.blockMoods?.storySoFar ?? 'default',
        'Optional override for this recap entry only.',
      ),
      moodField(
        'proseMood',
        'Chronicle prose mood',
        item.blockMoods?.prose ?? 'default',
        'Optional override for the long-form chronicle only.',
      ),
      `<p class="field field--wide form-hint">AI may suggest a mood while drafting, but it never applies one silently. Only these reviewed controls change presentation.</p>`,
      ...localizedFields('title', 'Title', item.title, languages, { required: true }),
      ...localizedFields('location', 'Location', item.location, languages),
      ...localizedFields('summary', 'Summary', item.summary, languages, { type: 'textarea' }),
      ...localizedFields('prose', 'Chronicle', item.prose, languages, { type: 'textarea' }),
      ...localizedFields('story', 'Story so far', item.storySoFar, languages, {
        type: 'textarea',
      }),
      ...languages.map((language) =>
        field(
          `events__${language}`,
          `Key events · ${languageName(language)} (${language})`,
          (item.keyEvents ?? [])
            .map((event) => event.description?.[language])
            .filter(Boolean)
            .join('\n'),
          { type: 'textarea', hint: 'One event per line.' },
        ),
      ),
    ].join('');
  }
  if (type === 'quests') {
    const ownerChoices = (state.campaign?.characters ?? [])
      .map(
        (character) =>
          `<label class="consent-check"><input type="checkbox" name="questOwners" value="${escapeHtml(character.id)}" ${(item.ownerCharacterIds ?? []).includes(character.id) ? 'checked' : ''} /> ${escapeHtml(character.name)}</label>`,
      )
      .join('');
    const updates = item.updates?.length ? item.updates : [{}];
    return [
      ...common,
      section('Quest identity'),
      field('questScope', 'Scope', item.scope ?? 'party', {
        type: 'select',
        values: [
          ['party', 'Party quest'],
          ['character', 'Personal quest'],
        ],
      }),
      field('questAudience', 'Audience', item.audience ?? 'party', {
        type: 'select',
        values: [
          ['party', 'Whole party'],
          ['owners', 'Owners by private copy'],
          ['gm', 'Game Master only'],
        ],
      }),
      field('questImportance', 'Importance', item.importance ?? 'standard', {
        type: 'select',
        values: [
          ['minor', 'Minor'],
          ['standard', 'Standard'],
          ['major', 'Major'],
          ['critical', 'Critical'],
        ],
      }),
      field('questKind', 'Kind / theme', item.kind ?? '', {
        hint: 'Optional and system-agnostic, for example mystery, promise or faction.',
      }),
      `<fieldset class="field field--wide" data-quest-owners><legend>Personal quest owners</legend><div class="translation-targets">${ownerChoices || '<p>Add a character before assigning a personal quest.</p>'}</div><small>One personal quest may have several owners.</small></fieldset>`,
      ...localizedFields('title', 'Title', item.title, languages, { required: true }),
      ...localizedFields('summary', 'Summary', item.summary, languages, { type: 'textarea' }),
      questReferencePicker('questRelated', 'People, places and sessions', item.related),
      '<details class="field--wide"><summary>Promise or obligation</summary><div class="form-grid">' +
        field('commitmentType', 'Commitment', item.commitment?.type ?? '', {
          type: 'select',
          values: [
            ['', 'None'],
            ['promise', 'Promise'],
            ['obligation', 'Obligation'],
          ],
        }) +
        questReferencePicker(
          'commitmentResponsible',
          'Who undertook it',
          item.commitment?.responsible,
          ['character', 'npc'],
        ) +
        questReferencePicker('commitmentOwedTo', 'To whom', item.commitment?.owedTo, [
          'character',
          'npc',
        ]) +
        '</div></details>',
      section('Evolution history'),
      '<p class="field field--wide form-hint">Add a new update to keep earlier history. A completed, failed or abandoned update moves the quest to the archive.</p>',
      '<div class="field--wide quest-edit-updates" data-quest-updates>' +
        updates.map((update, index) => questUpdateCard(update, languages, index)).join('') +
        '</div><div class="field--wide"><button class="secondary-button" type="button" data-quest-update-add>Add evolution update</button></div>',
    ].join('');
  }
  return [
    ...common,
    section('Location identity'),
    ...localizedFields('name', 'Name', item.name, languages, { required: true }),
    ...localizedFields('region', 'Region', item.region, languages),
    field('status', 'Exploration', item.explorationStatus ?? 'unexplored', {
      type: 'select',
      values: [
        ['unexplored', 'Unexplored'],
        ['in-progress', 'In progress'],
        ['completed', 'Completed'],
      ],
    }),
    section('Artwork and description'),
    field('image', 'Image', '', { type: 'file' }),
    ...localizedFields('description', 'Description', item.description, languages, {
      type: 'textarea',
    }),
    section('Atlas discoveries'),
    ...[...(item.discoveries ?? []), {}].map((clue, index) =>
      atlasDiscoveryFields(item, clue, index, languages),
    ),
  ].join('');
}

function atlasDiscoveryFields(item, clue, index, languages) {
  const key = 'atlas' + index;
  const language = state.campaign?.manifestEntry?.defaultLanguage ?? languages[0];
  const images = (item.images ?? []).map((image) => [image.url, image.alt || image.url]);
  const sessions = (state.campaign?.sessions ?? []).map((s) => [
    s.id,
    localized(s.title, language) || s.id,
  ]);
  if (clue.sessionId && !sessions.some(([id]) => id === clue.sessionId))
    sessions.push([clue.sessionId, clue.sessionId]);
  const point = clue.marker ?? {};
  const coordinate = (axis, label) =>
    '<label class="field"><span>' +
    label +
    '</span><input type="number" step="any" min="0" max="100" name="' +
    key +
    axis +
    '" value="' +
    escapeHtml(String(point[axis] ?? '')) +
    '"></label>';
  return (
    '<details class="quest-edit-update"><summary>' +
    escapeHtml(localized(clue.title, language) || 'Add discovery') +
    '</summary><div class="form-grid">' +
    [
      ...localizedFields(key + 'Title', 'Clue', clue.title, languages),
      ...localizedFields(key + 'Body', 'Description', clue.description, languages, {
        type: 'textarea',
      }),
      field(key + 'Session', 'Supporting session', clue.sessionId, {
        type: 'select',
        values: [['', 'No session linked'], ...sessions],
      }),
      field(key + 'Image', 'Annotated image', point.imageUrl, {
        type: 'select',
        values: [['', 'No marker'], ...images],
      }),
      coordinate('x', 'Horizontal position (%)'),
      coordinate('y', 'Vertical position (%)'),
      questReferencePicker(
        key + 'People',
        'NPCs',
        (clue.npcIds ?? []).map((id) => ({ kind: 'npc', id })),
        ['npc'],
      ),
      '<label class="field"><span>Gallery images</span><select multiple name="' +
        key +
        'Gallery">' +
        images
          .map(
            ([id, label]) =>
              '<option value="' +
              escapeHtml(id) +
              '"' +
              (clue.galleryUrls?.includes(id) ? ' selected' : '') +
              '>' +
              escapeHtml(label) +
              '</option>',
          )
          .join('') +
        '</select></label>',
    ].join('') +
    '</div></details>'
  );
}

function readAtlasDiscoveries(form, original, languages) {
  const rows = original.discoveries ?? [];
  if (!form.has('atlas0Session')) return rows;
  return [...rows, {}].flatMap((clue, index) => {
    const key = 'atlas' + index;
    const title = questLocalizedValue(form, key + 'Title', clue.title, languages);
    const description = questLocalizedValue(form, key + 'Body', clue.description, languages);
    const sessionId = String(form.get(key + 'Session') ?? '');
    const imageUrl = String(form.get(key + 'Image') ?? '');
    const npcIds = form.getAll(key + 'People').map((value) => String(value).slice('npc:'.length));
    const galleryUrls = form.getAll(key + 'Gallery').map(String);
    const coords = ['x', 'y'].map((axis) => String(form.get(key + axis) ?? '').trim());
    if (
      index === rows.length &&
      ![
        ...Object.values(title),
        ...Object.values(description),
        sessionId,
        imageUrl,
        ...coords,
        ...npcIds,
        ...galleryUrls,
      ].some(Boolean)
    )
      return [];
    if (!Object.values(title).some(Boolean) || (!sessionId && index === rows.length))
      throw new Error('Choose a session and title for the discovery.');
    const next = { ...clue, title, description, sessionId };
    delete next.marker;
    if (npcIds.length || clue.npcIds) next.npcIds = npcIds;
    if (galleryUrls.length || clue.galleryUrls) next.galleryUrls = galleryUrls;
    if (imageUrl) {
      if (
        !original.images?.some((image) => image.url === imageUrl) ||
        coords.some(
          (value) =>
            value === '' ||
            !Number.isFinite(Number(value)) ||
            Number(value) < 0 ||
            Number(value) > 100,
        )
      )
        throw new Error('Choose a map image and two coordinates from 0 to 100.');
      next.marker = { imageUrl, x: Number(coords[0]), y: Number(coords[1]) };
    } else if (index === rows.length && coords.some(Boolean))
      throw new Error('Choose a map image and two coordinates from 0 to 100.');
    return [next];
  });
}

const QUEST_EDITOR_STATES = ['rumour', 'active', 'paused', 'completed', 'failed', 'abandoned'];

function questReferencePicker(
  name,
  label,
  references = [],
  allowed = ['session', 'character', 'npc', 'location'],
) {
  const language = state.campaign?.manifestEntry?.defaultLanguage ?? campaignLanguages()[0];
  const groups = [
    ['session', 'Sessions', state.campaign?.sessions, (item) => item.title],
    ['character', 'Party members', state.campaign?.characters, (item) => item.name],
    ['npc', 'NPCs', state.campaign?.npcs, (item) => item.name],
    ['location', 'Places', state.campaign?.maps, (item) => item.name],
  ];
  const selected = new Set(references.map(({ kind, id }) => kind + ':' + id));
  const options = groups
    .filter(([kind]) => allowed.includes(kind))
    .map(
      ([kind, group, items, title]) =>
        '<optgroup label="' +
        group +
        '">' +
        (items ?? [])
          .map((item) => {
            const value = kind + ':' + item.id;
            return (
              '<option value="' +
              escapeHtml(value) +
              '"' +
              (selected.has(value) ? ' selected' : '') +
              '>' +
              escapeHtml(localized(title(item), language) || item.id) +
              '</option>'
            );
          })
          .join('') +
        '</optgroup>',
    )
    .join('');
  return (
    '<label class="field field--wide"><span>' +
    escapeHtml(label) +
    '</span><select name="' +
    name +
    '" multiple size="4">' +
    options +
    '</select><small>Use Ctrl or Command to select more than one entry.</small></label>'
  );
}

function questUpdateCard(update, languages, index) {
  const prefix = 'questUpdate__' + index;
  const primary = state.campaign?.manifestEntry?.defaultLanguage ?? languages[0];
  const choices = [
    ['', 'No session linked'],
    ...(state.campaign?.sessions ?? []).map((item) => [
      item.id,
      localized(item.title, primary) || item.id,
    ]),
  ];
  return (
    '<details class="quest-edit-update" data-quest-update-row="' +
    index +
    '"' +
    (update.id ? '' : ' open') +
    '><summary>' +
    escapeHtml(
      update.recordedAt ? update.recordedAt + ' · ' + update.state : 'New evolution update',
    ) +
    '</summary><div class="form-grid">' +
    '<input type="hidden" name="' +
    prefix +
    '__id" value="' +
    escapeHtml(update.id ?? '') +
    '" />' +
    field(
      prefix + '__recordedAt',
      'Date or timestamp',
      update.recordedAt ?? new Date().toISOString(),
      { required: true },
    ) +
    field(prefix + '__state', 'Quest state', update.state ?? 'active', {
      type: 'select',
      values: QUEST_EDITOR_STATES.map((value) => [value, value]),
    }) +
    field(prefix + '__session', 'Supporting session', update.sessionId ?? '', {
      type: 'select',
      values: choices,
    }) +
    questReferencePicker(prefix + '__evidence', 'Evidence and related records', update.evidence) +
    localizedFields(prefix + '__progress', 'Progress', update.progress, languages, {
      type: 'textarea',
    }).join('') +
    localizedFields(
      prefix + '__consequence',
      'Observed consequence',
      update.consequence,
      languages,
      { type: 'textarea' },
    ).join('') +
    localizedFields(prefix + '__objective', 'Next objective', update.nextObjective, languages, {
      type: 'textarea',
    }).join('') +
    '<details class="field--wide"><summary>Illustration (optional)</summary><div class="form-grid">' +
    field(prefix + '__image', 'Campaign image path', update.image?.url ?? '') +
    localizedFields(prefix + '__alt', 'Image description', update.image?.alt, languages).join('') +
    localizedFields(prefix + '__caption', 'Caption', update.image?.caption, languages).join('') +
    '</div></details><button class="secondary-button" type="button" data-quest-update-remove>Remove update</button></div></details>'
  );
}

function readQuestReferences(form, name) {
  return form.getAll(name).map((value) => {
    const [kind, id] = String(value).split(':');
    return { kind, id };
  });
}

function questLocalizedValue(form, prefix, previous, languages) {
  const result = { ...previous };
  for (const [locale, text] of Object.entries(localizedFormValue(form, prefix, '', languages))) {
    if (text || Object.hasOwn(result, locale)) result[locale] = text;
  }
  return result;
}

function newQuestUpdateId(index) {
  return 'update-' + String(index + 1).padStart(6, '0') + '-' + crypto.randomUUID();
}

function questDraftStorageKey(item, duplicate) {
  const ID = duplicate ? 'copy-' + (duplicate || 'new') : (item?.id ?? 'new');
  return 'questkeeper-manager-quest-draft:v1:' + state.selectedId + '/' + ID;
}

function readQuestDraft(item, duplicate) {
  state.editor.questDraft = {
    key: questDraftStorageKey(item, duplicate),
    previous: JSON.stringify(item?.id ? item : null),
  };
  try {
    const saved = JSON.parse(sessionStorage.getItem(state.editor.questDraft.key) ?? 'null');
    if (
      !saved ||
      saved.previous !== state.editor.questDraft.previous ||
      !Array.isArray(saved.rows) ||
      !Array.isArray(saved.fields) ||
      !saved.rows.every((row) => Number.isInteger(row) && row >= 0 && row < 1000)
    )
      return;
    const values = new Map();
    for (const [name, value] of saved.fields) {
      if (!values.has(name)) values.set(name, []);
      values.get(name).push(value);
    }
    const list = fields.querySelector('[data-quest-updates]');
    list.innerHTML = saved.rows
      .map((index) => questUpdateCard({}, campaignLanguages(), index))
      .join('');
    for (const control of fields.querySelectorAll('input[name], textarea[name], select[name]')) {
      const current = values.get(control.name) ?? [];
      if (control.type === 'checkbox') {
        control.checked = current.includes(control.value);
      } else if (control.multiple) {
        for (const option of control.options) option.selected = current.includes(option.value);
      } else if (current.length) {
        control.value = current[0];
      }
    }
    window.managerI18n?.translateTree?.(list);
    state.editorDirty = true;
    syncEditorDraftState();
    toast('Recovered your quest draft from this tab.');
  } catch {
    // A malformed or unavailable draft leaves the original editor intact.
  }
}

function persistQuestDraft() {
  const draft = state.editor?.questDraft;
  if (!draft) return;
  try {
    const rows = Array.from(fields.querySelectorAll('[data-quest-update-row]'), (row) =>
      Number(row.dataset.questUpdateRow),
    );
    const values = JSON.stringify({
      previous: draft.previous,
      rows,
      fields: [...new FormData(editorForm)],
    });
    sessionStorage.setItem(draft.key, values);
  } catch {
    // The form remains editable when this browser cannot store a recovery draft.
  }
}

function clearQuestDraft() {
  const draft = state.editor?.questDraft;
  if (draft) {
    try {
      sessionStorage.removeItem(draft.key);
    } catch {
      /* browser storage is optional */
    }
  }
}

function bindGmDossier(panel, campaignId, npcId) {
  const endpoint =
    '/api/campaigns/' + encodeURIComponent(campaignId) + '/npc-truth/' + encodeURIComponent(npcId);
  const input = panel.querySelector('[data-note]');
  const save = panel.querySelector('[data-save-note]');
  const status = panel.querySelector('[data-note-status]');
  let loaded = false;
  let revision = null;
  let loading = false;
  panel.addEventListener('toggle', async () => {
    if (!panel.open || loaded || loading) return;
    loading = true;
    try {
      const note = await api(endpoint, { headers: { 'X-Manager-Token': token } });
      input.value = note.text;
      revision = note.revision;
      input.disabled = false;
      save.disabled = false;
      loaded = true;
      status.textContent = '';
    } catch (error) {
      status.textContent = error.message;
    } finally {
      loading = false;
    }
  });
  save.addEventListener('click', async () => {
    save.disabled = true;
    input.disabled = true;
    try {
      const note = await api(endpoint, {
        method: 'PUT',
        body: JSON.stringify({ revision, text: input.value }),
      });
      revision = note.revision;
      status.textContent = translate('Private note saved');
    } catch (error) {
      status.textContent = error.message;
    } finally {
      save.disabled = false;
      input.disabled = false;
    }
  });
}

function openEntityEditor(type, item, { duplicate = false } = {}) {
  const labels = {
    characters: 'Character',
    npcs: 'NPC',
    sessions: 'Session',
    maps: 'Location',
    quests: 'Quest',
  };
  openDialog({
    title: duplicate ? 'Duplicate quest' : `${item ? 'Edit' : 'New'} ${labels[type].toLowerCase()}`,
    eyebrow: labels[type],
    html: entityForm(type, item),
    editor: { kind: 'entity', type, previousId: item?.id, original: item, aiImages: [] },
  });
  const nameInput = fields.querySelector(
    '[name="name"], [name^="loc__title__"], [name^="loc__name__"]',
  );
  const idInput = fields.querySelector('[name="id"]');
  if (!item?.id && nameInput && idInput) {
    nameInput.addEventListener('input', () => {
      if (!idInput.dataset.touched) idInput.value = slugify(nameInput.value);
    });
    idInput.addEventListener('input', () => (idInput.dataset.touched = 'true'));
  }
  if (item?.id && idInput) idInput.readOnly = true;
  const panel = fields.querySelector('[data-gm-dossier]');
  if (panel && type === 'npcs' && item?.id) bindGmDossier(panel, state.selectedId, item.id);
  if (type === 'quests') {
    readQuestDraft(item, duplicate);
    const scope = fields.querySelector('[name="questScope"]');
    const updateScope = () => {
      const personal = scope.value === 'character';
      fields.querySelector('[data-quest-owners]').disabled = !personal;
      const audience = fields.querySelector('[name="questAudience"]');
      audience.querySelector('option[value="owners"]').disabled = !personal;
      if (!personal && audience.value === 'owners') audience.value = 'party';
    };
    scope.addEventListener('input', updateScope);
    updateScope();
  }
}

function localizedFormValue(form, prefix, fallback = '', languages = campaignLanguages()) {
  return Object.fromEntries(
    languages.map((language) => [
      language,
      form.get(`loc__${prefix}__${language}`)?.toString().trim() || fallback,
    ]),
  );
}

async function uploadImageFile(file, category) {
  if (!file) return undefined;
  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
  return api(`/api/campaigns/${encodeURIComponent(state.selectedId)}/images`, {
    method: 'POST',
    body: JSON.stringify({ category, fileName: file.name, dataUrl }),
  });
}

async function uploadSelectedImage(inputName, category) {
  return uploadImageFile(fields.querySelector(`[name="${inputName}"]`)?.files?.[0], category);
}

function fileDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

async function saveCampaign(form) {
  const creating = !state.editor.editing;
  const languages = normalizeLanguageCodes(form.get('languages'));
  const defaultLanguage = form.get('defaultLanguage')?.toString().trim() || languages[0];
  const localizedValues = currentCampaignLocalizedValues();
  const narrativeMood = narrativeMoodFromFields();
  const data = {
    id: creating ? form.get('id')?.toString().trim() || undefined : state.selectedId,
    languages,
    defaultLanguage,
    palette: form.get('palette')?.toString() || 'heroic',
    name: localizedValues.name,
    description: localizedValues.description,
    status: localizedValues.status,
    edition: form.get('edition')?.toString().trim() || '',
    startDate: form.get('startDate')?.toString(),
    dungeonMaster: form.get('dungeonMaster')?.toString(),
    partyName: form.get('partyName')?.toString(),
    gameSystem: {
      id: form.get('gameSystemId')?.toString() || 'generic',
      edition: form.get('edition')?.toString() || '',
      customLabels: Object.fromEntries(
        ['ancestry', 'class', 'specialization', 'background', 'sex', 'pronouns'].map((key) => [
          key,
          form.get(`rulesetLabel__${key}`)?.toString().trim() ?? '',
        ]),
      ),
    },
    campaign: { narrativeMood },
    localeRemovalResolutions: state.editor?.localeRemovalResolutions ?? {},
  };
  if (creating || !state.campaign?.localeContract?.migration?.required) {
    data.localeRegistry = localeRegistryForEditor(languages, defaultLanguage);
  }
  if (data.palette === 'custom') data.customPalette = paletteDraftFromFields();
  if (creating) {
    const created = await api('/api/campaigns', { method: 'POST', body: JSON.stringify(data) });
    state.selectedId = created.manifestEntry.id;
    if (state.editor.starter) starterChoices.set(state.selectedId, state.editor.starter);
    else starterChoices.delete(state.selectedId);
    state.campaign = created;
    const image = await uploadSelectedImage('cover', 'group');
    if (image) {
      data.thumbnail = `campaigns/${state.selectedId}/${image.path}`;
      data.campaign = {
        ...created.campaign,
        languages,
        defaultLanguage,
        narrativeMood,
        heroImages: [image.path],
      };
      state.campaign = await api(`/api/campaigns/${encodeURIComponent(state.selectedId)}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      });
    }
  } else {
    const image = await uploadSelectedImage('cover', 'group');
    data.thumbnail = image
      ? `campaigns/${state.selectedId}/${image.path}`
      : state.campaign.manifestEntry.thumbnail;
    data.campaign = {
      ...state.campaign.campaign,
      edition: data.edition,
      startDate: data.startDate,
      dungeonMaster: data.dungeonMaster,
      partyName: data.partyName,
      languages,
      defaultLanguage,
      epilogueSessionId: form.get('epilogueSessionId') || null,
      storySoFar: localizedValues.story,
      narrativeMood,
      translationState: Object.keys(state.editor.translationApplied ?? {}).length
        ? {
            ...(state.campaign.campaign.translationState ?? {}),
            ...Object.fromEntries(
              Object.entries(state.editor.translationApplied).map(([language, record]) => [
                language,
                {
                  status: 'reviewed',
                  sourceLanguage: record.sourceLanguage,
                  sourceSnapshot: record.sourceSnapshot,
                  reviewedAt: new Date().toISOString(),
                },
              ]),
            ),
          }
        : state.campaign.campaign.translationState,
      heroImages: image
        ? [
            image.path,
            ...(state.campaign.campaign.heroImages ?? []).filter((path) => path !== image.path),
          ]
        : state.campaign.campaign.heroImages,
    };
    state.campaign = await api(`/api/campaigns/${encodeURIComponent(state.selectedId)}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }
  return data.palette;
}

function baseCharacter(original = {}) {
  return JSON.parse(
    JSON.stringify(
      original.id
        ? original
        : {
            id: '',
            name: '',
            sex: { en: '', it: '' },
            heightCm: undefined,
            avatar: { url: '', alt: '' },
            gallery: [],
            profileImageUrl: '',
            portraitImageUrl: '',
            publicProfile: {
              backstory: { en: '', it: '' },
              traits: { en: '', it: '' },
              ideals: { en: '', it: '' },
              bonds: { en: '', it: '' },
              flaws: { en: '', it: '' },
              knownHistory: { en: '', it: '' },
              hobbies: { en: '', it: '' },
            },
            privateProfile: {
              secretBackstory: { en: '', it: '' },
              hiddenMotivations: { en: '', it: '' },
              secrets: [],
              dmNotes: { en: '', it: '' },
            },
            sheet: {
              level: 1,
              classType: '',
              race: '',
              background: '',
              alignment: '',
              experiencePoints: 0,
              hitPoints: 10,
              maxHitPoints: 10,
              armorClass: 10,
              speed: 30,
              proficiencyBonus: 2,
              abilityScores: {
                strength: 10,
                dexterity: 10,
                constitution: 10,
                intelligence: 10,
                wisdom: 10,
                charisma: 10,
              },
              savingThrows: [],
              skills: [],
              languages: [],
              equipment: [],
              features: [],
              currency: {},
            },
            diary: [],
            sessionKnowledge: [],
            quotes: [],
            password: 'cambiami',
          },
    ),
  );
}

function localizedNotebookValue(container, prefix, languages) {
  return Object.fromEntries(
    languages.map((language) => [
      language,
      container
        .querySelector(`[name="notebook__${prefix}__${CSS.escape(language)}"]`)
        ?.value.trim() || '',
    ]),
  );
}

async function buildNotebook(original = {}) {
  const editor = fields.querySelector('[data-notebook-editor]');
  if (!editor?.querySelector('[name="notebookEnabled"]')?.checked) return undefined;
  const languages = campaignLanguages();
  const notebook = {
    ...original,
    title: localizedNotebookValue(editor, 'title', languages),
    description: localizedNotebookValue(editor, 'description', languages),
    password: editor.querySelector('[name="notebookPassword"]')?.value.trim() || 'cambiami',
    presentation: {
      paper: editor.querySelector('[name="notebookPaperStyle"]')?.value || 'classic',
      handwriting: editor.querySelector('[name="notebookHandwritingStyle"]')?.value || 'measured',
      narrator: editor.querySelector('[name="notebookNarratorStyle"]')?.value || 'observer',
    },
    styleDirectives: editor.querySelector('[name="notebookStyleDirectives"]')?.value.trim() || '',
  };
  for (const key of ['front', 'back']) {
    const uploaded = await uploadImageFile(
      editor.querySelector(`[name="notebook${key}Cover"]`)?.files?.[0],
      'characters',
    );
    const url =
      uploaded?.path || editor.querySelector(`[name="notebook${key}CoverPath"]`)?.value.trim();
    const property = `${key}Cover`;
    if (url) {
      notebook[property] = {
        url,
        alt: editor.querySelector(`[name="notebook${key}CoverAlt"]`)?.value.trim() || '',
      };
    } else delete notebook[property];
  }
  const pages = [];
  const ids = new Set();
  for (const [index, card] of [...editor.querySelectorAll('[data-notebook-page]')].entries()) {
    const id = card.querySelector('[name="notebookPageId"]')?.value.trim() || `page-${index + 1}`;
    if (ids.has(id)) throw new Error(`Notebook page ID “${id}” is used more than once.`);
    ids.add(id);
    const uploaded = await uploadImageFile(
      card.querySelector('[name="notebookPageImage"]')?.files?.[0],
      'characters',
    );
    const url = uploaded?.path || card.querySelector('[name="notebookPagePath"]')?.value.trim();
    if (!url) throw new Error(`Add an image to notebook spread ${index + 1}.`);
    pages.push({
      id,
      title: localizedNotebookValue(card, 'pageTitle', languages),
      era: localizedNotebookValue(card, 'pageEra', languages),
      reflection: localizedNotebookValue(card, 'pageReflection', languages),
      mood: card.querySelector('[name="notebookPageMood"]')?.value || 'memory',
      recordedAt: card.querySelector('[name="notebookPageRecordedAt"]')?.value || undefined,
      sessionId: card.querySelector('[name="notebookPageSessionId"]')?.value || undefined,
      relatedCharacterIds: [
        ...(card.querySelector('[name="notebookPageCharacters"]')?.selectedOptions ?? []),
      ].map((option) => option.value),
      secrecy: card.querySelector('[name="notebookPageSecrecy"]')?.value || 'private',
      image: {
        url,
        alt: card.querySelector('[name="notebookPageAlt"]')?.value.trim() || '',
      },
    });
  }
  notebook.pages = pages;
  return notebook;
}

function storyLocalizedValue(card, prefix, languages) {
  return Object.fromEntries(
    languages.map((language) => [
      language,
      card.querySelector(`[name="story__${prefix}__${CSS.escape(language)}"]`)?.value.trim() || '',
    ]),
  );
}

async function buildKeepsakes(character, notebook) {
  const languages = campaignLanguages();
  const sessions = new Set((state.campaign?.sessions ?? []).map((session) => session.id));
  const sourceIds = {
    chapter: new Set((character.loreChapters ?? []).map((chapter) => chapter.id)),
    notebook: new Set(
      (notebook?.pages ?? [])
        .filter((page) => page.secrecy === 'party' || page.secrecy === 'public')
        .map((page) => page.id),
    ),
    diary: new Set((character.diary ?? []).map((entry) => entry.sessionId)),
    quote: new Set((character.quotes ?? []).map((quote) => quote.sessionId)),
    chronicle: sessions,
  };
  const ids = new Set();
  const keepsakes = [];
  for (const [index, card] of [...fields.querySelectorAll('[data-keepsake]')].entries()) {
    const id = card.querySelector('[name="keepsakeId"]')?.value.trim();
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) {
      throw new Error(`Keepsake ${index + 1} needs a stable lowercase ID.`);
    }
    if (ids.has(id)) throw new Error(`Keepsake ID “${id}” is used more than once.`);
    ids.add(id);
    const uploaded = await uploadImageFile(
      card.querySelector('[name="keepsakeImage"]')?.files?.[0],
      'characters',
    );
    const url = uploaded?.path || card.querySelector('[name="keepsakeImagePath"]')?.value.trim();
    const alt = card.querySelector('[name="keepsakeImageAlt"]')?.value.trim();
    if (!url || !alt)
      throw new Error(`Keepsake ${index + 1} needs an image and accessibility text.`);
    const sourceKind = card.querySelector('[name="keepsakeSourceKind"]')?.value;
    const sourceId = card.querySelector('[name="keepsakeSourceId"]')?.value.trim();
    if (!sourceIds[sourceKind]?.has(sourceId)) {
      const privacyHint =
        sourceKind === 'notebook' ? ' Public keepsakes cannot reveal private notebook pages.' : '';
      throw new Error(
        `Keepsake ${index + 1} must reference an existing published ${sourceKind}.${privacyHint}`,
      );
    }
    const sessionId = card.querySelector('[name="keepsakeSessionId"]')?.value || undefined;
    if (sessionId && !sessions.has(sessionId)) {
      throw new Error(`Keepsake ${index + 1} links to an unknown session.`);
    }
    const title = storyLocalizedValue(card, 'keepsakeTitle', languages);
    const description = storyLocalizedValue(card, 'keepsakeDescription', languages);
    const sourceLabel = storyLocalizedValue(card, 'keepsakeSourceLabel', languages);
    if (![title, description, sourceLabel].every((value) => Object.values(value).some(Boolean))) {
      throw new Error(`Keepsake ${index + 1} needs a title, description and source label.`);
    }
    keepsakes.push({
      id,
      kind: card.querySelector('[name="keepsakeKind"]')?.value || 'memento',
      title,
      description,
      image: { url, alt },
      source: { kind: sourceKind, id: sourceId, label: sourceLabel },
      recordedAt: card.querySelector('[name="keepsakeRecordedAt"]')?.value || undefined,
      sessionId,
    });
  }
  return keepsakes;
}

function buildStoryHighlights() {
  const editor = fields.querySelector('[data-story-highlights-editor]');
  const languages = campaignLanguages();
  const result = { quickFacts: [], signatureItems: [], favouriteMoments: [] };
  const usedIds = new Set();
  for (const [index, card] of [
    ...(editor?.querySelectorAll('[data-story-card]') ?? []),
  ].entries()) {
    const kind = card.dataset.storyKind;
    const identityPrefix =
      kind === 'quickFacts' ? 'label' : kind === 'signatureItems' ? 'name' : 'title';
    const identity = storyLocalizedValue(card, identityPrefix, languages);
    const hasIdentity = Object.values(identity).some(Boolean);
    if (!hasIdentity) continue;
    const requestedId = card.querySelector('[name="storyId"]')?.value.trim();
    const baseId =
      requestedId || slugify(Object.values(identity).find(Boolean)) || `highlight-${index + 1}`;
    let id = baseId;
    for (let suffix = 2; usedIds.has(id); suffix += 1) id = `${baseId}-${suffix}`;
    usedIds.add(id);
    if (kind === 'quickFacts') {
      result.quickFacts.push({
        id,
        label: identity,
        value: storyLocalizedValue(card, 'value', languages),
      });
      continue;
    }
    const sourceKind = card.querySelector('[name="storySourceKind"]')?.value || 'none';
    const sourceId = card.querySelector('[name="storySourceId"]')?.value.trim();
    const sourceLabel = storyLocalizedValue(card, 'sourceLabel', languages);
    const source =
      sourceKind === 'none'
        ? undefined
        : {
            kind: sourceKind,
            ...(sourceId ? { id: sourceId } : {}),
            label: sourceLabel,
          };
    if (kind === 'signatureItems') {
      result.signatureItems.push({
        id,
        name: identity,
        description: storyLocalizedValue(card, 'description', languages),
        ...(source ? { source } : {}),
      });
      continue;
    }
    if (!source || !Object.values(source.label).some(Boolean)) {
      throw new Error('Every favourite moment needs a public source and link label.');
    }
    result.favouriteMoments.push({
      id,
      title: identity,
      summary: storyLocalizedValue(card, 'summary', languages),
      source,
    });
  }
  return result;
}

function buildDiary() {
  const languages = campaignLanguages();
  const sessions = new Set((state.campaign?.sessions ?? []).map((item) => item.id));
  const characters = new Set((state.campaign?.characters ?? []).map((item) => item.id));
  const npcs = new Set((state.campaign?.npcs ?? []).map((item) => item.id));
  const maps = new Set((state.campaign?.maps ?? []).map((item) => item.id));
  const selectedValues = (card, name) =>
    [...(card.querySelector(`[name="${name}"]`)?.selectedOptions ?? [])].map(
      (option) => option.value,
    );
  return [...(fields.querySelectorAll('[data-diary-entry]') ?? [])].map((card, index) => {
    const sessionId = card.querySelector('[name="diarySessionId"]')?.value.trim();
    if (!sessions.has(sessionId))
      throw new Error(`Memory ${index + 1} must link to an existing session.`);
    const relatedCharacterIds = selectedValues(card, 'diaryRelatedCharacters');
    const relatedNpcIds = selectedValues(card, 'diaryRelatedNpcs');
    const relatedMapIds = selectedValues(card, 'diaryRelatedMaps');
    if (relatedCharacterIds.some((id) => !characters.has(id)))
      throw new Error(`Memory ${index + 1} links an unknown party member.`);
    if (relatedNpcIds.some((id) => !npcs.has(id)))
      throw new Error(`Memory ${index + 1} links an unknown NPC.`);
    if (relatedMapIds.some((id) => !maps.has(id)))
      throw new Error(`Memory ${index + 1} links an unknown place.`);
    return {
      sessionId,
      date: card.querySelector('[name="diaryDate"]')?.value || '',
      title: storyLocalizedValue(card, 'diaryTitle', languages),
      content: storyLocalizedValue(card, 'diaryContent', languages),
      ...(relatedCharacterIds.length ? { relatedCharacterIds } : {}),
      ...(relatedNpcIds.length ? { relatedNpcIds } : {}),
      ...(relatedMapIds.length ? { relatedMapIds } : {}),
    };
  });
}

function relationshipRows(form, prefix, languages) {
  return Object.fromEntries(
    languages.map((language) => [
      language,
      String(form.get(`${prefix}__${language}`) ?? '')
        .split(/\r?\n/)
        .map((line) => line.split('|').map((part) => part.trim()))
        .filter((parts) => parts.some(Boolean)),
    ]),
  );
}

function localizedRelationshipPart(rows, languages, index, part) {
  return Object.fromEntries(
    languages.map((language) => [language, rows[language]?.[index]?.[part] ?? '']),
  );
}

function buildRelationship(form, original = {}, kind = 'party') {
  const languages = campaignLanguages();
  const sourceId = String(form.get('relationshipSource') ?? '').trim();
  const targetId = String(form.get('relationshipTarget') ?? '').trim();
  if (!sourceId || !targetId) throw new Error('Choose both people in the relationship.');
  if (sourceId === targetId) throw new Error('A relationship cannot point a person to themselves.');
  const perspectiveRows = relationshipRows(form, 'perspectives', languages);
  const eventRows = relationshipRows(form, 'relationshipEvents', languages);
  const quoteRows = relationshipRows(form, 'relationshipQuotes', languages);
  const evolutionRows = relationshipRows(form, 'relationshipEvolution', languages);
  const historyRows = relationshipRows(form, 'relationshipHistory', languages);
  const promiseRows = relationshipRows(form, 'relationshipPromises', languages);
  const memoryRows = relationshipRows(form, 'relationshipMemories', languages);
  const memoryViewpointRows = relationshipRows(form, 'relationshipMemoryViewpoints', languages);
  const memoryDifferenceRows = relationshipRows(form, 'relationshipMemoryDifferences', languages);
  const primary = state.campaign?.manifestEntry?.defaultLanguage ?? languages[0];
  const perspectives = [];
  for (const [index, row] of (perspectiveRows[primary] ?? []).entries()) {
    const entityId = row[0];
    const intensity = Math.min(5, Math.max(1, Number.parseInt(row[2], 10) || 1));
    let perspective = perspectives.find((entry) => entry.entityId === entityId);
    if (!perspective) {
      perspective = { entityId, feelings: [] };
      perspectives.push(perspective);
    }
    perspective.feelings.push({
      label: localizedRelationshipPart(perspectiveRows, languages, index, 1),
      intensity,
      reason: localizedRelationshipPart(perspectiveRows, languages, index, 3),
    });
  }
  const sharedEvents = (eventRows[primary] ?? []).map((row, index) => {
    const event = {
      sessionId: row[0],
      title: localizedRelationshipPart(eventRows, languages, index, 1),
      description: localizedRelationshipPart(eventRows, languages, index, 2),
    };
    const choice = localizedRelationshipPart(eventRows, languages, index, 3);
    const response = localizedRelationshipPart(eventRows, languages, index, 4);
    if (languages.some((language) => Boolean(choice[language]) !== Boolean(response[language])))
      throw new Error('Record both the choice and the perceived response.');
    if (Object.values(choice).some(Boolean)) {
      if (!(state.campaign?.sessions ?? []).some((session) => session.id === event.sessionId))
        throw new Error('Choose a published source session.');
      event.decision = { choice, response };
    }
    return event;
  });
  const quotes = (quoteRows[primary] ?? []).map((row, index) => ({
    sessionId: row[0],
    speakerId: row[1],
    text: localizedRelationshipPart(quoteRows, languages, index, 2),
  }));
  const evolution = (evolutionRows[primary] ?? []).map((row, index) => ({
    sessionId: row[0],
    ...(row[1] ? { fromType: row[1] } : {}),
    ...(row[2] ? { toType: row[2] } : {}),
    note: localizedRelationshipPart(evolutionRows, languages, index, 3),
  }));
  const historyValue = (value) => {
    if (value === '') return undefined;
    const parsed = Number.parseInt(value, 10);
    return Number.isFinite(parsed) ? Math.min(5, Math.max(0, parsed)) : undefined;
  };
  const history = (historyRows[primary] ?? []).map((row, index) => ({
    sessionId: row[0],
    ...(historyValue(row[1]) !== undefined ? { trust: historyValue(row[1]) } : {}),
    ...(historyValue(row[2]) !== undefined ? { tension: historyValue(row[2]) } : {}),
    ...(historyValue(row[3]) !== undefined ? { affection: historyValue(row[3]) } : {}),
    note: localizedRelationshipPart(historyRows, languages, index, 4),
  }));
  const promiseStatuses = new Set(['made', 'kept', 'broken', 'released']);
  const promiseHistory = (promiseRows[primary] ?? []).map((row, index) => {
    if (!row[1]) throw new Error(`Promise ${index + 1} needs a stable ID.`);
    if (!promiseStatuses.has(row[2])) {
      throw new Error(`Promise ${index + 1} must be made, kept, broken or released.`);
    }
    return {
      sessionId: row[0],
      promiseId: row[1],
      status: row[2],
      label: localizedRelationshipPart(promiseRows, languages, index, 3),
      note: localizedRelationshipPart(promiseRows, languages, index, 4),
    };
  });
  const sharedMemories = (memoryRows[primary] ?? []).map((row, index) => {
    const id = row[0];
    const participantIds = String(row[2] || '')
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean);
    if (!id) throw new Error(`Shared memory ${index + 1} needs a stable ID.`);
    if (!participantIds.includes(sourceId) || !participantIds.includes(targetId))
      throw new Error(`Shared memory ${id} must include both people in this relationship.`);
    return {
      id,
      sessionId: row[1],
      participantIds: [...new Set(participantIds)],
      title: localizedRelationshipPart(memoryRows, languages, index, 3),
      sharedFacts: localizedRelationshipPart(memoryRows, languages, index, 4),
      viewpoints: [],
    };
  });
  for (const [index, row] of (memoryViewpointRows[primary] ?? []).entries()) {
    const memory = sharedMemories.find((entry) => entry.id === row[0]);
    if (!memory)
      throw new Error(`Memory viewpoint ${index + 1} references unknown memory ${row[0]}.`);
    if (!memory.participantIds.includes(row[1]))
      throw new Error(`Memory viewpoint ${index + 1} must belong to a participant.`);
    memory.viewpoints.push({
      entityId: row[1],
      account: localizedRelationshipPart(memoryViewpointRows, languages, index, 2),
    });
  }
  const differenceIndex = new Map();
  for (const [index, row] of (memoryDifferenceRows[primary] ?? []).entries()) {
    const memory = sharedMemories.find((entry) => entry.id === row[0]);
    if (!memory)
      throw new Error(`Memory difference ${index + 1} references unknown memory ${row[0]}.`);
    if (!memory.participantIds.includes(row[2]))
      throw new Error(`Memory difference ${index + 1} must belong to a participant.`);
    const key = `${row[0]}::${row[1]}`;
    let difference = differenceIndex.get(key);
    if (!difference) {
      difference = {
        topic: localizedRelationshipPart(memoryDifferenceRows, languages, index, 1),
        accounts: [],
      };
      differenceIndex.set(key, difference);
      memory.differences ??= [];
      memory.differences.push(difference);
    }
    difference.accounts.push({
      entityId: row[2],
      account: localizedRelationshipPart(memoryDifferenceRows, languages, index, 3),
    });
  }
  const certainty = String(form.get('perceptionCertainty') ?? '');
  const basis = localizedFormValue(form, 'perceptionBasis', '', languages);
  const npcIds = new Set((state.campaign?.npcs ?? []).map((item) => item.id));
  if (kind === 'npc' && npcIds.has(sourceId) && npcIds.has(targetId) && !certainty) {
    throw new Error(
      'An NPC-to-NPC relationship needs observed, reported or inferred evidence available to the party.',
    );
  }
  return {
    ...original,
    sourceId,
    targetId,
    type: String(form.get('relationshipType') ?? 'neutral'),
    description: localizedFormValue(form, 'relationshipDescription', '', languages),
    isBidirectional: form.get('relationshipBidirectional') === 'on',
    ...(perspectives.length ? { perspectives } : { perspectives: [] }),
    ...(sharedEvents.length ? { sharedEvents } : { sharedEvents: [] }),
    ...(quotes.length ? { quotes } : { quotes: [] }),
    ...(evolution.length ? { evolution } : { evolution: [] }),
    ...(history.length ? { history } : { history: [] }),
    ...(promiseHistory.length ? { promiseHistory } : { promiseHistory: [] }),
    ...(sharedMemories.length ? { sharedMemories } : { sharedMemories: [] }),
    ...(certainty ? { partyPerception: { certainty, basis } } : { partyPerception: undefined }),
  };
}

async function buildEntity(type, form, original = {}) {
  const id = form.get('id')?.toString() || original.id || '';
  const languages = campaignLanguages();
  if (type === 'characters') {
    const item = baseCharacter(original);
    const profileImage = await uploadSelectedImage('profileImage', 'characters');
    const portraitImage = await uploadSelectedImage('portraitImage', 'characters');
    item.id = id;
    item.name = form.get('name').toString();
    item.playerName = form.get('playerName').toString();
    for (const definition of activePresentationFields()) {
      const value = localizedFormValue(form, definition.storageKey, '', languages);
      if (definition.storageKey === 'pronouns' && !Object.values(value).some(Boolean)) {
        delete item.pronouns;
      } else {
        item[definition.storageKey] = value;
      }
    }
    const heightCm = Number(form.get('heightCm'));
    if (heightCm > 0) item.heightCm = heightCm;
    else delete item.heightCm;
    item.password = form.get('password').toString() || 'cambiami';
    if (profileImage) {
      item.avatar = { url: profileImage.path, alt: item.name };
      item.profileImageUrl = profileImage.path;
    }
    if (portraitImage) {
      item.portraitImageUrl = portraitImage.path;
    }
    if (!item.profileImageUrl && item.portraitImageUrl) {
      item.profileImageUrl = item.portraitImageUrl;
      item.avatar = { url: item.portraitImageUrl, alt: item.name };
    }
    if (!item.portraitImageUrl && item.profileImageUrl) {
      item.portraitImageUrl = item.profileImageUrl;
    }
    item.publicProfile = {
      ...item.publicProfile,
      backstory: localizedFormValue(form, 'backstory', '', languages),
      traits: localizedFormValue(form, 'traits', '', languages),
      ideals: localizedFormValue(form, 'ideals', '', languages),
      bonds: localizedFormValue(form, 'bonds', '', languages),
      flaws: localizedFormValue(form, 'flaws', '', languages),
      knownHistory: localizedFormValue(form, 'known', '', languages),
      hobbies: localizedFormValue(form, 'hobbies', '', languages),
    };
    const storyHighlights = buildStoryHighlights();
    for (const key of ['quickFacts', 'signatureItems', 'favouriteMoments']) {
      if (storyHighlights[key].length) item.publicProfile[key] = storyHighlights[key];
      else delete item.publicProfile[key];
    }
    item.diary = buildDiary();
    item.privateProfile = {
      ...item.privateProfile,
      secretBackstory: localizedFormValue(form, 'secret', '', languages),
    };
    const notebook = await buildNotebook(item.notebook);
    if (notebook) item.notebook = notebook;
    else delete item.notebook;
    const keepsakes = await buildKeepsakes(item, notebook);
    if (keepsakes.length) item.keepsakes = keepsakes;
    else delete item.keepsakes;
    const inventory = parseInventory(
      form.get('inventory')?.toString(),
      item.sheet?.inventory ?? [],
    );
    const signatureItemIds = new Set(
      (item.publicProfile.signatureItems ?? []).map((signatureItem) => signatureItem.id),
    );
    const unknownSignatureLink = inventory.find(
      (entry) => entry.signatureItemId && !signatureItemIds.has(entry.signatureItemId),
    );
    if (unknownSignatureLink) {
      throw new Error(
        `Inventory item “${unknownSignatureLink.name}” links to an unknown signature-item ID. Choose an ID from Story highlights or leave it blank.`,
      );
    }
    const combatResources = parseResources(
      form.get('combatResources')?.toString(),
      item.sheet?.combatResources ?? [],
    );
    item.sheet = {
      ...item.sheet,
      level: Number(form.get('level')) || 1,
      ...Object.fromEntries(
        activeIdentityFields().map((definition) => [
          definition.storageKey,
          form.get(definition.storageKey)?.toString() ?? item.sheet[definition.storageKey] ?? '',
        ]),
      ),
      alignment: form.get('alignment').toString(),
      hitPoints: Number(form.get('hitPoints')) || 0,
      maxHitPoints: Number(form.get('maxHitPoints')) || 1,
      armorClass: Number(form.get('armorClass')) || 0,
      speed: Number(form.get('speed')) || 0,
      proficiencyBonus: Number(form.get('proficiencyBonus')) || 0,
      abilityScores: Object.fromEntries(
        ['strength', 'dexterity', 'constitution', 'intelligence', 'wisdom', 'charisma'].map(
          (ability) => [ability, Number(form.get(`ability__${ability}`)) || 10],
        ),
      ),
      ...Object.fromEntries(
        ['savingThrows', 'skills', 'languages', 'features'].map((key) => [
          key,
          form
            .get(key)
            .toString()
            .split('\n')
            .map((value) => value.trim())
            .filter(Boolean),
        ]),
      ),
      equipment: inventory.map((entry) => entry.name),
      ...(inventory.length ? { inventory } : {}),
      ...(combatResources.length ? { combatResources } : {}),
    };
    if (!inventory.length) delete item.sheet.inventory;
    if (!combatResources.length) delete item.sheet.combatResources;
    return item;
  }
  if (type === 'npcs') {
    const item = JSON.parse(
      JSON.stringify(
        original.id
          ? original
          : {
              id: '',
              name: '',
              sex: { en: '', it: '' },
              avatar: { url: '', alt: '' },
              gallery: [],
              profile: {
                description: { en: '', it: '' },
                role: { en: '', it: '' },
                personality: { en: '', it: '' },
                location: { en: '', it: '' },
                knownHistory: { en: '', it: '' },
              },
              allegiance: 'neutral',
              isAlive: true,
            },
      ),
    );
    const image = await uploadSelectedImage('image', 'npcs');
    item.id = id;
    const sourceLocale =
      state.campaign?.localeContract?.registry?.sourceLocale ??
      state.campaign?.manifestEntry?.defaultLanguage ??
      languages[0];
    const submittedName = form.get('name').toString();
    item.name = updateNpcLabel(item.name, submittedName, sourceLocale);
    item.title = updateNpcLabel(item.title, form.get('title').toString(), sourceLocale);
    item.category = form.get('category').toString();
    const identity = form.get('npcIdentity');
    if (identity === 'unnamed') item.isNamed = false;
    else if (identity === 'named') delete item.isNamed;
    item.allegiance = form.get('allegiance').toString();
    if (image) {
      item.avatar = { url: image.path, alt: submittedName };
      item.profileImageUrl = image.path;
      item.portraitImageUrl = image.path;
    }
    item.profile = {
      ...item.profile,
      description: localizedFormValue(form, 'description', '', languages),
      role: localizedFormValue(form, 'role', '', languages),
      personality: localizedFormValue(form, 'personality', '', languages),
      location: localizedFormValue(form, 'location', '', languages),
      perceivedMotive: localizedFormValue(form, 'perceivedMotive', '', languages),
      knownHistory: localizedFormValue(form, 'history', '', languages),
    };
    return item;
  }
  if (type === 'sessions') {
    const events = Object.fromEntries(
      languages.map((language) => [
        language,
        form
          .get(`events__${language}`)
          ?.toString()
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean) ?? [],
      ]),
    );
    const eventCount = Math.max(0, ...Object.values(events).map((entries) => entries.length));
    const placementLanguage = form.get('aiLanguage')?.toString() || languages[0];
    const sceneCount = Math.max(
      1,
      splitProseScenes(form.get(`loc__prose__${placementLanguage}`)?.toString()).length,
    );
    const sessionMood = form.get('sessionMood')?.toString() || 'default';
    const blockMoods = {
      summary: form.get('summaryMood')?.toString() || 'default',
      storySoFar: form.get('storyMood')?.toString() || 'default',
      prose: form.get('proseMood')?.toString() || 'default',
    };
    const hasBlockMood = Object.values(blockMoods).some((mood) => mood !== 'default');
    return {
      ...original,
      id,
      sessionNumber: Number(form.get('sessionNumber')) || 1,
      date: form.get('date').toString(),
      title: localizedFormValue(form, 'title', '', languages),
      summary: localizedFormValue(form, 'summary', '', languages),
      location: localizedFormValue(form, 'location', '', languages),
      prose: localizedFormValue(form, 'prose', '', languages),
      storySoFar: localizedFormValue(form, 'story', '', languages),
      mood: sessionMood === 'default' ? undefined : sessionMood,
      blockMoods: hasBlockMood ? blockMoods : undefined,
      keyEvents: Array.from({ length: eventCount }, (_, index) => ({
        description: Object.fromEntries(
          languages.map((language) => [language, events[language][index] ?? '']),
        ),
      })),
      images: [
        ...(original.images ?? []),
        ...(state.editor.aiImages ?? []).map((image) => ({
          url: image.path,
          alt: Object.fromEntries(languages.map((language) => [language, image.alt])),
          caption: Object.fromEntries(languages.map((language) => [language, image.caption])),
          afterSection: Math.min(sceneCount - 1, Math.max(0, Number(image.afterSection) || 0)),
        })),
      ],
    };
  }
  if (type === 'quests') {
    const rows = [...fields.querySelectorAll('[data-quest-update-row]')];
    if (!rows.length) throw new Error('A quest needs at least one evolution update.');
    const knownUpdates = new Map((original.updates ?? []).map((update) => [update.id, update]));
    const editedHistory = new Set();
    const updates = rows.map((row, index) => {
      const prefix = 'questUpdate__' + row.dataset.questUpdateRow;
      const raw = (name) => String(form.get(prefix + '__' + name) ?? '').trim();
      const prior = knownUpdates.get(raw('id'));
      const consequence = questLocalizedValue(
        form,
        prefix + '__consequence',
        prior?.consequence,
        languages,
      );
      const evidence = readQuestReferences(form, prefix + '__evidence');
      const caption = questLocalizedValue(
        form,
        prefix + '__caption',
        prior?.image?.caption,
        languages,
      );
      const image = raw('image')
        ? {
            url: raw('image'),
            alt: questLocalizedValue(form, prefix + '__alt', prior?.image?.alt, languages),
            ...(Object.values(caption).some(Boolean) ? { caption } : {}),
          }
        : undefined;
      const update = {
        id: prior?.id ?? newQuestUpdateId(index),
        ...(Object.values(consequence).some(Boolean) ? { consequence } : {}),
        recordedAt: raw('recordedAt'),
        state: raw('state'),
        progress: questLocalizedValue(form, prefix + '__progress', prior?.progress, languages),
        nextObjective: questLocalizedValue(
          form,
          prefix + '__objective',
          prior?.nextObjective,
          languages,
        ),
        ...(raw('session') ? { sessionId: raw('session') } : {}),
        ...(evidence.length ? { evidence } : {}),
        ...(image ? { image } : {}),
      };
      if (prior) {
        const snapshot = ({
          recordedAt,
          state,
          progress,
          nextObjective,
          sessionId,
          evidence,
          image,
        }) =>
          JSON.stringify([
            recordedAt,
            state,
            progress,
            nextObjective,
            sessionId,
            evidence ?? [],
            image,
          ]);
        if (
          snapshot(prior) !== snapshot(update) ||
          JSON.stringify(prior.consequence) !== JSON.stringify(update.consequence)
        )
          editedHistory.add(prior.id);
        knownUpdates.delete(prior.id);
      }
      return update;
    });
    if (
      state.editor.previousId &&
      (knownUpdates.size || editedHistory.size) &&
      !confirm(translate('Save corrections to existing quest history?'))
    ) {
      throw new Error('The saved quest history is unchanged.');
    }
    const related = readQuestReferences(form, 'questRelated');
    const {
      kind: previousKind,
      related: previousRelated,
      commitment: previousCommitment,
      ...quest
    } = original;
    const commitmentType = String(form.get('commitmentType') ?? '');
    const responsible = readQuestReferences(form, 'commitmentResponsible');
    const owedTo = readQuestReferences(form, 'commitmentOwedTo');
    const kind = String(form.get('questKind') ?? '').trim();
    return {
      ...quest,
      schemaVersion: 1,
      id,
      scope: String(form.get('questScope') ?? 'party'),
      ownerCharacterIds: form.getAll('questOwners').map(String),
      audience: String(form.get('questAudience') ?? 'party'),
      importance: String(form.get('questImportance') ?? 'standard'),
      ...(kind ? { kind } : {}),
      ...(commitmentType
        ? {
            commitment: {
              type: commitmentType,
              ...(responsible.length ? { responsible } : {}),
              ...(owedTo.length ? { owedTo } : {}),
            },
          }
        : {}),
      ...(related.length ? { related } : {}),
      title: questLocalizedValue(form, 'title', original.title, languages),
      summary: questLocalizedValue(form, 'summary', original.summary, languages),
      updates,
    };
  }
  const discoveries = readAtlasDiscoveries(form, original, languages);
  const image = await uploadSelectedImage('image', 'maps');
  return {
    ...original,
    id,
    name: localizedFormValue(form, 'name', '', languages),
    description: localizedFormValue(form, 'description', '', languages),
    region: localizedFormValue(form, 'region', '', languages),
    explorationStatus: form.get('status').toString(),
    images: image
      ? [
          ...(original.images ?? []).filter((entry) => entry.url !== image.path),
          {
            url: image.path,
            alt: localized(localizedFormValue(form, 'name', '', languages), languages[0]),
          },
        ]
      : (original.images ?? []),
    discoveries,
  };
}

function optionList(items, selected) {
  return items
    .map(
      (item) =>
        `<option value="${escapeHtml(item.id)}" ${item.id === selected ? 'selected' : ''}>${escapeHtml(item.label)} · ${item.sizeGb} GB</option>`,
    )
    .join('');
}

function modelNameOptions(items, selected) {
  return [...new Set(items ?? [])]
    .map(
      (item) =>
        `<option value="${escapeHtml(item)}" ${item === selected ? 'selected' : ''}>${escapeHtml(item)}</option>`,
    )
    .join('');
}

function providerModelLines(models) {
  return (models ?? [])
    .map(
      (model) =>
        `${model.id} | ${(model.capabilities ?? []).join(',')} | ${(model.languages ?? []).join(',')} | ${(model.languagePairs ?? []).join(',')}`,
    )
    .join('\n');
}

function remoteProviderCard(provider, saved) {
  const prefix = `provider__${provider.id}__`;
  return `<section class="project-panel ai-provider-card"><span class="eyebrow">Remote provider · ${escapeHtml(provider.transport)}</span><h3>${escapeHtml(provider.label)}</h3><p>Register only models and capabilities verified for your account. Unknown capabilities remain unavailable to task selectors.</p><label class="field"><span>API base URL</span><input name="${prefix}baseUrl" type="url" value="${escapeHtml(saved.baseUrl)}" /></label><label class="field"><span>API key</span><input name="${prefix}apiKey" type="password" autocomplete="off" placeholder="${saved.keyConfigured ? 'Saved locally · leave blank to keep it' : 'Paste a provider key'}" /></label><label class="consent-check"><input name="${prefix}removeApiKey" type="checkbox" /> Remove the saved key</label><label class="field"><span>Model catalog, capabilities and optional language limits</span><textarea name="${prefix}models">${escapeHtml(providerModelLines(saved.models))}</textarea><small>One per line: <code>model-id | capabilities | languages | source&gt;target pairs</code>. Leave the last two columns empty when the provider declares no limit.</small></label><div class="provider-help"><a href="${escapeHtml(provider.docsUrl)}" target="_blank" rel="noreferrer">API docs ↗</a><a href="${escapeHtml(provider.privacyUrl)}" target="_blank" rel="noreferrer">Privacy ↗</a><a href="${escapeHtml(provider.pricingUrl)}" target="_blank" rel="noreferrer">Pricing ↗</a></div><div class="action-row"><button class="secondary-button" type="button" data-ai-action="discover-provider" data-provider="${escapeHtml(provider.id)}">Discover models</button><button class="secondary-button" type="button" data-ai-action="test-provider" data-provider="${escapeHtml(provider.id)}">Test provider</button></div></section>`;
}

function renderAiFirstRunChoice() {
  document.querySelector('#page-title').textContent = 'Choose how you create';
  content.innerHTML = `
    <div class="ai-onboarding">
      <section class="ai-hero"><div class="ai-hero__sigil" aria-hidden="true">✧</div><div><span class="eyebrow">Optional tools, never a gate</span><h2>How should QuestKeeper help?</h2><p>Campaigns, characters and sessions always work by hand. Choose AI now, keep everything manual, or decide another day.</p></div></section>
      <div class="choice-grid ai-onboarding__choices">
        <section class="project-panel"><span class="eyebrow">Guided setup</span><h3>Configure now</h3><p>Choose local or remote providers and a model for each task. Nothing runs or leaves this computer without your action.</p><button class="primary-button" type="button" data-ai-onboarding="configure">Configure now</button></section>
        <section class="project-panel"><span class="eyebrow">No AI required</span><h3>Use manual mode</h3><p>Write and edit everything yourself. AI setup stays available here if you change your mind later.</p><button class="secondary-button" type="button" data-ai-onboarding="manual">Use manual mode</button></section>
        <section class="project-panel"><span class="eyebrow">Decide later</span><h3>Remind me later</h3><p>Continue with the Campaign Manager now. QuestKeeper remembers this choice and will not redirect you after saves.</p><button class="secondary-button" type="button" data-ai-onboarding="deferred">Remind me later</button></section>
      </div>
    </div>`;
}

function renderAiSetup() {
  document.querySelector('#page-title').textContent = 'AI setup';
  const ai = state.project.ai;
  if (!ai) {
    content.innerHTML = '<div class="empty">Loading the local AI profile…</div>';
    return;
  }
  const { config, hardware, recommendations, models } = ai;
  if (config.setupState === 'unseen' && !state.aiConfigureExpanded) {
    renderAiFirstRunChoice();
    return;
  }
  const selectedImageModel =
    models.image.find((model) => model.id === recommendations.imageModelId) ?? models.image[0];
  const textJob = state.project.jobs['ai-text-model'];
  const imageJob = state.project.jobs['ai-image-model'];
  const activeLog =
    [textJob, imageJob].find((job) => job?.status === 'running') || imageJob || textJob;
  const gpuText = hardware.gpus?.length
    ? hardware.gpus.map((gpu) => `${gpu.name}${gpu.vramGb ? ` · ${gpu.vramGb} GB` : ''}`).join(', ')
    : 'No dedicated GPU memory detected';
  content.innerHTML = `
    <form id="ai-setup-form" class="ai-setup">
      <section class="project-panel guided-setup"><span class="eyebrow">Guided setup · about five minutes</span><h2>Three choices, always editable</h2><ol><li>Choose manual, local or remote creation.</li><li>Register or discover the models available to each provider.</li><li>Save the defaults; every session can still choose different models.</li></ol><small>Nothing is downloaded, uploaded or billed until you explicitly start that action.</small></section>
      <section class="ai-hero"><div class="ai-hero__sigil" aria-hidden="true">✧</div><div><span class="eyebrow">${config.setupComplete ? 'Permanent provider & model library' : 'Interactive first-run guide'}</span><h2>Your table, your choice of intelligence</h2><p>Keep everything local, connect a remote API, or leave AI off. Return here whenever you want to add a key, discover a newly installed model or change the defaults.</p></div></section>
      <section class="hardware-strip"><div><span>Processor</span><strong>${escapeHtml(hardware.cpu)}</strong><small>${hardware.logicalCores} logical cores</small></div><div><span>Memory</span><strong>${hardware.ramGb} GB RAM</strong><small>${hardware.freeRamGb} GB currently free</small></div><div><span>Graphics</span><strong>${escapeHtml(gpuText)}</strong><small>${escapeHtml(recommendations.imageReason)}</small></div></section>
      <section class="project-panel"><span class="eyebrow">Independent task roles</span><h3>Choose the right engine for each job</h3><p>Only models whose saved capabilities match a role are offered. QuestKeeper never changes provider silently.</p><div class="ai-engine-grid">${engineSelect('roleProse', 'Prose & structured drafts', 'prose', 'Session prose and structured campaign drafts.')}${engineSelect('roleExtraction', 'Sheet extraction & vision', 'extraction', 'Character and NPC sheet images.')}${engineSelect('roleImagePrompt', 'Image-prompt planning', 'imagePrompt', 'Plans illustrations without rendering them.')}${engineSelect('roleImage', 'Image generation', 'image', 'Renders approved prompts.')}</div></section>
      <div class="choice-grid ai-provider-grid">
        <section class="project-panel"><span class="eyebrow">Local chronicler</span><h3>Ollama</h3><label class="field"><span>Default Ollama model</span><select name="ollamaModel">${modelNameOptions(config.text.ollamaModels, config.setupComplete ? config.text.ollamaModel : recommendations.textModelId)}</select><small>Suggested for this machine: ${escapeHtml(recommendations.textModelId)}.</small></label><label class="field"><span>Ollama model catalog</span><textarea name="ollamaModels">${escapeHtml(config.text.ollamaModels.join('\n'))}</textarea></label><label class="field"><span>Ollama address</span><input name="ollamaUrl" value="${escapeHtml(config.text.ollamaUrl)}" /></label><div class="provider-help"><a href="https://ollama.com/download" target="_blank" rel="noreferrer">Install Ollama first ↗</a></div><div class="action-row"><button class="secondary-button" type="button" data-ai-action="discover-text">Discover installed</button><button class="secondary-button" type="button" data-ai-action="download-text">Download default</button><button class="secondary-button" type="button" data-ai-action="test-text">Test provider</button></div></section>
        <section class="project-panel"><span class="eyebrow">Local illustrator</span><h3>ComfyUI</h3><div class="recommendation ${recommendations.localImageRecommended ? 'is-good' : 'is-caution'}"><strong>${recommendations.localImageRecommended ? 'Local generation looks viable' : 'Remote or manual art recommended'}</strong><span>${escapeHtml(recommendations.imageReason)}</span></div><label class="field"><span>ComfyUI address</span><input name="comfyUrl" value="${escapeHtml(config.image.comfyUrl)}" /></label><label class="field"><span>ComfyUI installation folder</span><input name="comfyRoot" value="${escapeHtml(config.image.comfyRoot)}" placeholder="C:\\ComfyUI" /></label><label class="field"><span>Default ComfyUI checkpoint</span><select name="comfyCheckpoint">${modelNameOptions(config.image.comfyCheckpoints, config.image.comfyCheckpoint)}</select></label><label class="field"><span>ComfyUI checkpoint catalog</span><textarea name="comfyCheckpoints">${escapeHtml(config.image.comfyCheckpoints.join('\n'))}</textarea></label><div class="action-row"><button class="secondary-button" type="button" data-ai-action="discover-image">Discover installed</button><button class="secondary-button" type="button" data-ai-action="test-image">Test provider</button></div><hr /><label class="field"><span>Recommended checkpoint download</span><select name="imageModel">${optionList(models.image, recommendations.imageModelId)}</select></label><label class="consent-check"><input name="licenseAccepted" type="checkbox" /> I reviewed and accept the <a href="${escapeHtml(selectedImageModel.licenseUrl)}" target="_blank" rel="noreferrer">${escapeHtml(selectedImageModel.license)}</a>.</label><button class="secondary-button" type="button" data-ai-action="download-image">Download recommended checkpoint</button></section>
      </div>
      <section><span class="eyebrow">Remote provider library</span><h2>Bring the accounts you already use</h2><p>Keys stay in the ignored local configuration and are never returned to this page. Capability tags determine which task selectors can offer each model.</p><div class="choice-grid ai-provider-grid">${(ai.registry ?? []).map((provider) => remoteProviderCard(provider, config.providers[provider.id])).join('')}</div></section>
      <section class="privacy-panel"><strong>No silent cloud fallback.</strong><p>Local endpoints are restricted to this computer. API keys stay in the ignored <code>.campaign-manager/</code> folder and are never returned to the browser. Before a remote task, the Manager asks for consent again.</p></section>
      <div class="setup-footer"><div class="action-row"><button class="primary-button" type="submit">${config.setupComplete ? 'Save provider & model library' : 'Save choices and continue'}</button><button class="secondary-button" type="button" data-ai-save="draft">Save draft</button><button class="secondary-button" type="button" data-ai-onboarding="reset">Reset setup choice</button></div><span>All generated content opens as an editable draft.</span></div>
      ${activeLog ? `<pre class="job-log">${escapeHtml(activeLog.logs)}</pre>` : ''}
    </form>`;
}

function aiSetupPayload(form, setupState = 'complete') {
  const lines = (name) =>
    String(form.get(name) || '')
      .split(/[\n,]/)
      .map((item) => item.trim())
      .filter(Boolean);
  const providerModels = (name) =>
    String(form.get(name) || '')
      .split(/\r?\n/)
      .map((line) => {
        const [id, capabilities = '', languages = '', languagePairs = ''] = line.split('|', 4);
        return {
          id: id.trim(),
          capabilities: capabilities
            .split(',')
            .map((item) => item.trim())
            .filter(Boolean),
          languages: languages
            .split(',')
            .map((item) => item.trim())
            .filter(Boolean),
          languagePairs: languagePairs
            .split(',')
            .map((item) => item.trim())
            .filter(Boolean),
        };
      })
      .filter((model) => model.id);
  const roles = {
    prose: parseEngineValue(form.get('roleProse')) ?? { provider: 'off', model: '' },
    extraction: parseEngineValue(form.get('roleExtraction')) ?? { provider: 'off', model: '' },
    imagePrompt: parseEngineValue(form.get('roleImagePrompt')) ?? { provider: 'off', model: '' },
    image: parseEngineValue(form.get('roleImage')) ?? { provider: 'off', model: '' },
  };
  const providers = Object.fromEntries(
    (state.project.ai.registry ?? []).map((provider) => {
      const prefix = `provider__${provider.id}__`;
      return [
        provider.id,
        {
          baseUrl: form.get(`${prefix}baseUrl`),
          apiKey: form.get(`${prefix}apiKey`),
          removeApiKey: form.get(`${prefix}removeApiKey`) === 'on',
          models: providerModels(`${prefix}models`),
        },
      ];
    }),
  );
  return {
    setupState,
    setupComplete: setupState === 'complete',
    roles,
    providers,
    text: {
      provider: roles.prose.provider === 'ollama' ? 'ollama' : 'off',
      ollamaUrl: form.get('ollamaUrl'),
      ollamaModel: form.get('ollamaModel'),
      ollamaModels: lines('ollamaModels'),
    },
    image: {
      provider: roles.image.provider === 'comfyui' ? 'comfyui' : 'off',
      comfyUrl: form.get('comfyUrl'),
      comfyRoot: form.get('comfyRoot'),
      comfyCheckpoint: form.get('comfyCheckpoint'),
      comfyCheckpoints: lines('comfyCheckpoints'),
    },
  };
}

async function saveAiSetup(setupState = 'complete') {
  const formElement = document.querySelector('#ai-setup-form');
  const form = new FormData(formElement);
  await api('/api/ai/setup', {
    method: 'PUT',
    body: JSON.stringify(aiSetupPayload(form, setupState)),
  });
  if (setupState === 'complete') state.aiMode = false;
  await loadState();
  render();
  toast(setupState === 'complete' ? 'AI choices saved locally.' : 'AI setup draft saved locally.');
}

async function chooseAiSetupPath(setupState) {
  if (setupState === 'configure') {
    state.aiConfigureExpanded = true;
    renderAiSetup();
    return;
  }
  const nextState = setupState === 'reset' ? 'unseen' : setupState;
  await api('/api/ai/setup-state', {
    method: 'PUT',
    body: JSON.stringify({ setupState: nextState }),
  });
  state.aiConfigureExpanded = setupState !== 'reset';
  state.aiMode = setupState === 'reset';
  await loadState();
  toast(
    setupState === 'manual'
      ? 'Manual authoring selected. AI remains optional.'
      : setupState === 'deferred'
        ? 'AI setup postponed. QuestKeeper will not interrupt your work.'
        : 'AI setup choice reset.',
  );
}

async function runAiSetupAction(action, providerId = '') {
  const form = new FormData(document.querySelector('#ai-setup-form'));
  await api('/api/ai/setup', {
    method: 'PUT',
    body: JSON.stringify(
      aiSetupPayload(
        form,
        state.project.ai.config.setupState === 'complete' ? 'complete' : 'draft',
      ),
    ),
  });
  if (action === 'discover-provider') {
    const result = await api('/api/ai/models/discover', {
      method: 'POST',
      body: JSON.stringify({ provider: providerId }),
    });
    await loadState();
    state.aiMode = true;
    renderAiSetup();
    toast(
      result.discovered.length
        ? `Discovered ${result.discovered.length} remote model${result.discovered.length === 1 ? '' : 's'}. Assign capabilities before using new IDs.`
        : 'No additional remote models found.',
    );
    return;
  }
  if (action === 'discover-text' || action === 'discover-image') {
    const kind = action === 'discover-text' ? 'text' : 'image';
    const result = await api('/api/ai/models/discover', {
      method: 'POST',
      body: JSON.stringify({ kind }),
    });
    await loadState();
    state.aiMode = true;
    renderAiSetup();
    toast(
      result.discovered.length
        ? `Added ${result.discovered.length} installed ${kind} model${result.discovered.length === 1 ? '' : 's'}.`
        : `No additional ${kind} models found.`,
    );
    return;
  }
  if (action === 'download-text') {
    await api('/api/ai/models/text', {
      method: 'POST',
      body: JSON.stringify({ modelId: form.get('ollamaModel') }),
    });
    toast('Text model download started.');
    void refreshJobs();
    return;
  }
  if (action === 'download-image') {
    await api('/api/ai/models/image', {
      method: 'POST',
      body: JSON.stringify({
        modelId: form.get('imageModel'),
        comfyRoot: form.get('comfyRoot'),
        licenseAccepted: form.get('licenseAccepted') === 'on',
      }),
    });
    toast('Image checkpoint download started.');
    void refreshJobs();
    return;
  }
  const kind = action === 'test-image' ? 'image' : 'text';
  const result = await api('/api/ai/test', {
    method: 'POST',
    body: JSON.stringify({ kind, provider: action === 'test-provider' ? providerId : undefined }),
  });
  toast(result.message);
  await loadState();
}

function setLocalizedDraftField(prefix, language, value) {
  const target = fields.querySelector(`[name="loc__${prefix}__${language}"]`);
  if (target) target.value = value ?? '';
}

function splitProseScenes(value) {
  return String(value || '')
    .split(/<hr\s*\/?>/i)
    .map((scene) => scene.trim())
    .filter(Boolean);
}

function imagePlacementOptions(language, selected) {
  const prose = fields.querySelector(`[name="loc__prose__${CSS.escape(language)}"]`)?.value ?? '';
  const scenes = splitProseScenes(prose);
  return (scenes.length ? scenes : ['Current chronicle'])
    .map((scene, index) => {
      const excerpt = scene
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 72);
      return `<option value="${index}" ${index === Number(selected) ? 'selected' : ''}>After scene ${index + 1} · ${escapeHtml(excerpt || 'Untitled scene')}</option>`;
    })
    .join('');
}

function questReviewField(key, label, value, limit) {
  return `<label class="field"><span>${escapeHtml(label)}</span><textarea rows="2" maxlength="${limit}" data-quest-edit="${key}">${escapeHtml(value)}</textarea></label>`;
}

function renderQuestProposalReview(draft, language) {
  const { questProposals = [], questReviewNotes = [] } = draft;
  if (!questProposals.length && !questReviewNotes.length) return '';
  const labels = {
    create: 'New quest',
    'append-update': 'Quest update',
    link: 'Quest reference',
    close: 'Quest outcome',
  };
  const registry = state.campaign.localeContract?.registry;
  const primary = registry?.defaultLocale ?? state.campaign.manifestEntry.defaultLanguage;
  return `<details open class="ai-quest-review" tabindex="-1">
    <summary>Quest proposals</summary>
    <p>Review and apply each quest proposal individually.</p>
    <p role="status" data-quest-proposal-status></p>
    ${questProposals.length ? '<button class="secondary-button" type="button" data-quest-proposal-action="reject-all">Reject all quest proposals</button>' : ''}
    <ul>${questProposals
      .map(({ proposal, token }) => {
        const currentTitle =
          typeof proposal.title === 'string' ? proposal.title : localized(proposal.title, language);
        const states =
          proposal.operation === 'close'
            ? ['completed', 'failed', 'abandoned']
            : proposal.operation === 'create'
              ? ['rumour', 'active']
              : ['rumour', 'active', 'paused'];
        const creating = proposal.operation === 'create';
        return `<li class="ai-quest-card" data-quest-proposal="${escapeHtml(token)}">
        <strong>${escapeHtml(labels[proposal.operation])} · ${escapeHtml(currentTitle)}</strong>
        <blockquote translate="no">${escapeHtml(proposal.evidence)}</blockquote>
        ${proposal.reviewNotes ? `<p translate="no">${escapeHtml(proposal.reviewNotes)}</p>` : ''}
        ${proposal.references.length ? `<p><strong>References</strong> ${escapeHtml(proposal.references.map(({ kind, id }) => kind + ': ' + id).join(' · '))}</p>` : ''}
        ${proposal.ownerCharacterIds.length ? `<p><strong>Personal quest owners</strong> ${escapeHtml(proposal.ownerCharacterIds.map((id) => state.campaign.characters.find((item) => item.id === id)?.name ?? id).join(', '))}</p>` : ''}
        ${creating ? questReviewField('title', 'Title', currentTitle, 180) + questReviewField('summary', 'Summary', proposal.progress, 1000) : ''}
        ${creating && primary !== language ? `<p><strong>Default campaign language</strong> ${escapeHtml(primary)}</p>${questReviewField('primaryTitle', 'Title', '', 180)}${questReviewField('primarySummary', 'Summary', '', 1000)}` : ''}
        ${
          proposal.operation !== 'link'
            ? `
          <label class="field"><span>State</span><select data-quest-edit="state">
            ${states.map((value) => `<option value="${value}" ${value === proposal.state ? 'selected' : ''}>${value}</option>`).join('')}
          </select></label>
          ${questReviewField('progress', 'Quest progress', proposal.progress, 1000)}
          ${questReviewField('nextObjective', 'Next objective', proposal.nextObjective, 500)}
          ${questReviewField('consequence', 'Observed consequence', proposal.consequence ?? '', 500)}
          ${
            creating
              ? '<label class="field"><span>Commitment</span><select data-quest-edit="commitmentType">' +
                [
                  ['', 'None'],
                  ['promise', 'Promise'],
                  ['obligation', 'Obligation'],
                ]
                  .map(
                    ([value, label]) =>
                      '<option value="' +
                      value +
                      '" ' +
                      (value === proposal.commitmentType ? 'selected' : '') +
                      '>' +
                      label +
                      '</option>',
                  )
                  .join('') +
                '</select></label>'
              : ''
          }
        `
            : ''
        }
        ${proposal.operation === 'close' ? '<label class="consent-check"><input type="checkbox" data-quest-edit="outcomeConfirmed" /> The notes explicitly support this outcome.</label>' : ''}
        ${creating && proposal.scope === 'character' ? '<label class="consent-check"><input type="checkbox" data-quest-edit="ownershipConfirmed" /> The notes explicitly support these owners.</label>' : ''}
        <div class="action-row">
          <button class="primary-button" type="button" data-quest-proposal-action="apply">Apply quest proposal</button>
          <button class="secondary-button" type="button" data-quest-proposal-action="reject">Reject proposal</button>
        </div>
      </li>`;
      })
      .join('')}</ul>
    ${
      questReviewNotes.length
        ? `<details><summary>Quest items requiring review</summary><ul>${questReviewNotes
            .map(
              (item) => `<li>
      <span>${item.reason === 'ambiguous' ? 'The model flagged ambiguous evidence.' : 'The proposal could not be verified against the supplied notes or references.'}</span>
      ${item.evidence ? `<blockquote translate="no">${escapeHtml(item.evidence)}</blockquote>` : ''}
    </li>`,
            )
            .join('')}</ul></details>`
        : ''
    }
  </details>`;
}

async function resolveQuestProposal(button) {
  const editor = state.editor;
  if (!editor?.aiDraft || editor.questReviewRunning) return;
  const campaignId = state.selectedId;
  const section = button.closest('.ai-quest-review');
  const status = section.querySelector('[data-quest-proposal-status]');
  const action = button.dataset.questProposalAction;
  const card = button.closest('[data-quest-proposal]');
  const token = card?.dataset.questProposal;
  const forget = (message) => {
    editor.aiDraft.questProposals = editor.aiDraft.questProposals.filter(
      (item) => action !== 'reject-all' && item.token !== token,
    );
    if (action === 'reject-all')
      section.querySelectorAll('[data-quest-proposal]').forEach((item) => item.remove());
    else card.remove();
    if (!editor.aiDraft.questProposals.length)
      section.querySelector('[data-quest-proposal-action="reject-all"]')?.remove();
    status.textContent = translate(message);
    section.focus();
  };
  if (action === 'reject' || action === 'reject-all') {
    forget(action === 'reject-all' ? 'Quest proposals rejected.' : 'Quest proposal rejected.');
    return;
  }
  const item = editor.aiDraft.questProposals.find((proposal) => proposal.token === token);
  if (!item) return;
  const edits = Object.fromEntries(
    [...card.querySelectorAll('[data-quest-edit]')].map((element) => [
      element.dataset.questEdit,
      element.type === 'checkbox' ? element.checked : element.value,
    ]),
  );
  const controls = [...section.querySelectorAll('[data-quest-proposal-action]')];
  editor.questReviewRunning = true;
  controls.forEach((element) => {
    element.disabled = true;
  });
  try {
    const result = await api(
      `/api/campaigns/${encodeURIComponent(campaignId)}/ai/apply-quest-proposal`,
      {
        method: 'POST',
        body: JSON.stringify({
          ...item,
          language: editor.aiLanguage,
          edits,
          sessionDate: fields.querySelector('[name="date"]')?.value,
        }),
      },
    );
    if (state.editor !== editor || state.selectedId !== campaignId) return;
    forget(result.applied ? 'Quest proposal applied.' : 'This quest evidence was already applied.');
  } catch (error) {
    status.textContent = translate(error.message);
  } finally {
    editor.questReviewRunning = false;
    controls.forEach((element) => {
      element.disabled = false;
    });
  }
}

function renderArtworkReview(pending) {
  const panel = fields.querySelector('[data-ai-artwork-review]');
  if (!panel) return;
  panel.hidden = !pending;
  panel.replaceChildren();
  if (!pending) return;
  const input = Array.isArray(pending.input) ? pending.input.join('\n\n') : pending.input;
  panel.innerHTML = `<h3>Review the exact illustration input</h3>
    <p translate="no">${escapeHtml(pending.provider)} · ${escapeHtml(pending.model)}</p>
    <details open><summary>Data sent to this model</summary><pre translate="no" tabindex="0">${escapeHtml(input)}</pre></details>
    <div class="action-row">
      <button class="primary-button" type="button" data-artwork-decision="approve">Approve and send illustration input</button>
      <button class="secondary-button" type="button" data-artwork-decision="reject">Keep the draft without illustrations</button>
    </div>`;
  window.managerI18n?.translateTree?.(panel);
  panel.focus();
}

async function continueArtwork(button) {
  const editor = state.editor;
  const campaignId = state.selectedId;
  const pending = editor?.pendingArtwork;
  if (!pending || button.disabled) return;
  const panel = button.closest('[data-ai-artwork-review]');
  const controls = [...panel.querySelectorAll('button')];
  controls.forEach((element) => {
    element.disabled = true;
  });
  try {
    const result = await api(
      `/api/campaigns/${encodeURIComponent(campaignId)}/ai/continue-session-artwork`,
      {
        method: 'POST',
        body: JSON.stringify({ token: pending.token, decision: button.dataset.artworkDecision }),
      },
    );
    if (state.editor !== editor || state.selectedId !== campaignId) return;
    editor.pendingArtwork = result.pendingArtwork;
    editor.aiImages = result.generatedImages ?? [];
    editor.aiDraft.imagePrompts = result.imagePrompts ?? [];
    editor.aiDraft.generatedImages = editor.aiImages;
    renderAiReview(editor.aiDraft, editor.aiLanguage, true);
    renderArtworkReview(editor.pendingArtwork);
    if (!editor.pendingArtwork) fields.querySelector('[data-ai-review]')?.focus();
  } finally {
    controls.forEach((element) => {
      element.disabled = false;
    });
  }
}

function renderAiReview(draft, language, preserveQuests = false) {
  const review = fields.querySelector('[data-ai-review]');
  if (!review) return;
  review.hidden = false;
  const images = state.editor.aiImages ?? [];
  const existingQuests = preserveQuests ? review.querySelector('.ai-quest-review') : undefined;
  review.innerHTML = `<strong>Draft ready for the Game Master</strong><p>${escapeHtml(draft.summary)}</p>${images.length ? `<div class="ai-image-review"><div class="ai-image-review__intro"><strong>Place the illustrations in the chronicle</strong><small>Each image is attached immediately after the scene you select. Captions and accessibility text remain editable.</small></div>${images.map((image, index) => `<article class="ai-image-card"><img src="${escapeHtml(campaignAsset(image.path))}" alt="" /><div><label class="field"><span>Insert position</span><select data-ai-image-field="afterSection" data-ai-image-index="${index}">${imagePlacementOptions(language, image.afterSection)}</select></label><label class="field"><span>Caption</span><input value="${escapeHtml(image.caption)}" data-ai-image-field="caption" data-ai-image-index="${index}" /></label><label class="field"><span>Accessibility text</span><textarea data-ai-image-field="alt" data-ai-image-index="${index}">${escapeHtml(image.alt)}</textarea></label></div></article>`).join('')}</div>` : ''}${draft.suggestions.length ? `<details><summary>${draft.suggestions.length} optional archive suggestion${draft.suggestions.length === 1 ? '' : 's'}</summary><ul>${draft.suggestions.map((item) => `<li><strong>${escapeHtml(item.kind)} · ${escapeHtml(item.subject)}</strong><br />${escapeHtml(item.proposal)}<small>Evidence: ${escapeHtml(item.evidence)}</small></li>`).join('')}</ul></details>` : ''}${renderQuestProposalReview(draft, language)}<small>Review the fields below. Suggestions are never applied automatically.</small>`;
  if (existingQuests) review.querySelector('.ai-quest-review')?.replaceWith(existingQuests);
}

function setFormValue(name, value) {
  const target = fields.querySelector(`[name="${CSS.escape(name)}"]`);
  if (target && value !== undefined && value !== null) target.value = value;
}

async function processEntityImport(type) {
  if (!['characters', 'npcs'].includes(type)) return;
  const form = new FormData(editorForm);
  const language = form.get('entityLanguage') || campaignLanguages()[0];
  const files = [...(fields.querySelector('[name="aiSourceImages"]')?.files ?? [])].slice(0, 4);
  const oversized = files.find((file) => file.size > 3 * 1024 * 1024);
  if (oversized) throw new Error(`${oversized.name} is larger than 3 MB. Resize it and try again.`);
  const totalBytes = files.reduce((sum, file) => sum + file.size, 0);
  if (totalBytes > 10 * 1024 * 1024)
    throw new Error('The selected images exceed 10 MB in total. Resize them and try again.');
  const button = fields.querySelector(`[data-ai-entity="${type}"]`);
  button.disabled = true;
  button.textContent = 'Reading sources…';
  try {
    const result = await api(
      `/api/campaigns/${encodeURIComponent(state.selectedId)}/ai/import-entity`,
      {
        method: 'POST',
        body: JSON.stringify({
          entityType: type,
          language,
          engine: parseEngineValue(form.get('entityEngine')),
          images: await Promise.all(files.map(fileDataUrl)),
          sourceUrl: form.get('aiSourceUrl'),
          remoteConsent: form.get('entityRemoteConsent') === 'on',
        }),
      },
    );
    const draft = result.draft;
    if (type === 'npcs' && typeof draft.isNamed === 'boolean') {
      setFormValue('npcIdentity', draft.isNamed ? 'named' : 'unnamed');
    }
    for (const [name, value] of Object.entries({
      name: draft.name,
      title: draft.title,
      heightCm: draft.heightCm || '',
      level: draft.level || 1,
      classType: draft.classType,
      race: draft.race,
      background: draft.background,
      alignment: draft.alignment,
      hitPoints: draft.hitPoints,
      maxHitPoints: draft.maxHitPoints,
      armorClass: draft.armorClass,
      speed: draft.speed,
      proficiencyBonus: draft.proficiencyBonus,
      category: draft.category,
      allegiance: draft.allegiance,
    }))
      setFormValue(name, value);
    const id = fields.querySelector('[name="id"]');
    if (id && !id.value) id.value = slugify(draft.name);
    const localizedValues =
      type === 'characters'
        ? {
            sex: draft.gender,
            pronouns: draft.pronouns,
            backstory: draft.backstory,
            traits: draft.traits,
            ideals: draft.ideals,
            bonds: draft.bonds,
            flaws: draft.flaws,
            known: draft.knownHistory,
            hobbies: draft.hobbies,
            secret: draft.secretBackstory,
          }
        : {
            description: draft.description,
            role: draft.role,
            personality: draft.personality,
            location: draft.location,
            history: draft.knownHistory,
            perceivedMotive: draft.perceivedMotive,
          };
    for (const [prefix, value] of Object.entries(localizedValues))
      setFormValue(`loc__${prefix}__${language}`, value);
    if (type === 'characters') {
      const localizedDraft = (value) => ({ [language]: value || '' });
      const storyEditor = fields.querySelector('[data-story-highlights-editor]');
      if (storyEditor) {
        storyEditor.outerHTML = storyHighlightsEditor(
          {
            publicProfile: {
              quickFacts: (draft.quickFacts ?? []).map((entry) => ({
                id: '',
                label: localizedDraft(entry.label),
                value: localizedDraft(entry.value),
              })),
              signatureItems: (draft.signatureItems ?? []).map((entry) => ({
                id: '',
                name: localizedDraft(entry.name),
                description: localizedDraft(entry.description),
                ...(entry.sourceKind && entry.sourceKind !== 'none'
                  ? {
                      source: {
                        kind: entry.sourceKind,
                        ...(entry.sourceId ? { id: entry.sourceId } : {}),
                        label: localizedDraft(entry.sourceLabel),
                      },
                    }
                  : {}),
              })),
              favouriteMoments: (draft.favouriteMoments ?? []).map((entry) => ({
                id: '',
                title: localizedDraft(entry.title),
                summary: localizedDraft(entry.summary),
                source: {
                  kind: entry.sourceKind || 'diary',
                  ...(entry.sourceId ? { id: entry.sourceId } : {}),
                  label: localizedDraft(entry.sourceLabel),
                },
              })),
            },
          },
          campaignLanguages(),
        );
        window.managerI18n?.translateTree?.(fields.querySelector('[data-story-highlights-editor]'));
      }
      for (const [ability, value] of Object.entries(draft.abilityScores ?? {}))
        setFormValue(`ability__${ability}`, value || 10);
      for (const key of ['savingThrows', 'skills', 'languages', 'features'])
        setFormValue(key, (draft[key] ?? []).join('\n'));
      setFormValue(
        'inventory',
        inventoryEditorValue({
          inventory: draft.inventory,
          equipment: draft.equipment,
        }),
      );
      setFormValue('combatResources', resourceEditorValue(draft.combatResources));
    }
    const review = fields.querySelector('[data-ai-entity-review]');
    review.hidden = false;
    review.innerHTML = `<strong>Editable import ready</strong><p>QuestKeeper filled the form from ${files.length ? `${files.length} image${files.length === 1 ? '' : 's'}` : 'the shared page'}. Check every value before saving.</p>${draft.reviewNotes?.length ? `<ul>${draft.reviewNotes.map((note) => `<li>${escapeHtml(note)}</li>`).join('')}</ul>` : '<small>No extraction warnings were returned; manual review is still required.</small>'}`;
    toast('Character draft extracted. Review the form before saving.');
  } finally {
    button.disabled = false;
    button.textContent = 'Extract editable draft';
  }
}

async function processNotebookDraft() {
  if (state.editor?.type !== 'characters') return;
  const form = new FormData(editorForm);
  const button = fields.querySelector('[data-ai-notebook]');
  const pageCount = Math.min(4, Math.max(1, Number(form.get('notebookPageCount')) || 2));
  const language = form.get('notebookLanguage') || campaignLanguages()[0];
  const brief = String(form.get('notebookBrief') || '').trim();
  const styleDirectives = String(form.get('notebookStyleDirectives') || '').trim();
  if (brief.length < 10) throw new Error('Describe what this notebook should remember first.');
  if (styleDirectives.length < 10)
    throw new Error('Add character-specific art direction before generating the notebook.');
  button.disabled = true;
  button.textContent = 'Planning and illustrating…';
  try {
    const result = await api(
      `/api/campaigns/${encodeURIComponent(state.selectedId)}/ai/generate-notebook`,
      {
        method: 'POST',
        body: JSON.stringify({
          language,
          pageCount,
          brief,
          styleDirectives,
          presentation: {
            paper: form.get('notebookPaperStyle') || 'classic',
            handwriting: form.get('notebookHandwritingStyle') || 'measured',
            narrator: form.get('notebookNarratorStyle') || 'observer',
          },
          password: form.get('notebookPassword') || 'cambiami',
          character: {
            id: state.editor.original?.id || form.get('id') || slugify(form.get('name')),
            name: form.get('name'),
            sex: localizedFormValue(form, 'sex', '', campaignLanguages()),
            pronouns: localizedFormValue(form, 'pronouns', '', campaignLanguages()),
            heightCm: Number(form.get('heightCm')) || undefined,
            publicProfile: {
              backstory: localizedFormValue(form, 'backstory', '', campaignLanguages()),
              traits: localizedFormValue(form, 'traits', '', campaignLanguages()),
              ideals: localizedFormValue(form, 'ideals', '', campaignLanguages()),
              bonds: localizedFormValue(form, 'bonds', '', campaignLanguages()),
              flaws: localizedFormValue(form, 'flaws', '', campaignLanguages()),
              knownHistory: localizedFormValue(form, 'known', '', campaignLanguages()),
              hobbies: localizedFormValue(form, 'hobbies', '', campaignLanguages()),
            },
          },
          engines: {
            imagePrompt: parseEngineValue(form.get('notebookImagePromptEngine')),
            image: parseEngineValue(form.get('notebookImageEngine')),
          },
          remoteConsent: form.get('notebookRemoteConsent') === 'on',
        }),
      },
    );
    const currentEditor = fields.querySelector('[data-notebook-editor]');
    currentEditor.outerHTML = notebookEditor({ notebook: result.notebook }, campaignLanguages());
    const review = fields.querySelector('[data-notebook-review]');
    if (review) {
      review.hidden = false;
      review.innerHTML = `<strong>Draft ready for review</strong><p>${escapeHtml(result.notice)}</p>`;
    }
    window.managerI18n?.translateTree?.(fields);
    toast('Notebook draft created. Review every page before saving.');
  } finally {
    const currentButton = fields.querySelector('[data-ai-notebook]');
    if (currentButton) {
      currentButton.disabled = false;
      currentButton.textContent = 'Generate notebook draft with images';
    }
  }
}

function showSessionNotesDisclosure(disclosure, editor) {
  const panel = fields.querySelector('[data-ai-remote-preview]');
  const consent = fields.querySelector('[name="remoteConsent"]');
  const stages = {
    prose: 'Prose writer',
    imagePrompt: 'Visual prompt writer',
    image: 'Image renderer',
  };
  const previews = {
    prose: 'View text sent to the prose model',
    imagePrompt: 'View image planning input with placeholders for generated text',
  };
  editor.remoteNotesDigest = disclosure.digest;
  consent.checked = false;
  panel.hidden = false;
  panel.querySelector('[data-ai-remote-steps]').innerHTML = disclosure.steps
    .map(
      (step) => `<li>
      <strong>${escapeHtml(stages[step.stage])}</strong>
      <span>${escapeHtml(step.provider)} · ${escapeHtml(step.model)}</span>
      ${
        step.preview
          ? `<details><summary>${escapeHtml(previews[step.stage])}</summary><pre translate="no">${escapeHtml(step.preview)}</pre></details>`
          : '<p>The generated scene prompts will be sent to this image renderer.</p>'
      }
    </li>`,
    )
    .join('');
  window.managerI18n?.translateTree?.(panel);
  panel.focus();
}

async function processSessionNotes(includeImages) {
  const editor = state.editor;
  if (editor?.type !== 'sessions') return;
  const campaignId = state.selectedId;
  const form = new FormData(editorForm);
  const language = form.get('aiLanguage') ?? state.campaign.manifestEntry.defaultLanguage ?? 'en';
  const baseUrl = `/api/campaigns/${encodeURIComponent(campaignId)}/ai`;
  const request = {
    notes: form.get('rawNotes'),
    language,
    sessionNumber: form.get('sessionNumber'),
    includeImages,
    engines: {
      prose: parseEngineValue(form.get('proseEngine')),
      imagePrompt: parseEngineValue(form.get('imagePromptEngine')),
      image: parseEngineValue(form.get('imageEngine')),
    },
  };
  const actionButtons = [...fields.querySelectorAll('[data-ai-notes]')];
  const button = actionButtons.find(
    (item) => item.dataset.aiNotes === (includeImages ? 'images' : 'text'),
  );
  actionButtons.forEach((item) => {
    item.disabled = true;
  });
  button.textContent = translate('Checking selected models…');
  try {
    const disclosure = await api(baseUrl + '/preview-session-notes', {
      method: 'POST',
      body: JSON.stringify(request),
    });
    if (state.editor !== editor || state.selectedId !== campaignId) return;

    const consent = fields.querySelector('[name="remoteConsent"]');
    if (disclosure.steps.length) {
      if (editor.remoteNotesDigest !== disclosure.digest || form.get('remoteConsent') !== 'on') {
        showSessionNotesDisclosure(disclosure, editor);
        return;
      }
    }

    editor.remoteNotesDigest = undefined;
    consent.checked = false;
    fields.querySelector('[data-ai-remote-preview]').hidden = true;
    button.textContent = translate(includeImages ? 'Writing and illustrating…' : 'Writing draft…');
    const result = await api(baseUrl + '/process-notes', {
      method: 'POST',
      body: JSON.stringify({
        ...request,
        remoteConsent: disclosure.steps.length > 0,
        remotePreviewDigest: disclosure.digest,
      }),
    });
    if (state.editor !== editor || state.selectedId !== campaignId) return;

    const draft = result.draft;
    for (const key of ['title', 'location', 'summary', 'prose', 'storySoFar']) {
      setLocalizedDraftField(key === 'storySoFar' ? 'story' : key, language, draft[key]);
    }
    const events = fields.querySelector(`[name="events__${CSS.escape(language)}"]`);
    if (events) events.value = draft.keyEvents.join('\n');
    editor.aiImages = draft.generatedImages ?? [];
    editor.aiDraft = draft;
    editor.aiLanguage = language;
    editor.pendingArtwork = result.pendingArtwork;
    renderAiReview(draft, language);
    renderArtworkReview(editor.pendingArtwork);
    toast('Editable draft created. Review it before saving.');
  } finally {
    actionButtons.forEach((item) => {
      item.disabled = false;
    });
    button.textContent = translate(includeImages ? 'Process notes with images' : 'Process notes');
  }
}

async function processCampaignTranslation() {
  if (state.editor?.kind !== 'campaign' || !state.editor.editing) return;
  const form = new FormData(editorForm);
  const sourceLanguage = form.get('translationSource')?.toString();
  const targetLanguages = form
    .getAll('translationTargets')
    .map(String)
    .filter((language) => language !== sourceLanguage);
  if (!targetLanguages.length) {
    languagePickerMessage('Choose at least one target campaign language.', true);
    return;
  }
  const button = fields.querySelector('[data-translate-campaign]');
  button.disabled = true;
  button.textContent = 'Translating…';
  try {
    const existingDrafts = state.editor.translationDrafts ?? {};
    const regenerate = form.get('translationRegenerate') === 'on';
    const result = await api(
      `/api/campaigns/${encodeURIComponent(state.selectedId)}/ai/translate`,
      {
        method: 'POST',
        body: JSON.stringify({
          sourceLanguage,
          targetLanguages,
          content: currentCampaignValuesForLanguage(sourceLanguage),
          engine: parseEngineValue(form.get('translationEngine')),
          remoteConsent: form.get('translationRemoteConsent') === 'on',
          regenerate,
          completedTargets: regenerate
            ? []
            : Object.entries(existingDrafts)
                .filter(([, record]) => record?.draft)
                .map(([language]) => language),
        }),
      },
    );
    const sourceSnapshot = JSON.stringify(currentCampaignValuesForLanguage(sourceLanguage));
    const drafts = { ...existingDrafts };
    for (const targetLanguage of targetLanguages) {
      const translated = result.results?.[targetLanguage];
      if (translated?.draft) {
        drafts[targetLanguage] = {
          ...translated,
          status: 'draft',
          sourceLanguage,
          targetLanguage,
          sourceSnapshot,
          error: undefined,
        };
      } else if (result.failures?.[targetLanguage]) {
        drafts[targetLanguage] = {
          ...(drafts[targetLanguage] ?? {}),
          status: 'error',
          sourceLanguage,
          targetLanguage,
          sourceSnapshot,
          error: result.failures[targetLanguage],
        };
      }
    }
    state.editor.translationDrafts = drafts;
    const review = fields.querySelector('[data-translation-review]');
    review.hidden = false;
    review.innerHTML = renderCampaignTranslationDrafts(drafts);
    window.managerI18n?.translateTree?.(review);
    const failed = Object.keys(result.failures ?? {});
    toast(
      failed.length
        ? `Drafts preserved. Retry needed for: ${failed.join(', ')}.`
        : 'Editable target drafts created. Review each one before saving.',
      failed.length > 0,
    );
  } finally {
    button.disabled = false;
    button.textContent = 'Create target drafts';
  }
}

function applyCampaignTranslation(targetLanguage) {
  const draft = state.editor?.translationDrafts?.[targetLanguage];
  if (!draft) return;
  const existing = currentCampaignValuesForLanguage(draft.targetLanguage);
  if (
    Object.values(existing).some((value) => String(value || '').trim()) &&
    !confirm(
      'The target language already contains text. Replace those four fields with this draft?',
    )
  ) {
    return;
  }
  for (const key of ['name', 'description', 'status', 'story']) {
    const reviewed =
      fields.querySelector(
        `[data-translation-draft-field="${key}"][data-translation-target="${CSS.escape(targetLanguage)}"]`,
      )?.value ?? '';
    const input = fields.querySelector(`[name="loc__${key}__${targetLanguage}"]`);
    if (input) input.value = reviewed;
  }
  state.editor.translationApplied = {
    ...(state.editor.translationApplied ?? {}),
    [targetLanguage]: {
      sourceLanguage: draft.sourceLanguage,
      sourceSnapshot: draft.sourceSnapshot,
    },
  };
  toast('Translation applied to the editable form. Press Save when ready.');
}

async function saveEditor() {
  const returnToLibrary = state.editor?.returnToLibrary === true;
  const form = new FormData(editorForm);
  let message = 'Saved. Your Companion is up to date.';
  if (state.editor.kind === 'campaign') {
    const palette = await saveCampaign(form);
    message = `Saved. The ${palette} palette will appear when the Companion reloads or regains focus.`;
  } else if (state.editor.kind === 'compendium') {
    await saveCompendium(form);
    message = 'Local compendium saved in protected user data.';
  } else if (state.editor.kind === 'relationship') {
    const property =
      state.editor.relationshipKind === 'party' ? 'partyRelationships' : 'npcRelationships';
    const entries = [...(state.campaign?.[property] ?? [])];
    const relationship = buildRelationship(
      form,
      state.editor.original,
      state.editor.relationshipKind,
    );
    if (Number.isInteger(state.editor.relationshipIndex)) {
      entries[state.editor.relationshipIndex] = relationship;
    } else {
      entries.push(relationship);
    }
    await api(
      `/api/campaigns/${encodeURIComponent(state.selectedId)}/relationships/${state.editor.relationshipKind}`,
      { method: 'PUT', body: JSON.stringify(entries) },
    );
    state.campaign = await api(`/api/campaigns/${encodeURIComponent(state.selectedId)}`);
    message = 'Relationship saved. The Companion now reflects the reviewed connection.';
  } else {
    const entity = await buildEntity(state.editor.type, form, state.editor.original);
    const base = `/api/campaigns/${encodeURIComponent(state.selectedId)}/${state.editor.type}`;
    const path = state.editor.previousId
      ? `${base}/${encodeURIComponent(state.editor.previousId)}`
      : base;
    await api(path, {
      method: state.editor.previousId ? 'PUT' : 'POST',
      body: JSON.stringify(entity),
    });
    state.campaign = await api(`/api/campaigns/${encodeURIComponent(state.selectedId)}`);
  }
  await loadState();
  if (state.editor.kind === 'campaign' && !state.editor.editing)
    await selectCampaign(state.selectedId);
  if (returnToLibrary && !state.libraryMode) showLibrary();
  clearQuestDraft();
  state.editorDirty = false;
  syncEditorDraftState();
  dialog.close();
  toast(message);
}

function projectJobFailure(jobs = {}) {
  return Object.entries(jobs)
    .filter(([, job]) => job?.status === 'failed')
    .sort(
      ([, first], [, second]) =>
        Date.parse(second.updatedAt ?? second.startedAt ?? 0) -
        Date.parse(first.updatedAt ?? first.startedAt ?? 0),
    )[0];
}

function projectFailureCard(failure) {
  if (!failure) return '';
  const [kind, job] = failure;
  const guidance =
    {
      install: 'Check the connection and available storage, then retry preparation.',
      preview:
        'Your campaign data is unchanged. Review the last log lines, then retry the preview.',
      build:
        'Fix the reported validation error; your campaign draft and published site are unchanged.',
      'ftp-publish':
        'The published site is unchanged. Review the destination and test it before retrying.',
      transcriber:
        'Your existing transcript is unchanged. Check the bot configuration before restarting.',
    }[kind] ?? 'Your saved campaign data is unchanged. Review the log before trying again.';
  const action = ['install', 'preview', 'build'].includes(kind)
    ? `<button class="secondary-button" type="button" data-retry-project-job="${escapeHtml(kind)}">Retry</button>`
    : kind === 'ftp-publish'
      ? '<button class="secondary-button" type="button" data-project-view="publishing">Review publishing</button>'
      : '';
  return `<aside class="operation-recovery" role="alert"><div><span class="eyebrow">Recoverable failure</span><h3>${escapeHtml(job.displayName || kind)}</h3><p>${escapeHtml(guidance)}</p></div>${action}</aside>`;
}

function projectJobLog(job) {
  if (!job?.logs) return '';
  const lines = String(job.logs).trim().split(/\r?\n/).slice(-14).join('\n');
  return `<details class="operation-log" ${job.status === 'failed' ? 'open' : ''}><summary>Latest operation log · ${escapeHtml(job.status)}</summary><pre class="job-log">${escapeHtml(lines)}</pre></details>`;
}

function selectProjectView(view, { focus = false } = {}) {
  const next = PROJECT_VIEWS.includes(view) ? view : 'local';
  state.projectView = next;
  sessionStorage.setItem(PROJECT_VIEW_KEY, next);
  for (const tab of content.querySelectorAll('.operations-tabs [data-project-view]')) {
    const selected = tab.dataset.projectView === next;
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
    tab.classList.toggle('active', selected);
    if (focus && selected) tab.focus();
  }
  for (const panel of content.querySelectorAll('[data-project-view-panel]')) {
    panel.hidden = panel.dataset.projectViewPanel !== next;
  }
}

function showProjectOutcome(title, message, error = false) {
  const region = content.querySelector('#project-outcome');
  if (!region) return;
  region.className = `operation-outcome${error ? ' operation-outcome--error' : ''}`;
  region.innerHTML = `<strong>${escapeHtml(title)}</strong><span>${escapeHtml(message)}</span>`;
  region.hidden = false;
  region.focus();
}

function renderProject() {
  document.querySelector('#page-title').textContent = 'Setup and publishing';
  const install = state.project.jobs.install;
  const build = state.project.jobs.build;
  const preview = state.project.jobs.preview;
  const companion = state.project.companion ?? {
    action: 'prepare',
    label: 'Start Companion',
    status: 'Preparation required',
    url: 'http://127.0.0.1:4200',
  };
  const ftpJob = state.project.jobs['ftp-publish'];
  const publishing = state.project.publishing ?? {};
  const storage = state.project.storage ?? {};
  const storageHealth = storage.health ?? {};
  const storageLocations = [
    ['application', 'Application', 'Replaceable app files'],
    ['runtime', 'Node runtime', 'Replaceable private runtime'],
    ['campaigns', 'Campaigns & media', 'Protected user data'],
    ['configuration', 'Configuration', 'Protected settings & secrets'],
    ['transcripts', 'Transcripts', 'Protected session notes'],
    ['backups', 'Backups', 'Protected recovery copies'],
    ['logs', 'Logs', 'Diagnostic state'],
    ['cache', 'Cache', 'Replaceable generated files'],
  ];
  const operationJobs = [ftpJob, preview, build, install].filter(Boolean);
  const activeLog =
    operationJobs.find((job) => ['running', 'stopping'].includes(job.status)) ||
    operationJobs.sort(
      (first, second) =>
        Date.parse(second.updatedAt ?? second.startedAt ?? 0) -
        Date.parse(first.updatedAt ?? first.startedAt ?? 0),
    )[0];
  const failedJob = projectJobFailure(state.project.jobs);
  const companionReady = companion.action === 'open';
  const publishStatus =
    ftpJob?.status === 'failed'
      ? 'Needs attention'
      : publishing.host
        ? 'Destination configured'
        : 'Destination not configured';
  const backupStatus = storageHealth.lastBackup?.createdAt
    ? `Last backup · ${new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(storageHealth.lastBackup.createdAt))}`
    : 'No complete backup found yet';
  const healthStatus =
    storageHealth.status === 'ready' ? 'Storage checks passed' : 'Storage needs attention';
  content.innerHTML = `
    <div class="project-stack">
      <section class="operations-hero" aria-labelledby="operations-title"><div><span class="eyebrow">Local operations console</span><h2 id="operations-title">Prepare, protect and publish without losing your work</h2><p>Each area explains what changes, what stays untouched and how to recover before an operation begins.</p></div><button class="secondary-button" type="button" data-action="open-service-controls">Manage local services</button></section>
      <div id="project-outcome" class="operation-outcome" role="status" aria-live="polite" tabindex="-1" hidden></div>
      <div class="operations-status"><button type="button" data-project-view="local"><span>Local Companion</span><strong>${escapeHtml(companionReady ? 'Ready to open' : companion.status)}</strong></button><button type="button" data-project-view="recovery"><span>Data safety</span><strong>${escapeHtml(backupStatus)}</strong></button><button type="button" data-project-view="publishing"><span>Publishing</span><strong>${escapeHtml(publishStatus)}</strong></button><button type="button" data-project-view="appearance"><span>Appearance</span><strong>Manager and campaign scopes</strong></button></div>
      ${projectFailureCard(failedJob)}
      <nav class="operations-tabs" role="tablist" aria-label="Setup and publishing areas"><button id="project-tab-local" type="button" role="tab" data-project-view="local" aria-controls="project-panel-local">Preview</button><button id="project-tab-recovery" type="button" role="tab" data-project-view="recovery" aria-controls="project-panel-recovery">Recovery</button><button id="project-tab-publishing" type="button" role="tab" data-project-view="publishing" aria-controls="project-panel-publishing">Publishing</button><button id="project-tab-appearance" type="button" role="tab" data-project-view="appearance" aria-controls="project-panel-appearance">Appearance</button></nav>
      <div id="project-panel-local" class="operations-panel" role="tabpanel" aria-labelledby="project-tab-local" data-project-view-panel="local" tabindex="0">
        <ol class="workflow-strip" aria-label="Local preview workflow"><li><strong>1 · Prepare</strong><span>Installs replaceable dependencies only.</span></li><li><strong>2 · Preview</strong><span>Starts a private site on this computer.</span></li><li><strong>3 · Validate</strong><span>Checks the production build without publishing.</span></li></ol>
        <div class="operations-grid"><section class="project-panel"><span class="eyebrow">Preparation</span><h2>Prepare the project</h2><p>${state.project.dependenciesReady ? 'Dependencies are installed. You can preview or validate your Companion.' : 'On first use, install everything the project needs. An internet connection is required.'}</p><div class="action-row"><button class="primary-button" data-project-action="install" ${install?.status === 'running' ? 'disabled' : ''}>${state.project.dependenciesReady ? 'Reinstall dependencies' : 'Prepare automatically'}</button><span class="job-status ${install?.status || ''}">${install ? escapeHtml(install.status) : state.project.dependenciesReady ? 'Ready' : 'Not prepared'}</span></div></section>
        <section class="project-panel"><span class="eyebrow">Private preview</span><h2>Open your Companion</h2><p>Launch the local site with the campaign data you just entered. Nothing is published.</p><div class="action-row">${companion.action === 'open' ? `<button class="primary-button" data-action="open-local-companion">Open now</button>${companion.canStop ? '<button class="secondary-button" data-action="stop-companion">Stop</button>' : ''}` : `<button class="primary-button" data-project-action="preview" ${['prepare', 'wait'].includes(companion.action) ? 'disabled' : ''}>${escapeHtml(companion.label)}</button>`}<span class="job-status ${escapeHtml(companion.action)}">${escapeHtml(companion.status)}</span></div></section>
        <section class="project-panel"><span class="eyebrow">Validation</span><h2>Check before publishing</h2><p>The production build catches invalid data or components while the published site remains unchanged.</p><div class="action-row"><button class="secondary-button" data-project-action="build" ${!state.project.dependenciesReady || build?.status === 'running' ? 'disabled' : ''}>Check and build site</button><span class="job-status ${build?.status || ''}">${build ? escapeHtml(build.status) : 'Not run'}</span></div></section></div>
        ${activeLog && activeLog !== ftpJob ? projectJobLog(activeLog) : ''}
      </div>
      <div id="project-panel-recovery" class="operations-panel" role="tabpanel" aria-labelledby="project-tab-recovery" data-project-view-panel="recovery" tabindex="0">
      <section class="project-panel storage-panel">
        ${state.managed ? '<p>' + escapeHtml(accessText('bulk')) + '</p>' : ''}<div class="storage-panel__heading"><div><span class="eyebrow">Your data · ${escapeHtml(storage.mode ?? 'legacy')}</span><h2>Storage & recovery</h2><p>Protected table memories stay separate from replaceable app and runtime files.</p></div><div class="action-row"><button class="primary-button" type="button" data-storage-action="backup" ${state.managed ? 'disabled' : ''}>Back up now</button><button class="secondary-button" type="button" data-storage-action="export" ${state.managed ? 'disabled' : ''}>Export all campaigns</button></div></div>
        <div class="storage-health storage-health--${escapeHtml(storageHealth.status ?? 'attention')}" role="status"><div><strong>${escapeHtml(healthStatus)}</strong><span>${escapeHtml(backupStatus)}</span></div><button class="secondary-button storage-button" type="button" data-storage-action="diagnostics">Run checks</button></div>
        <div class="storage-runtime"><strong>Active Node.js</strong><code>${escapeHtml(storage.node?.version ?? '')} · ${escapeHtml(storage.node?.source ?? '')} · ${escapeHtml(storage.node?.executable ?? '')}</code></div>
        <dl class="storage-list">${storageLocations.map(([key, label, meaning]) => `<div><dt><strong>${label}</strong><span>${meaning}</span></dt><dd><code title="${escapeHtml(storage[key] ?? '')}">${escapeHtml(storage[key] ?? 'Not available')}</code><span class="storage-row__actions"><button class="secondary-button storage-button" type="button" data-storage-action="copy" data-storage-key="${key}">Copy path</button><button class="secondary-button storage-button" type="button" data-storage-action="open" data-storage-key="${key}">Open folder</button></span></dd></div>`).join('')}</dl>
        <small>Paths never contain or reveal saved API keys, Discord tokens or publishing passwords.</small>
      </section>
      <section class="project-panel recovery-guide"><span class="eyebrow">Recovery order</span><h2>If an operation fails</h2><ol><li>Read the visible result and keep this page open.</li><li>Download or create a backup before changing storage.</li><li>Retry only the failed operation; saved campaigns and the published site stay untouched.</li></ol></section></div>
      <div id="project-panel-publishing" class="operations-panel" role="tabpanel" aria-labelledby="project-tab-publishing" data-project-view-panel="publishing" tabindex="0">
        <section class="project-panel"><span class="eyebrow">Publication boundary</span><h2>Choose how the archive reaches the realm</h2><p>GitHub Pages remains available through the included workflow. Direct hosting always builds and validates locally before upload.</p><a class="secondary-button" href="https://github.com/mtamagno/questkeeper-rpg-campaign-manager#publish" target="_blank" rel="noreferrer">Open the publishing guide</a></section>
        <p>${escapeHtml(accessText(state.managed ? 'ftp' : 'ownerOnly'))}</p><form id="publishing-form" class="project-panel publishing-panel"><span class="eyebrow">Direct hosting · FTP / FTPS</span><h2>Publish from Campaign Manager</h2><div class="publishing-grid"><label class="field"><span>Protocol</span><select name="protocol"><option value="ftps" ${publishing.protocol !== 'ftp' ? 'selected' : ''}>FTPS · encrypted (recommended)</option><option value="ftp" ${publishing.protocol === 'ftp' ? 'selected' : ''}>FTP · unencrypted</option></select></label><label class="field"><span>Host</span><input name="host" value="${escapeHtml(publishing.host)}" placeholder="ftp.example.com" /></label><label class="field"><span>Port</span><input name="port" type="number" min="1" value="${publishing.port || 21}" /></label><label class="field"><span>Remote folder</span><input name="remotePath" value="${escapeHtml(publishing.remotePath || '/')}" placeholder="/public_html/questkeeper" /></label><label class="field"><span>Username</span><input name="username" autocomplete="username" value="${escapeHtml(publishing.username)}" /></label><label class="field"><span>Password</span><input name="password" type="password" autocomplete="new-password" placeholder="${publishing.passwordConfigured ? 'Saved locally · leave blank to keep it' : 'Hosting password'}" /></label></div><label class="consent-check"><input name="insecureConsent" type="checkbox" /> I understand that plain FTP sends credentials and files without encryption. This is required only when FTP is selected instead of FTPS.</label><div class="action-row"><button class="secondary-button" type="button" data-publish-action="save">Save destination</button><button class="secondary-button" type="button" data-publish-action="test">Test connection</button><button class="primary-button" type="button" data-publish-action="publish" ${state.managed || !state.project.dependenciesReady || ftpJob?.status === 'running' ? 'disabled' : ''}>Build & publish now</button><span class="job-status ${ftpJob?.status || ''}">${ftpJob ? escapeHtml(ftpJob.status) : publishing.host ? 'Configured' : 'Not configured'}</span></div><small>Credentials stay in the Git-ignored <code>.campaign-manager/</code> folder and are never returned to the browser.</small></form>
        ${ftpJob ? projectJobLog(ftpJob) : ''}
      </div>
      <div id="project-panel-appearance" class="operations-panel" role="tabpanel" aria-labelledby="project-tab-appearance" data-project-view-panel="appearance" tabindex="0"><div class="operations-grid">
        <section class="project-panel"><span class="eyebrow">This browser</span><h2>Manager appearance</h2><p>Theme and contrast affect only this authoring app on this device.</p><button class="secondary-button" type="button" data-action="open-manager-settings">Open Manager settings</button></section>
        <section class="project-panel"><span class="eyebrow">Selected campaign</span><h2>Companion palette</h2><p>Campaign appearance travels with its published Companion and is checked for readable contrast.</p><button class="secondary-button" type="button" data-action="edit-campaign-appearance" ${state.campaign && !state.campaign.readOnly ? '' : 'disabled'}>Edit campaign appearance</button></section>
        <section class="project-panel"><span class="eyebrow">Authoring preferences</span><h2>Advanced controls</h2><p>Keep technical identifiers hidden during normal authoring, or reveal them when you need to integrate or troubleshoot campaign data.</p><label class="consent-check"><input type="checkbox" data-advanced-mode ${state.advancedMode ? 'checked' : ''} /> Show advanced identity controls in entity forms</label></section>
      </div></div>
    </div>`;
  const credentialNote = content.querySelector('.publishing-panel > small');
  if (credentialNote)
    credentialNote.textContent =
      'Credentials stay in the protected local configuration folder and are never returned to the browser.';
  selectProjectView(state.projectView);
}

function publishingPayload(form) {
  return {
    protocol: form.get('protocol'),
    host: form.get('host'),
    port: Number(form.get('port')),
    remotePath: form.get('remotePath'),
    username: form.get('username'),
    password: form.get('password'),
  };
}

async function runPublishingAction(action) {
  const formElement = document.querySelector('#publishing-form');
  const form = new FormData(formElement);
  await api('/api/publishing/setup', {
    method: 'PUT',
    body: JSON.stringify(publishingPayload(form)),
  });
  if (action === 'save') {
    await loadState();
    state.projectMode = true;
    renderProject();
    toast('Publishing destination saved locally.');
    return;
  }
  const body = JSON.stringify({ insecureConsent: form.get('insecureConsent') === 'on' });
  if (action === 'test') {
    const result = await api('/api/publishing/test', { method: 'POST', body });
    toast(result.message);
    return;
  }
  await api('/api/publishing/publish', { method: 'POST', body });
  toast('Production build and upload started.');
  void refreshJobs();
}

function renderScribe() {
  document.querySelector('#page-title').textContent = 'Discord Session Scribe';
  const transcriber = state.project.transcriber ?? {};
  const job = state.project.jobs.transcriber;
  const isRunning = job?.status === 'running' || job?.status === 'stopping';
  const status = isRunning
    ? job.status === 'stopping'
      ? 'Stopping'
      : 'Listening for Discord commands'
    : job?.status === 'failed'
      ? 'Needs attention'
      : transcriber.configured
        ? 'Ready to launch'
        : 'Configuration needed';
  content.innerHTML = `
    <div class="scribe-stack">
      <section class="scribe-hero">
        <div class="scribe-hero__sigil" aria-hidden="true">✎</div>
        <div><span class="eyebrow">Optional session helper</span><h2>Let the table play. Let the scribe remember.</h2><p>If your group plays on Discord, the local bot can turn each speaker's voice into timestamped notes. Prefer pen and paper? That works just as well—type the recap into the session editor afterward.</p></div>
      </section>
      <div class="choice-grid">
        <section class="project-panel"><span class="eyebrow">Discord table</span><h3>Use the local Scribe</h3><p>The bot joins only after someone runs <code>/trascrivi</code>. It labels speakers, keeps temporary audio in memory and writes Markdown notes on this computer.</p><div class="action-row"><button class="primary-button" data-scribe-action="${isRunning ? 'stop' : 'start'}" ${!isRunning && !transcriber.configured ? 'disabled' : ''}>${isRunning ? 'Stop Discord Scribe' : transcriber.environmentReady ? 'Start Discord Scribe' : 'Prepare & start Scribe'}</button><span class="job-status ${escapeHtml(job?.status ?? '')}">${escapeHtml(status)}</span></div></section>
        <section class="project-panel"><span class="eyebrow">Around a physical table</span><h3>Bring your own notes</h3><p>Write by hand, use your favorite notes app or appoint a heroic volunteer. After the session, add the summary and key events from the <strong>Sessions</strong> tab.</p><button class="secondary-button" data-action="show-sessions" ${state.campaign && !state.campaign.readOnly ? '' : 'disabled'}>Open session archive</button></section>
      </div>
      <section class="project-panel scribe-steps"><span class="eyebrow">First-time ritual</span><h3>Four steps, zero cloud transcription</h3><ol><li>Copy <code>discord-transcriber/.env.example</code> to <code>.env</code> and add your Discord bot token.</li><li>Return here and choose <strong>Prepare & start Scribe</strong>.</li><li>In Discord, join voice and run <code>/trascrivi</code>.</li><li>Run <code>/ferma</code> when the session ends. Notes appear in <code>${escapeHtml(transcriber.transcriptDirectory ?? 'discord-transcriber/transcripts/')}</code>.</li></ol><a class="secondary-button" href="https://github.com/mtamagno/questkeeper-rpg-campaign-manager/blob/main/discord-transcriber/README.md" target="_blank" rel="noreferrer">Open the complete setup guide</a></section>
      ${job?.logs ? `<pre class="job-log">${escapeHtml(job.logs)}</pre>` : ''}
    </div>`;
}

async function refreshJobs() {
  const result = await api('/api/jobs');
  state.project = result;
  renderCompanionAction();
  if (state.projectMode) renderProject();
  if (state.scribeMode) renderScribe();
  if (state.aiMode) renderAiSetup();
  if (Object.values(result.jobs).some((job) => ['running', 'stopping'].includes(job.status))) {
    setTimeout(() => refreshJobs().catch((error) => toast(error.message, true)), 1200);
  } else await loadState();
}

async function runProjectAction(kind, view = 'project') {
  await api(`/api/actions/${kind}`, { method: 'POST', body: '{}' });
  if (kind === 'preview') {
    state.project.companion = {
      action: 'wait',
      label: 'Starting…',
      status: 'Waiting for the Companion to become ready…',
      url: 'http://127.0.0.1:4200',
    };
  }
  state.libraryMode = false;
  state.projectMode = view === 'project';
  state.scribeMode = view === 'scribe';
  state.aiMode = false;
  state.compendiumMode = false;
  renderSidebar();
  void refreshJobs();
}

async function exportCampaign(campaignId) {
  const bundle = await api(`/api/campaigns/${encodeURIComponent(campaignId)}/export`);
  const link = document.createElement('a');
  link.href = URL.createObjectURL(
    new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' }),
  );
  link.download = `${campaignId}-backup.json`;
  link.click();
  URL.revokeObjectURL(link.href);
}

async function exportCurrent() {
  await exportCampaign(state.selectedId);
}

async function runStorageAction(action, key) {
  const storage = state.project.storage ?? {};
  if (action === 'copy') {
    const value = storage[key];
    if (!value) throw new Error('Storage path is not available.');
    await navigator.clipboard.writeText(value);
    toast('Path copied.');
    return;
  }
  if (action === 'open') {
    await api('/api/storage/open', {
      method: 'POST',
      body: JSON.stringify({ target: key }),
    });
    toast('Folder opened.');
    return;
  }
  if (action === 'backup') {
    const result = await api('/api/storage/backup', { method: 'POST', body: '{}' });
    state.project.storage.health = await api('/api/storage/diagnostics');
    renderProject();
    showProjectOutcome('Backup completed', `Full recovery copy created in ${result.destination}`);
    return;
  }
  if (action === 'diagnostics') {
    state.project.storage.health = await api('/api/storage/diagnostics');
    renderProject();
    const ready = state.project.storage.health.status === 'ready';
    showProjectOutcome(
      ready ? 'Storage checks passed' : 'Storage needs attention',
      ready
        ? 'Campaigns, configuration and backup locations are available.'
        : 'Review the unavailable location below before migrating or publishing.',
      !ready,
    );
    return;
  }
  if (action === 'export') {
    const bundle = await api('/api/storage/export');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(
      new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' }),
    );
    link.download = `questkeeper-all-campaigns-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(link.href);
    toast('All campaign bundles exported. Use Back up now to include original media.');
  }
}

async function importFile(file) {
  const bundle = JSON.parse(await file.text());
  const campaign = await api('/api/import', { method: 'POST', body: JSON.stringify(bundle) });
  await loadState();
  await selectCampaign(campaign.manifestEntry.id);
  toast('Backup imported successfully.');
}

campaignList.addEventListener('click', (event) => {
  const button = event.target.closest('[data-campaign]');
  if (button) selectCampaign(button.dataset.campaign).catch((error) => toast(error.message, true));
});
document.querySelector('#campaign-search').addEventListener('input', () => {
  renderSidebar();
  if (state.libraryMode) renderLibrary();
});
document.querySelector('#new-campaign').addEventListener('click', () => openCampaignEditor(false));
document.querySelector('#show-library').addEventListener('click', showLibrary);
mobileMenu.addEventListener('click', () =>
  setMenuOpen(!document.body.classList.contains('menu-open')),
);
document.querySelector('#menu-backdrop').addEventListener('click', () => setMenuOpen(false));
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && document.body.classList.contains('menu-open')) setMenuOpen(false);
});
document.querySelector('#show-project').addEventListener('click', () => {
  state.libraryMode = false;
  state.projectMode = true;
  state.scribeMode = false;
  state.aiMode = false;
  state.compendiumMode = false;
  setMenuOpen(false);
  renderSidebar();
  render();
});
document.querySelector('#show-scribe').addEventListener('click', () => {
  state.libraryMode = false;
  state.scribeMode = true;
  state.projectMode = false;
  state.aiMode = false;
  state.compendiumMode = false;
  setMenuOpen(false);
  renderSidebar();
  render();
});
document.querySelector('#show-ai-setup').addEventListener('click', () => {
  state.libraryMode = false;
  state.aiMode = true;
  state.aiConfigureExpanded = state.project.ai?.config?.setupState !== 'unseen';
  state.scribeMode = false;
  state.projectMode = false;
  state.compendiumMode = false;
  setMenuOpen(false);
  renderSidebar();
  render();
});
document
  .querySelector('#import-campaign')
  .addEventListener('click', () => document.querySelector('#import-file').click());
document.querySelector('#import-file').addEventListener('change', (event) => {
  const [file] = event.target.files;
  if (file) importFile(file).catch((error) => toast(error.message, true));
  event.target.value = '';
});
document.querySelector('#show-compendia').addEventListener('click', () => {
  showCompendia().catch((error) => toast(error.message, true));
});
document.querySelector('#compendium-import-file').addEventListener('change', (event) => {
  const [file] = event.target.files;
  if (file) previewCompendiumFile(file).catch((error) => toast(error.message, true));
  event.target.value = '';
});
document.querySelector('#open-companion').addEventListener('click', (event) => {
  const action = event.currentTarget.dataset.companionAction;
  if (action === 'prepare') {
    state.projectMode = true;
    state.compendiumMode = false;
    render();
    toast('Prepare the project first.');
    return;
  }
  if (action === 'open') {
    openLocalCompanion().catch((error) => toast(error.message, true));
    return;
  }
  if (action === 'wait') {
    state.projectMode = true;
    state.compendiumMode = false;
    render();
    return;
  }
  runProjectAction('preview').catch((error) => toast(error.message, true));
});
document.querySelector('#quit-manager').addEventListener('click', () => serviceDialog.showModal());
document
  .querySelector('#stop-companion')
  .addEventListener('click', () => stopCompanion().catch((error) => toast(error.message, true)));
document
  .querySelector('#service-dialog-close')
  .addEventListener('click', () => serviceDialog.close());
document
  .querySelector('#service-stop-companion')
  .addEventListener('click', () => stopCompanion().catch((error) => toast(error.message, true)));
document
  .querySelector('#service-quit-manager')
  .addEventListener('click', () =>
    quitManager('manager').catch((error) => toast(error.message, true)),
  );
document
  .querySelector('#service-stop-all')
  .addEventListener('click', () => quitManager('all').catch((error) => toast(error.message, true)));

content.addEventListener('click', async (event) => {
  const example = event.target.closest('[data-example]');
  if (example) return applyStarter(example);
  const projectView = event.target.closest('[data-project-view]');
  if (projectView) {
    selectProjectView(projectView.dataset.projectView, {
      focus: projectView.getAttribute('role') === 'tab',
    });
    return;
  }
  const retryProjectJob = event.target.closest('[data-retry-project-job]');
  if (retryProjectJob) {
    runProjectAction(retryProjectJob.dataset.retryProjectJob).catch((error) => {
      showProjectOutcome('Operation could not restart', error.message, true);
      toast(error.message, true);
    });
    return;
  }
  const compendiumAction = event.target.closest('[data-compendium-action]');
  if (compendiumAction) {
    try {
      const action = compendiumAction.dataset.compendiumAction;
      if (action === 'new') openCompendiumEditor();
      if (action === 'choose-import') document.querySelector('#compendium-import-file').click();
      if (action === 'cancel-import') {
        state.compendiumImport = null;
        renderCompendia();
      }
      if (action === 'confirm-import') {
        const overwriteConfirmed =
          content.querySelector('[data-compendium-overwrite]')?.checked === true;
        if (state.compendiumImport.preview.overwriteRequired && !overwriteConfirmed) {
          toast('Confirm the reviewed namespace replacement first.', true);
          return;
        }
        await api('/api/compendia/import', {
          method: 'POST',
          body: JSON.stringify({
            package: state.compendiumImport.package,
            overwriteConfirmed,
          }),
        });
        state.compendiumImport = null;
        await loadCompendia();
        renderCompendia();
        toast('Reviewed compendium package imported.');
      }
      if (action === 'edit') {
        const result = await api(
          `/api/compendia/${encodeURIComponent(compendiumAction.dataset.namespace)}`,
        );
        openCompendiumEditor(result.package);
      }
      if (action === 'export') {
        const isPrivate = compendiumAction.dataset.private === 'true';
        if (
          isPrivate &&
          !confirm(
            'This export contains private user-owned compendium material. Share it only when you have permission. Continue?',
          )
        ) {
          return;
        }
        const namespace = compendiumAction.dataset.namespace;
        const bundle = await api(
          `/api/compendia/${encodeURIComponent(namespace)}?export=true&includePrivate=${isPrivate}`,
        );
        downloadJson(
          bundle,
          `questkeeper-compendium-${namespace}-${bundle.package.manifest.version}.json`,
        );
        toast('Compendium package exported with its provenance and permission metadata.');
      }
    } catch (error) {
      toast(error.message, true);
    }
    return;
  }
  const libraryAction = event.target.closest('[data-library-action]');
  if (libraryAction) {
    try {
      const { id } = libraryAction.dataset;
      if (libraryAction.dataset.libraryAction === 'open') await selectCampaign(id);
      if (libraryAction.dataset.libraryAction === 'edit') {
        await editCampaignFromLibrary(id);
      }
      if (libraryAction.dataset.libraryAction === 'backup') {
        await exportCampaign(id);
        toast('Campaign backup downloaded.');
      }
    } catch (error) {
      toast(error.message, true);
    }
    return;
  }
  const onboarding = event.target.closest('[data-ai-onboarding]');
  if (onboarding) {
    chooseAiSetupPath(onboarding.dataset.aiOnboarding).catch((error) => toast(error.message, true));
    return;
  }
  const aiSave = event.target.closest('[data-ai-save]');
  if (aiSave) {
    saveAiSetup(aiSave.dataset.aiSave).catch((error) => toast(error.message, true));
    return;
  }
  const aiAction = event.target.closest('[data-ai-action]');
  if (aiAction) {
    runAiSetupAction(aiAction.dataset.aiAction, aiAction.dataset.provider).catch((error) =>
      toast(error.message, true),
    );
    return;
  }
  const tab = event.target.closest('[data-tab]');
  if (tab) {
    state.tab = tab.dataset.tab;
    if (state.tab === 'translations' && !state.entityTranslations) {
      state.entityTranslations = await api(
        `/api/campaigns/${encodeURIComponent(state.selectedId)}/translations/draft`,
      );
    }
    renderCampaign();
    return;
  }
  const translationAction = event.target.closest('[data-translation-action]');
  if (translationAction) {
    try {
      await runEntityTranslationAction(translationAction.dataset.translationAction);
    } catch (error) {
      toast(error.message, true);
    }
    return;
  }
  const action = event.target.closest('[data-action]');
  if (action) {
    try {
      if (action.dataset.action === 'new-campaign') openCampaignEditor(false);
      if (action.dataset.action === 'import') document.querySelector('#import-file').click();
      if (action.dataset.action === 'edit-campaign') openCampaignEditor(true);
      if (action.dataset.action === 'edit-campaign-appearance') openCampaignEditor(true);
      if (action.dataset.action === 'open-manager-settings') {
        syncManagerThemeUi();
        managerSettingsDialog.showModal();
      }
      if (action.dataset.action === 'open-service-controls') serviceDialog.showModal();
      if (action.dataset.action === 'export') await exportCurrent();
      if (action.dataset.action === 'delete-campaign') {
        const confirmation = prompt(`To delete this campaign, type exactly: ${state.selectedId}`);
        if (confirmation === null) return;
        await api(`/api/campaigns/${encodeURIComponent(state.selectedId)}`, {
          method: 'DELETE',
          body: JSON.stringify({ confirmation }),
        });
        state.selectedId = null;
        state.campaign = null;
        await loadState();
        showLibrary();
        toast('Campaign moved to the local recycle bin.');
      }
      if (action.dataset.action === 'show-sessions') {
        if (!state.campaign) {
          toast('Create or select a campaign first.', true);
          return;
        }
        state.scribeMode = false;
        state.projectMode = false;
        state.tab = 'sessions';
        renderCampaign();
      }
      if (action.dataset.action === 'show-characters') {
        state.tab = 'characters';
        renderCampaign();
      }
      if (action.dataset.action === 'set-my-character') {
        setMyCharacter(action.dataset.id);
        toast(
          selectedMyCharacter()
            ? 'My character saved on this device.'
            : 'My character shortcut cleared.',
        );
      }
      if (action.dataset.action === 'open-my-character') {
        const companion = state.project.companion;
        if (companion?.action !== 'open') {
          toast('Start the Companion first.', true);
        } else {
          await openLocalCompanion();
        }
      }
      if (action.dataset.action === 'open-local-companion') await openLocalCompanion();
      if (action.dataset.action === 'stop-companion') await stopCompanion();
      if (action.dataset.action === 'add-relationship') {
        openRelationshipEditor(action.dataset.kind);
      }
      if (action.dataset.action === 'edit-relationship') {
        openRelationshipEditor(action.dataset.kind, Number(action.dataset.index));
      }
      if (
        action.dataset.action === 'delete-relationship' &&
        confirm('Remove this relationship? The rest of the relationship history is unchanged.')
      ) {
        const property =
          action.dataset.kind === 'party' ? 'partyRelationships' : 'npcRelationships';
        const entries = [...(state.campaign?.[property] ?? [])];
        entries.splice(Number(action.dataset.index), 1);
        await api(
          `/api/campaigns/${encodeURIComponent(state.selectedId)}/relationships/${action.dataset.kind}`,
          { method: 'PUT', body: JSON.stringify(entries) },
        );
        state.campaign = await api(`/api/campaigns/${encodeURIComponent(state.selectedId)}`);
        render();
        toast('Relationship removed.');
      }
      if (action.dataset.action === 'add-entity') openEntityEditor(action.dataset.type);
      if (action.dataset.action === 'export-owner-quests') {
        const owner = action.closest('details').querySelector('[name="questCopyOwner"]').value;
        const copy = await api(
          '/api/campaigns/' +
            encodeURIComponent(state.selectedId) +
            '/quests/owner-copy?character=' +
            encodeURIComponent(owner),
        );
        downloadJson(copy, 'questkeeper-private-quests-' + owner + '.json');
      }
      if (action.dataset.action === 'duplicate-quest') {
        const original = state.campaign.quests.find((item) => item.id === action.dataset.id);
        if (!original) return;
        const { id, reviewEvidenceIds, ...draft } = structuredClone(original);
        draft.updates = draft.updates
          .sort(
            (left, right) =>
              left.recordedAt.localeCompare(right.recordedAt) || left.id.localeCompare(right.id),
          )
          .map((update, index) => ({ ...update, id: newQuestUpdateId(index) }));
        openEntityEditor('quests', draft, { duplicate: id });
      }
      if (action.dataset.action === 'edit-entity')
        openEntityEditor(
          action.dataset.type,
          state.campaign[action.dataset.type].find((item) => item.id === action.dataset.id),
        );
      if (
        action.dataset.action === 'delete-entity' &&
        confirm('Remove this entry? It will be moved to the local recycle bin when possible.')
      ) {
        await api(
          `/api/campaigns/${encodeURIComponent(state.selectedId)}/${action.dataset.type}/${encodeURIComponent(action.dataset.id)}`,
          { method: 'DELETE', body: '{}' },
        );
        state.campaign = await api(`/api/campaigns/${encodeURIComponent(state.selectedId)}`);
        render();
        toast('Entry removed.');
      }
    } catch (error) {
      toast(error.message, true);
    }
  }
  const projectAction = event.target.closest('[data-project-action]');
  if (projectAction)
    runProjectAction(projectAction.dataset.projectAction).catch((error) => {
      showProjectOutcome('Operation could not start', error.message, true);
      toast(error.message, true);
    });
  const storageAction = event.target.closest('[data-storage-action]');
  if (storageAction)
    runStorageAction(storageAction.dataset.storageAction, storageAction.dataset.storageKey).catch(
      (error) => {
        showProjectOutcome('Recovery action failed', error.message, true);
        toast(error.message, true);
      },
    );
  const publishAction = event.target.closest('[data-publish-action]');
  if (publishAction)
    runPublishingAction(publishAction.dataset.publishAction).catch((error) => {
      showProjectOutcome('Publishing action failed', error.message, true);
      toast(error.message, true);
    });
  const scribeAction = event.target.closest('[data-scribe-action]');
  if (scribeAction) {
    const kind = scribeAction.dataset.scribeAction === 'stop' ? 'transcriber-stop' : 'transcriber';
    runProjectAction(kind, 'scribe').catch((error) => toast(error.message, true));
  }
});

content.addEventListener('change', (event) => {
  if (event.target.matches('[data-translation-review-target]')) {
    state.entityTranslationTarget = event.target.value;
    renderCampaign();
    return;
  }
  if (event.target.matches('[data-advanced-mode]')) {
    state.advancedMode = event.target.checked;
    localStorage.setItem('questkeeper-manager-advanced', String(state.advancedMode));
    toast(state.advancedMode ? 'Advanced controls enabled.' : 'Advanced controls hidden.');
  }
});

content.addEventListener('keydown', (event) => {
  const tab = event.target.closest('.operations-tabs [role="tab"]');
  if (!tab || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
  const tabs = [...content.querySelectorAll('.operations-tabs [role="tab"]')];
  let index = tabs.indexOf(tab);
  if (event.key === 'Home') index = 0;
  if (event.key === 'End') index = tabs.length - 1;
  if (event.key === 'ArrowLeft') index = (index - 1 + tabs.length) % tabs.length;
  if (event.key === 'ArrowRight') index = (index + 1) % tabs.length;
  event.preventDefault();
  selectProjectView(tabs[index].dataset.projectView, { focus: true });
});

let compendiumSearchTimer;
content.addEventListener('input', (event) => {
  if (!event.target.matches('[data-compendium-search]')) return;
  state.compendiumSearch = event.target.value;
  clearTimeout(compendiumSearchTimer);
  compendiumSearchTimer = setTimeout(() => {
    loadCompendia()
      .then(renderCompendia)
      .catch((error) => toast(error.message, true));
  }, 180);
});

content.addEventListener('submit', (event) => {
  if (event.target.id !== 'ai-setup-form') return;
  event.preventDefault();
  saveAiSetup('complete').catch((error) => toast(error.message, true));
});

fields.addEventListener('click', (event) => {
  const example = event.target.closest('[data-example]');
  if (example) return applyStarter(example);
  if (event.target.closest('[data-mood-phase-add]')) {
    const list = fields.querySelector('[data-mood-phase-list]');
    const index = list?.querySelectorAll('[data-mood-phase]').length ?? 0;
    list?.insertAdjacentHTML('beforeend', moodPhaseCard({}, index));
    window.managerI18n?.translateTree?.(list?.lastElementChild);
    list?.lastElementChild?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }
  const removeMoodPhase = event.target.closest('[data-mood-phase-remove]');
  if (removeMoodPhase) {
    removeMoodPhase.closest('[data-mood-phase]')?.remove();
    return;
  }
  const duplicatePalette = event.target.closest('[data-palette-duplicate]');
  if (duplicatePalette) {
    const base = duplicatePalette.dataset.paletteDuplicate;
    const preset = PALETTE_PRESETS[base];
    fields.querySelector('[name="palette"][value="custom"]').checked = true;
    fields.querySelector('[name="customPaletteBase"]').value = base;
    for (const [role, color] of Object.entries(preset)) {
      fields.querySelector(`[name="paletteRole__${role}"]`).value = color;
    }
    refreshPaletteStudio();
    return;
  }
  const resetPaletteRole = event.target.closest('[data-palette-reset]');
  if (resetPaletteRole) {
    const role = resetPaletteRole.dataset.paletteReset;
    const base = fields.querySelector('[name="customPaletteBase"]')?.value || 'heroic';
    fields.querySelector(`[name="paletteRole__${role}"]`).value = PALETTE_PRESETS[base][role];
    refreshPaletteStudio();
    return;
  }
  if (event.target.closest('[data-palette-export]')) {
    downloadJson(paletteDraftFromFields(), 'questkeeper-companion-palette.json');
    toast('Custom Companion palette exported.');
    return;
  }
  if (event.target.closest('[data-palette-import]')) {
    fields.querySelector('[data-palette-import-file]')?.click();
    return;
  }
  const addCompendiumEntry = event.target.closest('[data-compendium-add-entry]');
  if (addCompendiumEntry) {
    const list = fields.querySelector('[data-compendium-entries]');
    const index = list.querySelectorAll('[data-compendium-entry]').length;
    const locale =
      fields.querySelector('[name="compendiumLocales"]').value.split(',')[0]?.trim() || 'en';
    list.insertAdjacentHTML('beforeend', compendiumEntryCard({}, index, locale));
    window.managerI18n?.translateTree?.(list.lastElementChild);
    list.lastElementChild?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }
  const removeCompendiumEntry = event.target.closest('[data-compendium-remove-entry]');
  if (removeCompendiumEntry) {
    removeCompendiumEntry.closest('[data-compendium-entry]')?.remove();
    return;
  }
  const addStoryHighlight = event.target.closest('[data-story-add]');
  if (addStoryHighlight) {
    const kind = addStoryHighlight.dataset.storyAdd;
    const list = fields.querySelector(`[data-story-list="${kind}"]`);
    const index = list?.querySelectorAll('[data-story-card]').length ?? 0;
    list?.insertAdjacentHTML('beforeend', storyHighlightCard(kind, {}, campaignLanguages(), index));
    window.managerI18n?.translateTree?.(list?.lastElementChild);
    list?.lastElementChild?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }
  const removeStoryHighlight = event.target.closest('[data-story-remove]');
  if (removeStoryHighlight) {
    removeStoryHighlight.closest('[data-story-card]')?.remove();
    return;
  }
  if (event.target.closest('[data-quest-update-add]')) {
    const list = fields.querySelector('[data-quest-updates]');
    const index = Number(list.lastElementChild?.dataset.questUpdateRow ?? -1) + 1;
    list.insertAdjacentHTML('beforeend', questUpdateCard({}, campaignLanguages(), index));
    window.managerI18n?.translateTree?.(list.lastElementChild);
    list.lastElementChild.querySelector('input:not([type="hidden"])')?.focus();
    state.editorDirty = true;
    syncEditorDraftState();
    persistQuestDraft();
    return;
  }
  const removeQuestUpdate = event.target.closest('[data-quest-update-remove]');
  if (removeQuestUpdate) {
    removeQuestUpdate.closest('[data-quest-update-row]').remove();
    fields.querySelector('[data-quest-update-add]')?.focus();
    state.editorDirty = true;
    syncEditorDraftState();
    persistQuestDraft();
    return;
  }
  const addDiaryEntry = event.target.closest('[data-diary-add-entry]');
  if (addDiaryEntry) {
    const list = fields.querySelector('[data-diary-entries]');
    const index = list.querySelectorAll('[data-diary-entry]').length;
    list.insertAdjacentHTML('beforeend', diaryEntryEditor({}, campaignLanguages(), index));
    window.managerI18n?.translateTree?.(list.lastElementChild);
    list.lastElementChild?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }
  const removeDiaryEntry = event.target.closest('[data-diary-remove-entry]');
  if (removeDiaryEntry) {
    removeDiaryEntry.closest('[data-diary-entry]')?.remove();
    return;
  }
  const addKeepsake = event.target.closest('[data-keepsake-add]');
  if (addKeepsake) {
    const list = fields.querySelector('[data-keepsake-list]');
    const index = list.querySelectorAll('[data-keepsake]').length;
    list.insertAdjacentHTML('beforeend', keepsakeEditor({}, campaignLanguages(), index));
    window.managerI18n?.translateTree?.(list.lastElementChild);
    list.lastElementChild?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }
  const removeKeepsake = event.target.closest('[data-keepsake-remove]');
  if (removeKeepsake) {
    removeKeepsake.closest('[data-keepsake]')?.remove();
    return;
  }
  const addNotebookPage = event.target.closest('[data-notebook-add-page]');
  if (addNotebookPage) {
    const list = fields.querySelector('[data-notebook-pages]');
    const index = list.querySelectorAll('[data-notebook-page]').length;
    list.insertAdjacentHTML('beforeend', notebookPageEditor({}, campaignLanguages(), index));
    window.managerI18n?.translateTree?.(list.lastElementChild);
    list.lastElementChild?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }
  const removeNotebookPage = event.target.closest('[data-notebook-remove-page]');
  if (removeNotebookPage) {
    removeNotebookPage.closest('[data-notebook-page]')?.remove();
    return;
  }
  const notebookButton = event.target.closest('[data-ai-notebook]');
  if (notebookButton) {
    processNotebookDraft().catch((error) => toast(error.message, true));
    return;
  }
  const translateCampaign = event.target.closest('[data-translate-campaign]');
  if (translateCampaign) {
    processCampaignTranslation().catch((error) => toast(error.message, true));
    return;
  }
  const applyTranslation = event.target.closest('[data-apply-translation]');
  if (applyTranslation) {
    applyCampaignTranslation(applyTranslation.dataset.applyTranslation);
    return;
  }
  const addLanguage = event.target.closest('[data-language-add]');
  if (addLanguage) {
    addCampaignLanguage(false);
    return;
  }
  const addCustomLanguage = event.target.closest('[data-language-add-custom]');
  if (addCustomLanguage) {
    addCampaignLanguage(true);
    return;
  }
  const removeLanguage = event.target.closest('[data-language-remove]');
  if (removeLanguage) {
    removeCampaignLanguage(removeLanguage.dataset.languageRemove);
    return;
  }
  const moveLanguage = event.target.closest('[data-language-move]');
  if (moveLanguage) {
    moveCampaignLanguage(moveLanguage.dataset.languageCode, moveLanguage.dataset.languageMove);
    return;
  }
  const entityButton = event.target.closest('[data-ai-entity]');
  if (entityButton) {
    processEntityImport(entityButton.dataset.aiEntity).catch((error) => toast(error.message, true));
    return;
  }
  const questAction = event.target.closest('[data-quest-proposal-action]');
  if (questAction) {
    resolveQuestProposal(questAction).catch((error) => toast(error.message, true));
    return;
  }
  const artworkAction = event.target.closest('[data-artwork-decision]');
  if (artworkAction) {
    continueArtwork(artworkAction).catch((error) => toast(error.message, true));
    return;
  }
  const button = event.target.closest('[data-ai-notes]');
  if (!button) return;
  processSessionNotes(button.dataset.aiNotes === 'images').catch((error) =>
    toast(error.message, true),
  );
});

fields.addEventListener('change', async (event) => {
  const input = event.target.closest('[data-legacy-reader]');
  if (!input) return;
  const panel = input.closest('details').querySelector('[data-legacy-preview]');
  const file = input.files[0];
  panel.replaceChildren();
  if (!file) return;
  try {
    if (file.size > 32 * 1024 * 1024) throw Error();
    const pkg = JSON.parse(await file.text());
    if (input.files[0] !== file) return;
    if (pkg.format !== 'character-legacy' || pkg.version !== 1 || !Array.isArray(pkg.records))
      throw Error();
    const cards = pkg.records.map((record) => {
      if (
        ![record.title, record.text, record.credit, record.license].every(
          (s) => typeof s === 'string',
        )
      )
        throw Error();
      const card = document.createElement('article');
      const heading = document.createElement('h4');
      const excerpt = document.createElement('p');
      const credit = document.createElement('small');
      heading.textContent = record.title;
      excerpt.textContent = record.text;
      credit.textContent = record.credit + ' · ' + record.license;
      card.append(heading, excerpt, credit);
      if (
        record.kind === 'portrait' &&
        typeof record.image === 'string' &&
        /^(iVBOR|\/9j\/|UklGR)/.test(record.image)
      ) {
        const image = document.createElement('img');
        image.src =
          'data:image/' +
          (record.image.startsWith('iVBOR')
            ? 'png'
            : record.image.startsWith('/9j/')
              ? 'jpeg'
              : 'webp') +
          ';base64,' +
          record.image;
        image.alt = record.text;
        image.style.maxWidth = '100%';
        card.append(image);
      }
      return card;
    });
    panel.replaceChildren(...cards);
  } catch {
    if (input.files[0] === file) panel.textContent = 'Could not read the character archive.';
  }
});

fields.addEventListener('change', (event) => {
  if (
    event.target.matches(
      '[name="translationSource"], [name="translationTargets"], [name="translationEngine"], [name="translationRegenerate"]',
    )
  ) {
    refreshCampaignTranslationPlan();
    return;
  }
  if (event.target.name === 'palette') {
    refreshPaletteStudio();
    return;
  }
  if (event.target.matches('[name^="paletteRole__"]')) {
    refreshPaletteStudio();
    return;
  }
  if (event.target.matches('[data-palette-import-file]')) {
    const file = event.target.files?.[0];
    if (!file) return;
    file
      .text()
      .then((text) => {
        const palette = JSON.parse(text);
        if (palette?.version !== 1 || !palette.roles) {
          throw new Error('This is not a supported QuestKeeper palette file.');
        }
        const base = ['heroic', 'gothic', 'neutral'].includes(palette.base)
          ? palette.base
          : 'heroic';
        fields.querySelector('[name="palette"][value="custom"]').checked = true;
        fields.querySelector('[name="customPaletteBase"]').value = base;
        fields.querySelector('[name="customPaletteName"]').value = String(
          palette.name || 'Imported palette',
        ).slice(0, 80);
        for (const role of Object.keys(PALETTE_ROLE_LABELS)) {
          const color = String(palette.roles[role] || '').toUpperCase();
          if (!/^#[0-9A-F]{6}$/.test(color)) {
            throw new Error(`Imported ${role} colour is missing or invalid.`);
          }
          fields.querySelector(`[name="paletteRole__${role}"]`).value = color;
        }
        refreshPaletteStudio();
        toast('Palette imported as an editable draft. Review contrast before saving.');
      })
      .catch((error) => showDialogError(error.message));
    return;
  }
  if (event.target.matches('[data-notebook-toggle]')) {
    const body = event.target
      .closest('[data-notebook-editor]')
      ?.querySelector('[data-notebook-body]');
    if (body) body.hidden = !event.target.checked;
    return;
  }
  if (event.target.name === 'defaultLanguage' && event.target.closest('[data-language-picker]')) {
    const languages = normalizeLanguageCodes(
      fields.querySelector('[data-language-picker] [name="languages"]').value,
    );
    refreshCampaignLanguages(languages, event.target.value);
    languagePickerMessage('Default language updated. Required fields changed below.');
    return;
  }
  if (
    event.target.matches(
      '[data-locale-direction], [data-locale-fallback], [name="sourceLanguage"]',
    ) &&
    event.target.closest('[data-language-picker]')
  ) {
    state.editor.localeRegistryDraft = localeRegistryFromPicker();
    languagePickerMessage('Locale registry draft updated.');
    return;
  }
  if (event.target.name === 'gameSystemId') {
    const customEdition = fields.querySelector('[data-custom-edition]');
    if (customEdition) customEdition.hidden = event.target.value !== 'generic';
    return;
  }
  const imageField = event.target.closest('[data-ai-image-field]');
  if (imageField && state.editor?.aiImages) {
    const image = state.editor.aiImages[Number(imageField.dataset.aiImageIndex)];
    if (!image) return;
    image[imageField.dataset.aiImageField] =
      imageField.dataset.aiImageField === 'afterSection'
        ? Number(imageField.value)
        : imageField.value;
    return;
  }
  if (
    event.target.name?.startsWith('loc__prose__') &&
    state.editor?.aiDraft &&
    state.editor.aiLanguage
  ) {
    renderAiReview(state.editor.aiDraft, state.editor.aiLanguage);
  }
});

fields.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter') return;
  if (event.target.matches('[data-language-search]')) {
    event.preventDefault();
    addCampaignLanguage(false);
  } else if (event.target.matches('[data-language-custom]')) {
    event.preventDefault();
    addCampaignLanguage(true);
  }
});

fields.addEventListener('input', (event) => {
  if (event.target.matches('[name^="paletteRole__"]')) refreshPaletteStudio();
  if (event.target.matches('[name^="loc__"]')) refreshCampaignTranslationPlan();
});

editorForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const save = document.querySelector('#dialog-save');
  if (save.disabled) return;
  clearDialogError();
  if (advanceCreation()) return;
  const invalidField = editorForm.querySelector(':invalid');
  if (invalidField) {
    showDialogError(
      translate('Check the highlighted field before saving. Your draft is still here.'),
      invalidField,
    );
    return;
  }
  save.disabled = true;
  save.textContent = 'Saving…';
  const back = document.querySelector('#creation-back');
  back.disabled = true;
  saveEditor()
    .catch((error) => showDialogError(error.message))
    .finally(() => {
      save.disabled = false;
      back.disabled = false;
      save.textContent = fields.querySelector('[data-journey]')
        ? studioText('journeyFinish')
        : translate('Save');
    });
});
editorForm.addEventListener('input', () => {
  state.editorDirty = true;
  persistQuestDraft();
  syncEditorDraftState();
  clearDialogError();
});
document.querySelector('#dialog-close').addEventListener('click', () => {
  closeEditorIfSafe();
});
document.querySelector('#dialog-cancel').addEventListener('click', () => {
  closeEditorIfSafe();
});
dialog.addEventListener('cancel', (event) => {
  event.preventDefault();
  closeEditorIfSafe();
});

document.querySelector('#show-manager-settings').addEventListener('click', () => {
  syncManagerThemeUi();
  managerSettingsDialog.showModal();
});
document.querySelector('#manager-settings-close').addEventListener('click', () => {
  managerSettingsDialog.close();
});
document.querySelector('#manager-settings-done').addEventListener('click', () => {
  managerSettingsDialog.close();
});
document.querySelector('#manager-theme-reset').addEventListener('click', () => {
  setManagerTheme('system');
  toast('Manager appearance now follows this device.');
});
managerSettingsDialog.addEventListener('change', (event) => {
  if (event.target.name !== 'managerTheme') return;
  setManagerTheme(event.target.value);
});
syncManagerThemeUi();

loadState({ allowFirstRunPrompt: true }).catch((error) => {
  content.innerHTML = `<div class="empty">${escapeHtml(error.message)}</div>`;
  toast(error.message, true);
});
