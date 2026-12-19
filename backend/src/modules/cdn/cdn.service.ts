import {
  Logger,
  ForbiddenException,
  NotFoundException,
  BadRequestException,
  Injectable,
  InternalServerErrorException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import * as fs from 'fs/promises';
import sharp from 'sharp';
import { SftpStorage } from './sftp-storage';
import * as path from 'path';

export interface CdnUploadFile {
  buffer: Buffer;
  mimetype: string;
  size: number;
  originalname?: string;
}
export interface CdnUploadOptions {
  resourceType: string;
  resourceId?: string;
  ownerId?: string;
  purpose: 'image' | 'invoice' | 'document';
}
export interface CdnUploadResult {
  key: string;
  url: string;
  mimeType: string;
  size: number;
}
const IMAGE_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};
const DOCUMENT_TYPES: Record<string, string> = { ...IMAGE_TYPES, 'application/pdf': 'pdf' };
export const CDN_MAX_FILE_SIZE = 10 * 1024 * 1024;

@Injectable()
export class CdnService {
  constructor(private readonly config: ConfigService) {}

  private sftp?: SftpStorage;

  onModuleInit() {
    const driver = this.provider;
    if (this.config.get('NODE_ENV') === 'production' && !this.config.get('CDN_STORAGE_DRIVER'))
      throw new Error('CDN_STORAGE_DRIVER is required in production.');
    this.buildUrl('check.jpg');
    const roots = [this.storageRoot, this.privateRoot].map((root) => root + path.sep);
    if (roots[0].startsWith(roots[1]) || roots[1].startsWith(roots[0]))
      throw new Error('CDN_PRIVATE_ROOT and CDN_STORAGE_ROOT must be separate directories.');
    if (driver === 'sftp') this.sftp = new SftpStorage(this.config);
    if (driver === 'http') this.httpEndpoint();
  }

  private get privateRoot() {
    return path.resolve(this.config.get<string>('CDN_PRIVATE_ROOT') || './storage/private');
  }

  private get storageRoot(): string {
    return path.resolve(this.config.get<string>('CDN_STORAGE_ROOT') || './storage/cdn');
  }
  private get provider(): string {
    const provider = this.config.get<string>('CDN_STORAGE_DRIVER') || 'local';
    if (!['local', 'sftp', 'http'].includes(provider)) {
      throw new InternalServerErrorException('Unsupported CDN storage driver.');
    }
    return provider;
  }
  private segment(value: string): string {
    if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,99}$/.test(value)) {
      throw new BadRequestException(
        'Invalid CDN resource type or ID. Use letters, numbers, underscores or hyphens.',
      );
    }
    return value;
  }
  private validateKey(key: string): string {
    if (
      !key ||
      key.length > 1024 ||
      !key.split('/').every((part) => /^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test(part))
    ) {
      throw new BadRequestException('Invalid CDN file key.');
    }
    return key;
  }
  private localPath(key: string): string {
    this.validateKey(key);
    const root = key.startsWith('private/') ? this.privateRoot : this.storageRoot;
    const target = path.resolve(root, key.replace(/^private\//, ''));
    const relative = path.relative(root, target);
    if (relative.startsWith('..') || path.isAbsolute(relative))
      throw new BadRequestException('Invalid CDN file key.');
    return target;
  }
  buildUrl(key: string): string {
    this.validateKey(key);
    if (key.startsWith('private/'))
      throw new BadRequestException('Private files have no public URL.');
    const origin = this.config.get<string>('CDN_BASE_URL');
    const base = origin
      ? origin.replace(/\/+$/, '') + '/uploads'
      : this.config.get<string>('CDN_PUBLIC_BASE_URL') ||
        (this.provider === 'local' && this.config.get('NODE_ENV') !== 'production'
          ? 'http://localhost:4000/uploads'
          : '');
    if (!base || (this.provider === 'sftp' && !origin))
      throw new Error('CDN_BASE_URL is required.');
    let url: URL;
    try {
      url = new URL(base);
    } catch {
      throw new InternalServerErrorException('Invalid CDN base URL.');
    }
    if (
      !['http:', 'https:'].includes(url.protocol) ||
      (origin && url.pathname !== '/uploads') ||
      ((this.provider !== 'local' || this.config.get('NODE_ENV') === 'production') &&
        url.protocol !== 'https:') ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    ) {
      throw new InternalServerErrorException('Invalid CDN base URL.');
    }
    return base.replace(/[/]+$/, '') + '/' + key;
  }
  private matchesContent(buffer: Buffer, mime: string): boolean {
    if (mime === 'image/jpeg') return buffer.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));
    if (mime === 'image/png')
      return buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    if (mime === 'image/webp')
      return (
        buffer.subarray(0, 4).toString() === 'RIFF' && buffer.subarray(8, 12).toString() === 'WEBP'
      );
    if (mime === 'application/pdf') return buffer.subarray(0, 5).toString() === '%PDF-';
    return false;
  }
  private httpEndpoint() {
    const endpoint = this.config.get<string>('CDN_API_URL');
    const token = this.config.get<string>('CDN_API_TOKEN');
    if (!endpoint || !token)
      throw new InternalServerErrorException(
        'CDN_API_URL and CDN_API_TOKEN must be configured for HTTP storage.',
      );
    let url: URL;
    try {
      url = new URL(endpoint);
    } catch {
      throw new InternalServerErrorException('Invalid CDN_API_URL.');
    }
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
      throw new InternalServerErrorException(
        'CDN_API_URL must be an HTTPS URL without credentials, query or fragment.',
      );
    }
    if (url.hostname.replace(/\.$/, '') === 'media-asset-management.spsyndicate.net')
      throw new Error('Use SFTP for the read-only CDN.');
    return { endpoint, token };
  }

  private async remoteRequest(method: 'PUT' | 'DELETE', key: string, file?: CdnUploadFile) {
    const { endpoint, token } = this.httpEndpoint();
    try {
      const response = await fetch(endpoint.replace(/[/]+$/, '') + '/' + this.validateKey(key), {
        method,
        redirect: 'error',
        signal: AbortSignal.timeout(30000),
        headers: {
          Authorization: 'Bearer ' + token,
          ...(file ? { 'Content-Type': file.mimetype } : {}),
        },
        ...(file ? { body: new Uint8Array(file.buffer) } : {}),
      });
      await response.body?.cancel();
      if (!response.ok && !(method === 'DELETE' && response.status === 404))
        throw new Error('CDN request failed');
    } catch {
      throw new InternalServerErrorException('CDN storage request failed.');
    }
  }
  async upload(
    file: CdnUploadFile | undefined,
    options: CdnUploadOptions,
  ): Promise<CdnUploadResult> {
    if (!file || !Buffer.isBuffer(file.buffer) || !file.buffer.length)
      throw new BadRequestException('No file was provided.');
    if (!['image', 'invoice', 'document'].includes(options.purpose))
      throw new BadRequestException('Invalid upload purpose.');
    const types = options.purpose === 'image' ? IMAGE_TYPES : DOCUMENT_TYPES;
    const extension = types[file.mimetype];
    if (!extension || !this.matchesContent(file.buffer, file.mimetype)) {
      throw new BadRequestException(
        options.purpose === 'image'
          ? 'Upload a valid JPEG, PNG or WebP image.'
          : 'Upload a valid PDF, JPEG, PNG or WebP document.',
      );
    }
    const limit = options.purpose === 'image' ? 5 * 1024 * 1024 : CDN_MAX_FILE_SIZE;
    if (file.size !== file.buffer.length || file.buffer.length > limit)
      throw new BadRequestException('File exceeds the size limit or has an invalid size.');
    const name = file.originalname;
    if (
      name !== undefined &&
      (name.length > 255 || /[\\/:\p{Cc}\p{Cf}]/u.test(name) || !name.trim() || /^\.+$/.test(name))
    )
      throw new BadRequestException('Invalid filename.');
    const isPrivate = options.purpose !== 'image';
    const key = [
      ...(isPrivate ? ['private'] : []),
      ...(options.ownerId ? ['standalone', this.segment(options.ownerId)] : []),
      this.segment(options.resourceType),
      ...(options.resourceId ? [this.segment(options.resourceId)] : []),
      'v2',
      options.purpose + 's',
      randomUUID() + '.' + extension,
    ].join('/');
    const url = isPrivate ? '/api/cdn/private?key=' + encodeURIComponent(key) : this.buildUrl(key);
    let data = file.buffer;
    if (!isPrivate) {
      try {
        const input = sharp(data, { limitInputPixels: 25000000, failOn: 'warning' });
        const metadata = await input.metadata();
        if ('image/' + metadata.format !== file.mimetype || (metadata.pages || 1) > 1)
          throw new Error();
        data = await input.rotate().toBuffer();
      } catch {
        throw new BadRequestException('Upload a valid, single-frame image up to 25 megapixels.');
      }
      if (data.length > limit) throw new BadRequestException('Processed image exceeds 5 MB.');
    }
    if (!isPrivate && this.provider === 'sftp') {
      if (!this.sftp) throw new Error('SFTP storage is not initialized.');
      await this.sftp.put(key, data);
    } else if (!isPrivate && this.provider === 'http') {
      await this.remoteRequest('PUT', key, { ...file, buffer: data, size: data.length });
    } else {
      const target = this.localPath(key);
      try {
        await fs.mkdir(path.dirname(target), { recursive: true, mode: isPrivate ? 0o700 : 0o755 });
        const handle = await fs.open(target, 'wx', isPrivate ? 0o600 : 0o644);
        try {
          await handle.writeFile(data).finally(() => handle.close());
        } catch (error) {
          await fs.unlink(target).catch(() => undefined);
          throw error;
        }
      } catch {
        throw new InternalServerErrorException('Failed to store the file.');
      }
    }
    return { key, url, mimeType: file.mimetype, size: data.length };
  }
  async deleteFile(key: string): Promise<void> {
    this.validateKey(key);
    if (!key.startsWith('private/') && this.provider === 'sftp') {
      if (!this.sftp) throw new Error('SFTP storage is not initialized.');
      return this.sftp.delete(key);
    }
    if (!key.startsWith('private/') && this.provider === 'http')
      return this.remoteRequest('DELETE', key);
    try {
      await fs.unlink(this.localPath(key));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT')
        throw new InternalServerErrorException('Failed to delete the CDN file.');
    }
  }
  assertOwner(key: string, ownerId: string) {
    this.validateKey(key);
    const prefix = 'standalone/' + this.segment(ownerId) + '/';
    if (!key.startsWith(prefix) && !key.startsWith('private/' + prefix))
      throw new ForbiddenException('This file is not owned by your account.');
  }

  async readPrivate(key: string) {
    if (!key.startsWith('private/')) throw new NotFoundException();
    const target = this.localPath(key);
    return fs.readFile(target).catch(() => {
      throw new NotFoundException('Document unavailable.');
    });
  }

  async cleanup(key: string) {
    try {
      await this.deleteFile(key);
    } catch {
      try {
        await this.deleteFile(key);
        return;
      } catch {
        Logger.warn('Storage cleanup pending for object ' + key.split('/').pop(), 'CDN');
      }
    }
  }
}
