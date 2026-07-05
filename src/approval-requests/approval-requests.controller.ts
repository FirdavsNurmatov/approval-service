import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Param,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import { Response } from 'express';
import { ApprovalRequestsService } from './approval-requests.service';
import { CreateApprovalRequestDto } from './dto/create-approval-request.dto';
import { ApproveDto, CancelDto, RejectDto } from './dto/decision.dto';
import { ListQueryDto } from './dto/list-query.dto';
import { CurrentAuth } from '../common/auth/current-auth.decorator';
import { RequiredActions } from '../common/auth/required-actions.decorator';
import { Action, AuthContext } from '../common/auth/auth-context';

@Controller('api/v1/workspaces/:workspace_id/approval-requests')
export class ApprovalRequestsController {
  constructor(private readonly service: ApprovalRequestsService) {}

  @Post()
  @RequiredActions(Action.CREATE)
  async create(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateApprovalRequestDto,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (!idempotencyKey || idempotencyKey.trim() === '') {
      throw new BadRequestException('Idempotency-Key header is required');
    }
    const result = await this.service.create(auth, dto, idempotencyKey.trim());
    // Replays return the original 200-style outcome; first writes return 201.
    res.status(result.replayed ? 200 : 201);
    return result.dto;
  }

  @Get()
  @RequiredActions(Action.READ)
  list(@CurrentAuth() auth: AuthContext, @Query() query: ListQueryDto) {
    return this.service.list(auth, query);
  }

  @Get(':request_id')
  @RequiredActions(Action.READ)
  getOne(
    @CurrentAuth() auth: AuthContext,
    @Param('request_id') requestId: string,
  ) {
    return this.service.getOne(auth, requestId);
  }

  @Post(':request_id/approve')
  @HttpCode(200)
  @RequiredActions(Action.DECIDE)
  approve(
    @CurrentAuth() auth: AuthContext,
    @Param('request_id') requestId: string,
    @Body() dto: ApproveDto,
  ) {
    return this.service.approve(auth, requestId, dto);
  }

  @Post(':request_id/reject')
  @HttpCode(200)
  @RequiredActions(Action.DECIDE)
  reject(
    @CurrentAuth() auth: AuthContext,
    @Param('request_id') requestId: string,
    @Body() dto: RejectDto,
  ) {
    return this.service.reject(auth, requestId, dto);
  }

  @Post(':request_id/cancel')
  @HttpCode(200)
  @RequiredActions(Action.CANCEL)
  cancel(
    @CurrentAuth() auth: AuthContext,
    @Param('request_id') requestId: string,
    @Body() dto: CancelDto,
  ) {
    return this.service.cancel(auth, requestId, dto);
  }
}
