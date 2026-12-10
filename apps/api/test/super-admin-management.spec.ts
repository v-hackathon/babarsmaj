import { BadRequestException, ForbiddenException } from '@nestjs/common';
import * as argon2 from 'argon2';
import { VerificationStatus } from '@prisma/client';
import { AuthUserSummary, LocaleCode, PERMISSIONS, RoleCode } from '@babar/shared-types';
import { SuperAdminManagementService } from '../src/admin/super-admin-management.service';
import { AdminService } from '../src/admin/admin.service';

const makeActor = (overrides: Partial<AuthUserSummary> = {}): AuthUserSummary => ({
  id: 'actor-super-1',
  email: 'superadmin@test.org',
  fullName: 'Chief Super Admin',
  preferredLanguage: LocaleCode.EN,
  emailVerified: true,
  isActive: true,
  roles: [RoleCode.SUPER_ADMIN, RoleCode.MEMBER],
  permissions: Object.values(PERMISSIONS),
  ...overrides,
});

describe('Super Admin Member Management & Security Tests', () => {
  let validHash: string;

  beforeAll(async () => {
    validHash = await argon2.hash('SuperSecret@2026');
  });

  it('blocks non-Super Admins (CITY_ADMIN, MAIN_ADMIN, MEMBER) from all Super Admin management operations', async () => {
    const svc = new SuperAdminManagementService(
      {} as any,
      { log: jest.fn() } as any,
      { objectExists: jest.fn(), getSignedDownloadUrl: jest.fn() } as any,
      { notifyUser: jest.fn() } as any,
    );

    const cityAdmin = makeActor({
      id: 'actor-city',
      roles: [RoleCode.CITY_ADMIN, RoleCode.MEMBER],
    });
    const mainAdmin = makeActor({
      id: 'actor-main',
      roles: [RoleCode.MAIN_ADMIN, RoleCode.MEMBER],
    });

    await expect(svc.listSuperAdmins(cityAdmin)).rejects.toThrow(ForbiddenException);
    await expect(svc.listSuperAdmins(mainAdmin)).rejects.toThrow(ForbiddenException);
    await expect(
      svc.promoteMemberToSuperAdmin(mainAdmin, { userId: 'target-1', confirmPassword: 'x' }),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      svc.demoteSuperAdmin(cityAdmin, { userId: 'target-1', reason: 'test reason' }),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      svc.removeMemberAccount(mainAdmin, 'target-1', { mode: 'SUSPEND', reason: 'test reason' }),
    ).rejects.toThrow(ForbiddenException);
    await expect(svc.listSuperAdminHistory(cityAdmin, {})).rejects.toThrow(ForbiddenException);
  });

  it('blocks SUPER_ADMIN privilege escalation via AdminService role assign/revoke endpoints', async () => {
    const prisma: any = {
      role: { findUnique: jest.fn().mockResolvedValue({ id: 'role-sa', code: RoleCode.SUPER_ADMIN }) },
      userRole: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'ur-1',
          userId: 'actor-super-1',
          role: { code: RoleCode.SUPER_ADMIN },
          user: { id: 'actor-super-1', email: 's@test.org', fullName: 'SA', isActive: true },
        }),
      },
      user: { count: jest.fn().mockResolvedValue(1) },
    };
    const adminSvc = new AdminService(
      prisma,
      {} as any,
      { log: jest.fn() } as any,
      { getAdminScope: jest.fn() } as any,
    );

    const mainAdmin = makeActor({
      id: 'actor-main',
      roles: [RoleCode.MAIN_ADMIN],
    });
    const superAdmin = makeActor({ id: 'actor-super-1' });

    await expect(
      adminSvc.assignRoleToUser(mainAdmin, { userId: 'actor-main', roleCode: RoleCode.SUPER_ADMIN }),
    ).rejects.toThrow(ForbiddenException);

    await expect(adminSvc.revokeRoleFromUser(mainAdmin, 'ur-1')).rejects.toThrow(ForbiddenException);

    // Self-revocation blocked for Super Admin
    await expect(adminSvc.revokeRoleFromUser(superAdmin, 'ur-1')).rejects.toThrow(ForbiddenException);

    // Last active Super Admin revocation blocked even if targeted by another Super Admin ID
    const otherSuper = makeActor({ id: 'actor-super-2' });
    await expect(adminSvc.revokeRoleFromUser(otherSuper, 'ur-1')).rejects.toThrow(BadRequestException);
  });

  it('enforces verified member eligibility and password verification on promotion', async () => {
    const prisma: any = {
      user: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'actor-super-1',
          passwordHash: validHash,
          lastLoginAt: new Date(),
        }),
        findUnique: jest.fn().mockResolvedValue({
          id: 'member-unverified',
          email: 'pending@test.org',
          fullName: 'Pending User',
          isActive: true,
          emailVerified: true,
          deletedAt: null,
          memberProfile: {
            id: 'mp-1',
            memberNumber: 'BC-2026-0099',
            verificationStatus: VerificationStatus.PENDING,
            deletedAt: null,
          },
          userRoles: [{ role: { code: RoleCode.MEMBER } }],
        }),
      },
    };
    const svc = new SuperAdminManagementService(
      prisma,
      { log: jest.fn() } as any,
      { objectExists: jest.fn(), getSignedDownloadUrl: jest.fn() } as any,
      { notifyUser: jest.fn() } as any,
    );

    await expect(
      svc.promoteMemberToSuperAdmin(makeActor(), {
        userId: 'member-unverified',
        confirmPassword: 'WrongPassword!',
      }),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      svc.promoteMemberToSuperAdmin(makeActor(), {
        userId: 'member-unverified',
        confirmPassword: 'SuperSecret@2026',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('promotes a verified member, records previousRoles, demotes back to prior role without deleting member, and logs history', async () => {
    const auditLogs: any[] = [];
    const userRolesState: Array<{ id: string; userId: string; roleId: string; role: { code: string } }> =
      [
        { id: 'ur-m', userId: 'u-target', roleId: 'r-member', role: { code: RoleCode.MEMBER } },
        { id: 'ur-c', userId: 'u-target', roleId: 'r-city', role: { code: RoleCode.CITY_ADMIN } },
      ];

    const prisma: any = {
      user: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'actor-super-1',
          passwordHash: validHash,
          lastLoginAt: new Date(),
        }),
        findUnique: jest.fn().mockImplementation(({ where }: any) => {
          if (where.id !== 'u-target') return null;
          return {
            id: 'u-target',
            email: 'rajkot.member@test.org',
            fullName: 'Rajkot Member',
            isActive: true,
            emailVerified: true,
            deletedAt: null,
            memberProfile: {
              id: 'mp-target',
              memberNumber: 'BC-2026-0155',
              fullName: 'Rajkot Member',
              verificationStatus: VerificationStatus.VERIFIED,
              deletedAt: null,
            },
            userRoles: [...userRolesState],
            websiteAdminProfiles: [],
          };
        }),
        count: jest.fn().mockResolvedValue(2),
      },
      role: {
        findUnique: jest.fn().mockImplementation(({ where }: any) => {
          if (where.code === RoleCode.SUPER_ADMIN) return { id: 'r-sa', code: RoleCode.SUPER_ADMIN };
          if (where.code === RoleCode.MEMBER) return { id: 'r-member', code: RoleCode.MEMBER };
          return null;
        }),
        findMany: jest.fn().mockResolvedValue([
          { id: 'r-member', code: RoleCode.MEMBER },
          { id: 'r-city', code: RoleCode.CITY_ADMIN },
        ]),
      },
      userRole: {
        create: jest.fn().mockImplementation(({ data }: any) => {
          const code = data.roleId === 'r-sa' ? RoleCode.SUPER_ADMIN : RoleCode.CITY_ADMIN;
          userRolesState.push({
            id: `ur-${userRolesState.length + 1}`,
            userId: data.userId,
            roleId: data.roleId,
            role: { code },
          });
          return {};
        }),
        deleteMany: jest.fn().mockImplementation(({ where }: any) => {
          for (let i = userRolesState.length - 1; i >= 0; i--) {
            if (userRolesState[i].userId === where.userId && userRolesState[i].roleId === where.roleId) {
              userRolesState.splice(i, 1);
            }
          }
          return { count: 1 };
        }),
        findMany: jest.fn().mockImplementation(() => userRolesState),
      },
      auditLog: {
        findFirst: jest.fn().mockImplementation(() =>
          auditLogs.find((l) => l.action === 'SUPER_ADMIN_PROMOTED') || null,
        ),
      },
      $transaction: jest.fn().mockImplementation(async (cb: any) => cb(prisma)),
    };

    const auditService = {
      log: jest.fn().mockImplementation(async (entry: any) => {
        auditLogs.unshift({
          ...entry,
          id: `log-${auditLogs.length + 1}`,
          createdAt: new Date(),
        });
      }),
    };
    const notifications = { notifyUser: jest.fn().mockResolvedValue({}) };
    prisma.user.findMany = jest.fn().mockResolvedValue([]);

    const svc = new SuperAdminManagementService(
      prisma,
      auditService as any,
      { objectExists: jest.fn(), getSignedDownloadUrl: jest.fn() } as any,
      notifications as any,
    );

    const promoResult = await svc.promoteMemberToSuperAdmin(makeActor(), {
      userId: 'u-target',
      reason: 'Central committee appointment',
      confirmPassword: 'SuperSecret@2026',
    });

    expect(promoResult.promoted).toBe(true);
    expect(promoResult.previousRoles).toEqual([RoleCode.MEMBER, RoleCode.CITY_ADMIN]);
    expect(userRolesState.some((r) => r.role.code === RoleCode.SUPER_ADMIN)).toBe(true);
    expect(notifications.notifyUser).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'u-target', title: 'Super Admin Role Granted' }),
    );

    // Self-demotion & last-admin checks
    await expect(
      svc.demoteSuperAdmin(makeActor(), {
        userId: 'actor-super-1',
        reason: 'Accidental click',
        confirmPassword: 'SuperSecret@2026',
      }),
    ).rejects.toThrow(ForbiddenException);

    prisma.user.count.mockResolvedValueOnce(1);
    await expect(
      svc.demoteSuperAdmin(makeActor(), {
        userId: 'u-target',
        reason: 'Term ended',
        confirmPassword: 'SuperSecret@2026',
      }),
    ).rejects.toThrow(BadRequestException);

    // Successful demotion when activeSuperAdmins === 2
    prisma.user.count.mockResolvedValueOnce(2);
    const demoteRes = await svc.demoteSuperAdmin(makeActor(), {
      userId: 'u-target',
      reason: 'Committee rotation completed',
      confirmPassword: 'SuperSecret@2026',
    });

    expect(demoteRes.demoted).toBe(true);
    expect(demoteRes.memberAccountRetained).toBe(true);
    expect(demoteRes.restoredRoles).toEqual([RoleCode.MEMBER, RoleCode.CITY_ADMIN]);
    expect(userRolesState.some((r) => r.role.code === RoleCode.SUPER_ADMIN)).toBe(false);
    expect(auditLogs.some((l) => l.action === 'SUPER_ADMIN_DEMOTED')).toBe(true);
  });

  it('computes impact and suspends member account while preserving historical records and revoking sessions', async () => {
    const prisma: any = {
      user: {
        findFirst: jest
          .fn()
          .mockResolvedValueOnce({
            id: 'u-suspend',
            email: 'member@test.org',
            fullName: 'Suspend Candidate',
            mobileNumber: '9876543210',
            isActive: true,
            deletedAt: null,
            createdAt: new Date(),
            userRoles: [{ role: { code: RoleCode.MEMBER } }],
            memberProfile: {
              id: 'mp-suspend',
              memberNumber: 'BC-2026-0200',
              fullName: 'Suspend Candidate',
              mobileNumber: '9876543210',
              city: 'Rajkot',
              profilePhotoKey: null,
              verificationStatus: VerificationStatus.VERIFIED,
              employerProfile: { id: 'emp-1' },
              bloodDonorProfile: { id: 'bd-1' },
            },
          })
          .mockResolvedValueOnce({
            id: 'actor-super-1',
            passwordHash: validHash,
            lastLoginAt: new Date(),
          }),
        count: jest.fn().mockResolvedValue(2),
        update: jest.fn().mockResolvedValue({}),
      },
      jobListing: { count: jest.fn().mockResolvedValue(2) },
      jobApplication: { count: jest.fn().mockResolvedValue(5) },
      eventRegistration: { count: jest.fn().mockResolvedValue(3) },
      scholarshipApplication: { count: jest.fn().mockResolvedValue(1) },
      assistanceRequest: { count: jest.fn().mockResolvedValue(1) },
      matrimonialProfile: { count: jest.fn().mockResolvedValue(1) },
      communityPost: { count: jest.fn().mockResolvedValue(4) },
      donation: { count: jest.fn().mockResolvedValue(2) },
      userSession: { count: jest.fn().mockResolvedValue(1), updateMany: jest.fn().mockResolvedValue({}) },
      websiteAdmin: { updateMany: jest.fn().mockResolvedValue({}) },
      cityAdminAssignment: { updateMany: jest.fn().mockResolvedValue({}) },
      $transaction: jest.fn().mockImplementation(async (cb: any) => cb(prisma)),
    };

    const auditService = { log: jest.fn().mockResolvedValue({}) };
    const notifications = { notifyUser: jest.fn().mockResolvedValue({}) };

    const svc = new SuperAdminManagementService(
      prisma,
      auditService as any,
      { objectExists: jest.fn(), getSignedDownloadUrl: jest.fn() } as any,
      notifications as any,
    );

    const res = await svc.removeMemberAccount(makeActor(), 'u-suspend', {
      mode: 'SUSPEND',
      reason: 'Policy violation verified by committee',
      confirmPassword: 'SuperSecret@2026',
    });

    expect(res.removed).toBe(true);
    expect(res.mode).toBe('SUSPEND');
    expect(res.historicalRecordsPreserved).toBe(true);
    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'u-suspend' },
        data: expect.objectContaining({ isActive: false }),
      }),
    );
    expect(prisma.userSession.updateMany).toHaveBeenCalled();
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'MEMBER_ACCOUNT_SUSPENDED',
        entityId: 'u-suspend',
      }),
    );
  });
});
