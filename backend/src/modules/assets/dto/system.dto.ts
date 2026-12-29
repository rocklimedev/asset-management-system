import { Transform } from 'class-transformer';
import { IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { PartialType } from '@nestjs/mapped-types';

export class CreateSystemDto {
  @IsOptional() @IsString() @MaxLength(255)
  @Transform(({ value }) => typeof value === 'string' ? value.trim() || null : value)
  deviceId?: string | null;
  @IsOptional() @IsString() @MaxLength(255)
  @Transform(({ value }) => typeof value === 'string' ? value.trim() || null : value)
  serialNumber?: string | null;
  @IsOptional() @IsString() @MaxLength(5000)
  computerParts?: string | null;
  @IsOptional() @IsString() @MaxLength(5000)
  accessories?: string | null;

  @IsUUID()
  categoryId!: string;

  // ============================================================
  // SYSTEM TAG
  // ============================================================

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  systemTag!: string;

  // ============================================================
  // NAME
  // ============================================================

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name!: string;

  // ============================================================
  // NOTES
  // ============================================================

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  notes?: string | null;

  // ============================================================
  // ORGANISATION
  // ============================================================

  @IsOptional()
  @IsUUID()
  organisationId?: string | null;
}

export class UpdateSystemDto extends PartialType(CreateSystemDto) {}

export class AssignSystemDto {
  // ============================================================
  // EMPLOYEE
  // ============================================================

  @IsUUID()
  employeeId!: string;
}
