const labels = await (await fetch('/labels.json')).json();
const lang = navigator.language.startsWith('it') ? 1 : 0;
const t = (k) => labels[k]?.[lang] ?? k;
document.documentElement.lang = lang ? 'it' : 'en';
document.title = document.querySelector('h1').textContent = t('title');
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
  for (const value of options) select.add(new Option(t(value), value));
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
  const card = el('article', el('h2', slug + ' · ' + t(role)));
  const action = (k, recipient) => button(k, () => act(k, { slug, revision, recipient }, true));
  if (info.transfer) card.append(action('accept'));
  for (const feature of features) feature.table?.(card, info);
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
    library.replaceChildren(link('signin', '/login'));
    workspace.hidden = true;
    workspace.replaceChildren();
    return;
  }
  workspace.hidden = true;
  workspace.replaceChildren();
  library.replaceChildren(
    row(
      t('you'),
      el('code', home.person),
      button('refresh', refresh),
      button('logout', () => act('logout')),
    ),
    ...home.tables.map(table),
    ...features.flatMap((f) => f.home?.() ?? []),
    el(
      'details',
      el('summary', t('join')),
      form('join', [field('slug'), field('code')], (v) => act('join', v)),
    ),
    button('erase', () => act('erase', {}, true)),
  );
}
try {
  await refresh();
} catch {
  announce(t('offline'));
}
