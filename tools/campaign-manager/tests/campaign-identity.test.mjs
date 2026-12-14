import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const app = fs.readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');

test('campaign and entity creation always delegate IDs to the store', () => {
  assert.doesNotMatch(app, /Campaign ID override|form\.get\('id'\)/);
  assert.match(app, /id: creating \? undefined : state\.selectedId/);
  assert.match(app, /const id = original\.id \|\| ''/);
  assert.match(app, /state\.advancedMode && item\.id/);
  assert.match(app, /idInput\.readOnly = true/);
});

test('custom edition is shown only for generic rulesets', () => {
  assert.match(app, /function customEditionField/);
  assert.match(app, /data-custom-edition/);
  assert.match(app, /event\.target\.value !== 'generic'/);
  assert.doesNotMatch(app, /field\('edition', 'System \/ edition'/);
});
