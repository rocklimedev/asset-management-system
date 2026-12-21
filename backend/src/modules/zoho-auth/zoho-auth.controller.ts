import { Controller, Get, Header, Post, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { zohoConfig } from './zoho-oauth.config';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { CurrentUser, AuthUser } from '../../common/decorator/current-user.decorator';
import { RequirePermissions } from '../../common/decorator/roles.decorator';
import { Public } from '../../common/decorator/public.decorator';
import { ZohoAuthService } from './zoho-auth.service';

export class OAuthCallbackDto {
  @IsString() @MaxLength(256) state!: string;
  @IsOptional() @IsString() @MaxLength(4096) code?: string;
  @IsOptional() @IsString() @MaxLength(256) error?: string;
  @IsOptional() @IsString() @MaxLength(256) location?: string;
  @IsOptional() @IsString() @MaxLength(256) 'accounts-server'?: string;
}
@Controller('integrations/zoho')
@RequirePermissions('integrations:read')
export class ZohoAuthController {
  constructor(private readonly auth: ZohoAuthService) {}
  @Get('auth/url')
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('integrations:manage')
  url(@CurrentUser() actor: AuthUser) {
    return this.auth.authorize(actor.id);
  }
  @Post('reconnect')
  @RequirePermissions('integrations:manage')
  reconnect(@CurrentUser() actor: AuthUser) {
    return this.auth.authorize(actor.id);
  }
  @Get('auth/callback')
  @Public()
  @Header('Cache-Control', 'no-store')
  @Header('Referrer-Policy', 'no-referrer')
  callback(@Query() query: OAuthCallbackDto, @Res({ passthrough: true }) response: Response) {
    if (/^mini\.[\w-]{43}$/.test(query.state)) {
      const local = new URL(zohoConfig().redirect).hostname === 'localhost';
      const target = new URL(
        '/cliq-callback.html',
        local ? 'http://localhost:5173' : 'https://itos.spsyndicate.net',
      );
      target.hash = new URLSearchParams({
        state: query.state.slice(5),
        code: query.error ? '' : query.code || '',
      }).toString();
      response.status(302).location(target.href);
      return;
    }
    // Integration states are base64url and never contain a dot.
    const login = /^login\.([A-Za-z0-9_-]{43})$/.exec(query.state);
    if (login) {
      const local = new URL(zohoConfig().redirect).hostname === 'localhost';
      const target = new URL(
        local ? 'http://localhost:5173/login' : 'https://itos.spsyndicate.net/login',
      );
      target.searchParams.set('state', login[1]);
      if (query.code && !query.error) target.searchParams.set('code', query.code);
      else target.searchParams.set('error', 'access_denied');
      response.status(302).location(target.href);
      return;
    }
    return this.auth.callback(query.state, query.code, query.error);
  }
  @Get('status')
  @Header('Cache-Control', 'no-store')
  status() {
    return this.auth.status();
  }
  @Post('disconnect')
  @RequirePermissions('integrations:manage')
  disconnect(@CurrentUser() actor: AuthUser) {
    return this.auth.disconnect(actor.id);
  }
}
