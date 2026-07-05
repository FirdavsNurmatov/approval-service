import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { Action, AuthContext } from './auth-context';
import { IS_PUBLIC_KEY } from './public.decorator';

export const AUTH_HEADER = 'x-auth-context';

/**
 * Local auth stub. Instead of a real identity provider, the caller supplies a
 * base64-encoded JSON token in the `X-Auth-Context` header:
 *
 *   { "workspaceId": "ws_1", "userId": "usr_1",
 *     "actions": ["approval:read", "approval:create", ...] }
 *
 * The guard decodes it, enforces that the token's workspace matches the workspace
 * in the URL (tenant isolation), and attaches the resolved AuthContext to the
 * request for downstream guards/handlers.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const req = context.switchToHttp().getRequest<Request>();
    const raw = req.header(AUTH_HEADER);
    if (!raw) {
      throw new UnauthorizedException('Missing X-Auth-Context header');
    }

    const auth = this.parse(raw);

    // Tenant isolation: a token minted for one workspace can never act on another.
    const urlWorkspaceId = req.params.workspace_id;
    if (urlWorkspaceId && urlWorkspaceId !== auth.workspaceId) {
      throw new ForbiddenException(
        'Token workspace does not match the requested workspace',
      );
    }

    (req as Request & { auth: AuthContext }).auth = auth;
    return true;
  }

  private parse(raw: string): AuthContext {
    let decoded: unknown;
    try {
      decoded = JSON.parse(Buffer.from(raw, 'base64').toString('utf8'));
    } catch {
      throw new UnauthorizedException('Malformed X-Auth-Context header');
    }

    const obj = decoded as Partial<AuthContext>;
    if (
      !obj ||
      typeof obj.workspaceId !== 'string' ||
      typeof obj.userId !== 'string' ||
      !Array.isArray(obj.actions)
    ) {
      throw new UnauthorizedException('Invalid X-Auth-Context payload');
    }

    const validActions = new Set<string>(Object.values(Action));
    const actions = obj.actions.filter((a): a is Action =>
      validActions.has(a as string),
    );

    return { workspaceId: obj.workspaceId, userId: obj.userId, actions };
  }
}
