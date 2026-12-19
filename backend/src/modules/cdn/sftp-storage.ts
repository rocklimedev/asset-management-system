import { createHash, randomUUID } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import { Logger, ServiceUnavailableException } from '@nestjs/common';
import { Client, ConnectConfig, SFTPWrapper } from 'ssh2';

type Done = (error?: Error | null) => void;
function command(start: (done: Done) => void) {
  return new Promise<void>((resolve, reject) =>
    start((error) => (error ? reject(error) : resolve())),
  );
}

function missing(error: unknown) {
  return (error as { code?: number })?.code === 2;
}

async function checkDirectory(sftp: SFTPWrapper, path: string) {
  await new Promise<void>((resolve, reject) =>
    sftp.lstat(path, (error, stats) => {
      if (error) reject(error);
      else if (!stats.isDirectory()) reject(new Error('Invalid storage directory'));
      else resolve();
    }),
  );
}

export class SftpStorage {
  private readonly options: ConnectConfig;
  private readonly root: string;

  constructor(
    config: ConfigService,
    private readonly clientFactory = () => new Client(),
  ) {
    const required = (name: string) => {
      const value = config.get<string>(name)?.trim();
      if (!value) throw new Error(name + ' is required for SFTP storage.');
      return value;
    };
    const host = required('CDN_SFTP_HOST');
    const username = required('CDN_SFTP_USERNAME');
    const port = Number(config.get('CDN_SFTP_PORT') ?? 22);
    if (!Number.isInteger(port) || port < 1 || port > 65535)
      throw new Error('Invalid CDN_SFTP_PORT');
    this.root = config.get('CDN_SFTP_REMOTE_PATH') ?? '/uploads';
    if (this.root !== '/uploads')
      throw new Error('CDN_SFTP_REMOTE_PATH must be /uploads inside the chroot.');
    const pin = required('CDN_SFTP_HOST_KEY_SHA256');
    if (!/^SHA256:[A-Za-z0-9+/]{43}$/.test(pin))
      throw new Error('Invalid CDN_SFTP_HOST_KEY_SHA256');
    const password = config.get<string>('CDN_SFTP_PASSWORD');
    if (!password?.trim()) throw new Error('CDN_SFTP_PASSWORD is required for SFTP storage.');
    this.options = {
      host,
      port,
      username,
      password,
      authHandler: ['password'],
      readyTimeout: 8000,
      algorithms: { serverHostKey: ['ssh-ed25519'] },
      hostVerifier: (raw: Buffer) =>
        'SHA256:' + createHash('sha256').update(raw).digest('base64').replace(/=+$/, '') === pin,
    };
  }

  private async run(operation: (sftp: SFTPWrapper) => Promise<void>) {
    const client = this.clientFactory();
    let stage = 'SSH connection';
    let timer: NodeJS.Timeout | undefined;
    try {
      await new Promise<void>((resolve, reject) => {
        timer = setTimeout(() => reject(new Error('Timeout')), 20000);
        client.on('error', reject).once('close', () => reject(new Error('Disconnected')));
        client.once('ready', () => {
          stage = 'SFTP subsystem startup';
          client.sftp((error, sftp) => {
            if (error) return reject(error);
            stage = 'remote file operation';
            operation(sftp).then(resolve, reject);
          });
        });
        client.connect(this.options);
      });
    } catch (error) {
      // Never forward raw SSH errors, connection options or remote paths to logs.
      const message = error instanceof Error ? error.message : '';
      const reason = /no matching host key format/i.test(message)
        ? 'Server did not offer ssh-ed25519. Check the SFTP endpoint and SSH host key configuration.'
        : /host denied|host key verification/i.test(message)
          ? 'Host key verification failed. Verify the pinned fingerprint from the server console.'
          : /authentication methods failed/i.test(message)
            ? 'SSH authentication failed.'
            : /timeout|timed out/i.test(message)
              ? 'Operation timed out.'
              : 'Check storage connectivity and permissions.';
      Logger.error('Image storage failed during ' + stage + '. ' + reason, 'CDN');
      throw new ServiceUnavailableException('Image storage unavailable. Please retry.');
    } finally {
      clearTimeout(timer);
      client.destroy();
    }
  }

  private async directory(sftp: SFTPWrapper, key: string, create: boolean) {
    let dir = this.root;
    await checkDirectory(sftp, dir);
    for (const segment of key.split('/').slice(0, -1)) {
      dir += '/' + segment;
      try {
        await checkDirectory(sftp, dir);
      } catch (error) {
        if (!create || !missing(error)) throw error;
        // Another request may have created it concurrently. Always recheck type.
        await command((done) => sftp.mkdir(dir, { mode: 0o755 }, done)).catch(() => undefined);
        await checkDirectory(sftp, dir);
      }
    }
  }

  private validate(key: string) {
    if (
      !/^(?:[a-zA-Z0-9][a-zA-Z0-9_-]{0,99}\/)+v2\/images\/[a-f0-9-]{36}\.(jpg|png|webp)$/.test(
        key,
      ) ||
      key.startsWith('private/')
    )
      throw new Error('Invalid SFTP image key.');
  }

  async put(key: string, data: Buffer) {
    this.validate(key);
    const target = this.root + '/' + key;
    const temp = target.slice(0, target.lastIndexOf('/') + 1) + '.' + randomUUID() + '.part';
    let started = false;
    try {
      await this.run(async (sftp) => {
        await this.directory(sftp, key, true);
        started = true;
        await command((done) => sftp.writeFile(temp, data, { flag: 'wx', mode: 0o644 }, done));
        await command((done) => sftp.rename(temp, target, done));
      });
    } catch (error) {
      if (started) {
        await this.remove(key, temp).catch(() =>
          Logger.warn('SFTP staging cleanup pending: ' + temp.split('/').pop(), 'CDN'),
        );
      }
      throw error;
    }
  }

  private async remove(key: string, target: string) {
    await this.run(async (sftp) => {
      try {
        await this.directory(sftp, key, false);
        await command((done) => sftp.unlink(target, done));
      } catch (error) {
        if (!missing(error)) throw error;
      }
    });
  }

  async delete(key: string) {
    this.validate(key);
    return this.remove(key, this.root + '/' + key);
  }
}
