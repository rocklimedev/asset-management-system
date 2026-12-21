type Company = { code?: string | null; name: string };

export function companyPrefix(company?: Company | null) {
  const code = company?.code?.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const words = company?.name.toUpperCase().match(/[A-Z0-9]+/g) ?? [];
  const initials = words.length > 1 ? words.map(word => word[0]).join('') : words[0];
  return (code || initials || 'ORG').slice(0, 80);
}

function compact(value: string) {
  return value.toUpperCase().replace(/\s/g, '');
}

export function nextCode(prefix: string, existing: string[], width: number) {
  let max = 0;
  for (const value of existing) {
    const tag = compact(value);
    if (!tag.startsWith(prefix)) continue;
    const suffix = tag.slice(prefix.length);
    if (/^\d+$/.test(suffix)) max = Math.max(max, Number(suffix));
  }
  if (!Number.isSafeInteger(max + 1)) throw new Error('Serial number out of range');
  return prefix + String(max + 1).padStart(width, '0');
}

const natural = new Intl.Collator('en', { numeric: true });
export function compareSystems(a: { systemTag: string }, b: { systemTag: string }) {
  const left = compact(a.systemTag);
  const right = compact(b.systemTag);
  const standard = /^[A-Z0-9]+-(PC|LAP|MAC)\d+$/;
  return Number(standard.test(right)) - Number(standard.test(left)) ||
    natural.compare(left, right) || a.systemTag.localeCompare(b.systemTag);
}
