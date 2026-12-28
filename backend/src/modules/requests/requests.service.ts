import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectConnection } from '@nestjs/sequelize';
import { randomUUID } from 'crypto';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { AuthUser } from '@/common/decorator/current-user.decorator';
import { AuditService } from '../audit/audit.service';
import { CdnService, CdnUploadFile } from '../cdn/cdn.service';
import { CloseRequestDto, RaiseRequestDto } from './requests.dto';

type Row = Record<string, any>;

@Injectable()
export class RequestsService {
  constructor(
    @InjectConnection() private readonly db: Sequelize,
    private readonly cdn: CdnService,
    private readonly audit: AuditService,
  ) {}

  private rows(sql: string, replacements: Row = {}): Promise<Row[]> {
    return this.db.query(sql, { replacements, type: QueryTypes.SELECT }) as Promise<Row[]>;
  }

  async list(actor: AuthUser) {
    const all = actor.permissions.includes('requests.manage');
    return this.rows(
      `SELECT r.id, r.number, r.kind, r.title, r.details, r.photo_url AS photoUrl, r.status, r.createdAt, r.raised_by_name AS raisedBy,
         r.raised_by=:me AS mine, r.employee_id AS personId, o.name AS company, r.closed_by_name AS closedBy, r.closed_at AS closedAt, r.comment, r.proof_url AS proofUrl,
         u.id AS unitId, u.unit_code AS code, u.serial_number AS serial, a.id AS assetId, a.name AS itemName, c.name AS itemType, a.image_url AS itemImage
       FROM it_requests r
       LEFT JOIN employees e ON e.id=r.employee_id LEFT JOIN organisations o ON o.id=e.organisation_id
       LEFT JOIN asset_units u ON u.id=r.asset_unit_id LEFT JOIN assets a ON a.id=u.asset_id LEFT JOIN asset_categories c ON c.id=a.category_id
       ${all ? '' : 'WHERE r.raised_by=:me'}
       ORDER BY r.status='OPEN' DESC, IF(r.status='OPEN', r.number, NULL), r.closed_at DESC LIMIT 1000`, { me: actor.id });
  }

  async openCount() {
    const [r] = await this.rows(`SELECT COUNT(*) AS n FROM it_requests WHERE status='OPEN'`);
    return { open: Number(r.n) };
  }

  private async employeeOf(userId: string): Promise<string | null> {
    const [u] = await this.rows(`SELECT employee_id AS id FROM users WHERE id=:userId`, { userId });
    return u?.id ?? null;
  }

  async mine(actor: AuthUser) {
    const id = await this.employeeOf(actor.id);
    if (!id) return { linked: false, items: [] };
    const items = await this.rows(
      `SELECT u.id AS unitId, u.serial_number AS serial, u.unit_code AS code, x.assignedAt AS since, a.name, a.image_url AS imageUrl, c.name AS type
       FROM asset_assignments x JOIN assets a ON a.id=x.asset_id AND a.kind='HARDWARE' JOIN asset_categories c ON c.id=a.category_id
       JOIN asset_units u ON u.id=x.asset_unit_id WHERE x.employee_id=:id AND x.status='ACTIVE' ORDER BY c.name, a.name`, { id });
    return { linked: true, items };
  }

  async raise(dto: RaiseRequestDto, file: CdnUploadFile | undefined, actor: AuthUser) {
    const title = dto.title.trim();
    if (!title) throw new BadRequestException('Say what you need in a few words.');
    if (dto.unitId && !(await this.mine(actor)).items.some((i) => i.unitId === dto.unitId))
      throw new BadRequestException('This item is not with you any more. Refresh and try again.');
    const id = randomUUID();
    const photo = file ? await this.cdn.upload(file, { resourceType: 'requests', resourceId: id, purpose: 'image' }) : null;
    try {
      await this.db.query(
        `INSERT INTO it_requests (id, kind, title, details, asset_unit_id, photo_key, photo_url, raised_by, raised_by_name, employee_id, createdAt)
         VALUES (:id, :kind, :title, :details, :unitId, :pk, :pu, :me, :name, :employeeId, NOW())`,
        { replacements: { id, kind: dto.kind, title, details: dto.details?.trim() || null, unitId: dto.unitId ?? null, pk: photo?.key ?? null, pu: photo?.url ?? null, me: actor.id, name: actor.name, employeeId: await this.employeeOf(actor.id) } });
    } catch (error) {
      if (photo) await this.cdn.deleteFile(photo.key).catch(() => undefined);
      throw error;
    }
    const [r] = await this.rows(`SELECT number FROM it_requests WHERE id=:id`, { id });
    await this.audit.log({ userId: actor.id, action: 'REQUEST_RAISED', entity: 'Request', entityId: id, metadata: { number: r.number, title } });
    return { id, number: r.number };
  }

  async close(id: string, dto: CloseRequestDto, file: CdnUploadFile | undefined, actor: AuthUser) {
    const comment = dto.comment.trim();
    if (!comment) throw new BadRequestException('Add a comment.');
    if (dto.status === 'SOLVED' && !file) throw new BadRequestException('Add a confirmation image.');
    const [r] = await this.rows(`SELECT number, status FROM it_requests WHERE id=:id`, { id });
    if (!r) throw new NotFoundException('Request not found.');
    const taken = new ConflictException('Someone has already closed this request.');
    if (r.status !== 'OPEN') throw taken;
    const proof = file ? await this.cdn.upload(file, { resourceType: 'requests', resourceId: id, purpose: 'image' }) : null;
    try {
      // Two people closing at once: only the first one counts.
      const changed = await this.db.query(
        `UPDATE it_requests SET status=:status, comment=:comment, proof_key=:pk, proof_url=:pu, closed_by=:me, closed_by_name=:name, closed_at=NOW() WHERE id=:id AND status='OPEN'`,
        { replacements: { id, status: dto.status, comment, pk: proof?.key ?? null, pu: proof?.url ?? null, me: actor.id, name: actor.name }, type: QueryTypes.UPDATE });
      if (!changed[1]) throw taken;
    } catch (error) {
      if (proof) await this.cdn.deleteFile(proof.key).catch(() => undefined);
      throw error;
    }
    await this.audit.log({ userId: actor.id, action: `REQUEST_${dto.status}`, entity: 'Request', entityId: id, metadata: { number: r.number } });
    return { ok: true };
  }
}
