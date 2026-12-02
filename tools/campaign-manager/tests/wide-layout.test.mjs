import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('Manager and Companion use centered wide shells without widening prose or dialogs', async () => {
  const [manager, appShell, commandBar, selector, tokens] = await Promise.all([
    readFile('tools/campaign-manager/public/styles.css', 'utf8'),
    readFile('src/app/app.scss', 'utf8'),
    readFile('src/app/guild/components/site-command-bar/site-command-bar.component.scss', 'utf8'),
    readFile('src/app/guild/pages/campaign-selector/campaign-selector.component.scss', 'utf8'),
    readFile('src/styles/_tokens.scss', 'utf8'),
  ]);

  assert.match(manager, /max-width: 1920px/);
  assert.match(manager, /@media \(min-width: 1600px\)/);
  assert.match(manager, /overflow-x: hidden/);
  assert.match(manager, /max-width: 1560px/);
  assert.match(tokens, /--qk-shell-width: 120rem/);
  assert.match(appShell, /width: min\(100%, var\(--qk-shell-width\)\)/);
  assert.match(appShell, /margin-inline: auto/);
  assert.match(commandBar, /width: min\(100%, var\(--qk-shell-width\)\)/);
  assert.match(selector, /max-width: var\(--qk-content-width\)/);
  assert.doesNotMatch(appShell, /display: contents/);
});
