import { generateEntityId } from './entity-identity.mjs';
import {
  makeSession,
  outline,
  parseProposal,
  promptFor,
  nextSession,
  sessionFields,
} from './scribe.mjs';
const labels = await (await fetch('/labels.json')).json();
const lang = navigator.language.startsWith('it') ? 1 : 0;
const t = (k) => labels[k]?.[lang] ?? k;
document.documentElement.lang = lang ? 'it' : 'en';
document.title = t('title');
const library = document.querySelector('#library'),
  workspace = document.querySelector('#workspace'),
  message = document.querySelector('[role=status]');
const el = (tag, ...children) => {
  const e = document.createElement(tag);
  e.append(...children);
  return e;
};
const row = (...items) => {
  const e = el('div', ...items);
  e.className = 'row';
  return e;
};
function styled(name, tag, ...children) {
  const node = el(tag, ...children);
  node.className = name;
  return node;
}
function brand() {
  const mark = styled('mark', 'span', '✧');
  mark.setAttribute('aria-hidden', 'true');
  return styled('brand', 'div', mark, t('brand'));
}
function welcome(google) {
  const intro = styled(
    'vista',
    'div',
    styled('overline', 'span', t('online')),
    el('h2', t('intro')),
  );
  const sign = link('signin', '/login');
  sign.className = 'signin';
  const googleSign = link('signinGoogle', '/login/google');
  googleSign.className = 'signin google';
  const panel = styled(
    'entry',
    'section',
    brand(),
    el('h1', t('welcome')),
    el('p', t('pitch')),
    sign,
    ...(google ? [googleSign] : []),
    styled('muted', 'p', t(google ? 'googleInvite' : 'inviteOnly')),
    styled('trust', 'p', t('privacy')),
  );
  return styled('welcome', 'div', intro, panel);
}
function announce(s) {
  message.textContent = s;
  message.focus();
}
async function api(action, input = {}) {
  const response = await fetch('/desk', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, input }),
  });
  const data = await response.json();
  if (!response.ok) throw Error(data.error);
  return data;
}
function handle(control, fn) {
  return async (event) => {
    event.preventDefault();
    if (control.disabled) return;
    control.disabled = true;
    try {
      await fn();
    } catch (error) {
      announce(t(labels[error.message] ? error.message : 'offline'));
    } finally {
      control.disabled = false;
    }
  };
}
function button(k, fn) {
  const b = el('button', t(k));
  b.dataset.action = k;
  b.type = 'button';
  b.onclick = handle(b, fn);
  return b;
}
function field(name, type = 'text', value = '', required = true) {
  const input = el(type === 'textarea' ? 'textarea' : 'input');
  if (type !== 'textarea') input.type = type;
  input.required = required;
  input.name = name;
  if (type !== 'file') input.value = value;
  return el('label', t(name), input);
}
function choice(name, options) {
  const select = el('select');
  select.name = name;
  for (const value of options)
    select.add(
      new Option(
        name === 'item' || name === 'editLocale'
          ? value
          : name === 'handoutAudience'
            ? audienceName(value)
            : t(value),
        value,
      ),
    );
  return el('label', t(name), select);
}
function form(label, inputs, fn) {
  const submit = el('button', t(label)),
    f = el('form', ...inputs, submit);
  f.onsubmit = handle(submit, () => fn(Object.fromEntries(new FormData(f)), f));
  return f;
}
function link(text, url) {
  const a = el('a', t(text));
  a.href = url;
  return a;
}
const features = [];
async function act(action, input = {}, ask = false) {
  if (ask && !confirm(t('confirm'))) return;
  const result = await api(action, input);
  await refresh();
  if (result.code) announce(t('code') + ' · ' + result.code);
  else if (!['erase', 'logout'].includes(action)) announce(t('ready'));
}
function table(info) {
  const { slug, revision, role, members, invites } = info;
  const overview = info.overview;
  const card = styled(
    'campaign',
    'article',
    styled(
      'badges',
      'div',
      el('span', t(role)),
      styled(info.live ? 'live' : '', 'span', t(info.live ? 'published' : 'draft')),
    ),
    el('h2', overview?.name || slug),
  );
  if (overview)
    card.append(
      styled(
        'counts',
        'p',
        ...['sessions', 'characters', 'maps'].map((k) =>
          el(
            'span',
            el('strong', String(overview[k])),
            ' ' + t(overview[k] === 1 ? k + 'Single' : k),
          ),
        ),
      ),
    );
  if (overview && overview.name !== slug) card.append(styled('muted', 'code', slug));
  const shortcuts = styled('shortcuts', 'div');
  card.append(shortcuts);
  const action = (k, recipient) => button(k, () => act(k, { slug, revision, recipient }, true));
  if (info.transfer) card.append(action('accept'));
  for (const feature of features) feature.table?.(card, info, shortcuts);
  if (members) {
    const panel = el('details', el('summary', t('members')));
    if (info.pending) panel.append(action('cancel'));
    for (const m of members) {
      const line = row(el('code', m.subjectId), t(m.role));
      if (m.role !== 'owner' && !info.pending)
        line.append(action('remove', m.subjectId), action('transfer', m.subjectId));
      panel.append(line);
    }
    for (const i of invites)
      panel.append(
        row(
          i.recipient,
          t(i.role),
          t('expires') + ' ' + new Date(i.expires).toLocaleString(),
          action('cancelInvite', i.recipient),
        ),
      );
    panel.append(
      form(
        'invite',
        [field('recipient'), choice('role', ['player', 'viewer', 'editor', 'gm'])],
        (values) => act('invite', { slug, revision, ...values }),
      ),
      button('delete', async () => {
        if (prompt(t('sure')) === slug) await act('delete', { slug, revision, confirm: slug });
      }),
    );
    card.append(panel);
  }
  return card;
}
async function refresh() {
  let home;
  try {
    home = await api('home');
  } catch (e) {
    if (e.message !== 'signin') throw e;
    library.hidden = false;
    const providers = await fetch('/providers')
      .then((r) => r.json())
      .catch(() => ({}));
    library.replaceChildren(welcome(providers.google));
    workspace.hidden = true;
    workspace.replaceChildren();
    return;
  }
  workspace.hidden = true;
  workspace.replaceChildren();
  library.hidden = false;
  const profile = styled(
    'profile',
    'details',
    el('summary', t('account')),
    el('p', t('you')),
    el('code', home.person),
    row(
      button('logout', () => act('logout')),
      button('erase', () => act('erase', {}, true)),
    ),
  );
  if (home.google === 'available') {
    profile.append(
      button('linkGoogle', async () => {
        if (!confirm(t('linkGoogleHelp'))) return;
        const result = await api('linkGoogle', { confirm: true });
        location.assign(result.url);
      }),
    );
  } else if (home.google === 'linked') {
    profile.append(
      button('unlinkGoogle', async () => {
        if (confirm(t('unlinkGoogleHelp'))) await act('unlinkGoogle', { confirm: true });
      }),
    );
  } else if (home.google === 'signedIn') profile.append(el('p', t('viaGoogle')));
  const top = styled('mast', 'header', brand(), profile);
  const tools = styled(
    'tools',
    'aside',
    el('h2', t('organize')),
    ...features.flatMap((f) => f.home?.() ?? []),
    el(
      'details',
      el('summary', t('join')),
      form('join', [field('slug'), field('code')], (v) => act('join', v)),
    ),
  );
  const cards = styled('cards', 'div', ...home.tables.map(table));
  if (!home.tables.length) {
    cards.append(el('p', t('empty')));
    tools.querySelector('details').open = true;
  }
  library.replaceChildren(
    top,
    styled(
      'dashboard',
      'div',
      styled(
        'collection',
        'div',
        styled('heading', 'div', el('h1', t('campaigns')), button('refresh', refresh)),
        cards,
      ),
      tools,
    ),
  );
}
let dirty = false;
window.addEventListener('beforeunload', (event) => {
  if (dirty) {
    event.preventDefault();
    event.returnValue = true;
  }
});
function download(value, name) {
  const uri = URL.createObjectURL(new Blob([JSON.stringify(value)], { type: 'application/json' }));
  const a = link('download', uri);
  a.download = name + '.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(uri), 30000);
}
async function encode(file) {
  if (file.size > 8 * 1024 * 1024) throw Error('quota');
  const data = await file.arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-256', data);
  let raw = '';
  const array = new Uint8Array(data);
  for (let i = 0; i < array.length; i += 8192)
    raw += String.fromCharCode(...array.subarray(i, i + 8192));
  return [
    Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, '0')).join(''),
    btoa(raw),
  ];
}
function studio(draft, mark, add) {
  const locale = draft.registry.defaultLocale;
  const section = el('div'),
    compose = el('div'),
    result = el('div'),
    upload = field('loadNotes', 'file', '', false),
    notes = field('source', 'textarea', '', false);
  const methods = choice('method', ['localModel', 'quick', 'portable']);
  const file = upload.lastChild,
    source = notes.lastChild,
    mode = methods.lastChild;
  const status = el('p'),
    options = el('div'),
    proposal = field('paste', 'textarea', '', false);
  const prompt = () => promptFor(source.value, locale, t('modelPrompt'));
  const report = (s) => {
    status.textContent = s;
  };
  const lock = (b) => {
    for (const control of [file, source, mode]) control.disabled = b;
  };
  const limit = 38000;
  const count = styled('muted', 'small', '0 / ' + limit);
  notes.append(count);
  const checkSource = () => {
    if (!source.value.trim()) throw Error('emptyNotes');
    if (source.value.length > limit) throw Error('notesTooLong');
  };
  let task, timer;
  function cancel() {
    clearTimeout(timer);
    task?.terminate();
    task = null;
    lock(false);
    report('');
    update();
  }
  function review(data) {
    const inputs = {};
    const fields = [...sessionFields, 'keyEvents', 'followUp'].map((k) => {
      const f = field(
        k,
        k === 'title' || k === 'location' ? 'text' : 'textarea',
        Array.isArray(data[k]) ? data[k].join('\n') : data[k],
        false,
      );
      inputs[k] = f.lastChild;
      inputs[k].oninput = mark;
      return f;
    });
    const now = new Date(),
      date = field(
        'date',
        'date',
        new Date(now - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10),
        false,
      );
    const number = field('sessionNumber', 'number', nextSession(draft.sessions), false);
    number.lastChild.min = 1;
    const apply = button('apply', () => {
      const values = Object.fromEntries(
        Object.entries(inputs).map(([k, input]) => [
          k,
          ['keyEvents', 'followUp'].includes(k) ? input.value.split(/\r?\n/) : input.value,
        ]),
      );
      const item = makeSession(
        values,
        draft.sessions,
        locale,
        date.lastChild.value,
        number.lastChild.valueAsNumber,
      );
      add(item);
      source.value = '';
      updateLength();
      proposal.lastChild.value = '';
      file.value = '';
      result.replaceChildren();
      compose.hidden = false;
      result.hidden = true;
      report('');
    });
    const back = button('change', () => {
      result.hidden = true;
      compose.hidden = false;
      source.focus();
    });
    const heading = el('h3', t('reviewChapter'));
    heading.tabIndex = -1;
    result.replaceChildren(
      heading,
      el('p', t('reviewHelp')),
      row(number, date),
      row(...fields.slice(0, 2)),
      ...fields.slice(2),
      row(apply, back),
    );
    result.hidden = false;
    compose.hidden = true;
    heading.focus();
  }
  function update() {
    options.replaceChildren();
    report('');
    if (mode.value === 'quick') {
      options.append(
        el('p', t('quickInfo')),
        button('outlineAction', () => {
          checkSource();
          review(outline(source.value));
        }),
      );
    } else if (mode.value === 'portable') {
      const copy = button('copyPrompt', async () => {
        checkSource();
        try {
          await navigator.clipboard.writeText(prompt());
          report(t('copied'));
        } catch {
          const box = el('textarea');
          box.value = prompt();
          box.readOnly = true;
          box.setAttribute('aria-label', t('copyPrompt'));
          options.append(box);
          box.select();
        }
      });
      options.append(
        el('p', t('externalInfo')),
        copy,
        proposal,
        button('parse', () => review(parseProposal(proposal.lastChild.value))),
      );
    } else {
      const run = button('generate', () => {
        checkSource();
        const worker = new Worker('/scribe-worker.mjs', { type: 'module' });
        task = worker;
        lock(true);
        options.replaceChildren(button('cancelGeneration', cancel));
        report(t('loadingModel'));
        const fail = () => {
          cancel();
          report(t('aiFailed'));
        };
        const heartbeat = () => {
          clearTimeout(timer);
          timer = setTimeout(fail, 180000);
        };
        heartbeat();
        let progress = 0;
        worker.onerror = fail;
        worker.onmessage = ({ data }) => {
          if (worker !== task) return;
          heartbeat();
          if (data.error) return fail();
          if (data.proposal) {
            cancel();
            review(data.proposal);
            return;
          }
          progress = Math.max(progress, data.progress ?? 0);
          report(
            t(data.step) + ' ' + (data.total ? data.part + ' / ' + data.total : progress + '%'),
          );
        };
        worker.postMessage({ text: source.value, locale, instructions: t('modelPrompt') });
      });
      run.disabled = !navigator.gpu;
      options.append(el('p', t(navigator.gpu ? 'modelInfo' : 'unsupported')), run);
    }
  }
  source.rows = 9;
  function updateLength() {
    count.textContent =
      source.value.length +
      ' / ' +
      limit +
      (source.value.length > limit ? ' · ' + t('notesTooLong') : '');
  }
  source.oninput = () => {
    mark();
    updateLength();
  };
  proposal.lastChild.oninput = mark;
  file.accept = '.txt,.md,text/plain,text/markdown';
  file.onchange = handle(file, async () => {
    const selected = file.files[0];
    if (!selected) return;
    if (selected.size > 155000) throw Error('quota');
    const value = await selected.text();
    if (value.length > limit) throw Error('notesTooLong');
    if (!source.value || confirm(t('discard'))) {
      source.value = value;
      updateLength();
      mark();
    }
  });
  if (!navigator.gpu) mode.value = 'quick';
  mode.onchange = update;
  update();
  status.setAttribute('role', 'status');
  compose.append(
    el('h3', t('aiHeading')),
    el('p', t('aiLead')),
    styled(
      'muted',
      'small',
      t('editLocale') +
        ' · ' +
        new Intl.DisplayNames(document.documentElement.lang, { type: 'language' }).of(locale),
    ),
    notes,
    row(upload, methods),
    options,
    status,
  );
  section.append(compose, result);
  section.className = 'studio';
  return {
    section,
    cancel,
    pending: () => !!(source.value || proposal.lastChild.value || result.childNodes.length || task),
  };
}
async function edit(slug, initial = 'campaign', initialLocale) {
  const { draft, images, revision, usage } = await api('open', { slug });
  const root = el('form');
  root.className = 'editor';
  const { defaultLocale, locales } = draft.registry;
  let activeLocale = initialLocale ?? defaultLocale;
  const language = choice(
    'editLocale',
    locales.map((l) => l.tag),
  );
  language.lastChild.value = activeLocale;
  function setLocale(tag) {
    activeLocale = tag;
    language.lastChild.value = tag;
    for (const node of root.querySelectorAll('label[data-locale]'))
      node.hidden = node.dataset.locale !== tag;
    for (const [item, { details, kind }] of links)
      details.firstChild.textContent = recordLabel(item, kind);
    updateLinks();
  }
  language.lastChild.onchange = () => setLocale(language.lastChild.value);
  if (locales.length > 1) root.append(language);
  const bundle = () => ({
    draft,
    images: Object.fromEntries(
      draft.maps.filter((m) => m.image).map((m) => [m.image, images[m.image]]),
    ),
  });
  const state = el('span');
  const mark = () => {
    dirty = true;
    state.textContent = t('unsaved');
  };
  function bind(obj, key, type = 'text', required = false, label = t(key)) {
    const node = field(key, type, obj[key] ?? '', required);
    node.firstChild.textContent = label;
    const input = node.lastChild;
    if (type === 'checkbox') input.checked = !!obj[key];
    if (type === 'number') input.min = 0;
    input.oninput = () => {
      obj[key] =
        type === 'checkbox' ? input.checked : type === 'number' ? input.valueAsNumber : input.value;
      mark();
    };
    return node;
  }
  function localized(obj, key, required) {
    obj[key] ??= {};
    return locales.map(({ tag }) => {
      const node = bind(
        obj[key],
        tag,
        required || key === 'location' ? 'text' : 'textarea',
        required && tag === defaultLocale,
        t(key === 'title' ? 'heading' : key) + ' · ' + tag,
      );
      node.dataset.locale = tag;
      node.hidden = tag !== activeLocale;
      if (key === 'prose') node.lastChild.rows = 10;
      return node;
    });
  }
  const kinds = ['sessions', 'characters', 'maps'];
  const links = new Map();
  function recordLabel(item, kind) {
    return item.title?.[activeLocale]?.trim() || item.title?.[defaultLocale]?.trim() || t(kind);
  }
  function drawLinks(item) {
    const { refs: box } = links.get(item);
    const selected = new Set(item.references);
    const options = [];
    function option(key, label) {
      const input = el('input');
      input.type = 'checkbox';
      input.checked = selected.has(key);
      input.onchange = () => {
        if (input.checked) selected.add(key);
        else selected.delete(key);
        item.references = [...selected];
        mark();
      };
      options.push(el('label', input, label));
    }
    const seen = new Set();
    for (const kind of kinds) {
      draft[kind].forEach((other, index) => {
        const key = kind + '/' + other.id;
        if (other === item && !selected.has(key)) return;
        seen.add(key);
        option(
          key,
          t(kind) + ' · ' + (other.sessionNumber ?? index + 1) + ' · ' + recordLabel(other, kind),
        );
      });
    }
    for (const key of selected) if (!seen.has(key)) option(key, t('missingLink'));
    box.replaceChildren(
      el('legend', t('references')),
      ...(options.length ? options : [el('p', t('noLinks'))]),
    );
  }
  function updateLinks() {
    for (const [item, { extra }] of links) if (extra.open) drawLinks(item);
  }
  function record(kind, item, added = false) {
    const details = el('details', el('summary', item.title?.[defaultLocale] || t(kind)));
    details.open = added;
    const titles = localized(item, 'title', true);
    for (const title of titles)
      title.lastChild.addEventListener('change', () => {
        details.firstChild.textContent = recordLabel(item, kind);
        updateLinks();
      });
    if (kind === 'sessions')
      details.append(
        row(bind(item, 'sessionNumber', 'number', true), bind(item, 'date', 'date', true)),
      );
    details.append(...titles, ...localized(item, 'summary', false));
    if (kind === 'sessions') {
      details.append(
        ...localized(item, 'location'),
        el(
          'details',
          el('summary', t('prose')),
          ...localized(item, 'prose'),
          ...localized(item, 'storySoFar'),
        ),
      );
      const events = el('div');
      item.keyEvents ??= [];
      const displayEvents = () => {
        events.replaceChildren(
          ...item.keyEvents.map((e, i) =>
            el(
              'section',
              ...localized(e, 'description', true).map((node) => {
                node.firstChild.textContent =
                  t('event') + ' ' + (i + 1) + ' · ' + node.lastChild.name;
                return node;
              }),
              button('drop', () => {
                item.keyEvents.splice(i, 1);
                mark();
                displayEvents();
              }),
            ),
          ),
          button('addEvent', () => {
            item.keyEvents.push({ description: {} });
            mark();
            displayEvents();
            events.querySelector('section:last-of-type label:not([hidden]) input')?.focus();
          }),
        );
      };
      displayEvents();
      details.append(el('details', el('summary', t('eventsHeading')), events));
    }
    if (kind === 'maps') {
      const input = field('image', 'file', '', false),
        img = el('img');
      const update = () => {
        img.hidden = !item.image;
        if (item.image) img.src = 'data:image/png;base64,' + images[item.image];
        img.alt = item.title[defaultLocale] || item.id;
      };
      update();
      input.lastChild.accept = 'image/jpeg,image/png,image/webp';
      input.lastChild.onchange = handle(input.lastChild, async () => {
        const file = input.lastChild.files[0];
        if (!file) return;
        const [key, data] = await encode(file);
        images[key] = data;
        item.image = key;
        mark();
        update();
      });
      details.append(
        input,
        img,
        button('clear', () => {
          delete item.image;
          input.lastChild.value = '';
          mark();
          update();
        }),
      );
    }
    const refs = styled('record-links', 'fieldset');

    const extra = el('details', el('summary', t('more')), refs, bind(item, 'notes', 'textarea'));
    links.set(item, { details, kind, extra, refs });
    extra.ontoggle = () => {
      if (extra.open && links.has(item)) drawLinks(item);
    };
    const visibility = choice('audience', ['gm', 'party', 'publicAudience']);
    visibility.lastChild.value = item.shared ? 'publicAudience' : item.party ? 'party' : 'gm';
    visibility.lastChild.onchange = () => {
      item.shared = visibility.lastChild.value === 'publicAudience';
      item.party = visibility.lastChild.value === 'party';
      mark();
    };
    details.append(
      extra,
      row(
        visibility,
        button('drop', () => {
          const ref = kind + '/' + item.id;
          const linked = [...links.keys()].filter(
            (other) => other !== item && other.references?.includes(ref),
          );
          if (!confirm(t(linked.length ? 'removeLinks' : 'confirm'))) return;
          for (const other of linked) other.references = other.references.filter((r) => r !== ref);
          links.delete(item);
          draft[kind].splice(draft[kind].indexOf(item), 1);
          details.remove();
          updateLinks();
          updateCount(kind);
          mark();
        }),
      ),
    );
    return details;
  }
  const save = el('button', t('save'));
  const panels = new Map(),
    buttons = new Map();
  const tabs = styled('tabs', 'nav');
  tabs.setAttribute('aria-label', t('organize'));
  const actions = row(
    save,
    button('download', () => download({ slug, ...bundle() }, slug + '-private')),
    state,
  );
  actions.classList.add('editor-actions');
  function activate(key) {
    for (const [k, panel] of panels) {
      panel.hidden = key !== k;
      buttons.get(k).setAttribute('aria-pressed', String(key === k));
    }
    root.hidden = key === 'chapter';
    initial = key;
  }
  function updateCount(k) {
    buttons.get(k).textContent = t(k) + ' · ' + draft[k].length;
  }
  function tab(k, panel) {
    panel.id = 'panel-' + k;
    panel.classList.add('tab-panel');
    panels.set(k, panel);
    const b = button(k, () => activate(k));
    b.setAttribute('aria-controls', panel.id);
    buttons.set(k, b);
    tabs.append(b);
    if (Array.isArray(draft[k])) updateCount(k);
  }
  const groups = {};
  function insert(kind, item) {
    const label =
      kind === 'sessions'
        ? 'session-' + item.sessionNumber
        : kind.slice(0, -1) + '-' + crypto.randomUUID();
    item.id = generateEntityId(draft, kind, label);
    draft[kind].push(item);
    mark();
    const node = record(kind, item, true);
    groups[kind].prepend(node);
    activate(kind);
    updateCount(kind);
    setLocale(defaultLocale);
    node.querySelector('label[data-locale]:not([hidden]) input').focus();
  }
  const scribe = studio(draft, mark, (item) => insert('sessions', item));
  tab('chapter', scribe.section);
  tab(
    'campaign',
    el(
      'div',
      el('p', t('private')),
      ...localized(draft, 'name', true),
      ...localized(draft, 'description', false),
      bind(draft, 'notes', 'textarea'),
    ),
  );
  for (const kind of kinds) {
    const group = el(
      'div',
      ...draft[kind]
        .slice()
        .reverse()
        .map((item) => record(kind, item)),
    );
    groups[kind] = group;
    const add = button('add', () =>
      insert(kind, {
        shared: false,
        ...(kind === 'sessions' ? { sessionNumber: nextSession(draft.sessions) } : {}),
      }),
    );
    add.dataset.add = kind;
    add.setAttribute('aria-label', t('add') + ' · ' + t(kind));
    tab(
      kind,
      el(
        'div',
        row(el('h3', t(kind)), add),
        ...(kind === 'characters' ? [el('p', t('pilot'))] : []),
        group,
      ),
    );
  }
  root.append(...[...panels.values()].filter((p) => p !== scribe.section), actions);
  root.addEventListener(
    'invalid',
    (event) => {
      if (event.target !== root.querySelector('input:invalid,textarea:invalid,select:invalid'))
        return;
      const tag = event.target.closest('[data-locale]')?.dataset.locale;
      if (tag) setLocale(tag);
      const panel = event.target.closest('.tab-panel');
      if (panel) activate(panel.id.slice(6));
      for (let node = event.target; node; node = node.parentElement)
        if (node.tagName === 'DETAILS') node.open = true;
    },
    true,
  );
  activate(initial);
  root.onsubmit = handle(save, async () => {
    if (root.querySelector('input[type=file]:disabled')) throw Error('busy');
    if (scribe.pending() && !confirm(t('pendingNotes'))) return;
    root.inert = true;
    tabs.inert = true;
    try {
      await api('save', { slug, revision, bundle: bundle() });
      dirty = false;
      scribe.cancel();
      await edit(slug, initial, activeLocale);
      announce(t('ready'));
    } finally {
      root.inert = false;
      tabs.inert = false;
    }
  });
  const back = button('back', async () => {
    if (!dirty || confirm(t('discard'))) {
      await refresh();
      scribe.cancel();
      dirty = false;
      library.querySelector('h1')?.scrollIntoView();
    }
  });
  workspace.replaceChildren(
    styled('mast', 'header', brand(), back),
    styled(
      'heading',
      'div',
      el('h1', draft.name[defaultLocale] || slug),
      styled(
        'muted',
        'span',
        t('revision') +
          ' ' +
          revision +
          (usage ? ' · ' + usage.used + ' / ' + usage.limit + ' MiB' : ''),
      ),
    ),
    tabs,
    scribe.section,
    root,
  );
  library.hidden = true;
  workspace.hidden = false;
  buttons.get(initial).focus();
  window.scrollTo(0, 0);
}
features.push({
  table(card, { slug, capabilities }, shortcuts) {
    if (capabilities.includes('editContent'))
      shortcuts.append(
        button('chapter', () => edit(slug, 'chapter')),
        button('open', () => edit(slug)),
      );
  },
  home() {
    return [
      el(
        'details',
        el('summary', t('create')),
        form('create', [field('name'), field('languages', 'text', navigator.language)], (v) =>
          act('create', { ...v, languages: v.languages.trim().split(/[,\s]+/) }),
        ),
      ),
      el(
        'details',
        el('summary', t('restore')),
        form('restore', [field('bundle', 'file')], async (v) => {
          if (v.bundle.size > 23000000) throw Error('quota');
          await act('create', { bundle: JSON.parse(await v.bundle.text()) });
        }),
      ),
    ];
  },
});
function external(label, url) {
  const a = link(label, url);
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  return a;
}
features.push({
  table(card, { slug, revision, capabilities, live }, shortcuts) {
    const can = (cap) => capabilities.includes(cap);
    const command = (action, digest) =>
      button(action, async () => {
        if (!confirm(t(action === 'withdraw' ? 'withdrawWarning' : 'warning'))) return;
        await act(action, { slug, revision, digest, confirm: true });
      });
    if (live) shortcuts.append(external('public', '/published/' + slug));
    if (!can('reviewRelease')) return;
    const output = el('div');
    const audience = choice(
      'audience',
      can('publish') ? ['publicAudience', 'party', 'gm'] : ['publicAudience', 'party'],
    );
    audience.lastChild.onchange = () => output.replaceChildren();
    const actions = row(
      audience,
      button('review', async () => {
        const scope = audience.lastChild.value;
        const data = await api('review', {
          slug,
          revision,
          audience: scope === 'publicAudience' ? 'public' : scope,
        });
        if (scope !== audience.lastChild.value) return;
        const { digest } = data;
        const panel = el(
          'section',
          el('h3', t('review')),
          el('p', t(scope)),
          el('p', t('expiry')),
          el('code', digest),
          el(
            'ul',
            ...data.items.map((i) =>
              el('li', t(i.kind) + ' · ' + i.title + ' · ' + t(i.shared ? 'include' : 'exclude')),
            ),
          ),
          el('p', t('assets') + ' · ' + data.images),
        );
        const preview = external('playerPreview', '/review/' + slug + '/' + digest + '/' + slug);
        panel.append(
          preview,
          el('details', el('summary', t('files')), el('pre', data.paths.join('\n'))),
        );
        if (can('publish') && data.audience === 'public') {
          const agreed = field('reviewed', 'checkbox'),
            publish = command('publish', digest);
          publish.disabled = true;
          const box = agreed.lastChild;
          box.disabled = true;
          preview.onclick = () => {
            box.disabled = false;
          };
          box.onchange = () => {
            publish.disabled = !box.checked;
          };
          panel.append(agreed, publish);
        }
        output.replaceChildren(panel);
        preview.focus();
      }),
      button('past', async () => {
        const entries = await api('history', { slug });
        output.replaceChildren(
          el('h3', t('past')),
          ...entries.map((item) => {
            const r = row(
              new Date(item.stamp).toLocaleString(),
              t(item.event),
              el('code', item.actor),
              el('code', item.digest),
            );
            if (
              item.retained &&
              item.digest !== live &&
              item.event !== 'withdraw' &&
              can('restoreCampaign')
            )
              r.append(command('rollback', item.digest));
            return r;
          }),
        );
      }),
    );
    if (live && can('unpublish')) actions.append(command('withdraw', live));
    card.append(el('details', el('summary', t('publishing')), actions, output));
  },
});
const audienceName = (value) => (value === 'party' ? t('allPlayers') : t(value));
function showCard({ title, description, image, lang }) {
  const frame = el('section', el('h3', title), el('pre', description));
  frame.lang = lang;
  if (image) {
    const img = el('img');
    img.alt = title;
    img.src = 'data:image/png;base64,' + image;
    frame.append(img);
  }
  return frame;
}
features.push({
  table(card, { slug, revision, capabilities }) {
    if (!capabilities.includes('readPrivate')) return;
    const view = el('div'),
      prepare = el('div'),
      display = el('details', el('summary', t('handouts')), view, prepare);
    display.id = 'screen-' + slug;
    card.append(display);
    view.setAttribute('aria-live', 'polite');
    let current,
      timer,
      expire,
      generation = 0;
    function clear() {
      clearTimeout(timer);
      clearTimeout(expire);
      generation++;
      current = null;
      view.replaceChildren();
    }
    async function poll() {
      if (library.hidden || !display.open || !display.isConnected || document.hidden) {
        clear();
        return;
      }
      const turn = ++generation,
        start = Date.now();
      try {
        const result = await api('screen', { slug, current });
        if (turn !== generation) return;
        clearTimeout(expire);
        if (!result.id || result.remaining <= Date.now() - start) {
          if (current !== null || !view.childNodes.length) view.replaceChildren(t('waiting'));
          current = null;
        } else {
          if (result.card) {
            current = result.id;
            view.replaceChildren(showCard(result.card));
            if (capabilities.includes('publish'))
              view.append(
                button('conceal', async () => {
                  if (confirm(t('disclosure'))) {
                    await api('conceal', { slug, id: result.id, confirm: true });
                    clear();
                    await poll();
                  }
                }),
              );
          }
          expire = setTimeout(
            () => {
              clear();
              void poll();
            },
            Math.max(0, result.remaining - Date.now() + start),
          );
        }
        timer = setTimeout(poll, 6000);
      } catch {
        if (turn === generation) {
          clear();
          view.append(button('retryHandout', poll));
        }
      }
    }
    display.ontoggle = () => {
      clear();
      if (display.open) void poll();
    };
    const disconnect = () => {
      clear();
      if (display.open && display.isConnected && !document.hidden && navigator.onLine) void poll();
    };
    const offline = () => {
      clear();
      if (display.open) view.append(t('offline'));
    };
    document.addEventListener('visibilitychange', disconnect);
    window.addEventListener('offline', offline);
    window.addEventListener('online', disconnect);
    const watch = new MutationObserver(() => {
      if (library.hidden) clear();
      if (!display.isConnected) {
        clear();
        watch.disconnect();
        document.removeEventListener('visibilitychange', disconnect);
        window.removeEventListener('offline', offline);
        window.removeEventListener('online', disconnect);
      }
    });
    watch.observe(library, { childList: true, attributes: true, attributeFilter: ['hidden'] });
    if (location.hash === '#' + display.id) {
      display.open = true;
      requestAnimationFrame(() => display.querySelector('summary').focus());
    }
    if (!capabilities.includes('publish')) return;
    const load = async () => {
      const data = await api('handoutList', { slug });
      prepare.replaceChildren(
        el('p', t('handoutHelp')),
        el('code', location.origin + '/#' + display.id),
        el('p', t('disclosure')),
      );
      if (data.items.length) {
        const preview = el('div');
        preview.tabIndex = -1;
        const picker = choice('item', data.items);
        data.titles.forEach((title, i) => {
          picker.lastChild.options[i].text = i + 1 + ' · ' + title;
        });
        const f = form(
          'rehearse',
          [
            picker,
            choice('handoutAudience', ['party', ...data.players]),
            choice('minutes', ['5', '30', '120']),
          ],
          async (values) => {
            const r = await api('rehearse', {
              slug,
              revision,
              audience: values.handoutAudience,
              item: values.item,
              minutes: Number(values.minutes),
            });
            preview.replaceChildren(
              el(
                'h3',
                t('rehearse') + ' · ' + audienceName(r.audience) + ' · ' + r.minutes + ' min',
              ),
              showCard(r.card),
              button('reveal', async () => {
                if (!confirm(t('disclosure'))) return;
                await api('reveal', { slug, revision, id: r.id, confirm: true });
                clear();
                await poll();
                await load();
              }),
            );
            preview.focus();
          },
        );
        f.onchange = () => preview.replaceChildren();
        prepare.append(f, preview);
      }
      prepare.append(
        el('h3', t('historyAvailable')),
        el(
          'ul',
          ...data.history.map((h) =>
            el(
              'li',
              h.item +
                ' · ' +
                audienceName(h.audience) +
                ' · ' +
                new Date(h.available).toLocaleString() +
                ' — ' +
                new Date(h.removed ?? h.expires).toLocaleString(),
            ),
          ),
        ),
      );
    };
    display.append(button('handoutList', load));
  },
});
features.push({
  table(card, { slug, revision, capabilities, live, hasDestinations }) {
    if (!hasDestinations || !capabilities.includes('publish')) return;
    const output = el('div');
    output.setAttribute('aria-live', 'polite');
    const load = async () => {
      const list = await api('destinations', { slug });
      output.replaceChildren(el('p', t(list.length ? 'permanent' : 'noTargets')));
      for (const dest of list) {
        const { id, base, history, connected, pin } = dest;
        const line = el(
          'section',
          el('h3', id),
          el('code', base),
          el('p', t('appBuild') + ' ' + dest.app + ' · ' + t(pin)),
        );
        const action = (operation) =>
          button(operation, async () => {
            if (operation !== 'probe' && !confirm(t('permanent'))) return;
            try {
              await api(operation === 'disconnect' ? 'disconnect' : 'deliver', {
                slug,
                revision,
                target: id,
                digest: live,
                operation,
                confirm: true,
              });
            } finally {
              await load();
            }
          });
        if (capabilities.includes('manageMembers'))
          line.append(action(connected ? 'disconnect' : 'probe'));
        if (connected && live && !dest.busy) line.append(action('send'));
        if (history.length)
          line.append(
            external('externalSite', base),
            el(
              'ul',
              ...history.map((h) =>
                el(
                  'li',
                  new Date(h.stamp).toLocaleString() +
                    ' · ' +
                    t(h.outcome) +
                    ' · ' +
                    h.app +
                    ' / ' +
                    h.digest,
                ),
              ),
            ),
          );
        output.append(line);
      }
    };
    card.append(
      el('details', el('summary', t('destinations')), button('checkDestinations', load), output),
    );
  },
});
features.push({
  table(card, { slug, revision, members, hasDomains }) {
    if (!members || !hasDomains) return;
    const box = el('div');
    box.setAttribute('aria-live', 'polite');
    const load = async () => {
      const options = await api('domainOptions', { slug });
      box.replaceChildren(...(options.length ? [] : [t('noDomains')]));
      for (const { host, ip, nonce, active, valid } of options) {
        const run = (op) =>
          button(op, async () => {
            if (op === 'detach' && !confirm(t('confirm'))) return;
            try {
              await api(op, { host, slug, revision });
            } finally {
              await load();
            }
          });
        const section = el('section', el('h3', host));
        if (nonce) {
          section.append(
            el('pre', host + ' A ' + ip + '\n_questkeeper.' + host + ' TXT ' + nonce),
            el('p', t(active ? 'activeDomain' : 'pendingDomain')),
            run('activateDomain'),
            run('detach'),
          );
          if (active)
            section.append(
              new Date(valid).toLocaleString(),
              external('externalSite', 'https://' + host + '/'),
            );
        } else section.append(run('claim'));
        box.append(section);
      }
    };
    card.append(
      el('details', el('summary', t('domainOptions')), button('checkDomains', load), box),
    );
  },
});
try {
  await refresh();
  const outcome = new URLSearchParams(location.search).get('auth');
  if (
    ['googleLinked', 'googleFailed', 'googleConflict', 'googleDenied', 'googleCancelled'].includes(
      outcome,
    )
  ) {
    history.replaceState(null, '', '/');
    announce(t(outcome));
  }
} catch {
  announce(t('offline'));
}
