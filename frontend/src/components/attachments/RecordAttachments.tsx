import { Dialog, DialogContent, DialogTrigger, DialogTitle } from '../ui/dialog';
import { MediaImage } from './MediaImage';
import { useGetRoleAccessQuery } from '../../services/api/role.api';
import { useId, useEffect, useRef, useState } from 'react';
import {
  useGetRecordAttachmentsQuery,
  useDeleteRecordAttachmentMutation,
  type RecordAttachment,
  usePreviewInvoiceMutation,
  useUploadRecordAttachmentMutation,
} from '../../services/api/asset.api';
import { Input } from '../ui/input';
import { Button } from '../ui/button';
import { toast } from '../ui/toast';
type Pending = { key: string; file: File; purpose: 'image' | 'invoice' };
function Preview({ file }: { file: File }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    const url = URL.createObjectURL(file);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return <MediaImage src={src} alt={file.name} className="h-12 w-12 rounded object-contain" />;
}

export function usePendingAttachments(open: boolean, recordId?: string) {
  const [files, setFiles] = useState<Pending[]>([]);
  const completed = useRef(new Set<File>());
  const [upload, state] = useUploadRecordAttachmentMutation();
  // biome-ignore lint/correctness/useExhaustiveDependencies: reset the queue when the drawer or selected record changes.
  useEffect(() => {
    setFiles([]);
    completed.current.clear();
  }, [open, recordId]);
  async function save(resource: 'assets' | 'systems', id: string) {
    for (const item of files) {
      if (completed.current.has(item.file)) continue;
      await upload({ resource, id, ...item }).unwrap();
      completed.current.add(item.file);
      setFiles((current) => current.filter((entry) => entry.file !== item.file));
    }
  }
  return { files, setFiles, save, busy: state.isLoading };
}
export function AttachmentFields({
  files,
  setFiles,
  disabled = false,
  purpose: selectedPurpose,
}: {
  files: Pending[];
  setFiles: React.Dispatch<React.SetStateAction<Pending[]>>;
  disabled?: boolean;
  purpose?: 'image' | 'invoice';
}) {
  const inputId = useId();
  const [error, setError] = useState('');
  return (
    <section className="space-y-3 rounded-lg border p-4">
      <h3 className="text-sm font-medium">
        {selectedPurpose === 'image'
          ? 'Images'
          : selectedPurpose === 'invoice'
            ? 'Invoices'
            : 'Images & invoices'}
      </h3>
      <p className="text-xs text-muted-foreground">
        {selectedPurpose !== 'invoice' && 'Images: JPEG, PNG or WebP, up to 5 MB. '}
        {selectedPurpose !== 'image' && 'Invoices: PDF or image, up to 10 MB. '}
        Selected files upload when you save. Images are public. Use invoices for private receipts.
      </p>
      {(['image', 'invoice'] as const)
        .filter((purpose) => !selectedPurpose || purpose === selectedPurpose)
        .map((purpose) => (
          <label htmlFor={inputId + purpose} key={purpose} className="block space-y-1 text-sm">
            <span>{purpose === 'image' ? 'Upload images' : 'Upload invoices'}</span>
            <Input
              id={inputId + purpose}
              type="file"
              multiple
              disabled={disabled}
              accept={
                purpose === 'image'
                  ? 'image/jpeg,image/png,image/webp'
                  : 'application/pdf,image/jpeg,image/png,image/webp'
              }
              onChange={(event) => {
                const chosen = Array.from(event.target.files || []);
                event.target.value = '';
                const allowed =
                  purpose === 'image'
                    ? ['image/jpeg', 'image/png', 'image/webp']
                    : ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
                if (
                  chosen.some(
                    (file) =>
                      !allowed.includes(file.type) ||
                      file.size === 0 ||
                      file.size > (purpose === 'image' ? 5 : 10) * 1024 * 1024,
                  )
                ) {
                  setError('Choose a supported file within the size limit.');
                  return;
                }
                setError('');
                setFiles((current) => [
                  ...current,
                  ...chosen.map((file) => ({ file, purpose, key: crypto.randomUUID() })),
                ]);
              }}
            />
          </label>
        ))}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {files.map((item, index) => (
        <div key={item.key} className="flex items-center justify-between gap-2 text-sm">
          {item.purpose === 'image' && <Preview file={item.file} />}
          <span className="min-w-0 truncate">
            {item.purpose === 'image' ? 'Image' : 'Invoice'}: {item.file.name}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={disabled}
            onClick={() => setFiles((current) => current.filter((_, i) => i !== index))}
          >
            Remove
          </Button>
        </div>
      ))}
    </section>
  );
}
export function RecordAttachments({
  resource,
  id,
  disabled = false,
  readOnly = false,
  purpose,
}: {
  resource: 'assets' | 'systems';
  id: string;
  disabled?: boolean;
  readOnly?: boolean;
  purpose?: 'image' | 'invoice';
}) {
  const {
    currentData: data = [],
    isLoading,
    isError,
  } = useGetRecordAttachmentsQuery({ resource, id });
  const pending = usePendingAttachments(true, id);
  const { data: access } = useGetRoleAccessQuery(undefined);
  const canManage = access?.permissions.includes('assets:write');
  const [replace] = useUploadRecordAttachmentMutation();
  const [remove] = useDeleteRecordAttachmentMutation();

  async function perform(action: () => Promise<unknown>) {
    setSaving(true);
    setError('');
    try {
      await action();
    } catch (e) {
      setError(
        (e as { data?: { message?: string } }).data?.message || 'File action failed. Please retry.',
      );
    } finally {
      setSaving(false);
    }
  }
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  return (
    <div
      className="space-y-3"
      onKeyDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
    >
      {isLoading && <p className="text-xs text-muted-foreground">Loading attachments…</p>}
      {isError && (
        <p role="alert" className="text-sm text-destructive">
          Could not load attachments.
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        {data
          .filter((file) => !purpose || file.purpose === purpose)
          .map((file) => (
            <div key={file.id} className="max-w-48 space-y-2 rounded-md border p-2 text-sm">
              <AttachmentViewer
                file={file}
                resource={resource}
                id={id}
                disabled={saving}
                canManage={!!canManage}
              />
              {!readOnly && canManage && (
                <div className="flex items-center gap-2">
                  <label className="cursor-pointer rounded px-1 text-xs underline focus-within:ring">
                    Replace
                    <input
                      type="file"
                      className="sr-only"
                      disabled={disabled || saving}
                      accept={
                        file.purpose === 'image'
                          ? 'image/jpeg,image/png,image/webp'
                          : 'application/pdf,image/jpeg,image/png,image/webp'
                      }
                      onChange={(event) => {
                        const selected = event.target.files?.[0];
                        event.target.value = '';
                        if (selected)
                          void perform(() =>
                            replace({
                              resource,
                              id,
                              purpose: file.purpose,
                              file: selected,
                              replaceId: file.id,
                            }).unwrap(),
                          );
                      }}
                    />
                  </label>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={disabled || saving}
                    onClick={() => {
                      if (window.confirm('Remove ' + file.name + '?'))
                        void perform(() =>
                          remove({ resource, id, attachmentId: file.id }).unwrap(),
                        );
                    }}
                  >
                    Remove
                  </Button>
                </div>
              )}
            </div>
          ))}
      </div>
      {saving && (
        <output className="text-xs">
          {pending.files.length
            ? 'Uploading · ' + pending.files.length + ' remaining'
            : 'Processing file…'}
        </output>
      )}
      {!readOnly && canManage && (
        <AttachmentFields
          files={pending.files}
          setFiles={pending.setFiles}
          disabled={disabled || saving}
          purpose={purpose}
        />
      )}
      {!readOnly && canManage && pending.files.length > 0 && (
        <Button
          type="button"
          disabled={disabled || saving}
          onClick={async () => {
            setSaving(true);
            setError('');
            try {
              await pending.save(resource, id);
              toast.add({ title: 'Attachments uploaded', type: 'success' });
            } catch (e) {
              setError(
                (e as { data?: { message?: string } }).data?.message ||
                  'Upload failed. Retry to upload the remaining files.',
              );
            } finally {
              setSaving(false);
            }
          }}
        >
          {saving ? 'Uploading…' : 'Upload selected files'}
        </Button>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

function AttachmentViewer({
  file,
  resource,
  id,
  disabled,
  canManage,
}: {
  file: RecordAttachment;
  resource: string;
  id: string;
  disabled: boolean;
  canManage: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [fetchInvoice] = usePreviewInvoiceMutation();
  const [src, setSrc] = useState('');
  const [failed, setFailed] = useState(false);
  const privateInvoice = file.purpose === 'invoice' && file.key?.startsWith('private/');
  const allowed = privateInvoice ? canManage : /^(https?:\/\/|\/[^/])/i.test(file.url);
  const pdf = file.mimeType === 'application/pdf';
  useEffect(() => {
    if (!open || !allowed) return;
    setFailed(false);
    if (!privateInvoice) {
      setSrc(file.url);
      return () => setSrc('');
    }
    let disposed = false;
    let url = '';
    const request = fetchInvoice({ resource, id, file });
    request
      .unwrap()
      .then((value) => {
        if (disposed) URL.revokeObjectURL(value);
        else {
          url = value;
          setSrc(value);
        }
      })
      .catch(() => {
        if (!disposed) setFailed(true);
      });
    return () => {
      disposed = true;
      if (url) URL.revokeObjectURL(url);
      setSrc('');
      request.reset();
    };
  }, [open, allowed, privateInvoice, file, resource, id, fetchInvoice]);

  return (
    <Dialog open={open && allowed} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button
          type="button"
          disabled={disabled || !allowed}
          aria-label={'View ' + file.name}
          className="block max-w-full text-left underline disabled:opacity-50"
        >
          {file.purpose === 'image' && (
            <MediaImage src={file.url} alt="" className="mb-1 h-24 w-36 rounded object-contain" />
          )}
          <span className="block truncate">
            {file.purpose === 'invoice' ? 'Invoice: ' : ''}
            {file.name}
          </span>
        </button>
      </DialogTrigger>
      <DialogContent
        aria-describedby={undefined}
        className="h-[85dvh] w-[95vw] max-w-5xl grid-cols-1 grid-rows-[auto_1fr] p-4"
      >
        <div className="flex items-center gap-4 pr-10">
          <DialogTitle className="min-w-0 flex-1 truncate" title={file.name}>
            {file.name}
          </DialogTitle>
          {src && (
            <a
              href={src}
              download={file.name}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm font-medium underline"
            >
              Download
            </a>
          )}
        </div>
        <div className="grid min-h-0 place-items-center overflow-hidden rounded-lg bg-muted">
          {failed ? (
            <p role="alert">Unable to preview this file.</p>
          ) : !src ? (
            <p role="status">Loading preview…</p>
          ) : pdf ? (
            <iframe title={file.name} src={src} className="h-full w-full border-0" />
          ) : (
            <img
              src={src}
              alt={file.name}
              onError={() => setFailed(true)}
              className="h-full min-h-0 w-full object-contain"
            />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
