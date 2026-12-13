import { strict as assert } from 'node:assert';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const catalog = JSON.parse(await readFile(new URL('../studio-text.json', import.meta.url), 'utf8'));
const context = vm.createContext({
  studioText: (key) => catalog.en[key],
  escapeHtml: (value) => String(value).replaceAll('<', '&lt;'),
  normalizeLanguageCodes: (value) => value.split(','),
  editorForm: { querySelector: () => null },
});
vm.runInContext(await readFile(new URL('../public/creation.js', import.meta.url), 'utf8'), context);

test('creation review follows the selected locale, escapes drafts and only reveals the cover filename', () => {
  const form = new Map([
    ['defaultLanguage', 'fr-CA'],
    ['languages', 'it,fr-CA'],
    ['loc__name__it', 'Other'],
    ['loc__name__fr-CA', '<test>'],
    ['cover', { name: 'port.png', data: 'secret' }],
  ]);
  const html = context.creationSummary(form);
  assert.match(html, /&lt;test>/);
  assert.doesNotMatch(html, /Other|secret|<test>/);
  assert.match(html, /port.png/);
  assert.match(html, /it, fr-CA/);
});
test('all four steps retain their fields, with the first three transitions separate from saving', () => {
  const html = context.creationJourney([['<input>'], ['<textarea>'], ['<select>'], ['<dl>']]);
  assert.equal(html.match(/data-step=/g).length, 4);
  assert.match(html, /<input>.*<textarea>.*<select>.*<dl>/s);
  let at = 0;
  const journey = { dataset: {}, querySelector: () => journey };
  const fields = { querySelector: () => journey };
  context.fields = fields;
  context.showCreationStep = (index) => {
    at = index;
  };
  journey.querySelector = (selector) => (selector.includes('hidden') ? journey : null);
  for (let i = 0; i < 4; i++) {
    journey.dataset.index = String(at);
    assert.equal(context.advanceCreation(), i !== 3);
    assert.equal(at, Math.min(i + 1, 3));
  }
});
