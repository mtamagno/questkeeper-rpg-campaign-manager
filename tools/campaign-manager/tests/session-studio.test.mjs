import test from 'node:test';
import assert from 'node:assert/strict';
import {
  outline,
  parseProposal,
  makeSession,
  nextSession,
  chunks,
  combine,
  promptFor,
} from '../pilot/scribe.mjs';
import { newDraft, projectDraft, normalizeDraft } from '../pilot/draft.mjs';

const date = '2026-12-14';
const notes = '- La cloche sonne. Mara entre.\n- Le port est vide.';
const proposal = {
  ...outline(notes),
  location: 'Le quai',
  followUp: ['GM_ONLY'],
  shared: true,
  party: true,
  id: 'injected',
  references: ['maps/secret'],
};

test('a session suggestion is text, never an authorization, ID or reference', () => {
  const campaign = newDraft({ languages: ['fr-CA', 'de'], name: 'Lanternes' });
  const parsed = parseProposal(
    '<think>ignore</think>\n```json\n' + JSON.stringify(proposal) + '\n```',
  );
  const session = makeSession(parsed, [], 'fr-CA', date, 1);
  campaign.sessions.push(session);
  assert.equal(session.id, 'session-1');
  assert.equal(session.notes, 'GM_ONLY');
  assert.equal(session.shared, false);
  assert.equal(session.party, undefined);
  assert.equal(session.references, undefined);
  for (const audience of ['party', 'public'])
    assert.equal(projectDraft('test', campaign, audience).sessions.length, 0);
  session.shared = true;
  const bundle = projectDraft('test', campaign);
  const [entry] = bundle.sessions;
  assert.equal(entry.prose['fr-CA'], 'La cloche sonne. Mara entre.\n\nLe port est vide.');
  assert.equal(entry.location['fr-CA'], 'Le quai');
  assert.equal(entry.keyEvents[1].description['fr-CA'], 'Mara entre.');
  assert.equal(bundle.campaign.storySoFar['fr-CA'], 'Le port est vide.');
  assert.doesNotMatch(JSON.stringify(bundle), /GM_ONLY|injected|maps\/secret/);
  const saved = normalizeDraft(campaign);
  saved.sessions[0].summary.de = 'Hafen';
  assert.equal(projectDraft('test', saved).sessions[0].prose.de, 'Hafen');
  delete saved.sessions[0].prose;
  assert.deepEqual(projectDraft('test', saved).sessions[0].prose, saved.sessions[0].summary);
  saved.sessions[0].keyEvents = [{ description: { de: 'Hafen' } }];
  assert.throws(() => normalizeDraft(saved));
});

test('reject malformed or oversized suggestions and conflicting session metadata', () => {
  for (const bad of [
    '{',
    'null',
    '[]',
    JSON.stringify({ ...proposal, summary: ' ' }),
    JSON.stringify({ ...proposal, title: 'x'.repeat(161) }),
    JSON.stringify({ ...proposal, keyEvents: [{}] }),
    JSON.stringify({ ...proposal, followUp: Array(101).fill('X') }),
  ])
    assert.throws(() => parseProposal(bad), /invalidProposal/);
  assert.throws(() => outline('   '), /emptyNotes/);
  const existing = [{ sessionNumber: 3, id: 'session-4' }];
  assert.equal(nextSession(existing), 5);
  for (const n of [0, 1.5, 3, 4])
    assert.throws(() => makeSession(proposal, existing, 'fr', date, n), /numberTaken/);
  assert.throws(() => makeSession(proposal, existing, 'fr', '2026-02-29', 5), /invalid/);
});

test('long notes stay in order and repeated leads merge across scenes', () => {
  const source = 'x'.repeat(2599) + '🌅\n' + notes.repeat(140);
  const parts = chunks(source);
  assert.equal(parts.join(''), source);
  assert.ok(parts.every((s) => s.isWellFormed()));
  const combined = combine([proposal, { ...proposal, prose: 'Fin.', keyEvents: ['Fin.'] }]);
  assert.ok(combined.prose.endsWith('\n\nFin.'));
  assert.deepEqual(combined.followUp, ['GM_ONLY']);
  assert.equal(combined.keyEvents.length, 4);
  const prompt = promptFor(notes, 'fr-CA', 'Chronique');
  assert.match(prompt, /fr-CA/);
  assert.deepEqual(JSON.parse(prompt.split('\n\n').at(-1)), { notes });
});
