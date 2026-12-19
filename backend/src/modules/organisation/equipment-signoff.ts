import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import JSZip from 'jszip';
import type { Employee } from './models/employees.model';
import type { AssetAssignment } from '../assets/models/asset-assignment.model';

function equipment({ asset, assetUnit }: AssetAssignment) {
  if (!asset) throw new Error('Missing assigned asset');
  const identifiers = new Set(
    [
      assetUnit?.unitCode || asset.assetTag,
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
    items.push(tag === system.name ? tag : system.name + ' (' + tag + ')');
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
      return items.map((item) => paragraph.replace('{{item}}', () => escapeXml(item))).join('');
    }
    return paragraph.replace(/{{(employee|company)}}/g, (_, key: keyof typeof fields) =>
      escapeXml(fields[key]),
    );
  });
  zip.file(path, output);
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}
