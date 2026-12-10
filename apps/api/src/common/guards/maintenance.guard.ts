import {
  CanActivate,
  ExecutionContext,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { AuthUserSummary, RoleCode } from '@babar/shared-types';
import { MaintenanceService } from '../../system/maintenance.service';

const ADMIN_BYPASS_ROLES = new Set<RoleCode>([
  RoleCode.SUPER_ADMIN,
  RoleCode.MAIN_ADMIN,
  RoleCode.CEO,
  RoleCode.STATE_ADMIN,
  RoleCode.CITY_ADMIN,
  RoleCode.ASSISTANT_CITY_ADMIN,
  RoleCode.CITY_DEPARTMENT_MANAGER,
  RoleCode.CITY_STAFF,
  RoleCode.ADMIN,
  RoleCode.MANAGER,
  RoleCode.DEPARTMENT_ADMIN,
  RoleCode.DEPARTMENT_STAFF,
  RoleCode.MATRIMONIAL_ADMIN,
  RoleCode.EDUCATION_ADMIN,
  RoleCode.EVENT_ADMIN,
  RoleCode.WELFARE_ADMIN,
  RoleCode.FINANCE_ADMIN,
  RoleCode.MODERATOR,
]);

@Injectable()
export class MaintenanceGuard implements CanActivate {
  constructor(private readonly maintenanceService: MaintenanceService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<{
      url?: string;
      originalUrl?: string;
      user?: AuthUserSummary;
    }>();

    const path = (request.originalUrl || request.url || '').split('?')[0];

    // Always allow health, auth, signed storage, system maintenance endpoints, and admin routes
    if (
      path.startsWith('/api/v1/health') ||
      path.startsWith('/api/v1/system/') ||
      path.startsWith('/api/v1/auth/') ||
      path.startsWith('/api/v1/storage/') ||
      path.startsWith('/api/v1/admin/') ||
      path.startsWith('/api/v1/website-admins') ||
      /^\/api\/v1\/[a-z-]+\/admin(?:\/|$)/.test(path)
    ) {
      return true;
    }

    const config = await this.maintenanceService.getConfig();
    if (!config.enabled) {
      return true;
    }

    const userRoles = request.user?.roles || [];
    if (userRoles.some((r) => ADMIN_BYPASS_ROLES.has(r))) {
      return true;
    }

    throw new ServiceUnavailableException({
      message: config.announcement,
      errorCode: 'MAINTENANCE_MODE',
      maintenance: {
        enabled: true,
        announcement: config.announcement,
        expectedCompletionAt: config.expectedCompletionAt,
      },
    });
  }
}
