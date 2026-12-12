import assert from 'node:assert/strict';
import test from 'node:test';
import {
  arcCompleted,
  campaignTimeline,
} from '../../../src/app/chronicle/utils/campaign-timeline.ts';

const session = (sessionNumber, keyEvents = []) => ({
  id: 's-' + sessionNumber,
  sessionNumber,
  title: { fr: 'Titre ' + sessionNumber },
  keyEvents,
});

test('timeline honors source order within each session and authored boundaries between them', () => {
  const events = [{ description: { fr: 'Le pont' } }, { description: { fr: 'La cloche' } }];
  const arcs = campaignTimeline([session(5), session(3, events), session(0), session(1)], {
    timelineArcs: [
      { startsAtSessionId: 's-3', title: { fr: 'Le passage' } },
      { startsAtSessionId: 's-6', title: { fr: 'À venir' } },
    ],
  });
  assert.deepEqual(
    arcs.map(({ sessions }) => sessions.map(({ sessionNumber }) => sessionNumber)),
    [[0], [1], [3, 5]],
  );
  assert.deepEqual(arcs[2].title, { fr: 'Le passage' });
  assert.deepEqual(arcs[2].sessions[0].keyEvents, events);
});

test('empty campaigns and legacy campaigns work without authored arcs', () => {
  assert.deepEqual(campaignTimeline([], undefined), []);
  const sessions = [session(1), session(2)];
  assert.deepEqual(campaignTimeline(sessions, undefined), [
    { id: 'arc:s-1', title: undefined, sessions },
  ]);
  assert.equal(
    campaignTimeline(sessions, {
      narrativeMood: { phases: [{ startsAtSessionId: 's-2' }] },
    })[1].title.fr,
    sessions[1].title.fr,
  );
});

test('chapter collections only close at published boundaries or by editorial choice', () => {
  const campaign = {
    timelineArcs: [
      { startsAtSessionId: 's-2', title: { fr: 'Deux' } },
      { startsAtSessionId: 's-8', title: { fr: 'Huit' } },
    ],
  };
  const arcs = campaignTimeline([session(1), session(2), session(3)], campaign);
  assert.deepEqual(
    arcs.map((arc) => arcCompleted(arc, arcs, campaign)),
    [true, false],
  );
  assert.equal(arcCompleted(arcs[1], arcs, { epilogueSessionId: 's-3' }), true);
  assert.equal(
    arcCompleted(arcs[0], arcs, { timelineArcs: [{ startsAtSessionId: 's-1', completed: false }] }),
    false,
  );
  assert.equal(
    arcCompleted(arcs[1], arcs, { timelineArcs: [{ startsAtSessionId: 's-2', completed: true }] }),
    true,
  );
});
