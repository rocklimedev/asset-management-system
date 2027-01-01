import { IsOptional, IsString, IsUUID } from 'class-validator';

export class TransferAssetDto {
  @IsOptional()
  @IsUUID('4')
  assignmentId?: string;

  @IsOptional()
  @IsUUID('4')
  assetUnitId?: string;

  @IsOptional()
  @IsUUID('4')
  fromSystemId?: string;

  @IsOptional()
  @IsUUID('4')
  toSystemId?: string;

  @IsUUID('4')
  toEmployeeId!: string;

  @IsOptional()
  @IsString()
  reason?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class ReturnAssetDto {
  @IsOptional()
  @IsUUID('4')
  assignmentId?: string;

  @IsOptional()
  @IsUUID('4')
  assetUnitId?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}
