// An untrusted model may propose text only. IDs, sharing and campaign state
// always come from the editor, never from the generated object.
export const sessionFields = ['title', 'location', 'summary', 'prose', 'storySoFar'];
const listFields = ['keyEvents', 'followUp'];
export const schema = {
  type: 'object',
  additionalProperties: false,
  properties: Object.fromEntries([
    ...sessionFields.map((k) => [k, { type: 'string' }]),
    ...listFields.map((k) => [k, { type: 'array', items: { type: 'string' } }]),
  ]),
  required: [...sessionFields, ...listFields],
};
export function directions(locale, instructions) {
  return [
    instructions,
    'BCP 47 = ' + locale,
    JSON.stringify(
      Object.fromEntries(schema.required.map((k) => [k, listFields.includes(k) ? [] : ''])),
    ),
  ].join('\n');
}
export function promptFor(text, locale, instructions) {
  return [
    directions(locale, instructions),
    JSON.stringify(schema),
    JSON.stringify({ notes: text }),
  ].join('\n\n');
}
export function parseProposal(raw) {
  const fail = () => {
    throw Error('invalidProposal');
  };
  if (typeof raw !== 'string' || raw.length > 130000) fail();
  let data;
  try {
    data = JSON.parse(
      raw
        .trim()
        .replace(/^<think>[\s\S]*?<\/think>/, '')
        .trim()
        .replace(/^\x60{3}(?:json)?\s*|\s*\x60{3}$/gi, ''),
    );
  } catch {
    fail();
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) fail();
  const output = {};
  for (const k of sessionFields) {
    const value = data[k] ?? '';
    if (typeof value !== 'string' || value.length > (k === 'title' ? 160 : 40000)) fail();
    output[k] = value.trim();
  }
  for (const k of listFields) {
    const items = data[k] ?? [];
    if (
      !Array.isArray(items) ||
      items.length > 100 ||
      items.some((s) => typeof s !== 'string' || s.length > 3000)
    )
      fail();
    output[k] = items.map((s) => s.trim()).filter(Boolean);
  }
  if (
    !output.title ||
    !output.summary ||
    !output.prose ||
    output.followUp.join('\n').length > 40000
  )
    fail();
  return output;
}
export function outline(text) {
  const lines = text
    .split(/\r?\n/)
    .map((x) => x.replace(/^\s*(?:[-*•#]+|\d+[.)])\s*/, '').trim())
    .filter(Boolean);
  if (!lines.length) throw Error('emptyNotes');
  const events = lines
    .flatMap((x) => x.split(/(?<=[.!?])\s+(?=\p{Lu})/u))
    .filter(Boolean)
    .flatMap((x) => chunks(x, 2999));
  const first = events[0];
  const title =
    first
      .split(/\s+/)
      .slice(0, 9)
      .join(' ')
      .slice(0, 140)
      .replace(/[.!?;:,]+$/, '') || first.slice(0, 100);
  const summary =
    events.length < 4
      ? events.join(' ')
      : [first, events[Math.floor(events.length / 2)], events.at(-1)].join(' ');
  return {
    title,
    location: '',
    prose: lines.join('\n\n').length <= 40000 ? lines.join('\n\n') : lines.join('\n'),
    summary,
    storySoFar: events.at(-1),
    keyEvents: events.slice(0, 10),
    followUp: [],
  };
}
export function makeSession(data, existing, locale, date, number) {
  const id = 'session-' + number;
  if (
    !Number.isSafeInteger(number) ||
    number < 1 ||
    existing.some((s) => s.id === id || s.sessionNumber === number)
  )
    throw Error('numberTaken');
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !Number.isFinite(Date.parse(date)) ||
    !new Date(date).toISOString().startsWith(date)
  )
    throw Error('invalid');
  const valid = parseProposal(JSON.stringify(data));

  return {
    id,
    date,
    sessionNumber: number,
    shared: false,
    notes: valid.followUp.join('\n'),
    ...Object.fromEntries(sessionFields.map((k) => [k, { [locale]: valid[k] }])),
    keyEvents: valid.keyEvents.map((description) => ({ description: { [locale]: description } })),
  };
}
export function nextSession(existing) {
  let n =
    existing.reduce(
      (n, r) => (Number.isSafeInteger(r.sessionNumber) ? Math.max(n, r.sessionNumber) : n),
      0,
    ) + 1;
  while (existing.some((r) => r.id === 'session-' + n) && Number.isSafeInteger(n)) n++;
  return n;
}
export function chunks(notes, limit = 2600) {
  const parts = [];
  let rest = notes.trim();
  while (rest.length > limit) {
    let at = Math.max(rest.lastIndexOf('\n', limit), rest.lastIndexOf('. ', limit));
    if (at < limit / 2) at = limit - 1;
    if (/[\uD800-\uDBFF]/.test(rest[at])) at--;
    parts.push(rest.slice(0, at + 1));
    rest = rest.slice(at + 1);
  }
  if (rest) parts.push(rest);
  return parts;
}
export function combine(parts) {
  const unique = (key) => [...new Set(parts.flatMap((p) => p[key]))].filter(Boolean);
  return parseProposal(
    JSON.stringify({
      title: parts[0].title,
      summary: unique('summary').join('\n\n'),
      prose: parts.map((p) => p.prose).join('\n\n'),
      location: unique('location').join(' → '),
      storySoFar: unique('storySoFar').join(' '),
      keyEvents: unique('keyEvents'),
      followUp: unique('followUp'),
    }),
  );
}
