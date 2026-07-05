import {
  ArrayMaxSize,
  IsArray,
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { SourceType } from '../entities/approval-request.entity';

export class CreateApprovalRequestDto {
  @IsEnum(SourceType)
  sourceType!: SourceType;

  @IsString()
  @MinLength(1)
  @MaxLength(255)
  sourceId!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(500)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string;

  @IsArray()
  @ArrayMaxSize(100)
  @IsString({ each: true })
  reviewerUserIds!: string[];
}
