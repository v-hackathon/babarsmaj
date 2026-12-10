import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthUserSummary, RoleCode } from '@babar/shared-types';
import { ANY_PERMISSIONS_KEY, PERMISSIONS_KEY, ROLES_KEY } from '../decorators/auth.decorators';

@Injectable()
export class RbacGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<string[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const requiredPermissions = this.reflector.getAllAndOverride<string[]>(PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const anyPermissions = this.reflector.getAllAndOverride<string[]>(ANY_PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!requiredRoles?.length && !requiredPermissions?.length && !anyPermissions?.length) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const user = request.user as AuthUserSummary | undefined;

    if (!user) {
      throw new ForbiddenException('Access denied');
    }

    if (user.roles.includes(RoleCode.SUPER_ADMIN)) {
      return true;
    }

    if (requiredRoles?.length) {
      const hasRole = requiredRoles.some((r) => user.roles.includes(r as RoleCode));
      if (!hasRole) {
        throw new ForbiddenException('Insufficient role privileges');
      }
    }

    if (requiredPermissions?.length) {
      const hasAllPerms = requiredPermissions.every((p) => user.permissions.includes(p));
      if (!hasAllPerms) {
        throw new ForbiddenException('Insufficient permissions');
      }
    }

    if (anyPermissions?.length) {
      const hasAnyPerm = anyPermissions.some((p) => user.permissions.includes(p));
      if (!hasAnyPerm) {
        throw new ForbiddenException('Insufficient permissions');
      }
    }

    return true;
  }
}
