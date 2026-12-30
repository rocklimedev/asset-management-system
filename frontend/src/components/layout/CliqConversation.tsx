import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowDown,
  Download,
  ExternalLink,
  FileText,
  Hash,
  Loader2,
  Paperclip,
  Reply,
  Send,
  X,
} from 'lucide-react';
import {
  CLIQ_MAX_FILES,
  CLIQ_MAX_FILE_SIZE,
  cliqRequest,
  cliqSessionExpired,
  downloadCliqFile,
  mergeCliqMessages,
  sendCliqMessage,
  type CliqChat,
  type CliqFile,
  type CliqHistory,
  type CliqMessage,
} from './cliq-mini.api';

const actionStyle =
  'inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50';
const dayKey = (time: number) => new Date(time).toDateString();
const timeLabel = (time: number) =>
  new Date(time).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
function dayLabel(time: number) {
  const today = new Date();
  if (dayKey(time) === today.toDateString()) return 'Today';
  today.setDate(today.getDate() - 1);
  if (dayKey(time) === today.toDateString()) return 'Yesterday';
  return new Date(time).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
}
function fileSize(size: number) {
  return size >= 1024 * 1024
    ? `${(size / (1024 * 1024)).toFixed(1)} MB`
    : `${Math.max(1, Math.ceil(size / 1024))} KB`;
}
function description(message: CliqMessage) {
  return message.text || message.files.map((file) => file.name).join(', ') || 'Message';
}

export function CliqConversation({
  chat,
  session,
  base,
  refreshKey,
  onBack,
  onSessionInvalid,
}: {
  chat: CliqChat;
  session: string;
  base?: string;
  refreshKey: number;
  onBack: () => void;
  onSessionInvalid: (error: unknown) => void;
}) {
  const [messages, setMessages] = useState<CliqMessage[]>([]);
  const [nextBefore, setNextBefore] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [historyError, setHistoryError] = useState('');
  const [composerError, setComposerError] = useState('');
  const [sentNotice, setSentNotice] = useState('');
  const [draft, setDraft] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [replyTo, setReplyTo] = useState<CliqMessage | null>(null);
  const [sending, setSending] = useState(false);
  const [downloading, setDownloading] = useState('');
  const [atBottom, setAtBottom] = useState(true);
  const scroller = useRef<HTMLDivElement>(null),
    composer = useRef<HTMLTextAreaElement>(null),
    picker = useRef<HTMLInputElement>(null);
  const scrollMode = useRef<'bottom' | 'preserve' | null>('bottom');
  const olderHeight = useRef(0);
  const firstLoad = useRef(true);
  const busy = useRef<symbol | null>(null);
  const pendingBottomRefresh = useRef(false);
  const pausePollingUntil = useRef(0);
  const olderBusy = useRef(false);
  const sendLock = useRef(false);
  const active = useRef(true);
  const invalid = useRef(onSessionInvalid);
  invalid.current = onSessionInvalid;
  const isNearBottom = () =>
    !scroller.current ||
    scroller.current.scrollHeight - scroller.current.scrollTop - scroller.current.clientHeight <
      100;
  const jumpToLatest = () => {
    if (scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight;
    setAtBottom(true);
  };

  useLayoutEffect(() => {
    const element = scroller.current;
    if (!element) return;
    if (scrollMode.current === 'bottom') jumpToLatest();
    else if (scrollMode.current === 'preserve')
      element.scrollTop += element.scrollHeight - olderHeight.current;
    scrollMode.current = null;
  }, [messages]);

  const loadLatest = useCallback(
    async function fetchLatest(signal?: AbortSignal, forceBottom = false) {
      if (busy.current) {
        if (forceBottom) pendingBottomRefresh.current = true;
        return;
      }
      const requestId = Symbol();
      busy.current = requestId;
      try {
        const result = await cliqRequest<CliqHistory>(
          'history',
          { session, chatId: chat.id },
          signal,
        );
        if (!active.current || signal?.aborted) return;
        setHistoryError('');
        if (forceBottom || firstLoad.current || isNearBottom()) scrollMode.current = 'bottom';
        setMessages((previous) => mergeCliqMessages(previous, result.messages));
        if (firstLoad.current) {
          setNextBefore(result.nextBefore);
          firstLoad.current = false;
        }
      } catch (error) {
        if (!active.current || signal?.aborted) return;
        if (cliqSessionExpired(error)) invalid.current(error);
        else {
          if (error instanceof Error && error.message.includes('rate limit'))
            pausePollingUntil.current = Date.now() + 300000;
          setHistoryError(error instanceof Error ? error.message : 'Could not load messages.');
        }
      } finally {
        if (busy.current === requestId) {
          busy.current = null;
          if (pendingBottomRefresh.current && active.current && !signal?.aborted) {
            pendingBottomRefresh.current = false;
            void fetchLatest(undefined, true);
          }
        }
        if (active.current && !signal?.aborted) setLoading(false);
      }
    },
    [chat.id, session],
  );

  useEffect(() => {
    active.current = true;
    const controller = new AbortController();
    void loadLatest(controller.signal);
    const interval = setInterval(() => {
      if (
        !document.hidden &&
        Date.now() >= pausePollingUntil.current &&
        !olderBusy.current &&
        !sendLock.current
      )
        void loadLatest(controller.signal);
    }, 10000);
    return () => {
      active.current = false;
      controller.abort();
      clearInterval(interval);
      busy.current = null;
      pendingBottomRefresh.current = false;
    };
  }, [loadLatest]);

  useEffect(() => {
    if (refreshKey) void loadLatest();
  }, [refreshKey, loadLatest]);

  useLayoutEffect(() => {
    const element = composer.current;
    if (!element) return;
    element.style.height = 'auto';
    element.style.height = `${Math.min(element.scrollHeight + 2, 112)}px`;
  }, [draft]);

  async function loadOlder() {
    if (!nextBefore || olderBusy.current) return;
    olderBusy.current = true;
    setLoadingOlder(true);
    try {
      const result = await cliqRequest<CliqHistory>('history', {
        session,
        chatId: chat.id,
        before: nextBefore,
      });
      if (!active.current) return;
      olderHeight.current = scroller.current?.scrollHeight || 0;
      scrollMode.current = 'preserve';
      setMessages((previous) => mergeCliqMessages(previous, result.messages));
      setNextBefore(result.nextBefore && result.nextBefore < nextBefore ? result.nextBefore : null);
      setHistoryError('');
    } catch (error) {
      if (active.current) {
        if (cliqSessionExpired(error)) invalid.current(error);
        else
          setHistoryError(
            error instanceof Error ? error.message : 'Could not load earlier messages.',
          );
      }
    } finally {
      olderBusy.current = false;
      if (active.current) setLoadingOlder(false);
    }
  }

  function selectFiles(selected: FileList | null) {
    if (!selected?.length) return;
    setComposerError('');
    const incoming = Array.from(selected);
    if (files.length + incoming.length > CLIQ_MAX_FILES) {
      setComposerError('Choose up to 5 files at a time.');
      return;
    }
    if (
      incoming.some(
        (file) => !file.size || file.size > CLIQ_MAX_FILE_SIZE || file.name.length > 104,
      )
    ) {
      setComposerError(
        'Each file must be non-empty, at most 10 MB, and have a name of up to 104 characters.',
      );
      return;
    }
    setFiles((current) => [...current, ...incoming]);
  }

  async function sendMessage() {
    if (sendLock.current || (!draft.trim() && !files.length)) return;
    if (files.length && draft.trim().length > 4000) {
      setComposerError('Attachment captions can be up to 4,000 characters.');
      return;
    }
    sendLock.current = true;
    setSending(true);
    setComposerError('');
    setSentNotice('');
    try {
      const result = await sendCliqMessage(session, chat.id, draft, files, replyTo?.id);
      if (!result.sent)
        throw new Error('Delivery could not be confirmed. Check the conversation before retrying.');
      if (!active.current) return;
      setDraft('');
      setFiles([]);
      setReplyTo(null);
      setSentNotice(files.length ? 'Attachments sent' : 'Message sent');
      void loadLatest(undefined, true);
      composer.current?.focus();
    } catch (error) {
      if (active.current) {
        if (cliqSessionExpired(error)) invalid.current(error);
        else
          setComposerError(
            error instanceof Error
              ? error.message
              : 'Delivery could not be confirmed. Check before retrying.',
          );
      }
    } finally {
      sendLock.current = false;
      if (active.current) setSending(false);
    }
  }

  async function downloadFile(message: CliqMessage, file: CliqFile) {
    if (downloading) return;
    setDownloading(file.id);
    setComposerError('');
    try {
      await downloadCliqFile(session, chat.id, message.id, file);
    } catch (error) {
      if (active.current) {
        if (cliqSessionExpired(error)) invalid.current(error);
        else
          setComposerError(
            error instanceof Error ? error.message : 'Could not download this attachment.',
          );
      }
    } finally {
      if (active.current) setDownloading('');
    }
  }

  return (
    <section aria-label={`Conversation with ${chat.name}`} className="flex min-h-0 flex-1 flex-col">
      <header className="flex items-center gap-2 border-b bg-card px-2 py-2">
        <button
          type="button"
          title="Back to chats"
          aria-label="Back to chats"
          onClick={onBack}
          className={actionStyle}
        >
          <ArrowLeft size={18} />
        </button>
        <span className="grid size-9 shrink-0 place-items-center rounded-full border bg-muted font-semibold">
          {chat.kind === 'channel' ? <Hash size={17} /> : chat.name[0]?.toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-semibold">{chat.name}</h3>
          <p className="truncate text-xs text-muted-foreground">
            {chat.kind === 'channel'
              ? 'Channel'
              : chat.kind?.includes('group')
                ? 'Group chat'
                : 'Cliq conversation'}
          </p>
        </div>
        {base && (
          <a
            className={actionStyle}
            href={`${base}/app/chats/${encodeURIComponent(chat.id)}`}
            target="_blank"
            rel="noreferrer"
            title="Open in Zoho Cliq"
            aria-label="Open in Zoho Cliq"
          >
            <ExternalLink size={15} />
          </a>
        )}
      </header>

      <div className="relative flex min-h-0 flex-1 flex-col bg-muted/30">
        <div
          ref={scroller}
          onScroll={() => setAtBottom(isNearBottom())}
          className="min-h-0 flex-1 overflow-y-auto px-3 py-3"
          role="log"
          aria-label="Messages"
          aria-live="polite"
        >
          {nextBefore && (
            <div className="mb-3 text-center">
              <button
                type="button"
                className="rounded-full border bg-card px-3 py-1.5 text-xs font-medium hover:bg-muted disabled:opacity-50"
                disabled={loadingOlder}
                onClick={() => void loadOlder()}
              >
                {loadingOlder ? 'Loading earlier messages…' : 'Load earlier messages'}
              </button>
            </div>
          )}
          {historyError && (
            <div
              role="alert"
              className="mb-3 rounded-lg border border-destructive/40 bg-card p-3 text-xs text-destructive"
            >
              <p>{historyError}</p>
              <button
                type="button"
                onClick={() => void loadLatest()}
                className="mt-2 font-semibold underline"
              >
                Retry
              </button>
            </div>
          )}
          {loading && !messages.length ? (
            <div className="flex justify-center py-10 text-muted-foreground">
              <Loader2 size={20} className="animate-spin" />
            </div>
          ) : !messages.length && !historyError ? (
            <p className="py-12 text-center text-xs text-muted-foreground">
              No messages yet. Start the conversation below.
            </p>
          ) : null}
          {messages.map((message, index) => {
            const quoted = message.replyTo
              ? messages.find((item) => item.id === message.replyTo)
              : undefined;
            const showDay =
              index === 0 || dayKey(messages[index - 1].time) !== dayKey(message.time);
            return (
              <div key={message.id}>
                {showDay && (
                  <div className="my-4 flex justify-center">
                    <span className="rounded-full border bg-card px-3 py-1 text-[11px] font-medium text-muted-foreground">
                      {dayLabel(message.time)}
                    </span>
                  </div>
                )}
                <div
                  className={`group mb-2 flex items-end gap-1.5 ${message.mine ? 'justify-end' : 'justify-start'}`}
                >
                  {message.mine && (
                    <button
                      type="button"
                      className={actionStyle}
                      title="Reply to message"
                      aria-label="Reply to message"
                      onClick={() => {
                        setReplyTo(message);
                        composer.current?.focus();
                      }}
                      disabled={sending}
                    >
                      <Reply size={15} />
                    </button>
                  )}
                  <div
                    className={`max-w-[82%] min-w-0 rounded-2xl border px-3 py-2 shadow-sm ${message.mine ? 'rounded-br-sm border-primary/20 bg-primary/10' : 'rounded-bl-sm bg-card'}`}
                  >
                    {!message.mine && (
                      <p className="mb-0.5 text-xs font-semibold text-primary">{message.sender}</p>
                    )}
                    {message.replyTo && (
                      <div className="mb-1.5 rounded-md border-l-2 border-primary/70 bg-background/70 px-2 py-1 text-xs">
                        <p className="font-medium">
                          {quoted ? (quoted.mine ? 'You' : quoted.sender) : 'Reply'}
                        </p>
                        <p className="line-clamp-2 break-words text-muted-foreground">
                          {quoted ? description(quoted) : 'Earlier message'}
                        </p>
                      </div>
                    )}
                    {message.files.map((file) => (
                      <button
                        key={file.id}
                        type="button"
                        disabled={!!downloading}
                        onClick={() => void downloadFile(message, file)}
                        className="mb-1.5 flex w-full min-w-0 items-center gap-2 rounded-lg border bg-background/80 p-2 text-left hover:bg-background disabled:opacity-70"
                        title={`Download ${file.name}`}
                      >
                        <FileText className="shrink-0 text-muted-foreground" size={19} />
                        <span className="min-w-0 flex-1">
                          <span className="block break-all text-xs font-medium">{file.name}</span>
                          {file.size > 0 && (
                            <span className="text-[10px] text-muted-foreground">
                              {fileSize(file.size)}
                            </span>
                          )}
                        </span>
                        {downloading === file.id ? (
                          <Loader2 className="shrink-0 animate-spin" size={15} />
                        ) : (
                          <Download className="shrink-0" size={15} />
                        )}
                      </button>
                    ))}
                    {message.text ? (
                      <p className="whitespace-pre-wrap break-words leading-relaxed [overflow-wrap:anywhere]">
                        {message.text}
                      </p>
                    ) : (
                      !message.files.length && (
                        <p className="text-xs italic text-muted-foreground">
                          {message.type
                            ? `${message.type.replace(/_/g, ' ')} message`
                            : 'Message content available in Cliq'}
                        </p>
                      )
                    )}
                    <p className="mt-1 text-right text-[10px] text-muted-foreground">
                      {timeLabel(message.time)}
                    </p>
                  </div>
                  {!message.mine && (
                    <button
                      type="button"
                      className={actionStyle}
                      title="Reply to message"
                      aria-label="Reply to message"
                      onClick={() => {
                        setReplyTo(message);
                        composer.current?.focus();
                      }}
                      disabled={sending}
                    >
                      <Reply size={15} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        {!atBottom && (
          <button
            type="button"
            title="Jump to latest message"
            aria-label="Jump to latest message"
            onClick={jumpToLatest}
            className="absolute bottom-3 right-3 grid size-9 place-items-center rounded-full border bg-card shadow-md"
          >
            <ArrowDown size={18} />
          </button>
        )}
      </div>

      <form
        className="shrink-0 space-y-2 border-t bg-card p-2"
        onSubmit={(event) => {
          event.preventDefault();
          void sendMessage();
        }}
      >
        {replyTo && (
          <div className="flex items-center gap-2 rounded-lg border-l-2 border-primary bg-muted/60 px-2 py-1.5">
            <Reply size={15} className="shrink-0 text-muted-foreground" />
            <div className="min-w-0 flex-1 text-xs">
              <p className="font-medium">
                Replying to {replyTo.mine ? 'yourself' : replyTo.sender}
              </p>
              <p className="truncate text-muted-foreground">{description(replyTo)}</p>
            </div>
            <button
              type="button"
              className={actionStyle}
              disabled={sending}
              onClick={() => setReplyTo(null)}
              aria-label="Cancel reply"
            >
              <X size={15} />
            </button>
          </div>
        )}
        {!!files.length && (
          <ul className="max-h-28 space-y-1 overflow-y-auto">
            {files.map((file, i) => (
              <li
                key={`${file.name}-${i}`}
                className="flex items-center gap-2 rounded-lg border px-2 py-1 text-xs"
              >
                <FileText size={15} className="shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{file.name}</p>
                  <p className="text-muted-foreground">{fileSize(file.size)}</p>
                </div>
                <button
                  type="button"
                  className={actionStyle}
                  disabled={sending}
                  onClick={() => setFiles((current) => current.filter((_, index) => i !== index))}
                  aria-label={`Remove ${file.name}`}
                >
                  <X size={15} />
                </button>
              </li>
            ))}
          </ul>
        )}
        {composerError && (
          <p role="alert" className="px-1 text-xs text-destructive">
            {composerError}
          </p>
        )}
        {sentNotice && (
          <p role="status" className="px-1 text-xs text-muted-foreground">
            {sentNotice}
          </p>
        )}
        <div className="flex items-end gap-1.5">
          <input
            ref={picker}
            type="file"
            hidden
            multiple
            onChange={(event) => {
              selectFiles(event.target.files);
              event.target.value = '';
            }}
          />
          <button
            type="button"
            title="Attach files (up to 5, 10 MB each)"
            aria-label="Attach files"
            className={actionStyle + ' size-10'}
            disabled={sending || files.length >= CLIQ_MAX_FILES}
            onClick={() => picker.current?.click()}
          >
            <Paperclip size={20} />
          </button>
          <textarea
            ref={composer}
            aria-label="Message"
            rows={1}
            maxLength={5000}
            value={draft}
            disabled={sending}
            placeholder={files.length ? 'Add a caption…' : 'Type a message…'}
            onChange={(event) => {
              setDraft(event.target.value);
              setSentNotice('');
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                void sendMessage();
              }
            }}
            className="max-h-28 min-h-10 min-w-0 flex-1 resize-none rounded-xl border bg-background px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-ring"
          />
          <button
            type="submit"
            title="Send"
            aria-label="Send message"
            disabled={sending || (!draft.trim() && !files.length)}
            className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-40"
          >
            {sending ? <Loader2 size={19} className="animate-spin" /> : <Send size={19} />}
          </button>
        </div>
      </form>
    </section>
  );
}
