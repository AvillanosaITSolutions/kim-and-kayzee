import { ArrayNotEmpty, IsArray, IsString } from 'class-validator';

/** Body for PATCH /guests/entourage/order — the ids in their new order. */
export class ReorderEntourageDto {
  @IsArray()
  @ArrayNotEmpty()
  @IsString({ each: true })
  ids!: string[];
}
