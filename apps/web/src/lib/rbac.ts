import { PermissionCode, PERMISSIONS, RoleCode } from '@babar/shared-types';
import type { AuthUserSummary } from '@babar/shared-types';

export const ADMIN_PORTAL_ROLES = new Set<string>([
  RoleCode.SUPER_ADMIN,
  RoleCode.MAIN_ADMIN,
  RoleCode.STATE_ADMIN,
  RoleCode.CITY_ADMIN,
  RoleCode.ASSISTANT_CITY_ADMIN,
  RoleCode.CITY_DEPARTMENT_MANAGER,
  RoleCode.CITY_STAFF,
  RoleCode.ADMIN,
  RoleCode.CEO,
  RoleCode.MANAGER,
  RoleCode.DEPARTMENT_ADMIN,
  RoleCode.DEPARTMENT_STAFF,
  RoleCode.MATRIMONIAL_ADMIN,
  RoleCode.EDUCATION_ADMIN,
  RoleCode.EVENT_ADMIN,
  RoleCode.WELFARE_ADMIN,
  RoleCode.FINANCE_ADMIN,
  RoleCode.MODERATOR,
  RoleCode.EMPLOYER,
]);

export const EXECUTIVE_ROLES = new Set<string>([
  RoleCode.SUPER_ADMIN,
  RoleCode.MAIN_ADMIN,
  RoleCode.CEO,
]);

export function isAdminUser(user: AuthUserSummary | null | undefined): boolean {
  if (!user) return false;
  return Boolean(user.roles?.some((r) => ADMIN_PORTAL_ROLES.has(r)));
}

export function isExecutiveUser(user: AuthUserSummary | null | undefined): boolean {
  if (!user) return false;
  if (user.roles?.some((r) => EXECUTIVE_ROLES.has(r))) return true;
  return Boolean(user.permissions?.includes(PERMISSIONS.PLATFORM_MANAGE));
}

export function hasAnyPermission(
  user: AuthUserSummary | null | undefined,
  required?: readonly PermissionCode[],
): boolean {
  if (!user) return false;
  if (isExecutiveUser(user)) return true;
  if (!required || required.length === 0) return true;
  const userPerms = new Set(user.permissions || []);
  return required.some((p) => userPerms.has(p));
}
