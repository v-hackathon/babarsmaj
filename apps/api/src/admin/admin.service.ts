import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import {
  ExpenseStatus,
  JobListingStatus,
  MatrimonialStatus,
  PaymentStatus,
  Prisma,
  VerificationStatus,
  WelfareStatus,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PdfService } from '../pdf/pdf.module';
import { AuditService } from '../audit/audit.module';
import { CityRoutingService } from '../cities/cities.service';
import { sanitizeCsvCell } from '../common/utils/security-sanitize.util';
import { AuthUserSummary, RoleCode } from '@babar/shared-types';

const EXECUTIVE_ASSIGN_ROLES = new Set<string>([
  RoleCode.SUPER_ADMIN,
  RoleCode.MAIN_ADMIN,
  RoleCode.CEO,
  RoleCode.STATE_ADMIN,
]);

function parseValidDate(raw?: string): Date | undefined {
  if (!raw || !raw.trim()) return undefined;
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) {
    throw new BadRequestException(`Invalid date filter: ${raw}`);
  }
  return parsed;
}

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pdfService: PdfService,
    private readonly auditService: AuditService,
    private readonly cityRouting: CityRoutingService,
  ) {}

  async getDashboardMetrics(actor?: AuthUserSummary) {
    const scope = actor ? this.cityRouting.getAdminScope(actor) : { isGlobal: true, allowedCityIds: [] };
    const cityWhere = scope.isGlobal ? {} : { assignedCityId: { in: scope.allowedCityIds } };

    const [
      totalMembers,
      verifiedMembers,
      pendingMembers,
      matrimonialTotal,
      matrimonialPending,
      studentCount,
      upcomingEvents,
      welfarePending,
      volunteerCount,
      donationAgg,
      expenseAgg,
      recentAuditLogs,
      conventionRegistrationsCount,
      scholarshipApplicationsCount,
      publishedJobsCount,
      jobApplicationsCount,
      galleryMediaCount,
    ] = await Promise.all([
      this.prisma.memberProfile.count({ where: { deletedAt: null, ...cityWhere } }),
      this.prisma.memberProfile.count({
        where: { verificationStatus: VerificationStatus.VERIFIED, deletedAt: null, ...cityWhere },
      }),
      this.prisma.memberProfile.count({
        where: { verificationStatus: VerificationStatus.PENDING, deletedAt: null, ...cityWhere },
      }),
      this.prisma.matrimonialProfile.count({ where: { deletedAt: null, ...cityWhere } }),
      this.prisma.matrimonialProfile.count({
        where: { status: MatrimonialStatus.PENDING_APPROVAL, deletedAt: null, ...cityWhere },
      }),
      this.prisma.student.count({
        where: scope.isGlobal ? {} : { member: { assignedCityId: { in: scope.allowedCityIds } } },
      }),
      this.prisma.event.count({ where: { startAt: { gte: new Date() }, deletedAt: null, ...cityWhere } }),
      this.prisma.assistanceRequest.count({
        where: {
          status: { in: [WelfareStatus.SUBMITTED, WelfareStatus.UNDER_REVIEW] },
          deletedAt: null,
          ...cityWhere,
        },
      }),
      this.prisma.volunteer.count({
        where: scope.isGlobal ? {} : { member: { assignedCityId: { in: scope.allowedCityIds } } },
      }),
      this.prisma.donation.aggregate({
        where: {
          paymentStatus: PaymentStatus.SUCCEEDED,
          ...(scope.isGlobal ? {} : { member: { assignedCityId: { in: scope.allowedCityIds } } }),
        },
        _sum: { amount: true },
        _count: { _all: true },
      }),
      this.prisma.expense.aggregate({
        where: scope.isGlobal
          ? { status: { in: [ExpenseStatus.APPROVED, ExpenseStatus.PAID] } }
          : { status: { in: [ExpenseStatus.APPROVED, ExpenseStatus.PAID] }, id: '__none__' },
        _sum: { amount: true },
      }),
      this.prisma.auditLog.findMany({
        where: scope.isGlobal || !actor ? {} : { actorId: actor.id },
        include: { actor: { select: { fullName: true, email: true } } },
        orderBy: { createdAt: 'desc' },
        take: 12,
      }),
      this.prisma.eventRegistration.count({
        where: scope.isGlobal ? {} : { event: { assignedCityId: { in: scope.allowedCityIds } } },
      }),
      this.prisma.scholarshipApplication.count({ where: cityWhere }),
      this.prisma.jobListing.count({
        where: { status: JobListingStatus.PUBLISHED, deletedAt: null, ...cityWhere },
      }),
      this.prisma.jobApplication.count({ where: cityWhere }),
      this.prisma.galleryMedia.count({
        where: { deletedAt: null, ...(scope.isGlobal ? {} : { cityId: { in: scope.allowedCityIds } }) },
      }),
    ]);

    return {
      totalMembers,
      verifiedMembers,
      pendingMembers,
      matrimonialTotal,
      matrimonialPending,
      studentCount,
      upcomingEvents,
      welfarePending,
      volunteerCount,
      conventionRegistrationsCount,
      scholarshipApplicationsCount,
      publishedJobsCount,
      jobApplicationsCount,
      galleryMediaCount,
      totalDonationsAmount: Number(donationAgg._sum.amount ?? 0),
      totalDonationsCount: donationAgg._count._all,
      totalApprovedExpenses: Number(expenseAgg._sum.amount ?? 0),
      recentActivity: recentAuditLogs,
    };
  }

  async getReportsSummary(params: { from?: string; to?: string }, actor?: AuthUserSummary) {
    const scope = actor ? this.cityRouting.getAdminScope(actor) : { isGlobal: true, allowedCityIds: [] };
    const cityWhere = scope.isGlobal ? {} : { assignedCityId: { in: scope.allowedCityIds } };

    const fromDate = parseValidDate(params.from);
    const toDate = parseValidDate(params.to);
    const dateFilter =
      fromDate || toDate
        ? {
            createdAt: {
              ...(fromDate ? { gte: fromDate } : {}),
              ...(toDate ? { lte: toDate } : {}),
            },
          }
        : {};

    const [
      membersByStatus,
      cityDistribution,
      matrimonialByStatus,
      scholarshipByStatus,
      welfareByStatus,
      donationsByCampaign,
      eventRegistrationsCount,
    ] = await Promise.all([
      this.prisma.memberProfile.groupBy({
        by: ['verificationStatus'],
        where: { deletedAt: null, ...cityWhere, ...dateFilter },
        _count: { _all: true },
      }),
      this.prisma.memberAddress.groupBy({
        by: ['city'],
        where: {
          isPrimary: true,
          city: { not: null },
          ...(scope.isGlobal ? {} : { member: { assignedCityId: { in: scope.allowedCityIds } } }),
        },
        _count: { _all: true },
        orderBy: { _count: { city: 'desc' } },
        take: 15,
      }),
      this.prisma.matrimonialProfile.groupBy({
        by: ['status'],
        where: { deletedAt: null, ...cityWhere, ...dateFilter },
        _count: { _all: true },
      }),
      this.prisma.scholarshipApplication.groupBy({
        by: ['status'],
        where: { ...cityWhere, ...dateFilter },
        _count: { _all: true },
      }),
      this.prisma.assistanceRequest.groupBy({
        by: ['status'],
        where: { deletedAt: null, ...cityWhere, ...dateFilter },
        _count: { _all: true },
      }),
      this.prisma.donation.groupBy({
        by: ['campaignId'],
        where: {
          paymentStatus: PaymentStatus.SUCCEEDED,
          ...(scope.isGlobal ? {} : { member: { assignedCityId: { in: scope.allowedCityIds } } }),
          ...dateFilter,
        },
        _sum: { amount: true },
        _count: { _all: true },
      }),
      this.prisma.eventRegistration.count({
        where: {
          ...(scope.isGlobal ? {} : { event: { assignedCityId: { in: scope.allowedCityIds } } }),
          ...dateFilter,
        },
      }),
    ]);

    return {
      membersByStatus,
      cityDistribution,
      matrimonialByStatus,
      scholarshipByStatus,
      welfareByStatus,
      donationsByCampaign,
      eventRegistrationsCount,
    };
  }

  async exportReportCsv(reportType: string, actor?: AuthUserSummary): Promise<string> {
    const scope = actor ? this.cityRouting.getAdminScope(actor) : { isGlobal: true, allowedCityIds: [] };
    const cityWhere = scope.isGlobal ? {} : { assignedCityId: { in: scope.allowedCityIds } };

    if (reportType === 'members') {
      const rows = await this.prisma.memberProfile.findMany({
        where: { deletedAt: null, ...cityWhere },
        include: { addresses: { where: { isPrimary: true }, take: 1 } },
        orderBy: { createdAt: 'desc' },
      });
      const header = 'MemberNumber,FullName,Village,City,Status,CreatedAt\n';
      const body = rows
        .map(
          (r) =>
            `${sanitizeCsvCell(r.memberNumber)},${sanitizeCsvCell(r.fullName)},${sanitizeCsvCell(r.nativeVillage || '')},${sanitizeCsvCell(r.addresses[0]?.city || '')},${sanitizeCsvCell(r.verificationStatus)},${sanitizeCsvCell(r.createdAt.toISOString())}`,
        )
        .join('\n');
      return header + body;
    }

    if (reportType === 'donations') {
      const rows = await this.prisma.donation.findMany({
        where: scope.isGlobal ? {} : { member: { assignedCityId: { in: scope.allowedCityIds } } },
        include: { campaign: { select: { title: true } } },
        orderBy: { createdAt: 'desc' },
      });
      const header = 'Reference,Campaign,Amount,Currency,Status,Date\n';
      const body = rows
        .map(
          (r) =>
            `${sanitizeCsvCell(r.donationReference)},${sanitizeCsvCell(r.campaign.title)},${Number(r.amount)},${sanitizeCsvCell(r.currency)},${sanitizeCsvCell(r.paymentStatus)},${sanitizeCsvCell(r.createdAt.toISOString())}`,
        )
        .join('\n');
      return header + body;
    }

    const welfare = await this.prisma.assistanceRequest.findMany({
      where: { deletedAt: null, ...cityWhere },
      orderBy: { createdAt: 'desc' },
    });
    const header = 'ApplicationNumber,Category,Urgency,Status,RequestedAmount,ApprovedAmount,Date\n';
    const body = welfare
      .map(
        (w) =>
          `${sanitizeCsvCell(w.applicationNumber)},${sanitizeCsvCell(w.category)},${sanitizeCsvCell(w.urgencyLevel)},${sanitizeCsvCell(w.status)},${Number(w.requestedAmount ?? 0)},${Number(w.approvedAmount ?? 0)},${sanitizeCsvCell(w.createdAt.toISOString())}`,
      )
      .join('\n');
    return header + body;
  }

  async exportSummaryPdf(actor?: AuthUserSummary): Promise<Buffer> {
    const metrics = await this.getDashboardMetrics(actor);
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8">
    <style>body{font-family:sans-serif;padding:28px;color:#202938}h1{color:#101D35;border-bottom:3px solid #D6A84B;padding-bottom:8px}table{width:100%;border-collapse:collapse;margin-top:16px}td{padding:10px;border-bottom:1px solid #eee}td.k{font-weight:bold;color:#101D35}</style>
    </head><body>
      <h1>Babar Community — Executive Database Report</h1>
      <p>Generated on ${new Date().toISOString()}</p>
      <table>
        <tr><td class="k">Total Registered Members</td><td>${metrics.totalMembers}</td></tr>
        <tr><td class="k">Verified Members</td><td>${metrics.verifiedMembers}</td></tr>
        <tr><td class="k">Pending Verifications</td><td>${metrics.pendingMembers}</td></tr>
        <tr><td class="k">Matrimonial Profiles (Total / Pending)</td><td>${metrics.matrimonialTotal} / ${metrics.matrimonialPending}</td></tr>
        <tr><td class="k">Registered Students</td><td>${metrics.studentCount}</td></tr>
        <tr><td class="k">Welfare Requests Pending Review</td><td>${metrics.welfarePending}</td></tr>
        <tr><td class="k">Confirmed Donations Total</td><td>INR ${metrics.totalDonationsAmount} (${metrics.totalDonationsCount} receipts)</td></tr>
        <tr><td class="k">Approved Expenses Total</td><td>INR ${metrics.totalApprovedExpenses}</td></tr>
      </table>
    </body></html>`;
    return this.pdfService.renderHtmlToPdf(html);
  }

  // Roles & Permissions
  async listRolesAndPermissions() {
    const [roles, permissions, users] = await Promise.all([
      this.prisma.role.findMany({
        include: { rolePermissions: { include: { permission: true } } },
        orderBy: { code: 'asc' },
      }),
      this.prisma.permission.findMany({ orderBy: { code: 'asc' } }),
      this.prisma.user.findMany({
        where: { deletedAt: null },
        select: {
          id: true,
          email: true,
          fullName: true,
          isActive: true,
          userRoles: { include: { role: true, department: true } },
          cityAssignments: {
            where: { isActive: true },
            include: { city: { select: { id: true, name: true, code: true } } },
          },
        },
        orderBy: { fullName: 'asc' },
        take: 150,
      }),
    ]);
    return { roles, permissions, users };
  }

  async assignRoleToUser(
    actor: AuthUserSummary,
    body: { userId: string; roleCode: string; departmentId?: string },
  ) {
    if (!body?.userId || !body?.roleCode) {
      throw new BadRequestException('userId and roleCode are required.');
    }
    const isActorSuper = actor.roles.includes(RoleCode.SUPER_ADMIN);
    if (body.roleCode === RoleCode.SUPER_ADMIN && !isActorSuper) {
      throw new ForbiddenException('Only active Super Admins can assign the Super Admin role.');
    }
    if (EXECUTIVE_ASSIGN_ROLES.has(body.roleCode) && !isActorSuper) {
      throw new ForbiddenException('Only active Super Admins can assign platform executive roles.');
    }
    if (body.userId === actor.id) {
      throw new ForbiddenException('Administrators cannot assign roles to themselves.');
    }

    const role = await this.prisma.role.findUnique({ where: { code: body.roleCode } });
    if (!role) throw new NotFoundException('Role not found.');

    const existing = await this.prisma.userRole.findFirst({
      where: {
        userId: body.userId,
        roleId: role.id,
        departmentId: body.departmentId || null,
      },
    });
    if (existing) return existing;

    const assigned = await this.prisma.userRole.create({
      data: {
        userId: body.userId,
        roleId: role.id,
        departmentId: body.departmentId || null,
        assignedBy: actor.id,
      },
    });

    await this.auditService.log({
      actorId: actor.id,
      action: 'RBAC_ROLE_ASSIGNED',
      entityType: 'User',
      entityId: body.userId,
      metadata: {
        roleCode: body.roleCode,
        newRole: body.roleCode,
        performedById: actor.id,
        performedByName: actor.fullName,
        performedByEmail: actor.email,
      },
    });

    return assigned;
  }

  async revokeRoleFromUser(actor: AuthUserSummary, userRoleId: string) {
    const existing = await this.prisma.userRole.findUnique({
      where: { id: userRoleId },
      include: {
        role: true,
        user: { select: { id: true, email: true, fullName: true, isActive: true } },
      },
    });
    if (!existing) throw new NotFoundException('User role assignment not found.');

    const isActorSuper = actor.roles.includes(RoleCode.SUPER_ADMIN);
    if (EXECUTIVE_ASSIGN_ROLES.has(existing.role.code) && !isActorSuper) {
      throw new ForbiddenException('Only active Super Admins can revoke executive or Super Admin roles.');
    }

    if (existing.role.code === RoleCode.SUPER_ADMIN) {
      if (!isActorSuper) {
        throw new ForbiddenException('Only active Super Admins can revoke the Super Admin role.');
      }
      if (existing.userId === actor.id) {
        throw new ForbiddenException('You cannot revoke your own Super Admin role.');
      }
    }

    const runTx =
      typeof this.prisma.$transaction === 'function'
        ? this.prisma.$transaction.bind(this.prisma)
        : async (cb: (tx: typeof this.prisma) => Promise<void>) => cb(this.prisma);

    await runTx(async (tx) => {
      if (existing.role.code === RoleCode.SUPER_ADMIN) {
        const activeSuperCount = await tx.user.count({
          where: {
            isActive: true,
            deletedAt: null,
            userRoles: { some: { role: { code: RoleCode.SUPER_ADMIN } } },
          },
        });
        if (existing.user.isActive && activeSuperCount <= 1) {
          throw new BadRequestException('Cannot remove the last active Super Admin.');
        }
      }
      await tx.userRole.delete({ where: { id: userRoleId } });
    });
    await this.auditService.log({
      actorId: actor.id,
      action: 'RBAC_ROLE_REVOKED',
      entityType: 'UserRole',
      entityId: existing.userId,
      metadata: {
        userRoleId,
        targetUserId: existing.userId,
        targetFullName: existing.user.fullName,
        targetEmail: existing.user.email,
        previousRole: existing.role.code,
        newRole: 'REVOKED',
      },
    });
    return { revoked: true };
  }

  async listDepartments() {
    return this.prisma.department.findMany({ orderBy: { code: 'asc' } });
  }

  async createDepartment(body: {
    code: string;
    nameEn: string;
    nameGu: string;
    nameHi: string;
    description?: string;
  }) {
    const code = (body?.code || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    const nameEn = (body?.nameEn || '').trim();
    const nameGu = (body?.nameGu || '').trim() || nameEn;
    const nameHi = (body?.nameHi || '').trim() || nameEn;
    if (!code || !nameEn) {
      throw new BadRequestException('Department code and English name are required.');
    }
    return this.prisma.department.create({
      data: {
        code,
        nameEn,
        nameGu,
        nameHi,
        description: body?.description?.trim() || null,
      },
    });
  }

  async listAuditLogs(
    page = 1,
    limit = 25,
    filters?: {
      search?: string;
      action?: string;
      entityType?: string;
      dateFrom?: string;
      dateTo?: string;
    },
  ) {
    const pageNum = Math.max(1, Number(page) || 1);
    const take = Math.min(100, Math.max(1, Number(limit) || 25));
    const skip = (pageNum - 1) * take;

    const where: Prisma.AuditLogWhereInput = {};
    if (filters?.action?.trim()) {
      where.action = { contains: filters.action.trim(), mode: 'insensitive' };
    }
    if (filters?.entityType?.trim()) {
      where.entityType = { contains: filters.entityType.trim(), mode: 'insensitive' };
    }
    if (filters?.search?.trim()) {
      const q = filters.search.trim();
      where.OR = [
        { action: { contains: q, mode: 'insensitive' } },
        { entityType: { contains: q, mode: 'insensitive' } },
        { entityId: { contains: q, mode: 'insensitive' } },
        { actor: { fullName: { contains: q, mode: 'insensitive' } } },
        { actor: { email: { contains: q, mode: 'insensitive' } } },
      ];
    }
    if (filters?.dateFrom || filters?.dateTo) {
      where.createdAt = {};
      const fromDate = parseValidDate(filters.dateFrom);
      const toDate = parseValidDate(filters.dateTo);
      if (fromDate) where.createdAt.gte = fromDate;
      if (toDate) {
        toDate.setHours(23, 59, 59, 999);
        where.createdAt.lte = toDate;
      }
    }

    const [total, items] = await Promise.all([
      this.prisma.auditLog.count({ where }),
      this.prisma.auditLog.findMany({
        where,
        include: { actor: { select: { id: true, fullName: true, email: true } } },
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
    ]);
    return {
      items,
      meta: { page: pageNum, limit: take, total, totalPages: Math.max(1, Math.ceil(total / take)) },
    };
  }

  async listSystemSettings() {
    return this.prisma.systemSetting.findMany({ orderBy: { key: 'asc' } });
  }

  async upsertSystemSetting(
    actor: AuthUserSummary,
    body: { key: string; value: unknown; description?: string; isPublic?: boolean },
  ) {
    const serialized =
      typeof body.value === 'string' ? body.value : JSON.stringify(body.value ?? {});
    const setting = await this.prisma.systemSetting.upsert({
      where: { key: body.key },
      update: {
        value: serialized,
        description: body.description,
        isPublic: body.isPublic ?? false,
      },
      create: {
        key: body.key,
        value: serialized,
        description: body.description,
        isPublic: body.isPublic ?? false,
      },
    });
    await this.auditService.log({
      actorId: actor.id,
      action: 'SYSTEM_SETTING_UPDATED',
      entityType: 'SystemSetting',
      entityId: setting.id,
      metadata: { key: body.key },
    });
    return setting;
  }

  async getGlobalSecurityOverview(actor: AuthUserSummary) {
    const now = new Date();
    const [
      administrators,
      activeSessionsCount,
      ownSessions,
      securityAuditEvents,
    ] = await Promise.all([
      this.prisma.websiteAdmin.findMany({
        include: {
          city: { select: { id: true, name: true } },
          user: {
            select: {
              id: true,
              email: true,
              fullName: true,
              isActive: true,
              emailVerified: true,
              failedLoginAttempts: true,
              lockedUntil: true,
              lastLoginAt: true,
              _count: {
                select: {
                  sessions: { where: { revokedAt: null, expiresAt: { gt: now } } },
                },
              },
            },
          },
        },
        orderBy: [{ sortOrder: 'asc' }, { fullName: 'asc' }],
      }),
      this.prisma.userSession.count({
        where: { revokedAt: null, expiresAt: { gt: now } },
      }),
      this.prisma.userSession.findMany({
        where: { userId: actor.id, revokedAt: null, expiresAt: { gt: now } },
        select: { id: true, userAgent: true, ipAddress: true, createdAt: true, expiresAt: true },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.auditLog.findMany({
        where: {
          action: {
            in: [
              'AUTH_PASSWORD_LOGIN',
              'AUTH_GOOGLE_LOGIN',
              'AUTH_GOOGLE_REGISTER',
              'AUTH_PASSWORD_CHANGED',
              'AUTH_PASSWORD_RESET',
              'AUTH_SETTINGS_UPDATED',
              'MAINTENANCE_MODE_ENABLED',
              'MAINTENANCE_MODE_DISABLED',
              'WEBSITE_ADMIN_PASSWORD_RESET_SENT',
              'WEBSITE_ADMIN_SESSIONS_REVOKED',
            ],
          },
        },
        include: { actor: { select: { id: true, fullName: true, email: true } } },
        orderBy: { createdAt: 'desc' },
        take: 25,
      }),
    ]);

    return {
      summary: {
        totalAdmins: administrators.length,
        activeAdmins: administrators.filter((a) => a.isActive && a.user.isActive).length,
        lockedAccounts: administrators.filter(
          (a) => a.user.lockedUntil && a.user.lockedUntil > now,
        ).length,
        unverifiedEmails: administrators.filter((a) => !a.user.emailVerified).length,
        totalActiveSessions: activeSessionsCount,
      },
      administrators: administrators.map((a) => ({
        id: a.id,
        userId: a.userId,
        fullName: a.fullName,
        designationEn: a.designationEn,
        roleCode: a.roleCode,
        tier: a.tier,
        cityName: a.city?.name || 'All Cities',
        isActive: a.isActive,
        userActive: a.user.isActive,
        email: a.user.email,
        emailVerified: a.user.emailVerified,
        failedLoginAttempts: a.user.failedLoginAttempts,
        lockedUntil: a.user.lockedUntil,
        lastLoginAt: a.user.lastLoginAt,
        activeSessionsCount: a.user._count.sessions,
      })),
      ownSessions,
      securityAuditEvents,
    };
  }

  async getBackupSummary(actor: AuthUserSummary) {
    if (!actor.roles.includes(RoleCode.SUPER_ADMIN)) {
      throw new ForbiddenException('Only Super Admin can access Backup & Recovery tools.');
    }

    const [
      usersCount,
      membersCount,
      citiesCount,
      pagesCount,
      announcementsCount,
      bannersCount,
      mediaCount,
      systemSettingsCount,
      siteSettingsCount,
      recentBackupLogs,
    ] = await Promise.all([
      this.prisma.user.count({ where: { deletedAt: null } }),
      this.prisma.memberProfile.count({ where: { deletedAt: null } }),
      this.prisma.city.count(),
      this.prisma.page.count(),
      this.prisma.announcement.count(),
      this.prisma.banner.count(),
      this.prisma.galleryMedia.count({ where: { deletedAt: null } }),
      this.prisma.systemSetting.count(),
      this.prisma.siteSetting.count(),
      this.prisma.auditLog.findMany({
        where: { action: { in: ['PLATFORM_BACKUP_EXPORTED', 'SYSTEM_SETTING_UPDATED'] } },
        include: { actor: { select: { id: true, fullName: true, email: true } } },
        orderBy: { createdAt: 'desc' },
        take: 12,
      }),
    ]);

    return {
      generatedAt: new Date().toISOString(),
      counts: {
        users: usersCount,
        members: membersCount,
        cities: citiesCount,
        pages: pagesCount,
        announcements: announcementsCount,
        banners: bannersCount,
        mediaAssets: mediaCount,
        systemSettings: systemSettingsCount,
        siteSettings: siteSettingsCount,
      },
      recentBackups: recentBackupLogs,
    };
  }

  async exportSanitizedBackup(actor: AuthUserSummary) {
    if (!actor.roles.includes(RoleCode.SUPER_ADMIN)) {
      throw new ForbiddenException('Only Super Admin can export platform backups.');
    }

    const [cities, roles, systemSettings, siteSettings, pages, announcements, banners, websiteAdmins] =
      await Promise.all([
        this.prisma.city.findMany({ orderBy: { code: 'asc' } }),
        this.prisma.role.findMany({
          include: { rolePermissions: { include: { permission: true } } },
        }),
        this.prisma.systemSetting.findMany({ orderBy: { key: 'asc' } }),
        this.prisma.siteSetting.findMany({ orderBy: { key: 'asc' } }),
        this.prisma.page.findMany({ include: { translations: true }, orderBy: { slug: 'asc' } }),
        this.prisma.announcement.findMany({ orderBy: { createdAt: 'desc' } }),
        this.prisma.banner.findMany({ orderBy: { sortOrder: 'asc' } }),
        this.prisma.websiteAdmin.findMany({
          select: {
            id: true,
            userId: true,
            cityId: true,
            tier: true,
            roleCode: true,
            departmentCode: true,
            fullName: true,
            designationEn: true,
            appointedAt: true,
            isActive: true,
            user: { select: { email: true, fullName: true } },
          },
        }),
      ]);

    const snapshot = {
      schemaVersion: '1.0',
      exportedAt: new Date().toISOString(),
      exportedBy: { id: actor.id, fullName: actor.fullName, email: actor.email },
      note: 'Sanitized platform configuration & CMS backup (no passwords, hashes, sessions, or OAuth secrets included).',
      data: {
        cities,
        roles: roles.map((r) => ({
          code: r.code,
          name: r.name,
          permissions: r.rolePermissions.map((rp) => rp.permission.code),
        })),
        systemSettings,
        siteSettings,
        pages,
        announcements,
        banners,
        websiteAdmins,
      },
    };

    await this.auditService.log({
      actorId: actor.id,
      action: 'PLATFORM_BACKUP_EXPORTED',
      entityType: 'PlatformBackup',
      entityId: snapshot.exportedAt,
      metadata: {
        pages: pages.length,
        announcements: announcements.length,
        cities: cities.length,
      },
    });

    return snapshot;
  }
}
