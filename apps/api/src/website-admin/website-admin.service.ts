import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as crypto from 'crypto';
import {
  CityDepartmentCode,
  ContentStatus,
  OtpPurpose,
  Prisma,
  WebsiteAdminTier,
} from '@prisma/client';
import {
  AuthUserSummary,
  buildPagePermissionMatrix,
  deriveBackendPermissionsFromMatrix,
  LocaleCode,
  PagePermissionMatrix,
  PERMISSIONS,
  RoleCode,
} from '@babar/shared-types';
import { adminOnboardingCompleteSchema } from '@babar/validation';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.module';
import { StorageService } from '../storage/storage.module';
import { NotificationService } from '../notifications/notifications.service';
import { MailService } from '../mail/mail.module';

export interface CreateWebsiteAdminInput {
  userId: string;
  cityId?: string | null;
  tier: WebsiteAdminTier;
  roleCode?: string;
  departmentCode?: CityDepartmentCode;
  fullName?: string;
  designationEn: string;
  designationGu?: string;
  designationHi?: string;
  responsibilityEn?: string;
  responsibilityGu?: string;
  responsibilityHi?: string;
  permissionsJson?: string[];
  appointedAt?: string;
  sortOrder?: number;
  reason?: string;
}

export interface UpdateWebsiteAdminInput {
  cityId?: string | null;
  tier?: WebsiteAdminTier;
  roleCode?: string;
  departmentCode?: CityDepartmentCode;
  fullName?: string;
  email?: string;
  mobileNumber?: string | null;
  designationEn?: string;
  designationGu?: string;
  designationHi?: string;
  responsibilityEn?: string;
  responsibilityGu?: string;
  responsibilityHi?: string;
  biography?: string | null;
  reportingToUserId?: string | null;
  permissionsJson?: string[];
  pagePermissionsJson?: PagePermissionMatrix;
  appointedAt?: string;
  sortOrder?: number;
  isActive?: boolean;
  reason?: string;
}

export interface ReplaceWebsiteAdminInput {
  newUserId: string;
  fullName?: string;
  designationEn?: string;
  designationGu?: string;
  designationHi?: string;
  responsibilityEn?: string;
  responsibilityGu?: string;
  responsibilityHi?: string;
  roleCode?: string;
  departmentCode?: CityDepartmentCode;
  permissionsJson?: string[];
  appointedAt?: string;
  reason?: string;
}

const VALID_PERMISSION_SET = new Set<string>(Object.values(PERMISSIONS));

const EXECUTIVE_ROLE_CODES = new Set<string>([
  RoleCode.SUPER_ADMIN,
  RoleCode.MAIN_ADMIN,
  RoleCode.CEO,
  RoleCode.STATE_ADMIN,
]);

const CITY_SCOPED_ROLE_CODES = new Set<string>([
  RoleCode.CITY_ADMIN,
  RoleCode.ASSISTANT_CITY_ADMIN,
  RoleCode.CITY_DEPARTMENT_MANAGER,
  RoleCode.CITY_STAFF,
]);

@Injectable()
export class WebsiteAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly storageService: StorageService,
    private readonly notifications: NotificationService,
    private readonly mailService: MailService,
  ) {}

  private sanitizePermissions(perms?: string[] | null): string[] | undefined {
    if (!Array.isArray(perms)) return undefined;
    return Array.from(new Set(perms.filter((p) => VALID_PERMISSION_SET.has(p))));
  }

  private assertTargetManagementAllowed(
    actor: AuthUserSummary,
    opts: {
      targetUserId: string;
      existingRoleCode?: string;
      nextRoleCode?: string;
      changingPrivileges?: boolean;
    },
  ) {
    const isActorSuper = actor.roles.includes(RoleCode.SUPER_ADMIN);
    const isActorExecutive =
      isActorSuper ||
      actor.roles.includes(RoleCode.MAIN_ADMIN) ||
      actor.roles.includes(RoleCode.CEO);

    if (
      (opts.existingRoleCode === RoleCode.SUPER_ADMIN ||
        opts.nextRoleCode === RoleCode.SUPER_ADMIN) &&
      !isActorSuper
    ) {
      throw new ForbiddenException(
        'Only active Super Admins can create, modify, replace, reset, or remove Super Admin accounts.',
      );
    }

    if (
      (EXECUTIVE_ROLE_CODES.has(opts.existingRoleCode || '') ||
        EXECUTIVE_ROLE_CODES.has(opts.nextRoleCode || '')) &&
      !isActorExecutive
    ) {
      throw new ForbiddenException(
        'Only Super Admin, Main Website Admin, or CEO can manage platform-level executive administrators.',
      );
    }

    if (opts.changingPrivileges && actor.id === opts.targetUserId && !isActorSuper) {
      throw new ForbiddenException(
        'Administrators cannot modify their own roles, tier, city assignment, or permissions.',
      );
    }
  }

  private assertCanModifySensitivePrivileges(
    actor: AuthUserSummary,
    targetUserId: string,
    changingRoleOrPermissions: boolean,
  ) {
    if (
      changingRoleOrPermissions &&
      actor.id === targetUserId &&
      !actor.roles.includes(RoleCode.SUPER_ADMIN)
    ) {
      throw new ForbiddenException(
        'Administrators cannot grant themselves additional roles or permissions.',
      );
    }
    const isSuperOrMain =
      actor.roles.includes(RoleCode.SUPER_ADMIN) ||
      actor.roles.includes(RoleCode.MAIN_ADMIN) ||
      actor.permissions.includes(PERMISSIONS.WEBSITE_ADMIN_MANAGE);
    if (!isSuperOrMain) {
      throw new ForbiddenException(
        'Only Super Admin or Main Website Admin can modify sensitive administrator settings.',
      );
    }
  }

  private async resolvePhotoUrl(
    photoKey?: string | null,
    photoUrl?: string | null,
    memberPhotoKey?: string | null,
  ): Promise<string | null> {
    const effectiveKey = photoKey || memberPhotoKey || null;
    if (effectiveKey) {
      const exists = await this.storageService.objectExists(effectiveKey);
      if (exists) {
        return this.storageService.getSignedDownloadUrl(effectiveKey, 86400);
      }
      return null;
    }
    if (photoUrl && !photoUrl.includes('/storage/signed')) {
      return photoUrl;
    }
    return null;
  }

  private async enrichProfile<
    T extends {
      photoKey: string | null;
      photoUrl: string | null;
      user?: { memberProfile?: { profilePhotoKey?: string | null } | null } | Record<string, unknown> | null;
    },
  >(row: T): Promise<T & { photoUrl: string | null }> {
    const memberPhotoKey =
      (row.user as { memberProfile?: { profilePhotoKey?: string | null } | null } | null | undefined)
        ?.memberProfile?.profilePhotoKey ?? null;
    const resolved = await this.resolvePhotoUrl(row.photoKey, row.photoUrl, memberPhotoKey);
    return {
      ...row,
      photoUrl: resolved,
    };
  }

  private async syncRoleAndCityAssignment(
    tx: Prisma.TransactionClient,
    params: {
      userId: string;
      cityId: string | null;
      previousCityId?: string | null;
      roleCode: string;
      previousRoleCode?: string | null;
      departmentCode: CityDepartmentCode;
      previousDepartmentCode?: CityDepartmentCode | null;
      roleTitle: string;
      permissions?: string[] | null;
      isActive: boolean;
      actorId: string;
    },
  ) {
    // 1. Deactivate old CityAdminAssignment if city/department changed or admin became inactive
    if (
      params.previousCityId &&
      (params.previousCityId !== params.cityId ||
        params.previousDepartmentCode !== params.departmentCode ||
        !params.isActive)
    ) {
      await tx.cityAdminAssignment.updateMany({
        where: {
          userId: params.userId,
          cityId: params.previousCityId,
          departmentCode: params.previousDepartmentCode || params.departmentCode,
        },
        data: { isActive: false },
      });
    }

    // 2. Sync active/inactive CityAdminAssignment when cityId is present
    if (params.cityId) {
      if (params.isActive) {
        await tx.cityAdminAssignment.upsert({
          where: {
            cityId_userId_departmentCode: {
              cityId: params.cityId,
              userId: params.userId,
              departmentCode: params.departmentCode,
            },
          },
          update: {
            roleTitle: params.roleTitle,
            permissionsJson: params.permissions ? params.permissions : undefined,
            isActive: true,
            assignedById: params.actorId,
          },
          create: {
            cityId: params.cityId,
            userId: params.userId,
            departmentCode: params.departmentCode,
            roleTitle: params.roleTitle,
            permissionsJson: params.permissions ? params.permissions : undefined,
            isActive: true,
            assignedById: params.actorId,
          },
        });
      } else {
        await tx.cityAdminAssignment.updateMany({
          where: {
            cityId: params.cityId,
            userId: params.userId,
            departmentCode: params.departmentCode,
          },
          data: { isActive: false },
        });
      }
    }

    // 3. Ensure UserRole matches active assignment; clean up city-tier role if deactivated and unused elsewhere
    if (params.isActive) {
      const role = await tx.role.findUnique({ where: { code: params.roleCode } });
      if (role) {
        const existingUr = await tx.userRole.findFirst({
          where: { userId: params.userId, roleId: role.id, departmentId: null },
        });
        if (!existingUr) {
          await tx.userRole.create({
            data: { userId: params.userId, roleId: role.id, assignedBy: params.actorId },
          });
        }
      }
    }

    if (
      params.previousRoleCode &&
      params.previousRoleCode !== RoleCode.MEMBER &&
      params.previousRoleCode !== RoleCode.SUPER_ADMIN &&
      (params.previousRoleCode !== params.roleCode || !params.isActive)
    ) {
      const stillUsed = await tx.websiteAdmin.count({
        where: {
          userId: params.userId,
          roleCode: params.previousRoleCode,
          isActive: true,
        },
      });
      if (stillUsed === 0) {
        const prevRole = await tx.role.findUnique({
          where: { code: params.previousRoleCode },
        });
        if (prevRole) {
          await tx.userRole.deleteMany({
            where: { userId: params.userId, roleId: prevRole.id },
          });
        }
      }
    }

    if (
      !params.isActive &&
      params.roleCode !== RoleCode.MEMBER &&
      params.roleCode !== RoleCode.SUPER_ADMIN
    ) {
      const stillUsed = await tx.websiteAdmin.count({
        where: {
          userId: params.userId,
          roleCode: params.roleCode,
          isActive: true,
        },
      });
      if (stillUsed === 0) {
        const currRole = await tx.role.findUnique({
          where: { code: params.roleCode },
        });
        if (currRole) {
          await tx.userRole.deleteMany({
            where: { userId: params.userId, roleId: currRole.id },
          });
        }
      }
    }
  }

  // PUBLIC DIRECTORY FOR /leadership PAGE (Strictly real DB data — zero placeholders)
  async getPublicDirectory() {
    const PRIMARY_CITY_ORDER = ['RAJKOT', 'AHMEDABAD', 'BHAVNAGAR', 'SURAT', 'VADODARA'];

    const [activeAdminsRaw, activeCitiesRaw, publishedOfficeBearers] = await Promise.all([
      this.prisma.websiteAdmin.findMany({
        where: { isActive: true, user: { isActive: true, deletedAt: null } },
        include: {
          city: { select: { id: true, code: true, name: true, state: true, district: true, isFallbackCentral: true } },
          user: {
            select: {
              id: true,
              fullName: true,
              memberProfile: { select: { profilePhotoKey: true } },
            },
          },
        },
        orderBy: [{ sortOrder: 'asc' }, { appointedAt: 'asc' }, { createdAt: 'asc' }],
      }),
      this.prisma.city.findMany({
        where: { isActive: true },
        include: {
          assignments: {
            where: { isActive: true, user: { isActive: true, deletedAt: null } },
            include: {
              user: {
                select: {
                  id: true,
                  fullName: true,
                  memberProfile: { select: { profilePhotoKey: true } },
                },
              },
            },
            orderBy: [{ departmentCode: 'asc' }, { createdAt: 'asc' }],
          },
        },
        orderBy: [{ name: 'asc' }],
      }),
      this.prisma.leadershipProfile.findMany({
        where: {
          status: ContentStatus.PUBLISHED,
          isPlaceholder: false,
        },
        orderBy: { sortOrder: 'asc' },
      }),
    ]);

    const activeCities = [...activeCitiesRaw].sort((a, b) => {
      const idxA = PRIMARY_CITY_ORDER.indexOf(a.code.toUpperCase());
      const idxB = PRIMARY_CITY_ORDER.indexOf(b.code.toUpperCase());
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      return a.name.localeCompare(b.name);
    });

    const activeAdmins = await Promise.all(
      activeAdminsRaw.map(async (a) => {
        const key = a.photoKey || a.user?.memberProfile?.profilePhotoKey || null;
        const resolved = await this.resolvePhotoUrl(key, a.photoUrl);
        return { ...a, photoUrl: resolved };
      }),
    );

    const mainAdministrators = activeAdmins
      .filter((a) => a.tier === WebsiteAdminTier.MAIN_WEBSITE_ADMIN)
      .map((a) => ({
        id: a.id,
        fullName: a.fullName,
        designationEn: a.designationEn,
        designationGu: a.designationGu,
        designationHi: a.designationHi,
        responsibilityEn: a.responsibilityEn,
        responsibilityGu: a.responsibilityGu,
        responsibilityHi: a.responsibilityHi,
        assignedCity: 'All Cities (Platform-Wide)',
        cityId: null,
        tier: a.tier,
        roleCode: a.roleCode,
        isActive: a.isActive,
        appointedAt: a.appointedAt,
        photoUrl: a.photoUrl,
      }));

    const cityGroups = await Promise.all(
      activeCities.map(async (city) => {
        const cityWebsiteAdmins = activeAdmins.filter(
          (a) => a.cityId === city.id && a.tier !== WebsiteAdminTier.MAIN_WEBSITE_ADMIN,
        );

        const cityAdmins = cityWebsiteAdmins
          .filter((a) => a.tier === WebsiteAdminTier.CITY_ADMIN)
          .map((a) => ({
            id: a.id,
            fullName: a.fullName,
            designationEn: a.designationEn,
            designationGu: a.designationGu,
            designationHi: a.designationHi,
            responsibilityEn: a.responsibilityEn,
            responsibilityGu: a.responsibilityGu,
            responsibilityHi: a.responsibilityHi,
            assignedCity: city.name,
            cityId: city.id,
            tier: a.tier,
            roleCode: a.roleCode,
            departmentCode: a.departmentCode,
            isActive: a.isActive,
            appointedAt: a.appointedAt,
            photoUrl: a.photoUrl,
          }));

        const websiteTeamFromAdmins = cityWebsiteAdmins
          .filter(
            (a) =>
              a.tier === WebsiteAdminTier.ASSISTANT_CITY_ADMIN ||
              a.tier === WebsiteAdminTier.CITY_TEAM_MANAGER,
          )
          .map((a) => ({
            id: a.id,
            userId: a.userId,
            fullName: a.fullName,
            designationEn: a.designationEn,
            designationGu: a.designationGu,
            designationHi: a.designationHi,
            responsibilityEn: a.responsibilityEn,
            responsibilityGu: a.responsibilityGu,
            responsibilityHi: a.responsibilityHi,
            assignedCity: city.name,
            cityId: city.id,
            tier: a.tier,
            roleCode: a.roleCode,
            departmentCode: a.departmentCode,
            isActive: a.isActive,
            appointedAt: a.appointedAt,
            photoUrl: a.photoUrl,
          }));

        const seenTeamUserDept = new Set(
          cityWebsiteAdmins.map((a) => `${a.userId}:${a.departmentCode}`),
        );

        const additionalDeptTeam = await Promise.all(
          city.assignments
            .filter((asgn) => {
              if (
                asgn.departmentCode === 'ALL' &&
                cityAdmins.some((ca) => ca.fullName === asgn.user.fullName)
              ) {
                return false;
              }
              return !seenTeamUserDept.has(`${asgn.userId}:${asgn.departmentCode}`);
            })
            .map(async (asgn) => {
              const memberKey = asgn.user?.memberProfile?.profilePhotoKey || null;
              const resolvedPhoto = memberKey
                ? await this.storageService.getSignedDownloadUrl(memberKey, 3600)
                : null;
              return {
                id: asgn.id,
                userId: asgn.userId,
                fullName: asgn.user.fullName,
                designationEn: asgn.roleTitle,
                designationGu: asgn.roleTitle,
                designationHi: asgn.roleTitle,
                responsibilityEn: `Manages ${asgn.departmentCode.toLowerCase()} operations for ${city.name}.`,
                responsibilityGu: `${city.name} માટે ${asgn.departmentCode} કામગીરી સંભાળે છે.`,
                responsibilityHi: `${city.name} के लिए ${asgn.departmentCode} संचालन प्रबंधित करते हैं।`,
                assignedCity: city.name,
                cityId: city.id,
                tier: WebsiteAdminTier.CITY_TEAM_MANAGER,
                roleCode: 'CITY_DEPARTMENT_MANAGER',
                departmentCode: asgn.departmentCode,
                isActive: asgn.isActive,
                appointedAt: asgn.createdAt,
                photoUrl: resolvedPhoto,
              };
            }),
        );

        return {
          city: {
            id: city.id,
            code: city.code,
            name: city.name,
            state: city.state,
            district: city.district,
            isFallbackCentral: city.isFallbackCentral,
          },
          cityAdmins,
          managementTeam: [...websiteTeamFromAdmins, ...additionalDeptTeam],
        };
      }),
    );

    return {
      mainAdministrators,
      cities: cityGroups,
      officeBearers: publishedOfficeBearers,
      stats: {
        mainAdminsCount: mainAdministrators.length,
        cityAdminsCount: cityGroups.reduce((acc, c) => acc + c.cityAdmins.length, 0),
        configuredCitiesCount: cityGroups.filter(
          (c) => c.cityAdmins.length > 0 || c.managementTeam.length > 0,
        ).length,
        activeCitiesCount: cityGroups.length,
        teamMembersCount: cityGroups.reduce((acc, c) => acc + c.managementTeam.length, 0),
        officeBearersCount: publishedOfficeBearers.length,
      },
    };
  }

  // ADMIN CMS MANAGEMENT APIs
  async listAdminConsoleData() {
    const [itemsRaw, cities, roles, permissions, candidates] = await Promise.all([
      this.prisma.websiteAdmin.findMany({
        include: {
          city: { select: { id: true, code: true, name: true, state: true, isFallbackCentral: true } },
          user: {
            select: {
              id: true,
              fullName: true,
              email: true,
              mobileNumber: true,
              isActive: true,
              lastLoginAt: true,
              memberProfile: { select: { id: true, memberNumber: true, profilePhotoKey: true } },
              userRoles: { include: { role: { select: { code: true, name: true } } } },
            },
          },
          appointedBy: { select: { id: true, fullName: true } },
          _count: { select: { histories: true } },
        },
        orderBy: [{ isActive: 'desc' }, { tier: 'asc' }, { sortOrder: 'asc' }, { createdAt: 'desc' }],
      }),
      this.prisma.city.findMany({
        where: { isActive: true },
        orderBy: [{ isFallbackCentral: 'desc' }, { name: 'asc' }],
      }),
      this.prisma.role.findMany({
        include: { rolePermissions: { include: { permission: true } } },
        orderBy: { code: 'asc' },
      }),
      this.prisma.permission.findMany({ orderBy: [{ module: 'asc' }, { code: 'asc' }] }),
      this.prisma.user.findMany({
        where: { isActive: true, deletedAt: null },
        select: {
          id: true,
          fullName: true,
          email: true,
          userRoles: { include: { role: { select: { code: true, name: true } } } },
        },
        orderBy: { fullName: 'asc' },
        take: 150,
      }),
    ]);

    const items = await Promise.all(itemsRaw.map((row) => this.enrichProfile(row)));

    return { items, cities, roles, permissions, candidates };
  }

  async createWebsiteAdmin(actor: AuthUserSummary, body: CreateWebsiteAdminInput) {
    const user = await this.prisma.user.findUnique({
      where: { id: body.userId },
      include: { memberProfile: { select: { profilePhotoKey: true } } },
    });
    if (!user || user.deletedAt) throw new NotFoundException('Selected user was not found.');

    const tier = body.tier || WebsiteAdminTier.CITY_ADMIN;
    const isMain = tier === WebsiteAdminTier.MAIN_WEBSITE_ADMIN;
    let city: { id: string; name: string } | null = null;
    if (!isMain) {
      if (!body.cityId) {
        throw new BadRequestException('Assigned city is required for City Administrators and team managers.');
      }
      city = await this.prisma.city.findUnique({
        where: { id: body.cityId },
        select: { id: true, name: true },
      });
      if (!city) throw new NotFoundException('Assigned city not found.');
    }

    if (!body.designationEn?.trim()) {
      throw new BadRequestException('Administrator designation (English) is required.');
    }

    const defaultRoleCode =
      tier === WebsiteAdminTier.MAIN_WEBSITE_ADMIN
        ? RoleCode.MAIN_ADMIN
        : tier === WebsiteAdminTier.ASSISTANT_CITY_ADMIN
          ? RoleCode.ASSISTANT_CITY_ADMIN
          : tier === WebsiteAdminTier.CITY_TEAM_MANAGER
            ? RoleCode.CITY_DEPARTMENT_MANAGER
            : RoleCode.CITY_ADMIN;

    const roleCode = body.roleCode || defaultRoleCode;
    this.assertTargetManagementAllowed(actor, {
      targetUserId: user.id,
      nextRoleCode: roleCode,
      changingPrivileges: true,
    });
    const roleRecord = await this.prisma.role.findUnique({
      where: { code: roleCode },
      include: { rolePermissions: { include: { permission: true } } },
    });
    if (!roleRecord) throw new BadRequestException(`Unknown role code: ${roleCode}`);

    const cleanPerms =
      this.sanitizePermissions(body.permissionsJson) ??
      roleRecord.rolePermissions.map((rp) => rp.permission.code);

    const departmentCode = body.departmentCode || CityDepartmentCode.ALL;
    const appointedAt = body.appointedAt ? new Date(body.appointedAt) : new Date();
    const designationEn = body.designationEn.trim();

    const created = await this.prisma.$transaction(async (tx) => {
      const profile = await tx.websiteAdmin.create({
        data: {
          userId: user.id,
          cityId: city?.id || null,
          tier,
          roleCode,
          departmentCode,
          fullName: (body.fullName || user.fullName).trim(),
          designationEn,
          designationGu: (body.designationGu || designationEn).trim(),
          designationHi: (body.designationHi || designationEn).trim(),
          responsibilityEn: body.responsibilityEn?.trim() || null,
          responsibilityGu: body.responsibilityGu?.trim() || body.responsibilityEn?.trim() || null,
          responsibilityHi: body.responsibilityHi?.trim() || body.responsibilityEn?.trim() || null,
          photoKey: user.memberProfile?.profilePhotoKey || null,
          permissionsJson: cleanPerms,
          appointedAt,
          isActive: true,
          sortOrder: body.sortOrder ?? 10,
          appointedById: actor.id,
        },
        include: {
          city: { select: { id: true, code: true, name: true } },
          user: { select: { id: true, fullName: true, email: true } },
        },
      });

      await this.syncRoleAndCityAssignment(tx, {
        userId: user.id,
        cityId: city?.id || null,
        roleCode,
        departmentCode,
        roleTitle: designationEn,
        permissions: cleanPerms,
        isActive: true,
        actorId: actor.id,
      });

      await tx.websiteAdminHistory.create({
        data: {
          websiteAdminId: profile.id,
          action: 'APPOINTED',
          newCityId: city?.id || null,
          newRoleCode: roleCode,
          newPermissionsJson: cleanPerms,
          reason: body.reason?.trim() || `Appointed as ${designationEn}`,
          actorId: actor.id,
        },
      });

      return profile;
    });

    await this.notifications.notifyUser({
      userId: user.id,
      type: 'WEBSITE_ADMIN_APPOINTED',
      title: `Appointed: ${designationEn}`,
      body: city
        ? `You have been appointed as ${designationEn} for ${city.name}.`
        : `You have been appointed as ${designationEn} on the Babar Community Platform.`,
      linkUrl: '/admin',
    });

    await this.auditService.log({
      actorId: actor.id,
      action: 'WEBSITE_ADMIN_APPOINTED',
      entityType: 'WebsiteAdmin',
      entityId: created.id,
      metadata: {
        targetUserId: user.id,
        cityId: city?.id || null,
        cityName: city?.name || 'Platform-Wide',
        tier,
        roleCode,
        permissionsCount: cleanPerms.length,
      },
    });

    return this.enrichProfile(created);
  }

  async updateWebsiteAdmin(
    actor: AuthUserSummary,
    id: string,
    body: UpdateWebsiteAdminInput,
  ) {
    const existing = await this.prisma.websiteAdmin.findUnique({
      where: { id },
      include: {
        user: { select: { id: true, email: true, fullName: true, mobileNumber: true, memberProfile: { select: { id: true, profilePhotoKey: true } } } },
      },
    });
    if (!existing) throw new NotFoundException('Website administrator profile not found.');

    const changingPrivileges =
      body.roleCode !== undefined ||
      body.tier !== undefined ||
      body.permissionsJson !== undefined ||
      body.pagePermissionsJson !== undefined ||
      body.isActive !== undefined ||
      body.cityId !== undefined ||
      body.departmentCode !== undefined;

    this.assertTargetManagementAllowed(actor, {
      targetUserId: existing.userId,
      existingRoleCode: existing.roleCode,
      nextRoleCode: body.roleCode,
      changingPrivileges,
    });

    const changingAccountSecurity =
      changingPrivileges ||
      body.email !== undefined ||
      body.mobileNumber !== undefined;

    if (changingPrivileges) {
      this.assertCanModifySensitivePrivileges(
        actor,
        existing.userId,
        true,
      );
    }

    const nextEmail = body.email !== undefined ? body.email.trim().toLowerCase() : existing.user.email;
    if (body.email !== undefined) {
      if (!nextEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail)) {
        throw new BadRequestException('Please provide a valid email address.');
      }
      if (nextEmail !== existing.user.email) {
        const collision = await this.prisma.user.findFirst({
          where: { email: nextEmail, id: { not: existing.userId } },
          select: { id: true },
        });
        if (collision) {
          throw new ConflictException('Another account is already using this email address.');
        }
      }
    }

    const nextTier = body.tier ?? existing.tier;
    const isMain = nextTier === WebsiteAdminTier.MAIN_WEBSITE_ADMIN;
    let nextCityId = body.cityId !== undefined ? body.cityId : existing.cityId;
    if (isMain && body.cityId === undefined && existing.tier !== WebsiteAdminTier.MAIN_WEBSITE_ADMIN) {
      nextCityId = null;
    }

    if (!isMain && !nextCityId) {
      throw new BadRequestException('Assigned city is required for City Administrators.');
    }

    let nextCityName: string | null = null;
    if (nextCityId) {
      const city = await this.prisma.city.findUnique({ where: { id: nextCityId } });
      if (!city) throw new NotFoundException('Assigned city not found.');
      nextCityName = city.name;
    }

    const nextRoleCode = body.roleCode ?? existing.roleCode;
    if (changingAccountSecurity) {
      this.assertTargetManagementAllowed(actor, {
        targetUserId: existing.userId,
        existingRoleCode: existing.roleCode,
        nextRoleCode,
        changingPrivileges,
      });
    }
    if (
      actor.id === existing.userId &&
      (body.isActive === false ||
        (existing.roleCode === RoleCode.SUPER_ADMIN && nextRoleCode !== RoleCode.SUPER_ADMIN))
    ) {
      throw new ForbiddenException(
        'Administrators cannot deactivate their own account or remove their own Super Admin role.',
      );
    }
    if (
      existing.roleCode === RoleCode.SUPER_ADMIN &&
      (body.isActive === false || nextRoleCode !== RoleCode.SUPER_ADMIN)
    ) {
      const activeSuperCount = await this.prisma.user.count({
        where: {
          isActive: true,
          deletedAt: null,
          userRoles: { some: { role: { code: RoleCode.SUPER_ADMIN } } },
        },
      });
      if (activeSuperCount <= 1) {
        throw new BadRequestException('Cannot remove or deactivate the last active Super Admin.');
      }
    }
    if (body.roleCode) {
      const r = await this.prisma.role.findUnique({ where: { code: nextRoleCode } });
      if (!r) throw new BadRequestException(`Unknown role code: ${nextRoleCode}`);
    }

    const nextDepartmentCode = body.departmentCode ?? existing.departmentCode;
    const nextIsActive = body.isActive ?? existing.isActive;
    const derivedFromMatrix = body.pagePermissionsJson
      ? deriveBackendPermissionsFromMatrix(body.pagePermissionsJson, true)
      : undefined;
    const nextPermissions = this.sanitizePermissions(body.permissionsJson ?? derivedFromMatrix);
    const effectivePerms =
      nextPermissions ??
      (Array.isArray(existing.permissionsJson) ? (existing.permissionsJson as string[]) : []);

    const designationEn = (body.designationEn ?? existing.designationEn).trim();
    const nextFullName = body.fullName !== undefined ? body.fullName.trim() : existing.fullName;

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: existing.userId },
        data: {
          ...(body.fullName !== undefined && nextFullName ? { fullName: nextFullName } : {}),
          ...(body.email !== undefined ? { email: nextEmail } : {}),
          ...(body.mobileNumber !== undefined
            ? { mobileNumber: body.mobileNumber?.trim() || null }
            : {}),
          ...(body.isActive !== undefined
            ? {
                isActive: nextIsActive,
                deactivatedAt: nextIsActive ? null : new Date(),
              }
            : {}),
        },
      });

      if (existing.user.memberProfile?.id) {
        await tx.memberProfile.update({
          where: { id: existing.user.memberProfile.id },
          data: {
            ...(body.fullName !== undefined && nextFullName ? { fullName: nextFullName } : {}),
            ...(body.mobileNumber !== undefined
              ? { mobileNumber: body.mobileNumber?.trim() || null }
              : {}),
            ...(body.biography !== undefined ? { bio: body.biography?.trim() || null } : {}),
            ...(nextCityName ? { city: nextCityName, assignedCityId: nextCityId } : {}),
          },
        });
      }

      const saved = await tx.websiteAdmin.update({
        where: { id },
        data: {
          cityId: nextCityId,
          tier: nextTier,
          roleCode: nextRoleCode,
          departmentCode: nextDepartmentCode,
          fullName: nextFullName || existing.fullName,
          designationEn,
          designationGu:
            body.designationGu !== undefined ? body.designationGu.trim() : existing.designationGu,
          designationHi:
            body.designationHi !== undefined ? body.designationHi.trim() : existing.designationHi,
          responsibilityEn:
            body.responsibilityEn !== undefined
              ? body.responsibilityEn.trim() || null
              : existing.responsibilityEn,
          responsibilityGu:
            body.responsibilityGu !== undefined
              ? body.responsibilityGu.trim() || null
              : existing.responsibilityGu,
          responsibilityHi:
            body.responsibilityHi !== undefined
              ? body.responsibilityHi.trim() || null
              : existing.responsibilityHi,
          biography:
            body.biography !== undefined
              ? body.biography?.trim() || null
              : existing.biography,
          reportingToUserId:
            body.reportingToUserId !== undefined
              ? body.reportingToUserId || null
              : existing.reportingToUserId,
          permissionsJson: nextPermissions !== undefined ? nextPermissions : undefined,
          pagePermissionsJson:
            body.pagePermissionsJson !== undefined
              ? (body.pagePermissionsJson as unknown as Prisma.InputJsonValue)
              : undefined,
          appointedAt: body.appointedAt ? new Date(body.appointedAt) : existing.appointedAt,
          sortOrder: body.sortOrder !== undefined ? body.sortOrder : existing.sortOrder,
          isActive: nextIsActive,
          deactivatedAt:
            body.isActive !== undefined
              ? body.isActive
                ? null
                : new Date()
              : existing.deactivatedAt,
        },
        include: {
          city: { select: { id: true, code: true, name: true } },
          user: {
            select: {
              id: true,
              fullName: true,
              email: true,
              mobileNumber: true,
              memberProfile: { select: { profilePhotoKey: true } },
            },
          },
        },
      });

      await this.syncRoleAndCityAssignment(tx, {
        userId: existing.userId,
        cityId: nextCityId || null,
        previousCityId: existing.cityId,
        roleCode: nextRoleCode,
        previousRoleCode: existing.roleCode,
        departmentCode: nextDepartmentCode,
        previousDepartmentCode: existing.departmentCode,
        roleTitle: designationEn,
        permissions: effectivePerms,
        isActive: nextIsActive,
        actorId: actor.id,
      });

      const historyActions: string[] = [];
      if (existing.cityId !== nextCityId) historyActions.push('CITY_CHANGED');
      if (existing.designationEn !== designationEn) historyActions.push('DESIGNATION_CHANGED');
      if (existing.roleCode !== nextRoleCode) historyActions.push('ROLE_CHANGED');
      if (existing.departmentCode !== nextDepartmentCode) historyActions.push('DEPARTMENT_TRANSFERRED');
      if (nextPermissions !== undefined || body.pagePermissionsJson !== undefined) {
        historyActions.push('PERMISSIONS_UPDATED');
      }
      if (existing.isActive !== nextIsActive) {
        historyActions.push(nextIsActive ? 'ACTIVATED' : 'DEACTIVATED');
      }
      if (historyActions.length === 0) historyActions.push('UPDATED');

      await tx.websiteAdminHistory.create({
        data: {
          websiteAdminId: id,
          action: historyActions.join('+'),
          previousCityId: existing.cityId,
          newCityId: nextCityId || null,
          previousRoleCode: existing.roleCode,
          newRoleCode: nextRoleCode,
          previousPermissionsJson: existing.permissionsJson ?? Prisma.JsonNull,
          newPermissionsJson:
            nextPermissions !== undefined
              ? nextPermissions
              : existing.permissionsJson ?? Prisma.JsonNull,
          reason: body.reason?.trim() || `Profile updated (${historyActions.join(', ')})`,
          actorId: actor.id,
        },
      });

      return saved;
    });

    await this.auditService.log({
      actorId: actor.id,
      action:
        existing.isActive !== nextIsActive
          ? nextIsActive
            ? 'WEBSITE_ADMIN_ACTIVATED'
            : 'WEBSITE_ADMIN_DEACTIVATED'
          : existing.cityId !== nextCityId
            ? 'WEBSITE_ADMIN_CITY_CHANGED'
            : 'WEBSITE_ADMIN_UPDATED',
      entityType: 'WebsiteAdmin',
      entityId: id,
      metadata: {
        cityId: nextCityId,
        previousCityId: existing.cityId,
        previousDesignation: existing.designationEn,
        newDesignation: designationEn,
        previousRoleCode: existing.roleCode,
        roleCode: nextRoleCode,
        previousDepartment: existing.departmentCode,
        departmentCode: nextDepartmentCode,
        isActive: nextIsActive,
        reason: body.reason?.trim() || null,
      },
    });

    return this.enrichProfile(updated);
  }

  async uploadPhoto(
    actor: AuthUserSummary,
    id: string,
    file: { buffer: Buffer; mimetype: string; originalname: string; size: number },
  ) {
    const existing = await this.prisma.websiteAdmin.findUnique({
      where: { id },
      include: { user: { select: { memberProfile: { select: { id: true, profilePhotoKey: true } } } } },
    });
    if (!existing) throw new NotFoundException('Website administrator profile not found.');

    this.storageService.validateUpload(file);
    this.storageService.inspectAndValidateImage(file.buffer, file.mimetype, {
      minWidth: 64,
      minHeight: 64,
    });

    const uploaded = await this.storageService.uploadPrivate(`website-admins/${id}`, file);
    const signedUrl = await this.storageService.getSignedDownloadUrl(uploaded.storageKey, 86400);

    const updated = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.websiteAdmin.update({
        where: { id },
        data: { photoKey: uploaded.storageKey, photoUrl: signedUrl },
        include: {
          city: { select: { id: true, code: true, name: true } },
          user: {
            select: {
              id: true,
              fullName: true,
              email: true,
              memberProfile: { select: { profilePhotoKey: true } },
            },
          },
        },
      });

      if (existing.user?.memberProfile?.id) {
        await tx.memberProfile.update({
          where: { id: existing.user.memberProfile.id },
          data: { profilePhotoKey: uploaded.storageKey },
        });
      }

      await tx.websiteAdminHistory.create({
        data: {
          websiteAdminId: id,
          action: 'PHOTO_UPDATED',
          reason: 'Administrator photograph uploaded/updated via Admin Portal',
          actorId: actor.id,
        },
      });
      return saved;
    });

    if (
      existing.photoKey &&
      existing.photoKey !== uploaded.storageKey
    ) {
      await this.storageService.deleteObject(existing.photoKey);
    }

    await this.auditService.log({
      actorId: actor.id,
      action: 'WEBSITE_ADMIN_PHOTO_UPDATED',
      entityType: 'WebsiteAdmin',
      entityId: id,
      metadata: { targetUserId: existing.userId, storageKey: uploaded.storageKey },
    });

    return this.enrichProfile(updated);
  }

  async removePhoto(actor: AuthUserSummary, id: string) {
    const existing = await this.prisma.websiteAdmin.findUnique({
      where: { id },
      include: { user: { select: { memberProfile: { select: { id: true, profilePhotoKey: true } } } } },
    });
    if (!existing) throw new NotFoundException('Website administrator profile not found.');

    const keysToDelete = Array.from(
      new Set(
        [existing.photoKey, existing.user?.memberProfile?.profilePhotoKey].filter(
          (k): k is string => Boolean(k),
        ),
      ),
    );

    await this.prisma.$transaction(async (tx) => {
      await tx.websiteAdmin.updateMany({
        where: { userId: existing.userId },
        data: { photoKey: null, photoUrl: null },
      });
      if (existing.user?.memberProfile?.id) {
        await tx.memberProfile.update({
          where: { id: existing.user.memberProfile.id },
          data: { profilePhotoKey: null },
        });
      }
      await tx.websiteAdminHistory.create({
        data: {
          websiteAdminId: id,
          action: 'PHOTO_REMOVED',
          reason: 'Administrator photograph removed by administrator',
          actorId: actor.id,
        },
      });
    });

    for (const key of keysToDelete) {
      await this.storageService.deleteObject(key);
    }

    await this.auditService.log({
      actorId: actor.id,
      action: 'WEBSITE_ADMIN_PHOTO_REMOVED',
      entityType: 'WebsiteAdmin',
      entityId: id,
      metadata: { targetUserId: existing.userId },
    });

    return { removed: true, photoUrl: null };
  }

  async replaceWebsiteAdmin(
    actor: AuthUserSummary,
    id: string,
    body: ReplaceWebsiteAdminInput,
  ) {
    const outgoing = await this.prisma.websiteAdmin.findUnique({
      where: { id },
      include: { city: true },
    });
    if (!outgoing) throw new NotFoundException('Outgoing website administrator profile not found.');

    const incomingUser = await this.prisma.user.findUnique({ where: { id: body.newUserId } });
    if (!incomingUser || incomingUser.deletedAt) {
      throw new NotFoundException('Replacement user not found.');
    }

    const nextRoleCode = body.roleCode || outgoing.roleCode;
    this.assertTargetManagementAllowed(actor, {
      targetUserId: incomingUser.id,
      existingRoleCode: outgoing.roleCode,
      nextRoleCode,
      changingPrivileges: true,
    });
    if (outgoing.userId === actor.id && !actor.roles.includes(RoleCode.SUPER_ADMIN)) {
      throw new ForbiddenException('Administrators cannot replace their own profile.');
    }
    if (outgoing.roleCode === RoleCode.SUPER_ADMIN && incomingUser.id !== outgoing.userId) {
      const activeSuperCount = await this.prisma.user.count({
        where: {
          isActive: true,
          deletedAt: null,
          userRoles: { some: { role: { code: RoleCode.SUPER_ADMIN } } },
        },
      });
      if (activeSuperCount <= 1 && nextRoleCode !== RoleCode.SUPER_ADMIN) {
        throw new BadRequestException('Cannot replace the last active Super Admin with a non-Super Admin.');
      }
    }
    const roleRecord = await this.prisma.role.findUnique({
      where: { code: nextRoleCode },
      include: { rolePermissions: { include: { permission: true } } },
    });
    if (!roleRecord) throw new BadRequestException(`Unknown role code: ${nextRoleCode}`);

    const cleanPerms =
      this.sanitizePermissions(body.permissionsJson) ??
      (Array.isArray(outgoing.permissionsJson)
        ? (outgoing.permissionsJson as string[])
        : roleRecord.rolePermissions.map((rp) => rp.permission.code));

    const designationEn = (body.designationEn || outgoing.designationEn).trim();
    const departmentCode = body.departmentCode || outgoing.departmentCode;
    const appointedAt = body.appointedAt ? new Date(body.appointedAt) : new Date();

    const result = await this.prisma.$transaction(async (tx) => {
      const createdIncoming = await tx.websiteAdmin.create({
        data: {
          userId: incomingUser.id,
          cityId: outgoing.cityId,
          tier: outgoing.tier,
          roleCode: nextRoleCode,
          departmentCode,
          fullName: (body.fullName || incomingUser.fullName).trim(),
          designationEn,
          designationGu: (body.designationGu || outgoing.designationGu).trim(),
          designationHi: (body.designationHi || outgoing.designationHi).trim(),
          responsibilityEn: body.responsibilityEn?.trim() || outgoing.responsibilityEn,
          responsibilityGu: body.responsibilityGu?.trim() || outgoing.responsibilityGu,
          responsibilityHi: body.responsibilityHi?.trim() || outgoing.responsibilityHi,
          permissionsJson: cleanPerms,
          appointedAt,
          isActive: true,
          sortOrder: outgoing.sortOrder,
          appointedById: actor.id,
        },
        include: {
          city: { select: { id: true, code: true, name: true } },
          user: { select: { id: true, fullName: true, email: true } },
        },
      });

      await tx.websiteAdmin.update({
        where: { id: outgoing.id },
        data: {
          isActive: false,
          deactivatedAt: new Date(),
          replacedById: createdIncoming.id,
        },
      });

      // Deactivate outgoing RBAC/City assignment
      await this.syncRoleAndCityAssignment(tx, {
        userId: outgoing.userId,
        cityId: outgoing.cityId,
        roleCode: outgoing.roleCode,
        departmentCode: outgoing.departmentCode,
        roleTitle: outgoing.designationEn,
        isActive: false,
        actorId: actor.id,
      });

      // Activate incoming RBAC/City assignment
      await this.syncRoleAndCityAssignment(tx, {
        userId: incomingUser.id,
        cityId: outgoing.cityId,
        roleCode: nextRoleCode,
        departmentCode,
        roleTitle: designationEn,
        permissions: cleanPerms,
        isActive: true,
        actorId: actor.id,
      });

      await tx.websiteAdminHistory.createMany({
        data: [
          {
            websiteAdminId: outgoing.id,
            action: 'REPLACED',
            previousCityId: outgoing.cityId,
            newCityId: outgoing.cityId,
            previousRoleCode: outgoing.roleCode,
            newRoleCode: nextRoleCode,
            reason: body.reason?.trim() || `Replaced by ${createdIncoming.fullName}`,
            actorId: actor.id,
          },
          {
            websiteAdminId: createdIncoming.id,
            action: 'APPOINTED',
            newCityId: outgoing.cityId,
            newRoleCode: nextRoleCode,
            newPermissionsJson: cleanPerms,
            reason: body.reason?.trim() || `Appointed replacing ${outgoing.fullName}`,
            actorId: actor.id,
          },
        ],
      });

      return createdIncoming;
    });

    await this.notifications.notifyUser({
      userId: incomingUser.id,
      type: 'WEBSITE_ADMIN_APPOINTED',
      title: `Appointed: ${designationEn}`,
      body: outgoing.city
        ? `You have replaced ${outgoing.fullName} as ${designationEn} for ${outgoing.city.name}.`
        : `You have been appointed as ${designationEn}.`,
      linkUrl: '/admin',
    });

    await this.auditService.log({
      actorId: actor.id,
      action: 'WEBSITE_ADMIN_REPLACED',
      entityType: 'WebsiteAdmin',
      entityId: outgoing.id,
      metadata: {
        outgoingUserId: outgoing.userId,
        incomingUserId: incomingUser.id,
        incomingProfileId: result.id,
        cityId: outgoing.cityId,
        reason: body.reason,
      },
    });

    return this.enrichProfile(result);
  }

  private classifyHistoryCategory(action: string): string {
    const u = action.toUpperCase();
    if (u.includes('CITY')) return 'CITY_TRANSFER';
    if (u.includes('PERMISSION')) return 'PERMISSION';
    if (u.includes('ROLE') || u.includes('REPLACED') || u.includes('APPOINTED')) return 'ROLE';
    if (
      u.includes('PASSWORD') ||
      u.includes('SESSION') ||
      u.includes('LOGIN') ||
      u.includes('ACTIVATED') ||
      u.includes('DEACTIVATED') ||
      u.includes('SECURITY') ||
      u.includes('LOCK')
    ) {
      return 'SECURITY';
    }
    if (
      u.includes('PHOTO') ||
      u.includes('DESIGNATION') ||
      u.includes('UPDATED') ||
      u.includes('PROFILE') ||
      u.includes('DEPARTMENT')
    ) {
      return 'PROFILE';
    }
    return 'ACTIVITY';
  }

  async getWebsiteAdminDetail(id: string) {
    const admin = await this.prisma.websiteAdmin.findUnique({
      where: { id },
      include: {
        city: { select: { id: true, code: true, name: true, state: true, isFallbackCentral: true } },
        reportingTo: { select: { id: true, fullName: true, email: true } },
        appointedBy: { select: { id: true, fullName: true, email: true } },
        user: {
          select: {
            id: true,
            email: true,
            fullName: true,
            mobileNumber: true,
            emailVerified: true,
            isActive: true,
            failedLoginAttempts: true,
            lockedUntil: true,
            lastLoginAt: true,
            createdAt: true,
            deactivatedAt: true,
            memberProfile: {
              select: {
                id: true,
                memberNumber: true,
                profilePhotoKey: true,
                mobileNumber: true,
                city: true,
                bio: true,
                createdAt: true,
                verificationStatus: true,
                addresses: { where: { isPrimary: true }, take: 1 },
              },
            },
            userRoles: { include: { role: { select: { code: true, name: true } } } },
          },
        },
      },
    });
    if (!admin) throw new NotFoundException('Website administrator profile not found.');

    const [enriched, lastPasswordAudit, cities, roles, reportingCandidates] = await Promise.all([
      this.enrichProfile(admin),
      this.prisma.auditLog.findFirst({
        where: {
          OR: [{ entityId: admin.userId }, { actorId: admin.userId }],
          action: {
            in: [
              'AUTH_PASSWORD_CHANGED',
              'AUTH_PASSWORD_RESET',
              'ADMIN_FORCE_PASSWORD_CHANGE',
              'ADMIN_PASSWORD_RESET_SENT',
            ],
          },
        },
        orderBy: { createdAt: 'desc' },
        select: { createdAt: true, action: true },
      }),
      this.prisma.city.findMany({
        where: { isActive: true },
        orderBy: [{ isFallbackCentral: 'desc' }, { name: 'asc' }],
        select: { id: true, code: true, name: true, state: true },
      }),
      this.prisma.role.findMany({
        include: { rolePermissions: { include: { permission: true } } },
        orderBy: { code: 'asc' },
      }),
      this.prisma.user.findMany({
        where: {
          isActive: true,
          deletedAt: null,
          id: { not: admin.userId },
          userRoles: {
            some: {
              role: {
                code: {
                  in: [
                    RoleCode.SUPER_ADMIN,
                    RoleCode.MAIN_ADMIN,
                    RoleCode.STATE_ADMIN,
                    RoleCode.CITY_ADMIN,
                  ],
                },
              },
            },
          },
        },
        select: { id: true, fullName: true, email: true },
        orderBy: { fullName: 'asc' },
      }),
    ]);

    const addr = admin.user.memberProfile?.addresses?.[0] || null;
    const effectivePerms = Array.isArray(admin.permissionsJson)
      ? (admin.permissionsJson as string[])
      : [];

    return {
      id: admin.id,
      userId: admin.userId,
      photoUrl: enriched.photoUrl,
      photoKey: admin.photoKey || admin.user.memberProfile?.profilePhotoKey || null,
      fullName: admin.fullName,
      designationEn: admin.designationEn,
      designationGu: admin.designationGu,
      designationHi: admin.designationHi,
      tier: admin.tier,
      roleCode: admin.roleCode,
      roles: admin.user.userRoles.map((ur) => ur.role.code),
      departmentCode: admin.departmentCode,
      city: admin.city,
      cityId: admin.cityId,
      isActive: admin.isActive && admin.user.isActive,
      adminActive: admin.isActive,
      userActive: admin.user.isActive,
      appointedAt: admin.appointedAt,
      joinedAt: admin.user.memberProfile?.createdAt || admin.user.createdAt,
      deactivatedAt: admin.deactivatedAt,
      responsibilityEn: admin.responsibilityEn,
      biography: admin.biography || admin.user.memberProfile?.bio || null,
      reportingTo: admin.reportingTo,
      reportingToUserId: admin.reportingToUserId,
      appointedBy: admin.appointedBy,
      replacedById: admin.replacedById,
      permissionsCount: effectivePerms.length,
      personal: {
        fullName: admin.fullName,
        memberId: admin.user.memberProfile?.id || null,
        memberNumber: admin.user.memberProfile?.memberNumber || null,
        email: admin.user.email,
        mobileNumber: admin.user.mobileNumber || admin.user.memberProfile?.mobileNumber || null,
        address: addr
          ? [addr.addressLine1, addr.addressLine2, addr.city, addr.district, addr.state, addr.postalCode]
              .filter(Boolean)
              .join(', ')
          : null,
        city: admin.city?.name || addr?.city || admin.user.memberProfile?.city || null,
        state: addr?.state || admin.city?.state || 'Gujarat',
        photoUrl: enriched.photoUrl,
        verificationStatus: admin.user.memberProfile?.verificationStatus || null,
      },
      account: {
        username:
          admin.user.memberProfile?.memberNumber ||
          admin.user.email.split('@')[0] ||
          admin.userId.slice(0, 8),
        loginEmail: admin.user.email,
        emailVerified: admin.user.emailVerified,
        createdAt: admin.user.createdAt,
        lastLoginAt: admin.user.lastLoginAt,
        lastPasswordChangeAt: lastPasswordAudit?.createdAt || null,
        failedLoginAttempts: admin.user.failedLoginAttempts,
        lockedUntil: admin.user.lockedUntil,
        twoFactorSupported: false,
        twoFactorEnabled: false,
      },
      options: {
        cities,
        roles: roles.map((r) => ({
          id: r.id,
          code: r.code,
          name: r.name,
          permissionCodes: r.rolePermissions.map((rp) => rp.permission.code),
        })),
        reportingCandidates,
      },
    };
  }

  async getAdminPermissionsDetail(id: string) {
    const admin = await this.prisma.websiteAdmin.findUnique({
      where: { id },
      include: {
        city: { select: { id: true, code: true, name: true } },
        user: {
          select: {
            id: true,
            email: true,
            fullName: true,
            memberProfile: { select: { profilePhotoKey: true } },
          },
        },
      },
    });
    if (!admin) throw new NotFoundException('Website administrator profile not found.');

    const [enriched, roleRecord, historyRows, auditRows] = await Promise.all([
      this.enrichProfile(admin),
      this.prisma.role.findUnique({
        where: { code: admin.roleCode },
        include: { rolePermissions: { include: { permission: true } } },
      }),
      this.prisma.websiteAdminHistory.findMany({
        where: {
          websiteAdminId: id,
          action: { contains: 'PERMISSION' },
        },
        include: { actor: { select: { id: true, fullName: true, email: true } } },
        orderBy: { createdAt: 'desc' },
        take: 25,
      }),
      this.prisma.auditLog.findMany({
        where: {
          entityId: id,
          action: { contains: 'PERMISSION' },
        },
        include: { actor: { select: { id: true, fullName: true, email: true } } },
        orderBy: { createdAt: 'desc' },
        take: 25,
      }),
    ]);

    const roleDefaultPerms = roleRecord
      ? roleRecord.rolePermissions.map((rp) => rp.permission.code)
      : [];

    const assignedPerms = Array.isArray(admin.permissionsJson)
      ? (admin.permissionsJson as string[])
      : roleDefaultPerms;

    const existingMatrix =
      admin.pagePermissionsJson && typeof admin.pagePermissionsJson === 'object'
        ? (admin.pagePermissionsJson as PagePermissionMatrix)
        : null;

    const pagePermissions = buildPagePermissionMatrix({
      departmentCode: admin.departmentCode,
      permissionCodes: assignedPerms,
      explicitMatrix: existingMatrix,
      isSuperAdmin: admin.roleCode === RoleCode.SUPER_ADMIN,
    });

    const inheritedMatrix = buildPagePermissionMatrix({
      departmentCode: admin.departmentCode,
      permissionCodes: roleDefaultPerms,
      isSuperAdmin: admin.roleCode === RoleCode.SUPER_ADMIN,
    });

    const isSuperAdmin = admin.roleCode === RoleCode.SUPER_ADMIN;
    const isMainAdmin = admin.tier === WebsiteAdminTier.MAIN_WEBSITE_ADMIN;

    return {
      profile: {
        id: admin.id,
        userId: admin.userId,
        fullName: admin.fullName,
        designationEn: admin.designationEn,
        email: admin.user.email,
        photoUrl: enriched.photoUrl,
        roleCode: admin.roleCode,
        roleName: roleRecord?.name || admin.roleCode,
        tier: admin.tier,
        departmentCode: admin.departmentCode,
        city: admin.city,
        isActive: admin.isActive,
      },
      isSuperAdmin,
      cityRestriction: isMainAdmin || isSuperAdmin
        ? 'Platform-Wide (No City Restriction)'
        : admin.city
          ? `Restricted to ${admin.city.name}`
          : 'Unassigned City',
      departmentRestriction:
        admin.departmentCode === CityDepartmentCode.ALL
          ? 'All City Departments'
          : `Scoped to ${admin.departmentCode} Department`,
      inheritedPermissionCodes: roleDefaultPerms,
      assignedPermissionCodes: assignedPerms,
      customGrantedCodes: assignedPerms.filter((p) => !roleDefaultPerms.includes(p)),
      customRestrictedCodes: roleDefaultPerms.filter((p) => !assignedPerms.includes(p)),
      pagePermissions,
      inheritedMatrix,
      permissionHistory: historyRows,
      permissionAuditLogs: auditRows,
    };
  }

  async updateAdminPermissions(
    actor: AuthUserSummary,
    id: string,
    body: { pagePermissionsJson: PagePermissionMatrix; departmentCode?: string; reason?: string },
  ) {
    const existing = await this.prisma.websiteAdmin.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Website administrator profile not found.');

    this.assertCanModifySensitivePrivileges(actor, existing.userId, true);
    if (
      (existing.roleCode === RoleCode.SUPER_ADMIN || existing.roleCode === RoleCode.MAIN_ADMIN) &&
      !actor.roles.includes(RoleCode.SUPER_ADMIN)
    ) {
      throw new ForbiddenException('Only a Super Admin can modify permissions for Super/Main Administrators.');
    }

    const derived = deriveBackendPermissionsFromMatrix(body.pagePermissionsJson, true);
    const cleanPerms = this.sanitizePermissions(derived) ?? [];
    const nextDepartmentCode =
      (body.departmentCode as CityDepartmentCode | undefined) ?? existing.departmentCode;

    await this.prisma.$transaction(async (tx) => {
      await tx.websiteAdmin.update({
        where: { id },
        data: {
          departmentCode: nextDepartmentCode,
          permissionsJson: cleanPerms,
          pagePermissionsJson: body.pagePermissionsJson as unknown as Prisma.InputJsonValue,
        },
      });

      await this.syncRoleAndCityAssignment(tx, {
        userId: existing.userId,
        cityId: existing.cityId,
        roleCode: existing.roleCode,
        departmentCode: nextDepartmentCode,
        previousDepartmentCode: existing.departmentCode,
        roleTitle: existing.designationEn,
        permissions: cleanPerms,
        isActive: existing.isActive,
        actorId: actor.id,
      });

      await tx.websiteAdminHistory.create({
        data: {
          websiteAdminId: id,
          action: 'PERMISSIONS_UPDATED',
          previousCityId: existing.cityId,
          newCityId: existing.cityId,
          previousRoleCode: existing.roleCode,
          newRoleCode: existing.roleCode,
          previousPermissionsJson: existing.permissionsJson ?? Prisma.JsonNull,
          newPermissionsJson: cleanPerms,
          reason: body.reason?.trim() || 'Permissions matrix updated via Admin Permissions console',
          actorId: actor.id,
        },
      });
    });

    await this.auditService.log({
      actorId: actor.id,
      action: 'WEBSITE_ADMIN_PERMISSIONS_UPDATED',
      entityType: 'WebsiteAdmin',
      entityId: id,
      metadata: {
        targetUserId: existing.userId,
        previousPermissions: existing.permissionsJson,
        newPermissions: cleanPerms,
        departmentCode: nextDepartmentCode,
        reason: body.reason?.trim() || null,
      },
    });

    return this.getAdminPermissionsDetail(id);
  }

  async resetAdminPermissionsToDefaults(
    actor: AuthUserSummary,
    id: string,
    reason?: string,
  ) {
    const existing = await this.prisma.websiteAdmin.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Website administrator profile not found.');

    this.assertCanModifySensitivePrivileges(actor, existing.userId, true);
    this.assertTargetManagementAllowed(actor, {
      targetUserId: existing.userId,
      existingRoleCode: existing.roleCode,
      changingPrivileges: true,
    });

    const roleRecord = await this.prisma.role.findUnique({
      where: { code: existing.roleCode },
      include: { rolePermissions: { include: { permission: true } } },
    });
    const roleDefaultPerms = roleRecord
      ? roleRecord.rolePermissions.map((rp) => rp.permission.code)
      : [];

    const defaultMatrix = buildPagePermissionMatrix({
      departmentCode: existing.departmentCode,
      permissionCodes: roleDefaultPerms,
      isSuperAdmin: existing.roleCode === RoleCode.SUPER_ADMIN,
    });

    await this.prisma.$transaction(async (tx) => {
      await tx.websiteAdmin.update({
        where: { id },
        data: {
          permissionsJson: roleDefaultPerms,
          pagePermissionsJson: defaultMatrix as unknown as Prisma.InputJsonValue,
        },
      });

      await this.syncRoleAndCityAssignment(tx, {
        userId: existing.userId,
        cityId: existing.cityId,
        roleCode: existing.roleCode,
        departmentCode: existing.departmentCode,
        roleTitle: existing.designationEn,
        permissions: roleDefaultPerms,
        isActive: existing.isActive,
        actorId: actor.id,
      });

      await tx.websiteAdminHistory.create({
        data: {
          websiteAdminId: id,
          action: 'PERMISSIONS_RESET_TO_DEFAULTS',
          previousCityId: existing.cityId,
          newCityId: existing.cityId,
          previousRoleCode: existing.roleCode,
          newRoleCode: existing.roleCode,
          previousPermissionsJson: existing.permissionsJson ?? Prisma.JsonNull,
          newPermissionsJson: roleDefaultPerms,
          reason: reason?.trim() || `Permissions reset to ${existing.roleCode} role defaults`,
          actorId: actor.id,
        },
      });
    });

    await this.auditService.log({
      actorId: actor.id,
      action: 'WEBSITE_ADMIN_PERMISSIONS_RESET',
      entityType: 'WebsiteAdmin',
      entityId: id,
      metadata: {
        targetUserId: existing.userId,
        roleCode: existing.roleCode,
        reason: reason?.trim() || 'Reset to role defaults',
      },
    });

    return this.getAdminPermissionsDetail(id);
  }

  async getAdminHistoryAndActivity(id: string, category?: string) {
    const profileRaw = await this.prisma.websiteAdmin.findUnique({
      where: { id },
      include: {
        city: { select: { id: true, code: true, name: true } },
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
            lastLoginAt: true,
            memberProfile: { select: { id: true, profilePhotoKey: true } },
          },
        },
      },
    });
    if (!profileRaw) throw new NotFoundException('Website administrator profile not found.');

    const targetEntityIds = [id, profileRaw.userId];
    if (profileRaw.user.memberProfile?.id) {
      targetEntityIds.push(profileRaw.user.memberProfile.id);
    }

    const [profile, histories, actorLogs, targetAuditLogs, allCities] = await Promise.all([
      this.enrichProfile(profileRaw),
      this.prisma.websiteAdminHistory.findMany({
        where: { websiteAdminId: id },
        include: { actor: { select: { id: true, fullName: true, email: true } } },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.auditLog.findMany({
        where: { actorId: profileRaw.userId },
        include: { actor: { select: { id: true, fullName: true, email: true } } },
        orderBy: { createdAt: 'desc' },
        take: 40,
      }),
      this.prisma.auditLog.findMany({
        where: {
          entityId: { in: targetEntityIds },
        },
        include: { actor: { select: { id: true, fullName: true, email: true } } },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
      this.prisma.city.findMany({ select: { id: true, name: true } }),
    ]);

    const cityMap = new Map(allCities.map((c) => [c.id, c.name]));

    const formattedHistories = histories.map((h) => ({
      ...h,
      previousCityName: h.previousCityId ? cityMap.get(h.previousCityId) || null : null,
      newCityName: h.newCityId ? cityMap.get(h.newCityId) || null : null,
    }));

    const seenAuditIds = new Set<string>();
    const combinedAudit = [...targetAuditLogs, ...actorLogs].filter((a) => {
      if (seenAuditIds.has(a.id)) return false;
      seenAuditIds.add(a.id);
      return true;
    });

    const timeline = [
      ...formattedHistories.map((h) => ({
        id: `wh-${h.id}`,
        source: 'APPOINTMENT_HISTORY' as const,
        category: this.classifyHistoryCategory(h.action),
        action: h.action,
        description: h.reason || h.action.replace(/_/g, ' '),
        previousValue:
          h.previousCityName && h.previousCityName !== h.newCityName
            ? h.previousCityName
            : h.previousRoleCode && h.previousRoleCode !== h.newRoleCode
              ? h.previousRoleCode
              : Array.isArray(h.previousPermissionsJson)
                ? `${(h.previousPermissionsJson as string[]).length} permission(s)`
                : null,
        updatedValue:
          h.newCityName && h.previousCityName !== h.newCityName
            ? h.newCityName
            : h.newRoleCode && h.previousRoleCode !== h.newRoleCode
              ? h.newRoleCode
              : Array.isArray(h.newPermissionsJson)
                ? `${(h.newPermissionsJson as string[]).length} permission(s)`
                : null,
        actor: h.actor,
        createdAt: h.createdAt,
      })),
      ...combinedAudit.map((a) => {
        const meta = (a.metadata || {}) as Record<string, unknown>;
        return {
          id: `al-${a.id}`,
          source: 'AUDIT_LOG' as const,
          category: this.classifyHistoryCategory(a.action),
          action: a.action,
          description:
            typeof meta.reason === 'string' && meta.reason
              ? meta.reason
              : `${a.action.replace(/_/g, ' ')} (${a.entityType})`,
          previousValue:
            typeof meta.previousDesignation === 'string'
              ? meta.previousDesignation
              : typeof meta.previousRoleCode === 'string'
                ? meta.previousRoleCode
                : null,
          updatedValue:
            typeof meta.newDesignation === 'string'
              ? meta.newDesignation
              : typeof meta.roleCode === 'string'
                ? meta.roleCode
                : null,
          actor: a.actor,
          createdAt: a.createdAt,
        };
      }),
    ]
      .filter((entry) => !category || category === 'ALL' || entry.category === category)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    return {
      profile,
      histories: formattedHistories,
      activityLogs: actorLogs,
      timeline,
    };
  }

  async listAllAdminHistories(opts: { category?: string; search?: string; limit?: number }) {
    const limit = Math.min(Math.max(opts.limit || 60, 1), 150);
    const [histories, allCities] = await Promise.all([
      this.prisma.websiteAdminHistory.findMany({
        include: {
          actor: { select: { id: true, fullName: true, email: true } },
          websiteAdmin: {
            select: {
              id: true,
              fullName: true,
              designationEn: true,
              roleCode: true,
              city: { select: { name: true } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: limit,
      }),
      this.prisma.city.findMany({ select: { id: true, name: true } }),
    ]);

    const cityMap = new Map(allCities.map((c) => [c.id, c.name]));
    const items = histories
      .map((h) => ({
        id: h.id,
        websiteAdminId: h.websiteAdminId,
        adminName: h.websiteAdmin?.fullName || 'Administrator',
        adminDesignation: h.websiteAdmin?.designationEn || '—',
        adminCity: h.websiteAdmin?.city?.name || 'Platform-Wide',
        action: h.action,
        category: this.classifyHistoryCategory(h.action),
        previousCityName: h.previousCityId ? cityMap.get(h.previousCityId) || null : null,
        newCityName: h.newCityId ? cityMap.get(h.newCityId) || null : null,
        previousRoleCode: h.previousRoleCode,
        newRoleCode: h.newRoleCode,
        reason: h.reason,
        actor: h.actor,
        createdAt: h.createdAt,
      }))
      .filter((item) => {
        if (opts.category && opts.category !== 'ALL' && item.category !== opts.category) {
          return false;
        }
        if (opts.search?.trim()) {
          const q = opts.search.trim().toLowerCase();
          return (
            item.adminName.toLowerCase().includes(q) ||
            item.action.toLowerCase().includes(q) ||
            (item.reason || '').toLowerCase().includes(q) ||
            (item.actor?.fullName || '').toLowerCase().includes(q)
          );
        }
        return true;
      });

    return { items };
  }

  async getAdminSecurityDetail(id: string) {
    const admin = await this.prisma.websiteAdmin.findUnique({
      where: { id },
      include: {
        city: { select: { id: true, name: true } },
        user: {
          select: {
            id: true,
            email: true,
            fullName: true,
            emailVerified: true,
            isActive: true,
            deactivatedAt: true,
            failedLoginAttempts: true,
            lockedUntil: true,
            lastLoginAt: true,
            createdAt: true,
            memberProfile: { select: { memberNumber: true, profilePhotoKey: true } },
          },
        },
      },
    });
    if (!admin) throw new NotFoundException('Website administrator profile not found.');

    const [enriched, activeSessions, securityEvents, lastPasswordAudit] = await Promise.all([
      this.enrichProfile(admin),
      this.prisma.userSession.findMany({
        where: { userId: admin.userId, revokedAt: null, expiresAt: { gt: new Date() } },
        select: { id: true, userAgent: true, ipAddress: true, createdAt: true, expiresAt: true },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.auditLog.findMany({
        where: {
          OR: [{ actorId: admin.userId }, { entityId: admin.userId }, { entityId: id }],
          action: {
            in: [
              'AUTH_LOGIN_SUCCESS',
              'AUTH_LOGIN_FAILED',
              'AUTH_PASSWORD_CHANGED',
              'AUTH_PASSWORD_RESET',
              'ADMIN_PASSWORD_RESET_SENT',
              'ADMIN_FORCE_PASSWORD_CHANGE',
              'ADMIN_SESSIONS_REVOKED',
              'WEBSITE_ADMIN_ACTIVATED',
              'WEBSITE_ADMIN_DEACTIVATED',
            ],
          },
        },
        include: { actor: { select: { id: true, fullName: true, email: true } } },
        orderBy: { createdAt: 'desc' },
        take: 25,
      }),
      this.prisma.auditLog.findFirst({
        where: {
          OR: [{ entityId: admin.userId }, { actorId: admin.userId }],
          action: {
            in: ['AUTH_PASSWORD_CHANGED', 'AUTH_PASSWORD_RESET', 'ADMIN_FORCE_PASSWORD_CHANGE'],
          },
        },
        orderBy: { createdAt: 'desc' },
        select: { createdAt: true },
      }),
    ]);

    return {
      profile: {
        id: admin.id,
        userId: admin.userId,
        fullName: admin.fullName,
        designationEn: admin.designationEn,
        roleCode: admin.roleCode,
        photoUrl: enriched.photoUrl,
        city: admin.city,
        isActive: admin.isActive && admin.user.isActive,
      },
      security: {
        loginEmail: admin.user.email,
        username:
          admin.user.memberProfile?.memberNumber ||
          admin.user.email.split('@')[0] ||
          admin.userId.slice(0, 8),
        accountStatus: admin.isActive && admin.user.isActive ? 'ACTIVE' : 'DISABLED',
        adminProfileActive: admin.isActive,
        userAccountActive: admin.user.isActive,
        emailVerified: admin.user.emailVerified,
        lastLoginAt: admin.user.lastLoginAt,
        failedLoginAttempts: admin.user.failedLoginAttempts,
        lockedUntil: admin.user.lockedUntil,
        passwordLastChangedAt: lastPasswordAudit?.createdAt || null,
        twoFactorSupported: false,
        twoFactorEnabled: false,
        accountCreatedAt: admin.user.createdAt,
        activeSessions,
        securityEvents,
      },
    };
  }

  private async issueAdminResetOtp(user: {
    id: string;
    email: string;
    preferredLanguage: string;
  }) {
    const code = crypto.randomInt(100000, 999999).toString();
    const codeHash = crypto.createHash('sha256').update(code).digest('hex');

    await this.prisma.$transaction(async (tx) => {
      await tx.emailVerification.updateMany({
        where: { userId: user.id, purpose: OtpPurpose.PASSWORD_RESET, consumedAt: null },
        data: { consumedAt: new Date() },
      });
      await tx.emailVerification.create({
        data: {
          userId: user.id,
          email: user.email,
          purpose: OtpPurpose.PASSWORD_RESET,
          codeHash,
          maxAttempts: 5,
          expiresAt: new Date(Date.now() + 15 * 60 * 1000),
        },
      });
    });

    await this.mailService.sendOtpEmail(
      user.email,
      code,
      (user.preferredLanguage as LocaleCode) || LocaleCode.EN,
      OtpPurpose.PASSWORD_RESET,
    );
  }

  async sendPasswordResetForAdmin(actor: AuthUserSummary, id: string) {
    const existing = await this.prisma.websiteAdmin.findUnique({
      where: { id },
      include: { user: { select: { id: true, email: true, preferredLanguage: true, deletedAt: true } } },
    });
    if (!existing || existing.user.deletedAt) {
      throw new NotFoundException('Administrator account not found.');
    }
    this.assertCanModifySensitivePrivileges(actor, existing.userId, false);
    this.assertTargetManagementAllowed(actor, {
      targetUserId: existing.userId,
      existingRoleCode: existing.roleCode,
    });

    await this.issueAdminResetOtp(existing.user);

    await this.prisma.websiteAdminHistory.create({
      data: {
        websiteAdminId: id,
        action: 'PASSWORD_RESET_SENT',
        reason: `Secure password reset instructions sent to ${existing.user.email}`,
        actorId: actor.id,
      },
    });

    await this.auditService.log({
      actorId: actor.id,
      action: 'ADMIN_PASSWORD_RESET_SENT',
      entityType: 'User',
      entityId: existing.userId,
      metadata: { websiteAdminId: id, email: existing.user.email },
    });

    return { sent: true, email: existing.user.email };
  }

  async forcePasswordChangeForAdmin(actor: AuthUserSummary, id: string) {
    const existing = await this.prisma.websiteAdmin.findUnique({
      where: { id },
      include: { user: { select: { id: true, email: true, preferredLanguage: true, deletedAt: true } } },
    });
    if (!existing || existing.user.deletedAt) {
      throw new NotFoundException('Administrator account not found.');
    }
    this.assertCanModifySensitivePrivileges(actor, existing.userId, false);
    this.assertTargetManagementAllowed(actor, {
      targetUserId: existing.userId,
      existingRoleCode: existing.roleCode,
    });

    await this.prisma.userSession.updateMany({
      where: { userId: existing.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    await this.issueAdminResetOtp(existing.user);

    await this.notifications.notifyUser({
      userId: existing.userId,
      type: 'SECURITY_PASSWORD_RESET',
      title: 'Password Change Required',
      body: 'An authorized Super Administrator initiated a mandatory password reset on your account. Check your registered email for your verification code.',
      linkUrl: '/forgot-password',
    });

    await this.prisma.websiteAdminHistory.create({
      data: {
        websiteAdminId: id,
        action: 'FORCE_PASSWORD_CHANGE',
        reason: 'Super Admin enforced password reset and revoked active sessions',
        actorId: actor.id,
      },
    });

    await this.auditService.log({
      actorId: actor.id,
      action: 'ADMIN_FORCE_PASSWORD_CHANGE',
      entityType: 'User',
      entityId: existing.userId,
      metadata: { websiteAdminId: id, sessionsRevoked: true },
    });

    return { forced: true, sessionsRevoked: true, resetEmailSent: true };
  }

  async revokeAdminSessions(actor: AuthUserSummary, id: string) {
    const existing = await this.prisma.websiteAdmin.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Website administrator profile not found.');

    this.assertCanModifySensitivePrivileges(actor, existing.userId, false);
    this.assertTargetManagementAllowed(actor, {
      targetUserId: existing.userId,
      existingRoleCode: existing.roleCode,
    });

    const res = await this.prisma.userSession.updateMany({
      where: { userId: existing.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    await this.prisma.websiteAdminHistory.create({
      data: {
        websiteAdminId: id,
        action: 'SESSIONS_REVOKED',
        reason: `Revoked ${res.count} active session(s)`,
        actorId: actor.id,
      },
    });

    await this.auditService.log({
      actorId: actor.id,
      action: 'ADMIN_SESSIONS_REVOKED',
      entityType: 'User',
      entityId: existing.userId,
      metadata: { websiteAdminId: id, revokedCount: res.count },
    });

    return { revokedCount: res.count };
  }

  async deleteWebsiteAdmin(actor: AuthUserSummary, id: string) {
    const existing = await this.prisma.websiteAdmin.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Website administrator profile not found.');

    this.assertTargetManagementAllowed(actor, {
      targetUserId: existing.userId,
      existingRoleCode: existing.roleCode,
      changingPrivileges: true,
    });
    if (existing.userId === actor.id) {
      throw new ForbiddenException('You cannot remove your own administrator profile.');
    }
    if (existing.roleCode === RoleCode.SUPER_ADMIN) {
      const activeSuperCount = await this.prisma.user.count({
        where: {
          isActive: true,
          deletedAt: null,
          userRoles: { some: { role: { code: RoleCode.SUPER_ADMIN } } },
        },
      });
      if (activeSuperCount <= 1) {
        throw new BadRequestException('Cannot remove the last active Super Admin.');
      }
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.websiteAdmin.delete({ where: { id } });
      await this.syncRoleAndCityAssignment(tx, {
        userId: existing.userId,
        cityId: existing.cityId,
        roleCode: existing.roleCode,
        departmentCode: existing.departmentCode,
        roleTitle: existing.designationEn,
        isActive: false,
        actorId: actor.id,
      });
    });

    await this.auditService.log({
      actorId: actor.id,
      action: 'WEBSITE_ADMIN_REMOVED',
      entityType: 'WebsiteAdmin',
      entityId: id,
      metadata: {
        removedUserId: existing.userId,
        fullName: existing.fullName,
        cityId: existing.cityId,
        roleCode: existing.roleCode,
      },
    });

    return { removed: true };
  }

  async completeAdminOnboarding(actor: AuthUserSummary, body: unknown) {
    const isAdminUser = (actor.roles || []).some(
      (r) => r !== RoleCode.MEMBER && r !== RoleCode.VOLUNTEER && r !== RoleCode.EMPLOYER,
    );
    if (!isAdminUser) {
      throw new ForbiddenException('Administrative access is required.');
    }

    const parsed = adminOnboardingCompleteSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: 'Invalid admin onboarding input.',
        errors: parsed.error.flatten().fieldErrors,
      });
    }
    const data = parsed.data;
    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      await tx.websiteAdmin.updateMany({
        where: { userId: actor.id, isActive: true },
        data: {
          ...(data.fullName ? { fullName: data.fullName } : {}),
          ...(data.designationEn ? { designationEn: data.designationEn } : {}),
          ...(data.designationGu !== undefined ? { designationGu: data.designationGu } : {}),
          ...(data.designationHi !== undefined ? { designationHi: data.designationHi } : {}),
          onboardingCompleted: true,
          onboardingCompletedAt: now,
        },
      });

      const userUpdate: Prisma.UserUpdateInput = {};
      if (data.fullName) userUpdate.fullName = data.fullName;
      if (data.mobileNumber !== undefined) {
        userUpdate.mobileNumber = data.mobileNumber || null;
      }
      if (Object.keys(userUpdate).length > 0) {
        await tx.user.update({ where: { id: actor.id }, data: userUpdate });
      }
    });

    await this.auditService.log({
      actorId: actor.id,
      action: 'WEBSITE_ADMIN_ONBOARDING_COMPLETED',
      entityType: 'User',
      entityId: actor.id,
    });

    return { completed: true };
  }
}
