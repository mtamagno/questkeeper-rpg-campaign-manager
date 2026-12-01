const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = (relativePath) => fs.readFileSync(path.join(root, relativePath), 'utf8');
const readJson = (relativePath) => JSON.parse(read(relativePath));

const service = read('src/app/guild/services/offlinePack.service.ts');
const snapshotSection = service.slice(
  service.indexOf('function publicCharacterSnapshot'),
  service.indexOf('function recapSnapshot'),
);
assert.match(service, /offline-packs:v2/);
assert.match(service, /version: 2/);
assert.match(service, /contentLocale/);
assert.match(service, /localeRegistry/);
assert.match(service, /RECENT_RECAP_LIMIT = 3/);
assert.match(service, /localStorage\.setItem/);
assert.match(service, /remove\(campaignId: string\)/);
assert.match(service, /navigator\.serviceWorker\.controller/);
assert.doesNotMatch(
  snapshotSection,
  /privateProfile|password|secretBackstory|dmNotes|equipment|spells/,
);
assert.match(snapshotSection, /publicProfile/);
assert.match(snapshotSection, /classType/);

const template = read('src/app/guild/pages/offline-pack/offline-pack.component.html');
for (const key of ['prepare', 'update', 'remove', 'safeHelp']) {
  assert.match(template, new RegExp(`uiText\\.text\\('offlinePack\\.${key}'`));
}
assert.match(template, /aria-live="polite"/);
assert.match(template, /type="checkbox"/);

const routes = read('src/app/app.routes.ts');
assert.match(
  routes,
  /path: ':campaignId\/offline',\s+pathMatch: 'full',\s+redirectTo: '\/:campaignId\/settings\?section=offline'/,
);

const commandBar = read('src/app/guild/components/site-command-bar/site-command-bar.component.ts');
assert.match(commandBar, /commandCopy\('offline', 'title'\)/);
assert.match(commandBar, /commandCopy\('offline', 'detail'\)/);
assert.match(commandBar, /\/settings\?section=offline/);
assert.match(commandBar, /url\.includes\('\?'\)/);

const settings = read('src/app/guild/pages/user-settings/user-settings.component.html');
assert.match(settings, /id="settings-panel-offline"/);
assert.match(settings, /@if \(activeCampaignId\(\)\) \{\s+<app-offline-pack \/>/);
assert.match(settings, /\[queryParams\]="\{ section: 'offline' \}"/);
assert.match(template, /<h2>\{\{ uiText.text\('offlinePack.title'\)/);
assert.doesNotMatch(template, /<h1/);

const sidebar = read('src/app/guild/components/sidebar/sidebar.component.html');
const uiCatalog = readJson('src/app/guild/i18n/ui.json');
assert.doesNotMatch(sidebar, /sidebar\.offlinePack|'offline'/);
assert.equal(uiCatalog.locales.en.texts.settings.sections.offline.title, 'Offline pack');
assert.equal(uiCatalog.locales.it.texts.settings.sections.offline.title, 'Kit offline');
assert.equal(uiCatalog.locales.en.texts.offlinePack.prepare, 'Prepare for offline');
assert.equal(uiCatalog.locales.it.texts.offlinePack.prepare, 'Prepara per offline');
assert.equal(uiCatalog.locales.en.texts.commandBar.commands.offline.title, 'Offline pack');
assert.equal(uiCatalog.locales.it.texts.commandBar.commands.offline.title, 'Kit offline');

const workerConfig = readJson('ngsw-config.json');
const dataGroups = JSON.stringify(workerConfig.dataGroups);
assert.ok(dataGroups.includes('campaign-directory'));
assert.ok(dataGroups.includes('campaign-public-media'));
assert.ok(!dataGroups.includes('/characters/'), 'Never cache protected character source JSON');
assert.ok(!dataGroups.includes('/sessions/'), 'Recaps must use sanitized snapshots');

const campaignService = read('src/app/guild/services/campaign.service.ts');
const dataService = read('src/app/guild/services/data.service.ts');
assert.match(campaignService, /const CAMPAIGNS_MANIFEST_PATH = 'campaigns\/campaigns\.json'/);
assert.match(campaignService, /versionedCampaignManifestUrl\(forceNetwork\)/);
assert.match(campaignService, /manager-refresh/);
assert.match(campaignService, /: CAMPAIGNS_MANIFEST_PATH;/);
assert.match(dataService, /path\.endsWith\('\/campaign\.json'\)/);

console.log(
  'Offline pack verified: explicit public snapshots, three recent recaps, removable storage and safe media caching.',
);
