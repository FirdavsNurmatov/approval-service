import { Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AuthGuard } from './auth.guard';
import { ActionsGuard } from './actions.guard';

/**
 * Registers AuthGuard then ActionsGuard globally, in order. Routes opt in to
 * permission checks with @RequiredActions; health endpoints declare none and are
 * additionally exempted from auth via @Public (see AuthGuard consumers).
 */
@Global()
@Module({
  providers: [
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: ActionsGuard },
  ],
})
export class AuthModule {}
