import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectConnection } from '@nestjs/sequelize';
import { Sequelize } from 'sequelize-typescript';
import { randomUUID } from 'crypto';
import { Asset } from './models/asset.model';
import { System } from './models/system.model';
import { CdnService, CdnUploadFile } from '../cdn/cdn.service';

export interface RecordAttachment {
  id: string;
  key: string;
  url: string;
  name: string;
  mimeType: string;
  size: number;
  purpose: 'image' | 'invoice';
}

@Injectable()
export class RecordAttachmentsService {
  constructor(
    @InjectConnection() private readonly db: Sequelize,
    private readonly cdn: CdnService,
  ) {}

  private async record(resource: string, id: string, options = {}): Promise<Asset | System> {
    if (!['assets', 'systems'].includes(resource))
      throw new BadRequestException('Invalid attachment resource.');
    const record =
      resource === 'assets'
        ? await Asset.findByPk(id, options)
        : await System.findByPk(id, options);
    if (!record) throw new NotFoundException('Record not found.');
    return record;
  }

  // Never infer ownership from a legacy URL or a client-provided storage key.
  private owns(resource: string, id: string, key: string, invoice = false) {
    const prefix =
      (invoice ? 'private/' : '') +
      resource +
      '/' +
      id +
      '/v2/' +
      (invoice ? 'invoices/' : 'images/');
    if (!key?.startsWith(prefix)) return false;
    return /^[a-f0-9-]{36}\.(jpg|png|webp|pdf)$/.test(key.slice(prefix.length));
  }

  async list(resource: string, id: string) {
    const attachments = (await this.record(resource, id)).attachments || [];
    return attachments.map((file) =>
      this.owns(resource, id, file.key) ? { ...file, url: this.cdn.buildUrl(file.key) } : file,
    );
  }

  async download(resource: string, id: string, attachmentId: string) {
    const record = await this.record(resource, id);
    const file = record.attachments?.find((item) => item.id === attachmentId);
    if (!file || file.purpose !== 'invoice' || !this.owns(resource, id, file.key, true))
      throw new NotFoundException('Invoice not found.');
    return this.cdn.readPrivate(file.key);
  }

  async cleanup(resource: string, id: string, files: RecordAttachment[], imageKey?: string | null) {
    const keys = new Set(files.map((file) => file.key));
    if (imageKey) keys.add(imageKey);
    for (const key of keys) {
      if (this.owns(resource, id, key) || this.owns(resource, id, key, true))
        await this.cdn.cleanup(key);
    }
  }

  async upload(
    resource: string,
    id: string,
    purpose: 'image' | 'invoice',
    file?: CdnUploadFile,
    replaceId?: string,
  ) {
    if (!['image', 'invoice'].includes(purpose))
      throw new BadRequestException('Choose image or invoice.');
    const record = await this.record(resource, id);
    if (replaceId && replaceId !== 'primary') {
      const target = record.attachments?.find((item) => item.id === replaceId);
      if (!target) throw new NotFoundException('Attachment not found.');
      if (target.purpose !== purpose) throw new BadRequestException('Attachment type must match.');
    }
    const uploaded = await this.cdn.upload(file, {
      resourceType: resource,
      resourceId: id,
      purpose,
    });
    const attachment: RecordAttachment = {
      ...uploaded,
      id: randomUUID(),
      purpose,
      name: file?.originalname || purpose,
    };
    if (purpose === 'invoice')
      attachment.url =
        '/api/record-attachments/' + resource + '/' + id + '/' + attachment.id + '/download';
    await this.change(resource, id, replaceId, attachment);
    return attachment;
  }

  async remove(resource: string, id: string, attachmentId: string) {
    await this.change(resource, id, attachmentId);
    return { message: 'Attachment removed.' };
  }

  // "primary" is internal to the existing /assets/:id/image routes.
  private async change(resource: string, id: string, replaceId?: string, next?: RecordAttachment) {
    let obsolete: string | undefined;
    let writeCompleted = false;
    try {
      await this.db.transaction(async (transaction) => {
        const record = await this.record(resource, id, {
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        const files = record.attachments || [];
        const asset = resource === 'assets' ? (record as Asset) : undefined;
        const primary = replaceId === 'primary';
        const old =
          replaceId &&
          files.find((item) => (primary ? item.key === asset?.imageKey : item.id === replaceId));
        if (replaceId && !primary && !old) throw new NotFoundException('Attachment not found.');
        if (old && next && next.purpose !== old.purpose)
          throw new BadRequestException('Attachment type must match.');
        const attachments = files.filter((item) => item !== old);
        if (next) attachments.push(next);
        const previous = old ? old.key : primary ? asset?.imageKey : undefined;
        const updateImage =
          primary ||
          (previous && previous === asset?.imageKey) ||
          (!replaceId && next?.purpose === 'image');
        if (asset) {
          const image =
            next ??
            (primary
              ? undefined
              : [...attachments].reverse().find((item) => item.purpose === 'image'));
          const cover = updateImage
            ? { imageKey: image?.key ?? null, imageUrl: image?.url ?? null }
            : {};
          await asset.update({ attachments, ...cover }, { transaction });
        } else {
          await (record as System).update({ attachments }, { transaction });
        }
        writeCompleted = true;
        if (previous && !attachments.some((item) => item.key === previous)) obsolete = previous;
      });
    } catch (error) {
      if (next) {
        // A lost commit acknowledgement does not prove that the DB rolled back.
        const saved =
          writeCompleted &&
          (await this.record(resource, id)
            .then((record) => record.attachments?.some((file) => file.key === next.key))
            .catch(() => true));
        if (!saved) await this.cdn.cleanup(next.key);
      }
      throw error;
    }
    if (obsolete) await this.cleanup(resource, id, [], obsolete);
  }
}
