import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

const app = await readFile(new URL('../public/app.js', import.meta.url), 'utf8');
const definitions = ['readAtlasDiscoveries', 'questLocalizedValue', 'localizedFormValue'].map(
  (name) => {
    const start = app.indexOf('function ' + name + '(');
    assert.notEqual(start, -1);
    return app.slice(start, app.indexOf('\n}', start) + 2);
  },
);
const read = runInNewContext(definitions.join('\n') + '\nreadAtlasDiscoveries');
test('map editor appends discoveries, retains previous locales and validates edge positions', () => {
  const original = {
    images: [{ url: 'images/map.png' }],
    discoveries: [{ title: { fr: 'Hier' }, description: { fr: 'Indice' }, sessionId: 's1' }],
  };
  const form = new FormData();
  form.set('atlas0Session', 's1');
  form.set('loc__atlas1Title__en', 'Today');
  form.set('atlas1Session', 's2');
  form.set('atlas1Image', 'images/map.png');
  form.set('atlas1x', '0');
  form.set('atlas1y', '100');
  form.set('atlas1People', 'npc:keeper');
  form.set('atlas1Gallery', 'images/map.png');
  const [old, added] = read(form, original, ['en']);
  assert.equal(old.title.fr, 'Hier');
  assert.equal(added.marker.x, 0);
  assert.equal(added.marker.y, 100);
  assert.equal(added.npcIds[0], 'keeper');
  assert.equal(added.galleryUrls[0], 'images/map.png');
  form.set('atlas1x', '');
  assert.throws(() => read(form, original, ['en']), /coordinates/);
  form.set('atlas1x', '101');
  assert.throws(() => read(form, original, ['en']), /coordinates/);
  const empty = new FormData();
  empty.set('atlas0Session', 's1');
  assert.equal(read(empty, original, ['en']).length, 1);
});
