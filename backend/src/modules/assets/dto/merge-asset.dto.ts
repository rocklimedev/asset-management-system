import { IsUUID } from 'class-validator';

export class MergeAssetDto {
  @IsUUID()
  sourceId!: string;
}
