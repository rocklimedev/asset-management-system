import { sentence } from '@/simple/look';
import {
  AttachmentFields,
  RecordAttachments,
  usePendingAttachments,
} from '../attachments/RecordAttachments';
import { OverlayRoot } from '@/components/ui/overlay-root';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Package, Plus, Trash2, X } from 'lucide-react';

import {
  useCreateAssetMutation,
  useUpdateAssetMutation,
  useUpdateAssetUnitMutation,
  useGetAssetUnitsByAssetQuery,
  useGetAssetCategoriesQuery,
  useCreateAssetCategoryMutation,
} from '../../services/api/asset.api';

import { toast } from '../ui/toast';

import { Input } from '../ui/input';
import { Button } from '../ui/button';

import type {
  Asset,
  AssetKind,
  AssetStatus,
  AssetCondition,
  CreateAssetRequest,
  UpdateAssetRequest,
  UpdateAssetUnitRequest,
} from '../../services/api/asset.api';

// ============================================================
// TYPES
// ============================================================

interface SelectOption {
  id: string;
  name: string;
}

interface ApiError {
  data?: {
    message?: string;
    error?: string;
  };
  message?: string;
}

type AssetTrackingMode = 'INDIVIDUAL' | 'QUANTITY';

function normalizeIdentities(rows: { imei?: string; simNumber?: string }[]) {
  return rows
    .map((row) => ({
      imei: row.imei?.trim() || undefined,
      simNumber: row.simNumber?.trim() || undefined,
    }))
    .filter((row) => row.imei || row.simNumber);
}

interface AssetUnitForm {
  id?: string;
  unitCode: string;
  serialNumber: string;
  deviceId: string;
  pcPassword: string;
  cellularIdentities: { imei?: string; simNumber?: string }[];
  status: AssetStatus;
  condition: AssetCondition;
  locationId: string;
  notes: string;
}

interface AssetFormValues {
  name: string;
  assetTag: string;

  kind: AssetKind | '';
  trackingMode: AssetTrackingMode;

  status: AssetStatus | '';
  condition: AssetCondition | '';

  categoryId: string;
  organisationId: string;
  locationId: string;

  manufacturer: string;
  model: string;

  quantity: number;
  reorderLevel: string;

  purchaseDate: string;
  purchasePrice: string;

  invoiceNumber: string;

  warrantyExpiry: string;

  notes: string;
}

interface CreateAssetModalProps {
  open: boolean;
  onClose: () => void;
  pool?: {
    name: string;
    kind: AssetKind;
    categoryId: string;
    organisationId?: string;
    locationId?: string;
    recipient: string;
    onCreated: (asset: { id: string; name: string }) => Promise<void>;
  };

  asset?: Asset | null;

  locations?: SelectOption[];

  vendors?: SelectOption[];
}

export type AssetCreationDraft = Partial<
  Pick<
    AssetFormValues,
    | 'name'
    | 'kind'
    | 'categoryId'
    | 'trackingMode'
    | 'quantity'
    | 'assetTag'
    | 'manufacturer'
    | 'model'
    | 'warrantyExpiry'
    | 'organisationId'
    | 'locationId'
    | 'purchasePrice'
  >
> & { serialNumbers?: string[] };

interface AssetFormProps extends CreateAssetModalProps {
  presentation?: 'modal' | 'page';
  organisations?: SelectOption[];
  draft?: AssetCreationDraft;
  onCreated?: (asset: { id: string; kind: AssetKind }) => void;
  onUpdated?: (asset: { id: string; kind: AssetKind }) => void;
}

// ============================================================
// CONSTANTS
// ============================================================

const KIND_OPTIONS: {
  value: AssetKind;
  label: string;
}[] = [
  {
    value: 'HARDWARE',
    label: 'Hardware',
  },
  {
    value: 'SOFTWARE',
    label: 'Software',
  },
];

const TRACKING_MODE_OPTIONS: {
  value: AssetTrackingMode;
  label: string;
  description: string;
}[] = [
  {
    value: 'INDIVIDUAL',
    label: 'Individual',
    description: 'Track each asset as a separate unit.',
  },
  {
    value: 'QUANTITY',
    label: 'Quantity',
    description: 'Track multiple units under one asset record.',
  },
];

const STATUS_OPTIONS: {
  value: AssetStatus;
  label: string;
}[] = [
  {
    value: 'AVAILABLE',
    label: 'Available',
  },
  {
    value: 'ASSIGNED',
    label: 'Assigned',
  },
  {
    value: 'REPAIR',
    label: 'Repair',
  },
  {
    value: 'LOST',
    label: 'Lost',
  },
  {
    value: 'DAMAGED',
    label: 'Damaged',
  },
  {
    value: 'RETIRED',
    label: 'Retired',
  },
  {
    value: 'DISPOSED',
    label: 'Disposed',
  },
];

const CONDITION_OPTIONS: {
  value: AssetCondition;
  label: string;
}[] = [
  {
    value: 'NEW',
    label: 'New',
  },
  {
    value: 'GOOD',
    label: 'Good',
  },
  {
    value: 'FAIR',
    label: 'Fair',
  },
  {
    value: 'POOR',
    label: 'Poor',
  },
];

const EMPTY_FORM: AssetFormValues = {
  name: '',
  assetTag: '',

  kind: '',
  trackingMode: 'QUANTITY',

  status: 'AVAILABLE',
  condition: 'GOOD',

  categoryId: '',
  organisationId: '',
  locationId: '',

  manufacturer: '',
  model: '',

  quantity: 1,
  reorderLevel: '',

  purchaseDate: '',
  purchasePrice: '',

  invoiceNumber: '',

  warrantyExpiry: '',

  notes: '',
};

const SELECT_CLASSES =
  'h-10 w-full rounded-md border border-border bg-card px-3 text-sm text-foreground outline-none focus:border-ring disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground';

const LABEL_CLASSES = 'mb-1 block text-xs font-medium text-muted-foreground';

// ============================================================
// HELPERS
// ============================================================

function getErrorMessage(error: unknown, fallback: string): string {
  if (!error) {
    return fallback;
  }

  const apiError = error as ApiError;

  return apiError.data?.message || apiError.data?.error || apiError.message || fallback;
}

function createEmptyUnit(
  index: number,
  defaults?: {
    status?: AssetStatus;
    condition?: AssetCondition;
  },
): AssetUnitForm {
  const uniqueSuffix = crypto.randomUUID().slice(0, 8).toUpperCase();

  return {
    unitCode: `UNIT-${String(index + 1).padStart(3, '0')}-${uniqueSuffix}`,
    serialNumber: '',
    deviceId: '',
    pcPassword: '',
    cellularIdentities: [],
    status: defaults?.status === 'IDLE' ? 'AVAILABLE' : (defaults?.status ?? 'AVAILABLE'),
    condition: defaults?.condition ?? 'GOOD',
    locationId: '',
    notes: '',
  };
}

function createUnits(
  quantity: number,
  status: AssetStatus,
  condition: AssetCondition,
): AssetUnitForm[] {
  const safeQuantity = Math.max(1, Math.floor(quantity || 1));

  return Array.from({ length: safeQuantity }, (_, index) =>
    createEmptyUnit(index, {
      status,
      condition,
    }),
  );
}

function assetToFormValues(asset: Asset): AssetFormValues {
  const trackingMode = ((asset as Asset & { trackingMode?: AssetTrackingMode }).trackingMode ??
    'QUANTITY') as AssetTrackingMode;

  return {
    name: asset.name ?? '',

    assetTag: asset.assetTag ?? '',

    kind: asset.kind ?? '',

    trackingMode,

    status: asset.status ?? 'AVAILABLE',

    condition: asset.condition ?? 'GOOD',

    categoryId: asset.categoryId ?? '',
    organisationId: asset.organisationId ?? '',
    locationId: asset.locationId ?? '',

    manufacturer: asset.manufacturer ?? '',

    model: asset.model ?? '',

    quantity: Math.max(0, Number(asset.quantity ?? 1)),
    reorderLevel: asset.reorderLevel == null ? '' : String(asset.reorderLevel),

    purchaseDate: asset.purchaseDate ? String(asset.purchaseDate).slice(0, 10) : '',
    purchasePrice: asset.purchasePrice == null ? '' : String(asset.purchasePrice),

    invoiceNumber: asset.invoiceNumber ?? '',

    warrantyExpiry: asset.warrantyExpiry ? String(asset.warrantyExpiry).slice(0, 10) : '',

    notes: asset.notes ?? '',
  };
}

/** Update only fields the editor actually changed. Never rewrite custody or stock. */
export function assetEditPayload(
  id: string,
  values: AssetFormValues,
  before: AssetFormValues,
): UpdateAssetRequest {
  const changed = <K extends keyof AssetFormValues>(key: K) => values[key] !== before[key];
  return {
    id,
    ...(changed('name') ? { name: values.name.trim() } : {}),
    ...(changed('assetTag') ? { assetTag: values.assetTag.trim() || null } : {}),
    ...(changed('kind') && values.kind ? { kind: values.kind } : {}),
    ...(changed('categoryId') ? { categoryId: values.categoryId } : {}),
    ...(changed('organisationId') ? { organisationId: values.organisationId || null } : {}),
    ...(changed('locationId') ? { locationId: values.locationId || null } : {}),
    ...(changed('condition') && values.condition ? { condition: values.condition } : {}),
    ...(changed('manufacturer') ? { manufacturer: values.manufacturer.trim() || null } : {}),
    ...(changed('model') ? { model: values.model.trim() || null } : {}),
    ...(changed('purchaseDate') ? { purchaseDate: values.purchaseDate || null } : {}),
    ...(changed('purchasePrice')
      ? { purchasePrice: values.purchasePrice.trim() ? Number(values.purchasePrice) : null }
      : {}),
    ...(changed('invoiceNumber') ? { invoiceNumber: values.invoiceNumber.trim() || null } : {}),
    ...(changed('warrantyExpiry') ? { warrantyExpiry: values.warrantyExpiry || null } : {}),
    ...(changed('reorderLevel')
      ? { reorderLevel: values.reorderLevel.trim() ? Number(values.reorderLevel) : null }
      : {}),
    ...(changed('notes') ? { notes: values.notes.trim() || null } : {}),
  };
}

export function unitEditPayload(
  unit: AssetUnitForm,
  before: AssetUnitForm,
): UpdateAssetUnitRequest | null {
  if (!unit.id) return null;
  const identities = normalizeIdentities(unit.cellularIdentities);
  const oldIdentities = normalizeIdentities(before.cellularIdentities);
  const payload: UpdateAssetUnitRequest = {
    id: unit.id,
    ...(unit.unitCode !== before.unitCode ? { unitCode: unit.unitCode.trim() } : {}),
    ...(unit.serialNumber !== before.serialNumber
      ? { serialNumber: unit.serialNumber.trim() || null }
      : {}),
    ...(unit.deviceId !== before.deviceId ? { deviceId: unit.deviceId.trim() || null } : {}),
    ...(unit.pcPassword ? { pcPassword: unit.pcPassword } : {}),
    ...(JSON.stringify(identities) !== JSON.stringify(oldIdentities)
      ? { cellularIdentities: identities }
      : {}),
    ...(unit.condition !== before.condition ? { condition: unit.condition } : {}),
    ...(unit.locationId !== before.locationId ? { locationId: unit.locationId || null } : {}),
    ...(unit.notes !== before.notes ? { notes: unit.notes.trim() || null } : {}),
  };
  return Object.keys(payload).length > 1 ? payload : null;
}

// ============================================================
// COMPONENT
// ============================================================

export function AssetForm({
  open,
  onClose,
  asset,
  locations = [],
  organisations = [],
  pool,
  presentation = 'modal',
  draft,
  onCreated,
  onUpdated,
}: AssetFormProps) {
  const page = presentation === 'page';
  const fieldId = useId();
  const attachments = usePendingAttachments(open, asset?.id);
  const savedId = useRef<string>();
  useEffect(() => {
    savedId.current = undefined;
  }, [open, asset?.id]);
  const isEditMode = Boolean(asset?.id);

  // ==========================================================
  // FORM STATE
  // ==========================================================

  const [values, setValues] = useState<AssetFormValues>(() =>
    asset ? assetToFormValues(asset) : EMPTY_FORM,
  );

  const [units, setUnits] = useState<AssetUnitForm[]>([]);
  const [saving, setSaving] = useState(false);
  const editSnapshot = useRef<{
    id: string;
    values: AssetFormValues;
    units: AssetUnitForm[];
  } | null>(null);
  const {
    currentData: fetchedUnits,
    isFetching: loadingUnits,
    isError: unitsError,
    refetch: refetchUnits,
  } = useGetAssetUnitsByAssetQuery(asset?.id ?? '', {
    skip: !open || !asset?.id,
    refetchOnMountOrArgChange: true,
  });

  const [formError, setFormError] = useState<string | null>(null);

  // ==========================================================
  // CATEGORY MODAL STATE
  // ==========================================================

  const [showCategoryModal, setShowCategoryModal] = useState(false);

  const [newCategoryName, setNewCategoryName] = useState('');

  const [newCategoryDescription, setNewCategoryDescription] = useState('');

  const [newCategoryType, setNewCategoryType] = useState<AssetKind>('HARDWARE');

  const [categoryError, setCategoryError] = useState<string | null>(null);

  // ==========================================================
  // RESET / HYDRATE FORM
  // ==========================================================

  useEffect(() => {
    if (!open) {
      editSnapshot.current = null;
      return;
    }
    if (
      saving ||
      (asset && (editSnapshot.current?.id === asset.id || !fetchedUnits || loadingUnits))
    ) {
      return;
    }

    setFormError(null);

    const { serialNumbers, ...draftValues } = draft ?? {};
    const nextValues = asset ? assetToFormValues(asset) : { ...EMPTY_FORM, ...draftValues };
    if (!asset && pool) {
      nextValues.name = pool.name;
      nextValues.kind = pool.kind;
      nextValues.categoryId = pool.categoryId;
    }

    setValues(nextValues);

    const existingUnits =
      fetchedUnits ??
      (
        asset as
          | (Asset & {
              units?: AssetUnitForm[];
            })
          | null
          | undefined
      )?.units ??
      [];

    if (asset || existingUnits.length > 0) {
      const hydrated = existingUnits.map((unit, index) => ({
        id: unit.id,
        unitCode: unit.unitCode || (asset ? '' : `UNIT-${String(index + 1).padStart(3, '0')}`),
        serialNumber: unit.serialNumber ?? '',
        deviceId: unit.deviceId ?? '',
        pcPassword: '',
        cellularIdentities: unit.cellularIdentities ?? [],
        status: unit.status ?? nextValues.status ?? 'AVAILABLE',
        condition: unit.condition ?? nextValues.condition ?? 'GOOD',
        locationId: unit.locationId ?? '',
        notes: unit.notes ?? '',
      }));
      if (asset) editSnapshot.current = { id: asset.id, values: nextValues, units: hydrated };
      setUnits(hydrated);
    } else {
      setUnits(
        createUnits(
          nextValues.trackingMode === 'INDIVIDUAL' ? 1 : nextValues.quantity,
          (nextValues.status || 'AVAILABLE') as AssetStatus,
          (nextValues.condition || 'GOOD') as AssetCondition,
        ).map((unit, index) => ({
          ...unit,
          serialNumber: serialNumbers?.[index] ?? unit.serialNumber,
        })),
      );
    }
  }, [open, asset, fetchedUnits, pool, draft, loadingUnits]);

  // ==========================================================
  // CATEGORY API
  // ==========================================================

  const {
    data: categoriesResponse,
    isLoading: isCategoriesLoading,
    isFetching: isCategoriesFetching,
  } = useGetAssetCategoriesQuery({
    isActive: true,
  });

  const categories = categoriesResponse ?? [];
  const selectableCategories = page
    ? categories.filter(
        (category) =>
          (!values.kind || category.type === values.kind) &&
          (!category.organisationId || category.organisationId === values.organisationId),
      )
    : categories;

  const [createAssetCategory, { isLoading: isCreatingCategory }] = useCreateAssetCategoryMutation();

  // ==========================================================
  // ASSET API
  // ==========================================================

  const [createAsset, { isLoading: isCreating }] = useCreateAssetMutation();

  const [updateAsset, { isLoading: isUpdating }] = useUpdateAssetMutation();
  const [updateAssetUnit, { isLoading: isUpdatingUnit }] = useUpdateAssetUnitMutation();

  const isSaving = saving || isCreating || isUpdating || isUpdatingUnit;
  const loadingEdit = isEditMode && !editSnapshot.current && !unitsError;
  const isSubmitting = isSaving || loadingEdit;

  // ==========================================================
  // FIELD HELPER
  // ==========================================================

  function setField<K extends keyof AssetFormValues>(key: K, value: AssetFormValues[K]) {
    setValues((current) => ({
      ...current,
      [key]: value,
    }));
  }

  // ==========================================================
  // TRACKING MODE
  // ==========================================================

  function handleTrackingModeChange(trackingMode: AssetTrackingMode) {
    if (trackingMode === values.trackingMode) return;
    setField('trackingMode', trackingMode);

    const quantity = trackingMode === 'INDIVIDUAL' ? 1 : Math.max(1, values.quantity || 1);

    setField('quantity', quantity);

    setUnits(
      createUnits(
        quantity,
        (values.status || 'AVAILABLE') as AssetStatus,
        (values.condition || 'GOOD') as AssetCondition,
      ),
    );
  }

  // ==========================================================
  // QUANTITY
  // ==========================================================

  function handleQuantityChange(value: string) {
    const parsed = Number(value);

    if (!Number.isFinite(parsed)) {
      return;
    }

    const quantity = Math.max(1, Math.floor(parsed));

    setField('quantity', quantity);

    if (values.trackingMode !== 'QUANTITY') {
      return;
    }

    setUnits((current) => {
      if (quantity === current.length) {
        return current;
      }

      if (quantity < current.length) {
        return current.slice(0, quantity);
      }

      const additionalUnits = Array.from(
        {
          length: quantity - current.length,
        },
        (_, index) =>
          createEmptyUnit(current.length + index, {
            status: (values.status || 'AVAILABLE') as AssetStatus,
            condition: (values.condition || 'GOOD') as AssetCondition,
          }),
      );

      return [...current, ...additionalUnits];
    });
  }

  // ==========================================================
  // UNIT HELPERS
  // ==========================================================

  function updateUnit<K extends keyof AssetUnitForm>(
    index: number,
    key: K,
    value: AssetUnitForm[K],
  ) {
    setUnits((current) =>
      current.map((unit, unitIndex) =>
        unitIndex === index
          ? {
              ...unit,
              [key]: value,
            }
          : unit,
      ),
    );
  }

  function regenerateUnitCodes() {
    setUnits((current) =>
      current.map((unit, index) => ({
        ...unit,
        unitCode: unit.unitCode || `UNIT-${String(index + 1).padStart(3, '0')}`,
      })),
    );
  }

  // ==========================================================
  // BUILD CREATE PAYLOAD
  // ==========================================================

  function buildCreatePayload(): CreateAssetRequest {
    if (!values.kind) {
      throw new Error('Asset kind is required.');
    }

    if (!values.categoryId) {
      throw new Error('Asset category is required.');
    }

    if (values.trackingMode === 'INDIVIDUAL' && units.length !== 1) {
      throw new Error('Individual assets must have exactly one unit record.');
    }

    if (values.trackingMode === 'QUANTITY' && units.length !== values.quantity) {
      throw new Error('Unit records must match the asset quantity.');
    }

    const normalizedUnits = units.map((unit, index) => ({
      unitCode: unit.unitCode.trim() || undefined,
      serialNumber: unit.serialNumber.trim() || undefined,
      deviceId: unit.deviceId.trim() || null,
      pcPassword: unit.pcPassword || undefined,
      cellularIdentities: normalizeIdentities(unit.cellularIdentities),
      status: unit.status || 'AVAILABLE',
      condition: unit.condition || 'GOOD',
      locationId:
        unit.locationId || pool?.locationId || (page ? values.locationId || undefined : undefined),
      notes: unit.notes.trim() || undefined,
    }));

    return {
      name: values.name.trim(),
      organisationId:
        pool?.organisationId || (page ? values.organisationId || undefined : undefined),
      locationId: pool?.locationId || (page ? values.locationId || undefined : undefined),
      assetTag: values.assetTag.trim() || undefined,
      kind: values.kind,
      trackingMode: values.trackingMode,
      quantity: values.trackingMode === 'INDIVIDUAL' ? 1 : values.quantity,
      status: values.status || undefined,
      condition: values.condition || undefined,
      categoryId: values.categoryId,
      manufacturer: values.manufacturer.trim() || undefined,
      model: values.model.trim() || undefined,
      purchaseDate: values.purchaseDate || undefined,
      purchasePrice: page && values.purchasePrice.trim() ? Number(values.purchasePrice) : undefined,
      reorderLevel: page && values.reorderLevel.trim() ? Number(values.reorderLevel) : undefined,
      invoiceNumber: values.invoiceNumber.trim() || undefined,
      warrantyExpiry: values.warrantyExpiry || undefined,
      notes: values.notes.trim() || undefined,
      initialUnits: normalizedUnits, // was `units: normalizedUnits`
    } as CreateAssetRequest;
  }

  // ==========================================================
  // BUILD UPDATE PAYLOAD
  // ==========================================================

  function buildUpdatePayload(): UpdateAssetRequest {
    if (!asset?.id || !editSnapshot.current) {
      throw new Error('Asset ID is required for update.');
    }
    return assetEditPayload(asset.id, values, editSnapshot.current.values);
  }

  // ==========================================================
  // VALIDATION
  // ==========================================================

  function validate(): string | null {
    if (!values.name.trim()) {
      return 'Asset name is required.';
    }

    if (!values.kind) {
      return 'Please select an asset kind.';
    }

    if (!values.categoryId) {
      return 'Please select a category.';
    }

    const before = editSnapshot.current?.values;
    const categoryChanged =
      !before ||
      before.categoryId !== values.categoryId ||
      before.kind !== values.kind ||
      before.organisationId !== values.organisationId;
    if (
      page &&
      categoryChanged &&
      !selectableCategories.some((category) => category.id === values.categoryId)
    ) {
      return 'Select a category that matches the asset type and organisation.';
    }

    if (
      page &&
      values.purchasePrice.trim() &&
      (!Number.isFinite(Number(values.purchasePrice)) || Number(values.purchasePrice) < 0)
    ) {
      return 'Purchase price must be a non-negative number.';
    }

    if (
      page &&
      values.reorderLevel.trim() &&
      (!Number.isInteger(Number(values.reorderLevel)) || Number(values.reorderLevel) < 0)
    ) {
      return 'Low stock alert must be a non-negative whole number.';
    }

    if (
      !isEditMode &&
      values.status === 'IDLE' &&
      units.some((unit) => unit.status === 'ASSIGNED')
    ) {
      return 'Return assigned units before marking the asset idle.';
    }

    if (
      pool &&
      (values.status !== 'AVAILABLE' || !units.some((unit) => unit.status === 'AVAILABLE'))
    ) {
      return 'Set the default status and at least one unit to Available for assignment.';
    }

    if (!isEditMode && (!Number.isInteger(values.quantity) || values.quantity < 1)) {
      return 'Quantity must be at least 1.';
    }

    if (!isEditMode && values.trackingMode === 'INDIVIDUAL' && units.length !== 1) {
      return 'Individual assets must have one unit record.';
    }

    if (!isEditMode && values.trackingMode === 'QUANTITY' && units.length !== values.quantity) {
      return `Please provide ${values.quantity} unit records.`;
    }

    for (let index = 0; index < units.length; index += 1) {
      const unit = units[index];

      for (const identity of unit.cellularIdentities) {
        if (identity.imei?.trim() && !/^\d{15}$/.test(identity.imei.trim())) {
          return `Unit ${index + 1}: IMEI must contain exactly 15 digits.`;
        }
        if ((identity.simNumber?.trim().length ?? 0) > 64) {
          return `Unit ${index + 1}: SIM number must be 64 characters or fewer.`;
        }
      }

      if (
        !unit.unitCode.trim() &&
        (!isEditMode ||
          editSnapshot.current?.units.find((original) => original.id === unit.id)?.unitCode !==
            unit.unitCode)
      ) {
        return `Unit ${index + 1}: unit code is required.`;
      }
    }

    return null;
  }

  // ==========================================================
  // CREATE CATEGORY
  // ==========================================================

  async function handleCreateCategory(event: React.FormEvent) {
    event.preventDefault();

    const name = newCategoryName.trim();

    if (!name) {
      setCategoryError('Category name is required.');
      return;
    }

    setCategoryError(null);

    try {
      const response = await createAssetCategory({
        name,

        description: newCategoryDescription.trim() || undefined,

        type: newCategoryType,

        isActive: true,
      }).unwrap();

      const createdCategory = response;

      if (!createdCategory?.id) {
        throw new Error('Category was created but no category ID was returned.');
      }

      setField('categoryId', createdCategory.id);
      if (page) setField('kind', newCategoryType);

      setNewCategoryName('');
      setNewCategoryDescription('');
      setNewCategoryType('HARDWARE');

      setShowCategoryModal(false);

      toast.add({
        title: 'Category created',
        description: `${createdCategory.name} category created.`,
        type: 'success',
      });
    } catch (error) {
      setCategoryError(getErrorMessage(error, 'Failed to create category.'));
    }
  }

  // ==========================================================
  // SUBMIT ASSET
  // ==========================================================

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (isSubmitting || (isEditMode && !editSnapshot.current && !unitsError)) return;
    if (isEditMode && unitsError) {
      setFormError('Could not load unit details. Reopen the form and try again.');
      return;
    }

    const validationError = validate();

    if (validationError) {
      setFormError(validationError);
      return;
    }

    setFormError(null);

    setSaving(true);
    try {
      if (isEditMode) {
        const payload = buildUpdatePayload();

        const { id, ...body } = payload;
        if (Object.keys(body).length) await updateAsset({ id, body }).unwrap();
        for (const unit of units) {
          const before = editSnapshot.current?.units.find((row) => row.id === unit.id);
          if (!before) continue;
          const update = unitEditPayload(unit, before);
          if (update) await updateAssetUnit(update).unwrap();
        }
        await attachments.save('assets', asset!.id);

        toast.add({
          title: 'Asset updated',
          description: `${values.name} updated.`,
          type: 'success',
        });
        if (onUpdated) {
          onUpdated({ id, kind: values.kind as AssetKind });
          return;
        }
      } else {
        const payload = buildCreatePayload();

        if (!savedId.current) {
          const response = (await createAsset(payload).unwrap()) as {
            id?: string;
            data?: { id?: string };
          };
          savedId.current = response.data?.id || response.id;
          if (!savedId.current)
            throw new Error('Asset saved without an ID. Reopen the asset to upload files.');
        }
        await attachments.save('assets', savedId.current!);

        if (pool) {
          await pool.onCreated({ id: savedId.current, name: payload.name });
          return;
        }

        toast.add({
          title: 'Asset created',
          description: `${values.name} created with ${units.length} unit record${
            units.length === 1 ? '' : 's'
          }.`,
          type: 'success',
        });
        if (onCreated) {
          onCreated({ id: savedId.current!, kind: payload.kind });
          return;
        }
      }

      onClose();
    } catch (error) {
      toast.add({
        title: isEditMode ? 'Update failed' : 'Creation failed',
        description: getErrorMessage(
          error,
          isEditMode
            ? 'Failed to update asset.'
            : savedId.current
              ? 'Asset was saved. Retry to upload remaining files, or reopen it from inventory.'
              : 'Failed to create asset.',
        ),
        type: 'error',
      });
    } finally {
      setSaving(false);
    }
  }

  // ==========================================================
  // OPEN CATEGORY MODAL
  // ==========================================================

  function openCategoryModal() {
    setCategoryError(null);

    setNewCategoryName('');
    setNewCategoryDescription('');

    setNewCategoryType(values.kind === 'SOFTWARE' ? 'SOFTWARE' : 'HARDWARE');

    setShowCategoryModal(true);
  }

  // ==========================================================
  // CLOSE CATEGORY MODAL
  // ==========================================================

  function closeCategoryModal() {
    if (isCreatingCategory) {
      return;
    }

    setShowCategoryModal(false);
    setCategoryError(null);
  }

  // ==========================================================
  // UNIT SUMMARY
  // ==========================================================

  const unitSummary = useMemo(() => {
    const available = units.filter((unit) => unit.status === 'AVAILABLE').length;

    const assigned = units.filter((unit) => unit.status === 'ASSIGNED').length;

    const repair = units.filter((unit) => unit.status === 'REPAIR').length;

    return {
      total: units.length,
      available,
      assigned,
      repair,
    };
  }, [units]);

  // ==========================================================
  // RENDER
  // ==========================================================

  if (!open) {
    return null;
  }

  const content = (
    <>
      <div
        className={
          page
            ? 'mx-auto w-full max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8'
            : 'max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-lg bg-card shadow-xl'
        }
      >
        {page ? (
          <header className="mb-6">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="mb-3 inline-flex items-center gap-1.5 rounded text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back
            </button>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              {isEditMode ? 'Edit asset' : 'Create asset'}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {isEditMode
                ? `Update ${asset?.name} and its existing unit records.`
                : 'Register an asset and its individual unit records in inventory.'}
            </p>
          </header>
        ) : (
          <div className="flex items-center justify-between border-b border-border px-5 py-4">
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                {isEditMode ? 'Edit asset' : 'Add asset'}
              </h2>

              <p className="text-xs text-muted-foreground">
                {pool
                  ? `Saving adds this asset to Inventory and assigns one available unit to ${pool.recipient}.`
                  : isEditMode
                    ? 'Update the asset details.'
                    : 'Add a new asset and its unit records.'}
              </p>
            </div>

            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className={page ? 'space-y-5' : undefined}>
          <div
            className={
              page ? 'grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_320px]' : undefined
            }
          >
            <div className={page ? 'min-w-0 space-y-5' : undefined}>
              {!page && (
                <div className="px-6 py-4">
                  {asset?.id && <RecordAttachments resource="assets" id={asset.id} readOnly />}
                  <AttachmentFields
                    files={attachments.files}
                    setFiles={attachments.setFiles}
                    disabled={isSubmitting}
                  />
                </div>
              )}

              <section
                className={page ? 'rounded-xl border border-border bg-card shadow-card' : undefined}
              >
                {page && <h2 className="px-5 pt-5 text-sm font-semibold">Asset details</h2>}
                <div className="grid grid-cols-1 gap-4 px-5 py-5 sm:grid-cols-2">
                  {/* NAME */}

                  <div className="sm:col-span-2">
                    <label htmlFor={`${fieldId}-name`} className={LABEL_CLASSES}>
                      Asset name *
                    </label>

                    <Input
                      id={`${fieldId}-name`}
                      value={values.name}
                      onChange={(event) => setField('name', event.target.value)}
                      placeholder='e.g. MacBook Pro 14"'
                      disabled={isSubmitting}
                    />
                  </div>

                  {/* ASSET TAG */}

                  <div>
                    <label htmlFor={`${fieldId}-asset-tag`} className={LABEL_CLASSES}>
                      Asset tag
                    </label>

                    <Input
                      id={`${fieldId}-asset-tag`}
                      value={values.assetTag}
                      onChange={(event) => setField('assetTag', event.target.value)}
                      placeholder="e.g. AST-0042"
                      disabled={isSubmitting}
                    />
                  </div>

                  {/* KIND */}

                  <div>
                    <label htmlFor={`${fieldId}-kind`} className={LABEL_CLASSES}>
                      Kind *
                    </label>

                    <select
                      id={`${fieldId}-kind`}
                      value={values.kind}
                      onChange={(event) => {
                        const kind = event.target.value as AssetKind;
                        setField('kind', kind);
                        if (
                          page &&
                          categories.find((c) => c.id === values.categoryId)?.type !== kind
                        )
                          setField('categoryId', '');
                      }}
                      disabled={isSubmitting}
                      className={SELECT_CLASSES}
                    >
                      <option value="">Select kind</option>

                      {KIND_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* CATEGORY */}

                  <div>
                    <label htmlFor={`${fieldId}-category`} className={LABEL_CLASSES}>
                      Category *
                    </label>

                    <div className="flex gap-2">
                      <select
                        id={`${fieldId}-category`}
                        value={values.categoryId}
                        onChange={(event) => {
                          if (event.target.value === '__add_category__') openCategoryModal();
                          else setField('categoryId', event.target.value);
                        }}
                        disabled={isSubmitting || isCategoriesLoading}
                        className={`${SELECT_CLASSES} flex-1`}
                      >
                        <option value="">
                          {isCategoriesLoading ? 'Loading categories...' : 'Select category'}
                        </option>
                        {isEditMode &&
                          values.categoryId === asset?.categoryId &&
                          !selectableCategories.some(
                            (category) => category.id === values.categoryId,
                          ) && (
                            <option value={values.categoryId}>
                              {asset?.category?.name ?? 'Current category'}
                            </option>
                          )}

                        {selectableCategories.map((category) => (
                          <option key={category.id} value={category.id}>
                            {sentence(category.name)}
                          </option>
                        ))}
                        <option value="__add_category__">+ Add category</option>
                      </select>

                      <button
                        type="button"
                        onClick={openCategoryModal}
                        disabled={isSubmitting}
                        title="Create new category"
                        aria-label="Create new category"
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-border bg-card text-muted-foreground transition hover:border-input hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>

                    {isCategoriesFetching && !isCategoriesLoading ? (
                      <p className="mt-1 text-[10px] text-muted-foreground">
                        Updating categories...
                      </p>
                    ) : null}
                  </div>

                  {/* MANUFACTURER */}

                  <div>
                    <label htmlFor={`${fieldId}-manufacturer`} className={LABEL_CLASSES}>
                      Manufacturer
                    </label>

                    <Input
                      id={`${fieldId}-manufacturer`}
                      value={values.manufacturer}
                      onChange={(event) => setField('manufacturer', event.target.value)}
                      placeholder="e.g. Apple"
                      disabled={isSubmitting}
                    />
                  </div>

                  {/* MODEL */}

                  <div>
                    <label htmlFor={`${fieldId}-model`} className={LABEL_CLASSES}>
                      Model
                    </label>

                    <Input
                      id={`${fieldId}-model`}
                      value={values.model}
                      onChange={(event) => setField('model', event.target.value)}
                      placeholder="e.g. MacBook Pro"
                      disabled={isSubmitting}
                    />
                  </div>

                  {page && (
                    <>
                      <div>
                        <label className={LABEL_CLASSES}>Organisation</label>
                        <select
                          aria-label="Organisation"
                          value={values.organisationId}
                          onChange={(event) => {
                            const organisationId = event.target.value;
                            setField('organisationId', organisationId);
                            const selected = categories.find((c) => c.id === values.categoryId);
                            if (
                              selected?.organisationId &&
                              selected.organisationId !== organisationId
                            )
                              setField('categoryId', '');
                          }}
                          disabled={isSubmitting}
                          className={SELECT_CLASSES}
                        >
                          <option value="">Not set</option>
                          {organisations.map((o) => (
                            <option key={o.id} value={o.id}>
                              {o.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className={LABEL_CLASSES}>Default location</label>
                        <select
                          aria-label="Default location"
                          value={values.locationId}
                          onChange={(event) => setField('locationId', event.target.value)}
                          disabled={isSubmitting}
                          className={SELECT_CLASSES}
                        >
                          <option value="">Not set</option>
                          {locations.map((l) => (
                            <option key={l.id} value={l.id}>
                              {l.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </>
                  )}
                </div>
              </section>

              <section
                className={page ? 'rounded-xl border border-border bg-card shadow-card' : undefined}
              >
                {page && (
                  <h2 className="px-5 pt-5 text-sm font-semibold">Tracking &amp; condition</h2>
                )}
                <div className="grid grid-cols-1 gap-4 px-5 py-5 sm:grid-cols-2">
                  {/* TRACKING MODE */}

                  <div className="sm:col-span-2">
                    <label className={LABEL_CLASSES}>Tracking mode *</label>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {TRACKING_MODE_OPTIONS.map((option) => {
                        const selected = values.trackingMode === option.value;

                        return (
                          <button
                            key={option.value}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => handleTrackingModeChange(option.value)}
                            disabled={isSubmitting || isEditMode}
                            className={[
                              'rounded-md border p-3 text-left transition',
                              selected ? 'border-ring bg-muted' : 'border-border hover:bg-muted/50',
                            ].join(' ')}
                          >
                            <div className="flex items-center gap-2">
                              <span
                                className={[
                                  'h-3 w-3 rounded-full border',
                                  selected
                                    ? 'border-foreground bg-foreground'
                                    : 'border-muted-foreground',
                                ].join(' ')}
                              />

                              <span className="text-sm font-medium text-foreground">
                                {option.label}
                              </span>
                            </div>

                            <p className="mt-1 pl-5 text-xs text-muted-foreground">
                              {option.description}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* QUANTITY */}

                  <div>
                    <label htmlFor={`${fieldId}-quantity`} className={LABEL_CLASSES}>
                      Quantity *
                    </label>

                    <Input
                      id={`${fieldId}-quantity`}
                      type="number"
                      min={isEditMode ? 0 : 1}
                      step={1}
                      value={values.quantity}
                      onChange={(event) => handleQuantityChange(event.target.value)}
                      disabled={isSubmitting || isEditMode || values.trackingMode === 'INDIVIDUAL'}
                    />

                    {isEditMode ? (
                      <p className="mt-1 text-xs text-muted-foreground">
                        Use receiving or stock adjustment to change quantity.
                      </p>
                    ) : values.trackingMode === 'INDIVIDUAL' ? (
                      <p className="mt-1 text-[10px] text-muted-foreground">
                        Individual assets always have quantity 1.
                      </p>
                    ) : (
                      <p className="mt-1 text-[10px] text-muted-foreground">
                        {values.quantity} unit record
                        {values.quantity === 1 ? '' : 's'} will be created.
                      </p>
                    )}
                  </div>

                  {/* STATUS */}

                  <div>
                    <label htmlFor={`${fieldId}-status`} className={LABEL_CLASSES}>
                      Default status
                    </label>

                    <select
                      id={`${fieldId}-status`}
                      value={values.status}
                      onChange={(event) => {
                        const status = event.target.value as AssetStatus;

                        setField('status', status);

                        if (
                          status === 'IDLE' ||
                          (values.status === 'IDLE' && status === 'AVAILABLE')
                        )
                          return;
                        setUnits((current) =>
                          current.map((unit) => ({
                            ...unit,
                            status,
                          })),
                        );
                      }}
                      disabled={isSubmitting || isEditMode}
                      className={SELECT_CLASSES}
                    >
                      <option value="">Select status</option>
                      {!pool && (
                        <option
                          value="IDLE"
                          disabled={Boolean(
                            asset?.quantityAssigned ||
                            asset?.assignments?.some((row) => row.status === 'ACTIVE') ||
                            units.some((unit) => unit.status === 'ASSIGNED'),
                          )}
                        >
                          Idle
                        </option>
                      )}

                      {STATUS_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                    {isEditMode && (
                      <p className="mt-1 text-xs text-muted-foreground">
                        Manage status through assignment, repair and stock actions.
                      </p>
                    )}
                  </div>

                  {/* CONDITION */}

                  <div>
                    <label htmlFor={`${fieldId}-condition`} className={LABEL_CLASSES}>
                      Default condition
                    </label>

                    <select
                      id={`${fieldId}-condition`}
                      value={values.condition}
                      onChange={(event) => {
                        const condition = event.target.value as AssetCondition;

                        setField('condition', condition);

                        if (isEditMode) return;

                        setUnits((current) =>
                          current.map((unit) => ({
                            ...unit,
                            condition,
                          })),
                        );
                      }}
                      disabled={isSubmitting}
                      className={SELECT_CLASSES}
                    >
                      <option value="">Select condition</option>

                      {CONDITION_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {page && (
                    <div>
                      <label className={LABEL_CLASSES}>Low stock alert at</label>
                      <Input
                        aria-label="Low stock alert at"
                        type="number"
                        min={0}
                        step={1}
                        value={values.reorderLevel}
                        onChange={(event) => setField('reorderLevel', event.target.value)}
                        disabled={isSubmitting}
                        placeholder="No alert"
                      />
                    </div>
                  )}
                </div>
              </section>

              <section
                className={page ? 'rounded-xl border border-border bg-card shadow-card' : undefined}
              >
                {page && (
                  <h2 className="px-5 pt-5 text-sm font-semibold">Purchase &amp; warranty</h2>
                )}
                <div className="grid grid-cols-1 gap-4 px-5 py-5 sm:grid-cols-2">
                  {/* PURCHASE DATE */}

                  <div>
                    <label htmlFor={`${fieldId}-purchase-date`} className={LABEL_CLASSES}>
                      Purchase date
                    </label>

                    <Input
                      id={`${fieldId}-purchase-date`}
                      type="date"
                      value={values.purchaseDate}
                      onChange={(event) => setField('purchaseDate', event.target.value)}
                      disabled={isSubmitting}
                    />
                  </div>

                  {page && (
                    <div>
                      <label className={LABEL_CLASSES}>Purchase price</label>
                      <Input
                        aria-label="Purchase price"
                        type="number"
                        min={0}
                        step="any"
                        value={values.purchasePrice}
                        onChange={(event) => setField('purchasePrice', event.target.value)}
                        disabled={isSubmitting}
                        placeholder="0.00"
                      />
                    </div>
                  )}

                  {/* INVOICE NUMBER */}

                  <div>
                    <label htmlFor={`${fieldId}-invoice-number`} className={LABEL_CLASSES}>
                      Invoice number
                    </label>

                    <Input
                      id={`${fieldId}-invoice-number`}
                      value={values.invoiceNumber}
                      onChange={(event) => setField('invoiceNumber', event.target.value)}
                      placeholder="Invoice number"
                      disabled={isSubmitting}
                    />
                  </div>

                  {/* WARRANTY EXPIRY */}

                  <div>
                    <label htmlFor={`${fieldId}-warranty-expiry`} className={LABEL_CLASSES}>
                      Warranty expiry
                    </label>

                    <Input
                      id={`${fieldId}-warranty-expiry`}
                      type="date"
                      value={values.warrantyExpiry}
                      onChange={(event) => setField('warrantyExpiry', event.target.value)}
                      disabled={isSubmitting}
                    />
                  </div>

                  {/* NOTES */}

                  <div className="sm:col-span-2">
                    <label htmlFor={`${fieldId}-notes`} className={LABEL_CLASSES}>
                      Notes
                    </label>

                    <textarea
                      id={`${fieldId}-notes`}
                      value={values.notes}
                      onChange={(event) => setField('notes', event.target.value)}
                      disabled={isSubmitting}
                      rows={3}
                      placeholder="Additional notes about this asset..."
                      className="w-full rounded-md border border-border bg-card px-3 py-2 text-sm text-foreground outline-none focus:border-ring disabled:cursor-not-allowed disabled:bg-muted"
                    />
                  </div>
                </div>
              </section>
              <div
                className={
                  page
                    ? 'min-w-0 rounded-xl border border-border bg-card p-4 shadow-card sm:p-5'
                    : 'border-t border-border px-5 py-5'
                }
              >
                <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-foreground">Unit records</h3>

                    <p className="text-xs text-muted-foreground">
                      {values.trackingMode === 'INDIVIDUAL'
                        ? 'This asset has one individually tracked unit.'
                        : 'Each quantity has its own unit record.'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span>
                      Total: <strong className="text-foreground">{unitSummary.total}</strong>
                    </span>

                    <span>
                      Available:{' '}
                      <strong className="text-foreground">{unitSummary.available}</strong>
                    </span>

                    <span>
                      Assigned: <strong className="text-foreground">{unitSummary.assigned}</strong>
                    </span>
                  </div>
                </div>

                {isEditMode && unitsError && (
                  <div
                    role="alert"
                    className="mb-4 flex flex-wrap items-center gap-2 text-sm text-destructive-strong"
                  >
                    Could not load existing unit records.{' '}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => refetchUnits()}
                    >
                      Retry
                    </Button>
                  </div>
                )}
                {isEditMode && !editSnapshot.current && !unitsError && (
                  <p role="status" className="py-3 text-sm text-muted-foreground">
                    Loading existing units…
                  </p>
                )}
                {isEditMode && editSnapshot.current && units.length === 0 && (
                  <p className="py-3 text-sm text-muted-foreground">No unit records.</p>
                )}
                <div className="space-y-3">
                  {units.map((unit, index) => (
                    <div
                      key={unit.id ?? index}
                      className="rounded-lg border border-border bg-background p-4"
                    >
                      <div className="mb-3 flex items-center justify-between">
                        <div>
                          <p className="text-xs font-semibold text-foreground">Unit {index + 1}</p>

                          <p className="text-[10px] text-muted-foreground">
                            Individual unit information
                          </p>
                        </div>

                        {values.trackingMode === 'QUANTITY' && units.length > 1 ? (
                          <span className="rounded-full bg-muted px-2 py-1 text-[10px] text-muted-foreground">
                            {index + 1} / {units.length}
                          </span>
                        ) : null}
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {/* UNIT CODE */}

                        <div>
                          <label className={LABEL_CLASSES}>Unit code *</label>

                          <Input
                            value={unit.unitCode}
                            onChange={(event) => updateUnit(index, 'unitCode', event.target.value)}
                            placeholder={`UNIT-${String(index + 1).padStart(3, '0')}`}
                            disabled={isSubmitting}
                          />
                        </div>

                        <div>
                          <label className={LABEL_CLASSES}>Device ID (PC / laptop / mobile)</label>
                          <Input
                            aria-label={`Unit ${index + 1} Device ID`}
                            value={unit.deviceId}
                            maxLength={255}
                            onChange={(event) => updateUnit(index, 'deviceId', event.target.value)}
                            disabled={isSubmitting}
                            placeholder="Device ID"
                          />
                        </div>
                        <div>
                          <label className={LABEL_CLASSES}>PC / laptop password</label>
                          <Input
                            aria-label={`Unit ${index + 1} PC password`}
                            type="password"
                            autoComplete="new-password"
                            value={unit.pcPassword}
                            maxLength={4000}
                            onChange={(event) =>
                              updateUnit(index, 'pcPassword', event.target.value)
                            }
                            disabled={isSubmitting}
                            placeholder={
                              isEditMode
                                ? 'Leave blank to keep saved password'
                                : 'PC login password'
                            }
                          />
                          <p className="mt-1 text-xs text-muted-foreground">
                            Stored encrypted. Enter a new value to replace the saved password.
                          </p>
                        </div>
                        {/* SERIAL */}

                        <div>
                          <label className={LABEL_CLASSES}>Serial number</label>

                          <Input
                            value={unit.serialNumber}
                            onChange={(event) =>
                              updateUnit(index, 'serialNumber', event.target.value)
                            }
                            placeholder="Serial number"
                            disabled={isSubmitting}
                          />
                        </div>

                        {/* STATUS */}

                        <div className="col-span-full space-y-2">
                          <label className={LABEL_CLASSES}>IMEI codes / SIM numbers</label>
                          {unit.cellularIdentities.map((identity, slot) => (
                            <div key={slot} className="flex flex-wrap items-center gap-2">
                              <span className="text-xs text-muted-foreground">SIM {slot + 1}</span>
                              <Input
                                className="min-w-40 flex-1"
                                aria-label={`Unit ${index + 1} IMEI ${slot + 1}`}
                                placeholder="IMEI (15 digits)"
                                inputMode="numeric"
                                maxLength={15}
                                value={identity.imei ?? ''}
                                disabled={isSubmitting}
                                onChange={(e) =>
                                  updateUnit(
                                    index,
                                    'cellularIdentities',
                                    unit.cellularIdentities.map((item, i) =>
                                      i === slot ? { ...item, imei: e.target.value } : item,
                                    ),
                                  )
                                }
                              />
                              <Input
                                className="min-w-40 flex-1"
                                aria-label={`Unit ${index + 1} SIM number ${slot + 1}`}
                                placeholder="SIM number"
                                maxLength={64}
                                value={identity.simNumber ?? ''}
                                disabled={isSubmitting}
                                onChange={(e) =>
                                  updateUnit(
                                    index,
                                    'cellularIdentities',
                                    unit.cellularIdentities.map((item, i) =>
                                      i === slot ? { ...item, simNumber: e.target.value } : item,
                                    ),
                                  )
                                }
                              />
                              <Button
                                type="button"
                                variant="ghost"
                                disabled={isSubmitting}
                                aria-label={`Remove SIM ${slot + 1}`}
                                onClick={() =>
                                  updateUnit(
                                    index,
                                    'cellularIdentities',
                                    unit.cellularIdentities.filter((_, i) => i !== slot),
                                  )
                                }
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          ))}
                          <Button
                            type="button"
                            variant="outline"
                            disabled={isSubmitting}
                            onClick={() =>
                              updateUnit(index, 'cellularIdentities', [
                                ...unit.cellularIdentities,
                                {},
                              ])
                            }
                          >
                            <Plus className="h-4 w-4" /> Add IMEI / SIM
                          </Button>
                        </div>

                        <div>
                          <label className={LABEL_CLASSES}>Status</label>

                          <select
                            value={unit.status}
                            onChange={(event) =>
                              updateUnit(index, 'status', event.target.value as AssetStatus)
                            }
                            disabled={isSubmitting || isEditMode}
                            className={SELECT_CLASSES}
                          >
                            {STATUS_OPTIONS.map((option) => (
                              <option key={option.value} value={option.value}>
                                {option.label}
                              </option>
                            ))}
                          </select>
                        </div>

                        {/* CONDITION */}

                        <div>
                          <label className={LABEL_CLASSES}>Condition</label>

                          <select
                            value={unit.condition}
                            onChange={(event) =>
                              updateUnit(index, 'condition', event.target.value as AssetCondition)
                            }
                            disabled={isSubmitting}
                            className={SELECT_CLASSES}
                          >
                            {CONDITION_OPTIONS.map((option) => (
                              <option key={option.value} value={option.value}>
                                {option.label}
                              </option>
                            ))}
                          </select>
                        </div>

                        {/* LOCATION */}

                        <div>
                          <label className={LABEL_CLASSES}>Location</label>

                          <select
                            value={unit.locationId}
                            onChange={(event) =>
                              updateUnit(index, 'locationId', event.target.value)
                            }
                            disabled={isSubmitting || locations.length === 0}
                            className={SELECT_CLASSES}
                          >
                            <option value="">
                              {locations.length ? 'Select location' : 'No locations available'}
                            </option>

                            {locations.map((location) => (
                              <option key={location.id} value={location.id}>
                                {location.name}
                              </option>
                            ))}
                          </select>
                        </div>

                        {/* NOTES */}

                        <div>
                          <label className={LABEL_CLASSES}>Notes</label>

                          <Input
                            value={unit.notes}
                            onChange={(event) => updateUnit(index, 'notes', event.target.value)}
                            placeholder="Unit notes"
                            disabled={isSubmitting}
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {!isEditMode && values.trackingMode === 'QUANTITY' ? (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted px-3 py-2">
                    <p className="text-[10px] text-muted-foreground">
                      Unit records automatically match the quantity.
                    </p>

                    <Button
                      type="button"
                      variant="secondary"
                      onClick={regenerateUnitCodes}
                      disabled={isSubmitting}
                    >
                      Generate missing codes
                    </Button>
                  </div>
                ) : null}
              </div>
            </div>
            {page && (
              <aside className="min-w-0 space-y-5">
                <section className="rounded-xl border border-border bg-card p-5 shadow-card">
                  <h2 className="text-sm font-semibold">Asset summary</h2>
                  <div className="mt-4 flex items-center gap-3 rounded-lg bg-muted p-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-border bg-card text-muted-foreground">
                      <Package className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="break-words text-sm font-semibold">
                        {values.name.trim() || 'Untitled asset'}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {values.kind ? sentence(values.kind) : 'Type not selected'}
                      </p>
                    </div>
                  </div>
                  <dl className="mt-4 space-y-3 text-sm">
                    <div className="flex items-start justify-between gap-3">
                      <dt className="shrink-0 text-muted-foreground">Category</dt>
                      <dd className="break-words text-right font-medium">
                        {categories.find((c) => c.id === values.categoryId)?.name ||
                          (asset?.categoryId === values.categoryId ? asset?.category?.name : '') ||
                          'Not selected'}
                      </dd>
                    </div>
                    <div className="flex items-start justify-between gap-3">
                      <dt className="text-muted-foreground">Tracking</dt>
                      <dd className="font-medium">{sentence(values.trackingMode)}</dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt className="text-muted-foreground">Unit records</dt>
                      <dd className="font-semibold tabular-nums">{unitSummary.total}</dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt className="text-muted-foreground">Available</dt>
                      <dd className="font-medium tabular-nums">{unitSummary.available}</dd>
                    </div>
                  </dl>
                </section>
                <div className="rounded-xl bg-card shadow-card">
                  {asset?.id && (
                    <div className="p-4">
                      <RecordAttachments resource="assets" id={asset.id} readOnly />
                    </div>
                  )}
                  <AttachmentFields
                    files={attachments.files}
                    setFiles={attachments.setFiles}
                    disabled={isSubmitting}
                  />
                </div>
              </aside>
            )}
          </div>

          {/* ====================================================
              FORM ERROR
          ==================================================== */}

          {!page && formError ? (
            <div
              role="alert"
              className="mx-5 mb-4 rounded-md bg-destructive-muted px-3 py-2 text-xs text-destructive-strong"
            >
              {formError}
            </div>
          ) : null}

          {/* ====================================================
              FOOTER
          ==================================================== */}

          <div
            className={
              page
                ? 'sticky bottom-0 z-10 flex flex-wrap items-center justify-end gap-2 rounded-xl border border-border bg-card px-4 py-3 shadow-card sm:px-5'
                : 'flex items-center justify-end gap-2 border-t border-border px-5 py-4'
            }
          >
            {page && formError && (
              <p
                role="alert"
                className="w-full text-sm text-destructive-strong sm:mr-auto sm:w-auto"
              >
                {formError}
              </p>
            )}
            <Button type="button" variant="secondary" onClick={onClose} disabled={isSaving}>
              Cancel
            </Button>

            <Button
              type="submit"
              disabled={isSubmitting || (isEditMode && (!editSnapshot.current || unitsError))}
            >
              {loadingEdit
                ? 'Loading units…'
                : isSaving
                  ? isEditMode
                    ? 'Saving...'
                    : 'Creating...'
                  : isEditMode
                    ? 'Save changes'
                    : pool
                      ? 'Create and assign'
                      : 'Create asset'}
            </Button>
          </div>
        </form>
      </div>

      {/* ======================================================
          CREATE CATEGORY MODAL
      ====================================================== */}

      {showCategoryModal ? (
        <OverlayRoot
          className="fixed inset-0 z-[60] flex items-center justify-center bg-scrim px-4"
          onClose={closeCategoryModal}
          disableClose={isCreatingCategory}
          label="Create asset category"
        >
          <div className="w-full max-w-md rounded-lg bg-card shadow-xl">
            {/* CATEGORY HEADER */}

            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <div>
                <h3 className="text-sm font-semibold text-foreground">Create asset category</h3>

                <p className="text-xs text-muted-foreground">Add a new category for your assets.</p>
              </div>

              <button
                type="button"
                onClick={closeCategoryModal}
                disabled={isCreatingCategory}
                className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* CATEGORY FORM */}

            <form onSubmit={handleCreateCategory}>
              <div className="space-y-4 px-5 py-5">
                {/* CATEGORY NAME */}

                <div>
                  <label className={LABEL_CLASSES}>Category name *</label>

                  <Input
                    autoFocus
                    value={newCategoryName}
                    onChange={(event) => setNewCategoryName(event.target.value)}
                    placeholder="e.g. Laptops"
                    disabled={isCreatingCategory}
                  />
                </div>

                {/* CATEGORY TYPE */}

                <div>
                  <label className={LABEL_CLASSES}>Category type *</label>

                  <select
                    value={newCategoryType}
                    onChange={(event) => setNewCategoryType(event.target.value as AssetKind)}
                    disabled={isCreatingCategory}
                    className={SELECT_CLASSES}
                  >
                    {KIND_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* DESCRIPTION */}

                <div>
                  <label className={LABEL_CLASSES}>Description</label>

                  <textarea
                    value={newCategoryDescription}
                    onChange={(event) => setNewCategoryDescription(event.target.value)}
                    disabled={isCreatingCategory}
                    rows={3}
                    placeholder="Optional description"
                    className="w-full rounded-md border border-border bg-card px-3 py-2 text-sm text-foreground outline-none focus:border-ring disabled:cursor-not-allowed disabled:bg-muted"
                  />
                </div>

                {/* CATEGORY ERROR */}

                {categoryError ? (
                  <div className="rounded-md bg-destructive-muted px-3 py-2 text-xs text-destructive-strong">
                    {categoryError}
                  </div>
                ) : null}
              </div>

              {/* CATEGORY FOOTER */}

              <div className="flex items-center justify-end gap-2 border-t border-border px-5 py-4">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={closeCategoryModal}
                  disabled={isCreatingCategory}
                >
                  Cancel
                </Button>

                <Button type="submit" disabled={isCreatingCategory}>
                  {isCreatingCategory ? 'Creating...' : 'Create category'}
                </Button>
              </div>
            </form>
          </div>
        </OverlayRoot>
      ) : null}
    </>
  );

  return page ? (
    content
  ) : (
    <OverlayRoot
      className="fixed inset-0 z-50 flex items-center justify-center bg-scrim px-4"
      onClose={onClose}
      label="Asset form"
      disableClose={isSubmitting}
    >
      {content}
    </OverlayRoot>
  );
}

export function CreateAssetModal(props: CreateAssetModalProps) {
  return <AssetForm {...props} />;
}

export default CreateAssetModal;
