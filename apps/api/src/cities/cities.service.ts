import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { CityDepartmentCode, Prisma } from '@prisma/client';
import * as crypto from 'crypto';
import { AuthUserSummary, PERMISSIONS, RoleCode } from '@babar/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.module';
import { NotificationService } from '../notifications/notifications.service';

export type ResolvedCityRoute = {
  originalCityName: string | null;
  cityId: string | null;
  assignedCityId: string | null;
  assignedCityName: string | null;
  assignedAdminId: string | null;
  isFallbackAssigned: boolean;
  notifyUserIds: string[];
};

const GLOBAL_CITY_ROLES: RoleCode[] = [
  RoleCode.SUPER_ADMIN,
  RoleCode.MAIN_ADMIN,
  RoleCode.STATE_ADMIN,
  RoleCode.CEO,
];

const LEGACY_FUNCTIONAL_ADMIN_ROLES: RoleCode[] = [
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
];

const ASSIGNABLE_CITY_ROLES = new Set<RoleCode>([
  RoleCode.CITY_ADMIN,
  RoleCode.ASSISTANT_CITY_ADMIN,
  RoleCode.CITY_DEPARTMENT_MANAGER,
  RoleCode.CITY_STAFF,
]);

const VALID_PERMISSION_SET = new Set<string>(Object.values(PERMISSIONS));

@Injectable()
export class CityRoutingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly notifications: NotificationService,
  ) {}

  async listPublicCities() {
    return this.prisma.city.findMany({
      where: { isActive: true },
      orderBy: [{ isFallbackCentral: 'desc' }, { name: 'asc' }],
      select: {
        id: true,
        code: true,
        name: true,
        state: true,
        district: true,
        isFallbackCentral: true,
      },
    });
  }

  getAdminScope(
    actor: AuthUserSummary,
    departmentCode?: CityDepartmentCode,
  ): { isGlobal: boolean; allowedCityIds: string[] } {
    if (actor.roles.some((r) => GLOBAL_CITY_ROLES.includes(r))) {
      return { isGlobal: true, allowedCityIds: [] };
    }
    const assignments = actor.cityAssignments || [];
    if (assignments.length > 0) {
      const matched = assignments.filter(
        (a) =>
          a.departmentCode === 'ALL' ||
          !departmentCode ||
          departmentCode === 'ALL' ||
          a.departmentCode === departmentCode,
      );
      return {
        isGlobal: false,
        allowedCityIds: Array.from(new Set(matched.map((m) => m.cityId))),
      };
    }
    // City-specific roles without active assignments have zero city scope
    if (
      actor.roles.some((r) =>
        [
          RoleCode.CITY_ADMIN,
          RoleCode.ASSISTANT_CITY_ADMIN,
          RoleCode.CITY_DEPARTMENT_MANAGER,
          RoleCode.CITY_STAFF,
        ].includes(r),
      )
    ) {
      return { isGlobal: false, allowedCityIds: [] };
    }
    // Preserve compatibility only for explicit legacy functional admin roles without city restrictions
    if (actor.roles.some((r) => LEGACY_FUNCTIONAL_ADMIN_ROLES.includes(r))) {
      return { isGlobal: true, allowedCityIds: [] };
    }
    // Fail closed for MEMBER, VOLUNTEER, EMPLOYER, or any unrecognized role
    return { isGlobal: false, allowedCityIds: [] };
  }

  private assertGlobalCityAdmin(actor: AuthUserSummary, message: string): void {
    if (!actor.roles.some((r) => GLOBAL_CITY_ROLES.includes(r))) {
      throw new ForbiddenException(message);
    }
  }

  assertCityAccess(
    actor: AuthUserSummary,
    assignedCityId: string | null | undefined,
    departmentCode?: CityDepartmentCode,
  ): void {
    const scope = this.getAdminScope(actor, departmentCode);
    if (scope.isGlobal) return;
    if (!assignedCityId || !scope.allowedCityIds.includes(assignedCityId)) {
      throw new ForbiddenException(
        'Access denied: this record belongs to another city team.',
      );
    }
  }

  async resolveRoute(
    cityName?: string | null,
    departmentCode: CityDepartmentCode = CityDepartmentCode.ALL,
  ): Promise<ResolvedCityRoute> {
    const cleanName = (cityName || '').trim() || null;

    let originCity = cleanName
      ? await this.prisma.city.findFirst({
          where: {
            OR: [
              { name: { equals: cleanName, mode: 'insensitive' } },
              { code: { equals: cleanName.toUpperCase(), mode: 'insensitive' } },
            ],
          },
        })
      : null;

    if (originCity && originCity.isActive) {
      const assignments = await this.prisma.cityAdminAssignment.findMany({
        where: {
          cityId: originCity.id,
          isActive: true,
          departmentCode: { in: [departmentCode, CityDepartmentCode.ALL] },
        },
        orderBy: [{ departmentCode: 'asc' }, { createdAt: 'asc' }],
      });

      if (assignments.length > 0) {
        const preferred =
          assignments.find((a) => a.departmentCode === departmentCode) || assignments[0];
        return {
          originalCityName: cleanName || originCity.name,
          cityId: originCity.id,
          assignedCityId: originCity.id,
          assignedCityName: originCity.name,
          assignedAdminId: preferred.userId,
          isFallbackAssigned: false,
          notifyUserIds: Array.from(new Set(assignments.map((a) => a.userId))),
        };
      }
    }

    // Fallback to central Rajkot administration team
    const fallbackCity =
      (await this.prisma.city.findFirst({
        where: { isFallbackCentral: true, isActive: true },
      })) ||
      (await this.prisma.city.findFirst({
        where: { code: 'RAJKOT', isActive: true },
      }));

    let centralAssignments: Array<{ userId: string; departmentCode: CityDepartmentCode }> = [];
    if (fallbackCity) {
      centralAssignments = await this.prisma.cityAdminAssignment.findMany({
        where: {
          cityId: fallbackCity.id,
          isActive: true,
          departmentCode: { in: [departmentCode, CityDepartmentCode.ALL] },
        },
        select: { userId: true, departmentCode: true },
        orderBy: [{ departmentCode: 'asc' }, { createdAt: 'asc' }],
      });
    }

    let notifyIds = Array.from(new Set(centralAssignments.map((a) => a.userId)));
    if (notifyIds.length === 0) {
      const centralUsers = await this.prisma.userRole.findMany({
        where: {
          role: { code: { in: [RoleCode.SUPER_ADMIN, RoleCode.MAIN_ADMIN] } },
          user: { isActive: true, deletedAt: null },
        },
        select: { userId: true },
        take: 5,
      });
      notifyIds = Array.from(new Set(centralUsers.map((u) => u.userId)));
    }

    const preferredFallback =
      centralAssignments.find((a) => a.departmentCode === departmentCode) ||
      centralAssignments[0];

    return {
      originalCityName: cleanName || originCity?.name || fallbackCity?.name || 'Unassigned',
      cityId: originCity?.id || null,
      assignedCityId: fallbackCity?.id || null,
      assignedCityName: fallbackCity?.name || 'Rajkot (Central)',
      assignedAdminId: preferredFallback?.userId || notifyIds[0] || null,
      isFallbackAssigned: true,
      notifyUserIds: notifyIds,
    };
  }

  async registerRequest(params: {
    entityType: string;
    entityId: string;
    memberId?: string | null;
    cityName?: string | null;
    departmentCode: CityDepartmentCode;
    status?: string;
    title?: string;
    linkUrl?: string;
  }): Promise<ResolvedCityRoute> {
    const route = await this.resolveRoute(params.cityName, params.departmentCode);
    const requestCode = `REQ-${new Date().getFullYear()}-${crypto.randomInt(100000, 999999)}`;
    const nowIso = new Date().toISOString();

    const historyEntry = {
      at: nowIso,
      action: route.isFallbackAssigned ? 'FALLBACK_ROUTED' : 'CITY_ROUTED',
      city: route.assignedCityName,
      originalCity: route.originalCityName,
      status: params.status || 'PENDING',
    };

    const existing = await this.prisma.cityRequestAssignment.findUnique({
      where: {
        entityType_entityId: {
          entityType: params.entityType,
          entityId: params.entityId,
        },
      },
    });

    if (existing) {
      const prevHist = Array.isArray(existing.historyJson) ? existing.historyJson : [];
      await this.prisma.cityRequestAssignment.update({
        where: { id: existing.id },
        data: {
          originalCityName: route.originalCityName,
          cityId: route.cityId,
          assignedCityId: route.assignedCityId,
          departmentCode: params.departmentCode,
          assignedAdminId: route.assignedAdminId,
          isFallbackAssigned: route.isFallbackAssigned,
          status: params.status || existing.status,
          historyJson: [...(prevHist as Prisma.JsonArray), historyEntry],
        },
      });
    } else {
      await this.prisma.cityRequestAssignment.create({
        data: {
          requestCode,
          entityType: params.entityType,
          entityId: params.entityId,
          memberId: params.memberId || null,
          originalCityName: route.originalCityName,
          cityId: route.cityId,
          assignedCityId: route.assignedCityId,
          departmentCode: params.departmentCode,
          assignedAdminId: route.assignedAdminId,
          isFallbackAssigned: route.isFallbackAssigned,
          status: params.status || 'PENDING',
          historyJson: [historyEntry],
        },
      });
    }

    if (route.notifyUserIds.length > 0 && params.title) {
      const notifBody = route.isFallbackAssigned
        ? `[Fallback Assigned to ${route.assignedCityName}] Original city "${route.originalCityName || 'Unknown'}" has no active ${params.departmentCode} team.`
        : `New ${params.departmentCode} request routed to ${route.assignedCityName} team.`;

      await Promise.all(
        route.notifyUserIds.map((uid) =>
          this.notifications.notifyUser({
            userId: uid,
            type: 'CITY_REQUEST_ASSIGNED',
            title: params.title!,
            body: notifBody,
            linkUrl: params.linkUrl || '/admin/governance',
          }),
        ),
      );
    }

    return route;
  }

  async syncRequestStatus(params: {
    entityType: string;
    entityId: string;
    status: string;
    actorId?: string | null;
    reason?: string | null;
  }) {
    const existing = await this.prisma.cityRequestAssignment.findUnique({
      where: {
        entityType_entityId: {
          entityType: params.entityType,
          entityId: params.entityId,
        },
      },
    });
    if (!existing) return null;

    const prevHist = Array.isArray(existing.historyJson) ? existing.historyJson : [];
    const entry = {
      at: new Date().toISOString(),
      action: 'STATUS_UPDATED',
      fromStatus: existing.status,
      toStatus: params.status,
      actorId: params.actorId || null,
      reason: params.reason || null,
    };

    return this.prisma.cityRequestAssignment.update({
      where: { id: existing.id },
      data: {
        status: params.status,
        rejectionReason: params.reason ?? existing.rejectionReason,
        historyJson: [...(prevHist as Prisma.JsonArray), entry],
      },
    });
  }

  // City Management Admin Console APIs
  async listCitiesAdmin(actor: AuthUserSummary) {
    const scope = this.getAdminScope(actor);
    const where: Prisma.CityWhereInput = scope.isGlobal
      ? {}
      : { id: { in: scope.allowedCityIds } };

    const cities = await this.prisma.city.findMany({
      where,
      include: {
        assignments: {
          where: { isActive: true },
          include: {
            user: { select: { id: true, fullName: true, email: true } },
          },
          orderBy: { createdAt: 'asc' },
        },
        _count: {
          select: {
            assignedRequests: true,
            originRequests: true,
          },
        },
      },
      orderBy: [{ isFallbackCentral: 'desc' }, { name: 'asc' }],
    });

    const stats = await this.prisma.cityRequestAssignment.groupBy({
      by: ['assignedCityId', 'status', 'isFallbackAssigned'],
      _count: { _all: true },
    });

    return cities.map((c) => {
      const cityStats = stats.filter((s) => s.assignedCityId === c.id);
      const pendingCount = cityStats
        .filter((s) => ['PENDING', 'PENDING_APPROVAL', 'SUBMITTED', 'UNDER_REVIEW', 'OPEN'].includes(s.status))
        .reduce((acc, s) => acc + s._count._all, 0);
      const approvedCount = cityStats
        .filter((s) => ['APPROVED', 'PUBLISHED', 'VERIFIED', 'RESOLVED'].includes(s.status))
        .reduce((acc, s) => acc + s._count._all, 0);
      const rejectedCount = cityStats
        .filter((s) => ['REJECTED', 'SUSPENDED', 'DISMISSED'].includes(s.status))
        .reduce((acc, s) => acc + s._count._all, 0);
      const fallbackCount = cityStats
        .filter((s) => s.isFallbackAssigned)
        .reduce((acc, s) => acc + s._count._all, 0);

      return {
        ...c,
        metrics: {
          totalAssigned: c._count.assignedRequests,
          totalOriginated: c._count.originRequests,
          pendingCount,
          approvedCount,
          rejectedCount,
          fallbackCount,
        },
      };
    });
  }

  async createCity(
    actor: AuthUserSummary,
    body: {
      code: string;
      name: string;
      state?: string;
      district?: string;
      isFallbackCentral?: boolean;
    },
  ) {
    this.assertGlobalCityAdmin(
      actor,
      'Only platform-level administrators can create cities.',
    );
    const cleanCode = (body.code || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    const cleanName = (body.name || '').trim();
    if (!cleanCode || !cleanName) {
      throw new BadRequestException('City code and name are required.');
    }

    const city = await this.prisma.$transaction(async (tx) => {
      if (body.isFallbackCentral) {
        await tx.city.updateMany({ data: { isFallbackCentral: false } });
      }
      return tx.city.create({
        data: {
          code: cleanCode,
          name: cleanName,
          state: (body.state || 'Gujarat').trim(),
          district: body.district?.trim() || cleanName,
          isFallbackCentral: Boolean(body.isFallbackCentral),
          isActive: true,
        },
      });
    });

    await this.auditService.log({
      actorId: actor.id,
      action: 'CITY_CREATED',
      entityType: 'City',
      entityId: city.id,
      metadata: { code: city.code, name: city.name, isFallbackCentral: city.isFallbackCentral },
    });

    return city;
  }

  async updateCity(
    actor: AuthUserSummary,
    cityId: string,
    body: {
      name?: string;
      state?: string;
      district?: string;
      isActive?: boolean;
      isFallbackCentral?: boolean;
    },
  ) {
    this.assertGlobalCityAdmin(
      actor,
      'Only platform-level administrators can modify city configurations.',
    );
    const existing = await this.prisma.city.findUnique({ where: { id: cityId } });
    if (!existing) throw new NotFoundException('City not found.');

    const updated = await this.prisma.$transaction(async (tx) => {
      if (body.isFallbackCentral) {
        await tx.city.updateMany({
          where: { id: { not: cityId } },
          data: { isFallbackCentral: false },
        });
      }
      return tx.city.update({
        where: { id: cityId },
        data: {
          ...(body.name !== undefined ? { name: body.name.trim() } : {}),
          ...(body.state !== undefined ? { state: body.state.trim() } : {}),
          ...(body.district !== undefined ? { district: body.district.trim() } : {}),
          ...(body.isActive !== undefined ? { isActive: body.isActive } : {}),
          ...(body.isFallbackCentral !== undefined
            ? { isFallbackCentral: body.isFallbackCentral }
            : {}),
        },
      });
    });

    await this.auditService.log({
      actorId: actor.id,
      action: 'CITY_UPDATED',
      entityType: 'City',
      entityId: cityId,
      metadata: { ...body },
    });

    return updated;
  }

  async assignCityRole(
    actor: AuthUserSummary,
    body: {
      cityId: string;
      userId: string;
      departmentCode: CityDepartmentCode;
      roleTitle: string;
      roleCode?: RoleCode;
      permissionsJson?: string[];
    },
  ) {
    if (!actor.roles.some((r) => GLOBAL_CITY_ROLES.includes(r))) {
      this.assertCityAccess(actor, body.cityId);
      if (body.userId === actor.id) {
        throw new ForbiddenException('Administrators cannot modify their own city assignment.');
      }
    }

    if (body.roleCode !== undefined && !ASSIGNABLE_CITY_ROLES.has(body.roleCode)) {
      throw new ForbiddenException(
        'City team assignments may only grant city-scoped roles (CITY_ADMIN, ASSISTANT_CITY_ADMIN, CITY_DEPARTMENT_MANAGER, CITY_STAFF).',
      );
    }

    const sanitizedPermissions = Array.isArray(body.permissionsJson)
      ? Array.from(new Set(body.permissionsJson.filter((p) => VALID_PERMISSION_SET.has(p))))
      : undefined;

    const [city, user] = await Promise.all([
      this.prisma.city.findUnique({ where: { id: body.cityId } }),
      this.prisma.user.findUnique({ where: { id: body.userId } }),
    ]);
    if (!city) throw new NotFoundException('City not found.');
    if (!user || user.deletedAt) throw new NotFoundException('User not found.');
    if (!body.roleTitle?.trim()) {
      throw new BadRequestException('Role title is required (e.g. Rajkot Matrimonial Manager).');
    }

    const assignment = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.cityAdminAssignment.upsert({
        where: {
          cityId_userId_departmentCode: {
            cityId: body.cityId,
            userId: body.userId,
            departmentCode: body.departmentCode,
          },
        },
        update: {
          roleTitle: body.roleTitle.trim(),
          permissionsJson: sanitizedPermissions ?? undefined,
          isActive: true,
          assignedById: actor.id,
        },
        create: {
          cityId: body.cityId,
          userId: body.userId,
          departmentCode: body.departmentCode,
          roleTitle: body.roleTitle.trim(),
          permissionsJson: sanitizedPermissions ?? undefined,
          assignedById: actor.id,
        },
        include: {
          city: true,
          user: { select: { id: true, fullName: true, email: true } },
        },
      });

      if (body.roleCode) {
        const role = await tx.role.findUnique({ where: { code: body.roleCode } });
        if (role) {
          const existingUr = await tx.userRole.findFirst({
            where: { userId: body.userId, roleId: role.id, departmentId: null },
          });
          if (!existingUr) {
            await tx.userRole.create({
              data: { userId: body.userId, roleId: role.id, assignedBy: actor.id },
            });
          }
        }
      }

      return saved;
    });

    await this.notifications.notifyUser({
      userId: body.userId,
      type: 'CITY_ASSIGNMENT',
      title: `Assigned as ${assignment.roleTitle} (${city.name})`,
      body: `You have been assigned to manage ${body.departmentCode} requests for ${city.name}.`,
      linkUrl: '/admin/governance',
    });

    await this.auditService.log({
      actorId: actor.id,
      action: 'CITY_TEAM_ASSIGNED',
      entityType: 'CityAdminAssignment',
      entityId: assignment.id,
      metadata: {
        cityId: city.id,
        cityName: city.name,
        userId: body.userId,
        departmentCode: body.departmentCode,
        roleTitle: body.roleTitle,
      },
    });

    return assignment;
  }

  async revokeCityAssignment(actor: AuthUserSummary, assignmentId: string) {
    const existing = await this.prisma.cityAdminAssignment.findUnique({
      where: { id: assignmentId },
    });
    if (!existing) throw new NotFoundException('Assignment not found.');

    if (!actor.roles.some((r) => GLOBAL_CITY_ROLES.includes(r))) {
      this.assertCityAccess(actor, existing.cityId);
    }

    await this.prisma.cityAdminAssignment.update({
      where: { id: assignmentId },
      data: { isActive: false },
    });

    await this.auditService.log({
      actorId: actor.id,
      action: 'CITY_TEAM_REVOKED',
      entityType: 'CityAdminAssignment',
      entityId: assignmentId,
      metadata: { cityId: existing.cityId, userId: existing.userId, departmentCode: existing.departmentCode },
    });

    return { revoked: true };
  }

  async listStaffCandidates() {
    return this.prisma.user.findMany({
      where: { isActive: true, deletedAt: null },
      select: {
        id: true,
        fullName: true,
        email: true,
        userRoles: { include: { role: { select: { code: true, name: true } } } },
      },
      orderBy: { fullName: 'asc' },
      take: 100,
    });
  }

  async listCityRequests(
    actor: AuthUserSummary,
    query: {
      cityId?: string;
      departmentCode?: CityDepartmentCode;
      status?: string;
      isFallbackAssigned?: boolean;
      assignedAdminId?: string;
      search?: string;
      dateFrom?: string;
      dateTo?: string;
      page?: number;
      limit?: number;
    },
  ) {
    const scope = this.getAdminScope(actor, query.departmentCode);
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(query.limit) || 20));

    const where: Prisma.CityRequestAssignmentWhereInput = {};
    if (!scope.isGlobal) {
      where.assignedCityId = { in: scope.allowedCityIds };
    } else if (query.cityId) {
      where.assignedCityId = query.cityId;
    }

    if (query.departmentCode && query.departmentCode !== CityDepartmentCode.ALL) {
      where.departmentCode = query.departmentCode;
    }
    if (query.status) where.status = query.status;
    if (query.isFallbackAssigned !== undefined) {
      where.isFallbackAssigned = query.isFallbackAssigned;
    }
    if (query.assignedAdminId) where.assignedAdminId = query.assignedAdminId;
    if (query.search?.trim()) {
      const q = query.search.trim();
      where.OR = [
        { requestCode: { contains: q, mode: 'insensitive' } },
        { originalCityName: { contains: q, mode: 'insensitive' } },
        { entityType: { contains: q, mode: 'insensitive' } },
        { member: { fullName: { contains: q, mode: 'insensitive' } } },
        { member: { memberNumber: { contains: q, mode: 'insensitive' } } },
      ];
    }
    if (query.dateFrom || query.dateTo) {
      where.createdAt = {};
      if (query.dateFrom) where.createdAt.gte = new Date(query.dateFrom);
      if (query.dateTo) {
        const end = new Date(query.dateTo);
        end.setHours(23, 59, 59, 999);
        where.createdAt.lte = end;
      }
    }

    const [total, items] = await Promise.all([
      this.prisma.cityRequestAssignment.count({ where }),
      this.prisma.cityRequestAssignment.findMany({
        where,
        include: {
          member: { select: { id: true, memberNumber: true, fullName: true } },
          city: { select: { id: true, code: true, name: true } },
          assignedCity: { select: { id: true, code: true, name: true, isFallbackCentral: true } },
          assignedAdmin: { select: { id: true, fullName: true, email: true } },
        },
        orderBy: { updatedAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    return {
      items,
      meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  }

  async transferRequest(
    actor: AuthUserSummary,
    requestId: string,
    body: { targetCityId: string; targetAdminId?: string; reason?: string },
  ) {
    const reqRow = await this.prisma.cityRequestAssignment.findUnique({ where: { id: requestId } });
    if (!reqRow) throw new NotFoundException('Request assignment not found.');

    if (!actor.roles.some((r) => GLOBAL_CITY_ROLES.includes(r))) {
      this.assertCityAccess(actor, reqRow.assignedCityId, reqRow.departmentCode);
    }

    const targetCity = await this.prisma.city.findUnique({ where: { id: body.targetCityId } });
    if (!targetCity || !targetCity.isActive) {
      throw new NotFoundException('Target city not found or inactive.');
    }

    let nextAdminId = body.targetAdminId || null;
    if (!nextAdminId) {
      const assignment = await this.prisma.cityAdminAssignment.findFirst({
        where: {
          cityId: targetCity.id,
          isActive: true,
          departmentCode: { in: [reqRow.departmentCode, CityDepartmentCode.ALL] },
        },
      });
      nextAdminId = assignment?.userId || null;
    }

    const prevHist = Array.isArray(reqRow.historyJson) ? reqRow.historyJson : [];
    const transferEntry = {
      at: new Date().toISOString(),
      action: 'CITY_TRANSFERRED',
      fromCityId: reqRow.assignedCityId,
      toCityId: targetCity.id,
      toCityName: targetCity.name,
      actorId: actor.id,
      reason: body.reason || 'Transferred by Super Admin',
    };

    const updated = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.cityRequestAssignment.update({
        where: { id: requestId },
        data: {
          assignedCityId: targetCity.id,
          assignedAdminId: nextAdminId,
          isFallbackAssigned: targetCity.isFallbackCentral && reqRow.cityId !== targetCity.id,
          historyJson: [...(prevHist as Prisma.JsonArray), transferEntry],
        },
        include: {
          assignedCity: { select: { id: true, name: true, code: true } },
          assignedAdmin: { select: { id: true, fullName: true, email: true } },
        },
      });

      const routePatch = {
        assignedCityId: targetCity.id,
        assignedAdminId: nextAdminId,
      };
      if (reqRow.entityType === 'MATRIMONIAL_PROFILE') {
        await tx.matrimonialProfile.updateMany({ where: { id: reqRow.entityId }, data: routePatch });
      } else if (reqRow.entityType === 'MATRIMONIAL_REPORT') {
        await tx.matrimonialReport.updateMany({ where: { id: reqRow.entityId }, data: routePatch });
      } else if (reqRow.entityType === 'EMPLOYER_PROFILE') {
        await tx.employerProfile.updateMany({ where: { id: reqRow.entityId }, data: routePatch });
      } else if (reqRow.entityType === 'JOB_LISTING') {
        await tx.jobListing.updateMany({ where: { id: reqRow.entityId }, data: routePatch });
      } else if (reqRow.entityType === 'JOB_APPLICATION') {
        await tx.jobApplication.updateMany({ where: { id: reqRow.entityId }, data: routePatch });
      } else if (reqRow.entityType === 'EVENT') {
        await tx.event.updateMany({ where: { id: reqRow.entityId }, data: routePatch });
      } else if (reqRow.entityType === 'CONVENTION') {
        await tx.convention.updateMany({ where: { id: reqRow.entityId }, data: routePatch });
      } else if (reqRow.entityType === 'SCHOLARSHIP_APPLICATION') {
        await tx.scholarshipApplication.updateMany({ where: { id: reqRow.entityId }, data: routePatch });
      } else if (reqRow.entityType === 'WELFARE_APPLICATION') {
        await tx.assistanceRequest.updateMany({ where: { id: reqRow.entityId }, data: routePatch });
      } else if (reqRow.entityType === 'MEMBER_VERIFICATION' || reqRow.entityType === 'MemberProfile') {
        await tx.memberProfile.updateMany({ where: { id: reqRow.entityId }, data: routePatch });
      }

      return saved;
    });

    if (nextAdminId) {
      await this.notifications.notifyUser({
        userId: nextAdminId,
        type: 'CITY_REQUEST_TRANSFERRED',
        title: `Request ${reqRow.requestCode} Transferred to ${targetCity.name}`,
        body: body.reason || `An administrator transferred ${reqRow.entityType} (${reqRow.requestCode}) to your city queue.`,
        linkUrl: '/admin/governance',
      });
    }

    await this.auditService.log({
      actorId: actor.id,
      action: 'CITY_REQUEST_TRANSFERRED',
      entityType: 'CityRequestAssignment',
      entityId: requestId,
      metadata: {
        entityType: reqRow.entityType,
        entityId: reqRow.entityId,
        targetCityId: targetCity.id,
        targetAdminId: nextAdminId,
        reason: body.reason,
      },
    });

    return updated;
  }
}
