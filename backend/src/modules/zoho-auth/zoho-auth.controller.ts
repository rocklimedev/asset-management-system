import { BadRequestException, Controller, Get, Header, Post, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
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
  callback(@Query() query: OAuthCallbackDto, @Res() response?: Response) {
    if (/^mini\.[\w-]{43}$/.test(query.state)) {
      const localRedirect = /^https?:\/\/localhost(?:[:/]|$)/i.test(process.env.ZOHO_REDIRECT_URI?.trim() || '');
      const url = new URL('/cliq-mini-callback.html', process.env.APP_PUBLIC_URL?.trim() || (localRedirect ? 'http://localhost:5173' : 'https://itos.spsyndicate.net'));
      if (url.protocol !== 'https:' && !(url.protocol === 'http:' && url.hostname === 'localhost'))
        throw new BadRequestException('Invalid app URL.');
      url.hash = new URLSearchParams({ state: query.state.slice(5), code: query.error ? '' : query.code || '' }).toString();
      if (!response) throw new BadRequestException('Missing OAuth response.');
      response.redirect(303, url.href);
      return;
    }
    const result = this.auth.callback(query.state, query.code, query.error);
    return response ? Promise.resolve(result).then(data => response.json(data)) : result;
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
