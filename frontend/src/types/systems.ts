import type { SystemRecord, SystemSpecs } from '../services/api/asset.api';

// ============================================================
// ORGANISATION
// ============================================================

export type OrganisationInfo = {
  id: string;
  name?: string | null;
};

export type SystemWithOrganisation = SystemRecord & {
  organisationId?: string | null;
  organisation?: OrganisationInfo | null;
};

/** A linked laptop's physical unit owns its hardware identifiers, not the workstation. */
export function getWorkstationIdentity(system: SystemRecord) {
  const isLaptop = system.category?.name.trim().toLowerCase() === 'laptop';
  const linkedLaptops = isLaptop
    ? (system.assignments ?? []).filter((assignment) =>
        assignment.status === 'ACTIVE' &&
        Boolean(assignment.assetUnitId || assignment.assetUnit) &&
        ((Boolean(system.categoryId) && assignment.asset?.categoryId === system.categoryId) ||
          assignment.asset?.category?.name.trim().toLowerCase() === 'laptop'),
      )
    : [];
  if (!linkedLaptops.length) {
    return { deviceId: system.deviceId ?? '', serialNumber: system.serialNumber ?? '', linkedLaptopCount: 0 };
  }
  const identifiers = (field: 'deviceId' | 'serialNumber') =>
    linkedLaptops.map((assignment) => assignment.assetUnit?.[field]?.trim() || '').filter(Boolean).join(', ');
  return {
    deviceId: identifiers('deviceId'),
    serialNumber: identifiers('serialNumber'),
    linkedLaptopCount: linkedLaptops.length,
  };
}

export function workstationIdentitySearch(system: SystemRecord) {
  const { deviceId, serialNumber } = getWorkstationIdentity(system);
  return `${deviceId} ${serialNumber}`;
}

const workstationTagOrder = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

/** Keep all device types in one numbered sequence within each company prefix. */
export function compareWorkstationTags(
  a: Pick<SystemRecord, 'systemTag' | 'id'>,
  b: Pick<SystemRecord, 'systemTag' | 'id'>,
): number {
  const parse = (tag: string) => {
    const normalised = tag.trim().replace(/\s*-\s*/g, '-');
    const match = /^(.+)-[a-z]*\s*(\d+)$/i.exec(normalised);
    return {
      tag: normalised,
      prefix: match?.[1] ?? normalised,
      sequence: match?.[2] ?? null,
    };
  };
  const left = parse(a.systemTag);
  const right = parse(b.systemTag);
  return workstationTagOrder.compare(left.prefix, right.prefix)
    || Number(left.sequence === null) - Number(right.sequence === null)
    || workstationTagOrder.compare(left.sequence ?? '', right.sequence ?? '')
    || workstationTagOrder.compare(left.tag, right.tag)
    || left.tag.localeCompare(right.tag, 'en')
    || a.id.localeCompare(b.id, 'en');
}

// ============================================================
// SPECS FORM
// ============================================================

export type SpecsForm = {
  processor: string;
  ram: string;
  localStorage: string;
  graphicsCard: string;
  motherboard: string;
  powerSupply: string;
  monitor: string;
  monitorSize: string;
  operatingSystem: string;
  osVersion: string;
  cloudStorage: string;
  cloudStorageEmail: string;
  cloudStoragePassword: string;
  macAddress: string;
  ipAddress: string;
  notes: string;
};

export const emptySpecs: SpecsForm = {
  processor: '',
  ram: '',
  localStorage: '',
  graphicsCard: '',
  motherboard: '',
  powerSupply: '',
  monitor: '',
  monitorSize: '',
  operatingSystem: '',
  osVersion: '',
  cloudStorage: '',
  cloudStorageEmail: '',
  cloudStoragePassword: '',
  macAddress: '',
  ipAddress: '',
  notes: '',
};

export function specsToForm(specs?: SystemSpecs | null): SpecsForm {
  if (!specs) return { ...emptySpecs };

  return {
    processor: specs.processor ?? '',
    ram: specs.ram ?? '',
    localStorage: specs.localStorage ?? '',
    graphicsCard: specs.graphicsCard ?? '',
    motherboard: specs.motherboard ?? '',
    powerSupply: specs.powerSupply ?? '',
    monitor: specs.monitor ?? '',
    monitorSize: specs.monitorSize ?? '',
    operatingSystem: specs.operatingSystem ?? '',
    osVersion: specs.osVersion ?? '',
    cloudStorage: specs.cloudStorage ?? '',
    cloudStorageEmail: specs.cloudStorageEmail ?? '',
    cloudStoragePassword: '',
    macAddress: specs.macAddress ?? '',
    ipAddress: specs.ipAddress ?? '',
    notes: specs.notes ?? '',
  };
}

// ============================================================
// ERROR HELPER
// ============================================================

export function apiErrorMessage(error: unknown) {
  const value = (error as { data?: { message?: string | string[] } })?.data?.message;

  return Array.isArray(value) ? value.join('. ') : (value ?? 'Please try again.');
}
