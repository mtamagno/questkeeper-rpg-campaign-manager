const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const selector = 'src/app/guild/pages/campaign-selector/campaign-selector.component';
const template = read(selector + '.html');
const component = read(selector + '.ts');
const catalog = JSON.parse(read('src/app/guild/i18n/ui.json'));

assert.ok(template.indexOf('id="campaigns"') < template.indexOf('data-tour-launch='));
assert.ok(template.includes('(click)="selectCampaign(campaign)"'));
assert.ok(template.includes('[href]="managerDemoUrl"'));
assert.ok(!template.includes('data-journey='));
assert.ok(!component.includes('AudiencePreferenceService'));
assert.ok(component.includes('this.consentService.hasConsent(campaign.id)'));
assert.ok(component.includes('this.consentService.grantConsent(campaign.id)'));
for (const locale of ['en', 'it']) {
  assert.ok(catalog.locales[locale].texts.campaignSelector.managerDemo);
}
console.log(
  'Campaign-first entry verified: direct selection, spoiler consent, optional tour and Manager demo.',
);
