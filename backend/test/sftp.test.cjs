require('reflect-metadata');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { createHash } = require('node:crypto');
const { randomBytes } = require('node:crypto');
const { utils, Server } = require('ssh2');
const { SftpStorage } = require('../dist/modules/cdn/sftp-storage');

const key = 'assets/id/v2/images/12345678-1234-1234-1234-123456789abc.png';
function ephemeralPair() {
  for (let i = 0; i < 5; i++) {
    const pair = utils.generateKeyPairSync('ed25519');
    const parsed = utils.parseKey(pair.private);
    if (
      !(parsed instanceof Error) &&
      parsed.isPrivateKey() &&
      parsed.getPublicSSH().equals(utils.parseKey(pair.public).getPublicSSH())
    )
      return pair;
  }
  throw new Error('Could not create ephemeral SSH fixture.');
}
const host = ephemeralPair();
const pin =
  'SHA256:' +
  createHash('sha256')
    .update(utils.parseKey(host.public).getPublicSSH())
    .digest('base64')
    .replace(/=+$/, '');
function settings() {
  return {
    CDN_SFTP_HOST: '127.0.0.1',
    CDN_SFTP_USERNAME: 'test',
    CDN_SFTP_HOST_KEY_SHA256: pin,
    CDN_SFTP_PASSWORD: ' ' + randomBytes(24).toString('hex') + ' ',
  };
}
const config = (values) => ({ get: (key) => values[key] });

test('SFTP requires an explicit pin, username, password, port and chroot', () => {
  const values = settings();
  for (const field of Object.keys(values))
    assert.throws(() => new SftpStorage(config({ ...values, [field]: '' })), new RegExp(field));
  assert.throws(() => new SftpStorage(config({ ...values, CDN_SFTP_PORT: -1 })), /PORT/);
  assert.throws(
    () => new SftpStorage(config({ ...values, CDN_SFTP_REMOTE_PATH: '/../uploads' })),
    /REMOTE_PATH/,
  );
});

test('loopback SSH verifies Ed25519 pin before password auth and rejects a different pin', async (t) => {
  const values = settings();
  let attempts = 0;
  let authenticated = 0;
  const storage = new Map();
  const server = new Server({ hostKeys: [host.private] }, (client) => {
    client.on('error', () => {});
    client.on('authentication', (ctx) => {
      if (ctx.method !== 'password') return ctx.reject();
      attempts++;
      if (ctx.username !== values.CDN_SFTP_USERNAME || ctx.password !== values.CDN_SFTP_PASSWORD)
        return ctx.reject();
      authenticated++;
      ctx.accept();
    });
    client.on('ready', () =>
      client.on('session', (accept) => {
        accept().on('sftp', (accept) => {
          const sftp = accept();
          sftp.on('LSTAT', (id) => sftp.attrs(id, { mode: 0o40755 }));
          sftp.on('OPEN', (id, name) => {
            storage.set(name, Buffer.alloc(0));
            sftp.handle(id, Buffer.from(name));
          });
          sftp.on('WRITE', (id, handle, offset, bytes) => {
            const name = handle.toString();
            storage.set(name, Buffer.concat([storage.get(name), bytes]));
            sftp.status(id, 0);
          });
          sftp.on('CLOSE', (id) => sftp.status(id, 0));
          sftp.on('RENAME', (id, from, to) => {
            storage.set(to, storage.get(from));
            storage.delete(from);
            sftp.status(id, 0);
          });
          sftp.on('REMOVE', (id, name) => sftp.status(id, storage.delete(name) ? 0 : 2));
        });
      }),
    );
  });
  await new Promise((resolve, reject) =>
    server.once('error', reject).listen(0, '127.0.0.1', resolve),
  );
  t.after(() => server.close());
  values.CDN_SFTP_PORT = server.address().port;
  const adapter = new SftpStorage(config(values));
  const bytes = Buffer.alloc(70000, 42);
  await adapter.put(key, bytes);
  assert.deepEqual(storage.get('/uploads/' + key), bytes);
  assert.equal(storage.size, 1);
  await adapter.delete(key);
  await adapter.delete(key);
  assert.equal(storage.size, 0);
  assert.equal(authenticated, 3);
  const invalid = new SftpStorage(config({ ...values, CDN_SFTP_PASSWORD: 'incorrect' }));
  await assert.rejects(invalid.delete(key), {
    message: 'Image storage unavailable. Please retry.',
  });
  assert.equal(attempts, 4);
  values.CDN_SFTP_HOST_KEY_SHA256 = 'SHA256:' + 'A'.repeat(43);
  await assert.rejects(new SftpStorage(config(values)).delete(key), /unavailable/);
  assert.equal(authenticated, 3);
  assert.equal(attempts, 4);
});

test('uploads publish by rename, clean partial writes, and mask connection errors', async () => {
  const values = settings();
  const calls = [];
  let fail = false;
  const remote = {
    lstat: (_, done) => done(null, { isDirectory: () => true }),
    writeFile: (path, bytes, options, done) => {
      calls.push(['write', path, options.flag]);
      done(fail ? new Error('private diagnostic') : null);
    },
    rename: (from, to, done) => {
      calls.push(['rename', from, to]);
      done();
    },
    unlink: (path, done) => {
      calls.push(['unlink', path]);
      done();
    },
  };
  class Client extends EventEmitter {
    connect(options) {
      assert.deepEqual(options.algorithms.serverHostKey, ['ssh-ed25519']);
      assert.ok(options.readyTimeout);
      this.emit('ready');
    }
    sftp(done) {
      done(null, remote);
    }
    destroy() {}
  }
  const store = new SftpStorage(config(values), () => new Client());
  await store.put(key, Buffer.from('image'));
  assert.match(calls[0][1], /\.part$/);
  assert.equal(calls[0][2], 'wx');
  assert.deepEqual(calls[1], ['rename', calls[0][1], '/uploads/' + key]);
  fail = true;
  await assert.rejects(store.put(key, Buffer.from('image')), /unavailable/);
  assert.deepEqual(calls[3], ['unlink', calls[2][1]]);
  Client.prototype.connect = function () {
    this.emit('error', new Error('secret'));
  };
  await assert.rejects(store.delete(key), { message: 'Image storage unavailable. Please retry.' });
});

test('host key negotiation failure has a safe operator diagnostic and a generic 503', async (t) => {
  const { Logger } = require('@nestjs/common');
  const log = t.mock.method(Logger, 'error', () => {});
  class IncompatibleClient extends EventEmitter {
    connect() {
      this.emit('error', new Error('Handshake failed: no matching host key format (private detail)'));
    }
    destroy() {}
  }
  const store = new SftpStorage(config(settings()), () => new IncompatibleClient());
  await assert.rejects(store.put(key, Buffer.from('image')), error =>
    error.getStatus() === 503 && error.message === 'Image storage unavailable. Please retry.');
  const output = JSON.stringify(log.mock.calls.map(call => call.arguments));
  assert.match(output, /did not offer ssh-ed25519/);
  assert.doesNotMatch(output, /private detail/);
});
