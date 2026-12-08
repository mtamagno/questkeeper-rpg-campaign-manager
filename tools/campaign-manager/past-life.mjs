import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { knowledgeAt } from './event-assertions.mjs';
import { exportLegacy } from './character-legacy.mjs';

const hash = (v) => createHash('sha256').update(JSON.stringify(v)).digest('hex');
const present = (v) => typeof v === 'string' && v.trim().length > 0;
const escape = (v) =>
  String(v).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
/** Source-side manifest only. Grants are per contribution, recipient and content revision. */
export function pastLife(ledger, selection) {
  const { viewer, cutoff, locale, destination, system, portableId } = selection;
  if (!/^character:[a-z0-9][a-z0-9-]*$/.test(viewer) || !present(destination) || !present(locale))
    throw Error('Choose a character, language and destination.');
  const visible = new Map();
  knowledgeAt(ledger, viewer, cutoff, (id, fact) => visible.set(id, fact));
  const sources = new Map(ledger.events.flatMap((e) => e.assertions.map((c) => [c.id, c])));
  const rows = [],
    preview = [];
  for (const item of selection.items) {
    const fact = visible.get(item.claimId);
    if (!fact) continue;
    const c = sources.get(item.claimId);
    const text = typeof fact.statement === 'string' ? fact.statement : fact.statement[locale];
    if (!present(text)) continue;
    if (!Array.isArray(item.additionalAuthors ?? []))
      throw Error('Additional authors must be a list.');
    const contributors = [...new Set([c.author, ...(item.additionalAuthors ?? [])])];
    if (
      !contributors.every(present) ||
      !present(item.credit) ||
      !present(item.title) ||
      !present(item.license)
    )
      throw Error('Credit, authors, title and permission are required.');
    const audience = [c.audience, c.source.audience].some((a) => a.startsWith('character:'))
      ? 'character-private'
      : [c.audience, c.source.audience].includes('party')
        ? 'party'
        : 'public';
    const revision = hash([
      viewer,
      destination,
      portableId,
      item.claimId,
      text,
      item.title,
      item.kind,
      item.credit,
      item.license,
      contributors,
      audience,
      item.alt ?? null,
      item.image ?? null,
    ]);
    const approved =
      contributors.every((author) =>
        item.grants?.some(
          (g) => g.author === author && g.revision === revision && g.allow === true,
        ),
      ) && !item.grants?.some((g) => g.revision === revision && g.allow === false);
    preview.push({
      title: item.title,
      text,
      contributors,
      audience,
      destination,
      revision,
      approved,
      selected: item.selected === true,
      credit: item.credit,
      license: item.license,
      alt: item.alt ?? null,
      image: item.image ?? null,
    });
    if (item.selected !== true || !approved) continue;
    const row = {
      kind: item.kind,
      title: item.title,
      text,
      credit: item.credit,
      license: item.license,
      selected: true,
      owned: true,
      reuse: 'permitted',
      otherPartyConsent: true,
    };
    rows.push(row);
    if (item.image) {
      if (!present(item.alt)) throw Error('Approved media requires alternative text.');
      rows.push({ ...row, kind: 'portrait', text: item.alt, image: item.image });
    }
  }
  return {
    preview,
    archive: rows.length ? exportLegacy({ version: 1, system, portableId, rows }) : null,
  };
}
export function pastLifePage(archive) {
  const entries = (archive?.records ?? []).map((r) => {
    const alt = escape(r.text);
    const media =
      r.kind === 'portrait'
        ? '<img alt="' +
          alt +
          '" src="data:image/' +
          (r.image.startsWith('iVBOR') ? 'png' : r.image.startsWith('/9j/') ? 'jpeg' : 'webp') +
          ';base64,' +
          escape(r.image) +
          '">'
        : '<p>' + alt + '</p>';
    return (
      '<article><h2>' +
      escape(r.title) +
      '</h2>' +
      media +
      '<p>' +
      escape(r.credit) +
      ' · ' +
      escape(r.license) +
      '</p></article>'
    );
  });
  return (
    '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Past life</title><style>body{font:1.15rem/1.6 system-ui;max-width:62ch;margin:auto;padding:1.25rem}img{max-width:100%}article{border-top:1px solid;padding-block:1rem}</style><main><h1>Past life</h1><p>Inherited recollections from an earlier campaign.</p>' +
    entries.join('') +
    '</main></html>'
  );
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [action, ledgerFile, selectionFile, out] = process.argv.slice(2);
    const read = async (p) => JSON.parse(await readFile(p, 'utf8'));
    const result = pastLife(await read(ledgerFile), await read(selectionFile));
    if (action === 'preview') console.log(JSON.stringify(result.preview, null, 2));
    else if (action === 'page' || action === 'pack') {
      if (action === 'pack' && !result.archive) throw Error('No approved records');
      const content =
        action === 'page' ? pastLifePage(result.archive) : JSON.stringify(result.archive, null, 2);
      await writeFile(out, content, { flag: 'wx', mode: 0o600 });
    } else throw Error('Use preview, pack or page.');
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
