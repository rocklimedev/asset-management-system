import { BACKEND } from '../../lib/api';

export const CLIQ_MAX_FILES = 5;
export const CLIQ_MAX_FILE_SIZE = 10 * 1024 * 1024;

export type CliqChat = {
  id: string;
  name: string;
  kind: string;
  preview: string;
  time: number;
  unread: number;
  pinned: boolean;
};
export type CliqFile = { id: string; name: string; size: number };
export type CliqMessage = {
  id: string;
  time: number;
  sender: string;
  mine: boolean;
  type: string;
  text: string;
  files: CliqFile[];
  replyTo?: string;
};
export type CliqHistory = { messages: CliqMessage[]; nextBefore: number | null };
export type CliqFeed = { items: CliqChat[]; base: string };

async function response(path: string, body: object | FormData, signal?: AbortSignal) {
  const multipart = body instanceof FormData;
  const res = await fetch(BACKEND + '/cliq-mini/' + path, {
    method: 'POST',
    signal,
    headers: {
      ...(multipart ? {} : { 'Content-Type': 'application/json' }),
      Authorization: 'Bearer ' + localStorage.getItem('accessToken'),
    },
    body: multipart ? body : JSON.stringify(body),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => undefined);
    const message = data?.message;
    throw new Error(
      Array.isArray(message)
        ? message.join(' ')
        : typeof message === 'string'
          ? message
          : `Cliq request failed (${res.status}).`,
    );
  }
  return res;
}

export async function cliqRequest<T>(
  path: string,
  body: object | FormData,
  signal?: AbortSignal,
): Promise<T> {
  const res = await response(path, body, signal);
  const data = await res.json().catch(() => undefined);
  if (!data) throw new Error('The Cliq server returned an invalid response.');
  return data as T;
}

export const cliqSessionExpired = (error: unknown) =>
  error instanceof Error && ['CLIQ_EXPIRED', 'CLIQ_RECONNECT_REQUIRED'].includes(error.message);

export function mergeCliqMessages(previous: CliqMessage[], incoming: CliqMessage[]) {
  const byId = new Map(previous.map((message) => [message.id, message]));
  for (const message of incoming) byId.set(message.id, message);
  return [...byId.values()].sort((a, b) => a.time - b.time || a.id.localeCompare(b.id));
}

export async function sendCliqMessage(
  session: string,
  chatId: string,
  text: string,
  files: File[],
  replyTo?: string,
) {
  if (files.length) {
    const form = new FormData();
    form.set('session', session);
    form.set('chatId', chatId);
    if (text.trim()) form.set('text', text.trim());
    if (replyTo) form.set('replyTo', replyTo);
    for (const file of files) form.append('files', file);
    return cliqRequest<{ sent: boolean }>('attachments', form);
  }
  return cliqRequest<{ sent: boolean }>('send', {
    session,
    chatId,
    text: text.trim(),
    ...(replyTo ? { replyTo } : {}),
  });
}

export async function downloadCliqFile(
  session: string,
  chatId: string,
  messageId: string,
  file: CliqFile,
) {
  const res = await response('download', {
    session,
    chatId,
    messageId,
    fileId: file.id,
    name: file.name,
  });
  const url = URL.createObjectURL(await res.blob());
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = file.name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
