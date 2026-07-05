import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';

/** Marks a route as exempt from AuthGuard/ActionsGuard (e.g. health probes). */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
