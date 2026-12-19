import type { Response } from 'express';
import {
  Body,
  Delete,
  Res,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { IsIn, IsOptional, IsUUID } from 'class-validator';
import { RequirePermissions } from '@/common/decorator/roles.decorator';
import { CDN_MAX_FILE_SIZE, CdnUploadFile } from '../cdn/cdn.service';
import { RecordAttachmentsService } from './record-attachments.service';
class UploadAttachmentDto {
  @IsOptional() @IsUUID() replaceId?: string;
  @IsIn(['image', 'invoice']) purpose!: 'image' | 'invoice';
}
@Controller('record-attachments')
export class RecordAttachmentsController {
  constructor(private readonly service: RecordAttachmentsService) {}
  @Get(':resource/:id')
  list(@Param('resource') resource: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.list(resource, id);
  }
  @Post(':resource/:id')
  @RequirePermissions('assets:write')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: CDN_MAX_FILE_SIZE, files: 1 } }))
  upload(
    @Param('resource') resource: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UploadAttachmentDto,
    @UploadedFile() file?: CdnUploadFile,
  ) {
    return this.service.upload(resource, id, dto.purpose, file, dto.replaceId);
  }

  @Delete(':resource/:id/:attachmentId')
  @RequirePermissions('assets:write')
  remove(
    @Param('resource') resource: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('attachmentId', ParseUUIDPipe) attachmentId: string,
  ) {
    return this.service.remove(resource, id, attachmentId);
  }

  @Get(':resource/:id/:attachmentId/download')
  @RequirePermissions('assets:write')
  async download(
    @Param('resource') resource: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('attachmentId', ParseUUIDPipe) attachmentId: string,
    @Res() res: Response,
  ) {
    const data = await this.service.download(resource, id, attachmentId);
    res.set({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
    res.attachment().type('application/octet-stream').send(data);
  }
}
