import {
  Body,
  Controller,
  Post,
  Header,
  BadRequestException,
  BadGatewayException,
  ForbiddenException,
  HttpException,
  UseInterceptors,
  UploadedFiles,
  StreamableFile,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { Matches, IsString, MaxLength, IsIn, IsOptional, IsInt, Min } from 'class-validator';
import { Readable } from 'node:stream';
import { SelfService } from '../../common/decorator/self-service.decorator';
import { CurrentUser, AuthUser } from '../../common/decorator/current-user.decorator';
import { requireOAuthClientConfig } from './zoho-oauth.config';
import { ZohoTokenService } from './zoho-token.service';

class Start {
  @Matches(/^[\w-]{43}$/) state!: string;
  @Matches(/^[\w-]{43}$/) challenge!: string;
}
class Exchange {
  @IsString() @MaxLength(4096) code!: string;
  @Matches(/^[\w-]{43}$/) verifier!: string;
}
class Feed {
  @IsString() @MaxLength(8192) session!: string;
  @IsIn(['recent', 'channel', 'dm', 'pinned']) view!: string;
}
const CHAT_ID = /^[A-Za-z0-9_-]{1,100}$/;
const MESSAGE_ID = /^[A-Za-z0-9_%_-]{1,255}$/;
const FILE_ID = /^[A-Za-z0-9_-]{1,512}$/;
const PAGE_SIZE = 50;
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const MAX_FILES = 5;

class Chat {
  @IsString() @MaxLength(8192) session!: string;
  @Matches(CHAT_ID) chatId!: string;
}
class History extends Chat {
  @IsOptional() @IsInt() @Min(1) before?: number;
}
class Send extends Chat {
  @IsString() @MaxLength(5000) text!: string;
  @IsOptional() @Matches(MESSAGE_ID) replyTo?: string;
}
class Upload extends Chat {
  @IsOptional() @IsString() @MaxLength(4000) text?: string;
  @IsOptional() @Matches(MESSAGE_ID) replyTo?: string;
}
class Download {
  @IsString() @MaxLength(8192) session!: string;
  @Matches(CHAT_ID) chatId!: string;
  @Matches(MESSAGE_ID) messageId!: string;
  @Matches(FILE_ID) fileId!: string;
  @IsString() @MaxLength(255) name!: string;
}
type Grant = { token: string; expires: number; zuid: string; dc: string };
const asId = (value: unknown) => typeof value === 'string' || typeof value === 'number' ? String(value) : '';
const asText = (value: unknown, max = 10000) => typeof value === 'string' ? value.slice(0, max) : '';
const timeMs = (value: unknown) => {
  const n = typeof value === 'number' || (typeof value === 'string' && /^\d+$/.test(value))
    ? Number(value) : typeof value === 'string' ? Date.parse(value) : NaN;
  return Number.isFinite(n) && n > 0 && n <= 8640000000000000 ? n : 0;
};

@Controller('cliq-mini')
@SelfService()
export class CliqMiniController {
  constructor(private readonly tokens: ZohoTokenService) {}

  @Post('start')
  @Header('Cache-Control', 'no-store')
  start(@Body() input: Start) {
    const config = requireOAuthClientConfig();
    this.tokens.crypto();
    const params = new URLSearchParams({
      client_id: config.clientId,
      redirect_uri: config.redirect,
      response_type: 'code',
      scope: config.miniScopes.join(','),
      state: 'mini.' + input.state,
      access_type: 'online',
      prompt: 'consent',
      code_challenge: input.challenge,
      code_challenge_method: 'S256',
    });
    return { url: config.accounts + '/oauth/v2/auth?' + params };
  }

  @Post('exchange')
  @Header('Cache-Control', 'no-store')
  async exchange(@CurrentUser() user: AuthUser, @Body() input: Exchange) {
    const config = requireOAuthClientConfig();
    const data = await this.tokens.tokenRequest('/oauth/v2/token', {
      client_id: config.clientId,
      client_secret: config.clientSecret,
      redirect_uri: config.redirect,
      grant_type: 'authorization_code',
      code: input.code,
      code_verifier: input.verifier,
    });
    if (typeof data.access_token !== 'string' || !data.access_token || !Number.isFinite(Number(data.expires_in)) || !(Number(data.expires_in) > 0)) throw new BadGatewayException();
    // Resolve the actual consenting account, not the ITOS user or the organization token.
    const profile = await this.remote(config.accounts + '/oauth/user/info', data.access_token, {}, 'Zoho account profile');
    const identity = await this.json(profile);
    const zuid = asId(identity.ZUID);
    if (!/^\d+$/.test(zuid)) throw new BadGatewayException('Could not identify your Zoho account. Reconnect Cliq.');
    const expires = Date.now() + Number(data.expires_in) * 1000;
    return {
      session: this.tokens
        .crypto()
        .encrypt(JSON.stringify({ token: data.access_token, expires, zuid, dc: config.dc }), 'mini:' + user.id),
    };
  }

  private grant(user: AuthUser, session: string): Grant {
    let grant: Grant;
    try {
      grant = JSON.parse(this.tokens.crypto().decrypt(session, 'mini:' + user.id));
      if (typeof grant.token !== 'string' || !grant.token || !(grant.expires > Date.now())) throw new Error();
    } catch {
      throw new BadRequestException('CLIQ_EXPIRED');
    }
    if (!/^\d+$/.test(grant.zuid || '') || grant.dc !== requireOAuthClientConfig().dc)
      throw new BadRequestException('CLIQ_RECONNECT_REQUIRED');
    return grant;
  }

  private async remote(url: string, token: string, init: RequestInit, operation: string, timeout = 12000) {
    let response: Response;
    try {
      response = await fetch(url, {
      ...init,
      headers: { ...init.headers, Authorization: 'Bearer ' + token },
      redirect: 'error',
      signal: AbortSignal.timeout(timeout),
      });
    } catch {
      throw new BadGatewayException(`${operation} could not be confirmed. ${init.method === 'POST' ? 'Check the conversation before retrying.' : 'Try again.'}`);
    }
    if (response.status === 401) throw new BadRequestException('CLIQ_EXPIRED');
    if (response.status === 403) throw new ForbiddenException('Cliq denied access. Reconnect to grant the new scopes, or check your chat permissions.');
    if (response.status === 429) throw new HttpException('Cliq rate limit reached. Wait before trying again.', 429);
    if (response.status === 404) throw new BadRequestException('This Cliq conversation or file is no longer available.');
    if (!response.ok) throw new BadGatewayException(`${operation} could not be confirmed. ${init.method === 'POST' ? 'Check the conversation before retrying.' : 'Try again.'}`);
    return response;
  }

  private async json(response: Response) {
    const data = await response.json().catch(() => null);
    if (!data || typeof data !== 'object' || data.error || (data.code && !data.data && !data.chats))
      throw new BadGatewayException('Cliq returned an unexpected response.');
    return data;
  }

  @Post('feed')
  @Header('Cache-Control', 'no-store')
  async feed(@CurrentUser() user: AuthUser, @Body() input: Feed) {
    const grant = this.grant(user, input.session);
    const base = requireOAuthClientConfig().cliq;
    const query = new URLSearchParams({ limit: '100' });
    if (input.view === 'pinned') query.set('pinned', 'true');
    const chats = async () => {
      const data = await this.json(await this.remote(base + '/api/v3/chats?' + query, grant.token, {}, 'Load conversations'));
      if (!Array.isArray(data.chats ?? data.data)) throw new BadGatewayException('Cliq did not return conversations.');
      return (data.chats ?? data.data).filter((c: any) => !c.removed && (input.view !== 'dm' || ['direct_message', 'dm', 'direct'].includes(c.chat_type)));
    };
    const channels = async () => {
      const data = await this.json(await this.remote(base + '/api/v3/channels?limit=100&joined=true', grant.token, {}, 'Load channels'));
      if (!Array.isArray(data.data ?? data.channels)) throw new BadGatewayException('Cliq did not return channels.');
      return (data.data ?? data.channels).filter((c: any) => c.user_membership?.joined !== false && !c.removed && (input.view !== 'pinned' || c.user_membership?.pinned || c.pinned))
        .map((c: any) => ({ ...c, chat_type: 'channel', pinned: c.user_membership?.pinned ?? c.pinned }));
    };
    const groups = await Promise.all([input.view !== 'channel' ? chats() : [], input.view !== 'dm' ? channels() : []]);
    const items = new Map<string, any>();
    for (const c of groups.flat()) {
      const id = asId(c.chat_id);
      if (!CHAT_ID.test(id)) continue;
      const old = items.get(id);
      items.set(id, {
        id,
        name: asText(c.name || c.display_name, 255) || 'Conversation',
        kind: c.chat_type,
        preview: asText(c.last_message_info?.content?.text || c.last_message_info?.content?.comment, 500) || old?.preview || '',
        time: Math.max(timeMs(c.last_message_info?.time || c.last_modified_time), old?.time || 0),
        unread: Number(c.unread_count ?? c.unread_message_count ?? c.unread ?? old?.unread ?? 0),
        pinned: !!(c.pinned || old?.pinned),
      });
    }
    return {
      base,
      items: [...items.values()],
    };
  }

  @Post('history')
  @Header('Cache-Control', 'no-store')
  async history(@CurrentUser() user: AuthUser, @Body() input: History) {
    const grant = this.grant(user, input.session);
    const base = requireOAuthClientConfig().cliq;
    const query = new URLSearchParams({ limit: String(PAGE_SIZE) });
    if (input.before) query.set('totime', String(input.before));
    const url = `${base}/api/v2/chats/${encodeURIComponent(input.chatId)}/messages?${query}`;
    const data = await this.json(await this.remote(url, grant.token, {}, 'Load messages'));
    if (!Array.isArray(data.data)) throw new BadGatewayException('Cliq did not return messages.');
    const messages = data.data.flatMap((m: any) => {
      const id = asId(m.id ?? m.message_id), time = timeMs(m.time);
      if (!MESSAGE_ID.test(id) || !time) return [];
      const senderId = asId(m.sender?.id ?? m.sender?.zuid ?? m.sender);
      const content = m.content || {};
      const files = [content.file, ...(Array.isArray(content.files) ? content.files : [])].filter(Boolean)
        .map((file: any) => ({ id: asId(file.id), name: asText(file.name, 255) || 'Attachment', size: Number(file.dimensions?.size ?? file.size) || 0 }))
        .filter((f) => FILE_ID.test(f.id));
      const reply = content.reply_to ?? m.reply_to ?? content.reply_message ?? m.reply_message;
      const replyId = asId(reply?.id ?? reply?.message_id ?? reply);
      return [{ id, time, sender: asText(m.sender?.name, 255) || (senderId === grant.zuid ? 'You' : 'Cliq'),
        mine: senderId === grant.zuid, type: asText(m.type, 40), text: asText(content.text ?? content.comment ?? m.text), files,
        ...(MESSAGE_ID.test(replyId) ? { replyTo: replyId } : {}),
      }];
    }).sort((a: any, b: any) => a.time - b.time);
    return { messages, nextBefore: data.data.length >= PAGE_SIZE && messages.length && messages[0].time > 1 ? messages[0].time - 1 : null };
  }

  @Post('send')
  @Header('Cache-Control', 'no-store')
  async send(@CurrentUser() user: AuthUser, @Body() input: Send) {
    const grant = this.grant(user, input.session);
    const text = input.text.trim();
    if (!text) throw new BadRequestException('Enter a message.');
    const url = `${requireOAuthClientConfig().cliq}/api/v3/chats/${encodeURIComponent(input.chatId)}/messages`;
    const body = { text, ...(input.replyTo ? { reply_to: input.replyTo } : {}), sync_message: true, mark_as_read: true };
    const response = await this.remote(url, grant.token, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }, 'Send message');
    try {
      const raw = await response.text();
      if (raw.trim()) {
        const data = JSON.parse(raw);
        if (!data || data.error || data.status === 'error' || data.code) throw new Error();
      }
    } catch {
      throw new BadGatewayException('Message delivery could not be confirmed. Check the chat before retrying.');
    }
    return { sent: true };
  }

  @Post('attachments')
  @Header('Cache-Control', 'no-store')
  @UseInterceptors(FilesInterceptor('files', MAX_FILES, { limits: { fileSize: MAX_FILE_SIZE, files: MAX_FILES, fields: 4, fieldSize: 10000, parts: MAX_FILES + 5 } }))
  async attach(@CurrentUser() user: AuthUser, @Body() input: Upload, @UploadedFiles() files: Express.Multer.File[]) {
    const grant = this.grant(user, input.session);
    if (!files?.length || files.length > MAX_FILES) throw new BadRequestException('Select 1–5 attachments.');
    const form = new FormData();
    form.set('chat_ids', input.chatId);
    for (const file of files) {
      if (!file.size || file.size > MAX_FILE_SIZE || file.originalname.length > 104) throw new BadRequestException('Files must be non-empty, at most 10 MB each and have names of at most 104 characters.');
      form.append('files', new Blob([new Uint8Array(file.buffer)], { type: file.mimetype || 'application/octet-stream' }), file.originalname);
    }
    if (input.text?.trim()) form.set('comments', JSON.stringify(files.map((_, index) => index === 0 ? input.text!.trim() : '')));
    if (input.replyTo) form.set('reply_to', input.replyTo);
    const response = await this.remote(`${requireOAuthClientConfig().cliq}/api/v3/attachments`, grant.token, { method: 'POST', body: form }, 'Upload attachments', 90000);
    if (response.status !== 204) {
      const data = await response.json().catch(() => null);
      if (!data || data.error || data.status === 'error' || data.code) throw new BadGatewayException('Attachment delivery could not be confirmed. Check the chat before retrying.');
    }
    return { sent: true };
  }

  @Post('download')
  @Header('Cache-Control', 'no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async download(@CurrentUser() user: AuthUser, @Body() input: Download) {
    const grant = this.grant(user, input.session);
    const base = requireOAuthClientConfig().cliq;
    // The v2 message file ID is directly usable by the Files API. Verify that the file is in this
    // conversation before forwarding it; do not accept any external URL from the browser.
    const msg = await this.json(await this.remote(`${base}/api/v2/chats/${encodeURIComponent(input.chatId)}/messages/${encodeURIComponent(input.messageId)}`, grant.token, {}, 'Read attachment message'));
    const content = msg.data?.content ?? msg.content;
    const files = [content?.file, ...(Array.isArray(content?.files) ? content.files : [])].filter(Boolean);
    const file = files.find((f: any) => asId(f.id) === input.fileId);
    if (!file) throw new BadRequestException('This attachment was not found in the message.');
    let response = await this.remote(`${base}/api/v2/files/${encodeURIComponent(input.fileId)}`, grant.token, {}, 'Download attachment', 90000);
    // Some v2 responses return no binary body. Find the corresponding v3 attachment by message ID.
    if (!response.body || response.status === 204) {
      const query = new URLSearchParams({ chat_ids: input.chatId, search: asText(file.name, 255), limit: '50' });
      const matches = await this.json(await this.remote(`${base}/api/v3/attachments?${query}`, grant.token, {}, 'Find attachment'));
      const match = Array.isArray(matches.data) && matches.data.find((a: any) => asId(a.message_id) === input.messageId && a.name === file.name && a.chat?.id === input.chatId);
      if (!match || !FILE_ID.test(asId(match.attachment_id))) throw new BadRequestException('Download is unavailable here. Open the conversation in Cliq.');
      response = await this.remote(`${base}/api/v3/attachments/${encodeURIComponent(match.attachment_id)}/file`, grant.token, {}, 'Download attachment', 90000);
    }
    if (!response.body || response.status === 204) throw new BadRequestException('Download is unavailable here. Open the conversation in Cliq.');
    const name = asText(file.name, 104).replace(/[\x00-\x1f\x7f\\/]/g, '_') || 'attachment';
    return new StreamableFile(Readable.fromWeb(response.body as any), {
      type: 'application/octet-stream',
      disposition: `attachment; filename*=UTF-8''${encodeURIComponent(name)}`,
    });
  }
}
