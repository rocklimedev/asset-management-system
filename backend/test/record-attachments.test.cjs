require('reflect-metadata');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { RecordAttachmentsService } = require('../dist/modules/assets/record-attachments.service');
const { Asset } = require('../dist/modules/assets/models/asset.model');
const { System } = require('../dist/modules/assets/models/system.model');
test('asset and workstation files persist, append existing invoices, and set asset thumbnails', async () => {
  const oldAsset = Asset.findByPk,
    oldSystem = System.findByPk;
  const writes = [];
  const existing = { id: 'existing', purpose: 'invoice' };
  const record = {
    attachments: [existing],
    update: async (values, options) => {
      assert.ok(options.transaction);
      writes.push(values);
    },
  };
  Asset.findByPk = System.findByPk = async () => record;
  try {
    const tx = { LOCK: { UPDATE: 'UPDATE' } };
    const cdn = {
      upload: async (file, options) => ({
        key: options.resourceType + '/file',
        url: 'https://cdn.example.com/file',
        mimeType: file.mimetype,
        size: file.size,
      }),
    };
    const service = new RecordAttachmentsService({ transaction: async (fn) => fn(tx) }, cdn);
    const file = { originalname: 'invoice.pdf', mimetype: 'application/pdf', size: 10 };
    const invoice = await service.upload('systems', 'system', 'invoice', file);
    assert.equal(invoice.name, 'invoice.pdf');
    assert.equal(invoice.purpose, 'invoice');
    assert.equal(writes[0].attachments[0], existing);
    assert.equal(writes[0].attachments[1], invoice);
    assert.equal(writes[0].imageUrl, undefined);
    const image = await service.upload('assets', 'asset', 'image', {
      ...file,
      mimetype: 'image/png',
    });
    assert.equal(writes[1].imageUrl, image.url);
    assert.equal(writes[1].imageKey, image.key);
    assert.deepEqual(await service.list('systems', 'system'), [existing]);
  } finally {
    Asset.findByPk = oldAsset;
    System.findByPk = oldSystem;
  }
});
test('rejects missing records and invalid resources before uploading', async () => {
  const old = Asset.findByPk;
  Asset.findByPk = async () => null;
  let uploaded = false;
  try {
    const service = new RecordAttachmentsService(
      {},
      {
        upload: async () => {
          uploaded = true;
        },
      },
    );
    await assert.rejects(service.upload('assets', 'missing', 'invoice'), /Record not found/);
    await assert.rejects(service.upload('users', 'id', 'image'), /Invalid attachment resource/);
    await assert.rejects(service.upload('assets', 'id', 'other'), /Choose image or invoice/);
    assert.equal(uploaded, false);
  } finally {
    Asset.findByPk = old;
  }
});
test('database failure removes the newly uploaded object', async () => {
  const old = Asset.findByPk;
  Asset.findByPk = async () => ({ attachments: [] });
  const removed = [];
  try {
    const service = new RecordAttachmentsService(
      {
        transaction: async () => {
          throw new Error('Database failed');
        },
      },
      {
        upload: async () => ({ key: 'assets/new.pdf', url: 'https://cdn.example.com/new.pdf' }),
        cleanup: async (key) => removed.push(key),
      },
    );
    await assert.rejects(service.upload('assets', 'id', 'invoice'), /Database failed/);
    assert.deepEqual(removed, ['assets/new.pdf']);
  } finally {
    Asset.findByPk = old;
  }
});

test('replace commits before deleting, rollback preserves old file, removal checks membership', async (t) => {
  const original = Asset.findByPk;
  t.after(() => {
    Asset.findByPk = original;
  });
  const actions = [];
  const path = (id) => 'assets/asset/v2/images/' + id.repeat(36) + '.png';
  const old = { id: 'one', purpose: 'image', key: path('a'), url: 'https://old.example/a' };
  const legacy = {
    id: 'legacy',
    purpose: 'image',
    key: 'assets/images/legacy.png',
    url: 'https://legacy.example/image',
  };
  const record = {
    attachments: [legacy, old],
    imageKey: old.key,
    update: async (values) => {
      actions.push('update');
      Object.assign(record, values);
    },
  };
  Asset.findByPk = async () => record;
  const service = new RecordAttachmentsService(
    {
      transaction: async (fn) => {
        await fn({ LOCK: { UPDATE: 'update' } });
        actions.push('commit');
      },
    },
    {
      upload: async () => ({ key: path('b'), url: 'https://new.example/b' }),
      cleanup: async (key) => actions.push(key),
      buildUrl: (key) => 'https://new.example/uploads/' + key,
    },
  );
  assert.equal((await service.list('assets', 'asset'))[0].url, legacy.url);
  await assert.rejects(service.upload('assets', 'asset', 'image', {}, 'not-here'), /not found/);
  assert.deepEqual(actions.splice(0), []);
  assert.equal(record.imageKey, old.key);
  const item = await service.upload('assets', 'asset', 'image', {}, old.id);
  assert.deepEqual(actions.splice(0), ['update', 'commit', old.key]);
  assert.equal(record.imageKey, item.key);
  await assert.rejects(service.remove('assets', 'asset', 'other'), /not found/);
  await service.remove('assets', 'asset', item.id);
  assert.deepEqual(actions.splice(0), ['update', 'commit', item.key]);
  assert.equal(record.imageUrl, legacy.url);
  await service.cleanup('assets', 'asset', [
    legacy,
    { key: path('c').replace('/asset/', '/another/') },
  ]);
  assert.deepEqual(actions, []);
});

test('multipart API enforces assets:write, downloads private invoices and scopes attachment IDs', async (t) => {
  const { Module, ValidationPipe } = require('@nestjs/common');
  const { NestFactory, Reflector } = require('@nestjs/core');
  const { RolesGuard } = require('../dist/common/guards/roles.guard');
  const {
    RecordAttachmentsController,
  } = require('../dist/modules/assets/record-attachments.controller');
  const { CdnService } = require('../dist/modules/cdn/cdn.service');
  const fs = require('node:fs/promises');
  const path = require('node:path');
  const { randomUUID } = require('node:crypto');
  const root = await fs.mkdtemp(path.join(require('node:os').tmpdir(), 'cdn-api-'));
  const values = { CDN_STORAGE_DRIVER: 'sftp', CDN_PRIVATE_ROOT: root };
  const cdn = new CdnService({ get: (name) => values[name] });
  const service = new RecordAttachmentsService(
    {
      transaction: async (fn) => fn({ LOCK: { UPDATE: 'update' } }),
    },
    cdn,
  );
  const original = Asset.findByPk;
  const id = randomUUID();
  const record = { attachments: [], update: async (data) => Object.assign(record, data) };
  Asset.findByPk = async (key) => (key === id ? record : { attachments: [] });
  class TestModule {}
  Module({
    controllers: [RecordAttachmentsController],
    providers: [{ provide: RecordAttachmentsService, useValue: service }],
  })(TestModule);
  const app = await NestFactory.create(TestModule, { logger: false, abortOnError: false });
  t.after(async () => {
    Asset.findByPk = original;
    await app.close();
    await fs.rm(root, { recursive: true, force: true });
  });
  app.setGlobalPrefix('api');
  // Simulate the authenticated principal; keep the real RBAC guard and multipart interceptor.
  app.use((req, _res, next) => {
    req.user = {
      permissions: req.headers.authorization === 'Bearer writer' ? ['assets:write'] : [],
    };
    next();
  });
  app.useGlobalGuards(new RolesGuard(new Reflector()));
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }),
  );
  await app.listen(0, '127.0.0.1');
  const base = await app.getUrl();
  const url = base + '/api/record-attachments/assets/' + id;
  const headers = { Authorization: 'Bearer writer' };
  const body = new FormData();
  body.append('purpose', 'invoice');
  body.append('file', new Blob(['%PDF-1.7 private'], { type: 'application/pdf' }), 'bill.pdf');
  assert.equal((await fetch(url, { method: 'POST', body })).status, 403);
  const result = await fetch(url, { method: 'POST', headers, body });
  assert.equal(result.status, 201);
  const file = await result.json();
  assert.equal(file.url, '/api/record-attachments/assets/' + id + '/' + file.id + '/download');
  assert.equal((await fetch(base + file.url)).status, 403);
  assert.equal((await fetch(base + file.url.replace(id, randomUUID()), { headers })).status, 404);
  const download = await fetch(base + file.url, { headers });
  assert.match(download.headers.get('cache-control'), /no-store/);
  assert.equal(await download.text(), '%PDF-1.7 private');
  assert.equal((await fetch(url + '/' + file.id, { method: 'DELETE', headers })).status, 200);
  assert.equal((await fetch(base + file.url, { headers })).status, 404);
  await assert.rejects(cdn.readPrivate(file.key), /unavailable/);
});
