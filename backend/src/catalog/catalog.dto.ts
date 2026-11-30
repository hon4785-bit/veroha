import { Transform } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

const SORT_VALUES = ['newest', 'name-asc', 'price-asc', 'price-desc'] as const;

function trimString(value: unknown): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

function parseBoundedInteger(value: unknown): unknown {
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) return value;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : value;
}

export class ProductListQuery {
  @IsOptional()
  @Transform(({ value }) => trimString(value))
  @IsString()
  @MaxLength(120)
  search?: string;

  @IsOptional()
  @Transform(({ value }) => trimString(value))
  @IsString()
  @MaxLength(100)
  category?: string;

  @IsOptional()
  @IsIn(SORT_VALUES)
  sort = 'newest';

  @IsOptional()
  @Transform(({ value }) => parseBoundedInteger(value))
  @IsInt()
  @Min(1)
  @Max(1_000_000)
  page = 1;

  @IsOptional()
  @Transform(({ value }) => parseBoundedInteger(value))
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize = 20;
}

export type ProductSort = (typeof SORT_VALUES)[number];
