import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPair, SignJWT } from 'jose';
import { openDesk } from '../pilot/accounts.mjs';
import { deskServer } from '../pilot/server.mjs';

const origin = 'https://desk.invalid',
  googleClientId = 'sample.apps.googleusercontent.com',
  accounts = new Set(['99', '88']);
const options = { accounts, googleClientId, googleUsers: new Set(['22']) };
test('Google validates a browser-bound single-use signed assertion and preserves the existing owner', async (t) => {
  const { privateKey, publicKey } = await generateKeyPair('RS256');
  const desk = openDesk(':memory:', options);
  const server = deskServer(desk, {
    ...options,
    origin,
    clientId: 'client',
    clientSecret: 'fixture',
    googleKeys: publicKey,
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => {
    server.close();
    desk.close();
  });
  const call = (path, cookie = '', input, site = origin) =>
    fetch('http://127.0.0.1:' + server.address().port + path, {
      redirect: 'manual',
      headers: { cookie, origin: site, 'Content-Type': 'application/json' },
      method: input ? 'POST' : 'GET',
      body: JSON.stringify(input),
    });
  const home = (key) => desk.command(key, 'home');
  const owner = desk.login('github:99');
  desk.command(owner, 'create', { slug: 'harbour' });
  const begin = async (key, overrides = {}) => {
    const cookie = key ? '__Host-desk=' + key : '';
    const response = key
      ? await call('/desk', cookie, { action: 'linkGoogle', input: { confirm: true } })
      : await call('/login/google');
    const url = new URL(key ? (await response.json()).url : response.headers.get('location'));
    assert.equal(url.origin, 'https://accounts.google.com');
    const q = url.searchParams;
    assert.equal(q.get('scope'), 'openid');
    assert.equal(q.get('redirect_uri'), origin + '/callback/google');
    const token = await new SignJWT({
      nonce: q.get('nonce'),
      iss: 'https://accounts.google.com',
      aud: googleClientId,
      sub: '99',
      ...overrides,
    })
      .setProtectedHeader({ alg: 'RS256' })
      .setIssuedAt()
      .setExpirationTime('5m')
      .sign(privateKey);
    const proof = response.headers.get('set-cookie').split(';')[0];
    return (other = cookie, site = origin) =>
      call('/callback/google', proof + '; ' + other, { token, state: q.get('state') }, site);
  };
  assert.equal((await (await begin())()).status, 403);
  for (const wrong of [
    { nonce: 'wrong' },
    { iss: 'https://other.invalid' },
    { aud: 'other' },
    { azp: 'other' },
  ]) {
    assert.equal((await (await begin(null, wrong))()).status, 401);
  }
  const other = desk.login('github:88');
  assert.equal((await (await begin(owner))('__Host-desk=' + other)).status, 401);
  const link = await begin(owner);
  assert.equal((await link()).status, 200);
  assert.equal((await link()).status, 401);
  assert.equal((await (await begin(other))()).status, 409);
  const sign = await begin();
  assert.equal((await sign('', 'https://other.invalid')).status, 403);
  const result = await sign();
  assert.equal(result.status, 200);
  assert.equal((await sign()).status, 401);
  const key = result.headers
    .getSetCookie()
    .find((s) => s.startsWith('__Host-desk='))
    .split(';')[0]
    .split('=')[1];
  assert.equal(home(key).person, home(owner).person);
  assert.equal(home(key).tables[0].role, 'owner');
  assert.throws(() => desk.command(key, 'unlinkGoogle', { confirm: true }));
  desk.command(owner, 'unlinkGoogle', { confirm: true });
  assert.throws(() => home(key));
  assert.equal(home(owner).google, 'available');
  assert.equal((await (await begin())()).status, 403);
  assert.equal((await (await begin(null, { sub: '22' }))()).status, 200);
});
test('Google login is optional and cannot be supplied through the GitHub identity path', (t) => {
  const desk = openDesk(':memory:', { accounts });
  t.after(() => desk.close());
  assert.throws(() => desk.login('google:99'));
  assert.throws(() => desk.acceptGoogle('99'));
  assert.equal(desk.command(desk.login('github:99'), 'home').google, undefined);
});
