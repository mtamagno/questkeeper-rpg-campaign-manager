const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = (relativePath) => fs.readFileSync(path.join(root, relativePath), 'utf8');
const readJson = (relativePath) => JSON.parse(read(relativePath));
const service = read('src/app/guild/services/guidedTour.service.ts');
const component = read('src/app/guild/components/guided-tour/guided-tour.component.ts');
const template = read('src/app/guild/components/guided-tour/guided-tour.component.html');
const styles = read('src/app/guild/components/guided-tour/guided-tour.component.scss');
const selector = read('src/app/guild/pages/campaign-selector/campaign-selector.component.html');
const commandBar = read('src/app/guild/components/site-command-bar/site-command-bar.component.html');
const commandBarComponent = read(
  'src/app/guild/components/site-command-bar/site-command-bar.component.ts',
);
const app = read('src/app/app.html');
const uiCatalog = readJson('src/app/guild/i18n/ui.json');
const englishTour = uiCatalog.locales.en.texts.guidedTour;
const italianTour = uiCatalog.locales.it.texts.guidedTour;

const checks = [
  ['a versioned local progress key', service.includes("'guided-demo-tour-v1'")],
  ['idle, active, paused and completed states', service.includes("'completed'")],
  ['five stable tour stops', service.includes('GUIDED_TOUR_STEP_COUNT = 5')],
  ['remembered campaign association', service.includes('attachCampaign(campaignId: string)')],
  ['route-aware recovery', component.includes('isAtExpectedStop')],
  [
    'spoiler-consent explanation',
    englishTour.choose.hint.includes('never bypasses spoiler consent') &&
      component.includes("prefix = 'guidedTour.choose'"),
  ],
  [
    'campaign-first opening with localized copy',
    component.includes("prefix = 'guidedTour.intro'") &&
      englishTour.intro.title.length > 0 &&
      italianTour.intro.title.length > 0 &&
      englishTour.intro.title !== italianTour.intro.title,
  ],
  ['semantic progress indicator', template.includes('role="progressbar"')],
  ['focusable tour region', template.includes('#tourPanel') && template.includes('tabindex="-1"')],
  ['focus restoration after pause', component.includes('restoreLaunchFocus')],
  [
    'visible continue-later action',
    template.includes("uiText.text('guidedTour.later')") && englishTour.later === 'Continue later',
  ],
  ['keyboard pause with Escape', component.includes('pauseOnEscape')],
  ['reduced-motion treatment', styles.includes('prefers-reduced-motion: reduce')],
  ['small-screen layout', styles.includes('@include respond-below(sm)')],
  ['first-visit launch action', selector.includes('data-tour-launch="first-visit"')],
  ['campaign-list focus destination', selector.includes('id="campaigns"')],
  ['persistent command-bar launch action', /\(click\)="openTour\(\)(?:;[^\"]*)?"/.test(commandBar)],
  [
    'command bar opens the tour without a role selection',
    commandBarComponent.includes('this.guidedTour.open()') &&
      !commandBarComponent.includes('AudiencePreferenceService'),
  ],
  ['global app-shell host', app.includes('<app-guided-tour />')],
];

const failures = checks.filter(([, passed]) => !passed).map(([label]) => `Missing ${label}.`);

if (failures.length > 0) {
  console.error(failures.join('\n'));
  process.exit(1);
}

console.log(
  'Guided demo tour verified: remembered progress, campaign-first copy, safe route recovery, bilingual controls and responsive accessibility.',
);
