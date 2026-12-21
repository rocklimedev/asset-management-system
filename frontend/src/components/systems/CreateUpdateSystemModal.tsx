import {
  AttachmentFields,
  RecordAttachments,
  usePendingAttachments,
} from '../attachments/RecordAttachments';
import { ComputerCategorySelect } from './ComputerCategorySelect';
import { LaptopAssetPicker, type LaptopSelection } from './LaptopAssetPicker';
import { useGetEmployeesQuery } from '../../services/api/employees.api';
import { useEffect, useRef, useState } from 'react';
import { Cpu, Wifi, Cloud, HardDrive, Monitor } from 'lucide-react';

import {
  useCreateSystemMutation,
  useAssignAssetMutation,
  useAssignSystemMutation,
  useUpdateSystemMutation,
  useUpsertSystemSpecsMutation,
  useGetSystemSpecsQuery,
} from '../../services/api/asset.api';

import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Label } from '../../components/ui/label';
import { Textarea } from '../../components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '../../components/ui/dialog';
import { toast } from '../../components/ui/toast';

import {
  emptySpecs,
  specsToForm,
  apiErrorMessage,
  type OrganisationInfo,
  type SpecsForm,
  type SystemWithOrganisation,
} from '../../types/systems';

type Props = {
  open: boolean;
  /** Pass a system to edit it, or omit/null for "new system". */
  system?: SystemWithOrganisation | null;
  organisations: OrganisationInfo[];
  onClose: () => void;
  onSaved: (systemId: string) => void;
};

type EditorState = {
  computerParts: string;
  accessories: string;
  categoryId: string;
  name: string;
  systemTag: string;
  notes: string;
  organisationId: string;
};

const emptyEditor: EditorState = {
  computerParts: '',
  accessories: '',
  categoryId: '',
  name: '',
  systemTag: '',
  notes: '',
  organisationId: '',
};

export function CreateUpdateSystemModal({ open, system, organisations, onClose, onSaved }: Props) {
  const attachments = usePendingAttachments(open, system?.id);
  const [laptop, setLaptop] = useState<LaptopSelection>(null);
  const [employeeId, setEmployeeId] = useState('');
  const [employeeSearch, setEmployeeSearch] = useState('');
  const progress = useRef<{ id?: string; laptopUnitId?: string; assignedEmployeeId?: string }>({});
  const savingRef = useRef(false);
  const [saving, setSaving] = useState(false);
  const [assignAsset, assetAssignment] = useAssignAssetMutation();
  const [assignSystem, systemAssignment] = useAssignSystemMutation();
  const { currentData: employeeData, isFetching: loadingEmployees } = useGetEmployeesQuery(
    { search: employeeSearch },
    { skip: !open },
  );
  const employees = (
    Array.isArray(employeeData) ? employeeData : (employeeData?.items ?? [])
  ).filter((employee) => employee.status === 'ACTIVE' || employee.status === 'ON_LEAVE');
  useEffect(() => {
    progress.current = {};
    setLaptop(null);
    setEmployeeId('');
    setEmployeeSearch('');
  }, [open, system?.id]);
  const [editor, setEditor] = useState<EditorState>(emptyEditor);
  const [specsForm, setSpecsForm] = useState<SpecsForm>({ ...emptySpecs });

  const [create, createState] = useCreateSystemMutation();
  const [update, updateState] = useUpdateSystemMutation();
  const [upsertSpecs, upsertSpecsState] = useUpsertSystemSpecsMutation();

  // Fetch fresh specs for the system being edited rather than relying on
  // whatever was embedded in the list row.
  const {
    data: specsResponse,
    isFetching: loadingSpecs,
    isError: specsError,
  } = useGetSystemSpecsQuery(system?.id ?? '', {
    skip: !open || !system?.id,
  });

  const existingSpecs = specsResponse;

  useEffect(() => {
    if (!open || savingRef.current) return;

    if (system) {
      setEditor({
        categoryId: system.categoryId ?? '',
        name: system.name,
        computerParts: system.computerParts ?? '',
        accessories: system.accessories ?? '',
        systemTag: system.systemTag,
        notes: system.notes ?? '',
        organisationId: system.organisationId ?? '',
      });
    } else {
      setEditor(emptyEditor);
      setSpecsForm({ ...emptySpecs });
    }
  }, [open, system]);

  useEffect(() => {
    if (open && system?.id) {
      setSpecsForm(specsToForm(existingSpecs));
    }
  }, [open, system?.id, existingSpecs]);

  const busy =
    saving ||
    assetAssignment.isLoading ||
    systemAssignment.isLoading ||
    createState.isLoading ||
    updateState.isLoading ||
    upsertSpecsState.isLoading;

  function updateSpec(field: keyof SpecsForm, value: string) {
    setSpecsForm((current) => ({ ...current, [field]: value }));
  }

  function close() {
    if (busy) return;
    onClose();
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (busy || (laptop && !laptop.assetUnitId)) return;
    savingRef.current = true;
    setSaving(true);

    try {
      const body = {
        categoryId: editor.categoryId,
        name: editor.name.trim(),
        computerParts: editor.computerParts.trim() || null,
        accessories: editor.accessories.trim() || null,
        ...(system && { systemTag: editor.systemTag.trim() }),
        notes: editor.notes.trim() || null,
        organisationId: editor.organisationId || null,
      };

      const existingId = system?.id ?? progress.current.id;
      const result = existingId
        ? await update({ body, id: existingId }).unwrap()
        : await create(body).unwrap();
      progress.current.id = result.id;

      const systemId = result.id;

      await upsertSpecs({
        systemId,
        body: {
          processor: specsForm.processor.trim() || null,
          ram: specsForm.ram.trim() || null,
          localStorage: specsForm.localStorage.trim() || null,
          graphicsCard: specsForm.graphicsCard.trim() || null,
          motherboard: specsForm.motherboard.trim() || null,
          powerSupply: specsForm.powerSupply.trim() || null,
          monitor: specsForm.monitor.trim() || null,
          monitorSize: specsForm.monitorSize.trim() || null,
          operatingSystem: specsForm.operatingSystem.trim() || null,
          osVersion: specsForm.osVersion.trim() || null,
          cloudStorage: specsForm.cloudStorage.trim() || null,
          cloudStorageEmail: specsForm.cloudStorageEmail.trim() || null,
          cloudStoragePassword: specsForm.cloudStoragePassword.trim() || undefined,
          macAddress: specsForm.macAddress.trim() || null,
          ipAddress: specsForm.ipAddress.trim() || null,
          notes: specsForm.notes.trim() || null,
        },
      }).unwrap();

      if (laptop && !progress.current.laptopUnitId) {
        await assignAsset({
          id: laptop.assetId,
          assetUnitId: laptop.assetUnitId,
          systemId,
        }).unwrap();
        progress.current.laptopUnitId = laptop.assetUnitId;
      }
      if (
        employeeId &&
        employeeId !== system?.employeeId &&
        progress.current.assignedEmployeeId !== employeeId
      ) {
        await assignSystem({ id: systemId, employeeId }).unwrap();
        progress.current.assignedEmployeeId = employeeId;
      }
      await attachments.save('systems', systemId);
      toast.add({ title: 'System saved', type: 'success' });
      onSaved(systemId);
    } catch (error) {
      toast.add({
        title: 'Could not save system',
        description: `${apiErrorMessage(error)}${progress.current.id ? ' Computer details were saved. Retry to finish the remaining steps.' : ''}`,
        type: 'error',
      });
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && close()}>
      <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{system ? 'Edit system' : 'New system'}</DialogTitle>

          <DialogDescription>
            A system groups the assets and computer parts that make up a desktop PC or laptop.
            Organisation is optional. Choose a laptop and employee below, or leave assignment for
            later.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={save} className="space-y-6">
          {system?.id && <RecordAttachments resource="systems" id={system.id} readOnly />}
          <AttachmentFields
            files={attachments.files}
            setFiles={attachments.setFiles}
            disabled={busy}
          />
          {/* ============================================================
              SYSTEM INFORMATION
          ============================================================ */}

          <div className="space-y-4">
            <div className="flex items-center gap-2 border-b pb-2">
              <Monitor className="h-4 w-4" />
              <h3 className="font-medium">System Information</h3>
            </div>

            <ComputerCategorySelect
              value={editor.categoryId}
              organisationId={editor.organisationId}
              disabled={busy || Boolean(progress.current.laptopUnitId)}
              onChange={(categoryId) => {
                setEditor((current) => ({ ...current, categoryId }));
                setLaptop(null);
              }}
            />
            <LaptopAssetPicker
              key={editor.categoryId}
              categoryId={editor.categoryId}
              value={laptop}
              onChange={setLaptop}
              system={system}
              disabled={busy || Boolean(progress.current.laptopUnitId)}
            />
            <div className="space-y-2 rounded-md border p-3">
              <Label htmlFor="computer-team member">
                Assign this computer to an employee (optional)
              </Label>
              <Input
                aria-label="Search team member to assign computer"
                placeholder="Search team members"
                value={employeeSearch}
                disabled={busy}
                onChange={(event) => setEmployeeSearch(event.target.value)}
              />
              <select
                id="computer-team member"
                value={employeeId}
                disabled={busy || loadingEmployees}
                onChange={(event) => setEmployeeId(event.target.value)}
                className="h-10 w-full rounded-md border bg-background px-3 text-sm"
              >
                <option value="">
                  {system?.employeeId
                    ? 'Keep current team member'
                    : 'Assign later — keep in inventory'}
                </option>
                {employeeId && !employees.some((employee) => employee.id === employeeId) && (
                  <option value={employeeId}>Selected employee</option>
                )}
                {employees.map((employee) => (
                  <option key={employee.id} value={employee.id}>
                    {employee.name} · {employee.employeeCode}
                  </option>
                ))}
              </select>
              <p className="text-xs text-muted-foreground">
                The linked laptop and all other computer assets follow this employee assignment.
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="system-tag">System tag</Label>
                <Input
                  id="system-tag"
                  readOnly={!system}
                  required={!!system}
                  maxLength={100}
                  placeholder="Assigned on save"
                  value={editor.systemTag}
                  onChange={(e) => setEditor((c) => ({ ...c, systemTag: e.target.value }))}
                />
              </div>

              <div>
                <Label htmlFor="system-name">Name</Label>
                <Input
                  id="system-name"
                  required
                  maxLength={255}
                  placeholder="Design workstation"
                  value={editor.name}
                  onChange={(e) => setEditor((c) => ({ ...c, name: e.target.value }))}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="system-organisation">Organisation</Label>

              <select
                id="system-organisation"
                value={editor.organisationId}
                onChange={(e) =>
                  setEditor((c) => ({
                    ...c,
                    organisationId: e.target.value,
                  }))
                }
                className="h-10 w-full rounded-md border bg-background px-3 text-sm"
              >
                <option value="">No organisation</option>

                {organisations.map((organisation) => (
                  <option key={organisation.id} value={organisation.id}>
                    {organisation.name || organisation.id}
                  </option>
                ))}
              </select>

              <p className="text-xs text-muted-foreground">
                Leave this empty for a system that is not scoped to an organisation.
              </p>

              {system?.employeeId && editor.organisationId !== (system.organisationId ?? '') && (
                <p className="rounded-md border border-warning-border bg-warning-muted p-2 text-xs text-warning-strong">
                  If the system is currently assigned, the backend will verify that its employee
                  belongs to the selected organisation.
                </p>
              )}
            </div>

            <div>
              <Label htmlFor="system-notes">System notes</Label>
              <Textarea
                id="system-notes"
                maxLength={5000}
                value={editor.notes}
                onChange={(e) => setEditor((c) => ({ ...c, notes: e.target.value }))}
              />
            </div>
          </div>

          {/* ============================================================
              HARDWARE
          ============================================================ */}

          <div className="space-y-4 rounded-xl border p-4">
            <div className="flex items-center gap-2 border-b pb-3">
              <Cpu className="h-4 w-4" />
              <div>
                <h3 className="font-medium">Computer Parts</h3>
                <p className="text-xs text-muted-foreground">
                  Core hardware configuration of this system.
                </p>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="processor">Processor</Label>
                <Input
                  id="processor"
                  placeholder="Intel Core i7-14700K"
                  value={specsForm.processor}
                  onChange={(e) => updateSpec('processor', e.target.value)}
                />
              </div>

              <div>
                <Label htmlFor="ram">RAM</Label>
                <Input
                  id="ram"
                  placeholder="32 GB DDR5"
                  value={specsForm.ram}
                  onChange={(e) => updateSpec('ram', e.target.value)}
                />
              </div>

              <div>
                <Label htmlFor="local-storage">Local Storage</Label>
                <Input
                  id="local-storage"
                  placeholder="1 TB NVMe SSD"
                  value={specsForm.localStorage}
                  onChange={(e) => updateSpec('localStorage', e.target.value)}
                />
              </div>

              <div>
                <Label htmlFor="graphics-card">Graphics Card</Label>
                <Input
                  id="graphics-card"
                  placeholder="NVIDIA RTX 4070 12GB"
                  value={specsForm.graphicsCard}
                  onChange={(e) => updateSpec('graphicsCard', e.target.value)}
                />
              </div>

              <div>
                <Label htmlFor="motherboard">Motherboard</Label>
                <Input
                  id="motherboard"
                  placeholder="ASUS ROG STRIX B650"
                  value={specsForm.motherboard}
                  onChange={(e) => updateSpec('motherboard', e.target.value)}
                />
              </div>

              <div>
                <Label htmlFor="power-supply">Power Supply</Label>
                <Input
                  id="power-supply"
                  placeholder="750W 80+ Gold"
                  value={specsForm.powerSupply}
                  onChange={(e) => updateSpec('powerSupply', e.target.value)}
                />
              </div>

              <div>
                <Label htmlFor="monitor">Monitor</Label>
                <Input
                  id="monitor"
                  placeholder="Dell U2723QE"
                  value={specsForm.monitor}
                  onChange={(e) => updateSpec('monitor', e.target.value)}
                />
              </div>

              <div>
                <Label htmlFor="monitor-size">Monitor Size</Label>
                <Input
                  id="monitor-size"
                  placeholder="27 inch"
                  value={specsForm.monitorSize}
                  onChange={(e) => updateSpec('monitorSize', e.target.value)}
                />
              </div>
            </div>
          </div>

          {/* ============================================================
              OS + NETWORK
          ============================================================ */}

          <div className="space-y-4 rounded-xl border p-4">
            <div className="flex items-center gap-2 border-b pb-3">
              <Wifi className="h-4 w-4" />
              <div>
                <h3 className="font-medium">Operating System & Network</h3>
                <p className="text-xs text-muted-foreground">
                  Software, network and device identification.
                </p>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="operating-system">Operating System</Label>
                <Input
                  id="operating-system"
                  placeholder="Windows 11 Pro"
                  value={specsForm.operatingSystem}
                  onChange={(e) => updateSpec('operatingSystem', e.target.value)}
                />
              </div>

              <div>
                <Label htmlFor="os-version">OS Version</Label>
                <Input
                  id="os-version"
                  placeholder="24H2"
                  value={specsForm.osVersion}
                  onChange={(e) => updateSpec('osVersion', e.target.value)}
                />
              </div>

              <div>
                <Label htmlFor="mac-address">MAC Address</Label>
                <Input
                  id="mac-address"
                  placeholder="00:1A:2B:3C:4D:5E"
                  value={specsForm.macAddress}
                  onChange={(e) => updateSpec('macAddress', e.target.value)}
                />
              </div>

              <div>
                <Label htmlFor="ip-address">IP Address</Label>
                <Input
                  id="ip-address"
                  placeholder="192.168.1.100"
                  value={specsForm.ipAddress}
                  onChange={(e) => updateSpec('ipAddress', e.target.value)}
                />
              </div>
            </div>
          </div>

          {/* ============================================================
              CLOUD STORAGE
          ============================================================ */}

          <div className="space-y-4 rounded-xl border p-4">
            <div className="flex items-center gap-2 border-b pb-3">
              <Cloud className="h-4 w-4" />
              <div>
                <h3 className="font-medium">Cloud Storage</h3>
                <p className="text-xs text-muted-foreground">
                  Cloud storage service and account details.
                </p>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="cloud-storage">Cloud Storage</Label>
                <Input
                  id="cloud-storage"
                  placeholder="Google Drive / OneDrive / Dropbox"
                  value={specsForm.cloudStorage}
                  onChange={(e) => updateSpec('cloudStorage', e.target.value)}
                />
              </div>

              <div>
                <Label htmlFor="cloud-storage-email">Cloud Storage Email</Label>
                <Input
                  id="cloud-storage-email"
                  type="email"
                  placeholder="user@example.com"
                  value={specsForm.cloudStorageEmail}
                  onChange={(e) => updateSpec('cloudStorageEmail', e.target.value)}
                />
              </div>

              <div className="sm:col-span-2">
                <Label htmlFor="cloud-storage-password">Cloud Storage Password</Label>
                <Input
                  id="cloud-storage-password"
                  type="password"
                  placeholder={system ? 'Leave blank to keep existing password' : 'Enter password'}
                  value={specsForm.cloudStoragePassword}
                  onChange={(e) => updateSpec('cloudStoragePassword', e.target.value)}
                />
                <p className="mt-1 text-xs text-muted-foreground">
                  Password is stored securely by the backend and is never loaded back into this
                  form.
                </p>
              </div>
            </div>
          </div>

          {/* ============================================================
              SPEC NOTES
          ============================================================ */}

          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <HardDrive className="h-4 w-4" />
              <Label htmlFor="spec-notes">Computer Parts Notes</Label>
            </div>
            <Textarea
              id="spec-notes"
              placeholder="Additional hardware or configuration notes..."
              maxLength={5000}
              value={specsForm.notes}
              onChange={(e) => updateSpec('notes', e.target.value)}
            />
          </div>

          {(['computerParts', 'accessories'] as const).map((field) => (
            <div key={field} className="space-y-2">
              <Label htmlFor={field}>
                {field === 'computerParts' ? 'Additional Parts' : 'Accessories'}
              </Label>
              <Textarea
                id={field}
                maxLength={5000}
                disabled={busy}
                placeholder={
                  field === 'computerParts'
                    ? 'SSD, RAM, processor, graphics card…'
                    : 'Laptop bag, stand, cables, adapters…'
                }
                value={editor[field]}
                onChange={(event) =>
                  setEditor((current) => ({ ...current, [field]: event.target.value }))
                }
              />
            </div>
          ))}
          {system && loadingSpecs && (
            <p className="text-xs text-muted-foreground">Loading computer parts…</p>
          )}

          {system && specsError && (
            <p className="text-sm text-destructive">Could not load computer parts.</p>
          )}

          <div className="flex items-center justify-end gap-2 border-t pt-4">
            <Button type="button" variant="outline" disabled={busy} onClick={close}>
              Cancel
            </Button>

            <Button
              type="submit"
              disabled={
                busy ||
                loadingSpecs ||
                Boolean(laptop && !laptop.assetUnitId) ||
                !editor.categoryId ||
                !editor.name.trim() ||
                Boolean(system && !editor.systemTag.trim())
              }
            >
              {busy ? 'Saving…' : system ? 'Save changes' : 'Create system'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default CreateUpdateSystemModal;
