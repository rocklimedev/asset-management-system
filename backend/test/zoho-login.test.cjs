require('reflect-metadata');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { zohoAuthorization, zohoEmail } = require('../dist/modules/auth/zoho-login');
const { AuthService } = require('../dist/modules/auth/auth.service');
const bcrypt = require('bcrypt');

test('Zoho requests email only and rejects invalid identity claims', async (t) => {
  Object.assign(process.env, {
    ZOHO_CLIENT_ID: 'client', ZOHO_CLIENT_SECRET: 'secret', ZOHO_DATA_CENTER: 'in',
    ZOHO_REDIRECT_URI: 'http://localhost:4000/api/integrations/zoho/auth/callback',
  });
  const url = new URL(zohoAuthorization('state', 'challenge'));
  assert.equal(url.searchParams.get('scope'), 'email');
  assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(url.searchParams.get('state'), 'login.state');
  assert.equal(url.searchParams.get('redirect_uri'), process.env.ZOHO_REDIRECT_URI);
  const claims = { sub: '1', iss: url.host, aud: 'client', exp: Date.now()/1000 + 60,
    email_verified: true, email: 'User@example.com' };
  let overrides = {};
  t.mock.method(global, 'fetch', async (_, options) => {
    assert.equal(options.body.get('code_verifier'), 'verifier');
    assert.equal(options.body.get('redirect_uri'), process.env.ZOHO_REDIRECT_URI);
    const payload = Buffer.from(JSON.stringify({...claims, ...overrides})).toString('base64url');
    return Response.json({id_token: 'header.' + payload + '.signature'});
  });
  assert.equal(await zohoEmail('code', 'verifier'), 'user@example.com');
  for (overrides of [{email_verified:false}, {iss:'invalid'}, {aud:'other'}, {exp:1}])
    await assert.rejects(zohoEmail('code', 'verifier'));
});

test('both methods share active accounts and password login still requires a valid password', async () => {
  const user = { id:'1', status:'ACTIVE', email:'user@example.com', passwordHash:await bcrypt.hash('password',4) };
  const auth = new AuthService({findOne:async () => user}, {signAsync:async () => 'session'});
  assert.deepEqual(await auth.loginWithZoho(user.email), await auth.login(user.email,'password'));
  await assert.rejects(auth.login(user.email,'incorrect'));
  user.status = 'DISABLED';
  await assert.rejects(auth.loginWithZoho(user.email));
});

test('shared callback routes login to the matching frontend and preserves admin states', () => {
  const { ZohoAuthController } = require('../dist/modules/zoho-auth/zoho-auth.controller');
  const controller = new ZohoAuthController({ callback: state => state });
  const state = 'a'.repeat(43);
  assert.equal(controller.callback({ state }), state);
  for (const [api, frontend] of [
    ['http://localhost:4000', 'http://localhost:5173'],
    ['https://asset-api.spsyndicate.net', 'https://itos.spsyndicate.net'],
  ]) {
    process.env.ZOHO_REDIRECT_URI = api + '/api/integrations/zoho/auth/callback';
    let target;
    const response = {
      status(value) { assert.equal(value, 302); return this; },
      location(url) { target = new URL(url); },
    };
    controller.callback({ state: 'login.' + state, code: 'a+b' }, response);
    assert.equal(target.origin + target.pathname, frontend + '/login');
    assert.equal(target.searchParams.get('state'), state);
    assert.equal(target.searchParams.get('code'), 'a+b');
  }
});
