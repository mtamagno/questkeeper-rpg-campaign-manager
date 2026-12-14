import { createRemoteJWKSet, jwtVerify } from 'jose';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { check, Fault, secret, hash } from './accounts.mjs';

const runtime = new URL(import.meta.resolve('@mlc-ai/web-llm'));
const ui = new Map(
  [
    'index.html',
    'desk.js',
    'google-return.js',
    'google-signin.png',
    'desk.css',
    'labels.json',
    'coast.svg',
    'scribe.mjs',
    'scribe-worker.mjs',
  ].map((name) => [name, readFileSync(new URL(name, import.meta.url))]),
);
ui.set('entity-identity.mjs', readFileSync(new URL('../entity-identity.mjs', import.meta.url)));
const mime = {
  html: 'text/html',
  js: 'text/javascript',
  mjs: 'text/javascript',
  svg: 'image/svg+xml',
  png: 'image/png',
  css: 'text/css',
  json: 'application/json',
};
const cookie = (req, name) =>
  req.headers.cookie
    ?.split(';')
    .map((x) => x.trim())
    .find((x) => x.startsWith(name + '='))
    ?.slice(name.length + 1);
const setCookie = (name, value, age) =>
  name + '=' + value + '; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=' + age;
function redirect(res, url) {
  res.writeHead(303, { Location: url });
  res.end();
}
export function deskServer(
  desk,
  {
    dispatch = {},
    readerOrigin,
    origin,
    clientId,
    clientSecret,
    googleClientId,
    googleKeys = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs')),
    accounts,
    request = fetch,
    prepare = async (_, input) => input,
    reader = () => false,
    admit = () => {},
  },
) {
  check(
    origin === new URL(origin).origin &&
      new URL(origin).protocol === 'https:' &&
      clientId &&
      clientSecret &&
      accounts.size,
  );
  const callback = origin + '/callback';
  const pending = new Map();
  const googleCallback = origin + '/callback/google';
  function startLogin(res, provider, linkKey) {
    const time = Date.now();
    for (const [id, p] of pending) if (p.end <= time) pending.delete(id);
    check(pending.size < 128, 'busy', 429);
    const state = secret(),
      proof = secret(),
      verifier = secret();
    pending.set(state, {
      provider,
      proof: hash(proof),
      verifier,
      end: time + 600000,
      link: linkKey ? hash(linkKey) : null,
    });
    res.setHeader('Set-Cookie', setCookie('__Host-proof', proof, 600));
    return { state, verifier };
  }
  function consume(req, provider, state) {
    const challenge = pending.get(state);
    check(
      challenge &&
        challenge.provider === provider &&
        challenge.end > Date.now() &&
        challenge.proof === hash(cookie(req, '__Host-proof') || ''),
      'signin',
      401,
    );
    pending.delete(state);
    return challenge;
  }
  function googleUrl(res, key) {
    const { state, verifier } = startLogin(res, 'google', key);
    const params = new URLSearchParams({
      client_id: googleClientId,
      redirect_uri: googleCallback,
      response_type: 'id_token',
      scope: 'openid',
      nonce: verifier,
      state,
      prompt: 'select_account',
    });
    return 'https://accounts.google.com/o/oauth2/v2/auth?' + params;
  }
  async function json(url, opts) {
    const r = await request(url, {
      ...opts,
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
      headers: { Accept: 'application/json', ...opts.headers },
    });
    check(r.ok, 'signin', 401);
    return r.json();
  }
  let active = 0;
  return createServer(async (req, res) => {
    let counted = false;
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'; img-src 'self' data: blob:",
    );
    try {
      const url = new URL(req.url, origin),
        path = url.pathname;
      const key = cookie(req, '__Host-desk');
      if (req.method === 'GET') {
        if (path === '/health') {
          res.end('ok');
          return;
        }
        if (path === '/providers') {
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ google: !!googleClientId }));
          return;
        }
        if (googleClientId && path === '/login/google') return redirect(res, googleUrl(res));
        if (googleClientId && path === '/callback/google') {
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.setHeader(
            'Content-Security-Policy',
            "default-src 'none'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'",
          );
          res.end(
            '<!doctype html><meta charset="utf-8"><title>QuestKeeper</title><script src="/google-return.js"></script>',
          );
          return;
        }
        if (path === '/login') {
          const { state, verifier } = startLogin(res, 'github');
          const params = new URLSearchParams({
            client_id: clientId,
            redirect_uri: callback,
            state,
            code_challenge: createHash('sha256').update(verifier).digest('base64url'),
            code_challenge_method: 'S256',
            scope: '',
          });
          return redirect(res, 'https://github.com/login/oauth/authorize?' + params);
        }
        if (path === '/callback') {
          const state = url.searchParams.get('state'),
            code = url.searchParams.get('code'),
            challenge = consume(req, 'github', state);
          check(code, 'signin', 401);
          const grant = await json('https://github.com/login/oauth/access_token', {
            method: 'POST',
            body: new URLSearchParams({
              code,
              client_id: clientId,
              client_secret: clientSecret,
              redirect_uri: callback,
              code_verifier: challenge.verifier,
            }),
          });
          check(grant.access_token, 'signin', 401);
          const { id } = await json('https://api.github.com/user', {
            headers: { Authorization: 'Bearer ' + grant.access_token },
          });
          check(Number.isSafeInteger(id) && accounts.has(String(id)));
          const token = desk.login('github:' + id);
          res.setHeader('Set-Cookie', [
            setCookie('__Host-desk', token, 28800),
            setCookie('__Host-proof', '', 0),
          ]);
          return redirect(res, '/');
        }
        if (readerOrigin && /^\/published\/[a-z0-9-]+$/.test(path))
          return redirect(res, readerOrigin + '/' + path.split('/')[2]);
        if (await reader({ path, res, key, desk, req })) return;
        const name = path === '/' ? 'index.html' : path.slice(1);
        if (name === 'web-llm.js') {
          desk.command(key, 'home');
          res.setHeader('Content-Type', 'text/javascript');
          res.end(readFileSync(runtime));
          return;
        }
        if (name === 'scribe-worker.mjs') {
          res.setHeader(
            'Content-Security-Policy',
            "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self' https://huggingface.co https://*.huggingface.co https://*.hf.co https://raw.githubusercontent.com",
          );
        }
        check(ui.has(name), 'missing', 404);
        res.setHeader('Content-Type', mime[name.split('.').at(-1)] + '; charset=utf-8');
        res.end(ui.get(name));
        return;
      }
      check(
        req.method === 'POST' &&
          (path === '/desk' || (googleClientId && path === '/callback/google')) &&
          req.headers.origin === origin &&
          req.headers['content-type'] === 'application/json',
      );
      const returning = path === '/callback/google';
      if (!returning) admit(desk.command(key, 'home').person);
      check(active < 3, 'busy', 429);
      active++;
      counted = true;
      let size = 0;
      const buffers = [];
      for await (const part of req) {
        size += part.length;
        check(size <= (returning ? 16384 : 24000000), 'quota', 413);
        buffers.push(part);
      }
      const body = JSON.parse(Buffer.concat(buffers).toString('utf8'));
      if (returning) {
        const challenge = consume(req, 'google', body.state);
        check(!challenge.link || challenge.link === hash(key || ''), 'signin', 401);
        const { payload } = await jwtVerify(body.token, googleKeys, {
          algorithms: ['RS256'],
          audience: googleClientId,
          issuer: ['https://accounts.google.com', 'accounts.google.com'],
          requiredClaims: ['sub', 'exp', 'iat', 'nonce'],
          maxTokenAge: '10 minutes',
          clockTolerance: 5,
        }).catch(() => {
          throw new Fault('signin', 401);
        });
        check(
          payload.nonce === challenge.verifier &&
            payload.aud === googleClientId &&
            (!payload.azp || payload.azp === googleClientId),
          'signin',
          401,
        );
        const session = desk.acceptGoogle(payload.sub, challenge.link ? key : undefined);
        const cookies = [setCookie('__Host-proof', '', 0)];
        if (session) cookies.push(setCookie('__Host-desk', session, 28800));
        res.setHeader('Set-Cookie', cookies);
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ linked: !!challenge.link }));
        return;
      }
      const { action, input = {} } = body;
      check(
        typeof action === 'string' && input && typeof input === 'object' && !Array.isArray(input),
        'invalid',
        400,
      );
      if (action === 'linkGoogle') {
        check(
          googleClientId &&
            input.confirm === true &&
            desk.command(key, 'home').google === 'available',
        );
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ url: googleUrl(res, key) }));
        return;
      }
      const result = Object.hasOwn(dispatch, action)
        ? await dispatch[action](desk, key, input)
        : desk.command(key, action, await prepare(action, input, desk, key));
      if (['logout', 'erase'].includes(action))
        res.setHeader('Set-Cookie', setCookie('__Host-desk', '', 0));
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(result));
    } catch (e) {
      if (res.headersSent) {
        res.destroy();
        return;
      }
      const error = e instanceof Fault ? e : new Fault('invalid', 400);
      res.writeHead(error.status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: error.message }));
    } finally {
      if (counted) active--;
    }
  });
}
