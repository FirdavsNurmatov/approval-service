import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { Action, AuthContext } from './auth-context';
import { REQUIRED_ACTIONS_KEY } from './required-actions.decorator';

/**
 * Checks that the AuthContext attached by AuthGuard grants every action declared
 * via @RequiredActions on the handler. Runs after AuthGuard.
 */
@Injectable()
export class ActionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<Action[]>(
      REQUIRED_ACTIONS_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!required || required.length === 0) {
      return true;
    }

    const req = context.switchToHttp().getRequest<Request & { auth?: AuthContext }>();
    const granted = new Set(req.auth?.actions ?? []);

    const missing = required.filter((a) => !granted.has(a));
    if (missing.length > 0) {
      throw new ForbiddenException(`Missing required action(s): ${missing.join(', ')}`);
    }
    return true;
  }
}
