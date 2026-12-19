require('reflect-metadata');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { CdnService } = require('../dist/modules/cdn/cdn.service');
function service(settings) {
  return new CdnService({ get: (key) => settings[key] });
}
function file(mime = 'application/pdf', data = Buffer.from('%PDF-1.7 test')) {
  return { buffer: data, size: data.length, mimetype: mime };
}
const sharp = require('sharp');
async function png() {
  const buffer = await sharp({
    create: { width: 2, height: 2, channels: 3, background: '#336699' },
  })
    .png()
    .toBuffer();
  return file('image/png', buffer);
}

test('local invoices and legacy images round trip and deletion is idempotent', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'itam-cdn-'));
  try {
    const cdn = service({
      CDN_STORAGE_ROOT: path.join(root, 'images'),
      CDN_PRIVATE_ROOT: path.join(root, 'docs'),
      CDN_PUBLIC_BASE_URL: 'https://cdn.example.com/',
    });
    const input = file();
    const result = await cdn.upload(input, {
      resourceType: 'software',
      resourceId: 'record-1',
      purpose: 'invoice',
    });
    assert.match(result.key, /^private\/software\/record-1\/v2\/invoices\/[a-f0-9-]+\.pdf$/);
    assert.match(result.url, /^\/api\/cdn\/private/);
    assert.throws(() => cdn.buildUrl(result.key), /Private/);
    assert.deepEqual(await cdn.readPrivate(result.key), input.buffer);
    await assert.rejects(fs.readFile(path.join(root, 'images', result.key)), { code: 'ENOENT' });
    const image = await cdn.upload(await png(), { resourceType: 'assets', purpose: 'image' });
    assert.equal(image.url, 'https://cdn.example.com/' + image.key);
    await cdn.deleteFile(result.key);
    await cdn.deleteFile(result.key);
    await assert.rejects(cdn.readPrivate(result.key), /unavailable/);
    await cdn.deleteFile(image.key);
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});
test('rejects spoofed files, oversized uploads, missing files and unsafe keys', async () => {
  const cdn = service({ CDN_PUBLIC_BASE_URL: 'https://cdn.example.com' });
  const options = { resourceType: 'assets', purpose: 'image' };
  await assert.rejects(cdn.upload(undefined, options), /No file/);
  await assert.rejects(cdn.upload(file('image/jpeg'), options), /valid JPEG/);
  await assert.rejects(cdn.upload(file('application/pdf'), options), /valid JPEG/);
  const huge = Buffer.alloc(5 * 1024 * 1024 + 1);
  huge.set([255, 216, 255]);
  await assert.rejects(cdn.upload(file('image/jpeg', huge), options), /size limit/);
  await assert.rejects(
    cdn.upload(file(), { ...options, purpose: 'invoice', resourceType: '../assets' }),
    /Invalid CDN resource/,
  );
  for (const key of [
    '../outside.pdf',
    'assets/../../outside.pdf',
    'C:\\file',
    '/root/file',
    'assets/%2e%2e/file',
    'assets//file',
  ]) {
    await assert.rejects(cdn.deleteFile(key), /Invalid CDN file key/);
  }
});
test('HTTP storage uses configured credentials, raw bytes and idempotent deletes', async () => {
  const oldFetch = global.fetch;
  const calls = [];
  global.fetch = async (url, options) => {
    calls.push({ url, options });
    return { ok: options.method !== 'DELETE', status: options.method === 'DELETE' ? 404 : 201 };
  };
  try {
    const cdn = service({
      CDN_STORAGE_DRIVER: 'http',
      CDN_API_URL: 'https://storage.example.com/objects/',
      CDN_API_TOKEN: 'test-token',
      CDN_PUBLIC_BASE_URL: 'https://cdn.example.com',
    });
    const input = await png();
    const result = await cdn.upload(input, { resourceType: 'assets', purpose: 'image' });
    assert.equal(calls[0].url, 'https://storage.example.com/objects/' + result.key);
    assert.equal(calls[0].options.headers.Authorization, 'Bearer test-token');
    assert.equal(calls[0].options.method, 'PUT');
    assert.deepEqual(Buffer.from(calls[0].options.body), input.buffer);
    await cdn.deleteFile(result.key);
    assert.equal(calls[1].options.method, 'DELETE');
    global.fetch = async () => ({ ok: false, status: 500 });
    await assert.rejects(cdn.deleteFile(result.key), /storage request failed/);
  } finally {
    global.fetch = oldFetch;
  }
});
test('missing credentials and delivery URL fail before storing files', async () => {
  const cdn = service({
    CDN_STORAGE_DRIVER: 'http',
    CDN_PUBLIC_BASE_URL: 'https://cdn.example.com',
  });
  assert.throws(() => cdn.onModuleInit(), /must be configured/);
  assert.throws(() => service({ CDN_STORAGE_DRIVER: 'sftp' }).onModuleInit(), /CDN_BASE_URL/);
  assert.throws(() => service({ NODE_ENV: 'production' }).onModuleInit(), /STORAGE_DRIVER/);
  assert.throws(() => service({ CDN_STORAGE_ROOT: './storage' }).onModuleInit(), /separate/);
});

test('delivery origin, invalid names, fake image headers and standalone ownership', async () => {
  const cdn = service({ CDN_BASE_URL: 'https://media-asset-management.spsyndicate.net/' });
  assert.equal(
    cdn.buildUrl('assets/id/a.png'),
    'https://media-asset-management.spsyndicate.net/uploads/assets/id/a.png',
  );
  assert.throws(() => service({ CDN_BASE_URL: 'https://example.org/uploads' }).onModuleInit());
  const options = { resourceType: 'assets', purpose: 'image' };
  for (const name of ['../a.png', 'folder\\a.jpg', 'a\x00b.png', '..', 'x'.repeat(256)]) {
    await assert.rejects(cdn.upload({ ...(await png()), originalname: name }, options), /filename/);
  }
  await assert.rejects(
    cdn.upload(file('image/jpeg', Buffer.from([255, 216, 255, 0])), options),
    /valid/,
  );
  cdn.assertOwner('standalone/me/assets/v2/images/a.png', 'me');
  for (const key of [
    'standalone/them/a',
    'private/standalone/other/a',
    'assets/me/v2/images/a.png',
    'standalone/me/../other/a',
  ]) {
    assert.throws(() => cdn.assertOwner(key, 'me'));
  }
});
