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
