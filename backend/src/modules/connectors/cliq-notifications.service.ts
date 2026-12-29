import { Injectable, Logger, OnModuleInit, OnModuleDestroy, BadRequestException } from '@nestjs/common';
import { InjectConnection } from '@nestjs/sequelize';
import { Sequelize } from 'sequelize-typescript';
import { Transaction } from 'sequelize';
import { randomUUID } from 'node:crypto';
import { IntegrationStore } from './integration.store';
import { ZohoCliqConnector } from './zoho.providers';
import { ZohoFailure } from '../zoho-auth/zoho-token.service';

type Destination = { destinationType: 'channel' | 'chat'; destination: string };
type Event = { eventKey: string; kind: string; entityId: string; message: string; parentKey?: string };
const alertStatuses = new Set(['REPAIR', 'LOST', 'DAMAGED', 'RETIRED', 'DISPOSED']);
export const isAssetAlert = (from: string | null, to: string) => from !== to && alertStatuses.has(to);
const appUrl = () => (process.env.APP_PUBLIC_URL || 'https://itos.spsyndicate.net').replace(/\/$/, '');
const clean = (s: unknown, max = 3000) => String(s ?? '').trim().slice(0, max);

@Injectable()
export class CliqNotifications {
  private readonly logger = new Logger(CliqNotifications.name);
  private timer?: ReturnType<typeof setInterval>;
  private running = false;

  constructor(@InjectConnection() private readonly db: Sequelize,
    private readonly store: IntegrationStore, private readonly cliq: ZohoCliqConnector) {}

  onModuleInit() {
    this.timer = setInterval(() => void this.deliver(), 5000);
    this.timer.unref();
  }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }

  async settings() {
    const config = await this.store.one('SELECT enabled,destinationType,destination FROM cliq_notification_settings WHERE id=1');
    const counts = await this.store.rows('SELECT status, COUNT(*) AS count FROM cliq_notification_outbox GROUP BY status');
    const recent = await this.store.rows('SELECT id,kind,eventKey,entityId,SUBSTRING_INDEX(message,CHAR(10),2) AS subject,destination,destinationType,status,errorCode,createdAt,updatedAt FROM cliq_notification_outbox ORDER BY createdAt DESC LIMIT 20');
    return { enabled: Boolean(config?.enabled), destination: String(config?.destination || ''), destinationType: (config?.destinationType === 'chat' ? 'chat' : 'channel') as Destination['destinationType'], counts, recent };
  }
  async configure(config: Destination & { enabled: boolean }) {
    const destination = config.destination.trim();
    if ((config.enabled || destination) && !/^[\w@.~:$%-]{1,255}$/.test(destination))
      throw new BadRequestException('Enter a valid Cliq channel unique name or group chat ID.');
    await this.store.run('UPDATE cliq_notification_settings SET enabled=:enabled,destinationType=:destinationType,destination=:destination WHERE id=1', { ...config, destination });
    return this.settings();
  }
  async test() {
    const config = await this.settings();
    if (!config.destination) throw new BadRequestException('Save a notification destination first.');
    await this.cliq.postNotification(config.destinationType, config.destination, 'ITOS: Cliq notification connection test.');
    return { ok: true };
  }

  // The outbox is written in the same transaction as the business event, so
  // a rollback cannot produce a false notification. No Zoho HTTP in that transaction.
  async enqueue(event: Event, transaction: Transaction) {
    await this.db.query(
      `INSERT IGNORE INTO cliq_notification_outbox
       (id,eventKey,kind,entityId,destinationType,destination,message,parentKey)
       SELECT :id,:eventKey,:kind,:entityId,COALESCE(p.destinationType,s.destinationType),
              COALESCE(p.destination,s.destination),:message,p.eventKey
       FROM cliq_notification_settings s
       LEFT JOIN cliq_notification_outbox p ON p.eventKey=:parentKey
       WHERE s.id=1 AND s.enabled=1 AND s.destination<>''`,
      { replacements: { ...event, id: randomUUID(), message: event.message.slice(0, 5000), parentKey: event.parentKey ?? null }, transaction, logging: false });
  }

  asset(transaction: Transaction, actor: string, asset: { id: string; name?: string; assetTag?: string | null },
    from: string | null, to: string, unit?: { id: string; unitCode?: string | null; serialNumber?: string | null }, notes?: string | null) {
    if (!isAssetAlert(from, to)) return Promise.resolve();
    const identity = [unit?.unitCode, unit?.serialNumber && 'Serial: ' + unit.serialNumber].filter(Boolean).join(' | ');
    return this.enqueue({ eventKey: 'asset:' + randomUUID(), kind: 'ASSET_STATUS', entityId: asset.id,
      message: ['Asset status: ' + to, clean(asset.name || asset.assetTag || 'Asset', 255),
        identity || (unit ? 'Unit: ' + unit.id : asset.assetTag ? 'Tag: ' + asset.assetTag : ''),
        'Status: ' + (from ?? 'New') + ' -> ' + to, 'Updated by: ' + clean(actor, 255),
        notes && 'Notes: ' + clean(notes),
        appUrl() + '/items/' + asset.id + (unit ? '?piece=' + unit.id : '')].filter(Boolean).join('\n') }, transaction);
  }

  requestOpened(transaction: Transaction, r: { id: string; number: number; kind: string; title: string; details?: string; actor: string; item?: string }) {
    return this.enqueue({ eventKey: 'request:open:' + r.id, kind: 'REQUEST_OPENED', entityId: r.id,
      message: ['IT request #' + r.number + ' — OPEN', clean(r.title, 150), 'Type: ' + r.kind,
        'Raised by: ' + clean(r.actor, 255), r.item && 'Item: ' + clean(r.item, 255),
        r.details && 'Details: ' + clean(r.details), appUrl() + '/requests?id=' + r.id].filter(Boolean).join('\n') }, transaction);
  }

  requestClosed(transaction: Transaction, r: { id: string; number: number; title: string; status: string; comment: string; actor: string }) {
    return this.enqueue({ eventKey: 'request:close:' + r.id, parentKey: 'request:open:' + r.id,
      kind: 'REQUEST_CLOSED', entityId: r.id,
      message: ['IT request #' + r.number + ' — ' + r.status, clean(r.title, 150),
        'Closed by: ' + clean(r.actor, 255), 'Comment: ' + clean(r.comment, 2000), appUrl() + '/requests?id=' + r.id].join('\n') }, transaction);
  }

  async retry(id: string) {
    // Explicit retry only; an ambiguous network result might have delivered already.
    await this.store.run("UPDATE cliq_notification_outbox SET status='PENDING',errorCode=NULL WHERE id=:id AND (status='FAILED' OR (status='SENDING' AND updatedAt < NOW() - INTERVAL 5 MINUTE))", { id });
    return this.settings();
  }

  async deliver() {
    if (this.running) return;
    this.running = true;
    try {
      await this.store.locked('cliq:notifications', async () => {
        // Pick only a message whose parent has successfully arrived; unrelated events continue.
        const row = await this.store.one(`SELECT o.*,p.messageId AS replyTo FROM cliq_notification_outbox o
          JOIN cliq_notification_settings s ON s.id=1 AND s.enabled=1
          JOIN connectors c ON c.provider='zoho-cliq' AND c.enabled=1
          JOIN zoho_connections z ON z.id='zoho' AND z.status='CONNECTED'
          LEFT JOIN cliq_notification_outbox p ON p.eventKey=o.parentKey
          WHERE o.status='PENDING' AND (o.parentKey IS NULL OR p.status='SENT')
          ORDER BY o.createdAt,o.id LIMIT 1`);
        if (!row) return;
        await this.store.run("UPDATE cliq_notification_outbox SET status='SENDING',errorCode=NULL WHERE id=:id", { id: row.id });
        try {
          const messageId = await this.cliq.postNotification(row.destinationType, row.destination, row.message, row.replyTo || undefined);
          await this.store.run("UPDATE cliq_notification_outbox SET status='SENT',messageId=:messageId WHERE id=:id", { id: row.id, messageId });
        } catch (error) {
          await this.store.run("UPDATE cliq_notification_outbox SET status='FAILED',errorCode=:code WHERE id=:id",
            { id: row.id, code: error instanceof ZohoFailure ? error.code : 'DELIVERY_UNCONFIRMED' });
        }
      });
    } catch (error) {
      // During a deployment the migration may not yet be available; never log message content.
      this.logger.debug('Cliq notification worker unavailable or already running.');
    } finally { this.running = false; }
  }
}
