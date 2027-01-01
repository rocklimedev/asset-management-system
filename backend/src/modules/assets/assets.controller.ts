import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Delete,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';

import { AssetPoolQueryDto } from './dto/asset-pool-query.dto';
import { AdjustInventoryDto } from './dto/adjust-inventory.dto';
import { AssetUnitsService } from './asset-units.service';
import { DisposeAssetDto } from './dto/dispose-asset.dto';
import { AssetsService } from './assets.service';
import { AssetMergeService } from './asset-merge.service';
import { MergeAssetDto } from './dto/merge-asset.dto';
import { CreateAssetDto } from './dto/create-asset.dto';
import { QuickCreateAssetDto } from './dto/quick-create-asset.dto';
import { UpdateAssetDto } from './dto/update-asset.dto';
import { AssignAssetDto } from './dto/assign-asset.dto';
import { ReturnAssetDto, TransferAssetDto } from './dto/transfer-asset.dto';

import { RequirePermissions } from '@/common/decorator/roles.decorator';
import { CurrentUser, AuthUser } from '@/common/decorator/current-user.decorator';

import { CdnUploadFile } from '../cdn/cdn.service';

@Controller('assets')
export class AssetsController {
  constructor(
    private readonly service: AssetsService,
    private readonly units: AssetUnitsService,
    private readonly merger: AssetMergeService,
  ) {}

  // ============================================================
  // GET ALL ASSETS
  // ============================================================

  @Get(':id/merge-preview/:sourceId')
  @RequirePermissions('assets:write')
  mergePreview(@Param('id', ParseUUIDPipe) id: string, @Param('sourceId', ParseUUIDPipe) sourceId: string) {
    return this.merger.preview(id, sourceId);
  }

  @Post(':id/merge')
  @RequirePermissions('assets:write')
  merge(@Param('id', ParseUUIDPipe) id: string, @Body() dto: MergeAssetDto, @CurrentUser() user: AuthUser) {
    return this.merger.merge(id, dto.sourceId, user);
  }

  @Post(':id/dispose')
  @RequirePermissions('assets:write')
  dispose(@Param('id', ParseUUIDPipe) id: string, @Body() dto: DisposeAssetDto, @CurrentUser() user: AuthUser) {
    return this.service.dispose(id, dto, user);
  }

  @Get()
  findAll(@Query() query: Record<string, string>) {
    return this.service.findAll({
      search: query.search,
      organisationId: query.organisationId,
      kind: query.kind,
      status: query.status,
      anyUnitStatus: query.anyUnitStatus,
      condition: query.condition,

      // UUIDs must remain strings
      categoryId: query.categoryId || undefined,
      locationId: query.locationId || undefined,

      assigned: query.assigned as any,
      sortBy: query.sortBy as any,
      sortDir: query.sortDir as any,

      // These are still numeric pagination values
      page: query.page ? Number(query.page) : undefined,
      pageSize: query.pageSize ? Number(query.pageSize) : undefined,
    });
  }

  // ============================================================
  // ASSET POOL — searchable, assignable-right-now inventory
  //
  // IMPORTANT:
  // This must be ABOVE `@Get(":id")` so "pool" is not treated
  // as an asset ID.
  // ============================================================
  @Get('pool')
  findPool(@Query() query: AssetPoolQueryDto) {
    return this.service.findPool({
      search: query.search,
      kind: query.kind,
      categoryId: query.categoryId,
      locationId: query.locationId,
      page: query.page,
      pageSize: query.pageSize,
    });
  }

  // ============================================================
  // EMPLOYEE EXIT — bulk release
  //
  // Prefer calling this from EmployeesService directly on exit,
  // or via the "employee.exited" event.
  //
  // This route exists for manual/admin use.
  // ============================================================

  @Post('release-for-employee/:employeeId')
  releaseForExitedEmployee(@Param('employeeId') employeeId: string, @CurrentUser() user: AuthUser) {
    return this.service.releaseAssetsForExitedEmployee(employeeId, user);
  }

  // ============================================================
  // GET SINGLE ASSET
  // ============================================================

  @Get(':id/units')
  findUnits(@Param('id', ParseUUIDPipe) id: string) {
    return this.units.findByAsset(id);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  // ============================================================
  // GET ASSET HISTORY
  // ============================================================

  @Get(':id/history')
  history(@Param('id') id: string) {
    return this.service.history(id);
  }

  // ============================================================
  // CREATE ASSET
  // ============================================================

  @Post()
  create(@Body() dto: CreateAssetDto, @CurrentUser() user: AuthUser) {
    return this.service.create(dto, user);
  }

  @Post('quick-create')
  @RequirePermissions('assets:write')
  quickCreate(@Body() dto: QuickCreateAssetDto, @CurrentUser() user: AuthUser) {
    return this.service.quickCreate(dto, user);
  }

  // ============================================================
  // UPDATE ASSET
  // ============================================================

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateAssetDto, @CurrentUser() user: AuthUser) {
    return this.service.update(id, dto, user);
  }

  // ============================================================
  // ASSIGN ASSET
  // ============================================================

  @Post(':id/assign')
  assign(@Param('id') id: string, @Body() dto: AssignAssetDto, @CurrentUser() user: AuthUser) {
    return this.service.assign(id, dto, user);
  }

  // ============================================================
  // TRANSFER ASSET
  // ============================================================

  @Post(':id/transfer')
  transfer(@Param('id') id: string, @Body() dto: TransferAssetDto, @CurrentUser() user: AuthUser) {
    return this.service.transfer(id, dto, user);
  }

  // ============================================================
  // RETURN ASSET
  // ============================================================

  @Post(':id/return')
  returnAsset(
    @Param('id') id: string,
    @Body() dto: ReturnAssetDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.returnAsset(id, user, dto.notes, dto.assignmentId, dto.assetUnitId);
  }

  // ============================================================
  // ASSET IMAGE (IN-HOUSE CDN)
  // ============================================================

  @Post(':id/image')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024, files: 1 } }))
  setImage(
    @Param('id') id: string,
    @UploadedFile() file: CdnUploadFile | undefined,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.setImage(id, file, user);
  }

  @Post(':id/image/remove')
  removeImage(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.service.removeImage(id, user);
  }

  // ============================================================
  // INVENTORY ADJUSTMENT
  // ============================================================

  @Post(':id/inventory/adjust')
  adjustInventory(
    @Param('id') id: string,
    @Body() dto: AdjustInventoryDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.adjustInventory(id, dto, user);
  }

  @Get(':id/inventory/history')
  inventoryHistory(@Param('id') id: string) {
    return this.service.inventoryHistory(id);
  }
  @Delete(':id')
  delete(@Param('id') id: string, @CurrentUser() actor: AuthUser) {
    return this.service.delete(id, actor);
  }
}
