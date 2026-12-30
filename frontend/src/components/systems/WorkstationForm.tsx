import {
  AttachmentFields,
  RecordAttachments,
  usePendingAttachments,
} from '../attachments/RecordAttachments';
import { ComputerCategorySelect } from './ComputerCategorySelect';
import { LaptopAssetPicker, type LaptopSelection } from './LaptopAssetPicker';
import { useGetEmployeesQuery } from '../../services/api/employees.api';
import { useRef, useState } from 'react';
import { ArrowLeft, Cpu, Wifi, Cloud, HardDrive, Monitor } from 'lucide-react';
import { PageHeader } from '../layout/PageHeader';
import type { SystemSpecs } from '../../services/api/asset.api';

import {
  useCreateSystemMutation,
  useAssignAssetMutation,
  useAssignSystemMutation,
  useUpdateSystemMutation,
  useUpsertSystemSpecsMutation,
} from '../../services/api/asset.api';

import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Label } from '../../components/ui/label';
import { Textarea } from '../../components/ui/textarea';
import { toast } from '../../components/ui/toast';

import {
  specsToForm,
  apiErrorMessage,
  getWorkstationIdentity,
  type OrganisationInfo,
  type SpecsForm,
  type SystemWithOrganisation,
} from '../../types/systems';

type Props = {
  /** Pass a system to edit it, or omit/null for "new system". */
  system?: SystemWithOrganisation | null;
  organisations: OrganisationInfo[];
  initialSpecs?: SystemSpecs | null;
  onClose: () => void;
  onSaved: (systemId: string) => void;
};

type EditorState = {
  deviceId: string;
  serialNumber: string;
  computerParts: string;
  accessories: string;
  categoryId: string;
  name: string;
  systemTag: string;
  notes: string;
  organisationId: string;
};

const emptyEditor: EditorState = {
  deviceId: '',
  serialNumber: '',
  computerParts: '',
  accessories: '',
  categoryId: '',
  name: '',
  systemTag: '',
  notes: '',
  organisationId: '',
};

export function WorkstationForm({ system, organisations, initialSpecs, onClose, onSaved }: Props) {
  const attachments = usePendingAttachments(true, system?.id);
  const [laptop, setLaptop] = useState<LaptopSelection>(null);
  const [employeeId, setEmployeeId] = useState('');
  const [employeeSearch, setEmployeeSearch] = useState('');
  const progress = useRef<{ id?: string; laptopUnitId?: string; assignedEmployeeId?: string }>({});
  const savingRef = useRef(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [assignAsset, assetAssignment] = useAssignAssetMutation();
  const [assignSystem, systemAssignment] = useAssignSystemMutation();
  const { currentData: employeeData, isFetching: loadingEmployees } = useGetEmployeesQuery(
    { search: employeeSearch },
  );
  const employees = (
    Array.isArray(employeeData) ? employeeData : (employeeData?.items ?? [])
  ).filter((employee) => employee.status === 'ACTIVE' || employee.status === 'ON_LEAVE');
  const [editor, setEditor] = useState<EditorState>(() =>
    system
      ? {
          categoryId: system.categoryId ?? '',
          deviceId: system.deviceId ?? '',
          serialNumber: system.serialNumber ?? '',
          name: system.name,
          computerParts: system.computerParts ?? '',
          accessories: system.accessories ?? '',
          systemTag: system.systemTag,
          notes: system.notes ?? '',
          organisationId: system.organisationId ?? '',
        }
      : { ...emptyEditor, systemTag: `COMP-${Date.now().toString(36).slice(-5).toUpperCase()}` },
  );
  const [specsForm, setSpecsForm] = useState<SpecsForm>(() => specsToForm(initialSpecs));
  const linkedIdentity = system && editor.categoryId === system.categoryId ? getWorkstationIdentity(system) : undefined;
  const selectedIdentity = laptop?.assetUnitId ? laptop : undefined;
  const inheritedIdentity = selectedIdentity ?? (linkedIdentity?.linkedLaptopCount ? linkedIdentity : undefined);

  const [create, createState] = useCreateSystemMutation();
  const [update, updateState] = useUpdateSystemMutation();
  const [upsertSpecs, upsertSpecsState] = useUpsertSystemSpecsMutation();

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
    if (savingRef.current || busy || (laptop && !laptop.assetUnitId) || !editor.categoryId || !editor.name.trim() || !editor.systemTag.trim()) return;
    savingRef.current = true;
    setSaving(true);
    setFormError('');

    try {
      const body = {
        categoryId: editor.categoryId,
        ...(!inheritedIdentity ? {
          deviceId: editor.deviceId.trim() || null,
          serialNumber: editor.serialNumber.trim() || null,
        } : {}),
        name: editor.name.trim(),
        computerParts: editor.computerParts.trim() || null,
        accessories: editor.accessories.trim() || null,
        systemTag: editor.systemTag.trim(),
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
      toast.add({ title: system ? 'Workstation updated' : 'Workstation created', type: 'success' });
      onSaved(systemId);
    } catch (error) {
      const message = `${apiErrorMessage(error)}${progress.current.id ? ' Workstation details were saved. Retry to finish the remaining steps.' : ''}`;
      setFormError(message);
      toast.add({ title: 'Could not save workstation', description: message, type: 'error' });
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8">
      <header className="mb-6">
        <button type="button" onClick={close} disabled={busy} className="mb-3 inline-flex items-center gap-1.5 rounded text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to asset manager
        </button>
        <PageHeader
          title={system ? 'Edit workstation' : 'Create workstation'}
          description="Manage computer details, hardware, linked assets and optional employee assignment."
        />
      </header>
      <form onSubmit={save} className="space-y-5">
        <fieldset disabled={busy} className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
          <div className="min-w-0 space-y-5">
          {/* ============================================================
              SYSTEM INFORMATION
          ============================================================ */}

          <section className="space-y-4 rounded-xl border border-border bg-card p-4 shadow-card sm:p-5">
            <div className="flex items-center gap-2 border-b pb-3">
              <Monitor className="h-4 w-4" />
              <h2 className="text-sm font-semibold">Workstation details</h2>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="system-tag">Workstation tag</Label>
                <Input
                  id="system-tag"
                  required
                  maxLength={100}
                  placeholder="COMP-001"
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

            <div className="grid gap-4 sm:grid-cols-2">
              <div><Label htmlFor="workstation-device-id">Device ID</Label><Input id="workstation-device-id" maxLength={255} value={inheritedIdentity ? inheritedIdentity.deviceId ?? '' : editor.deviceId} readOnly={Boolean(inheritedIdentity)} onChange={(e) => setEditor((c) => ({ ...c, deviceId: e.target.value }))} /></div>
              <div><Label htmlFor="workstation-serial-number">Serial number</Label><Input id="workstation-serial-number" maxLength={255} value={inheritedIdentity ? inheritedIdentity.serialNumber ?? '' : editor.serialNumber} readOnly={Boolean(inheritedIdentity)} onChange={(e) => setEditor((c) => ({ ...c, serialNumber: e.target.value }))} /></div>
              {inheritedIdentity && <p className="text-xs text-muted-foreground sm:col-span-2">These identifiers come from the laptop unit. Edit them in Inventory.</p>}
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
            <div>
              <Label htmlFor="system-notes">Workstation notes</Label>
              <Textarea
                id="system-notes"
                maxLength={5000}
                value={editor.notes}
                onChange={(e) => setEditor((c) => ({ ...c, notes: e.target.value }))}
              />
            </div>
          </section>

          {/* ============================================================
              HARDWARE
          ============================================================ */}

          <div className="space-y-4 rounded-xl border border-border bg-card p-4 shadow-card sm:p-5">
            <div className="flex items-center gap-2 border-b pb-3">
              <Cpu className="h-4 w-4" />
              <div>
                <h2 className="text-sm font-semibold">Hardware specifications</h2>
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
                <Label htmlFor="local-storage">Local storage</Label>
                <Input
                  id="local-storage"
                  placeholder="1 TB NVMe SSD"
                  value={specsForm.localStorage}
                  onChange={(e) => updateSpec('localStorage', e.target.value)}
                />
              </div>

              <div>
                <Label htmlFor="graphics-card">Graphics card</Label>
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
                <Label htmlFor="power-supply">Power supply</Label>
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
                <Label htmlFor="monitor-size">Monitor size</Label>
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

          <div className="space-y-4 rounded-xl border border-border bg-card p-4 shadow-card sm:p-5">
            <div className="flex items-center gap-2 border-b pb-3">
              <Wifi className="h-4 w-4" />
              <div>
                <h2 className="text-sm font-semibold">Operating system & network</h2>
                <p className="text-xs text-muted-foreground">
                  Software, network and device identification.
                </p>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="operating-system">Operating system</Label>
                <Input
                  id="operating-system"
                  placeholder="Windows 11 Pro"
                  value={specsForm.operatingSystem}
                  onChange={(e) => updateSpec('operatingSystem', e.target.value)}
                />
              </div>

              <div>
                <Label htmlFor="os-version">OS version</Label>
                <Input
                  id="os-version"
                  placeholder="24H2"
                  value={specsForm.osVersion}
                  onChange={(e) => updateSpec('osVersion', e.target.value)}
                />
              </div>

              <div>
                <Label htmlFor="mac-address">MAC address</Label>
                <Input
                  id="mac-address"
                  placeholder="00:1A:2B:3C:4D:5E"
                  value={specsForm.macAddress}
                  onChange={(e) => updateSpec('macAddress', e.target.value)}
                />
              </div>

              <div>
                <Label htmlFor="ip-address">IP address</Label>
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

          <div className="space-y-4 rounded-xl border border-border bg-card p-4 shadow-card sm:p-5">
            <div className="flex items-center gap-2 border-b pb-3">
              <Cloud className="h-4 w-4" />
              <div>
                <h2 className="text-sm font-semibold">Cloud storage</h2>
                <p className="text-xs text-muted-foreground">
                  Cloud storage service and account details.
                </p>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="cloud-storage">Cloud storage</Label>
                <Input
                  id="cloud-storage"
                  placeholder="Google Drive / OneDrive / Dropbox"
                  value={specsForm.cloudStorage}
                  onChange={(e) => updateSpec('cloudStorage', e.target.value)}
                />
              </div>

              <div>
                <Label htmlFor="cloud-storage-email">Cloud storage email</Label>
                <Input
                  id="cloud-storage-email"
                  type="email"
                  placeholder="user@example.com"
                  value={specsForm.cloudStorageEmail}
                  onChange={(e) => updateSpec('cloudStorageEmail', e.target.value)}
                />
              </div>

              <div className="sm:col-span-2">
                <Label htmlFor="cloud-storage-password">Cloud storage password</Label>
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

          <section className="space-y-3 rounded-xl border border-border bg-card p-4 shadow-card sm:p-5">
            <div className="flex items-center gap-2">
              <HardDrive className="h-4 w-4" />
              <Label htmlFor="spec-notes">Specification notes</Label>
            </div>
            <Textarea
              id="spec-notes"
              placeholder="Additional hardware or configuration notes..."
              maxLength={5000}
              value={specsForm.notes}
              onChange={(e) => updateSpec('notes', e.target.value)}
            />

          {(['computerParts', 'accessories'] as const).map((field) => (
            <div key={field} className="space-y-2">
              <Label htmlFor={field}>
                {field === 'computerParts' ? 'Computer parts' : 'Accessories'}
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
          </section>
          </div>
          <aside className="min-w-0 space-y-5">
            <section className="space-y-4 rounded-xl border border-border bg-card p-4 shadow-card sm:p-5">
              <h2 className="text-sm font-semibold">Assignment</h2>
            <div className="space-y-2">
              <Label htmlFor="workstation-employee">
                Team member (optional)
              </Label>
              <Input
                aria-label="Search team member to assign computer"
                placeholder="Search team members"
                value={employeeSearch}
                disabled={busy}
                onChange={(event) => setEmployeeSearch(event.target.value)}
              />
              <select
                id="workstation-employee"
                value={employeeId}
                disabled={busy || loadingEmployees}
                onChange={(event) => setEmployeeId(event.target.value)}
                className="h-10 w-full rounded-md border bg-background px-3 text-sm"
              >
                <option value="">
                  {system?.employeeId
                    ? `Keep ${system.employee?.name ?? 'current team member'}`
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
            </section>
            <section className="space-y-4 rounded-xl border border-border bg-card p-4 shadow-card sm:p-5">
              <h2 className="text-sm font-semibold">Invoices</h2>
              {system?.id && <RecordAttachments resource="systems" id={system.id} readOnly purpose="invoice" />}
              <AttachmentFields files={attachments.files} setFiles={attachments.setFiles} disabled={busy} purpose="invoice" />
            </section>
          </aside>
        </fieldset>
        <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-end gap-2 rounded-xl border border-border bg-card px-4 py-3 shadow-card sm:px-5">
          {formError && <p role="alert" className="w-full text-sm text-destructive sm:mr-auto sm:w-auto"> {formError}</p>}
          <Button type="button" variant="outline" disabled={busy} onClick={close}>Cancel</Button>
          <Button type="submit" disabled={busy || Boolean(laptop && !laptop.assetUnitId) || !editor.categoryId || !editor.name.trim() || !editor.systemTag.trim()}>
            {busy ? 'Saving...' : system ? 'Save changes' : 'Create workstation'}
          </Button>
        </div>
      </form>
    </div>
  );
}

export default WorkstationForm;
