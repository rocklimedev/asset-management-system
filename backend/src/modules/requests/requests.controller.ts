import { Body, Controller, Get, Param, ParseUUIDPipe, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { AuthUser, CurrentUser } from '@/common/decorator/current-user.decorator';
import { RequirePermissions } from '@/common/decorator/roles.decorator';
import { SelfService } from '@/common/decorator/self-service.decorator';
import { CDN_MAX_FILE_SIZE, CdnUploadFile } from '../cdn/cdn.service';
import { CloseRequestDto, RaiseRequestDto } from './requests.dto';
import { RequestsService } from './requests.service';

const oneFile = { limits: { fileSize: CDN_MAX_FILE_SIZE, files: 1 } };

@Controller('requests')
export class RequestsController {
  constructor(private readonly s: RequestsService) {}

  /** Everything for the IT team; only their own for everyone else. */
  @Get() @SelfService()
  list(@CurrentUser() u: AuthUser) { return this.s.list(u); }
  @Get('open') @RequirePermissions('requests.manage')
  open() { return this.s.openCount(); }
  /** The equipment the signed-in person holds. */
  @Get('mine') @SelfService()
  mine(@CurrentUser() u: AuthUser) { return this.s.mine(u); }

  @Post() @SelfService() @UseInterceptors(FileInterceptor('file', oneFile))
  raise(@Body() dto: RaiseRequestDto, @UploadedFile() file: CdnUploadFile | undefined, @CurrentUser() u: AuthUser) { return this.s.raise(dto, file, u); }
  @Post(':id/close') @RequirePermissions('requests.manage') @UseInterceptors(FileInterceptor('file', oneFile))
  close(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CloseRequestDto, @UploadedFile() file: CdnUploadFile | undefined, @CurrentUser() u: AuthUser) { return this.s.close(id, dto, file, u); }
}
