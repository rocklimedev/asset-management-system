import {
  Body,
  Controller,
  Post,
  Header,
  BadRequestException,
  BadGatewayException,
} from '@nestjs/common';
import { Matches, IsString, MaxLength, IsIn } from 'class-validator';
import { SelfService } from '../../common/decorator/self-service.decorator';
import { CurrentUser, AuthUser } from '../../common/decorator/current-user.decorator';
import { requireOAuthConfig } from './zoho-oauth.config';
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

@Controller('cliq-mini')
@SelfService()
export class CliqMiniController {
  constructor(private readonly tokens: ZohoTokenService) {}

  @Post('start')
  @Header('Cache-Control', 'no-store')
  start(@Body() input: Start) {
    const config = requireOAuthConfig();
    this.tokens.crypto();
    const params = new URLSearchParams({
      client_id: config.clientId,
      redirect_uri: config.redirect,
      response_type: 'code',
      scope: 'ZohoCliq.Chats.READ',
      state: 'mini.' + input.state,
      access_type: 'online',
      code_challenge: input.challenge,
      code_challenge_method: 'S256',
    });
    return { url: config.accounts + '/oauth/v2/auth?' + params };
  }

  @Post('exchange')
  @Header('Cache-Control', 'no-store')
  async exchange(@CurrentUser() user: AuthUser, @Body() input: Exchange) {
    const config = requireOAuthConfig();
    const data = await this.tokens.tokenRequest('/oauth/v2/token', {
      client_id: config.clientId,
      client_secret: config.clientSecret,
      redirect_uri: config.redirect,
      grant_type: 'authorization_code',
      code: input.code,
      code_verifier: input.verifier,
    });
    if (!data.access_token || !(Number(data.expires_in) > 0)) throw new BadGatewayException();
    const expires = Date.now() + Number(data.expires_in) * 1000;
    return {
      session: this.tokens
        .crypto()
        .encrypt(JSON.stringify({ token: data.access_token, expires }), 'mini:' + user.id),
    };
  }

  @Post('feed')
  @Header('Cache-Control', 'no-store')
  async feed(@CurrentUser() user: AuthUser, @Body() input: Feed) {
    let grant;
    try {
      grant = JSON.parse(this.tokens.crypto().decrypt(input.session, 'mini:' + user.id));
      if (!(grant.expires > Date.now())) throw new Error();
    } catch {
      throw new BadRequestException('CLIQ_EXPIRED');
    }
    const query = new URLSearchParams({ limit: '100' });
    if (input.view === 'pinned') query.set('pinned', 'true');
    else if (input.view !== 'recent') query.set('type', input.view);
    const base = requireOAuthConfig().cliq;
    const response = await fetch(base + '/api/v3/chats?' + query, {
      headers: { Authorization: 'Bearer ' + grant.token },
      redirect: 'error',
      signal: AbortSignal.timeout(12000),
    });
    if (response.status === 401) throw new BadRequestException('CLIQ_EXPIRED');
    if (!response.ok) throw new BadGatewayException('Cliq could not load conversations.');
    const data = await response.json();
    if (!Array.isArray(data.chats)) throw new BadGatewayException();
    return {
      base,
      items: data.chats
        .filter((c: any) => !c.removed)
        .map((c: any) => ({
          id: String(c.chat_id),
          name: c.name || 'Conversation',
          kind: c.chat_type,
          preview: c.last_message_info?.content?.text?.slice(0, 500) || '',
          time: c.last_message_info?.time || c.last_modified_time,
          unread: Number(c.unread_count ?? c.unread_message_count ?? c.unread ?? 0),
          pinned: !!c.pinned,
        })),
    };
  }
}
