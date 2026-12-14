import { CreateMLCEngine, prebuiltAppConfig } from './web-llm.js';
import { schema, chunks, parseProposal, combine, directions } from './scribe.mjs';
self.onmessage = async ({ data: { text, locale, instructions } }) => {
  try {
    const gpu = await navigator.gpu?.requestAdapter();
    if (!gpu) throw Error('gpu');
    const precision = gpu.features.has('shader-f16') ? 'f16' : 'f32';
    const id = 'Qwen3-1.7B-q4' + precision + '_1-MLC';
    const entry = prebuiltAppConfig.model_list.find((m) => m.model_id === id);
    const model = {
      ...entry,
      model_lib: entry.model_lib.replace('/main/', '/b8abdcc3cf23f1ad9ad72c865377d246961ffdc4/'),
    };
    const engine = await CreateMLCEngine(id, {
      appConfig: { model_list: [model] },
      initProgressCallback: (r) =>
        self.postMessage({ step: 'loadingModel', progress: Math.round(100 * r.progress) }),
    });
    const pieces = chunks(text),
      results = [];
    for (const [index, notes] of pieces.entries()) {
      self.postMessage({ step: 'writing', part: index + 1, total: pieces.length });
      const result = await engine.chat.completions.create({
        messages: [
          { role: 'system', content: directions(locale, instructions) },
          {
            role: 'user',
            content: JSON.stringify({ part: index + 1, parts: pieces.length, notes }),
          },
        ],
        temperature: 0.25,
        max_tokens: 1750,
        extra_body: { enable_thinking: false },
        response_format: { type: 'json_object', schema: JSON.stringify(schema) },
      });
      results.push(parseProposal(result.choices[0].message.content));
    }
    self.postMessage({ proposal: combine(results) });
  } catch {
    self.postMessage({ error: 'aiFailed' });
  }
};
