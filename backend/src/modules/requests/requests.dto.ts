import { IsIn, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

// Sent as multipart, because a photo can come with it.
export class RaiseRequestDto {
  @IsIn(['PROBLEM', 'EQUIPMENT', 'ACCESS', 'OTHER']) kind!: string;
  @IsString() @MinLength(1) @MaxLength(150) title!: string;
  @IsOptional() @IsString() @MaxLength(3000) details?: string;
  @IsOptional() @IsUUID() unitId?: string;
}
export class CloseRequestDto {
  @IsIn(['SOLVED', 'DISSOLVED']) status!: 'SOLVED' | 'DISSOLVED';
  @IsString() @MinLength(1) @MaxLength(2000) comment!: string;
}
