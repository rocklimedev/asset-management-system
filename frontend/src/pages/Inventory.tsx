import { EmployeeFilter, type EmployeeOption } from '../components/list/EmployeeFilter';
import { UserPlus } from 'lucide-react';
import { MediaImage } from '../components/attachments/MediaImage';
import { TablePagination } from '../components/list/TablePagination';
import { OverlayRoot } from '@/components/ui/overlay-root';
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Search,
  Plus,
  ArrowUpDown,
  Package,
  PackagePlus,
  Boxes,
  AlertTriangle,
  MoreHorizontal,
  Eye,
  Pencil,
  History,
  Trash2,
  Gift,
  Loader2,
} from 'lucide-react';

import {
  useGetAssetsQuery,
  useGetAssetQuery,
  useUpdateAssetMutation,
  useDeleteAssetMutation,
  useDisposeAssetMutation,
  useGetAssetCategoriesQuery,
  useAssignAssetMutation,
  useGetSystemsQuery,
  type Asset,
  type AssetKind,
  type AssetStatus,
  type SystemRecord,
} from '../services/api/asset.api';

import { Input } from '@/components/ui/input';
import { Badge } from '../components/ui/badge';

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../components/ui/select';

import { Button } from '../components/ui/button';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '../components/ui/dropdown-menu';

import { EmptyState, SkeletonCard } from '../components/ui/EmptyState';
import { QuickAddAsset } from '../components/quick/QuickAddAsset';

import { AssetDetailDrawer } from '../components/asset-manager/AssetDetailDrawer';
import { CreateAssetModal } from '../components/asset-manager/CreateAssetModal';
import { AssetHistoryModal } from '../components/asset-manager/AssetHistoryModal';
import { UpdateInventoryModal } from '../components/asset-manager/UpdateInventoryModal';
import { InventoryHistoryModal } from '../components/asset-manager/InventoryHistoryModal';

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '../components/ui/dialog';
import { toast } from '../components/ui/toast';
import { useConfirm } from '../components/ui/confirm-dialog';
import { PageHeader } from '@/components/layout/PageHeader';

// ============================================================
// CONSTANTS
// ============================================================

const STATUS_OPTIONS = [
  'AVAILABLE',
  'IDLE',
  'ASSIGNED',
  'REPAIR',
  'LOST',
  'DAMAGED',
  'RETIRED',
  'DISPOSED',
] as const;

const COLUMNS: {
  key: string;
  label: string;
  sortable?: boolean;
}[] = [
  {
    key: 'image',
    label: '',
  },
  {
    key: 'name',
    label: 'Item',
    sortable: true,
  },
  {
    key: 'category',
    label: 'Category',
  },
  {
    key: 'quantity',
    label: 'In stock',
    sortable: true,
  },
  {
    key: 'assignedTo',
    label: 'Held by',
  },
  {
    key: 'status',
    label: 'Status',
    sortable: true,
  },
  {
    key: 'condition',
    label: 'Condition',
  },
];

// ============================================================
// HELPERS
// ============================================================

// Plain words people use day to day, instead of database values.
const PLAIN_STATUS: Record<string, string> = {
  AVAILABLE: 'In stock',
  ASSIGNED: 'With someone',
  REPAIR: 'In repair',
  LOST: 'Lost',
  DAMAGED: 'Damaged',
  RETIRED: 'Retired',
  DISPOSED: 'Disposed',
};

function formatStatus(status: string) {
  return PLAIN_STATUS[status] ?? status.charAt(0) + status.slice(1).toLowerCase();
}

// The most common views sit as one-tap chips. Rare statuses go in a dropdown.
const STATUS_CHIPS: { value: string; label: string }[] = [
  { value: '', label: 'All' },
  { value: 'AVAILABLE', label: 'In stock' },
  { value: 'IDLE', label: 'Idle' },
  { value: 'ASSIGNED', label: 'With someone' },
  { value: 'REPAIR', label: 'In repair' },
];

const OTHER_STATUSES = ['LOST', 'DAMAGED', 'RETIRED', 'DISPOSED'] as const;

function getStatusBadgeVariant(
  status: AssetStatus,
): 'default' | 'secondary' | 'destructive' | 'outline' | 'ghost' | 'link' {
  switch (status) {
    case 'AVAILABLE':
      return 'default';

    case 'ASSIGNED':
      return 'secondary';

    case 'REPAIR':
    case 'LOST':
    case 'DAMAGED':
      return 'destructive';

    case 'RETIRED':
    case 'DISPOSED':
      return 'outline';

    default:
      return 'secondary';
  }
}

// ============================================================
// COMPONENT
// ============================================================

export default function Inventory() {
  const confirm = useConfirm();
  const [search, setSearch] = useState('');

  // Dashboard links open this list already filtered, e.g.
  // /inventory?status=REPAIR. Unknown values are ignored.
  const [status, setStatus] = useState<AssetStatus | ''>(() => {
    const value = new URLSearchParams(window.location.search).get('status');

    return STATUS_OPTIONS.includes(value as AssetStatus) ? (value as AssetStatus) : '';
  });

  const [kind, setKind] = useState<AssetKind | ''>(() => {
    const value = new URLSearchParams(window.location.search).get('kind');

    return value === 'HARDWARE' || value === 'SOFTWARE' ? value : '';
  });

  const [categoryId, setCategoryId] = useState('');
  const [employee, setEmployee] = useState<EmployeeOption | null>(null);
  const [quickAddOpen, setQuickAddOpen] = useState(false);

  const [sortBy, setSortBy] = useState('assetTag');

  const [sortDir, setSortDir] = useState<'ASC' | 'DESC'>('ASC');

  const [params, setParams] = useSearchParams();
  const pageParam = params.get('page');
  const requestedPage = Number(pageParam);
  const page =
    pageParam && /^\d+$/.test(pageParam) && Number.isSafeInteger(requestedPage) && requestedPage > 0
      ? requestedPage
      : 1;

  useEffect(() => {
    if (pageParam === String(page)) return;
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.set('page', String(page));
        return next;
      },
      { replace: true },
    );
  }, [pageParam, page, setParams]);

  function setPage(nextPage: number) {
    setParams((current) => {
      const next = new URLSearchParams(current);
      next.set('page', String(nextPage));
      return next;
    });
  }

  const [selected, setSelected] = useState<Asset | null>(null);

  // ============================================================
  // DEEP LINK: /inventory?assetId=... opens that asset's details
  // once, so search results can jump straight to the record.
  // ============================================================

  const deepLinkAssetId = params.get('assetId');
  const { data: deepLinkAssetResponse } = useGetAssetQuery(deepLinkAssetId ?? '', {
    skip: !deepLinkAssetId,
  });
  const handledDeepLinkRef = useRef<string | null>(null);

  useEffect(() => {
    const asset = deepLinkAssetResponse?.data;

    if (!deepLinkAssetId || !asset || handledDeepLinkRef.current === deepLinkAssetId) {
      return;
    }

    handledDeepLinkRef.current = deepLinkAssetId;
    setSelected(asset);
  }, [deepLinkAssetId, deepLinkAssetResponse]);

  // ============================================================
  // MULTISELECT
  // ============================================================

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const [assignToSystemModal, setAssignToSystemModal] = useState(false);
  const [directAsset, setDirectAsset] = useState<Asset | null>(null);
  const [directRecipient, setDirectRecipient] = useState<EmployeeOption | null>(null);

  const [selectedSystemId, setSelectedSystemId] = useState('');

  // ============================================================
  // ASSET MODAL
  // ============================================================

  const [assetModal, setAssetModal] = useState<{
    open: boolean;
    asset: Asset | null;
  }>({
    open: false,
    asset: null,
  });

  // ============================================================
  // HISTORY MODAL
  // ============================================================

  const [historyModal, setHistoryModal] = useState<{
    open: boolean;
    asset: Asset | null;
  }>({
    open: false,
    asset: null,
  });

  // ============================================================
  // UPDATE INVENTORY MODAL
  // ============================================================

  const [inventoryModal, setInventoryModal] = useState<{
    open: boolean;
    asset: Asset | null;
  }>({
    open: false,
    asset: null,
  });

  // ============================================================
  // INVENTORY HISTORY MODAL
  // ============================================================

  const [inventoryHistoryModal, setInventoryHistoryModal] = useState<{
    open: boolean;
    asset: Asset | null;
  }>({
    open: false,
    asset: null,
  });

  // ============================================================
  // MUTATIONS / QUERIES
  // ============================================================

  const [disposition, setDisposition] = useState<{
    asset: Asset;
    action: 'DISCARD' | 'GIVE_AWAY';
  } | null>(null);
  const [dispositionQuantity, setDispositionQuantity] = useState('1');
  const [dispositionReason, setDispositionReason] = useState('');
  const [recipient, setRecipient] = useState('');
  const [disposeAsset, disposalState] = useDisposeAssetMutation();
  function openDisposition(asset: Asset, action: 'DISCARD' | 'GIVE_AWAY') {
    setDisposition({ asset, action });
    setDispositionQuantity('1');
    setDispositionReason('');
    setRecipient('');
  }
  const [deleteAsset, { isLoading: isDeleting }] = useDeleteAssetMutation();
  const [updateAssetStatus] = useUpdateAssetMutation();
  const [savingStatusId, setSavingStatusId] = useState<string | null>(null);
  const statusSaving = useRef(false);

  async function changeAssetStatus(asset: Asset, nextStatus: AssetStatus) {
    if (statusSaving.current || nextStatus === asset.status) return;
    statusSaving.current = true;
    setSavingStatusId(asset.id);
    try {
      await updateAssetStatus({ id: asset.id, body: { status: nextStatus } }).unwrap();
      toast.add({
        type: 'success',
        title: 'Status updated',
        description: `${asset.name}: ${formatStatus(nextStatus)}.`,
      });
    } catch (error) {
      const message = (error as { data?: { message?: string | string[] } }).data?.message;
      toast.add({
        type: 'error',
        title: 'Could not update status',
        description: Array.isArray(message) ? message.join(' ') : message || 'Please try again.',
      });
    } finally {
      statusSaving.current = false;
      setSavingStatusId(null);
    }
  }

  const [assignAsset, { isLoading: isAssigning }] = useAssignAssetMutation();

  const { data: systemsData, isLoading: isSystemsLoading } = useGetSystemsQuery();

  const systems: SystemRecord[] = systemsData ?? [];
  // ============================================================
  // CATEGORIES
  // ============================================================

  const { data: categoriesData, isLoading: isCategoriesLoading } = useGetAssetCategoriesQuery({
    isActive: true,
  });

  const categories = categoriesData ?? [];
  // ============================================================
  // RTK QUERY — ASSETS
  // ============================================================

  const { data, isLoading, isFetching, isError } = useGetAssetsQuery({
    search: search || undefined,
    status: status || undefined,
    kind: kind || undefined,
    categoryId: categoryId || undefined,
    employeeId: employee?.id,
    sortBy,
    sortDir,
    page,
    pageSize: 25,
  });

  // ============================================================
  // NORMALIZE RESPONSE
  // ============================================================

  const items = data?.items ?? [];

  const total = data?.total ?? 0;

  const pageSize = data?.pageSize ?? 25;

  const totalPages = pageSize > 0 ? Math.ceil(total / pageSize) : 1;

  // ============================================================
  // QUANTITY HELPERS
  // ============================================================

  function quantityAvailable(asset: Asset) {
    const quantity = asset.quantity ?? 1;
    const assigned = asset.quantityAssigned ?? 0;
    return quantity - assigned;
  }

  function isLowStock(asset: Asset) {
    const reorderLevel = asset.reorderLevel;
    if (reorderLevel == null) {
      return false;
    }
    return quantityAvailable(asset) <= reorderLevel;
  }

  function isAssignable(asset: Asset) {
    return quantityAvailable(asset) > 0;
  }

  // ============================================================
  // MULTISELECT HELPERS
  // ============================================================

  function clearSelection() {
    setSelectedIds(new Set());
  }

  function toggleSelect(asset: Asset) {
    if (!isAssignable(asset)) return;

    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(asset.id)) {
        next.delete(asset.id);
      } else {
        next.add(asset.id);
      }
      return next;
    });
  }

  function toggleSelectAllOnPage() {
    const assignableOnPage = items.filter(isAssignable);
    const allSelected =
      assignableOnPage.length > 0 && assignableOnPage.every((a) => selectedIds.has(a.id));

    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        assignableOnPage.forEach((a) => next.delete(a.id));
      } else {
        assignableOnPage.forEach((a) => next.add(a.id));
      }
      return next;
    });
  }

  async function assignDirectly() {
    if (!directAsset || !directRecipient || isAssigning) return;
    try {
      await assignAsset({
        id: directAsset.id,
        employeeId: directRecipient.id,
        preventDuplicateForEmployee: true,
      }).unwrap();
      toast.add({
        type: 'success',
        title: 'Asset assigned',
        description: directAsset.name + ' assigned to ' + directRecipient.name + '.',
      });
      setSelectedIds((previous) => {
        const next = new Set(previous);
        next.delete(directAsset.id);
        return next;
      });
      setDirectAsset(null);
    } catch (error) {
      const message = (error as { data?: { message?: string } })?.data?.message;
      toast.add({
        type: 'error',
        title: 'Unable to assign asset',
        description: typeof message === 'string' ? message : 'Check availability and try again.',
      });
    }
  }

  async function handleBulkAssignToSystem() {
    if (!selectedSystemId || selectedIds.size === 0) return;

    const ids = Array.from(selectedIds);
    let success = 0;
    let failed = 0;

    for (const id of ids) {
      try {
        await assignAsset({ id, systemId: selectedSystemId }).unwrap();
        success++;
      } catch {
        failed++;
      }
    }

    if (success > 0) {
      toast.add({
        type: 'success',
        title: 'Assets assigned',
        description: `${success} asset(s) assigned to system successfully.`,
      });
    }

    if (failed > 0) {
      toast.add({
        type: 'error',
        title: 'Some assignments failed',
        description: `${failed} asset(s) could not be assigned.`,
      });
    }

    clearSelection();
    setAssignToSystemModal(false);
    setSelectedSystemId('');
  }

  // ============================================================
  // SORT
  // ============================================================

  function toggleSort(key: string) {
    if (sortBy === key) {
      setSortDir((current) => (current === 'ASC' ? 'DESC' : 'ASC'));
    } else {
      setSortBy(key);
      setSortDir('ASC');
    }

    setPage(1);
    clearSelection();
  }

  // ============================================================
  // FILTER HANDLERS
  // ============================================================

  function handleSearchChange(value: string) {
    setSearch(value);
    setPage(1);
    clearSelection();
  }

  function handleKindChange(value: string) {
    setKind(value === 'all' ? '' : (value as AssetKind));
    setPage(1);
    clearSelection();
  }

  function handleStatusChange(value: string) {
    setStatus(value === 'all' ? '' : (value as AssetStatus));
    setPage(1);
    clearSelection();
  }

  function handleCategoryChange(value: string) {
    setCategoryId(value === 'all' ? '' : value);
    setPage(1);
    clearSelection();
  }

  // ============================================================
  // PAGINATION
  // ============================================================

  // ============================================================
  // VIEW
  // ============================================================

  function openViewAsset(asset: Asset) {
    setAssetModal({
      open: false,
      asset: null,
    });

    setHistoryModal({
      open: false,
      asset: null,
    });

    setSelected(asset);
  }

  // ============================================================
  // CREATE
  // ============================================================

  function openCreateAsset() {
    setSelected(null);

    setAssetModal({
      open: true,
      asset: null,
    });
  }

  // ============================================================
  // UPDATE
  // ============================================================

  function openEditAsset(asset: Asset) {
    setSelected(null);

    setHistoryModal({
      open: false,
      asset: null,
    });

    setAssetModal({
      open: true,
      asset,
    });
  }

  function closeAssetModal() {
    setAssetModal({
      open: false,
      asset: null,
    });
  }

  // ============================================================
  // HISTORY
  // ============================================================

  function openHistory(asset: Asset) {
    setSelected(null);

    setAssetModal({
      open: false,
      asset: null,
    });

    setHistoryModal({
      open: true,
      asset,
    });
  }

  function closeHistory() {
    setHistoryModal({
      open: false,
      asset: null,
    });
  }

  // ============================================================
  // UPDATE INVENTORY
  // ============================================================

  function openUpdateInventory(asset: Asset) {
    setSelected(null);

    setAssetModal({
      open: false,
      asset: null,
    });

    setHistoryModal({
      open: false,
      asset: null,
    });

    setInventoryModal({
      open: true,
      asset,
    });
  }

  function closeInventoryModal() {
    setInventoryModal({
      open: false,
      asset: null,
    });
  }

  // ============================================================
  // INVENTORY HISTORY
  // ============================================================

  function openInventoryHistory(asset: Asset) {
    setSelected(null);

    setAssetModal({
      open: false,
      asset: null,
    });

    setHistoryModal({
      open: false,
      asset: null,
    });

    setInventoryHistoryModal({
      open: true,
      asset,
    });
  }

  function closeInventoryHistory() {
    setInventoryHistoryModal({
      open: false,
      asset: null,
    });
  }

  // ============================================================
  // DELETE
  // ============================================================

  async function handleDeleteAsset(asset: Asset) {
    const confirmed = await confirm({
      title: `Delete ${asset.name}?`,
      description: `${asset.name}${
        asset.assetTag ? ` (${asset.assetTag})` : ''
      } will be permanently deleted. This cannot be undone.`,
      confirmLabel: 'Delete asset',
      tone: 'danger',
    });

    if (!confirmed) {
      return;
    }

    try {
      await deleteAsset(asset.id).unwrap();

      if (selected?.id === asset.id) {
        setSelected(null);
      }

      if (historyModal.asset?.id === asset.id) {
        setHistoryModal({
          open: false,
          asset: null,
        });
      }

      if (assetModal.asset?.id === asset.id) {
        setAssetModal({
          open: false,
          asset: null,
        });
      }

      if (inventoryModal.asset?.id === asset.id) {
        setInventoryModal({
          open: false,
          asset: null,
        });
      }

      if (inventoryHistoryModal.asset?.id === asset.id) {
        setInventoryHistoryModal({
          open: false,
          asset: null,
        });
      }

      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(asset.id);
        return next;
      });

      toast.add({
        type: 'success',
        title: 'Asset deleted',
        description: `${asset.name} was deleted successfully.`,
      });
    } catch (error) {
      console.error('Failed to delete asset:', error);

      toast.add({
        type: 'error',
        title: 'Unable to delete asset',
        description: 'The asset could not be deleted. Please try again.',
      });
    }
  }

  // ============================================================
  // TRANSFER
  // ============================================================

  function handleTransferFromDrawer() {
    toast.add({
      type: 'info',
      title: 'Transfer from Asset Manager',
      description: "Transfers happen from Asset Manager — open the employee's card there.",
    });
  }

  // ============================================================
  // RENDER
  // ============================================================

  const assignableOnPage = items.filter(isAssignable);
  const allAssignableSelected =
    assignableOnPage.length > 0 && assignableOnPage.every((a) => selectedIds.has(a.id));

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8">
      <Dialog
        open={Boolean(disposition)}
        onOpenChange={(open) => {
          if (!open && !disposalState.isLoading) setDisposition(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {disposition?.action === 'GIVE_AWAY' ? 'Give away asset' : 'Discard asset'}
            </DialogTitle>
            <DialogDescription>
              {disposition?.asset.name}. Available units will be marked disposed, oldest first. The
              action is recorded in history. Return assigned units first.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={async (event) => {
              event.preventDefault();
              if (!disposition || disposalState.isLoading) return;
              try {
                await disposeAsset({
                  id: disposition.asset.id,
                  action: disposition.action,
                  quantity: Number(dispositionQuantity),
                  reason: dispositionReason.trim(),
                  recipient: recipient.trim() || undefined,
                }).unwrap();
                toast.add({ title: 'Asset disposition recorded', type: 'success' });
                setDisposition(null);
              } catch (error) {
                toast.add({
                  title: 'Could not record disposition',
                  description:
                    (error as { data?: { message?: string } }).data?.message || 'Please try again.',
                  type: 'error',
                });
              }
            }}
          >
            <label className="block text-sm">
              Quantity
              <Input
                type="number"
                min={1}
                step={1}
                required
                value={dispositionQuantity}
                disabled={disposalState.isLoading}
                onChange={(e) => setDispositionQuantity(e.target.value)}
              />
            </label>
            {disposition?.action === 'GIVE_AWAY' && (
              <label className="block text-sm">
                Recipient
                <Input
                  required
                  maxLength={255}
                  value={recipient}
                  disabled={disposalState.isLoading}
                  onChange={(e) => setRecipient(e.target.value)}
                />
              </label>
            )}
            <label className="block text-sm">
              Reason
              <Input
                required
                maxLength={5000}
                value={dispositionReason}
                disabled={disposalState.isLoading}
                onChange={(e) => setDispositionReason(e.target.value)}
              />
            </label>
            <Button
              type="submit"
              disabled={
                disposalState.isLoading ||
                !dispositionReason.trim() ||
                (disposition?.action === 'GIVE_AWAY' && !recipient.trim())
              }
            >
              {disposalState.isLoading ? 'Saving…' : 'Confirm'}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
      {/* ======================================================
          HEADER
      ====================================================== */}

      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <PageHeader
          title="Inventory"
          description="Everything you own in one list. Select an item to see who has it and its history."
        />

        <Button className="w-fit" onClick={() => setQuickAddOpen(true)}>
          <Plus className="h-4 w-4" />
          Add equipment
        </Button>
      </div>

      {/* ======================================================
          QUICK ADD
      ====================================================== */}

      <QuickAddAsset
        open={quickAddOpen}
        onClose={() => setQuickAddOpen(false)}
        onOpenFullForm={() => {
          setQuickAddOpen(false);
          openCreateAsset();
        }}
      />

      {/* ======================================================
          FILTERS
          Status is one tap away as chips. Search comes first;
          type and category are secondary.
      ====================================================== */}

      <div className="mb-4 space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="relative flex-1 sm:min-w-56 sm:max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => handleSearchChange(event.target.value)}
              placeholder="Search by name, tag, serial number or person"
              aria-label="Search equipment"
              className="pl-9"
            />
          </div>

          <div className="flex gap-2">
            <Select value={kind || 'all'} onValueChange={handleKindChange}>
              <SelectTrigger className="w-full sm:w-36" aria-label="Filter by type">
                <SelectValue placeholder="All types" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All types</SelectItem>
                <SelectItem value="HARDWARE">Physical items</SelectItem>
                <SelectItem value="SOFTWARE">Software licences</SelectItem>
              </SelectContent>
            </Select>

            <Select
              value={categoryId || 'all'}
              onValueChange={handleCategoryChange}
              disabled={isCategoriesLoading}
            >
              <SelectTrigger className="w-full sm:w-44" aria-label="Filter by category">
                <SelectValue placeholder={isCategoriesLoading ? 'Loading…' : 'All categories'} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All categories</SelectItem>
                {categories.map((cat) => (
                  <SelectItem key={cat.id} value={cat.id}>
                    {cat.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <EmployeeFilter
            value={employee}
            onChange={(next) => {
              setEmployee(next);
              setPage(1);
              clearSelection();
            }}
          />
        </div>

        <div
          role="group"
          aria-label="Filter by status"
          className="flex flex-wrap items-center gap-2"
        >
          {STATUS_CHIPS.map((chip) => {
            const active = status === chip.value;
            return (
              <button
                key={chip.label}
                type="button"
                aria-pressed={active}
                onClick={() => handleStatusChange(chip.value || 'all')}
                className={
                  'rounded-full px-3.5 py-1.5 text-sm font-medium outline-none transition-[box-shadow,background-color,color] focus-visible:ring-2 focus-visible:ring-ring ' +
                  (active
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-card text-foreground shadow-card hover:shadow-card')
                }
              >
                {chip.label}
              </button>
            );
          })}

          <select
            aria-label="Other statuses"
            value={(OTHER_STATUSES as readonly string[]).includes(status) ? status : ''}
            onChange={(event) => handleStatusChange(event.target.value || 'all')}
            className="h-9 rounded-full border border-input bg-card px-3 text-sm text-foreground shadow-card outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option value="">More statuses…</option>
            {OTHER_STATUSES.map((value) => (
              <option key={value} value={value}>
                {formatStatus(value)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* ======================================================
          ERROR / LOADING / EMPTY / TABLE
      ====================================================== */}

      {isError ? (
        <EmptyState
          title="Couldn't load equipment"
          description="Something went wrong while loading the list. Refresh the page or try again in a moment."
        />
      ) : isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, index) => (
            <SkeletonCard key={index} />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="space-y-4">
          <EmptyState
            title={
              search || status || kind || categoryId || employee ? 'No matches' : 'No equipment yet'
            }
            description={
              search || status || kind || categoryId || employee
                ? 'Nothing matches these filters. Clear a filter or try another word.'
                : 'Add your first laptop, phone or licence to start tracking it.'
            }
          />
          {!(search || status || kind || categoryId || employee) && (
            <div className="flex justify-center">
              <Button onClick={() => setQuickAddOpen(true)}>
                <Plus className="h-4 w-4" />
                Add equipment
              </Button>
            </div>
          )}
        </div>
      ) : (
        <>
          {/* ==================================================
              BULK SELECTION BAR
          ================================================== */}

          {selectedIds.size > 0 && (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/50 px-3 py-2">
              <span className="text-sm text-foreground">
                {selectedIds.size} asset
                {selectedIds.size === 1 ? '' : 's'} selected
                <span className="text-muted-foreground">
                  {' '}
                  (only items in stock can be given out)
                </span>
              </span>

              <div className="flex items-center gap-2">
                <Button variant="secondary" size="sm" onClick={() => setAssignToSystemModal(true)}>
                  Add to a computer
                </Button>

                <Button variant="ghost" size="sm" onClick={clearSelection}>
                  Clear
                </Button>
              </div>
            </div>
          )}

          {/* ==================================================
              TABLE
          ================================================== */}

          <div className="relative overflow-x-auto rounded-xl border border-border bg-card">
            {isFetching && !isLoading && (
              <div className="absolute right-3 top-3 z-10">
                <div className="h-4 w-4 animate-spin rounded-full border-2 border-input border-t-slate-700" />
              </div>
            )}

            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted text-xs text-muted-foreground">
                <tr>
                  <th className="w-10 px-3 py-2.5">
                    <input
                      type="checkbox"
                      className="h-4 w-4 rounded border-border"
                      checked={allAssignableSelected}
                      onChange={toggleSelectAllOnPage}
                      onClick={(e) => e.stopPropagation()}
                      aria-label="Select all assignable on page"
                    />
                  </th>

                  {COLUMNS.map((column) => (
                    <th key={column.key} className="whitespace-nowrap px-4 py-2.5 font-medium">
                      {column.sortable ? (
                        <button
                          type="button"
                          onClick={() => toggleSort(column.key)}
                          className="flex items-center gap-1 hover:text-foreground"
                        >
                          {column.label}

                          <ArrowUpDown className="h-3 w-3" />
                        </button>
                      ) : (
                        column.label
                      )}
                    </th>
                  ))}

                  <th className="w-[56px] px-4 py-2.5 text-right font-medium">Actions</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-border">
                {items.map((asset) => {
                  const assignment = employee
                    ? asset.assignments?.find(
                        (entry) =>
                          (entry.system?.employee?.id ?? entry.employee?.id) === employee.id,
                      )
                    : asset.assignments?.[0];
                  const assignee = assignment?.employee;
                  const hasAssignment =
                    (asset.quantityAssigned ?? 0) > 0 ||
                    asset.assignments?.some((assignment) => assignment.status === 'ACTIVE') ||
                    asset.units?.some((unit) => unit.status === 'ASSIGNED');

                  const quantity = asset.quantity ?? 1;

                  const available = quantityAvailable(asset);

                  const lowStock = isLowStock(asset);

                  const canAssign = isAssignable(asset);

                  return (
                    <tr
                      key={asset.id}
                      onClick={() => openViewAsset(asset)}
                      className="cursor-pointer hover:bg-muted"
                    >
                      {/* Checkbox */}

                      <td className="px-3 py-2.5" onClick={(event) => event.stopPropagation()}>
                        <input
                          type="checkbox"
                          className="h-4 w-4 rounded border-border disabled:cursor-not-allowed disabled:opacity-40"
                          checked={selectedIds.has(asset.id)}
                          disabled={!canAssign}
                          onChange={() => toggleSelect(asset)}
                          aria-label={`Select ${asset.name}`}
                        />
                      </td>

                      {/* Image */}

                      <td className="px-4 py-2.5">
                        {asset.imageUrl ? (
                          <MediaImage
                            src={asset.imageUrl}
                            alt=""
                            className="h-8 w-8 rounded-md border border-border object-cover"
                          />
                        ) : (
                          <div className="flex h-8 w-8 items-center justify-center rounded-md border border-border bg-muted text-muted-foreground">
                            <Package className="h-3.5 w-3.5" />
                          </div>
                        )}
                      </td>

                      {/* Name */}

                      <td className="whitespace-nowrap px-4 py-2.5 font-medium text-foreground">
                        {asset.name}
                      </td>

                      {/* Category */}

                      <td className="whitespace-nowrap px-4 py-2.5 text-muted-foreground">
                        {asset.category?.name ?? '—'}
                      </td>

                      {/* Quantity */}

                      <td className="whitespace-nowrap px-4 py-2.5 text-muted-foreground">
                        {quantity > 1 ? (
                          <span
                            className={
                              'inline-flex items-center gap-1 tabular-nums ' +
                              (lowStock ? 'font-medium text-warning-strong' : '')
                            }
                          >
                            {lowStock && <AlertTriangle className="h-3.5 w-3.5" />}
                            {available} of {quantity} in stock
                          </span>
                        ) : (
                          <span className="tabular-nums text-muted-foreground">
                            {available} of 1 in stock
                          </span>
                        )}
                      </td>

                      {/* Assigned To */}

                      <td className="whitespace-nowrap px-4 py-2.5 text-muted-foreground">
                        {assignment?.system
                          ? `${assignment.system.systemTag} · ${assignment.system.employee?.name ?? 'Unassigned'}`
                          : (assignee?.name ?? (asset.status === 'AVAILABLE' ? 'In stock' : '—'))}
                      </td>

                      {/* Status */}

                      <td
                        className="whitespace-nowrap px-4 py-2.5"
                        onClick={(event) => event.stopPropagation()}
                      >
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <button
                              type="button"
                              disabled={savingStatusId !== null}
                              aria-label={`Change status for ${asset.name}: ${formatStatus(asset.status)}`}
                              className="inline-flex items-center gap-1 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
                            >
                              <Badge variant={getStatusBadgeVariant(asset.status)}>
                                {savingStatusId === asset.id
                                  ? 'Saving…'
                                  : formatStatus(asset.status)}
                              </Badge>
                              {savingStatusId === asset.id ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <Pencil className="h-3 w-3 text-muted-foreground" />
                              )}
                            </button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent
                            align="start"
                            onClick={(event) => event.stopPropagation()}
                          >
                            {STATUS_OPTIONS.map((value) => (
                              <DropdownMenuItem
                                key={value}
                                disabled={
                                  savingStatusId !== null ||
                                  value === asset.status ||
                                  (value === 'IDLE' && hasAssignment)
                                }
                                onSelect={() => void changeAssetStatus(asset, value)}
                              >
                                <Badge variant={getStatusBadgeVariant(value)}>
                                  {formatStatus(value)}
                                </Badge>
                              </DropdownMenuItem>
                            ))}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </td>

                      {/* Condition */}

                      <td className="whitespace-nowrap px-4 py-2.5 text-muted-foreground">
                        {asset.condition}
                      </td>

                      {/* Actions */}

                      <td
                        className="px-4 py-2.5 text-right"
                        onClick={(event) => event.stopPropagation()}
                      >
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8"
                              disabled={isDeleting}
                            >
                              {isDeleting ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                <MoreHorizontal className="h-4 w-4" />
                              )}

                              <span className="sr-only">Open actions</span>
                            </Button>
                          </DropdownMenuTrigger>

                          <DropdownMenuContent align="end" className="w-52">
                            <DropdownMenuItem onClick={() => openViewAsset(asset)}>
                              <Eye className="mr-2 h-4 w-4" />
                              View
                            </DropdownMenuItem>

                            <DropdownMenuItem
                              disabled={
                                !canAssign ||
                                isAssigning ||
                                ['REPAIR', 'RETIRED', 'LOST', 'DISPOSED'].includes(asset.status)
                              }
                              onClick={() => {
                                setDirectRecipient(null);
                                setDirectAsset(asset);
                              }}
                            >
                              <UserPlus className="mr-2 h-4 w-4" />
                              Assign to employee
                            </DropdownMenuItem>

                            <DropdownMenuItem onClick={() => openEditAsset(asset)}>
                              <Pencil className="mr-2 h-4 w-4" />
                              Update
                            </DropdownMenuItem>

                            <DropdownMenuItem onClick={() => openHistory(asset)}>
                              <History className="mr-2 h-4 w-4" />
                              View History
                            </DropdownMenuItem>

                            <DropdownMenuSeparator />

                            <DropdownMenuItem onClick={() => openUpdateInventory(asset)}>
                              <PackagePlus className="mr-2 h-4 w-4" />
                              Adjust inventory
                            </DropdownMenuItem>

                            <DropdownMenuItem onClick={() => openDisposition(asset, 'DISCARD')}>
                              <Trash2 className="mr-2 h-4 w-4" aria-hidden="true" />
                              Discard
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => openDisposition(asset, 'GIVE_AWAY')}>
                              <Gift className="mr-2 h-4 w-4" aria-hidden="true" />
                              Give away
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => openInventoryHistory(asset)}>
                              <Boxes className="mr-2 h-4 w-4" />
                              Inventory history
                            </DropdownMenuItem>

                            <DropdownMenuSeparator />

                            <DropdownMenuItem
                              className="text-destructive focus:text-destructive"
                              disabled={isDeleting}
                              onClick={() => void handleDeleteAsset(asset)}
                            >
                              <Trash2 className="mr-2 h-4 w-4" />
                              Delete
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* ==================================================
              PAGINATION
          ================================================== */}

          <TablePagination
            page={page}
            pageSize={pageSize}
            total={total}
            totalPages={totalPages}
            onPageChange={(next) => {
              setPage(next);
              clearSelection();
            }}
            disabled={isFetching}
            noun="assets"
          />
        </>
      )}

      {/* ======================================================
          ASSET DETAIL DRAWER
      ====================================================== */}

      <AssetDetailDrawer
        asset={selected}
        onClose={() => setSelected(null)}
        onTransfer={handleTransferFromDrawer}
        onEdit={openEditAsset}
      />

      {/* ======================================================
          CREATE / UPDATE ASSET MODAL
      ====================================================== */}

      <CreateAssetModal
        open={assetModal.open}
        onClose={closeAssetModal}
        asset={assetModal.asset}
        locations={[]}
        vendors={[]}
      />

      {/* ======================================================
          HISTORY MODAL
      ====================================================== */}

      <AssetHistoryModal
        open={historyModal.open}
        asset={historyModal.asset}
        onClose={closeHistory}
      />

      {/* ======================================================
          UPDATE INVENTORY MODAL
      ====================================================== */}

      <UpdateInventoryModal
        open={inventoryModal.open}
        asset={inventoryModal.asset}
        onClose={closeInventoryModal}
      />

      {/* ======================================================
          INVENTORY HISTORY MODAL
      ====================================================== */}

      <InventoryHistoryModal
        open={inventoryHistoryModal.open}
        asset={inventoryHistoryModal.asset}
        onClose={closeInventoryHistory}
      />

      {/* ======================================================
          ASSIGN TO SYSTEM MODAL
      ====================================================== */}

      {directAsset && (
        <OverlayRoot
          className="fixed inset-0 z-50 flex items-center justify-center bg-scrim p-4"
          onClose={() => setDirectAsset(null)}
          disableClose={isAssigning}
          label="Assign to employee"
        >
          <div className="w-full max-w-md space-y-4 rounded-xl border border-border bg-card p-5 shadow-lg">
            <h2 className="break-words text-base font-semibold">
              Assign {directAsset.name} to employee
            </h2>
            <p className="text-sm text-muted-foreground">
              One available unit will appear under Assets in the employee’s workstation. Employees
              who already have this item as an asset or peripheral cannot receive it again here.
            </p>
            <fieldset disabled={isAssigning}>
              <EmployeeFilter forAssignment value={directRecipient} onChange={setDirectRecipient} />
              {directRecipient && (
                <p className="mt-2 text-sm">
                  {directRecipient.name} · {directRecipient.employeeCode}
                </p>
              )}
            </fieldset>
            <div className="flex justify-end gap-2">
              <Button variant="outline" disabled={isAssigning} onClick={() => setDirectAsset(null)}>
                Cancel
              </Button>
              <Button
                disabled={!directRecipient || isAssigning}
                onClick={() => void assignDirectly()}
              >
                {isAssigning ? 'Assigning…' : 'Assign'}
              </Button>
            </div>
          </div>
        </OverlayRoot>
      )}

      {assignToSystemModal && (
        <OverlayRoot
          className="fixed inset-0 z-50 flex items-center justify-center bg-scrim p-4"
          onClose={() => setAssignToSystemModal(false)}
          label="Assign assets to a system"
        >
          <div className="w-full max-w-md rounded-xl border border-border bg-card p-5 shadow-lg">
            <h2 className="text-base font-semibold text-foreground">
              Assign {selectedIds.size} asset
              {selectedIds.size === 1 ? '' : 's'} to a system
            </h2>

            <p className="mt-1 text-sm text-muted-foreground">
              Only assets with available quantity will be assigned.
            </p>

            <div className="mt-4">
              <Select
                value={selectedSystemId || undefined}
                onValueChange={setSelectedSystemId}
                disabled={isSystemsLoading || isAssigning}
              >
                <SelectTrigger>
                  <SelectValue
                    placeholder={isSystemsLoading ? 'Loading systems...' : 'Select system'}
                  />
                </SelectTrigger>

                <SelectContent>
                  {systems.length === 0 ? (
                    <SelectItem value="__none" disabled>
                      No systems found
                    </SelectItem>
                  ) : (
                    systems.map((sys) => (
                      <SelectItem key={sys.id} value={sys.id}>
                        {sys.systemTag}
                        {sys.name ? ` · ${sys.name}` : ''}
                        {sys.category?.name ? ` · ${sys.category.name}` : ''}
                        {sys.employee?.name ? ` · ${sys.employee.name}` : ''}
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <Button
                variant="secondary"
                onClick={() => {
                  setAssignToSystemModal(false);
                  setSelectedSystemId('');
                }}
                disabled={isAssigning}
              >
                Cancel
              </Button>

              <Button
                onClick={() => void handleBulkAssignToSystem()}
                disabled={!selectedSystemId || isAssigning}
              >
                {isAssigning ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Assigning…
                  </>
                ) : (
                  'Assign'
                )}
              </Button>
            </div>
          </div>
        </OverlayRoot>
      )}
    </div>
  );
}
