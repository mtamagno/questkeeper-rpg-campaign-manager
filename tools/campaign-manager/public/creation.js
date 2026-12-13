const creationSteps = ['Language', 'Story', 'Style', 'Check'];

function creationJourney(groups) {
  return (
    '<div class="field--wide creation" data-journey><ol>' +
    creationSteps
      .map((step) => '<li>' + escapeHtml(studioText('start' + step)) + '</li>')
      .join('') +
    '</ol>' +
    creationSteps
      .map(
        (step, index) =>
          '<section hidden class="form-grid" data-step="' +
          index +
          '"><h3 tabindex="-1" class="field--wide">' +
          escapeHtml(studioText('start' + step)) +
          '</h3><p class="field--wide">' +
          escapeHtml(studioText('intro' + step)) +
          '</p>' +
          groups[index].join('') +
          '</section>',
      )
      .join('') +
    '</div>'
  );
}

function creationSummary(form) {
  const lang = form.get('defaultLanguage');
  const rows = [
    ['journeyName', form.get('loc__name__' + lang)],
    ['journeyIntro', form.get('loc__description__' + lang)],
    ['startLanguage', normalizeLanguageCodes(form.get('languages')).join(', ')],
    ['journeyDefault', lang],
    ['journeySource', form.get('sourceLanguage')],
    ['journeyDate', form.get('startDate')],
    ['journeyGM', form.get('dungeonMaster')],
    ['journeyParty', form.get('partyName')],
    [
      'journeyRules',
      editorForm.querySelector('[name="gameSystemId"] option:checked')?.textContent ||
        form.get('gameSystemId'),
    ],
    ['journeyPalette', form.get('palette')],
    ['journeyCover', form.get('cover')?.name],
  ];
  return rows
    .filter(([, value]) => value)
    .map(
      ([label, value]) =>
        '<div><dt>' +
        escapeHtml(studioText(label)) +
        '</dt><dd>' +
        escapeHtml(value) +
        '</dd></div>',
    )
    .join('');
}

function showCreationStep(index) {
  const journey = fields.querySelector('[data-journey]');
  const back = document.querySelector('#creation-back');
  const save = document.querySelector('#dialog-save');
  back.hidden = !journey || index === 0;
  if (!journey) {
    save.textContent = translate('Save');
    save.disabled = false;
    return;
  }
  clearDialogError();
  const last = index === creationSteps.length - 1;
  journey.dataset.index = String(index);
  journey
    .querySelectorAll(':scope > ol > li')
    .forEach((item, i) =>
      i === index
        ? item.setAttribute('aria-current', 'step')
        : item.removeAttribute('aria-current'),
    );
  for (const step of journey.querySelectorAll('[data-step]'))
    step.hidden = Number(step.dataset.step) !== index;
  if (last)
    journey.querySelector('[data-summary]').innerHTML = creationSummary(new FormData(editorForm));
  save.textContent = studioText(last ? 'journeyFinish' : 'journeyNext');
  save.disabled = false;
  if (index === 2) refreshPaletteStudio();
  back.textContent = studioText('journeyBack');
  back.onclick = () => {
    if (index > 0) showCreationStep(index - 1);
  };
  fields.scrollTop = 0;
  journey.querySelector('[data-step]:not([hidden]) h3').focus({ preventScroll: true });
}

function advanceCreation() {
  const journey = fields.querySelector('[data-journey]');
  if (!journey) return false;
  const index = Number(journey.dataset.index);
  const last = index === creationSteps.length - 1;
  const step = last ? journey : journey.querySelector('[data-step]:not([hidden])');
  const name = step.querySelector('[name^="loc__name__"][required]');
  const invalid = step.querySelector(':invalid') || (name && !name.value.trim() ? name : null);
  if (invalid) {
    const target = Number(invalid.closest('[data-step]').dataset.step);
    if (index !== target) showCreationStep(target);
    showDialogError(
      translate('Check the highlighted field before saving. Your draft is still here.'),
      invalid,
    );
    return true;
  }
  if (!last) showCreationStep(index + 1);
  return !last;
}

const starterIds = ['bell', 'kite', 'mask'];
// Keep the last choice in this Manager window. Examples are not campaign metadata.
const starterChoices = new Map();

function starterLibrary(creating = false) {
  const choice = creating ? null : starterChoices.get(state.selectedId);
  const button = (type, label) =>
    '<button type="button" class="secondary-button" data-example="' +
    type +
    '">' +
    escapeHtml(studioText(label)) +
    '</button>';
  return (
    '<details class="field--wide project-panel starter-library" ' +
    (choice ? 'open' : '') +
    '><summary>' +
    escapeHtml(studioText('starterPick')) +
    '</summary><p>' +
    escapeHtml(studioText(creating ? 'starterHelp' : 'starterGuide')) +
    '</p>' +
    starterIds
      .map((id) => {
        const copy = (key) => escapeHtml(studioText(id + key));
        return (
          '<details data-starter="' +
          id +
          '" ' +
          (choice === id ? 'open' : '') +
          '><summary>' +
          copy('Name') +
          '</summary><p>' +
          copy('Intro') +
          '</p><p><strong>' +
          copy('Person') +
          ' · ' +
          copy('Role') +
          '</strong> ' +
          copy('Detail') +
          '</p><p><strong>' +
          copy('Place') +
          '</strong> ' +
          copy('Prompt') +
          '</p><div>' +
          (creating
            ? button('campaign', 'starterApply')
            : button('npcs', 'starterNPC') + button('sessions', 'starterScene')) +
          '</div><small role="status"></small></details>'
        );
      })
      .join('') +
    '</details>'
  );
}

function starterFields(id, kind, languages, catalog) {
  if (!starterIds.includes(id)) return {};
  const keys = {
    campaign: { name: 'Name', description: 'Intro' },
    npcs: { description: 'Detail', role: 'Role', location: 'Place' },
    sessions: { title: 'Scene', summary: 'Prompt', location: 'Place' },
  }[kind];
  const entries = {};
  if (kind === 'npcs') entries.name = catalog.en[id + 'Person'];
  for (const lang of languages) {
    const copy = catalog[lang] ?? catalog[lang.split('-')[0]];
    for (const [key, suffix] of Object.entries(keys)) {
      const text = copy?.[id + suffix];
      if (text) entries['loc__' + key + '__' + lang] = text;
    }
  }
  return entries;
}

function applyStarter(button) {
  const target = button.closest('[data-starter]');
  const id = target.dataset.starter;
  const kind = button.dataset.example;
  const creating = kind === 'campaign';
  const languages = creating
    ? normalizeLanguageCodes(editorForm.elements.languages.value)
    : campaignLanguages();
  const example = starterFields(id, kind, languages, state.studioText);
  if (!creating) openEntityEditor(kind);
  let changed = false;
  for (const [name, value] of Object.entries(example)) {
    const input = editorForm.elements.namedItem(name);
    if (!input || input.value.trim()) continue;
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    changed = true;
  }
  if (creating) {
    if (changed) state.editor.starter = id;
    target.querySelector('[role="status"]').textContent = studioText(
      changed ? 'starterDone' : 'starterNoMatch',
    );
  } else {
    if (!changed) toast(studioText('starterNoMatch'));
    fields.querySelector('[name="name"],[name^="loc__title__"]')?.focus();
  }
}
