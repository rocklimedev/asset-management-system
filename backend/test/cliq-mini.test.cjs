require('reflect-metadata');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { CliqMiniController } = require('../dist/modules/zoho-auth/cliq-mini.controller');
const { ZohoTokenService } = require('../dist/modules/zoho-auth/zoho-token.service');
const { ZohoAuthController } = require('../dist/modules/zoho-auth/zoho-auth.controller');
const { ZohoAuthService } = require('../dist/modules/zoho-auth/zoho-auth.service');
const { requireOAuthConfig, REQUIRED_SCOPES, REQUIRED_CLIQ_MINI_SCOPES } = require('../dist/modules/zoho-auth/zoho-oauth.config');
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
  assert.equal(url.searchParams.get('scope'), REQUIRED_CLIQ_MINI_SCOPES.join(','));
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
  t.mock.method(global, 'fetch', async (url, options) => {
    assert.equal(options.headers.Authorization, 'Bearer private-token');
    if (new URL(url).pathname === '/oauth/user/info') return Response.json({ ZUID: '789' });
    assert.equal(new URL(url).pathname, '/api/v3/channels');
    assert.equal(new URL(url).searchParams.get('joined'), 'true');
    return Response.json({
      data: [
        { chat_id: '1', name: 'Team', last_message_info: { content: { text: 'Hi' } } },
        { removed: true },
      ],
    });
  });
  const { session } = await mini.exchange({ id: 'one' }, { code: 'code', verifier: state });
  assert.ok(!session.includes('private-token'));
  const input = { session, view: 'channel' };
  await assert.rejects(mini.feed({ id: 'two' }, input), /CLIQ_EXPIRED/);
  const { items } = await mini.feed({ id: 'one' }, input);
  assert.equal(items.length, 1);
  assert.equal(items[0].preview, 'Hi');
});

test('personal Cliq OAuth does not require the organization ID and uses its own configurable scopes', async (t) => {
  Object.assign(process.env, {
    ZOHO_CLIENT_ID: ' client ',
    ZOHO_CLIENT_SECRET: ' secret ',
    ZOHO_DATA_CENTER: 'in',
    ZOHO_REDIRECT_URI: 'http://localhost:4000/api/integrations/zoho/auth/callback',
    ZOHO_TOKEN_ENCRYPTION_KEY: '12'.repeat(32),
    ZOHO_ADDITIONAL_SCOPES: 'ZohoMail.messages.READ',
    ZOHO_CLIQ_MINI_SCOPES: 'ZohoCliq.Chats.READ, ZohoCliq.Chats.UPDATE, ZohoCliq.Chats.READ',
  });
  delete process.env.ZOHO_ORGANIZATION_ID;
  delete process.env.APP_PUBLIC_URL;
  const tokens = new ZohoTokenService({});
  const mini = new CliqMiniController(tokens);
  const state = 'a'.repeat(43);
  const url = new URL(mini.start({ state, challenge: state }).url);
  assert.equal(url.searchParams.get('client_id'), 'client');
  assert.equal(url.searchParams.get('scope'), [...REQUIRED_CLIQ_MINI_SCOPES, 'ZohoCliq.Chats.UPDATE'].join(','));
  assert.throws(() => requireOAuthConfig(), /ZOHO_ORGANIZATION_ID/);
  const status = await new ZohoAuthService({ one: async () => undefined }, tokens).status();
  assert.deepEqual(status.requiredScopes, [...REQUIRED_SCOPES, 'ZohoMail.messages.READ']);
  assert.deepEqual(status.miniScopes, [...REQUIRED_CLIQ_MINI_SCOPES, 'ZohoCliq.Chats.UPDATE']);
  assert.match(status.configurationIssues.join(' '), /ZOHO_ORGANIZATION_ID/);
  assert.deepEqual(status.miniConfigurationIssues, []);
  assert.ok(!JSON.stringify(status).includes('secret'));
  new ZohoAuthController({}).callback({ state: 'mini.' + state, code: 'code' }, {
    redirect(code, href) {
      assert.equal(code, 303);
      assert.equal(new URL(href).origin, 'http://localhost:5173');
    },
  });
  t.mock.method(global, 'fetch', async (url, options) => {
    if (url.endsWith('/oauth/user/info')) return Response.json({ ZUID: 789 });
    assert.equal(url, 'https://accounts.zoho.in/oauth/v2/token');
    assert.equal(options.body.get('client_secret'), 'secret');
    return Response.json({ access_token: 'personal-token', expires_in: 3600 });
  });
  assert.ok((await mini.exchange({ id: 'one' }, { code: 'code', verifier: state })).session);
  delete process.env.ZOHO_CLIENT_ID;
  assert.throws(() => mini.start({ state, challenge: state }), /ZOHO_CLIENT_ID/);
});

test('conversation history normalizes messages and ownership, sends replies, attachments and downloads with the personal token', async (t) => {
  Object.assign(process.env, { ZOHO_CLIENT_ID: 'client', ZOHO_CLIENT_SECRET: 'secret', ZOHO_DATA_CENTER: 'in',
    ZOHO_REDIRECT_URI: 'http://localhost:4000/api/integrations/zoho/auth/callback', ZOHO_TOKEN_ENCRYPTION_KEY: '12'.repeat(32) });
  const tokens = new ZohoTokenService({});
  const mini = new CliqMiniController(tokens);
  const session = tokens.crypto().encrypt(JSON.stringify({ token: 'personal-token', expires: Date.now() + 60000, zuid: '789', dc: 'in' }), 'mini:one');
  const legacy = tokens.crypto().encrypt(JSON.stringify({ token: 'old', expires: Date.now() + 60000 }), 'mini:one');
  const user = { id: 'one' }, chatId = 'CT_123_456', base = { session, chatId };
  const file = { id: 'file123', name: 'test.pdf', dimensions: { size: 9 } };
  const original = { id: '200_2', time: 200, sender: { id: '789', name: 'Me' }, type: 'file', content: { comment: 'See this', file } };
  const requests = [];
  t.mock.method(global, 'fetch', async (url, options) => {
    const parsed = new URL(url);
    requests.push({ parsed, options });
    assert.equal(options.headers.Authorization, 'Bearer personal-token');
    assert.equal(options.redirect, 'error');
    if (parsed.pathname === `/api/v2/chats/${chatId}/messages`) {
      assert.equal(parsed.searchParams.get('limit'), '50');
      if (parsed.searchParams.get('totime') === '5000') return Response.json({ data: Array.from({ length: 50 }, (_, i) => ({ id: `older_${i}`, time: 5000 - i * 10, sender: { id: '123', name: 'Other' }, content: { text: 'Earlier' } })) });
      return Response.json({ data: [original, { id: '100%1', time: 100, sender: { id: '123', name: 'Other' }, type: 'text', content: { text: 'Hello' } }] });
    }
    if (parsed.pathname === `/api/v3/chats/${chatId}/messages`) {
      assert.deepEqual(JSON.parse(options.body), { text: 'Reply', reply_to: '100%1', sync_message: true, mark_as_read: true });
      return Response.json({ message_id: '300_3' });
    }
    if (parsed.pathname === '/api/v3/attachments' && options.method === 'POST') {
      assert.equal(options.body.get('chat_ids'), chatId);
      assert.equal(options.body.get('reply_to'), '100%1');
      assert.deepEqual(JSON.parse(options.body.get('comments')), ['Caption', '']);
      const files = options.body.getAll('files');
      assert.equal(files.length, 2);
      assert.equal(files[0].name, 'test.pdf');
      assert.equal(await files[0].text(), 'file data');
      return new Response(null, { status: 204 });
    }
    if (parsed.pathname === `/api/v2/chats/${chatId}/messages/200_2`) return Response.json({ data: original });
    if (parsed.pathname === '/api/v2/files/file123') return new Response('file data');
    throw Error('Unexpected URL');
  });
  await assert.rejects(mini.history({ id: 'two' }, base), /CLIQ_EXPIRED/);
  await assert.rejects(mini.history(user, { ...base, session: legacy }), /CLIQ_RECONNECT_REQUIRED/);
  const history = await mini.history(user, base);
  assert.deepEqual(history.messages.map(m => [m.id, m.mine, m.text]), [['100%1', false, 'Hello'], ['200_2', true, 'See this']]);
  assert.deepEqual(history.messages[1].files, [{ id: 'file123', name: 'test.pdf', size: 9 }]);
  assert.equal(history.nextBefore, null);
  await mini.history(user, { ...base, before: 99 });
  assert.equal(requests.at(-1).parsed.searchParams.get('totime'), '99');
  const older = await mini.history(user, { ...base, before: 5000 });
  assert.equal(older.messages.length, 50);
  assert.equal(older.messages[0].time, 4510);
  assert.equal(older.nextBefore, 4509);
  assert.deepEqual(await mini.send(user, { ...base, text: '  Reply ', replyTo: '100%1' }), { sent: true });
  await assert.rejects(mini.send(user, { ...base, text: '   ' }), /Enter a message/);
  const upload = { originalname: 'test.pdf', mimetype: 'application/pdf', size: 9, buffer: Buffer.from('file data') };
  assert.deepEqual(await mini.attach(user, { ...base, text: 'Caption', replyTo: '100%1' }, [upload, upload]), { sent: true });
  await assert.rejects(mini.attach(user, base, []), /Select/);
  await assert.rejects(mini.attach(user, base, [{ ...upload, size: 11 * 1024 * 1024 }]), /10 MB/);
  const stream = await mini.download(user, { ...base, messageId: '200_2', fileId: 'file123', name: 'test.pdf' });
  assert.equal(stream.getHeaders().type, 'application/octet-stream');
  const chunks = [];
  for await (const chunk of stream.getStream()) chunks.push(chunk);
  assert.equal(Buffer.concat(chunks).toString(), 'file data');
  await assert.rejects(mini.download(user, { ...base, messageId: '200_2', fileId: 'not-in-message', name: 'x.pdf' }), /not found/);
});
