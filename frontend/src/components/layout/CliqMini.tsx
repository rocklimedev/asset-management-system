import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  MessageSquare,
  Hash,
  Users,
  Pin,
  X,
  Maximize2,
  Minimize2,
  Search,
  RefreshCw,
  ExternalLink,
  Unplug,
  MessagesSquare,
} from 'lucide-react';
import { BACKEND } from '../../lib/api';
import {
  MessageCircleMore,
  // keep other icons
} from 'lucide-react';
const tabs = [
  ['pinned', 'My Pins', Pin],
  ['recent', 'Chats', MessageSquare],
  ['channel', 'Channels', Hash],
  ['dm', 'People', Users],
] as const;
type View = (typeof tabs)[number][0];
type Item = {
  id: string;
  name: string;
  kind: string;
  preview: string;
  time: string;
  unread: number;
  pinned: boolean;
};
const encode = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
async function request(path: string, body: object, signal?: AbortSignal) {
  const res = await fetch(BACKEND + '/cliq-mini/' + path, {
    method: 'POST',
    signal,
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + localStorage.getItem('accessToken'),
    },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message);
  return data;
}
const icon =
  'inline-flex size-8 items-center justify-center rounded-lg hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring';
export function CliqMini({ id }: { id: string }) {
  const key = 'mini:' + id;
  const [session, setSession] = useState(() => sessionStorage.getItem(key) || '');
  const [open, show] = useState(false),
    [large, expand] = useState(false),
    [view, select] = useState<View>('recent');
  const [query, search] = useState(''),
    [unread, filter] = useState(false),
    [error, fail] = useState(''),
    [busy, wait] = useState(false);
  const [feed, setFeed] = useState<{ items: Item[]; base: string }>(),
    [version, refresh] = useState(0);
  const [detail, inspect] = useState('');
  const field = useRef<HTMLInputElement>(null),
    trigger = useRef<HTMLButtonElement>(null);
  const cleanup = useRef(() => {});
  useEffect(() => () => cleanup.current(), []);
  function disconnect() {
    sessionStorage.removeItem(key);
    setSession('');
    setFeed(undefined);
    fail('');
    search('');
    inspect('');
    filter(false);
  }
  async function connect() {
    const popup = window.open('about:blank', '_blank', 'width=520,height=700');
    if (!popup) {
      fail('Allow pop-ups to connect Cliq.');
      return;
    }
    popup.opener = null;
    wait(true);
    fail('');
    const state = encode(crypto.getRandomValues(new Uint8Array(32))),
      verifier = encode(crypto.getRandomValues(new Uint8Array(32)));
    const channel = new BroadcastChannel('cliq-' + state);
    const timeout = setTimeout(() => {
      cleanup.current();
      wait(false);
      fail('Connection timed out. Try again.');
    }, 120000);
    cleanup.current = () => {
      clearTimeout(timeout);
      channel.close();
    };
    channel.onmessage = async ({ data: code }) => {
      cleanup.current();
      try {
        if (!code) throw Error();
        const result = await request('exchange', { code, verifier });
        sessionStorage.setItem(key, result.session);
        setSession(result.session);
      } catch {
        fail('Connection cancelled or expired. Try again.');
      } finally {
        wait(false);
      }
    };
    try {
      const challenge = encode(
        new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))),
      );
      const { url } = await request('start', { state, challenge });
      popup.location.replace(url);
    } catch {
      cleanup.current();
      popup.close();
      wait(false);
      fail('Unable to start Zoho authorization.');
    }
  }
  useEffect(() => {
    if (!open) return;
    const keys = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        show(false);
        trigger.current?.focus();
      }
      if (e.ctrlKey && e.code === 'Space') {
        e.preventDefault();
        field.current?.focus();
      }
    };
    window.addEventListener('keydown', keys);
    return () => window.removeEventListener('keydown', keys);
  }, [open]);
  useEffect(() => {
    if (!open || !session) return;
    const controller = new AbortController();
    const load = async () => {
      if (document.hidden && feed) return;
      fail('');
      wait(true);
      try {
        const result = await request('feed', { session, view }, controller.signal);
        if (!controller.signal.aborted) setFeed(result);
      } catch (e) {
        if (!controller.signal.aborted) {
          if (e instanceof Error && e.message === 'CLIQ_EXPIRED') {
            disconnect();
            fail('Your Cliq session expired. Connect again.');
          } else fail('Could not load Cliq. Try refreshing.');
        }
      } finally {
        if (!controller.signal.aborted) wait(false);
      }
    };
    void load();
    const timer = setInterval(load, 60000);
    return () => {
      clearInterval(timer);
      controller.abort();
      wait(false);
    };
  }, [session, open, view, version]);
  const items = (feed?.items || [])
    .filter(
      (i) =>
        (!unread || i.unread > 0) &&
        (i.name + ' ' + i.preview).toLowerCase().includes(query.toLowerCase()),
    )
    .sort((a, b) => Date.parse(b.time) - Date.parse(a.time));
  return (
    <>
      <button
        ref={trigger}
        type="button"
        aria-label="Cliq"
        aria-expanded={open}
        title="Cliq"
        onClick={() => show(!open)}
        className={
          'flex h-10 shrink-0 items-center gap-1.5 rounded-lg px-2 text-sm font-medium hover:bg-muted ' +
          (open ? 'bg-muted text-foreground' : 'text-muted-foreground')
        }
      >
        <MessageCircleMore size={20} />
      </button>
      {createPortal(
        open ? (
          <aside
            role="dialog"
            aria-label="Cliq Mini"
            className={
              'print:hidden fixed bottom-2 right-2 z-50 flex max-h-[calc(100dvh-1rem)] max-w-[calc(100vw-1rem)] flex-col overflow-hidden rounded-2xl border bg-card text-sm text-foreground shadow-2xl sm:bottom-4 sm:right-4 sm:max-h-[calc(100dvh-2rem)] ' +
              (large ? 'h-[780px] w-[600px]' : 'h-[560px] w-[344px]')
            }
          >
            <div className="flex items-center gap-1 border-b px-3 py-2">
              <span className="mr-1 rounded-lg bg-muted p-2">
                <MessageCircleMore size={16} />
              </span>
              <div className="flex-1">
                <strong>Cliq Mini</strong>
                <div className="flex items-center gap-1 text-xs text-muted-foreground">
                  <span
                    className={
                      'size-1.5 rounded-full ' +
                      (session && !error ? 'bg-emerald-500' : 'bg-muted-foreground')
                    }
                  />
                  {session ? 'Connected' : 'Not connected'}
                </div>
              </div>
              {session && (
                <>
                  <button
                    className={icon}
                    title="Refresh"
                    disabled={busy}
                    onClick={() => refresh((v) => v + 1)}
                  >
                    <RefreshCw size={15} className={busy ? 'animate-spin' : ''} />
                  </button>
                  <button
                    className={icon}
                    title="Forget Cliq session in this tab"
                    onClick={disconnect}
                  >
                    <Unplug size={15} />
                  </button>
                </>
              )}
              <button
                className={icon}
                title={large ? 'Restore' : 'Expand'}
                onClick={() => expand(!large)}
              >
                {large ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
              </button>
              <button className={icon} title="Close Cliq" onClick={() => show(false)}>
                <X size={17} />
              </button>
            </div>
            <div className="p-3 pb-1">
              <label className="flex items-center gap-2 rounded-lg border bg-muted/40 px-2 text-muted-foreground">
                <Search size={16} />
                <input
                  ref={field}
                  aria-label="Search Cliq"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                  placeholder="Search Cliq (Ctrl + Space)"
                  className="h-9 w-full bg-transparent text-xs outline-none"
                />
              </label>
              <div className="mb-2 mt-3 text-xs font-medium">
                {tabs.find((t) => t[0] === view)?.[1]}
              </div>
              {view === 'recent' && (
                <div className="flex gap-2">
                  {['Recent', 'Unread'].map((label, i) => (
                    <button
                      key={label}
                      aria-pressed={unread === !!i}
                      onClick={() => filter(!!i)}
                      className={
                        'flex-1 rounded-lg py-2 text-xs font-semibold ' +
                        (unread === !!i
                          ? 'bg-emerald-900/10 text-emerald-900 dark:bg-emerald-300/15 dark:text-emerald-200'
                          : 'hover:bg-muted')
                      }
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </div>
            {error && (
              <p role="alert" className="px-4 py-2 text-center text-xs text-destructive">
                {error}
              </p>
            )}
            <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-2">
              {!session ? (
                <div className="m-auto max-w-60 space-y-3 text-center">
                  <MessagesSquare className="mx-auto text-muted-foreground" size={30} />
                  <strong className="block">Cliq isn’t connected</strong>
                  <p className="text-xs text-muted-foreground">
                    Connect your Zoho account to see your conversations and channels.
                  </p>
                  <button
                    className="rounded-full bg-emerald-900 px-5 py-2 text-xs font-medium text-white hover:bg-emerald-800"
                    onClick={() => {
                      if (busy) {
                        cleanup.current();
                        wait(false);
                      } else void connect();
                    }}
                  >
                    {busy ? 'Cancel connection' : 'Connect Cliq'}
                  </button>
                </div>
              ) : items.length ? (
                items.map((i) => (
                  <button
                    key={i.id}
                    aria-expanded={detail === i.id}
                    className="flex items-start gap-3 rounded-xl p-2 text-left hover:bg-muted"
                    onClick={() => inspect(detail === i.id ? '' : i.id)}
                  >
                    <span className="grid size-9 shrink-0 place-items-center rounded-full bg-muted font-semibold">
                      {view === 'channel' || i.kind === 'channel' ? <Hash size={16} /> : i.name[0]}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1 font-medium">
                        <span className="truncate">{i.name}</span>
                        {i.pinned && <Pin size={12} />}
                      </span>
                      <span
                        className={
                          'block text-xs text-muted-foreground ' +
                          (detail === i.id ? 'break-words' : 'truncate')
                        }
                      >
                        {i.preview || i.kind?.replace(/_/g, ' ')}
                      </span>
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {i.time &&
                        new Date(i.time).toLocaleDateString(undefined, {
                          month: 'short',
                          day: 'numeric',
                        })}
                      {i.unread > 0 && (
                        <span className="ml-auto mt-1 block w-fit rounded-full bg-emerald-800 px-2 text-white">
                          {i.unread}
                        </span>
                      )}
                    </span>
                  </button>
                ))
              ) : (
                <p className="m-auto text-xs text-muted-foreground">
                  {busy
                    ? 'Loading Cliq…'
                    : error
                      ? ''
                      : query
                        ? 'No matches'
                        : unread
                          ? 'No unread chats'
                          : 'Nothing here yet'}
                </p>
              )}
            </div>
            {session && feed && (
              <a
                className="flex items-center justify-center gap-2 py-2 text-xs hover:underline"
                href={feed.base}
                target="_blank"
                rel="noreferrer"
              >
                Open Cliq to reply <ExternalLink size={13} />
              </a>
            )}
            <div className="grid grid-cols-4 border-t p-1">
              {tabs.map(([value, label, Icon]) => (
                <button
                  key={value}
                  aria-pressed={view === value}
                  onClick={() => {
                    if (view !== value) setFeed(undefined);
                    select(value);
                    search('');
                    filter(false);
                    inspect('');
                  }}
                  className={
                    'flex flex-col items-center gap-1 rounded-lg py-2 text-xs ' +
                    (view === value
                      ? 'bg-muted font-semibold'
                      : 'text-muted-foreground hover:bg-muted')
                  }
                >
                  <Icon size={16} />
                  {label}
                </button>
              ))}
            </div>
          </aside>
        ) : (
          <button
            title="Open Cliq"
            aria-label="Open Cliq"
            className="print:hidden fixed bottom-5 right-5 z-40 grid size-12 place-items-center rounded-full bg-emerald-900 text-white shadow-lg transition hover:bg-emerald-800 dark:bg-emerald-700"
            onClick={() => show(true)}
          >
            <MessagesSquare size={22} />
          </button>
        ),
        document.body,
      )}
    </>
  );
}
