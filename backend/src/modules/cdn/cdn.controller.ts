import { CurrentUser, AuthUser } from '@/common/decorator/current-user.decorator';
import type { Response } from 'express';
import {
  Body,
  Get,
  Query,
  Res,
  Controller,
  Delete,
  Param,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CdnService, CdnUploadFile, CDN_MAX_FILE_SIZE } from './cdn.service';
import { CdnUploadDto, CdnDeleteDto } from './cdn-upload.dto';
import { RequirePermissions } from '@/common/decorator/roles.decorator';

@Controller('cdn')
export class CdnController {
  constructor(private readonly cdn: CdnService) {}

  @Post('upload')
  @RequirePermissions('assets:write')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: CDN_MAX_FILE_SIZE, files: 1 } }))
  upload(
    @CurrentUser() user: AuthUser,
    @UploadedFile() file: CdnUploadFile | undefined,
    @Body() dto: CdnUploadDto,
  ) {
    return this.cdn.upload(file, { ...dto, ownerId: user.id });
  }

  @Get('private')
  @RequirePermissions('assets:write')
  async download(@Query() dto: CdnDeleteDto, @CurrentUser() user: AuthUser, @Res() res: Response) {
    this.cdn.assertOwner(dto.key, user.id);
    const data = await this.cdn.readPrivate(dto.key);
    res.set({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
    res.attachment(dto.key.split('/').pop()).send(data);
  }

  @Delete('files')
  @RequirePermissions('assets:write')
  async deleteFile(@Body() dto: CdnDeleteDto, @CurrentUser() user: AuthUser) {
    this.cdn.assertOwner(dto.key, user.id);
    await this.cdn.deleteFile(dto.key);
    return { message: 'File deleted.' };
  }

  @Post('assets/image')
  @RequirePermissions('assets:write')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024, files: 1 } }))
  uploadAssetImage(@CurrentUser() user: AuthUser, @UploadedFile() file: CdnUploadFile | undefined) {
    return this.cdn.upload(file, { resourceType: 'assets', purpose: 'image', ownerId: user.id });
  }

  @Delete('assets/image/:key')
  @RequirePermissions('assets:write')
  async deleteAssetImage(@Param('key') key: string, @CurrentUser() user: AuthUser) {
    this.cdn.assertOwner(key, user.id);
    await this.cdn.deleteFile(key);
    return { message: 'Image deleted.' };
  }
}
