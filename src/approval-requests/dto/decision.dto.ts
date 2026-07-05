import { IsOptional, IsString, MaxLength } from 'class-validator';

export class ApproveDto {
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  comment?: string;
}

export class RejectDto {
  @IsString()
  @MaxLength(2000)
  reason!: string;
}

export class CancelDto {
  @IsString()
  @MaxLength(2000)
  reason!: string;
}
