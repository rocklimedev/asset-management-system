const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

require.extensions['.ts'] = (module, filename) => {
  const source = filename.endsWith(`${path.sep}lib${path.sep}api.ts`)
    ? 'export const BACKEND = "http://localhost:4000/api";'
    : fs.readFileSync(filename, 'utf8');
  module._compile(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, filename);
};
const { mergeCliqMessages, sendCliqMessage, cliqSessionExpired } = require('../src/components/layout/cliq-mini.api.ts');

test('message history is chronological and overlapping refreshes do not duplicate messages', () => {
  const older = [{ id: 'one', time: 100, text: 'Original' }, { id: 'two', time: 200, text: 'Test' }];
  const latest = [{ id: 'three', time: 300, text: 'New' }, { id: 'two', time: 200, text: 'Updated' }];
  assert.deepEqual(mergeCliqMessages(older, latest).map(m => m.text), ['Original', 'Updated', 'New']);
  assert.equal(cliqSessionExpired(new Error('CLIQ_RECONNECT_REQUIRED')), true);
  assert.equal(cliqSessionExpired(new Error('CLIQ_EXPIRED')), true);
  assert.equal(cliqSessionExpired(new Error('Network unavailable')), false);
});

test('composer sends text and quoted replies as JSON and attachments as multipart, without duplicating the text message', async (t) => {
  global.localStorage = { getItem: () => 'itos-token' };
  t.after(() => { delete global.localStorage; });
  const calls = [];
  t.mock.method(global, 'fetch', async (url, options) => {
    calls.push({ url, options });
    assert.equal(options.headers.Authorization, 'Bearer itos-token');
    return Response.json({ sent: true });
  });
  await sendCliqMessage('personal-session', 'CT_1', ' Hello ', [], '123_4');
  assert.ok(calls[0].url.endsWith('/send'));
  assert.deepEqual(JSON.parse(calls[0].options.body), { session: 'personal-session', chatId: 'CT_1', text: 'Hello', replyTo: '123_4' });
  const file = new File(['test'], 'brief.pdf', { type: 'application/pdf' });
  await sendCliqMessage('personal-session', 'CT_1', 'Caption', [file], '123_4');
  assert.equal(calls.length, 2);
  assert.ok(calls[1].url.endsWith('/attachments'));
  assert.equal(calls[1].options.headers['Content-Type'], undefined);
  const form = calls[1].options.body;
  assert.equal(form.get('session'), 'personal-session');
  assert.equal(form.get('replyTo'), '123_4');
  assert.equal(form.get('text'), 'Caption');
  assert.equal(form.get('files').name, 'brief.pdf');
});
