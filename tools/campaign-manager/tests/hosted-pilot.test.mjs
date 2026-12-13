import test from 'node:test';
import assert from 'node:assert/strict';
import { openDesk } from '../pilot/accounts.mjs';
import { deskServer } from '../pilot/server.mjs';

test('one-time browser exchange binds browser state and PKCE without handing off provider tokens', async (t) => {
  const desk = openDesk(':memory:');
  const origin = 'https://desk.invalid';
  let verifier;
  const server = deskServer(desk, {
    origin,
    clientId: 'client',
    clientSecret: 'server-only',
    accounts: new Set(['99']),
    request: async (url, options) => {
      if (url.endsWith('/user')) return Response.json({ id: 99 });
      verifier = options.body.get('code_verifier');
      return Response.json({ access_token: 'provider-only' });
    },
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => {
    server.close();
    desk.close();
  });
  const get = (path, headers = {}, opts = {}) =>
    fetch('http://127.0.0.1:' + server.address().port + path, {
      redirect: 'manual',
      headers,
      ...opts,
    });
  const start = await get('/login');
  const params = new URL(start.headers.get('location')).searchParams;
  const callback = '/callback?code=ok&state=' + params.get('state');
  const proof = { cookie: start.headers.get('set-cookie').split(';')[0] };
  assert.equal((await get(callback)).status, 401);
  const login = await get(callback, proof);
  assert.equal(login.status, 303);
  assert.equal((await get(callback, proof)).status, 401);
  assert.equal(
    params.get('code_challenge'),
    Buffer.from((await import('../pilot/accounts.mjs')).hash(verifier), 'hex').toString(
      'base64url',
    ),
  );
  const cookie = login.headers.get('set-cookie');
  assert.doesNotMatch(cookie, /provider-only|server-only/);
  const post = (o) =>
    get(
      '/desk',
      { cookie: cookie.split(';')[0], origin: o, 'Content-Type': 'application/json' },
      { method: 'POST', body: '{"action":"home"}' },
    );
  assert.equal((await post('https://other.invalid')).status, 403);
  assert.equal((await post(origin)).status, 200);
});

test('roles reverse per campaign, invitations expire and transfer precedes erasure', (t) => {
  let time = Date.now();
  const desk = openDesk(':memory:', { now: () => time });
  t.after(() => desk.close());
  const login = (id) => desk.login('github:' + id);
  let a = login(1),
    b = login(2);
  const call = (key, action, slug, extra = {}) =>
    desk.command(key, action, {
      slug,
      revision: desk.command(key, 'home').tables.find((x) => x.slug === slug)?.revision,
      ...extra,
    });
  const person = (k) => desk.command(k, 'home').person;
  const invite = (key, other, slug) =>
    call(key, 'invite', slug, { recipient: person(other), role: 'player' });
  for (const [key, other, slug] of [
    [a, b, 'river'],
    [b, a, 'moon'],
  ]) {
    call(key, 'create', slug);
    const ticket = invite(key, other, slug);
    assert.throws(() => call(key, 'join', slug, ticket));
    call(key, 'cancelInvite', slug, { recipient: person(other) });
    assert.throws(() => call(other, 'join', slug, ticket));
    const valid = invite(key, other, slug);
    call(other, 'join', slug, valid);
    assert.throws(() => call(other, 'join', slug, valid));
    assert.throws(() => call(other, 'delete', slug, { confirm: slug }));
  }
  assert.throws(() => call(a, 'erase'));
  call(b, 'remove', 'moon', { recipient: person(a) });
  const expired = invite(b, a, 'moon');
  time += 25 * 3600000;
  assert.throws(() => desk.command(a, 'home'), /signin/);
  a = login(1);
  b = login(2);
  assert.throws(() => call(a, 'join', 'moon', expired));
  call(a, 'transfer', 'river', { recipient: person(b) });
  call(b, 'accept', 'river');
  call(a, 'erase');
  assert.throws(() => desk.command(a, 'home'));
  assert.ok(desk.command(b, 'home').tables.every((x) => x.role === 'owner'));
});
