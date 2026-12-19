import { useState } from 'react';
import type { NetworkDocument, NetworkLocations } from '../../types/network';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { uid } from './topology';
import { emptyDirectory, locationLabel, pathFor, place, placement } from './locations';

type Editor = { document: NetworkDocument; onChange: (next: NetworkDocument) => void };
type Picker = { value: string; onSelect: (value: string) => void };
const field = 'h-9 min-w-0 max-w-full rounded-md border border-input bg-background px-2 text-sm';
const levels = ['addresses', 'areas', 'spaces'] as const;
const titles = ['Address', 'Area', 'Space'];

export function LocationFilter({
  directory,
  value,
  onSelect,
  editing = false,
}: Picker & { directory: NetworkLocations; editing?: boolean }) {
  const { address, area, space } = pathFor(directory, value);
  const selected = [address, area, space];
  return (
    <>
      {levels.map((level, i) => {
        const parent = selected[i - 1]?.id ?? null;
        const choices = directory[level].filter((n) => n.parentId === parent);
        return (
          <label key={level} className="grid min-w-0 flex-1 gap-1 text-xs font-medium">
            {titles[i]}
            <select
              className={field}
              disabled={i > 0 && !parent}
              value={
                selected[i]?.id ??
                (!editing && !i && ['missing', 'review'].includes(value) ? value : '')
              }
              onChange={(e) => onSelect(e.target.value || parent || '')}
            >
              <option value="">
                {editing ? 'Choose ' + titles[i].toLowerCase() : 'All ' + level}
              </option>
              {!editing && !i && (
                <>
                  <option value="missing">Needs location</option>
                  <option value="review">Needs review</option>
                </>
              )}
              {choices.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.name}
                </option>
              ))}
            </select>
          </label>
        );
      })}
    </>
  );
}

export function PlacementEditor({
  document: d,
  entityId,
  onChange,
}: Editor & { entityId: string }) {
  const current = placement(d, entityId);
  const [draft, setDraft] = useState(current?.spaceId ?? '');
  if (!d.locations) return null;
  const rackId = d.devices.find((v) => v.id === entityId)?.rackId;
  function save(spaceId: string) {
    const next = structuredClone(d);
    place(next, entityId, spaceId);
    onChange(next);
    setDraft(spaceId);
  }
  return (
    <div className="space-y-3 rounded-lg border bg-muted/20 p-3">
      <p className="text-sm font-medium">{locationLabel(d, entityId)}</p>
      {rackId ? (
        <p className="text-xs text-muted-foreground">
          Inherited from the rack. Edit its location to move all mounted devices.
        </p>
      ) : (
        <>
          <div className="grid gap-2">
            <LocationFilter directory={d.locations} editing value={draft} onSelect={setDraft} />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              disabled={
                !pathFor(d.locations, draft).space ||
                (draft === current?.spaceId && !current.review)
              }
              onClick={() => save(draft)}
            >
              {current?.review && draft === current.spaceId ? 'Confirm location' : 'Set location'}
            </Button>
            {current && (
              <Button size="sm" variant="outline" onClick={() => save('')}>
                Clear location
              </Button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

export function LocationManager({ document: d, onChange }: Editor) {
  const [value, select] = useState('');
  const loc = d.locations ?? emptyDirectory();
  const { address, area, space } = pathFor(loc, value);
  const selected = [address, area, space];
  const [form, setForm] = useState<{ index: number; id?: string; name: string }>();
  const [error, setError] = useState('');
  const choose = (id: string) => {
    select(id);
    setForm(undefined);
    setError('');
  };
  function save() {
    if (!form) return;
    const { index, id } = form;
    const name = form.name.trim().replace(/\s+/g, ' ');
    const parentId = selected[index - 1]?.id ?? null;
    const next = structuredClone(d);
    next.locations ??= emptyDirectory();
    const list = next.locations[levels[index]];
    if (!name || (index && !parentId)) return setError('Choose the parent and enter a name.');
    if (
      list.some(
        (n) =>
          n.id !== id && n.parentId === parentId && n.name.toLowerCase() === name.toLowerCase(),
      )
    )
      return setError('That name is already used here.');
    const node = { id: id || uid(), parentId, name };
    if (id) Object.assign(list.find((n) => n.id === id)!, node);
    else list.push(node);
    onChange(next);
    choose(node.id);
  }
  return (
    <section className="space-y-3 rounded-xl border bg-card p-4 shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Address → Area → Space</h2>
        <span className="text-sm text-muted-foreground">
          {loc.addresses.length} addresses · {loc.areas.length} areas · {loc.spaces.length} spaces
        </span>
      </div>
      <p className="text-sm text-muted-foreground">
        Choose a parent to add locations. Assign equipment in the map or rack inspector.
      </p>
      <div className="grid gap-3 sm:grid-cols-3">
        <LocationFilter directory={loc} value={value} onSelect={choose} editing />
        {levels.map((level, i) => {
          const node = selected[i];
          const used =
            node &&
            (i === 2
              ? loc.placements.some((p) => p.spaceId === node.id)
              : loc[levels[i + 1]].some((n) => n.parentId === node.id));
          return (
            <div key={level} className="flex flex-wrap gap-1" aria-label={titles[i] + ' actions'}>
              <Button
                variant="outline"
                size="sm"
                disabled={i > 0 && !selected[i - 1]}
                onClick={() => {
                  setError('');
                  setForm({ index: i, name: '' });
                }}
              >
                + {titles[i]}
              </Button>
              {node && (
                <>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={'Rename ' + node.name}
                    onClick={() => {
                      setError('');
                      setForm({ index: i, id: node.id, name: node.name });
                    }}
                  >
                    Rename
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={'Remove ' + node.name}
                    disabled={!!used}
                    onClick={() => {
                      if (!window.confirm('Remove empty location “' + node.name + '”?')) return;
                      const next = structuredClone(d);
                      next.locations![level] = loc[level].filter((n) => n.id !== node.id);
                      onChange(next);
                      choose(node.parentId ?? '');
                    }}
                  >
                    Remove
                  </Button>
                </>
              )}
            </div>
          );
        })}
      </div>
      {form && (
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <Input
            className="max-w-sm"
            key={form.index + (form.id || '')}
            autoFocus
            required
            maxLength={255}
            placeholder={titles[form.index] + ' name'}
            aria-label={titles[form.index] + ' name'}
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
          <Button type="submit">Save {titles[form.index].toLowerCase()}</Button>
          <Button type="button" variant="outline" onClick={() => choose(value)}>
            Cancel
          </Button>
        </form>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {space && (
        <div className="space-y-2 border-t pt-3">
          <h3 className="text-sm font-semibold">
            {[address?.name, area?.name, space.name].join(' / ')}
          </h3>
          <ul className="grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
            {[...d.racks, ...d.devices].map((item) => {
              const p = placement(d, item.id);
              if (p?.spaceId !== space.id) return null;
              return (
                <li className="rounded-md bg-muted px-3 py-2" key={item.id}>
                  {item.name}
                  <span className="block text-xs text-muted-foreground">
                    {'kind' in item ? String(item.kind) : 'Rack'}
                    {p.review ? ' · Needs review' : ''}
                  </span>
                </li>
              );
            })}
            {!loc.placements.some((p) => p.spaceId === space.id) && (
              <li>No equipment placed here yet.</li>
            )}
          </ul>
        </div>
      )}
    </section>
  );
}
