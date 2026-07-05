import { SetMetadata } from '@nestjs/common';
import { Action } from './auth-context';

export const REQUIRED_ACTIONS_KEY = 'requiredActions';

/** Declares which action(s) a route requires. Enforced by ActionsGuard. */
export const RequiredActions = (...actions: Action[]) =>
  SetMetadata(REQUIRED_ACTIONS_KEY, actions);
