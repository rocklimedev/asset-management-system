import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Put, UploadedFile, UploadedFiles, UseInterceptors } from '@nestjs/common';
import { FileFieldsInterceptor, FileInterceptor } from '@nestjs/platform-express';
import { AuthUser, CurrentUser } from '@/common/decorator/current-user.decorator';
import { RequirePermissions } from '@/common/decorator/roles.decorator';
import { CDN_MAX_FILE_SIZE, CdnUploadFile } from '../cdn/cdn.service';
import { BuildPcDto, BuildWorkstationDto, ComputerPartsDto, WorkstationPartsDto, PcDetailsDto, CreateAppDto, CreateItemDto, GiveAppDto, GiveDto, MoveDto, ReceiptDto, RenewDto, TakeBackDto, UnitStatusDto, UpdateItemDto } from './simple.dto';
import { SimpleService } from './simple.service';

const oneFile = { limits: { fileSize: CDN_MAX_FILE_SIZE, files: 1 } };

@Controller('simple')
export class SimpleController {
  constructor(private readonly s: SimpleService) {}

  @Get('meta') meta() { return this.s.meta(); }
  @Get('overview') overview() { return this.s.overview(); }
  @Get('items') items() { return this.s.items(); }
  @Get('pending-bills') pendingBills() { return this.s.pendingBills(); }
  @Get('items/:id') item(@Param('id', ParseUUIDPipe) id: string) { return this.s.item(id); }
  @Get('pieces') pieces() { return this.s.pieces(); }
  @Get('people') people() { return this.s.people(); }
  @Get('people/:id') person(@Param('id', ParseUUIDPipe) id: string) { return this.s.person(id); }
  @Get('people/:id/form') currentForm(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.s.currentForm(id, u); }
  @Get('forms/:id') form(@Param('id', ParseUUIDPipe) id: string) { return this.s.form(id); }
  @Get('fix') fix() { return this.s.fix(); }
  @Get('apps') apps() { return this.s.apps(); }
  @Get('apps/:id') app(@Param('id', ParseUUIDPipe) id: string) { return this.s.app(id); }

  @Post('give') @RequirePermissions('assets:write')
  give(@Body() dto: GiveDto, @CurrentUser() u: AuthUser) { return this.s.give(dto, u); }
  @Post('take-back') @RequirePermissions('assets:write')
  takeBack(@Body() dto: TakeBackDto, @CurrentUser() u: AuthUser) { return this.s.takeBack(dto.unitIds, u); }
  @Post('units/:id/move') @RequirePermissions('assets:write')
  move(@Param('id', ParseUUIDPipe) id: string, @Body() dto: MoveDto, @CurrentUser() u: AuthUser) { return this.s.move(id, dto.employeeId, u); }
  @Post('units/:id/status') @RequirePermissions('assets:write')
  status(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UnitStatusDto, @CurrentUser() u: AuthUser) { return this.s.setStatus(id, dto, u); }
  @Post('units/:id/photo') @RequirePermissions('assets:write') @UseInterceptors(FileInterceptor('file', oneFile))
  unitPhoto(@Param('id', ParseUUIDPipe) id: string, @UploadedFile() file: CdnUploadFile | undefined, @CurrentUser() u: AuthUser) { return this.s.addUnitPhoto(id, file, u); }

  @Get('pcs') pcs() { return this.s.pcs(); }
  /** Builds a PC from parts in stock. It becomes an item with its own barcode. */
  @Post('pcs') @RequirePermissions('assets:write')
  buildPc(@Body() dto: BuildPcDto, @CurrentUser() u: AuthUser) { return this.s.buildPc(dto, u); }
  @Patch('pcs/:id') @RequirePermissions('assets:write')
  updatePc(@Param('id', ParseUUIDPipe) id: string, @Body() dto: PcDetailsDto, @CurrentUser() u: AuthUser) { return this.s.updatePc(id, dto, u); }
  @Put('pcs/:id/parts') @RequirePermissions('assets:write')
  pcParts(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ComputerPartsDto, @CurrentUser() u: AuthUser) { return this.s.changePcParts(id, dto, u); }
  @Post('pcs/:id/take-apart') @RequirePermissions('assets:write')
  takeApart(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.s.takeApart(id, u); }
  /** Sets up one employee's workstation from items in stock. */
  @Post('workstations') @RequirePermissions('assets:write')
  buildWorkstation(@Body() dto: BuildWorkstationDto, @CurrentUser() u: AuthUser) { return this.s.buildWorkstation(dto, u); }
  @Put('workstations/:id/parts') @RequirePermissions('assets:write')
  workstationParts(@Param('id', ParseUUIDPipe) id: string, @Body() dto: WorkstationPartsDto, @CurrentUser() u: AuthUser) { return this.s.changeWorkstationParts(id, dto, u); }

  @Post('items') @RequirePermissions('assets:write')
  createItem(@Body() dto: CreateItemDto, @CurrentUser() u: AuthUser) { return this.s.createItem(dto, u); }
  @Patch('items/:id') @RequirePermissions('assets:write')
  updateItem(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateItemDto, @CurrentUser() u: AuthUser) { return this.s.updateItem(id, dto, u); }
  @Delete('items/:id/photos/:photoId') @RequirePermissions('assets:write')
  removePhoto(@Param('id', ParseUUIDPipe) id: string, @Param('photoId') photoId: string, @CurrentUser() u: AuthUser) { return this.s.removePhoto(id, photoId, u); }

  @Post('items/:id/receipts') @RequirePermissions('assets:write')
  @UseInterceptors(FileFieldsInterceptor([{ name: 'photo', maxCount: 1 }, { name: 'bill', maxCount: 1 }], { limits: { fileSize: CDN_MAX_FILE_SIZE } }))
  addReceipt(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ReceiptDto, @UploadedFiles() files: { photo?: CdnUploadFile[]; bill?: CdnUploadFile[] } | undefined, @CurrentUser() u: AuthUser) {
    return this.s.addReceipt(id, dto, { photo: files?.photo?.[0], bill: files?.bill?.[0] }, u);
  }
  @Post('receipts/:id/photo') @RequirePermissions('assets:write') @UseInterceptors(FileInterceptor('file', oneFile))
  receiptPhoto(@Param('id', ParseUUIDPipe) id: string, @UploadedFile() file: CdnUploadFile | undefined, @CurrentUser() u: AuthUser) { return this.s.addReceiptFile(id, 'photo', file, u); }
  @Post('receipts/:id/bill') @RequirePermissions('assets:write') @UseInterceptors(FileInterceptor('file', oneFile))
  receiptBill(@Param('id', ParseUUIDPipe) id: string, @UploadedFile() file: CdnUploadFile | undefined, @CurrentUser() u: AuthUser) { return this.s.addReceiptFile(id, 'bill', file, u); }

  @Post('apps') @RequirePermissions('assets:write')
  createApp(@Body() dto: CreateAppDto, @CurrentUser() u: AuthUser) { return this.s.createApp(dto, u); }
  @Post('apps/:id/renew') @RequirePermissions('assets:write')
  renew(@Param('id', ParseUUIDPipe) id: string, @Body() dto: RenewDto, @CurrentUser() u: AuthUser) { return this.s.renewApp(id, dto.endsOn, dto.cost, u); }
  @Post('apps/:id/give') @RequirePermissions('assets:write')
  giveApp(@Param('id', ParseUUIDPipe) id: string, @Body() dto: GiveAppDto, @CurrentUser() u: AuthUser) { return this.s.giveApp(id, dto.employeeId, u); }
}
