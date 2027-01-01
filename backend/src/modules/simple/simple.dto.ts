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

/** Texts for the PC's specification sheet, made from the chosen parts. */
export class ComputerSpecsDto {
  @IsOptional() @IsString() @MaxLength(255) processor?: string | null;
  @IsOptional() @IsString() @MaxLength(100) ram?: string | null;
  @IsOptional() @IsString() @MaxLength(255) localStorage?: string | null;
  @IsOptional() @IsString() @MaxLength(255) graphicsCard?: string | null;
  @IsOptional() @IsString() @MaxLength(255) motherboard?: string | null;
  @IsOptional() @IsString() @MaxLength(255) powerSupply?: string | null;
  @IsOptional() @IsString() @MaxLength(255) monitor?: string | null;
  @IsOptional() @IsString() @MaxLength(255) operatingSystem?: string | null;
}
export class ComputerPartsDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(40) @IsUUID(undefined, { each: true }) unitIds!: string[];
  @IsOptional() @ValidateNested() @Type(() => ComputerSpecsDto) specs?: ComputerSpecsDto;
}
/** Changing a saved workstation may return its last item; building a PC still needs parts. */
export class WorkstationPartsDto {
  @IsArray() @ArrayMaxSize(40) @IsUUID(undefined, { each: true }) unitIds!: string[];
  @IsOptional() @ValidateNested() @Type(() => ComputerSpecsDto) specs?: ComputerSpecsDto;
}
/** A PC is the CPU unit only: cabinet, motherboard, processor and the rest of the inside. */
export class PcDetailsDto {
  @IsString() @MinLength(1) @MaxLength(255) name!: string;
  @IsOptional() @IsString() @MaxLength(255) serialNumber?: string | null;
  @IsOptional() @IsString() @MaxLength(5000) notes?: string | null;
  @IsOptional() @IsString() @MaxLength(255) operatingSystem?: string | null;
  @IsOptional() @IsUUID() organisationId?: string | null;
}
export class BuildPcDto extends PcDetailsDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(40) @IsUUID(undefined, { each: true }) unitIds!: string[];
  @IsOptional() @IsString() @MaxLength(100) tag?: string;
  @IsOptional() @ValidateNested() @Type(() => ComputerSpecsDto) specs?: ComputerSpecsDto;
}
/** One employee's desk: a PC with its monitor, keyboard, mouse and the rest. */
export class BuildWorkstationDto extends ComputerPartsDto {
  @IsUUID() employeeId!: string;
  @IsString() @MinLength(1) @MaxLength(255) name!: string;
  @IsOptional() @IsString() @MaxLength(5000) notes?: string;
}
