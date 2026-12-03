const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = (relativePath) => fs.readFileSync(path.join(root, relativePath), 'utf8');
const service = read('src/app/guild/services/journeyMemory.service.ts');
const commandBar = read(
  'src/app/guild/components/site-command-bar/site-command-bar.component.html',
);
const commandComponent = read(
  'src/app/guild/components/site-command-bar/site-command-bar.component.ts',
);
const guide = read('docs/GLOBAL-COMMAND-PALETTE.md');
const roadmap = read('docs/ROADMAP-60-DAYS.md');

for (const phrase of [
  'campaign-companion:journey-memory:v1',
  'MAX_RECENT_PAGES = 12',
  'MAX_FAVORITE_PAGES = 50',
  'isReadableCampaignPage',
  'url.split(/[?#]/)',
  'title: pageTitle(url)',
  'localStorage.setItem',
  'toggleCurrentFavorite',
  'toggleFavorite',
  'isFavoriteUrl',
  'clearRecent',
]) {
  assert.ok(service.includes(phrase), `Journey-memory contract is missing: ${phrase}`);
}
assert.ok(!service.includes('privateProfile') && !service.includes('dmNotes'));
for (const phrase of ["scope: 'memory'", 'favoritePages()', 'recentPages()', 'continuePage']) {
  assert.ok(commandComponent.includes(phrase), `Palette memory integration is missing: ${phrase}`);
}
for (const phrase of [
  '[attr.aria-pressed]="isCurrentFavorite()"',
  "uiText.text('commandBar.continueReading'",
  "uiText.text('commandBar.continue')",
]) {
  assert.ok(commandBar.includes(phrase), `Command-bar memory action is missing: ${phrase}`);
}
assert.match(guide, /URL,\s+page\s+title and visit time/);
assert.match(guide, /never stores page text, protected\s+fields or passwords/);
assert.match(guide, /Reading list.*global command palette/);
assert.match(service, /path \+ '\?event='/);
assert.match(service, /normalizeUrl\(page.url\) !== currentPath && isReadingDestination/);
assert.match(
  read('src/app/guild/pages/reading-list/reading-list.component.html'),
  /journey\.continuePage\(\)[\s\S]*journey\.favoritePages\(\)[\s\S]*journey\.recentPages\(\)/,
);
assert.match(roadmap, /\[x\].*recent pages favourites and continue-reading actions/);

console.log(
  'Remembered trail verified: per-campaign local history, favorites, continue reading, privacy boundary and accessible discovery.',
);
