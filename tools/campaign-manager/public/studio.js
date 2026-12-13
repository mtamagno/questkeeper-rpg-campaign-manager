function studioText(key) {
  const catalog = state.studioText;
  return catalog?.[window.managerI18n?.language]?.[key] ?? catalog?.en?.[key] ?? key;
}
function studioOptions(values, current, label = studioText) {
  return values
    .map(
      (value) =>
        '<option value="' +
        escapeHtml(value) +
        '" ' +
        (value === current ? 'selected' : '') +
        '>' +
        escapeHtml(label(value)) +
        '</option>',
    )
    .join('');
}
function preparationPanel() {
  const t = (k) => escapeHtml(studioText(k));
  const number = Math.max(0, ...state.campaign.sessions.map((s) => s.sessionNumber)) + 1;
  return (
    '<section class="project-panel prep" data-prep><h3>' +
    t('prep') +
    '</h3><p>' +
    t('hint') +
    '</p>' +
    '<div class="prep-grid"><label class="field">' +
    t('next') +
    '<input type="number" min="' +
    number +
    '" required value="' +
    number +
    '" name="upcoming"/></label>' +
    '<label class="field">' +
    t('group') +
    '<select name="audience">' +
    studioOptions(['party', 'gm']) +
    '</select></label>' +
    '<label class="field">' +
    t('language') +
    '<select name="prepLanguage">' +
    studioOptions(campaignLanguages(), state.campaign.manifestEntry.defaultLanguage, languageName) +
    '</select></label></div>' +
    '<button type="button" class="primary-button" data-brief="load">' +
    t('openBrief') +
    '</button><p role="status" data-prep-status></p><div data-prep-content></div></section>'
  );
}
(() => {
  const kinds = ['reminder', 'question', 'scene', 'person', 'warning', 'intention'];
  const states = ['open', 'deferred', 'used', 'dismissed'];
  const t = (k) => escapeHtml(studioText(k));
  window.addEventListener('beforeunload', (event) => {
    if (document.querySelector('[data-prep][data-dirty="true"]')) {
      event.preventDefault();
      event.returnValue = true;
    }
  });
  document.addEventListener(
    'click',
    (e) => {
      const root = document.querySelector('[data-prep][data-dirty="true"]');
      if (
        !root ||
        root.contains(e.target) ||
        !e.target.closest(
          '[data-tab],[data-campaign],#show-library,#show-project,#show-scribe,#show-ai-setup,#show-compendia',
        )
      )
        return;
      if (!confirm(studioText('discard'))) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    },
    true,
  );
  const button = (key) =>
    '<button class="secondary-button" type="button" data-brief="' +
    key +
    '">' +
    t(key) +
    '</button>';
  const label = (title, body) =>
    '<label class="field"><span>' + t(title) + '</span>' + body + '</label>';
  function sourceInfo(s) {
    if (!s) return '<small>' + t('manual') + '</small>';
    return (
      '<details><summary>' +
      t('source') +
      ' · ' +
      escapeHtml(s.title || s.path) +
      '</summary><small>' +
      escapeHtml([s.sessionId, s.path].filter(Boolean).join(' · ')) +
      '</small><blockquote>' +
      escapeHtml(s.quote) +
      '</blockquote></details>'
    );
  }
  function card(n, s) {
    return (
      '<article class="prep-card" data-card="' +
      escapeHtml(n.source) +
      '">' +
      sourceInfo(s) +
      '<div class="prep-grid">' +
      label('kind', '<select name="kind">' + studioOptions(kinds, n.kind) + '</select>') +
      label('status', '<select name="status">' + studioOptions(states, n.status) + '</select>') +
      '</div>' +
      label('note', '<textarea rows="3" maxlength="2000">' + escapeHtml(n.note) + '</textarea>') +
      '<div class="prep-paper"></div></article>'
    );
  }
  function notes(root) {
    return Array.from(root.querySelectorAll('[data-card]'), (el) => ({
      source: el.dataset.card,
      kind: el.querySelector('[name=kind]').value,
      status: el.querySelector('[name=status]').value,
      note: el.querySelector('textarea').value,
    }));
  }
  const briefs = new WeakMap();
  function render(root, model) {
    const { sources, notes, stale } = model;
    const byId = new Map(sources.map((s) => [s.id, s]));
    const ignored = new Set(notes.filter((n) => n.status === 'dismissed').map((n) => n.source));
    const options = sources
      .filter((s) => !ignored.has(s.id))
      .map(
        (s) =>
          '<option value="' +
          s.id +
          '">' +
          t(s.kind) +
          ' · ' +
          escapeHtml(s.title) +
          ' · ' +
          escapeHtml(s.quote.slice(0, 66)) +
          '</option>',
      )
      .join('');
    const rows = (dismissed) =>
      notes
        .filter((n) => (n.status === 'dismissed') === dismissed)
        .map((n) => card(n, byId.get(n.source)))
        .join('');
    root.querySelector('[data-prep-content]').innerHTML =
      '<header><h3>' +
      t('prep') +
      ' ' +
      model.number +
      ' · ' +
      t(model.audience) +
      '</h3></header>' +
      (stale ? '<p role="alert">' + t('stale') + '</p>' : '') +
      '<section class="prep-source"><h4>' +
      t('sources') +
      '</h4>' +
      (sources.length ? '' : '<p>' + t('empty') + '</p>') +
      label(
        'choose',
        '<select name="source"><option value="">' +
          t('manual') +
          '</option>' +
          options +
          '</select>',
      ) +
      '<div data-evidence></div><div class="action-row">' +
      button('add') +
      '</div>' +
      '<details><summary>' +
      t('suggest') +
      '</summary>' +
      engineSelect('prepEngine', studioText('model'), 'prose', '') +
      button('suggest') +
      '<div data-preview></div></details></section>' +
      '<h4>' +
      t('drafts') +
      '</h4><div class="prep-grid" data-active>' +
      rows(false) +
      '</div>' +
      '<details class="prep-discarded"><summary>' +
      t('showDismissed') +
      ' (' +
      notes.filter((n) => n.status === 'dismissed').length +
      ')</summary>' +
      rows(true) +
      '</details>' +
      '<div class="action-row">' +
      button('save') +
      button('print') +
      '</div>';
    briefs.set(root, model);
    root.dataset.dirty = 'false';
  }
  document.addEventListener('input', (e) => {
    const root = e.target.closest('[data-prep]');
    if (!root) return;
    if (e.target.closest('[data-card]')) root.dataset.dirty = 'true';
    if (e.target.closest('.prep-source')) {
      root.querySelector('[data-preview]').replaceChildren();
      const source = briefs
        .get(root)
        .sources.find((s) => s.id === root.querySelector('[name=source]').value);
      root.querySelector('[data-evidence]').innerHTML = source
        ? sourceInfo(source).replace('<details>', '<details open>')
        : '';
    }
  });
  document.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-brief]');
    if (!btn) return;
    const root = btn.closest('[data-prep]');
    const get = (name) => root.querySelector('[name="' + name + '"]');
    const status = root.querySelector('[data-prep-status]');
    const action = btn.dataset.brief;
    const model = briefs.get(root);
    const id = state.selectedId;
    const send = (input) =>
      api('/api/campaigns/' + encodeURIComponent(id) + '/preparation', {
        method: 'POST',
        body: JSON.stringify(input),
      });
    const selection = {
      number: Number(get('upcoming').value),
      audience: get('audience').value,
      language: get('prepLanguage').value,
    };
    if (action === 'load' && !get('upcoming').reportValidity()) return;
    if (action === 'load' && root.dataset.dirty === 'true' && !confirm(studioText('discard')))
      return;
    if (action !== 'load' && Object.keys(selection).some((key) => selection[key] !== model[key])) {
      status.textContent = studioText('openBrief');
      return;
    }
    if (action === 'print') return window.print();
    status.textContent = studioText('busy');
    root.querySelectorAll('button,select,input,textarea').forEach((el) => (el.disabled = true));
    try {
      if (action === 'load') {
        const response = await send({ ...selection, action });
        if (!response.revision) {
          const starters = [
            'location',
            'event',
            'objective',
            'promise',
            'person',
            'warning',
            'bond',
            'clue',
            'intention',
            'consequence',
          ];
          response.notes = starters
            .map((kind) => response.sources.find((s) => s.kind === kind))
            .filter(Boolean)
            .map((s) => ({
              source: s.id,
              status: 'open',
              kind:
                {
                  warning: 'warning',
                  person: 'person',
                  clue: 'question',
                  intention: 'intention',
                  bond: 'scene',
                }[s.kind] ?? 'reminder',
              note: s.kind === 'warning' ? studioText('review') : '',
            }));
        }
        render(root, { ...selection, ...response });
      } else {
        const base = { ...selection, version: model.version, revision: model.revision };
        const source = model.sources.find((s) => s.id === get('source').value);
        const preview = root.querySelector('[data-preview]');
        const engine = parseEngineValue(get('prepEngine').value);
        if (action === 'save') {
          const updated = notes(root);
          const result = await send({ ...base, action, notes: updated });
          render(root, { ...model, notes: updated, revision: result.revision, stale: 0 });
        } else if (action === 'suggest') {
          if (!source || !engine) {
            status.textContent = studioText(source ? 'model' : 'choose');
            return;
          }
          const data = await send({ ...base, action: 'preview', engine, source: source.id });
          model.preview = data;
          preview.innerHTML =
            '<strong>' +
            escapeHtml(data.selection.provider + ' · ' + data.selection.model) +
            '</strong><pre>' +
            escapeHtml(data.prompt) +
            '</pre>' +
            (data.remote
              ? '<label><input name="agreement" type="checkbox"/> ' + t('consent') + '</label>'
              : t('local')) +
            button('draft');
        } else {
          let n = {
            kind: source?.kind === 'warning' ? 'warning' : source ? 'reminder' : 'question',
            note: source?.kind === 'warning' ? studioText('review') : '',
            status: 'open',
            source: source?.id ?? '',
          };
          if (action === 'draft') {
            n = await send({
              ...base,
              action,
              source: source.id,
              engine,
              remoteConsent: get('agreement')?.checked === true,
              remotePreviewDigest: model.preview.digest,
            });
            preview.replaceChildren();
          }
          const active = root.querySelector('[data-active]');
          active.insertAdjacentHTML('afterbegin', card(n, source));
          root.dataset.dirty = 'true';
        }
      }
      status.textContent = action === 'save' ? studioText('saved') : '';
    } catch (error) {
      status.textContent = action === 'draft' ? studioText('failed') : error.message;
    } finally {
      root.querySelectorAll('button,select,input,textarea').forEach((el) => (el.disabled = false));
      if (action === 'add' || action === 'draft')
        root.querySelector('[data-active] textarea')?.focus();
    }
  });
  window.addEventListener('beforeprint', () => {
    for (const el of document.querySelectorAll('[data-prep] [data-card]')) {
      el.querySelector('.prep-paper').textContent = notesForPrint(el);
    }
  });
  function notesForPrint(el) {
    const status = el.querySelector('[name=status]').value;
    el.dataset.omit = String(status === 'dismissed');
    return [
      studioText(el.querySelector('[name=kind]').value),
      studioText(status),
      el.querySelector('textarea').value,
      el.querySelector('blockquote')?.textContent,
      el.querySelector('small')?.textContent,
    ].join('\n');
  }
})();
