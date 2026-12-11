import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import * as path from 'path';
import {
  CityDepartmentCode,
  ContentStatus,
  InterestStatus,
  VerificationStatus,
  WebsiteAdminTier,
} from '@prisma/client';
import { AuthUserSummary, LocaleCode, PERMISSIONS, RoleCode } from '@babar/shared-types';
import { CityRoutingService } from '../src/cities/cities.service';
import { WebsiteAdminService } from '../src/website-admin/website-admin.service';
import { AdminService } from '../src/admin/admin.service';
import { MembersService } from '../src/members/members.service';
import { JobsService } from '../src/jobs/jobs.service';
import { EducationService } from '../src/education/education.service';
import { EventsService } from '../src/events/events.service';
import { CmsController } from '../src/cms/cms.controller';
import { CmsService } from '../src/cms/cms.service';
import { FinanceService } from '../src/finance/finance.service';
import { AiAssistantService } from '../src/ai-assistant/ai-assistant.service';
import { extractTextFromPdfBuffer } from '../src/ai-assistant/ai-pdf.util';
import { MatrimonialService } from '../src/matrimonial/matrimonial.service';
import { WelfareService } from '../src/welfare/welfare.service';
import { FamiliesService } from '../src/families/families.service';
import { CommunityShareService } from '../src/community-share/community-share.service';
import { MailService } from '../src/mail/mail.module';
import { StorageService } from '../src/storage/storage.module';
import { MaintenanceGuard } from '../src/common/guards/maintenance.guard';
import { ErrorMonitoringService } from '../src/system/error-monitoring.service';
import { validateEnvironment } from '../src/config/env.validation';

const makeActor = (overrides: Partial<AuthUserSummary> = {}): AuthUserSummary => ({
  id: 'user-actor-1',
  memberId: 'member-actor-1',
  email: 'actor@test.org',
  fullName: 'Test Actor',
  preferredLanguage: LocaleCode.EN,
  emailVerified: true,
  isActive: true,
  roles: [RoleCode.MEMBER],
  permissions: [],
  cityAssignments: [],
  ...overrides,
});

const cityAdminActor = (cityId = 'city-rajkot'): AuthUserSummary =>
  makeActor({
    id: 'user-city-admin',
    memberId: 'member-city-admin',
    roles: [RoleCode.CITY_ADMIN],
    permissions: [
      PERMISSIONS.CITIES_MANAGE,
      PERMISSIONS.MEMBERS_VERIFY,
      PERMISSIONS.MEMBERS_READ,
      PERMISSIONS.MEMBERS_WRITE,
      PERMISSIONS.ROLES_MANAGE,
      PERMISSIONS.MATRIMONIAL_MODERATE,
      PERMISSIONS.WELFARE_APPROVE,
      PERMISSIONS.JOBS_MANAGE,
      PERMISSIONS.SCHOLARSHIPS_MANAGE,
      PERMISSIONS.CMS_MANAGE,
    ],
    cityAssignments: [
      {
        id: 'assign-1',
        cityId,
        cityCode: 'RAJKOT',
        cityName: 'Rajkot',
        roleTitle: 'City Administrator',
        departmentCode: CityDepartmentCode.ALL,
        isFallbackCentral: false,
      },
    ],
  });

const superAdminActor = (): AuthUserSummary =>
  makeActor({
    id: 'user-super-admin',
    memberId: 'member-super-admin',
    roles: [RoleCode.SUPER_ADMIN],
    permissions: Object.values(PERMISSIONS),
  });

describe('Production Security & Authorization Regression Tests', () => {
  describe('CityRoutingService RBAC & City Scoping', () => {
    it('fails closed in getAdminScope for member/volunteer/employer without city assignments', () => {
      const routing = new CityRoutingService({} as any, {} as any, {} as any);
      for (const role of [RoleCode.MEMBER, RoleCode.VOLUNTEER, RoleCode.EMPLOYER]) {
        const scope = routing.getAdminScope(makeActor({ roles: [role] }));
        expect(scope).toEqual({ isGlobal: false, allowedCityIds: [] });
      }
      const stateScope = routing.getAdminScope(makeActor({ roles: [RoleCode.STATE_ADMIN] }));
      expect(stateScope.isGlobal).toBe(true);
    });

    it('blocks non-global city admin from creating cities, self-assigning, or assigning executive roles', async () => {
      const prisma: any = {
        city: { findUnique: jest.fn().mockResolvedValue({ id: 'city-rajkot', name: 'Rajkot' }) },
        user: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'target-1',
            fullName: 'Target',
            email: 't@test.org',
            memberProfile: { id: 'm1' },
          }),
        },
        role: { findUnique: jest.fn().mockResolvedValue({ id: 'r1', code: RoleCode.CITY_STAFF }) },
      };
      const routing = new CityRoutingService(
        prisma,
        { log: jest.fn() } as any,
        { notifyUser: jest.fn() } as any,
      );
      const ca = cityAdminActor('city-rajkot');

      await expect(
        routing.createCity(ca, { code: 'TEST', name: 'Test City', state: 'Gujarat' }),
      ).rejects.toThrow(ForbiddenException);

      await expect(
        routing.assignCityRole(ca, {
          cityId: 'city-rajkot',
          userId: 'target-1',
          departmentCode: CityDepartmentCode.ALL,
          roleTitle: 'Super Admin',
          roleCode: RoleCode.SUPER_ADMIN,
        }),
      ).rejects.toThrow(ForbiddenException);

      await expect(
        routing.assignCityRole(ca, {
          cityId: 'city-surat',
          userId: 'target-1',
          departmentCode: CityDepartmentCode.ALL,
          roleTitle: 'City Staff',
          roleCode: RoleCode.CITY_STAFF,
        }),
      ).rejects.toThrow(ForbiddenException);

      await expect(
        routing.assignCityRole(ca, {
          cityId: 'city-rajkot',
          userId: ca.id,
          departmentCode: CityDepartmentCode.ALL,
          roleTitle: 'City Staff',
          roleCode: RoleCode.CITY_STAFF,
        }),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('WebsiteAdminService Executive Escalation Protection', () => {
    it('prevents non-SUPER_ADMIN from creating, modifying, or deleting Super Admin / executive accounts', async () => {
      const prisma: any = {
        websiteAdmin: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'wa-super',
            userId: 'user-super-target',
            roleCode: RoleCode.SUPER_ADMIN,
            tier: WebsiteAdminTier.MAIN_WEBSITE_ADMIN,
            isActive: true,
          }),
          findFirst: jest.fn().mockResolvedValue({ id: 'wa-super' }),
        },
        user: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'target-1',
            fullName: 'Target User',
            email: 'target@test.org',
            memberProfile: { profilePhotoKey: null },
          }),
        },
      };
      const svc = new WebsiteAdminService(
        prisma,
        { log: jest.fn() } as any,
        {} as any,
        {} as any,
        {} as any,
      );
      const ca = cityAdminActor();

      await expect(
        svc.createWebsiteAdmin(ca, {
          userId: 'target-1',
          tier: WebsiteAdminTier.MAIN_WEBSITE_ADMIN,
          roleCode: RoleCode.SUPER_ADMIN,
          designationEn: 'Boss',
        }),
      ).rejects.toThrow(ForbiddenException);

      await expect(
        svc.updateWebsiteAdmin(ca, 'wa-super', { fullName: 'Hacked' }),
      ).rejects.toThrow(ForbiddenException);

      await expect(svc.revokeAdminSessions(ca, 'wa-super')).rejects.toThrow(ForbiddenException);

      await expect(svc.deleteWebsiteAdmin(ca, 'wa-super')).rejects.toThrow(ForbiddenException);
    });
  });

  describe('AdminService Role Assignment & CSV Formula Neutralization', () => {
    it('blocks non-SUPER_ADMIN from assigning executive roles and blocks self-assignment', async () => {
      const prisma: any = {
        user: { findUnique: jest.fn().mockResolvedValue({ id: 'target-1' }) },
        role: { findUnique: jest.fn().mockResolvedValue({ id: 'r-exec', code: RoleCode.MAIN_ADMIN }) },
      };
      const routing = new CityRoutingService(prisma, { log: jest.fn() } as any, {} as any);
      const svc = new AdminService(prisma, {} as any, { log: jest.fn() } as any, routing);
      const ca = cityAdminActor();

      await expect(
        svc.assignRoleToUser(ca, { userId: 'target-1', roleCode: RoleCode.MAIN_ADMIN }),
      ).rejects.toThrow(ForbiddenException);
      await expect(
        svc.assignRoleToUser(superAdminActor(), {
          userId: superAdminActor().id,
          roleCode: RoleCode.CITY_ADMIN,
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('neutralizes spreadsheet formula injection in CSV exports and scopes city admin donations', async () => {
      const prisma: any = {
        donation: {
          findMany: jest.fn().mockResolvedValue([
            {
              donationReference: '=CMD|calc',
              campaign: { title: '+EVIL' },
              amount: 500,
              currency: 'INR',
              paymentStatus: '@SUM(1+1)',
              createdAt: new Date('2026-01-01T00:00:00Z'),
            },
          ]),
        },
      };
      const routing = new CityRoutingService(prisma, { log: jest.fn() } as any, {} as any);
      const svc = new AdminService(prisma, {} as any, { log: jest.fn() } as any, routing);

      const csv = await svc.exportReportCsv('donations', cityAdminActor('city-rajkot'));
      expect(csv).toContain(`"'=CMD|calc"`);
      expect(csv).toContain(`"'+EVIL"`);
      expect(csv).toContain(`"'@SUM(1+1)"`);
      expect(prisma.donation.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { member: { assignedCityId: { in: ['city-rajkot'] } } },
        }),
      );
    });
  });

  describe('MembersService Self-Verification & Upload Signature Enforcement', () => {
    it('blocks self-verification and rejects non-PDF executables uploaded as documents', async () => {
      const prisma: any = {
        memberProfile: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'member-city-admin',
            userId: 'user-city-admin',
            assignedCityId: 'city-rajkot',
            verificationStatus: VerificationStatus.PENDING,
            user: { userRoles: [] },
          }),
        },
      };
      const routing = new CityRoutingService(prisma, { log: jest.fn() } as any, {} as any);
      const storage = new StorageService(new ConfigService({}));
      const svc = new MembersService(
        prisma,
        { log: jest.fn() } as any,
        storage,
        {} as any,
        { notifyUser: jest.fn() } as any,
        routing,
      );

      await expect(
        svc.verifyOrUpdateStatus(cityAdminActor('city-rajkot'), 'member-city-admin', {
          status: VerificationStatus.VERIFIED,
        }),
      ).rejects.toThrow(ForbiddenException);

      await expect(
        svc.uploadMemberDocument('user-city-admin', 'ID_PROOF', {
          buffer: Buffer.from('MZ\x90\x00not-a-pdf'),
          mimetype: 'application/pdf',
          originalname: 'payload.pdf',
          size: 16,
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('JobsService Draft Leak, Mass Assignment & Document Validation', () => {
    it('hides draft jobs from public callers and strips defaultResumeKey mass assignment', async () => {
      const prisma: any = {
        jobListing: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'job-draft-1',
            slug: 'secret-draft',
            status: 'DRAFT',
            assignedCityId: 'city-rajkot',
            city: 'Rajkot',
            employer: {
              companyName: 'Test',
              verificationStatus: VerificationStatus.VERIFIED,
              memberId: 'other',
            },
          }),
        },
        memberProfile: {
          findUniqueOrThrow: jest.fn().mockResolvedValue({
            id: 'member-1',
            city: 'Rajkot',
            assignedCityId: 'city-rajkot',
          }),
        },
        candidateProfile: {
          upsert: jest.fn().mockResolvedValue({ id: 'cp-1' }),
        },
      };
      const routing = new CityRoutingService(prisma, { log: jest.fn() } as any, {} as any);
      const storage = new StorageService(new ConfigService({}));
      const svc = new JobsService(
        prisma,
        { log: jest.fn() } as any,
        storage,
        { notifyUser: jest.fn() } as any,
        routing,
      );

      await expect(svc.getJobBySlugOrId('secret-draft')).rejects.toThrow(NotFoundException);

      await svc.upsertCandidateProfile('user-1', {
        headline: 'Engineer',
        skills: 'Node, TypeScript',
        defaultResumeKey: '../secrets/admin.pdf',
      } as any);
      expect(prisma.candidateProfile.upsert).toHaveBeenCalled();
      const upsertArg = prisma.candidateProfile.upsert.mock.calls[0][0];
      expect(upsertArg.create.defaultResumeKey).toBeUndefined();
      expect(upsertArg.update.defaultResumeKey).toBeUndefined();
    });
  });

  describe('Education, Events & CMS Public Draft Gates + XSS Sanitization', () => {
    it('gates ?all=true behind manage permissions in Education, Events & CMS', async () => {
      const eduPrisma: any = {
        scholarship: { findMany: jest.fn().mockResolvedValue([]) },
      };
      const eduSvc = new EducationService(
        eduPrisma,
        { log: jest.fn() } as any,
        {} as any,
        {} as any,
        {} as any,
      );
      await eduSvc.listScholarships(true, makeActor());
      expect(eduPrisma.scholarship.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { isActive: true } }),
      );
      await eduSvc.listScholarships(true, cityAdminActor());
      expect(eduPrisma.scholarship.findMany).toHaveBeenLastCalledWith(
        expect.objectContaining({ where: {} }),
      );

      const evPrisma: any = {
        event: {
          findMany: jest.fn().mockResolvedValue([]),
          count: jest.fn().mockResolvedValue(0),
        },
      };
      const evSvc = new EventsService(
        evPrisma,
        { log: jest.fn() } as any,
        {} as any,
        {} as any,
        {} as any,
      );
      await evSvc.listEvents({ includeAll: true }, makeActor());
      expect(evPrisma.event.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: expect.objectContaining({ status: 'PUBLISHED' }) }),
      );

      const cmsSvcMock: any = {
        listAnnouncements: jest.fn().mockResolvedValue([]),
        listLeadership: jest.fn().mockResolvedValue([]),
        listGallery: jest.fn().mockResolvedValue([]),
      };
      const cmsCtrl = new CmsController(cmsSvcMock);
      await cmsCtrl.announcements(makeActor(), 'true');
      expect(cmsSvcMock.listAnnouncements).toHaveBeenCalledWith(false, undefined, undefined, undefined);
      await cmsCtrl.announcements(cityAdminActor(), 'true');
      expect(cmsSvcMock.listAnnouncements).toHaveBeenCalledWith(true, undefined, undefined, undefined);
    });

    it('sanitizes XSS without raw fallback in CmsService and rejects javascript: URLs in gallery items', async () => {
      const prisma: any = {
        announcement: {
          create: jest.fn().mockImplementation(async ({ data }: any) => ({ id: 'ann-1', ...data })),
        },
        cmsRevision: {
          count: jest.fn().mockResolvedValue(0),
          create: jest.fn().mockResolvedValue({}),
        },
        city: { findUnique: jest.fn().mockResolvedValue(null) },
        galleryItem: { create: jest.fn() },
      };
      const routing = new CityRoutingService(prisma, { log: jest.fn() } as any, {} as any);
      const cmsSvc = new CmsService(prisma, {} as any, routing, { log: jest.fn() } as any);
      cmsSvc.getWorkflowConfig = jest.fn().mockResolvedValue({ requireApprovalForCityAdmin: false }) as any;

      const created = await cmsSvc.createAnnouncement(
        {
          titleEn: 'Security Notice',
          bodyEn: '<script>alert("xss")</script>',
        },
        superAdminActor(),
      );
      expect(created.bodyEn).toBe('');
      expect(created.bodyEn).not.toContain('<script');

      await expect(
        cmsSvc.createGalleryItem({
          titleEn: 'Bad',
          category: 'General',
          imageUrl: 'javascript:alert(1)',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('strips verificationStatus mass assignment from registerEmployer', async () => {
      const prisma: any = {
        memberProfile: { findUniqueOrThrow: jest.fn().mockResolvedValue({ id: 'm1' }) },
        employerProfile: { upsert: jest.fn().mockResolvedValue({ id: 'emp-1' }) },
      };
      const routing = new CityRoutingService(prisma, { log: jest.fn() } as any, {} as any);
      const eduSvc = new EducationService(
        prisma,
        { log: jest.fn() } as any,
        {} as any,
        {} as any,
        routing,
      );

      await eduSvc.registerEmployer('u1', {
        companyName: 'Acme Corp',
        industry: 'IT',
        city: 'Rajkot',
        verificationStatus: VerificationStatus.VERIFIED,
      } as any);
      const call = prisma.employerProfile.upsert.mock.calls[0][0];
      expect(call.create.verificationStatus).toBeUndefined();
      expect(call.update.verificationStatus).toBeUndefined();
    });
  });

  describe('FinanceService Webhook Signature, Capture Validation & Idempotency Isolation', () => {
    it('verifies Razorpay HMAC signature, rejects underpaid capture, and creates receipt on valid webhook', async () => {
      const secret = 'rzp_test_webhook_secret_123';
      const prisma: any = {
        paymentTransaction: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'tx-1',
            donationId: 'don-1',
            amount: 1000,
            status: 'PENDING',
            donation: { id: 'don-1', currency: 'INR', receipt: null },
          }),
          update: jest.fn().mockResolvedValue({}),
        },
        donation: { update: jest.fn().mockResolvedValue({}) },
        receipt: { create: jest.fn().mockResolvedValue({}) },
        $transaction: jest.fn(async (cb: any) => cb(prisma)),
      };

      const svc = new FinanceService(
        prisma,
        new ConfigService({ RAZORPAY_WEBHOOK_SECRET: secret }),
        { log: jest.fn() } as any,
        {} as any,
        { notifyUser: jest.fn() } as any,
      );

      const payload = {
        event: 'payment.captured',
        payload: {
          payment: {
            entity: {
              id: 'pay_123',
              order_id: 'order_123',
              status: 'captured',
              amount: 100000,
              currency: 'INR',
            },
          },
        },
      };
      const raw = JSON.stringify(payload);
      const validSig = crypto.createHmac('sha256', secret).update(raw).digest('hex');

      await expect(svc.handlePaymentWebhook('bad-sig', raw, payload)).rejects.toThrow(
        UnauthorizedException,
      );

      const okRes = await svc.handlePaymentWebhook(validSig, raw, payload);
      expect(okRes).toEqual({ processed: true });
      expect(prisma.receipt.create).toHaveBeenCalled();

      const underpaidPayload = {
        ...payload,
        payload: { payment: { entity: { ...payload.payload.payment.entity, amount: 500 } } },
      };
      const underRaw = JSON.stringify(underpaidPayload);
      const underSig = crypto.createHmac('sha256', secret).update(underRaw).digest('hex');
      await expect(
        svc.handlePaymentWebhook(underSig, underRaw, underpaidPayload),
      ).rejects.toThrow(BadRequestException);
    });

    it('blocks cross-donor Idempotency-Key replay PII disclosure in createDonation', async () => {
      const prisma: any = {
        paymentTransaction: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'tx-other',
            donation: {
              id: 'don-other',
              campaignId: '11111111-1111-4111-8111-111111111111',
              memberId: 'other-member',
              donorEmail: 'victim@example.com',
            },
          }),
        },
      };
      const svc = new FinanceService(
        prisma,
        new ConfigService({}),
        { log: jest.fn() } as any,
        {} as any,
        { notifyUser: jest.fn() } as any,
      );

      await expect(
        svc.createDonation(
          makeActor({ memberId: 'attacker-member' }),
          {
            campaignId: '11111111-1111-4111-8111-111111111111',
            donorName: 'Attacker',
            donorEmail: 'attacker@example.com',
            donorPhone: '+919999999999',
            amount: 500,
            currency: 'INR',
            paymentMethod: 'BANK_TRANSFER',
            isAnonymousPublic: false,
            donorConsent: true,
          },
          'replayed-key',
        ),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('AI Assistant Session Isolation & PDF Utility Hardening', () => {
    it('blocks anonymous callers from hijacking an authenticated user sessionToken', async () => {
      const prisma: any = {
        aiConversation: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'conv-1',
            sessionToken: 'sess-secret123456',
            userId: 'user-owner-1',
          }),
        },
      };
      const settingsService: any = {
        getSettings: jest.fn().mockResolvedValue({
          enabled: true,
          enabledLanguages: ['en'],
          rateLimitPerMinute: 20,
          retentionDays: 30,
        }),
      };
      const securityService: any = {
        checkRateLimit: jest.fn().mockReturnValue({ allowed: true }),
      };

      const aiSvc = new AiAssistantService(
        prisma,
        {} as any,
        settingsService,
        securityService,
        {} as any,
        { detectLanguage: jest.fn().mockReturnValue({ detectedLanguage: 'en', targetLanguage: 'en' }) } as any,
      );

      await expect(
        aiSvc.handleChat({
          message: 'Hello',
          sessionToken: 'sess-secret123456',
          user: undefined,
        }),
      ).rejects.toThrow(ForbiddenException);

      await expect(aiSvc.clearHistory('sess-secret123456', undefined)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('rejects non-%PDF- offset-0 files in extractTextFromPdfBuffer', () => {
      expect(() =>
        extractTextFromPdfBuffer(Buffer.from('XXXX%PDF-1.4 fake'), 'spoof.pdf'),
      ).toThrow(BadRequestException);
    });
  });

  describe('Matrimonial, Welfare, Families, Community Share & Infra Security', () => {
    it('prevents accepting non-pending matrimonial interests and mismatched photo deletion', async () => {
      const prisma: any = {
        matrimonialInterest: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'int-1',
            status: InterestStatus.WITHDRAWN,
            fromProfile: { memberId: 'm-sender' },
            toProfile: { memberId: 'member-actor-1' },
          }),
        },
        matrimonialPhoto: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'photo-1',
            profileId: 'other-profile',
            profile: { assignedCityId: 'city-rajkot' },
          }),
        },
      };
      const routing = new CityRoutingService(prisma, { log: jest.fn() } as any, {} as any);
      const svc = new MatrimonialService(
        prisma,
        { log: jest.fn() } as any,
        {} as any,
        {} as any,
        {} as any,
        routing,
      );

      await expect(
        svc.respondToInterest(makeActor(), 'int-1', InterestStatus.ACCEPTED),
      ).rejects.toThrow(BadRequestException);

      await expect(
        svc.deletePhotoAdmin(superAdminActor(), 'photo-1', 'reason', 'requested-profile'),
      ).rejects.toThrow(NotFoundException);
    });

    it('enforces disbursement caps & volunteer mass-assignment stripping in WelfareService', async () => {
      const prisma: any = {
        assistanceRequest: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'req-1',
            assignedCityId: 'city-rajkot',
            status: 'APPROVED',
            approvedAmount: 5000,
            disbursements: [{ amount: 4000 }],
          }),
        },
        memberProfile: { findUniqueOrThrow: jest.fn().mockResolvedValue({ id: 'm1' }) },
        volunteer: { upsert: jest.fn().mockResolvedValue({ id: 'vol-1' }) },
      };
      const routing = new CityRoutingService(prisma, { log: jest.fn() } as any, {} as any);
      const svc = new WelfareService(prisma, { log: jest.fn() } as any, {} as any, {} as any, routing);

      await expect(
        svc.recordDisbursement(superAdminActor(), 'req-1', { amount: 2000, referenceCode: 'REF-1' }),
      ).rejects.toThrow(BadRequestException);

      await svc.registerVolunteer('u1', {
        skills: 'First Aid',
        availability: 'Weekends',
        preferredCity: 'Rajkot',
        verifiedStatus: 'VERIFIED',
      } as any);
      const volArg = prisma.volunteer.upsert.mock.calls[0][0];
      expect(volArg.create.verifiedStatus).toBeUndefined();
      expect(volArg.update.verifiedStatus).toBeUndefined();
    });

    it('scopes FamiliesService.listAllFamiliesAdmin by city for city admins', async () => {
      const prisma: any = {
        familyProfile: { findMany: jest.fn().mockResolvedValue([]) },
      };
      const routing = new CityRoutingService(prisma, { log: jest.fn() } as any, {} as any);
      const svc = new FamiliesService(prisma, { log: jest.fn() } as any, routing);

      await expect(svc.listAllFamiliesAdmin(makeActor())).rejects.toThrow(ForbiddenException);
      await svc.listAllFamiliesAdmin(
        makeActor({
          ...cityAdminActor('city-rajkot'),
          permissions: [PERMISSIONS.FAMILIES_READ],
        }),
      );
      expect(prisma.familyProfile.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            headMember: { assignedCityId: { in: ['city-rajkot'] } },
          }),
        }),
      );
    });

    it('resets edited CommunityShare post to PENDING when pre-moderation is enabled', async () => {
      const prisma: any = {
        communityPost: {
          findFirst: jest
            .fn()
            .mockResolvedValue({ id: 'p1', authorMemberId: 'member-actor-1', status: 'APPROVED' }),
          update: jest.fn().mockResolvedValue({ id: 'p1', status: 'PENDING' }),
        },
        systemSetting: { findUnique: jest.fn().mockResolvedValue({ value: 'true' }) },
      };
      const svc = new CommunityShareService(prisma, {} as any, {} as any);
      await svc.updateOwnPost(makeActor(), 'p1', { title: 'Edited Title After Approval' });
      expect(prisma.communityPost.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ status: 'PENDING' }),
        }),
      );
    });

    it('enforces MailService & StorageService fail-closed production guards and path traversal boundary', async () => {
      const prevEnv = process.env.NODE_ENV;
      const emptyCfg = { get: () => undefined } as unknown as ConfigService;
      try {
        process.env.NODE_ENV = 'production';
        const mail = new MailService(emptyCfg);
        await expect(
          mail.sendEmail({ to: 'u@example.com', subject: 'OTP', html: '123', text: '123' }),
        ).rejects.toThrow();

        expect(() => new StorageService(emptyCfg)).toThrow();
      } finally {
        process.env.NODE_ENV = prevEnv;
      }

      const storage = new StorageService({
        get: (key: string) =>
          key === 'LOCAL_STORAGE_PATH'
            ? './storage/private'
            : key === 'SIGNED_URL_SECRET'
              ? 'test-secret'
              : undefined,
      } as unknown as ConfigService);
      const localRoot = path.resolve('./storage/private');
      const siblingBypass = await (storage as any).resolveExistingLocalFile(
        `../private-evil/secret.txt`,
      );
      expect(siblingBypass).toBeNull();
      expect(
        path.resolve(localRoot, '../private-evil/secret.txt').startsWith(localRoot + path.sep),
      ).toBe(false);
    });

    it('prevents MaintenanceGuard /admin/ substring spoof while allowing genuine admin API paths', async () => {
      const maintenanceSvc: any = {
        getConfig: jest.fn().mockResolvedValue({
          enabled: true,
          announcement: 'Maintenance',
          expectedCompletionAt: null,
        }),
      };
      const guard = new MaintenanceGuard(maintenanceSvc);
      const makeCtx = (url: string) =>
        ({
          switchToHttp: () => ({
            getRequest: () => ({ originalUrl: url, user: makeActor() }),
          }),
        }) as any;

      await expect(guard.canActivate(makeCtx('/api/v1/public/slug/admin/spoof'))).rejects.toThrow(
        ServiceUnavailableException,
      );
      await expect(
        guard.canActivate(makeCtx('/api/v1/welfare/admin/applications')),
      ).resolves.toBe(true);
    });

    it('scrubs API keys and nested array secrets in ErrorMonitoringService', () => {
      const ems = new ErrorMonitoringService({ log: jest.fn() } as any);
      const scrubbed = ems.scrubMetadata({
        token: 'super-secret',
        items: [
          'leak AIzaSyA12345678901234567890',
          { nestedKey: 'sk-1234567890123456789012345' },
        ],
      });
      expect(scrubbed.token).toBe('[REDACTED]');
      expect((scrubbed.items as any[])[0]).toContain('[REDACTED_API_KEY]');
      expect((scrubbed.items as any[])[1].nestedKey).toContain('[REDACTED_API_KEY]');
    });

    it('rejects weak/local/missing configuration in validateEnvironment when NODE_ENV=production', () => {
      expect(() =>
        validateEnvironment({
          NODE_ENV: 'production',
          DATABASE_URL: 'postgresql://u:p@db.example.com:5432/babar',
          JWT_ACCESS_SECRET: 'change-me-too-short',
          JWT_REFRESH_SECRET: 'change-me-too-short',
          SIGNED_URL_SECRET: 'dev-signed-url-secret',
          STORAGE_DRIVER: 'local',
        }),
      ).toThrow(/Invalid production environment configuration/);

      expect(() =>
        validateEnvironment({
          NODE_ENV: 'production',
          DATABASE_URL: 'postgresql://u:p@db.example.com:5432/babar',
          JWT_ACCESS_SECRET: 'prod-access-secret-with-more-than-32-chars-ok',
          JWT_REFRESH_SECRET: 'prod-refresh-secret-with-more-than-32-chars-ok',
          SIGNED_URL_SECRET: 'prod-signed-url-secret-at-least-24-chars',
          APP_URL: 'https://babarcommunity.org',
          API_URL: 'https://api.babarcommunity.org',
          CORS_ORIGINS: 'https://babarcommunity.org',
          SMTP_HOST: 'smtp.resend.com',
          SMTP_USER: 'resend',
          SMTP_PASS: 're_live_secret_token',
          STORAGE_DRIVER: 's3',
          S3_BUCKET: 'babar-prod-private',
          S3_ACCESS_KEY_ID: 'key-id',
          S3_SECRET_ACCESS_KEY: 'secret-key',
        }),
      ).not.toThrow();

      expect(() =>
        validateEnvironment({
          NODE_ENV: 'production',
          DATABASE_URL: 'postgresql://u:p@db.example.com:5432/babar',
          JWT_ACCESS_SECRET: 'prod-access-secret-with-more-than-32-chars-ok',
          JWT_REFRESH_SECRET: 'prod-refresh-secret-with-more-than-32-chars-ok',
          SIGNED_URL_SECRET: 'prod-signed-url-secret-at-least-24-chars',
          APP_URL: 'https://babarcommunity.org',
          API_URL: 'https://api.babarcommunity.org',
          CORS_ORIGINS: 'https://babarcommunity.org',
          SMTP_HOST: 'smtp.resend.com',
          SMTP_USER: 'resend',
          SMTP_PASS: 're_live_secret_token',
          STORAGE_DRIVER: 'cloudinary',
          CLOUDINARY_CLOUD_NAME: 'demo-cloud-name',
          CLOUDINARY_API_KEY: '123456789012345',
          CLOUDINARY_API_SECRET: 'synthetic-cloudinary-secret-for-unit-test',
        }),
      ).not.toThrow();

      expect(() =>
        validateEnvironment({
          NODE_ENV: 'production',
          DATABASE_URL: 'postgresql://u:p@db.example.com:5432/babar',
          JWT_ACCESS_SECRET: 'prod-access-secret-with-more-than-32-chars-ok',
          JWT_REFRESH_SECRET: 'prod-refresh-secret-with-more-than-32-chars-ok',
          SIGNED_URL_SECRET: 'prod-signed-url-secret-at-least-24-chars',
          APP_URL: 'https://babarcommunity.org',
          API_URL: 'https://api.babarcommunity.org',
          CORS_ORIGINS: 'https://babarcommunity.org',
          SMTP_HOST: 'smtp.resend.com',
          SMTP_USER: 'resend',
          SMTP_PASS: 're_live_secret_token',
          STORAGE_DRIVER: 'cloudinary',
          CLOUDINARY_CLOUD_NAME: '',
          CLOUDINARY_API_KEY: '',
          CLOUDINARY_API_SECRET: '',
        }),
      ).toThrow(/CLOUDINARY_CLOUD_NAME/);
    });
  });
});
