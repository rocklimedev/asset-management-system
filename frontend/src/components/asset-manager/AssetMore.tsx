import { useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Boxes,
  CircleDot,
  FileText,
  Gift,
  GitMerge,
  History,
  Monitor,
  MoreHorizontal,
  PackagePlus,
  SquarePen,
  Trash2,
} from 'lucide-react';

import {
  useAssignAssetMutation,
  useDeleteAssetMutation,
  useDisposeAssetMutation,
  useGetAssetQuery,
  useGetSystemsQuery,
  useUpdateAssetMutation,
  type Asset,
  type AssetStatus,
} from '@/services/api/asset.api';
import { Button } from '@/components/ui/button';
import { useConfirm } from '@/components/ui/confirm-dialog';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import { useAct } from '@/simple/api';
import { Box, Foot, Pick } from '@/simple/kit';
import { sentence } from '@/simple/look';

import { AssetDetailDrawer } from './AssetDetailDrawer';
import { AssetHistoryModal } from './AssetHistoryModal';
import { InventoryHistoryModal } from './InventoryHistoryModal';
import { UpdateInventoryModal } from './UpdateInventoryModal';

// ============================================================
// MORE
// The less common things you can do with one item. They live on
// the item's own page so that the inventory list stays a list.
// ============================================================

const STATUS_LABEL: Record<string, string> = {
  AVAILABLE: 'In stock',
  IDLE: 'Idle',
  ASSIGNED: 'With someone',
  REPAIR: 'In repair',
  LOST: 'Lost',
  DAMAGED: 'Damaged',
  RETIRED: 'Retired',
  DISPOSED: 'Disposed',
};

const reason = (error: unknown) => {
  const message = (error as { data?: { message?: string | string[] } }).data?.message;
  return Array.isArray(message) ? message.join(' ') : message || 'Please try again.';
};

type Open = 'record' | 'history' | 'stock' | 'stockHistory' | 'status' | 'computer' | null;

export function AssetMore({ assetId, back }: { assetId: string; back: string }) {
  const navigate = useNavigate();
  const location = useLocation();
  const confirm = useConfirm();
  const { data } = useGetAssetQuery(assetId, { refetchOnMountOrArgChange: true });
  const asset: Asset | null = data?.data ?? null;
  const [open, setOpen] = useState<Open>(null);
  const chosen = useRef<(() => void) | null>(null);
  const [status, setStatus] = useState('');
  const [systemId, setSystemId] = useState('');
  // Empty change: refreshes the page behind the dialog.
  const refresh = useAct(async () => null);
  const close = () => {
    setOpen(null);
    refresh.mutate(undefined);
  };
  const editAsset = () =>
    navigate(`/inventory/${assetId}/edit`, {
      state: { returnTo: location.pathname + location.search },
    });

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
  const [updateAsset, updating] = useUpdateAssetMutation();
  const [deleteAsset, { isLoading: isDeleting }] = useDeleteAssetMutation();
  const [assignAsset, assigning] = useAssignAssetMutation();
  const { data: systems = [] } = useGetSystemsQuery(undefined, { skip: open !== 'computer' });

  if (!asset) return null;

  const held =
    (asset.quantityAssigned ?? 0) > 0 ||
    asset.assignments?.some((assignment) => assignment.status === 'ACTIVE') ||
    asset.units?.some((unit) => unit.status === 'ASSIGNED');

  async function remove(target: Asset) {
    const confirmed = await confirm({
      title: `Delete ${target.name}?`,
      description: `${target.name}${target.assetTag ? ` (${target.assetTag})` : ''} will be permanently deleted. This cannot be undone.`,
      confirmLabel: 'Delete asset',
      tone: 'danger',
    });
    if (!confirmed) return;
    try {
      await deleteAsset(target.id).unwrap();
      refresh.mutate(undefined);
      toast.add({
        type: 'success',
        title: 'Item deleted',
        description: `${target.name} was deleted.`,
      });
      navigate(back, { replace: true });
    } catch (error) {
      toast.add({ type: 'error', title: 'Could not delete this item', description: reason(error) });
    }
  }

  async function run(work: Promise<unknown>, done: string) {
    try {
      await work;
      toast.add({ type: 'success', title: done });
      close();
    } catch (error) {
      toast.add({ type: 'error', title: 'Could not save', description: reason(error) });
    }
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="outline" aria-label="More actions" disabled={isDeleting}>
            <MoreHorizontal aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          className="w-52"
          // Open the dialog only once the menu has let go of the focus, so Escape closes the dialog.
          onCloseAutoFocus={(event) => {
            if (!chosen.current) return;
            event.preventDefault();
            chosen.current();
            chosen.current = null;
          }}
        >
          <DropdownMenuItem
            onSelect={() => {
              chosen.current = () => setOpen('record');
            }}
          >
            <FileText aria-hidden="true" />
            Full record
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => {
              chosen.current = editAsset;
            }}
          >
            <SquarePen aria-hidden="true" />
            Edit all details
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => {
              chosen.current = () => {
                setStatus(asset.status);
                setOpen('status');
              };
            }}
          >
            <CircleDot aria-hidden="true" />
            Change status
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => {
              chosen.current = () => setOpen('history');
            }}
          >
            <History aria-hidden="true" />
            Full history
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => {
              chosen.current = () =>
                navigate(`/inventory/${asset.id}/merge`, {
                  state: { returnTo: location.pathname + location.search },
                });
            }}
          >
            <GitMerge aria-hidden="true" />
            Merge assets
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onSelect={() => {
              chosen.current = () => setOpen('stock');
            }}
          >
            <PackagePlus aria-hidden="true" />
            Adjust stock
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => {
              chosen.current = () => setOpen('stockHistory');
            }}
          >
            <Boxes aria-hidden="true" />
            Stock history
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => {
              chosen.current = () => {
                setSystemId('');
                setOpen('computer');
              };
            }}
          >
            <Monitor aria-hidden="true" />
            Add to a computer
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onSelect={() => {
              chosen.current = () => openDisposition(asset, 'GIVE_AWAY');
            }}
          >
            <Gift aria-hidden="true" />
            Give away
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => {
              chosen.current = () => openDisposition(asset, 'DISCARD');
            }}
          >
            <Trash2 aria-hidden="true" />
            Discard
          </DropdownMenuItem>
          <DropdownMenuItem
            variant="destructive"
            onSelect={() => {
              chosen.current = () => void remove(asset);
            }}
          >
            <Trash2 aria-hidden="true" />
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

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
                refresh.mutate(undefined);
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

      <AssetDetailDrawer
        asset={open === 'record' ? asset : null}
        onClose={close}
        onTransfer={() => toast.add({ type: 'info', title: 'Use Transfer on the item page' })}
        onEdit={editAsset}
      />
      <AssetHistoryModal open={open === 'history'} asset={asset} onClose={close} />
      <UpdateInventoryModal open={open === 'stock'} asset={asset} onClose={close} />
      <InventoryHistoryModal open={open === 'stockHistory'} asset={asset} onClose={close} />

      {open === 'status' && (
        <Box title="Change status" description={asset.name} onClose={close}>
          <Pick
            label="Status"
            value={status}
            onChange={setStatus}
            options={Object.entries(STATUS_LABEL)
              .filter(([value]) => value !== 'IDLE' || !held)
              .map(([id, name]) => ({ id, name }))}
          />
          <Foot
            yes="Save status"
            busy={updating.isLoading}
            disabled={status === asset.status}
            onClose={close}
            onYes={() =>
              void run(
                updateAsset({ id: asset.id, body: { status: status as AssetStatus } }).unwrap(),
                'Status updated',
              )
            }
          />
        </Box>
      )}
      {open === 'computer' && (
        <Box
          title="Add to a computer"
          description={`One ${asset.name} from stock will be linked to the computer you select.`}
          onClose={close}
        >
          <Pick
            label="Computer"
            value={systemId}
            onChange={setSystemId}
            empty="Select a computer"
            options={systems.map((system) => ({
              id: system.id,
              name: [
                system.systemTag,
                system.name,
                sentence(system.category?.name),
                system.employee?.name,
              ]
                .filter(Boolean)
                .join(' · '),
            }))}
          />
          <Foot
            yes="Add"
            busy={assigning.isLoading}
            disabled={!systemId}
            onClose={close}
            onYes={() =>
              void run(assignAsset({ id: asset.id, systemId }).unwrap(), 'Added to the computer')
            }
          />
        </Box>
      )}
    </>
  );
}
