import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  useCreateAssetCategoryMutation,
  type AssetCategory,
  type AssetKind,
} from '@/services/api/asset.api';
import { apiErrorMessage } from '@/types/systems';
import { SELECT } from '@/simple/kit';
import { sentence } from '@/simple/look';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

const ADD_CATEGORY = '__add_category__';

interface CategorySelectProps {
  id?: string;
  kind: AssetKind;
  categories: { id: string; name: string }[];
  isLoading?: boolean;
  value: string;
  onChange: (id: string) => void;
  empty: string;
  disabled?: boolean;
}

export function CategorySelect({ id, kind, categories, isLoading, value, onChange, empty, disabled }: CategorySelectProps) {
  const fieldId = useId();
  const selectRef = useRef<HTMLSelectElement>(null);
  const client = useQueryClient();
  const [createCategory, { isLoading: saving }] = useCreateAssetCategoryMutation();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const [created, setCreated] = useState<AssetCategory | null>(null);

  // Keep the new option available immediately, while the category query refreshes.
  useEffect(() => {
    if (created && categories.some((category) => category.id === created.id)) setCreated(null);
  }, [categories, created]);

  const options = created?.type === kind && !categories.some((category) => category.id === created.id)
    ? [...categories, created]
    : categories;

  function select(next: string) {
    if (next !== ADD_CATEGORY) {
      onChange(next);
      return;
    }
    setName('');
    setDescription('');
    setError('');
    setOpen(true);
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    // The dialog may be opened from within the Add Equipment form.
    event.stopPropagation();
    if (saving || !name.trim()) return;
    setError('');
    try {
      const category = await createCategory({
        name: name.trim(),
        description: description.trim() || null,
        type: kind,
        isActive: true,
      }).unwrap();
      setCreated(category);
      onChange(category.id);
      setOpen(false);
      void client.invalidateQueries({ queryKey: ['simple', '/simple/meta'] });
      toast.add({ title: 'Category created', type: 'success' });
    } catch (err) {
      setError(apiErrorMessage(err));
    }
  }

  return (
    <>
      <select
        ref={selectRef}
        id={id}
        aria-label={id ? undefined : 'Category'}
        className={SELECT}
        value={value}
        disabled={disabled || isLoading || saving}
        onChange={(event) => select(event.target.value)}
      >
        <option value="">{isLoading ? 'Loading categories...' : empty}</option>
        {options.map((category) => (
          <option key={category.id} value={category.id}>{sentence(category.name)}</option>
        ))}
        <option value={ADD_CATEGORY}>+ Add category</option>
      </select>
      <Dialog open={open} onOpenChange={(next) => { if (!saving) setOpen(next); }}>
        <DialogContent showCloseButton={!saving} onCloseAutoFocus={(event) => {
          event.preventDefault();
          selectRef.current?.focus();
        }}>
          <DialogHeader>
            <DialogTitle>Add category</DialogTitle>
            <DialogDescription>
              Create a new {kind === 'SOFTWARE' ? 'software' : 'hardware'} category.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={save} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor={`${fieldId}-name`}>Name</Label>
              <Input id={`${fieldId}-name`} value={name} onChange={(event) => setName(event.target.value)} autoFocus required maxLength={255} disabled={saving} />
            </div>
            <div className="space-y-2">
              <Label htmlFor={`${fieldId}-description`}>Description (optional)</Label>
              <Textarea id={`${fieldId}-description`} value={description} onChange={(event) => setDescription(event.target.value)} disabled={saving} />
            </div>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <DialogFooter>
              <Button type="button" variant="outline" disabled={saving} onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" loading={saving} disabled={saving || !name.trim()}>Create category</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
