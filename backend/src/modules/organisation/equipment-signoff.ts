import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import JSZip from 'jszip';
import type { Employee } from './models/employees.model';
import type { AssetAssignment } from '../assets/models/asset-assignment.model';
import type { System } from '../assets/models/system.model';

function systemEquipment(system: System) {
  const { name, systemTag, specs } = system;
  const heading = systemTag && systemTag !== name ? name + ' (' + systemTag + ')' : name;
  const details = [
    ['Processor', specs?.processor],
    ['RAM', specs?.ram],
    ['Storage', specs?.localStorage],
    ['Graphics card', specs?.graphicsCard],
    ['Motherboard', specs?.motherboard],
    ['Power supply', specs?.powerSupply],
    ['Monitor', specs?.monitor],
    ['Monitor size', specs?.monitorSize],
    ['Operating system', specs?.operatingSystem],
    ['OS version', specs?.osVersion],
    ['Cloud storage', specs?.cloudStorage],
    ['Additional parts', system.computerParts],
    ['Accessories', system.accessories],
  ];
  const lines = [heading];
  for (const [label, value] of details) {
    if (value?.trim()) lines.push(label + ': ' + value.trim());
  }
  return lines.join('\n');
}

function equipment({ asset, assetUnit }: AssetAssignment) {
  if (!asset) throw new Error('Missing assigned asset');
  const identifiers = new Set(
    [
      asset.category?.name?.trim(),
      assetUnit ? assetUnit.serialNumber : asset.serialNumber,
    ].filter(Boolean),
  );
  return identifiers.size ? asset.name + ' (' + [...identifiers].join(', ') + ')' : asset.name;
}

function escapeXml(value: string) {
  return value
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export async function equipmentSignoff(employee: Employee) {
  const items = (employee.assignments ?? []).map(equipment);
  for (const system of employee.systems ?? []) {
    const tag = system.systemTag || system.name;
    items.push(systemEquipment(system));
    for (const component of system.assignments ?? []) {
      items.push(equipment(component) + ' — ' + tag);
    }
  }
  if (!items.length) return null;

  const zip = await JSZip.loadAsync(await readFile(join(__dirname, 'equipment-signoff.docx')));
  const path = 'word/document.xml';
  const xml = await zip.file(path)!.async('string');
  const fields = {
    employee: employee.name,
    company: employee.organisation?.name || '________________',
  };
  const output = xml.replace(/<w:p[ >][\s\S]*?<\/w:p>/g, (paragraph) => {
    if (paragraph.includes('{{item}}')) {
      return items.map((item) => {
        const content = escapeXml(item).replace(/\r\n?|\n/g, '</w:t><w:br/><w:t>');
        return paragraph.replace('{{item}}', () => content);
      }).join('');
    }
    return paragraph.replace(/{{(employee|company)}}/g, (_, key: keyof typeof fields) =>
      escapeXml(fields[key]),
    );
  });
  zip.file(path, output);
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}
