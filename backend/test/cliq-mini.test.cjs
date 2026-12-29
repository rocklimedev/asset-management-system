require('reflect-metadata');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { CliqMiniController } = require('../dist/modules/zoho-auth/cliq-mini.controller');
const { ZohoTokenService } = require('../dist/modules/zoho-auth/zoho-token.service');
const { ZohoAuthController } = require('../dist/modules/zoho-auth/zoho-auth.controller');
test('personal Cliq authorization, callback, isolated session and channel feed', async (t) => {
  Object.assign(process.env, {
    ZOHO_CLIENT_ID: 'test',
    ZOHO_CLIENT_SECRET: 'secret',
    ZOHO_DATA_CENTER: 'in',
    ZOHO_ORGANIZATION_ID: '123',
    APP_PUBLIC_URL: 'http://localhost:5173',
    ZOHO_REDIRECT_URI: 'http://localhost:4000/api/integrations/zoho/auth/callback',
    ZOHO_TOKEN_ENCRYPTION_KEY: '12'.repeat(32),
  });
  const tokens = new ZohoTokenService({});
  tokens.tokenRequest = async () => ({ access_token: 'private-token', expires_in: 3600 });
  const mini = new CliqMiniController(tokens);
  const state = 'a'.repeat(43);
  const url = new URL(mini.start({ state, challenge: state }).url);
  assert.equal(url.searchParams.get('scope'), 'ZohoCliq.Chats.READ');
  new ZohoAuthController({}).callback(
    { state: url.searchParams.get('state'), code: 'a+b' },
    {
      redirect(status, href) {
        assert.equal(status, 303);
        assert.equal(
          href,
          'http://localhost:5173/cliq-mini-callback.html#state=' + state + '&code=a%2Bb',
        );
      },
    },
  );
  const { session } = await mini.exchange({ id: 'one' }, { code: 'code', verifier: state });
  assert.ok(!session.includes('private-token'));
  const input = { session, view: 'channel' };
  await assert.rejects(mini.feed({ id: 'two' }, input), /CLIQ_EXPIRED/);
  t.mock.method(global, 'fetch', async (url, options) => {
    assert.equal(new URL(url).searchParams.get('type'), 'channel');
    assert.equal(options.headers.Authorization, 'Bearer private-token');
    return Response.json({
      chats: [
        { chat_id: '1', name: 'Team', last_message_info: { content: { text: 'Hi' } } },
        { removed: true },
      ],
    });
  });
  const { items } = await mini.feed({ id: 'one' }, input);
  assert.equal(items.length, 1);
  assert.equal(items[0].preview, 'Hi');
});
