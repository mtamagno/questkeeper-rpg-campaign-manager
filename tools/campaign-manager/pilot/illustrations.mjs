import { check, Fault } from './accounts.mjs';
import { picture } from './draft.mjs';

// Disabled without operator credentials. Only the reviewed scene leaves the desk.
export function illustrations({ account, token, request = fetch } = {}) {
  const enabled = !!(account && token);
  check((!account && !token) || (enabled && /^[a-f0-9]{32}$/i.test(account)), 'invalid', 400);
  function install({ db, run, one, now }) {
    if (enabled)
      db.exec(
        'CREATE TABLE IF NOT EXISTS art_budget (day TEXT PRIMARY KEY, attempts INTEGER NOT NULL)',
      );
    return {
      after(action, input, result) {
        if (action === 'open' && enabled && result.manage) result.illustration = true;
      },
      actions: {
        reserveArt({ allow, fresh, input }) {
          allow('publish');
          fresh();
          check(enabled && input.confirm === true);
          const day = new Date(now()).toISOString().slice(0, 10);
          run('DELETE FROM art_budget WHERE day<>?', day);
          check(
            (one('SELECT attempts FROM art_budget WHERE day=?', day)?.attempts ?? 0) < 8,
            'artBudget',
            429,
          );
          run(
            'INSERT INTO art_budget VALUES (?,1) ON CONFLICT(day) DO UPDATE SET attempts=attempts+1',
            day,
          );
          return {};
        },
      },
    };
  }
  async function illustrate(desk, key, { slug, revision, prompt, confirm }) {
    check(enabled && confirm === true);
    check(typeof prompt === 'string' && prompt.trim() && prompt.length <= 2048, 'invalid', 400);
    desk.command(key, 'reserveArt', { slug, revision, confirm });
    let png;
    try {
      const response = await request(
        'https://api.cloudflare.com/client/v4/accounts/' +
          account +
          '/ai/run/@cf/black-forest-labs/flux-1-schnell',
        {
          method: 'POST',
          redirect: 'error',
          signal: AbortSignal.timeout(45000),
          headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt: prompt.trim(), steps: 4 }),
        },
      );
      if (!response.ok) throw Error();
      const json = await response.json();
      if (!json.success) throw Error();
      png = await picture(json.result.image);
    } catch {
      throw new Fault('artFailed', 502);
    }
    const current = desk.command(key, 'open', { slug });
    check(current.manage && current.revision === revision, 'conflict', 409);
    return { image: png.toString('base64') };
  }
  return { install, illustrate };
}
