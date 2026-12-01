import assert from 'node:assert/strict';
import test from 'node:test';
import { createSessionArtworkWorkflow } from '../session-artwork-review.mjs';

const remote = {
  imagePrompt: { provider: 'xai', model: 'grok' },
  image: { provider: 'openai', model: 'gpt-image' },
};
const job = {
  campaignId: 'original-demo',
  campaign: { campaign: { name: { it: 'Contea' } } },
  draft: { title: 'The orchard', summary: 'A new chapter.', prose: 'A pale blossom opens.' },
  notes: 'The young tree was blooming in the orchard.',
  language: 'it',
  engines: remote,
};

test('remote illustration stages disclose their actual inputs before each one-use approval', async () => {
  const calls = [];
  const workflow = createSessionArtworkWorkflow({
    async plan() {
      calls.push('plan');
      return { prompts: [{ prompt: 'A pale blossom on black paper' }] };
    },
    async render({ prompts }) {
      calls.push('render');
      assert.deepEqual(prompts, [{ prompt: 'A pale blossom on black paper' }]);
      return { images: [{ dataUrl: 'draft image' }] };
    },
    async save() {
      calls.push('save');
      return [{ path: 'image.webp' }];
    },
  });
  const first = await workflow.start(job, {});
  assert.equal(first.pendingArtwork.stage, 'imagePrompt');
  assert.match(first.pendingArtwork.input, /A pale blossom opens/);
  assert.deepEqual(calls, []);
  const approval = { token: first.pendingArtwork.token, decision: 'approve' };
  await assert.rejects(workflow.continue('other', approval, {}), /expired/);
  const second = await workflow.continue(job.campaignId, approval, {});
  await assert.rejects(workflow.continue(job.campaignId, approval, {}), /expired/);
  assert.deepEqual(calls, ['plan']);
  assert.deepEqual(second.pendingArtwork.input, ['A pale blossom on black paper']);
  const result = await workflow.continue(
    job.campaignId,
    {
      token: second.pendingArtwork.token,
      decision: 'approve',
    },
    {},
  );
  assert.deepEqual(result.generatedImages, [{ path: 'image.webp' }]);
  assert.deepEqual(calls, ['plan', 'render', 'save']);
});

test('reject and provider failure never save draft illustrations', async () => {
  const workflow = createSessionArtworkWorkflow({
    async plan() {
      return { prompts: [{ prompt: 'Scene' }] };
    },
    async render() {
      throw new Error('Provider failed');
    },
    async save() {
      assert.fail('must not save');
    },
  });
  const initial = await workflow.start(job, {});
  assert.deepEqual(
    await workflow.continue(
      job.campaignId,
      {
        token: initial.pendingArtwork.token,
        decision: 'reject',
      },
      {},
    ),
    { imagePrompts: [], generatedImages: [] },
  );
  await assert.rejects(
    workflow.start(
      {
        ...job,
        engines: { imagePrompt: { provider: 'ollama' }, image: { provider: 'comfyui' } },
      },
      {},
    ),
    /Provider failed/,
  );
});
