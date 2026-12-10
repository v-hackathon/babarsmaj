import { AuthUserSummary, LocaleCode, RoleCode, VerificationStatus } from '@babar/shared-types';

export const USER_AUTH_INCLUDE = {
  memberProfile: {
    select: { id: true, memberNumber: true, verificationStatus: true },
  },
  userRoles: {
    include: {
      role: {
        include: {
          rolePermissions: { include: { permission: true } },
        },
      },
    },
  },
  cityAssignments: {
    where: { isActive: true },
    include: {
      city: {
        select: { id: true, code: true, name: true, isFallbackCentral: true },
      },
    },
  },
  websiteAdminProfiles: {
    where: { isActive: true },
    include: {
      city: {
        select: { id: true, code: true, name: true, isFallbackCentral: true },
      },
    },
  },
} as const;

interface UserAuthRecord {
  id: string;
  email: string;
  fullName: string;
  preferredLanguage: string;
  emailVerified: boolean;
  isActive: boolean;
  memberProfile: {
    id: string;
    memberNumber: string | null;
    verificationStatus: string;
  } | null;
  userRoles: Array<{
    role: {
      code: string;
      rolePermissions: Array<{ permission: { code: string } }>;
    };
  }>;
  cityAssignments: Array<{
    id: string;
    cityId: string;
    departmentCode: string;
    roleTitle: string;
    city: {
      id: string;
      code: string;
      name: string;
      isFallbackCentral: boolean;
    };
  }>;
  websiteAdminProfiles: Array<{
    id: string;
    departmentCode: string;
    designationEn: string;
    permissionsJson: unknown;
    city: {
      id: string;
      code: string;
      name: string;
      isFallbackCentral: boolean;
    } | null;
  }>;
}

/**
 * Resolves roles, isolated per-user page/department permissions, and city assignments
 * consistently across both login/session payloads and JWT request guard validation.
 */
export function buildAuthUserSummaryFromRecord(user: UserAuthRecord): AuthUserSummary {
  const roles = Array.from(new Set(user.userRoles.map((ur) => ur.role.code as RoleCode)));
  const isGlobalPlatformAdmin = roles.some((r) =>
    [RoleCode.SUPER_ADMIN, RoleCode.MAIN_ADMIN, RoleCode.STATE_ADMIN, RoleCode.CEO].includes(r),
  );
  const activeWaWithCustomPerms = user.websiteAdminProfiles.filter((wa) =>
    Array.isArray(wa.permissionsJson),
  );

  let permissions: string[];
  if (!isGlobalPlatformAdmin && activeWaWithCustomPerms.length > 0) {
    const waPermSet = new Set<string>();
    for (const wa of activeWaWithCustomPerms) {
      if (Array.isArray(wa.permissionsJson)) {
        for (const p of wa.permissionsJson) {
          if (typeof p === 'string') waPermSet.add(p);
        }
      }
    }
    // Preserve permissions from non-city functional roles if assigned separately
    for (const ur of user.userRoles) {
      if (
        ![
          RoleCode.CITY_ADMIN,
          RoleCode.ASSISTANT_CITY_ADMIN,
          RoleCode.CITY_DEPARTMENT_MANAGER,
          RoleCode.CITY_STAFF,
        ].includes(ur.role.code as RoleCode)
      ) {
        for (const rp of ur.role.rolePermissions) {
          waPermSet.add(rp.permission.code);
        }
      }
    }
    permissions = Array.from(waPermSet);
  } else {
    permissions = Array.from(
      new Set(
        user.userRoles.flatMap((ur) =>
          ur.role.rolePermissions.map((rp) => rp.permission.code),
        ),
      ),
    );
  }

  const cityAssignmentMap = new Map<
    string,
    {
      id: string;
      cityId: string;
      cityCode: string;
      cityName: string;
      isFallbackCentral: boolean;
      departmentCode: string;
      roleTitle: string;
    }
  >();
  for (const ca of user.cityAssignments) {
    cityAssignmentMap.set(`${ca.cityId}:${ca.departmentCode}`, {
      id: ca.id,
      cityId: ca.cityId,
      cityCode: ca.city.code,
      cityName: ca.city.name,
      isFallbackCentral: ca.city.isFallbackCentral,
      departmentCode: ca.departmentCode,
      roleTitle: ca.roleTitle,
    });
  }
  for (const wa of user.websiteAdminProfiles) {
    if (wa.city && !cityAssignmentMap.has(`${wa.city.id}:${wa.departmentCode}`)) {
      cityAssignmentMap.set(`${wa.city.id}:${wa.departmentCode}`, {
        id: wa.id,
        cityId: wa.city.id,
        cityCode: wa.city.code,
        cityName: wa.city.name,
        isFallbackCentral: wa.city.isFallbackCentral,
        departmentCode: wa.departmentCode,
        roleTitle: wa.designationEn,
      });
    }
  }

  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    preferredLanguage: user.preferredLanguage as LocaleCode,
    emailVerified: user.emailVerified,
    isActive: user.isActive,
    roles,
    permissions,
    cityAssignments: Array.from(cityAssignmentMap.values()),
    memberId: user.memberProfile?.id ?? null,
    memberNumber: user.memberProfile?.memberNumber ?? null,
    verificationStatus:
      (user.memberProfile?.verificationStatus as VerificationStatus | undefined) ?? null,
  };
}
