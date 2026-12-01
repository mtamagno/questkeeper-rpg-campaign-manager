import { randomUUID } from 'node:crypto';
import { buildImagePromptPlan } from './ai-service.mjs';
import { isRemoteProvider, REMOTE_PROVIDER_REGISTRY } from './ai-providers.mjs';

const expiresAfter = 15 * 60 * 1000;
const maxPending = 12;
/** Same count as the session image renderer. */
const sessionImageLimit = 2;

export function createSessionArtworkWorkflow({ plan, render, save, now = Date.now }) {
  const pending = new Map();

  function defer(job, stage, input) {
    for (const [token, entry] of pending) {
      if (entry.expiresAt <= now()) pending.delete(token);
    }
    if (pending.size >= maxPending) pending.delete(pending.keys().next().value);

    const token = randomUUID();
    const engine = job.engines[stage];
    pending.set(token, { job, stage, expiresAt: now() + expiresAfter });
    return {
      imagePrompts: job.prompts ?? [],
      generatedImages: [],
      pendingArtwork: {
        token,
        stage,
        provider: REMOTE_PROVIDER_REGISTRY[engine.provider].label,
        model: engine.model,
        input,
      },
    };
  }

  async function run(job, config, confirmedStage) {
    const { campaign, draft, notes, language, engines } = job;
    let prompts = job.prompts;
    if (!prompts) {
      if (isRemoteProvider(engines.imagePrompt.provider) && confirmedStage !== 'imagePrompt') {
        return defer(
          job,
          'imagePrompt',
          buildImagePromptPlan({ campaign, draft, notes, language }),
        );
      }
      const result = await plan({
        config,
        campaign,
        draft,
        notes,
        language,
        selection: engines.imagePrompt,
      });
      prompts = result.prompts.slice(0, sessionImageLimit);
    }

    if (!prompts.length) return { imagePrompts: [], generatedImages: [] };
    if (isRemoteProvider(engines.image.provider) && confirmedStage !== 'image') {
      return defer(
        { ...job, prompts },
        'image',
        prompts.map(({ prompt }) => prompt),
      );
    }

    const result = await render({
      config,
      prompts,
      selection: engines.image,
      limit: sessionImageLimit,
    });
    return { imagePrompts: prompts, generatedImages: await save(job, result.images) };
  }

  return {
    start: run,
    async continue(campaignId, { token, decision }, config) {
      const item = pending.get(token);
      if (!item || item.expiresAt <= now() || item.job.campaignId !== campaignId) {
        throw new Error(
          'This illustration preview expired. Process the notes again to get a new preview.',
        );
      }
      if (!['approve', 'reject'].includes(decision))
        throw new Error('Choose an illustration review action.');
      pending.delete(token);
      if (decision === 'reject') return { imagePrompts: [], generatedImages: [] };
      return run(item.job, config, item.stage);
    },
  };
}
