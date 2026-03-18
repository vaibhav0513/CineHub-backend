// ─── @Roles() decorator ───────────────────────────────────────────────────────
// Usage: @Roles(Role.ADMIN) on any controller method
import { SetMetadata } from '@nestjs/common';
import { Role } from '../constants/roles.enum';

export const ROLES_KEY = 'roles';
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);


// ─── @CurrentUser() decorator ─────────────────────────────────────────────────
// Usage: @CurrentUser() user: User  — extracts req.user from JWT
import { createParamDecorator, ExecutionContext } from '@nestjs/common';

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest();
    return request.user;
  },
);


// ─── @Public() decorator ──────────────────────────────────────────────────────
// Usage: @Public() — marks a route as accessible without JWT
export const IS_PUBLIC_KEY = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);