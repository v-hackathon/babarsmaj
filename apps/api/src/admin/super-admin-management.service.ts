import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as argon2 from 'argon2';
import { Prisma, VerificationStatus, WebsiteAdminTier } from '@prisma/client';
import { AuthUserSummary, RoleCode } from '@babar/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.module';
import { StorageService } from '../storage/storage.module';
import { NotificationService } from '../notifications/notifications.service';

export const SUPER_ADMIN_AUDIT_ACTIONS = [
  'SUPER_ADMIN_PROMOTED',
  'SUPER_ADMIN_DEMOTED',
  'MEMBER_ACCOUNT_SUSPENDED',
  'MEMBER_ACCOUNT_SOFT_DELETED',
  'MEMBER_ACCOUNT_REACTIVATED',
  'RBAC_ROLE_ASSIGNED',
  'RBAC_ROLE_REVOKED',
] as const;

type StepUpInput = {
  confirmPassword?: string;
  confirmationText?: string;
};

@Injectable()
export class SuperAdminManagementService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly storageService: StorageService,
    private readonly notifications: NotificationService,
  ) {}

  private assertSuperAdminActor(actor: AuthUserSummary): void {
    if (!actor || !actor.isActive || !actor.roles?.includes(RoleCode.SUPER_ADMIN)) {
      throw new ForbiddenException(
        'Only active Super Administrators are authorized to perform Super Admin management actions.',
      );
    }
  }

  private async verifyActorStepUpConfirmation(
    actorId: string,
    input: StepUpInput,
    allowedConfirmationValues: string[],
  ): Promise<void> {
    const actorUser = await this.prisma.user.findFirst({
      where: { id: actorId, isActive: true, deletedAt: null },
      select: {
        id: true,
        passwordHash: true,
        lastLoginAt: true,
      },
    });
    if (!actorUser) {
      throw new ForbiddenException('Active Super Administrator account not found.');
    }

    if (actorUser.passwordHash) {
      if (!input.confirmPassword?.trim()) {
        throw new BadRequestException(
          'Please enter your current Super Admin password to authorize this sensitive change.',
        );
      }
      const valid = await argon2.verify(actorUser.passwordHash, input.confirmPassword);
      if (!valid) {
        throw new ForbiddenException('Super Admin password verification failed.');
      }
      return;
    }

    // Google OAuth-only Super Admin without local password: require recent login (<= 30m) + typed target match
    const thirtyMinsAgo = Date.now() - 30 * 60 * 1000;
    if (!actorUser.lastLoginAt || actorUser.lastLoginAt.getTime() < thirtyMinsAgo) {
      throw new ForbiddenException(
        'Recent authentication required. Please sign in again before performing sensitive Super Admin changes.',
      );
    }

    const typed = (input.confirmationText || '').trim().toUpperCase();
    const expected = allowedConfirmationValues
      .filter(Boolean)
      .map((v) => v.trim().toUpperCase());
    if (!typed || (!expected.includes(typed) && typed !== 'CONFIRM')) {
      throw new BadRequestException(
        'Please confirm by entering the target Member ID, email, or CONFIRM.',
      );
    }
  }

  private async resolveMemberPhoto(
    memberPhotoKey?: string | null,
    waPhotoKey?: string | null,
    waPhotoUrl?: string | null,
  ): Promise<string | null> {
    const key = memberPhotoKey || waPhotoKey || null;
    if (key) {
      const exists = await this.storageService.objectExists(key);
      if (exists) {
        return this.storageService.getSignedDownloadUrl(key, 86400);
      }
      return null;
    }
    if (waPhotoUrl && !waPhotoUrl.includes('/storage/signed')) {
      return waPhotoUrl;
    }
    return null;
  }

  private async countActiveSuperAdmins(
    tx: Prisma.TransactionClient | PrismaService = this.prisma,
  ): Promise<number> {
    return tx.user.count({
      where: {
        isActive: true,
        deletedAt: null,
        userRoles: { some: { role: { code: RoleCode.SUPER_ADMIN } } },
      },
    });
  }

  private async notifyActiveSuperAdmins(params: {
    excludeUserId?: string;
    title: string;
    body: string;
    linkUrl: string;
  }): Promise<void> {
    const peers = await this.prisma.user.findMany({
      where: {
        isActive: true,
        deletedAt: null,
        id: params.excludeUserId ? { not: params.excludeUserId } : undefined,
        userRoles: { some: { role: { code: RoleCode.SUPER_ADMIN } } },
      },
      select: { id: true },
    });
    await Promise.all(
      peers.map((peer) =>
        this.notifications
          .notifyUser({
            userId: peer.id,
            type: 'SUPER_ADMIN_SECURITY_ALERT',
            title: params.title,
            body: params.body,
            linkUrl: params.linkUrl,
            sendEmail: false,
          })
          .catch(() => null),
      ),
    );
  }

  async listSuperAdmins(actor: AuthUserSummary) {
    this.assertSuperAdminActor(actor);

    const [superAdminUsers, actorSecurity, verifiedMembersCount, historyCount] = await Promise.all([
      this.prisma.user.findMany({
        where: {
          deletedAt: null,
          userRoles: { some: { role: { code: RoleCode.SUPER_ADMIN } } },
        },
        include: {
          memberProfile: {
            select: {
              id: true,
              memberNumber: true,
              fullName: true,
              mobileNumber: true,
              city: true,
              profilePhotoKey: true,
              verificationStatus: true,
              verifiedAt: true,
              deletedAt: true,
            },
          },
          userRoles: { include: { role: true } },
          websiteAdminProfiles: {
            orderBy: { createdAt: 'desc' },
            take: 1,
          },
          _count: {
            select: {
              sessions: { where: { revokedAt: null, expiresAt: { gt: new Date() } } },
            },
          },
        },
        orderBy: [{ isActive: 'desc' }, { fullName: 'asc' }],
      }),
      this.prisma.user.findUnique({
        where: { id: actor.id },
        select: { passwordHash: true, lastLoginAt: true },
      }),
      this.prisma.user.count({
        where: {
          isActive: true,
          deletedAt: null,
          emailVerified: true,
          memberProfile: { verificationStatus: VerificationStatus.VERIFIED, deletedAt: null },
          userRoles: { none: { role: { code: RoleCode.SUPER_ADMIN } } },
        },
      }),
      this.prisma.auditLog.count({
        where: { action: { in: [...SUPER_ADMIN_AUDIT_ACTIONS] } },
      }),
    ]);

    const userIds = superAdminUsers.map((u) => u.id);
    const promotionLogs = userIds.length
      ? await this.prisma.auditLog.findMany({
          where: {
            action: 'SUPER_ADMIN_PROMOTED',
            entityId: { in: userIds },
          },
          include: { actor: { select: { id: true, fullName: true, email: true } } },
          orderBy: { createdAt: 'desc' },
        })
      : [];

    const latestPromotionByUser = new Map<string, (typeof promotionLogs)[number]>();
    for (const log of promotionLogs) {
      if (log.entityId && !latestPromotionByUser.has(log.entityId)) {
        latestPromotionByUser.set(log.entityId, log);
      }
    }

    const items = await Promise.all(
      superAdminUsers.map(async (u) => {
        const promo = latestPromotionByUser.get(u.id);
        const promoMeta = (promo?.metadata || {}) as Record<string, unknown>;
        const superRoleRow = u.userRoles.find((ur) => ur.role.code === RoleCode.SUPER_ADMIN);
        const primaryWa = u.websiteAdminProfiles[0] || null;
        const photoUrl = await this.resolveMemberPhoto(
          u.memberProfile?.profilePhotoKey,
          primaryWa?.photoKey,
          primaryWa?.photoUrl,
        );
        const roles = Array.from(new Set(u.userRoles.map((ur) => ur.role.code)));

        return {
          userId: u.id,
          memberId: u.memberProfile?.id || null,
          memberNumber: u.memberProfile?.memberNumber || null,
          fullName: u.memberProfile?.fullName || u.fullName,
          email: u.email,
          mobileNumber: u.memberProfile?.mobileNumber || u.mobileNumber,
          city: u.memberProfile?.city || null,
          photoUrl,
          assignedRole: RoleCode.SUPER_ADMIN,
          allRoles: roles,
          previousRoles: Array.isArray(promoMeta.previousRoles)
            ? (promoMeta.previousRoles as string[])
            : roles.filter((r) => r !== RoleCode.SUPER_ADMIN),
          accountActive: u.isActive,
          emailVerified: u.emailVerified,
          verificationStatus: u.memberProfile?.verificationStatus || null,
          promotedAt: promo?.createdAt || superRoleRow?.createdAt || u.createdAt,
          promotedBy: promo?.actor
            ? { id: promo.actor.id, fullName: promo.actor.fullName, email: promo.actor.email }
            : null,
          lastLoginAt: u.lastLoginAt,
          activeSessionsCount: u._count.sessions,
          isCurrentActor: u.id === actor.id,
        };
      }),
    );

    const activeSuperAdminsCount = items.filter((i) => i.accountActive).length;

    return {
      summary: {
        totalSuperAdmins: items.length,
        activeSuperAdmins: activeSuperAdminsCount,
        suspendedSuperAdmins: items.length - activeSuperAdminsCount,
        eligibleVerifiedMembers: verifiedMembersCount,
        historyEventsCount: historyCount,
      },
      actorCapability: {
        requiresPasswordConfirmation: Boolean(actorSecurity?.passwordHash),
        canManage: true,
      },
      items,
    };
  }

  async searchMembersForSuperAdmin(
    actor: AuthUserSummary,
    query: { search?: string; verificationFilter?: string; page?: number; limit?: number },
  ) {
    this.assertSuperAdminActor(actor);

    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(query.limit) || 12));
    const skip = (page - 1) * limit;
    const verifiedOnly = (query.verificationFilter || 'VERIFIED').toUpperCase() === 'VERIFIED';

    const where: Prisma.UserWhereInput = {
      deletedAt: null,
      memberProfile: { isNot: null },
      ...(verifiedOnly
        ? {
            isActive: true,
            emailVerified: true,
            memberProfile: {
              deletedAt: null,
              verificationStatus: VerificationStatus.VERIFIED,
            },
          }
        : {}),
    };

    if (query.search?.trim()) {
      const q = query.search.trim();
      where.OR = [
        { fullName: { contains: q, mode: 'insensitive' } },
        { email: { contains: q, mode: 'insensitive' } },
        { mobileNumber: { contains: q, mode: 'insensitive' } },
        {
          memberProfile: {
            OR: [
              { fullName: { contains: q, mode: 'insensitive' } },
              { memberNumber: { contains: q, mode: 'insensitive' } },
              { mobileNumber: { contains: q, mode: 'insensitive' } },
              { city: { contains: q, mode: 'insensitive' } },
            ],
          },
        },
      ];
    }

    const [total, users] = await Promise.all([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        include: {
          memberProfile: {
            select: {
              id: true,
              memberNumber: true,
              fullName: true,
              mobileNumber: true,
              city: true,
              occupation: true,
              profilePhotoKey: true,
              verificationStatus: true,
              verifiedAt: true,
              createdAt: true,
              deletedAt: true,
            },
          },
          userRoles: { include: { role: true } },
        },
        orderBy: [{ createdAt: 'desc' }],
        skip,
        take: limit,
      }),
    ]);

    const items = await Promise.all(
      users.map(async (u) => {
        const roles = Array.from(new Set(u.userRoles.map((ur) => ur.role.code)));
        const alreadySuperAdmin = roles.includes(RoleCode.SUPER_ADMIN);
        const photoUrl = await this.resolveMemberPhoto(u.memberProfile?.profilePhotoKey);
        const verificationStatus = u.memberProfile?.verificationStatus || null;

        let eligible = false;
        let ineligibleReason: string | null = null;
        if (alreadySuperAdmin) {
          ineligibleReason = 'Already holds Super Admin role';
        } else if (!u.isActive) {
          ineligibleReason = 'Account is currently suspended';
        } else if (!u.emailVerified) {
          ineligibleReason = 'Email address is not yet verified';
        } else if (verificationStatus !== VerificationStatus.VERIFIED) {
          ineligibleReason = `Membership verification is ${verificationStatus || 'PENDING'}`;
        } else {
          eligible = true;
        }

        return {
          userId: u.id,
          memberId: u.memberProfile?.id || null,
          memberNumber: u.memberProfile?.memberNumber || null,
          fullName: u.memberProfile?.fullName || u.fullName,
          email: u.email,
          mobileNumber: u.memberProfile?.mobileNumber || u.mobileNumber,
          city: u.memberProfile?.city || null,
          occupation: u.memberProfile?.occupation || null,
          photoUrl,
          accountActive: u.isActive,
          emailVerified: u.emailVerified,
          verificationStatus,
          verifiedAt: u.memberProfile?.verifiedAt || null,
          joinedAt: u.createdAt,
          roles,
          alreadySuperAdmin,
          eligible,
          ineligibleReason,
        };
      }),
    );

    return {
      items,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async promoteMemberToSuperAdmin(
    actor: AuthUserSummary,
    body: {
      userId: string;
      reason?: string;
      confirmPassword?: string;
      confirmationText?: string;
    },
  ) {
    this.assertSuperAdminActor(actor);

    const target = await this.prisma.user.findUnique({
      where: { id: body.userId },
      include: {
        memberProfile: true,
        userRoles: { include: { role: true } },
      },
    });

    if (!target || target.deletedAt) {
      throw new NotFoundException('Selected member user account was not found.');
    }

    await this.verifyActorStepUpConfirmation(actor.id, body, [
      target.memberProfile?.memberNumber || '',
      target.email,
    ]);

    if (!target.isActive) {
      throw new BadRequestException('Suspended accounts cannot be promoted to Super Admin.');
    }
    if (!target.emailVerified) {
      throw new BadRequestException(
        'Only members with a verified email address are eligible for Super Admin promotion.',
      );
    }
    if (
      !target.memberProfile ||
      target.memberProfile.deletedAt ||
      target.memberProfile.verificationStatus !== VerificationStatus.VERIFIED
    ) {
      throw new BadRequestException(
        'Only verified Babar Community member accounts can be promoted to Super Admin.',
      );
    }

    const currentRoles = Array.from(new Set(target.userRoles.map((ur) => ur.role.code)));
    if (currentRoles.includes(RoleCode.SUPER_ADMIN)) {
      throw new ConflictException('This member is already a Super Admin.');
    }

    const superAdminRole = await this.prisma.role.findUnique({
      where: { code: RoleCode.SUPER_ADMIN },
    });
    if (!superAdminRole) {
      throw new NotFoundException('SUPER_ADMIN role record was not found in the database.');
    }

    const memberRole = await this.prisma.role.findUnique({
      where: { code: RoleCode.MEMBER },
    });

    const reason =
      body.reason?.trim() || 'Promoted to Super Admin via Super Admin Management console';
    const promotedAt = new Date();
    const previousRoles = currentRoles.length ? currentRoles : [RoleCode.MEMBER];

    await this.prisma.$transaction(async (tx) => {
      if (memberRole && !currentRoles.includes(RoleCode.MEMBER)) {
        await tx.userRole.create({
          data: { userId: target.id, roleId: memberRole.id, assignedBy: actor.id },
        });
      }

      await tx.userRole.create({
        data: {
          userId: target.id,
          roleId: superAdminRole.id,
          assignedBy: actor.id,
        },
      });
    });

    await this.auditService.log({
      actorId: actor.id,
      action: 'SUPER_ADMIN_PROMOTED',
      entityType: 'SuperAdminAccess',
      entityId: target.id,
      metadata: {
        targetUserId: target.id,
        targetMemberId: target.memberProfile.id,
        targetMemberNumber: target.memberProfile.memberNumber,
        targetFullName: target.memberProfile.fullName || target.fullName,
        targetEmail: target.email,
        previousRoles,
        previousRole: previousRoles.join(', '),
        newRole: RoleCode.SUPER_ADMIN,
        performedById: actor.id,
        performedByName: actor.fullName,
        performedByEmail: actor.email,
        promotedAt: promotedAt.toISOString(),
        reason,
        result: 'SUCCESS',
      },
    });

    await Promise.all([
      this.notifications
        .notifyUser({
          userId: target.id,
          type: 'ADMIN_ROLE_CHANGED',
          title: 'Super Admin Role Granted',
          body: `You have been promoted to Super Admin by ${actor.fullName}. Your new administrative privileges are active immediately.`,
          linkUrl: '/admin',
          sendEmail: true,
        })
        .catch(() => null),
      this.notifyActiveSuperAdmins({
        excludeUserId: actor.id,
        title: 'New Super Admin Promoted',
        body: `${target.memberProfile.fullName || target.fullName} (${target.memberProfile.memberNumber}) was promoted to Super Admin by ${actor.fullName}.`,
        linkUrl: '/admin/super-admins',
      }),
    ]);

    return {
      promoted: true,
      userId: target.id,
      memberId: target.memberProfile.id,
      memberNumber: target.memberProfile.memberNumber,
      fullName: target.memberProfile.fullName || target.fullName,
      previousRoles,
      newRole: RoleCode.SUPER_ADMIN,
      promotedAt: promotedAt.toISOString(),
      promotedBy: { id: actor.id, fullName: actor.fullName, email: actor.email },
    };
  }

  async demoteSuperAdmin(
    actor: AuthUserSummary,
    body: {
      userId: string;
      reason: string;
      confirmPassword?: string;
      confirmationText?: string;
    },
  ) {
    this.assertSuperAdminActor(actor);

    if (body.userId === actor.id) {
      throw new ForbiddenException(
        'You cannot remove your own Super Admin access. Another Super Admin must perform this change.',
      );
    }
    const reason = (body.reason || '').trim();
    if (reason.length < 5) {
      throw new BadRequestException(
        'Please provide a clear reason (at least 5 characters) for removing Super Admin access.',
      );
    }

    const target = await this.prisma.user.findUnique({
      where: { id: body.userId },
      include: {
        memberProfile: true,
        userRoles: { include: { role: true } },
        websiteAdminProfiles: true,
      },
    });

    if (!target || target.deletedAt) {
      throw new NotFoundException('Target Super Admin user account was not found.');
    }

    await this.verifyActorStepUpConfirmation(actor.id, body, [
      target.memberProfile?.memberNumber || '',
      target.email,
    ]);

    const currentRoles = Array.from(new Set(target.userRoles.map((ur) => ur.role.code)));
    if (!currentRoles.includes(RoleCode.SUPER_ADMIN)) {
      throw new BadRequestException('This account does not hold the Super Admin role.');
    }

    const latestPromotionLog = await this.prisma.auditLog.findFirst({
      where: { action: 'SUPER_ADMIN_PROMOTED', entityId: target.id },
      orderBy: { createdAt: 'desc' },
    });

    const promoPreviousRoles = Array.isArray(
      (latestPromotionLog?.metadata as Record<string, unknown> | null)?.previousRoles,
    )
      ? ((latestPromotionLog?.metadata as Record<string, unknown>).previousRoles as string[])
      : [];

    const existingNonSuperRoles = currentRoles.filter((r) => r !== RoleCode.SUPER_ADMIN);
    const candidateRestored = Array.from(
      new Set(
        [...promoPreviousRoles, ...existingNonSuperRoles].filter(
          (r) => r && r !== RoleCode.SUPER_ADMIN,
        ),
      ),
    );
    const rolesToRestore = candidateRestored.length > 0 ? candidateRestored : [RoleCode.MEMBER];

    const removedAt = new Date();

    await this.prisma.$transaction(async (tx) => {
      const activeCount = await this.countActiveSuperAdmins(tx);
      if (target.isActive && activeCount <= 1) {
        throw new BadRequestException(
          'Cannot remove the last active Super Admin. Promote another verified member to Super Admin first.',
        );
      }

      const superAdminRole = await tx.role.findUnique({
        where: { code: RoleCode.SUPER_ADMIN },
      });
      if (superAdminRole) {
        await tx.userRole.deleteMany({
          where: { userId: target.id, roleId: superAdminRole.id },
        });
      }

      // Restore valid prior roles (or Member role) while keeping member account completely intact
      const validRoles = await tx.role.findMany({
        where: { code: { in: rolesToRestore } },
      });
      const currentAfterDelete = await tx.userRole.findMany({
        where: { userId: target.id },
      });
      const existingRoleIds = new Set(currentAfterDelete.map((ur) => ur.roleId));

      for (const r of validRoles) {
        if (!existingRoleIds.has(r.id)) {
          await tx.userRole.create({
            data: { userId: target.id, roleId: r.id, assignedBy: actor.id },
          });
          existingRoleIds.add(r.id);
        }
      }

      const primaryRestoredRole =
        rolesToRestore.find((r) => r !== RoleCode.MEMBER) || RoleCode.MEMBER;

      for (const wa of target.websiteAdminProfiles) {
        if (wa.roleCode === RoleCode.SUPER_ADMIN) {
          await tx.websiteAdmin.update({
            where: { id: wa.id },
            data: {
              roleCode: primaryRestoredRole,
              tier:
                primaryRestoredRole === RoleCode.MAIN_ADMIN
                  ? WebsiteAdminTier.MAIN_WEBSITE_ADMIN
                  : wa.tier,
              isActive: primaryRestoredRole !== RoleCode.MEMBER ? wa.isActive : false,
              deactivatedAt: primaryRestoredRole === RoleCode.MEMBER ? removedAt : wa.deactivatedAt,
            },
          });
          await tx.websiteAdminHistory.create({
            data: {
              websiteAdminId: wa.id,
              action: 'SUPER_ADMIN_ACCESS_REMOVED',
              previousCityId: wa.cityId,
              newCityId: wa.cityId,
              previousRoleCode: RoleCode.SUPER_ADMIN,
              newRoleCode: primaryRestoredRole,
              reason,
              actorId: actor.id,
            },
          });
        }
      }
    });

    const primaryRestored =
      rolesToRestore.find((r) => r !== RoleCode.MEMBER) || RoleCode.MEMBER;

    await this.auditService.log({
      actorId: actor.id,
      action: 'SUPER_ADMIN_DEMOTED',
      entityType: 'SuperAdminAccess',
      entityId: target.id,
      metadata: {
        targetUserId: target.id,
        targetMemberId: target.memberProfile?.id || null,
        targetMemberNumber: target.memberProfile?.memberNumber || null,
        targetFullName: target.memberProfile?.fullName || target.fullName,
        targetEmail: target.email,
        previousRoles: currentRoles,
        previousRole: RoleCode.SUPER_ADMIN,
        restoredRoles: rolesToRestore,
        newRole: primaryRestored,
        performedById: actor.id,
        performedByName: actor.fullName,
        performedByEmail: actor.email,
        removedAt: removedAt.toISOString(),
        reason,
        result: 'SUCCESS',
      },
    });

    await Promise.all([
      this.notifications
        .notifyUser({
          userId: target.id,
          type: 'ADMIN_ROLE_CHANGED',
          title: 'Super Admin Access Removed',
          body: `Your Super Admin access was removed by ${actor.fullName} and your account was restored to ${rolesToRestore.join(', ')}. Reason: ${reason}`,
          linkUrl: '/dashboard',
          sendEmail: true,
        })
        .catch(() => null),
      this.notifyActiveSuperAdmins({
        excludeUserId: actor.id,
        title: 'Super Admin Access Revoked',
        body: `Super Admin access for ${target.memberProfile?.fullName || target.fullName} was removed by ${actor.fullName}. Restored role: ${rolesToRestore.join(', ')}.`,
        linkUrl: '/admin/super-admins',
      }),
    ]);

    return {
      demoted: true,
      userId: target.id,
      memberNumber: target.memberProfile?.memberNumber || null,
      restoredRoles: rolesToRestore,
      newRole: primaryRestored,
      removedAt: removedAt.toISOString(),
      memberAccountRetained: true,
    };
  }

  async getMemberRemovalImpact(actor: AuthUserSummary, idOrUserId: string) {
    this.assertSuperAdminActor(actor);

    const user = await this.prisma.user.findFirst({
      where: {
        OR: [{ id: idOrUserId }, { memberProfile: { id: idOrUserId } }],
      },
      include: {
        memberProfile: {
          include: {
            employerProfile: { select: { id: true } },
            bloodDonorProfile: { select: { id: true } },
          },
        },
        userRoles: { include: { role: true } },
      },
    });
    if (!user || user.deletedAt) {
      throw new NotFoundException('Member account not found.');
    }

    const memberId = user.memberProfile?.id;
    const employerId = user.memberProfile?.employerProfile?.id;

    const [
      jobsPosted,
      jobApplications,
      eventRegistrations,
      scholarshipApplications,
      welfareRequests,
      matrimonialProfiles,
      communityPosts,
      donations,
      activeSessions,
      activeSuperAdmins,
    ] = await Promise.all([
      employerId
        ? this.prisma.jobListing.count({ where: { employerId, deletedAt: null } })
        : Promise.resolve(0),
      memberId ? this.prisma.jobApplication.count({ where: { memberId } }) : Promise.resolve(0),
      memberId ? this.prisma.eventRegistration.count({ where: { memberId } }) : Promise.resolve(0),
      memberId ? this.prisma.scholarshipApplication.count({ where: { memberId } }) : Promise.resolve(0),
      memberId
        ? this.prisma.assistanceRequest.count({ where: { memberId, deletedAt: null } })
        : Promise.resolve(0),
      memberId
        ? this.prisma.matrimonialProfile.count({ where: { memberId, deletedAt: null } })
        : Promise.resolve(0),
      memberId
        ? this.prisma.communityPost.count({ where: { authorMemberId: memberId, deletedAt: null } })
        : Promise.resolve(0),
      memberId ? this.prisma.donation.count({ where: { memberId } }) : Promise.resolve(0),
      this.prisma.userSession.count({
        where: { userId: user.id, revokedAt: null, expiresAt: { gt: new Date() } },
      }),
      this.countActiveSuperAdmins(),
    ]);

    const roles = Array.from(new Set(user.userRoles.map((ur) => ur.role.code)));
    const isSelf = user.id === actor.id;
    const isLastSuperAdmin =
      roles.includes(RoleCode.SUPER_ADMIN) && user.isActive && activeSuperAdmins <= 1;

    const photoUrl = await this.resolveMemberPhoto(user.memberProfile?.profilePhotoKey);

    return {
      member: {
        userId: user.id,
        memberId: memberId || null,
        memberNumber: user.memberProfile?.memberNumber || null,
        fullName: user.memberProfile?.fullName || user.fullName,
        email: user.email,
        mobileNumber: user.memberProfile?.mobileNumber || user.mobileNumber,
        city: user.memberProfile?.city || null,
        photoUrl,
        verificationStatus: user.memberProfile?.verificationStatus || null,
        accountActive: user.isActive,
        roles,
        joinedAt: user.createdAt,
      },
      impact: {
        jobsPosted,
        jobApplications,
        eventRegistrations,
        scholarshipApplications,
        welfareRequests,
        matrimonialProfiles,
        communityPosts,
        donations,
        bloodDonorRegistered: Boolean(user.memberProfile?.bloodDonorProfile),
        activeSessions,
      },
      safeguards: {
        isSelf,
        isLastSuperAdmin,
        canRemove: !isSelf && !isLastSuperAdmin,
        blockedReason: isSelf
          ? 'You cannot suspend or remove your own signed-in administrator account.'
          : isLastSuperAdmin
            ? 'Cannot suspend or remove the last active Super Admin.'
            : null,
      },
      retentionPolicyNote:
        'Suspending or soft-deleting disables login and hides public listings while preserving historical jobs, applications, registrations, donations, welfare records, and audit trails per retention policy.',
    };
  }

  async removeMemberAccount(
    actor: AuthUserSummary,
    idOrUserId: string,
    body: {
      mode?: 'SUSPEND' | 'SOFT_DELETE';
      reason: string;
      confirmPassword?: string;
      confirmationText?: string;
    },
  ) {
    this.assertSuperAdminActor(actor);

    const reason = (body.reason || '').trim();
    if (reason.length < 5) {
      throw new BadRequestException(
        'Please provide a clear reason (at least 5 characters) for suspending or removing this member account.',
      );
    }

    const mode: 'SUSPEND' | 'SOFT_DELETE' =
      body.mode === 'SOFT_DELETE' ? 'SOFT_DELETE' : 'SUSPEND';

    const impactReport = await this.getMemberRemovalImpact(actor, idOrUserId);
    const targetUserId = impactReport.member.userId;

    if (targetUserId === actor.id) {
      throw new ForbiddenException(
        'You cannot suspend or remove your own signed-in Super Admin account.',
      );
    }

    await this.verifyActorStepUpConfirmation(actor.id, body, [
      impactReport.member.memberNumber || '',
      impactReport.member.email,
    ]);

    const now = new Date();
    const actionName =
      mode === 'SOFT_DELETE' ? 'MEMBER_ACCOUNT_SOFT_DELETED' : 'MEMBER_ACCOUNT_SUSPENDED';

    await this.prisma.$transaction(async (tx) => {
      if (impactReport.member.roles.includes(RoleCode.SUPER_ADMIN) && impactReport.member.accountActive) {
        const activeCount = await this.countActiveSuperAdmins(tx);
        if (activeCount <= 1) {
          throw new BadRequestException('Cannot suspend or remove the last active Super Admin.');
        }
      }

      await tx.user.update({
        where: { id: targetUserId },
        data: {
          isActive: false,
          deactivatedAt: now,
          ...(mode === 'SOFT_DELETE' ? { deletedAt: now } : {}),
        },
      });

      if (mode === 'SOFT_DELETE' && impactReport.member.memberId) {
        await tx.memberProfile.update({
          where: { id: impactReport.member.memberId },
          data: { deletedAt: now },
        });
      }

      if (mode === 'SOFT_DELETE') {
        const superRole = await tx.role.findUnique({ where: { code: RoleCode.SUPER_ADMIN } });
        if (superRole) {
          await tx.userRole.deleteMany({
            where: { userId: targetUserId, roleId: superRole.id },
          });
        }
      }

      await tx.websiteAdmin.updateMany({
        where: { userId: targetUserId },
        data: { isActive: false, deactivatedAt: now },
      });

      await tx.cityAdminAssignment.updateMany({
        where: { userId: targetUserId },
        data: { isActive: false },
      });

      await tx.userSession.updateMany({
        where: { userId: targetUserId, revokedAt: null },
        data: { revokedAt: now },
      });
    });

    await this.auditService.log({
      actorId: actor.id,
      action: actionName,
      entityType: 'MemberAccount',
      entityId: targetUserId,
      metadata: {
        targetUserId,
        targetMemberId: impactReport.member.memberId,
        targetMemberNumber: impactReport.member.memberNumber,
        targetFullName: impactReport.member.fullName,
        targetEmail: impactReport.member.email,
        previousRoles: impactReport.member.roles,
        previousRole: impactReport.member.roles.join(', '),
        newRole: mode === 'SOFT_DELETE' ? 'SOFT_DELETED' : 'SUSPENDED',
        mode,
        impactPreserved: impactReport.impact,
        performedById: actor.id,
        performedByName: actor.fullName,
        performedByEmail: actor.email,
        reason,
        result: 'SUCCESS',
      },
    });

    if (mode === 'SUSPEND') {
      await this.notifications
        .notifyUser({
          userId: targetUserId,
          type: 'ACCOUNT_STATUS',
          title: 'Account Suspended',
          body: `Your Babar Community account has been suspended by administration. Reason: ${reason}`,
          sendEmail: true,
        })
        .catch(() => null);
    }

    return {
      removed: true,
      mode,
      userId: targetUserId,
      memberNumber: impactReport.member.memberNumber,
      historicalRecordsPreserved: true,
    };
  }

  async reactivateMemberAccount(
    actor: AuthUserSummary,
    idOrUserId: string,
    body: { reason: string; confirmPassword?: string; confirmationText?: string },
  ) {
    this.assertSuperAdminActor(actor);

    const reason = (body.reason || '').trim();
    if (reason.length < 5) {
      throw new BadRequestException('Please provide a reason for reactivating this member account.');
    }

    const user = await this.prisma.user.findFirst({
      where: {
        deletedAt: null,
        OR: [{ id: idOrUserId }, { memberProfile: { id: idOrUserId } }],
      },
      include: {
        memberProfile: true,
        userRoles: { include: { role: true } },
      },
    });
    if (!user) {
      throw new NotFoundException('Suspended member account not found (soft-deleted accounts are permanently archived).');
    }

    await this.verifyActorStepUpConfirmation(actor.id, body, [
      user.memberProfile?.memberNumber || '',
      user.email,
    ]);

    await this.prisma.user.update({
      where: { id: user.id },
      data: { isActive: true, deactivatedAt: null },
    });

    const roles = user.userRoles.map((ur) => ur.role.code);

    await this.auditService.log({
      actorId: actor.id,
      action: 'MEMBER_ACCOUNT_REACTIVATED',
      entityType: 'MemberAccount',
      entityId: user.id,
      metadata: {
        targetUserId: user.id,
        targetMemberId: user.memberProfile?.id || null,
        targetMemberNumber: user.memberProfile?.memberNumber || null,
        targetFullName: user.memberProfile?.fullName || user.fullName,
        targetEmail: user.email,
        previousRole: 'SUSPENDED',
        newRole: roles.join(', ') || RoleCode.MEMBER,
        performedById: actor.id,
        performedByName: actor.fullName,
        performedByEmail: actor.email,
        reason,
        result: 'SUCCESS',
      },
    });

    await this.notifications
      .notifyUser({
        userId: user.id,
        type: 'ACCOUNT_STATUS',
        title: 'Account Reactivated',
        body: `Your Babar Community account has been reactivated by administration.`,
        linkUrl: '/login',
        sendEmail: true,
      })
      .catch(() => null);

    return { reactivated: true, userId: user.id };
  }

  async listSuperAdminHistory(
    actor: AuthUserSummary,
    query: {
      page?: number;
      limit?: number;
      action?: string;
      targetUserId?: string;
      search?: string;
      dateFrom?: string;
      dateTo?: string;
    },
  ) {
    this.assertSuperAdminActor(actor);

    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 25));
    const skip = (page - 1) * limit;

    const where: Prisma.AuditLogWhereInput = {
      action: query.action?.trim()
        ? query.action.trim()
        : { in: [...SUPER_ADMIN_AUDIT_ACTIONS] },
    };

    if (query.targetUserId?.trim()) {
      where.entityId = query.targetUserId.trim();
    }

    if (query.search?.trim()) {
      const q = query.search.trim();
      where.OR = [
        { action: { contains: q, mode: 'insensitive' } },
        { entityId: { contains: q, mode: 'insensitive' } },
        { actor: { fullName: { contains: q, mode: 'insensitive' } } },
        { actor: { email: { contains: q, mode: 'insensitive' } } },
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

    const [total, logs] = await Promise.all([
      this.prisma.auditLog.count({ where }),
      this.prisma.auditLog.findMany({
        where,
        include: { actor: { select: { id: true, fullName: true, email: true } } },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
    ]);

    const items = logs.map((log) => {
      const meta = (log.metadata || {}) as Record<string, unknown>;
      return {
        id: log.id,
        action: log.action,
        entityType: log.entityType,
        entityId: log.entityId,
        createdAt: log.createdAt,
        targetMember: {
          userId: (meta.targetUserId as string) || log.entityId || null,
          memberId: (meta.targetMemberId as string) || null,
          memberNumber: (meta.targetMemberNumber as string) || null,
          fullName: (meta.targetFullName as string) || 'Account',
          email: (meta.targetEmail as string) || null,
        },
        previousRole:
          (meta.previousRole as string) ||
          (Array.isArray(meta.previousRoles) ? (meta.previousRoles as string[]).join(', ') : '—'),
        newRole:
          (meta.newRole as string) ||
          (meta.roleCode as string) ||
          (meta.updatedRole as string) ||
          '—',
        performedBy: log.actor
          ? { id: log.actor.id, fullName: log.actor.fullName, email: log.actor.email }
          : {
              id: (meta.performedById as string) || null,
              fullName: (meta.performedByName as string) || 'System',
              email: (meta.performedByEmail as string) || null,
            },
        reason: (meta.reason as string) || '—',
        result: (meta.result as string) || 'SUCCESS',
        immutable: true,
      };
    });

    return {
      items,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }
}
