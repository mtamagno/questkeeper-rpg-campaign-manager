const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = (...segments) => fs.readFileSync(path.join(root, ...segments), 'utf8');
const homepage = {
  ts: read('src', 'app', 'guild', 'pages', 'homepage', 'homepage.component.ts'),
  html: read('src', 'app', 'guild', 'pages', 'homepage', 'homepage.component.html'),
  scss: read('src', 'app', 'guild', 'pages', 'homepage', 'homepage.component.scss'),
};
const overview = {
  ts: read(
    'src',
    'app',
    'chronicle',
    'pages',
    'campaign-overview',
    'campaign-overview.component.ts',
  ),
  html: read(
    'src',
    'app',
    'chronicle',
    'pages',
    'campaign-overview',
    'campaign-overview.component.html',
  ),
};
const sidebar = read('src', 'app', 'guild', 'components', 'sidebar', 'sidebar.component.html');
const commandBar = read(
  'src',
  'app',
  'guild',
  'components',
  'site-command-bar',
  'site-command-bar.component.ts',
);
const briefRoot = ['src', 'app', 'chronicle', 'components', 'game-night-brief'];
const brief = {
  ts: read(...briefRoot, 'game-night-brief.component.ts'),
  html: read(...briefRoot, 'game-night-brief.component.html'),
  scss: read(...briefRoot, 'game-night-brief.component.scss'),
};
const catalog = JSON.parse(read('src', 'app', 'guild', 'i18n', 'ui.json'));

function assert(condition, message) {
  if (!condition) {
    throw new Error(`Campaign hierarchy verification failed: ${message}`);
  }
}

for (const contract of [
  'readonly brief',
  'sortedSessions()',
  'session.keyEvents.at(-1)',
  'campaign.storySoFar',
  'selectedCharacter.publicProfile.bonds',
  'const selectedCharacter = this.myCharacter.character();',
  'latestSessionDate: session.date',
]) {
  assert(brief.ts.includes(contract), `missing derived-data contract: ${contract}`);
}

assert(
  !/dataService\.characters\(\)(?:\.find|\[)/.test(brief.ts),
  'the shared briefing must not infer a personal character from the party roster',
);

for (const contract of [
  'aria-labelledby="game-night-brief-title"',
  '<ul class="game-night-brief__steps">',
  "'campaign', 'story', item.latestSessionId",
  "'/', cId, 'maps'",
  "'/', cId, 'party', item.characterId",
  "'campaign', 'story-so-far'",
  "uiText.text('chronicle.brief.eyebrow')",
  "uiText.text('chronicle.brief.title')",
  "'/', cId, 'party', character.id",
  '[attr.datetime]="item.latestSessionDate"',
]) {
  assert(brief.html.includes(contract), `missing accessible brief contract: ${contract}`);
}

assert(
  overview.ts.includes('GameNightBriefComponent') &&
    overview.html.includes('<app-game-night-brief [(tableMode)]="tableMode" />'),
  'the campaign chronicle must own the game-night brief',
);
assert(
  sidebar.includes("uiText.text('sidebar.sessionChronicles')") &&
    catalog.locales.en.texts.sidebar.sessionChronicles === 'Session Chronicles' &&
    catalog.locales.it.texts.sidebar.sessionChronicles === 'Cronache delle sessioni',
  'the sidebar must expose the chronicle under the same name as its page',
);
assert(
  catalog.locales.en.texts.chronicle.brief.eyebrow === 'Before the session' &&
    catalog.locales.it.texts.chronicle.brief.eyebrow === 'Brief prima della sessione',
  'the brief must retain both catalog-backed locale labels',
);
assert(
  commandBar.includes("commandCopy('chronicles', 'detail')") &&
    catalog.locales.en.texts.commandBar.commands.chronicles.detail ===
      'Briefing and key events' &&
    catalog.locales.it.texts.commandBar.commands.chronicles.detail ===
      'Briefing ed eventi chiave',
  'the command palette must explain what the chronicle contains',
);

for (const forbidden of [
  'homepage__brief',
  'homepage__trail',
  'homepage__player-hub',
  'homepage__nav-card',
]) {
  assert(!homepage.html.includes(forbidden), `campaign home still contains ${forbidden}`);
}

for (const route of ["'party'", "'npcs'", "'campaign'", "'maps'"]) {
  assert(homepage.html.includes(route), `homepage metric is missing route ${route}`);
}
assert(
  (homepage.html.match(/class="homepage__metric"/g) ?? []).length === 4,
  'homepage must expose exactly four clickable primary metrics',
);
assert(
  !homepage.ts.includes('JourneyMemoryService'),
  'personal reading memory must stay in the global command palette',
);

assert(
  brief.scss.includes('repeat(auto-fit, minmax(min(100%, 12.5rem), 1fr))'),
  'the brief must size the grid with and without a personal card',
);
assert(
  brief.html.includes("uiText.text('characterUi.party.myCharacter')") &&
    brief.html.includes('fragment="game-night-objectives"'),
  'personal selection and the offline print destination must be explicit',
);
assert(
  /&__metric[\s\S]*?&:focus-visible/.test(homepage.scss),
  'clickable metrics must expose a visible keyboard focus state',
);

console.log(
  'Campaign hierarchy verified: focused cover, four linked metrics, explicit personal selection and responsive evidence cards.',
);
