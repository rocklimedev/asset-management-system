import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectConnection } from '@nestjs/sequelize';
import { randomUUID } from 'crypto';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { AuthUser } from '@/common/decorator/current-user.decorator';
import { AuditService } from '../audit/audit.service';
import { AssetsService } from '../assets/assets.service';
import { AssetUnitsService } from '../assets/asset-units.service';
import { SoftwareService } from '../assets/software.service';
import { CdnService, CdnUploadFile } from '../cdn/cdn.service';
import {
  CreateAppDto, CreateItemDto, GiveDto, ReceiptDto, UnitStatusDto, UpdateItemDto,
} from './simple.dto';

type Row = Record<string, any>;
type FormItem = {
  name: string;
  type: string;
  serial: string | null;
  code: string | null;
  unitId: string | null;
  systemTag?: string;
  details?: string[];
};
const DAY = 86400000;
const SOON_DAYS = 30;
const HOLDER_STATUSES = ['ACTIVE', 'ON_LEAVE'];

const json = <T>(value: unknown, fallback: T): T => {
  if (value === null || value === undefined) return fallback;
  if (typeof value !== 'string') return value as T;
  try { return (JSON.parse(value) as T) ?? fallback; } catch { return fallback; }
};
const daysUntil = (date: unknown) =>
  date ? Math.ceil((new Date(date as string).getTime() - Date.now()) / DAY) : null;

/**
 * Read models and one-tap actions for the everyday screens. Custody changes go
 * through the existing asset services, so history and audit stay complete.
 */
@Injectable()
export class SimpleService {
  private readonly logger = new Logger(SimpleService.name);

  constructor(
    @InjectConnection() private readonly db: Sequelize,
    private readonly assets: AssetsService,
    private readonly units: AssetUnitsService,
    private readonly software: SoftwareService,
    private readonly cdn: CdnService,
    private readonly audit: AuditService,
  ) {}

  private rows(sql: string, replacements: Row = {}): Promise<Row[]> {
    return this.db.query(sql, { replacements, type: QueryTypes.SELECT }) as Promise<Row[]>;
  }
  private async one(sql: string, replacements: Row, missing: string): Promise<Row> {
    const [row] = await this.rows(sql, replacements);
    if (!row) throw new NotFoundException(missing);
    return row;
  }

  // ---------------------------------------------------------------- lists

  async meta() {
    const [types, places, companies, people] = await Promise.all([
      this.rows(`SELECT id, name FROM asset_categories WHERE type='HARDWARE' AND isActive=1 ORDER BY name`),
      this.rows(`SELECT id, name FROM locations ORDER BY name`),
      this.rows(`SELECT id, name FROM organisations WHERE isActive=1 ORDER BY name`),
      this.rows(`SELECT id, name FROM employees WHERE deletedAt IS NULL AND status IN (:s) ORDER BY name`, { s: HOLDER_STATUSES }),
    ]);
    const [last] = await this.rows(`SELECT MAX(CAST(SUBSTRING(employeeCode, 5) AS UNSIGNED)) AS n FROM employees WHERE employeeCode REGEXP '^EMP-[0-9]+$'`);
    return { types, places, companies, people, nextPersonCode: `EMP-${String(Number(last?.n ?? 0) + 1).padStart(3, '0')}` };
  }

  async items() {
    const [assets, units] = await Promise.all([
      this.rows(`SELECT a.id, a.name, a.assetTag AS tag, a.image_url AS imageUrl, a.reorder_level AS reorderLevel,
                   a.manufacturer, a.model, c.id AS typeId, c.name AS type
                 FROM assets a JOIN asset_categories c ON c.id=a.category_id
                 WHERE a.kind='HARDWARE' ORDER BY a.name`),
      this.rows(`SELECT u.asset_id AS assetId, u.status, u.serial_number AS serial, u.unit_code AS code, e.name AS holder
                 FROM asset_units u
                 LEFT JOIN asset_assignments x ON x.asset_unit_id=u.id AND x.status='ACTIVE'
                 LEFT JOIN employees e ON e.id=x.employee_id`),
    ]);
    const byAsset = new Map<string, Row[]>();
    for (const u of units) byAsset.set(u.assetId, [...(byAsset.get(u.assetId) ?? []), u]);
    return assets
      .map((a) => {
        const own = byAsset.get(a.id) ?? [];
        const n = (s: string) => own.filter((u) => u.status === s).length;
        const counts = { free: n('AVAILABLE'), inUse: n('ASSIGNED'), repair: n('REPAIR'), broken: n('DAMAGED'), lost: n('LOST') };
        const total = Object.values(counts).reduce((x, y) => x + y, 0);
        const holders = [...new Set(own.map((u) => u.holder).filter(Boolean))] as string[];
        return {
          id: a.id, name: a.name, type: a.type, typeId: a.typeId, imageUrl: a.imageUrl, total, ...counts,
          reorderLevel: a.reorderLevel,
          low: a.reorderLevel !== null && counts.free <= a.reorderLevel,
          holders,
          search: [a.name, a.tag, a.manufacturer, a.model, a.type, ...holders, ...own.flatMap((u) => [u.serial, u.code])]
            .filter(Boolean).join(' ').toLowerCase(),
        };
      })
      .filter((a) => a.total > 0);
  }

  /** Every physical piece, for scanning a sticker and reporting a repair. */
  pieces() {
    return this.rows(
      `SELECT u.id, u.unit_code AS code, u.serial_number AS serial, u.status, a.id AS assetId, a.name, a.image_url AS imageUrl, c.name AS type, e.name AS holder
       FROM asset_units u JOIN assets a ON a.id=u.asset_id AND a.kind='HARDWARE' JOIN asset_categories c ON c.id=a.category_id
       LEFT JOIN asset_assignments x ON x.asset_unit_id=u.id AND x.status='ACTIVE' LEFT JOIN employees e ON e.id=x.employee_id
       WHERE u.status NOT IN ('DISPOSED','RETIRED') ORDER BY a.name, e.name IS NULL, e.name, u.unit_code`);
  }

  async overview() {
    const [items, apps, [pending], warranty] = await Promise.all([
      this.items(), this.apps(),
      this.rows(`SELECT COUNT(*) AS n, MIN(asset_id) AS assetId FROM asset_receipts WHERE bill_url IS NULL`),
      this.rows(`SELECT id, name, warrantyExpiry AS d FROM assets WHERE kind='HARDWARE' AND warrantyExpiry BETWEEN NOW() AND NOW() + INTERVAL ${SOON_DAYS} DAY ORDER BY warrantyExpiry`),
    ]);
    const sum = (k: 'total' | 'free' | 'inUse' | 'repair' | 'broken' | 'lost') => items.reduce((t, i) => t + i[k], 0);
    const free = new Map<string, number>();
    for (const i of items) if (i.free) free.set(i.type, (free.get(i.type) ?? 0) + i.free);
    const low = items.filter((i) => i.low);
    const many = (n: number, one: string, more: string) => (n === 1 ? `1 ${one}` : `${n} ${more}`);
    const todo: Row[] = [];
    for (const a of apps.filter((x) => x.daysLeft !== null && x.daysLeft <= 0))
      todo.push({ tone: 'red', icon: 'app', text: `${a.name} licence has expired`, action: 'Renew', to: `/apps/${a.id}` });
    if (sum('broken')) todo.push({ tone: 'red', icon: 'broken', text: `${many(sum('broken'), 'item is', 'items are')} damaged`, action: 'Review', to: '/repair-maintenance?status=DAMAGED' });
    if (sum('lost')) todo.push({ tone: 'red', icon: 'lost', text: `${many(sum('lost'), 'item is', 'items are')} lost`, action: 'Review', to: '/repair-maintenance?status=LOST' });
    if (low.length) todo.push({ tone: 'red', icon: 'low', text: `${many(low.length, 'item', 'items')} running low`, action: 'Reorder', to: '/items?show=low' });
    for (const a of apps.filter((x) => x.daysLeft !== null && x.daysLeft > 0 && x.daysLeft <= SOON_DAYS))
      todo.push({ tone: 'yellow', icon: 'date', text: `${a.name} licence ends in ${many(a.daysLeft as number, 'day', 'days')}`, action: 'Renew', to: `/apps/${a.id}` });
    if (Number(pending.n)) todo.push({ tone: 'yellow', icon: 'bill', text: many(Number(pending.n), 'bill pending', 'bills pending'), action: 'Add', to: Number(pending.n) === 1 ? `/items/${pending.assetId}` : '/items?show=bills' });
    for (const w of warranty) todo.push({ tone: 'yellow', icon: 'warranty', text: `${w.name} warranty ends in ${many(daysUntil(w.d) as number, 'day', 'days')}`, action: 'Review', to: `/items/${w.id}` });
    return {
      total: sum('total'), inUse: sum('inUse'), free: sum('free'), repair: sum('repair'), broken: sum('broken'), lost: sum('lost'),
      freeByType: [...free].map(([type, count]) => ({ type, count })).sort((a, b) => b.count - a.count),
      todo,
    };
  }

  async item(id: string) {
    const a = await this.one(
      `SELECT a.*, c.name AS type, v.name AS vendor, l.name AS place, o.name AS company
       FROM assets a JOIN asset_categories c ON c.id=a.category_id
       LEFT JOIN vendors v ON v.id=a.vendor_id LEFT JOIN locations l ON l.id=a.location_id
       LEFT JOIN organisations o ON o.id=a.organisation_id WHERE a.id=:id AND a.kind='HARDWARE'`, { id }, 'Item not found.');
    const [units, history, receipts] = await Promise.all([
      this.rows(
        `SELECT u.id, u.unit_code AS code, u.serial_number AS serial, u.status, u.notes, u.photos, l.name AS place,
           x.assignedAt AS since, e.id AS holderId, e.name AS holderName, o.name AS holderCompany,
           s.id AS workstationId, s.name AS workstationName, s.systemTag, sc.name AS workstationType,
           se.id AS workstationEmployeeId, se.name AS workstationEmployeeName,
           sp.processor, sp.ram
         FROM asset_units u LEFT JOIN locations l ON l.id=u.location_id
         LEFT JOIN asset_assignments x ON x.asset_unit_id=u.id AND x.status='ACTIVE'
         LEFT JOIN employees e ON e.id=x.employee_id AND x.system_id IS NULL LEFT JOIN organisations o ON o.id=e.organisation_id
         LEFT JOIN systems s ON s.id=x.system_id
         LEFT JOIN asset_categories sc ON sc.id=s.category_id
         LEFT JOIN employees se ON se.id=s.employee_id AND se.deletedAt IS NULL
         LEFT JOIN system_specs sp ON sp.system_id=s.id AND s.category_id=:cat
         WHERE u.asset_id=:id AND u.status NOT IN ('DISPOSED')
         ORDER BY FIELD(u.status,'ASSIGNED','AVAILABLE','REPAIR','DAMAGED','LOST','RETIRED'), e.name, u.unit_code`, { id, cat: a.category_id }),
      this.rows(`SELECT id, asset_unit_id AS unitId, action, performedBy, fromValue, toValue, notes, createdAt
                 FROM asset_history WHERE asset_id=:id ORDER BY createdAt DESC, id LIMIT 60`, { id }),
      this.receipts(id),
    ]);
    const attachments = json<Row[]>(a.attachments, []);
    const photos = attachments.filter((x) => x.purpose === 'image').map((x) => ({ id: x.id, url: x.url }));
    if (a.image_url && !photos.some((p) => p.url === a.image_url)) photos.unshift({ id: 'main', url: a.image_url });
    photos.sort((x, y) => Number(y.url === a.image_url) - Number(x.url === a.image_url));
    return {
      id: a.id, name: a.name, type: a.type, typeId: a.category_id, tag: a.assetTag, price: a.purchasePrice === null ? null : Number(a.purchasePrice),
      boughtOn: a.purchaseDate, vendor: a.vendor, warrantyExpiry: a.warrantyExpiry, place: a.place, company: a.company,
      reorderLevel: a.reorder_level, photos, receipts, history,
      units: units.map((u) => ({
        id: u.id, code: u.code, serial: u.serial, status: u.status, notes: u.notes, place: u.place, photos: json<Row[]>(u.photos, []),
        holder: u.holderId ? { id: u.holderId, name: u.holderName, company: u.holderCompany, since: u.since } : null,
        workstation: u.workstationId ? {
          id: u.workstationId, name: u.workstationName, systemTag: u.systemTag, type: u.workstationType,
          since: u.since,
          employee: u.workstationEmployeeId ? { id: u.workstationEmployeeId, name: u.workstationEmployeeName } : null,
        } : null,
        processor: u.processor, ram: u.ram,
      })),
    };
  }

  private receipts(assetId: string) {
    return this.rows(
      `SELECT r.id, r.quantity, r.received_on AS receivedOn, r.received_by_name AS receivedBy, r.photo_url AS photoUrl,
         r.bill_url AS billUrl, r.bill_name AS billName FROM asset_receipts r WHERE r.asset_id=:assetId ORDER BY r.received_on DESC, r.createdAt DESC`, { assetId });
  }

  async pendingBills() {
    return this.rows(`SELECT DISTINCT asset_id AS assetId FROM asset_receipts WHERE bill_url IS NULL`);
  }

  async people() {
    const [people, held] = await Promise.all([
      this.rows(`SELECT e.id, e.name, e.designation, e.status, e.email, o.name AS company FROM employees e
                 LEFT JOIN organisations o ON o.id=e.organisation_id
                 WHERE e.deletedAt IS NULL AND e.status IN (:s) ORDER BY e.name`, { s: HOLDER_STATUSES }),
      this.rows(`SELECT x.employee_id AS personId, a.name, c.name AS type FROM asset_assignments x
                 JOIN assets a ON a.id=x.asset_id AND a.kind='HARDWARE' JOIN asset_categories c ON c.id=a.category_id
                 WHERE x.status='ACTIVE' AND x.employee_id IS NOT NULL ORDER BY c.name`),
    ]);
    const map = new Map<string, Row[]>();
    for (const h of held) map.set(h.personId, [...(map.get(h.personId) ?? []), h]);
    return people.map((p) => ({ ...p, items: (map.get(p.id) ?? []).map((h) => ({ name: h.name, type: h.type })) }));
  }

  async person(id: string) {
    const p = await this.one(
      `SELECT e.id, e.name, e.employeeCode AS code, e.designation, e.status, e.email, e.phone, e.joiningDate, e.organisation_id AS organisationId, o.name AS company, l.name AS place
       FROM employees e LEFT JOIN organisations o ON o.id=e.organisation_id LEFT JOIN locations l ON l.id=e.location_id
       WHERE e.id=:id AND e.deletedAt IS NULL`, { id }, 'Person not found.');
    const [items, apps, computers, components] = await Promise.all([
      this.rows(`SELECT x.id AS assignmentId, x.assignedAt AS since, u.id AS unitId,
                   CASE WHEN u.id IS NULL THEN a.serialNumber ELSE u.serial_number END AS serial, u.unit_code AS code,
                   a.id AS assetId, a.name, a.image_url AS imageUrl, c.name AS type
                 FROM asset_assignments x JOIN assets a ON a.id=x.asset_id AND a.kind='HARDWARE'
                 JOIN asset_categories c ON c.id=a.category_id LEFT JOIN asset_units u ON u.id=x.asset_unit_id
                 WHERE x.employee_id=:id AND x.system_id IS NULL AND x.status='ACTIVE' ORDER BY x.assignedAt`, { id }),
      this.rows(`SELECT m.id AS assignmentId, a.id, a.name, a.image_url AS logoUrl FROM software_license_assignments m
                 JOIN systems s ON s.id=m.system_id JOIN assets a ON a.id=m.asset_id
                 WHERE s.employee_id=:id AND m.assignment_status='ACTIVE' ORDER BY a.name`, { id }),
      this.rows(`SELECT s.id, s.name, s.systemTag, c.name AS type, s.computerParts, s.accessories, s.deviceId, s.serialNumber,
                   sp.processor, sp.ram, sp.local_storage AS storage, sp.graphics_card AS graphicsCard,
                   sp.motherboard, sp.power_supply AS powerSupply, sp.monitor, sp.monitor_size AS monitorSize,
                   sp.operating_system AS operatingSystem, sp.os_version AS osVersion
                 FROM systems s LEFT JOIN asset_categories c ON c.id=s.category_id
                 LEFT JOIN system_specs sp ON sp.system_id=s.id
                 WHERE s.employee_id=:id ORDER BY s.name, s.systemTag`, { id }),
      this.rows(`SELECT x.system_id AS systemId, x.id AS assignmentId, x.assignedAt AS since,
                   u.id AS unitId, CASE WHEN u.id IS NULL THEN a.serialNumber ELSE u.serial_number END AS serial, u.unit_code AS code,
                   a.id AS assetId, a.name, a.image_url AS imageUrl, c.name AS type
                 FROM systems s JOIN asset_assignments x ON x.system_id=s.id AND x.status='ACTIVE'
                 JOIN assets a ON a.id=x.asset_id AND a.kind='HARDWARE'
                 JOIN asset_categories c ON c.id=a.category_id LEFT JOIN asset_units u ON u.id=x.asset_unit_id
                 WHERE s.employee_id=:id ORDER BY c.name, a.name, u.unit_code, x.id`, { id }),
    ]);
    const equipmentByComputer = new Map<string, Row[]>();
    for (const { systemId, ...component } of components) {
      const equipment = equipmentByComputer.get(systemId) ?? [];
      equipment.push(component);
      equipmentByComputer.set(systemId, equipment);
    }
    const forms = await this.rows(`SELECT id, number, kind, JSON_LENGTH(items) AS count, by_name AS byName, createdAt FROM custody_forms WHERE employee_id=:id ORDER BY number DESC LIMIT 100`, { id });
    return { ...p, id, items, apps, forms, computers: computers.map((computer): Row & { equipment: Row[] } => ({ ...computer, equipment: equipmentByComputer.get(computer.id) ?? [] })) };
  }

  async fix() {
    return this.rows(
      `SELECT u.id, u.status, u.serial_number AS serial, u.unit_code AS code, u.notes, u.updatedAt, a.id AS assetId, a.name, a.image_url AS imageUrl,
         c.name AS type, (SELECT e.name FROM asset_assignments x JOIN employees e ON e.id=x.employee_id
                          WHERE x.asset_unit_id=u.id ORDER BY x.assignedAt DESC LIMIT 1) AS lastHolder
       FROM asset_units u JOIN assets a ON a.id=u.asset_id AND a.kind='HARDWARE' JOIN asset_categories c ON c.id=a.category_id
       WHERE u.status IN ('DAMAGED','REPAIR','LOST') ORDER BY u.updatedAt DESC`);
  }

  // ---------------------------------------------------------------- custody

  private async holder(id: string) {
    const p = await this.one(`SELECT id, name, status FROM employees WHERE id=:id AND deletedAt IS NULL`, { id }, 'Person not found.');
    if (!HOLDER_STATUSES.includes(p.status)) throw new BadRequestException(`${p.name} has left, so cannot receive items.`);
    return p;
  }

  async give(dto: GiveDto, actor: AuthUser) {
    const person = await this.holder(dto.employeeId);
    // Pick every piece first, so a shortage stops the whole hand-over before anything moves.
    const picked: string[] = [];
    for (const line of dto.items) {
      const free = await this.rows(
        `SELECT u.id FROM asset_units u JOIN assets a ON a.id=u.asset_id AND a.kind='HARDWARE'
         WHERE u.asset_id=:a AND u.status='AVAILABLE' ${line.unitId ? 'AND u.id=:u' : ''} ORDER BY u.unit_code, u.createdAt`,
        { a: line.assetId, u: line.unitId ?? '' });
      const next = free.map((f) => f.id as string).filter((id) => !picked.includes(id)).slice(0, line.count ?? 1);
      if (next.length < (line.count ?? 1)) {
        const [a] = await this.rows(`SELECT name FROM assets WHERE id=:id`, { id: line.assetId });
        throw new BadRequestException(`Not enough free: ${a?.name ?? 'this item'}.`);
      }
      picked.push(...next);
    }
    for (const id of picked) await this.units.assign(id, { employeeId: person.id }, actor);
    const formId = await this.makeForm('HANDOVER', person.id, picked, actor);
    return { person: { id: person.id, name: person.name }, unitIds: picked, count: picked.length, formId };
  }

  async takeBack(unitIds: string[], actor: AuthUser) {
    const ids = [...new Set(unitIds)];
    const held = await this.rows(`SELECT asset_unit_id AS id, employee_id AS personId FROM asset_assignments WHERE status='ACTIVE' AND asset_unit_id IN (:ids)`, { ids });
    if (held.length !== ids.length) throw new BadRequestException('Some of these were already taken back. Refresh and try again.');
    for (const id of ids) await this.units.returnUnit(id, actor);
    const formIds: string[] = [];
    for (const personId of new Set(held.map((h) => h.personId).filter(Boolean))) {
      const formId = await this.makeForm('RETURN', personId, held.filter((h) => h.personId === personId).map((h) => h.id), actor);
      if (formId) formIds.push(formId);
    }
    return { count: ids.length, formId: formIds[0] ?? null };
  }

  async move(unitId: string, employeeId: string, actor: AuthUser) {
    const person = await this.holder(employeeId);
    const [now] = await this.rows(`SELECT employee_id AS id FROM asset_assignments WHERE status='ACTIVE' AND asset_unit_id=:unitId`, { unitId });
    if (now?.id === employeeId) throw new BadRequestException(`${person.name} already has this.`);
    if (now) await this.units.returnUnit(unitId, actor, `Moved to ${person.name}`);
    await this.units.assign(unitId, { employeeId }, actor);
    const returnFormId = now?.id ? await this.makeForm('RETURN', now.id, [unitId], actor) : null;
    const formId = await this.makeForm('HANDOVER', person.id, [unitId], actor);
    return { person: { id: person.id, name: person.name }, formId, returnFormId };
  }

  // ---------------------------------------------------------------- forms

  /**
   * Keeps a copy of who gave what to whom, so the signed paper can be printed
   * again as it was. The equipment has already moved, so a failure here must
   * not look like a failed hand-over.
   */
  private async makeForm(kind: 'HANDOVER' | 'RETURN', employeeId: string, unitIds: string[], actor: AuthUser): Promise<string | null> {
    try {
      const [p] = await this.rows(
        `SELECT e.name, e.employeeCode AS code, e.designation, o.name AS company FROM employees e LEFT JOIN organisations o ON o.id=e.organisation_id WHERE e.id=:employeeId`, { employeeId });
      const items = await this.rows(
        `SELECT a.name, c.name AS type, u.serial_number AS serial, u.unit_code AS code FROM asset_units u JOIN assets a ON a.id=u.asset_id
         JOIN asset_categories c ON c.id=a.category_id WHERE u.id IN (:unitIds) ORDER BY c.name, a.name, u.unit_code`, { unitIds });
      const id = randomUUID();
      await this.db.query(
        `INSERT INTO custody_forms (id, kind, employee_id, person, items, by_name, by_title, created_by, createdAt) VALUES (:id, :kind, :employeeId, :person, :items, :by, :title, :me, NOW())`,
        { replacements: { id, kind, employeeId, person: JSON.stringify(p), items: JSON.stringify(items), by: actor.name, title: await this.titleOf(actor), me: actor.id } });
      return id;
    } catch (error) {
      this.logger.error(`Could not save the ${kind.toLowerCase()} form: ${(error as Error).message}`);
      return null;
    }
  }

  private async titleOf(actor: AuthUser): Promise<string | null> {
    const [e] = await this.rows(`SELECT e.designation FROM users u JOIN employees e ON e.id=u.employee_id WHERE u.id=:id`, { id: actor.id });
    return e?.designation ?? null;
  }

  async form(id: string) {
    const f = await this.one(`SELECT id, number, kind, employee_id AS personId, person, items, by_name AS byName, by_title AS byTitle, createdAt FROM custody_forms WHERE id=:id`, { id }, 'Form not found.');
    return { ...f, person: json(f.person, {}), items: json(f.items, []) };
  }

  /** A handover form for everything a person holds now. It is not saved, so it has no number. */
  async currentForm(employeeId: string, actor: AuthUser) {
    const p = await this.person(employeeId);
    const items: FormItem[] = [];
    const seen = new Set<string>();
    const equipment = (item: Row): FormItem | null => {
      // Use physical identity (or the legacy assignment ID), not asset name:
      // two identical monitors can be two different pieces of equipment.
      const key = item.unitId ? `unit:${item.unitId}` : `assignment:${item.assignmentId}`;
      if (seen.has(key)) return null;
      seen.add(key);
      return { name: item.name, type: item.type, serial: item.serial ?? null, code: item.code ?? null, unitId: item.unitId ?? null };
    };
    for (const computer of p.computers) {
      const category = (computer.type ?? '').trim().toLowerCase();
      const primary = computer.equipment.filter((item) => {
        const type = (item.type ?? '').trim().toLowerCase();
        return ['laptop', 'desktop pc'].includes(type) && (!category || type === category);
      });
      // A computer and its linked inventory laptop/desktop are one physical item.
      // Only merge when there is an unambiguous main asset.
      const main = primary.length === 1 ? equipment(primary[0]) : null;
      const details = [
        ['Workstation name', main && computer.name !== main.name ? computer.name : null],
        ['Device ID', computer.deviceId],
        ['Workstation serial number', main?.serial && computer.serialNumber !== main.serial ? computer.serialNumber : null],
        ['Processor', computer.processor], ['RAM', computer.ram], ['Storage', computer.storage],
        ['Graphics card', computer.graphicsCard], ['Motherboard', computer.motherboard],
        ['Power supply', computer.powerSupply], ['Recorded monitor', computer.monitor],
        ['Monitor size', computer.monitorSize], ['Operating system', computer.operatingSystem],
        ['OS version', computer.osVersion], ['Recorded parts', computer.computerParts],
        ['Recorded accessories', computer.accessories],
      ].filter(([, value]) => typeof value === 'string' && value.trim()).map(([label, value]) => `${label}: ${value.trim()}`);
      items.push({
        name: computer.name, type: computer.type ?? 'Workstation', code: null, unitId: null,
        ...main, serial: main?.serial ?? computer.serialNumber ?? null, systemTag: computer.systemTag, details,
      });
      for (const component of computer.equipment) {
        const item = equipment(component);
        if (item) items.push({ ...item, systemTag: computer.systemTag });
      }
    }
    for (const direct of p.items) {
      const item = equipment(direct);
      if (item) items.push(item);
    }
    return {
      id: null, number: null, kind: 'HANDOVER', personId: p.id, person: { name: (p as Row).name, code: (p as Row).code, designation: (p as Row).designation, company: (p as Row).company },
      items, byName: actor.name, byTitle: await this.titleOf(actor), createdAt: new Date(),
    };
  }

  async setStatus(unitId: string, dto: UnitStatusDto, actor: AuthUser) {
    const [held] = await this.rows(`SELECT id FROM asset_assignments WHERE status='ACTIVE' AND asset_unit_id=:unitId`, { unitId });
    if (held) await this.units.returnUnit(unitId, actor, dto.note);
    // A solved problem clears its note; the note stays in the item's story.
    await this.units.changeStatus(unitId, dto.status as any, actor, dto.note ?? (dto.status === 'AVAILABLE' ? '' : undefined));
    return { ok: true };
  }

  // ---------------------------------------------------------------- items

  private async newTag(categoryId: string) {
    const c = await this.one(`SELECT name FROM asset_categories WHERE id=:id AND type='HARDWARE'`, { id: categoryId }, 'Choose an item type.');
    const prefix = c.name.replace(/[^a-z]/gi, '').slice(0, 3).toUpperCase() || 'ITM';
    for (let n = 1; ; n++) {
      const tag = `${prefix}-${String(n).padStart(4, '0')}`;
      const [used] = await this.rows(`SELECT 1 AS x FROM assets WHERE assetTag=:tag UNION SELECT 1 FROM asset_units WHERE unit_code LIKE :like LIMIT 1`, { tag, like: `${tag}-%` });
      if (!used) return tag;
    }
  }

  private async checkSerials(serials: string[]) {
    if (new Set(serials.map((s) => s.toLowerCase())).size !== serials.length) throw new BadRequestException('Two serial numbers are the same.');
    if (!serials.length) return;
    const [dup] = await this.rows(`SELECT serial_number AS s FROM asset_units WHERE serial_number IN (:serials) LIMIT 1`, { serials });
    if (dup) throw new BadRequestException(`Serial ${dup.s} is already in ITOS.`);
  }

  async createItem(dto: CreateItemDto, actor: AuthUser) {
    const serials = (dto.serials ?? []).map((s) => s.trim()).filter(Boolean);
    if (serials.length > dto.quantity) throw new BadRequestException('There are more serial numbers than items.');
    await this.checkSerials(serials);
    const created: any = await this.assets.create({
      name: dto.name.trim(), kind: 'HARDWARE', categoryId: dto.categoryId, assetTag: await this.newTag(dto.categoryId), quantity: dto.quantity,
      purchasePrice: dto.price, purchaseDate: dto.receivedOn, warrantyExpiry: dto.warrantyExpiry,
      organisationId: dto.organisationId, locationId: dto.locationId,
      initialUnits: Array.from({ length: dto.quantity }, (_, i) => ({ serialNumber: serials[i] })),
    } as any, actor);
    if (dto.reorderLevel !== undefined)
      await this.db.query(`UPDATE assets SET reorder_level=:r WHERE id=:id`, { replacements: { r: dto.reorderLevel, id: created.id } });
    return { id: created.id, name: dto.name.trim() };
  }

  async updateItem(id: string, dto: UpdateItemDto, actor: AuthUser) {
    await this.one(`SELECT id FROM assets WHERE id=:id AND kind='HARDWARE'`, { id }, 'Item not found.');
    const columns: Record<string, string> = { name: 'name', categoryId: 'category_id', price: 'purchasePrice', warrantyExpiry: 'warrantyExpiry', reorderLevel: 'reorder_level' };
    const set = Object.keys(columns).filter((k) => (dto as Row)[k] !== undefined);
    if (dto.categoryId) await this.one(`SELECT id FROM asset_categories WHERE id=:id AND type='HARDWARE'`, { id: dto.categoryId }, 'Choose an item type.');
    if (set.length) {
      await this.db.query(`UPDATE assets SET ${set.map((k) => `${columns[k]}=:${k}`).join(', ')}, updatedAt=NOW() WHERE id=:id`, {
        replacements: { id, ...Object.fromEntries(set.map((k) => [k, k === 'warrantyExpiry' && dto.warrantyExpiry ? new Date(dto.warrantyExpiry) : (dto as Row)[k]])) },
      });
      await this.audit.log({ userId: actor.id, action: 'ASSET_UPDATED', entity: 'Asset', entityId: id, metadata: { fields: set } });
    }
    return { ok: true };
  }

  async removePhoto(id: string, photoId: string, actor: AuthUser) {
    const removed = await this.db.transaction(async (transaction) => {
      const [a] = (await this.db.query(`SELECT image_url, image_key, attachments FROM assets WHERE id=:id FOR UPDATE`, { replacements: { id }, type: QueryTypes.SELECT, transaction })) as Row[];
      if (!a) throw new NotFoundException('Item not found.');
      const list = json<Row[]>(a.attachments, []);
      const gone = photoId === 'main' ? { key: a.image_key, url: a.image_url } : list.find((x) => x.id === photoId && x.purpose === 'image');
      if (!gone?.url) throw new NotFoundException('Photo not found.');
      const left = list.filter((x) => x.id !== photoId);
      const next = a.image_url === gone.url ? left.filter((x) => x.purpose === 'image').pop() : { url: a.image_url, key: a.image_key };
      await this.db.query(`UPDATE assets SET attachments=:att, image_url=:u, image_key=:k WHERE id=:id`, { replacements: { id, att: JSON.stringify(left), u: next?.url ?? null, k: next?.key ?? null }, transaction });
      return gone;
    });
    if (removed.key) await this.cdn.deleteFile(removed.key).catch(() => undefined);
    await this.audit.log({ userId: actor.id, action: 'ASSET_IMAGE_REMOVED', entity: 'Asset', entityId: id });
    return { ok: true };
  }

  async addUnitPhoto(unitId: string, file: CdnUploadFile | undefined, actor: AuthUser) {
    await this.one(`SELECT id FROM asset_units WHERE id=:unitId`, { unitId }, 'Piece not found.');
    const up = await this.cdn.upload(file, { resourceType: 'units', resourceId: unitId, purpose: 'image' });
    await this.db.transaction(async (transaction) => {
      const [u] = (await this.db.query(`SELECT photos FROM asset_units WHERE id=:unitId FOR UPDATE`, { replacements: { unitId }, type: QueryTypes.SELECT, transaction })) as Row[];
      const photos = [...json<Row[]>(u.photos, []), { id: randomUUID(), url: up.url, key: up.key }];
      await this.db.query(`UPDATE asset_units SET photos=:p WHERE id=:unitId`, { replacements: { unitId, p: JSON.stringify(photos) }, transaction });
    });
    await this.audit.log({ userId: actor.id, action: 'ASSET_UNIT_PHOTO_ADDED', entity: 'AssetUnit', entityId: unitId });
    return { url: up.url };
  }

  // ---------------------------------------------------------------- receiving

  async addReceipt(assetId: string, dto: ReceiptDto, files: { photo?: CdnUploadFile; bill?: CdnUploadFile }, actor: AuthUser) {
    const asset = await this.one(`SELECT id, assetTag FROM assets WHERE id=:assetId AND kind='HARDWARE'`, { assetId }, 'Item not found.');
    if (new Date(dto.receivedOn).getTime() > Date.now() + DAY) throw new BadRequestException('The receiving date is in the future.');
    const by = dto.receivedById
      ? await this.one(`SELECT id, name FROM employees WHERE id=:id AND deletedAt IS NULL`, { id: dto.receivedById }, 'Receiver not found.')
      : { id: null, name: actor.name };
    const id = randomUUID();
    const photo = files.photo ? await this.cdn.upload(files.photo, { resourceType: 'receipts', resourceId: id, purpose: 'image' }) : null;
    let bill = null;
    try {
      bill = files.bill ? await this.cdn.upload(files.bill, { resourceType: 'receipts', resourceId: id, purpose: 'invoice' }) : null;
      if (dto.addStock === 'true') {
        const taken = new Set((await this.rows(`SELECT unit_code AS c FROM asset_units WHERE asset_id=:assetId`, { assetId })).map((u) => u.c));
        const base = asset.assetTag ?? `ITM-${id.slice(0, 6).toUpperCase()}`;
        for (let made = 0, n = taken.size + 1; made < dto.quantity; n++) {
          const code = `${base}-${String(n).padStart(3, '0')}`;
          if (taken.has(code)) continue;
          await this.units.create(assetId, { unitCode: code } as any, actor);
          made++;
        }
      }
      await this.db.query(
        `INSERT INTO asset_receipts (id, asset_id, quantity, received_by_id, received_by_name, received_on, photo_key, photo_url, bill_key, bill_url, bill_name, created_by, createdAt)
         VALUES (:id, :assetId, :quantity, :byId, :byName, :on, :pk, :pu, :bk, :bu, :bn, :actor, NOW())`,
        { replacements: { id, assetId, quantity: dto.quantity, byId: by.id, byName: by.name, on: dto.receivedOn.slice(0, 10), pk: photo?.key ?? null, pu: photo?.url ?? null, bk: bill?.key ?? null, bu: bill?.url ?? null, bn: bill ? (files.bill?.originalname ?? 'Bill').slice(0, 255) : null, actor: actor.id } });
    } catch (error) {
      for (const f of [photo, bill]) if (f) await this.cdn.deleteFile(f.key).catch(() => undefined);
      throw error;
    }
    await this.db.query(
      `INSERT INTO asset_history (id, asset_id, action, performedBy, toValue, notes, createdAt) VALUES (:hid, :assetId, 'RECEIVED', :by, :name, :notes, :on)`,
      { replacements: { hid: randomUUID(), assetId, by: actor.name, name: by.name, notes: dto.quantity === 1 ? '1 piece' : `${dto.quantity} pieces`, on: new Date(Math.min(Date.now(), new Date(dto.receivedOn).getTime())) } });
    await this.audit.log({ userId: actor.id, action: 'ASSET_RECEIVED', entity: 'Asset', entityId: assetId, metadata: { quantity: dto.quantity, bill: Boolean(bill), photo: Boolean(photo) } });
    return { id };
  }

  async addReceiptFile(receiptId: string, kind: 'photo' | 'bill', file: CdnUploadFile | undefined, actor: AuthUser) {
    const r = await this.one(`SELECT id, asset_id AS assetId, ${kind}_key AS oldKey FROM asset_receipts WHERE id=:receiptId`, { receiptId }, 'Receiving record not found.');
    const up = await this.cdn.upload(file, { resourceType: 'receipts', resourceId: receiptId, purpose: kind === 'photo' ? 'image' : 'invoice' });
    await this.db.query(`UPDATE asset_receipts SET ${kind}_key=:k, ${kind}_url=:u ${kind === 'bill' ? ', bill_name=:n' : ''} WHERE id=:receiptId`, {
      replacements: { receiptId, k: up.key, u: up.url, n: (file?.originalname ?? 'Bill').slice(0, 255) } });
    if (r.oldKey) await this.cdn.deleteFile(r.oldKey).catch(() => undefined);
    await this.audit.log({ userId: actor.id, action: kind === 'bill' ? 'ASSET_BILL_ADDED' : 'ASSET_RECEIVED_PHOTO_ADDED', entity: 'Asset', entityId: r.assetId });
    return { url: up.url };
  }

  // ---------------------------------------------------------------- apps

  async apps() {
    const rows = await this.rows(
      `SELECT a.id, a.name, a.image_url AS logoUrl, d.id AS detailsId, d.subscription_type AS plan, l.id AS licenceId, l.totalSeats AS seats, l.expiryDate AS endsOn, l.cost,
         (SELECT COUNT(*) FROM software_license_assignments m WHERE m.asset_id=a.id AND m.assignment_status='ACTIVE') AS used
       FROM assets a LEFT JOIN software_details d ON d.asset_id=a.id
       LEFT JOIN software_licenses l ON l.id=(SELECT l2.id FROM software_licenses l2 WHERE l2.asset_id=a.id ORDER BY l2.expiryDate IS NULL DESC, l2.expiryDate DESC LIMIT 1)
       WHERE a.kind='SOFTWARE' AND a.status NOT IN ('RETIRED','DISPOSED')`);
    return rows
      .map((r) => ({ id: r.id, name: r.name, logoUrl: r.logoUrl, plan: r.plan, licenceId: r.licenceId, seats: r.seats, used: Number(r.used), endsOn: r.endsOn, daysLeft: daysUntil(r.endsOn), cost: r.cost === null ? null : Number(r.cost) }))
      .sort((a, b) => (a.daysLeft ?? 1e9) - (b.daysLeft ?? 1e9) || a.name.localeCompare(b.name));
  }

  async app(id: string) {
    const app = (await this.apps()).find((a) => a.id === id);
    if (!app) throw new NotFoundException('App not found.');
    const people = await this.rows(
      `SELECT m.id AS assignmentId, e.id, e.name, o.name AS company FROM software_license_assignments m JOIN systems s ON s.id=m.system_id
       LEFT JOIN employees e ON e.id=s.employee_id LEFT JOIN organisations o ON o.id=e.organisation_id
       WHERE m.asset_id=:id AND m.assignment_status='ACTIVE' ORDER BY e.name`, { id });
    const canGet = await this.rows(
      `SELECT DISTINCT e.id, e.name FROM employees e JOIN systems s ON s.employee_id=e.id WHERE e.deletedAt IS NULL AND e.status IN (:s)
       AND e.id NOT IN (SELECT s2.employee_id FROM software_license_assignments m JOIN systems s2 ON s2.id=m.system_id WHERE m.asset_id=:id AND m.assignment_status='ACTIVE' AND s2.employee_id IS NOT NULL) ORDER BY e.name`, { id, s: HOLDER_STATUSES });
    return { ...app, people, canGet };
  }

  async createApp(dto: CreateAppDto, actor: AuthUser) {
    if (dto.startsOn && dto.endsOn && new Date(dto.endsOn) <= new Date(dto.startsOn)) throw new BadRequestException('The end date must be after the start date.');
    const c = await this.one(`SELECT id FROM asset_categories WHERE type='SOFTWARE' AND isActive=1 ORDER BY createdAt LIMIT 1`, {}, 'Add a software type in Settings first.');
    const paid = dto.seats !== undefined || dto.cost !== undefined || Boolean(dto.endsOn);
    const created: any = await this.assets.create({
      name: dto.name.trim(), kind: 'SOFTWARE', categoryId: c.id, quantity: 1, purchasePrice: dto.cost, purchaseDate: dto.startsOn,
      ...(paid ? { licenseVendor: dto.name.trim(), licenseType: dto.endsOn ? 'Subscription' : 'Perpetual', totalSeats: dto.seats ?? 1, expiryDate: dto.endsOn } : {}),
    } as any, actor);
    await this.software.create({ assetId: created.id, subscriptionType: (paid ? (dto.endsOn ? 'SUBSCRIPTION' : 'PERPETUAL') : 'FREE') as any });
    return { id: created.id, name: dto.name.trim() };
  }

  async renewApp(id: string, endsOn: string, cost: number | undefined, actor: AuthUser) {
    const app = await this.app(id);
    if (!app.licenceId) throw new BadRequestException('This app has no plan to renew.');
    await this.software.renewLicense(app.licenceId, { expiryDate: endsOn, ...(cost !== undefined ? { cost } : {}) });
    await this.audit.log({ userId: actor.id, action: 'SOFTWARE_RENEW_LICENSE', entity: 'Software', entityId: id });
    return { ok: true };
  }

  async giveApp(id: string, employeeId: string, actor: AuthUser) {
    const person = await this.holder(employeeId);
    const [system] = await this.rows(`SELECT id FROM systems WHERE employee_id=:employeeId ORDER BY createdAt LIMIT 1`, { employeeId });
    if (!system) throw new BadRequestException(`${person.name} has no workstation yet. Add one in Settings, Workstations.`);
    const app = await this.app(id);
    await this.software.assign({ softwareAssetId: id, systemId: system.id, autoAllocateLicense: Boolean(app.licenceId) });
    await this.audit.log({ userId: actor.id, action: 'SOFTWARE_ASSIGN', entity: 'Software', entityId: id });
    return { ok: true };
  }
}
