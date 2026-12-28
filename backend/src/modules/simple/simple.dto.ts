import { Type } from 'class-transformer';
import {
  ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsDateString, IsIn, IsInt, IsNumber, IsOptional,
  IsString, IsUUID, Max, MaxLength, Min, MinLength, ValidateNested,
} from 'class-validator';

export class GiveLineDto {
  @IsUUID() assetId!: string;
  @IsOptional() @IsUUID() unitId?: string;
  @IsOptional() @IsInt() @Min(1) @Max(50) count?: number;
}
export class GiveDto {
  @IsUUID() employeeId!: string;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(50) @ValidateNested({ each: true }) @Type(() => GiveLineDto)
  items!: GiveLineDto[];
}
export class TakeBackDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(200) @IsUUID(undefined, { each: true }) unitIds!: string[];
}
export class MoveDto { @IsUUID() employeeId!: string; }
export class UnitStatusDto {
  @IsIn(['AVAILABLE', 'DAMAGED', 'REPAIR', 'LOST', 'RETIRED', 'DISPOSED']) status!: string;
  @IsOptional() @IsString() @MaxLength(1000) note?: string;
}
export class CreateItemDto {
  @IsString() @MinLength(1) @MaxLength(150) name!: string;
  @IsUUID() categoryId!: string;
  @IsInt() @Min(1) @Max(500) quantity!: number;
  @IsOptional() @IsArray() @ArrayMaxSize(500) @IsString({ each: true }) @MaxLength(255, { each: true }) serials?: string[];
  @IsOptional() @IsNumber() @Min(0) price?: number;
  @IsOptional() @IsDateString() warrantyExpiry?: string;
  @IsOptional() @IsDateString() receivedOn?: string;
  @IsOptional() @IsInt() @Min(0) reorderLevel?: number;
  @IsOptional() @IsUUID() organisationId?: string;
  @IsOptional() @IsUUID() locationId?: string;
}
export class UpdateItemDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(150) name?: string;
  @IsOptional() @IsUUID() categoryId?: string;
  @IsOptional() @IsNumber() @Min(0) price?: number | null;
  @IsOptional() @IsDateString() warrantyExpiry?: string | null;
  @IsOptional() @IsInt() @Min(0) reorderLevel?: number | null;
}
/** Sent as multipart, so numbers arrive as text. */
export class ReceiptDto {
  @IsOptional() @IsUUID() receivedById?: string;
  @IsDateString() receivedOn!: string;
  @Type(() => Number) @IsInt() @Min(1) @Max(500) quantity!: number;
  /** "true" when these pieces are new stock and must be added to the item. */
  @IsOptional() @IsIn(['true', 'false']) addStock?: string;
}
export class CreateAppDto {
  @IsString() @MinLength(1) @MaxLength(150) name!: string;
  @IsOptional() @IsInt() @Min(1) @Max(100000) seats?: number;
  @IsOptional() @IsNumber() @Min(0) cost?: number;
  @IsOptional() @IsDateString() startsOn?: string;
  @IsOptional() @IsDateString() endsOn?: string;
}
export class RenewDto {
  @IsDateString() endsOn!: string;
  @IsOptional() @IsNumber() @Min(0) cost?: number;
}
export class GiveAppDto { @IsUUID() employeeId!: string; }
