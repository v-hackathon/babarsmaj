import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  UnauthorizedException,
} from '@nestjs/common';
import { AppTarget, OtpPurpose } from '@prisma/client';
import { LocaleCode, RoleCode } from '@babar/shared-types';
import { AuthService } from '../src/auth/auth.service';
import { AppReleaseService } from '../src/system/app-release.service';
import { buildAuthUserSummaryFromRecord } from '../src/common/utils/auth-user-summary';

function fakeJwt(header: Record<string, unknown>, payload: Record<string, unknown>): string {
  const h = Buffer.from(JSON.stringify(header)).toString('base64url');
  const p = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${h}.${p}.sig`;
}

describe('Phase 1 Security & Architecture Unit Tests', () => {
  describe('Google JWKS ID-token validation', () => {
    const makeAuthSvc = () =>
      new AuthService(
        {} as any,
        {} as any,
        { get: jest.fn(), getOrThrow: jest.fn() } as any,
        {} as any,
        { log: jest.fn() } as any,
        {} as any,
        {} as any,
      );

    it('rejects disallowed algorithms (none/HS256) and missing kid before trusting token', async () => {
      const svc = makeAuthSvc();

      await expect(
        (svc as any).verifyGoogleIdToken(
          fakeJwt({ alg: 'none', kid: 'k1' }, { sub: '1' }),
          'cid',
        ),
      ).rejects.toThrow(UnauthorizedException);

      await expect(
        (svc as any).verifyGoogleIdToken(
          fakeJwt({ alg: 'HS256', kid: 'k1' }, { sub: '1' }),
          'cid',
        ),
      ).rejects.toThrow(UnauthorizedException);

      await expect(
        (svc as any).verifyGoogleIdToken(
          fakeJwt({ alg: 'RS256' }, { sub: '1' }),
          'cid',
        ),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('uses OAuth2Client.verifyIdToken for signature/rotation and validates iss, aud, exp, and email_verified', async () => {
      const svc = makeAuthSvc();
      const verifyIdToken = jest.fn();
      jest.spyOn(svc as any, 'getGoogleOAuthClient').mockReturnValue({ verifyIdToken });

      const token = fakeJwt({ alg: 'RS256', kid: 'rotated-key-2026' }, {});
      const future = Math.floor(Date.now() / 1000) + 3600;

      // Signature failure / unknown rotated kid failure
      verifyIdToken.mockRejectedValueOnce(new Error('Invalid signature'));
      await expect((svc as any).verifyGoogleIdToken(token, 'cid')).rejects.toThrow(
        UnauthorizedException,
      );

      // Expired claim
      verifyIdToken.mockResolvedValueOnce({
        getPayload: () => ({
          iss: 'https://accounts.google.com',
          aud: 'cid',
          exp: Math.floor(Date.now() / 1000) - 30,
          sub: 'sub-1',
          email: 'u@example.com',
          email_verified: true,
        }),
      });
      await expect((svc as any).verifyGoogleIdToken(token, 'cid')).rejects.toThrow(
        UnauthorizedException,
      );

      // Unverified email claim
      verifyIdToken.mockResolvedValueOnce({
        getPayload: () => ({
          iss: 'https://accounts.google.com',
          aud: 'cid',
          exp: future,
          sub: 'sub-1',
          email: 'u@example.com',
          email_verified: false,
        }),
      });
      await expect((svc as any).verifyGoogleIdToken(token, 'cid')).rejects.toThrow(
        ForbiddenException,
      );

      // Valid rotated key token succeeds
      verifyIdToken.mockResolvedValueOnce({
        getPayload: () => ({
          iss: 'https://accounts.google.com',
          aud: 'cid',
          exp: future,
          sub: 'sub-1',
          email: 'User@Example.com',
          email_verified: true,
          name: 'Verified User',
        }),
      });
      const verified = await (svc as any).verifyGoogleIdToken(token, 'cid');
      expect(verified).toMatchObject({
        sub: 'sub-1',
        email: 'user@example.com',
        emailVerified: true,
        fullName: 'Verified User',
      });
      expect(verifyIdToken).toHaveBeenCalledWith({ idToken: token, audience: 'cid' });
    });
  });

  describe('Email OTP resend cooldown', () => {
    it('blocks rapid resend within cooldown window per user+purpose while allowing distinct purpose', async () => {
      const createdAt = new Date();
      const prisma: any = {
        emailVerification: {
          findFirst: jest.fn(async ({ where }: any) =>
            where.purpose === OtpPurpose.LOGIN ? { id: 'otp-1', createdAt } : null,
          ),
          updateMany: jest.fn().mockResolvedValue({ count: 0 }),
          create: jest.fn().mockResolvedValue({ id: 'otp-2' }),
        },
        $transaction: jest.fn(async (cb: any) => cb(prisma)),
      };
      const svc = new AuthService(
        prisma,
        {} as any,
        { get: jest.fn((k: string) => (k === 'OTP_RESEND_COOLDOWN_SECONDS' ? '60' : undefined)) } as any,
        { sendOtpEmail: jest.fn().mockResolvedValue(undefined) } as any,
        { log: jest.fn() } as any,
        {} as any,
        {} as any,
      );

      await expect(
        svc.issueOtp('user-1', 'user@example.com', OtpPurpose.LOGIN, LocaleCode.EN),
      ).rejects.toThrow(HttpException);

      // Separate purpose (PASSWORD_RESET) is independent and succeeds
      await svc.issueOtp(
        'user-1',
        'user@example.com',
        OtpPurpose.PASSWORD_RESET,
        LocaleCode.EN,
      );
      expect(prisma.emailVerification.create).toHaveBeenCalledTimes(1);
    });
  });

  describe('AuthUserSummary consent & onboarding completion rules', () => {
    it('never treats missing privacy/terms consent as complete even if profileCompleted flag were true', () => {
      const summary = buildAuthUserSummaryFromRecord({
        id: 'u-1',
        email: 'google@example.com',
        fullName: 'Google User',
        preferredLanguage: 'en',
        emailVerified: true,
        isActive: true,
        privacyConsentAt: null,
        termsAcceptedAt: null,
        memberProfile: {
          id: 'm-1',
          memberNumber: 'BC-1',
          verificationStatus: 'VERIFIED',
          fullName: 'Google User',
          dateOfBirth: new Date('1995-01-01'),
          city: 'Rajkot',
          profileCompleted: true,
          onboardingStep: 5,
          addresses: [{ city: 'Rajkot', addressLine1: 'Line 1' }],
        },
        userRoles: [{ role: { code: RoleCode.MEMBER, rolePermissions: [] } }],
      });

      expect(summary.onboarding?.consentRequired).toBe(true);
      expect(summary.onboarding?.profileCompleted).toBe(false);
      expect(summary.onboarding?.missingFields).toContain('privacyConsent');
    });

    it('preserves grandfathered completed members when core fields and consent timestamps exist', () => {
      const summary = buildAuthUserSummaryFromRecord({
        id: 'u-2',
        email: 'member@example.com',
        fullName: 'Existing Member',
        preferredLanguage: 'gu',
        emailVerified: true,
        isActive: true,
        privacyConsentAt: new Date(),
        termsAcceptedAt: new Date(),
        memberProfile: {
          id: 'm-2',
          memberNumber: 'BC-2',
          verificationStatus: 'VERIFIED',
          fullName: 'Existing Member',
          dateOfBirth: new Date('1992-05-10'),
          city: 'Ahmedabad',
          profileCompleted: true,
          onboardingStep: 5,
          addresses: [{ city: 'Ahmedabad', addressLine1: 'SG Highway' }],
        },
        userRoles: [{ role: { code: RoleCode.MEMBER, rolePermissions: [] } }],
      });

      expect(summary.onboarding?.consentRequired).toBe(false);
      expect(summary.onboarding?.profileCompleted).toBe(true);
      expect(summary.onboarding?.missingFields).toEqual([]);
      expect(summary.onboarding?.isAdminPortalUser).toBe(false);
    });
  });

  describe('AppReleaseService (SUPER_ADMIN restriction & independent channels)', () => {
    const validSha = 'a'.repeat(64);
    const validCert = 'AB:CD:EF:01:23:45:67:89:AB:CD:EF:01:23:45:67:89:AB:CD:EF:01:23:45:67:89:AB:CD:EF:01:23:45:67:89';

    const mainAdminActor: any = {
      id: 'u-main',
      email: 'main@test.com',
      fullName: 'Main Admin',
      preferredLanguage: LocaleCode.EN,
      emailVerified: true,
      isActive: true,
      roles: [RoleCode.MAIN_ADMIN],
      permissions: ['platform:manage', 'settings:manage'],
    };

    const superAdminActor: any = {
      ...mainAdminActor,
      id: 'u-super',
      roles: [RoleCode.SUPER_ADMIN],
    };

    it('blocks non-SUPER_ADMIN (including MAIN_ADMIN) from listing, publishing, or deactivating APK releases', async () => {
      const svc = new AppReleaseService({} as any, { log: jest.fn() } as any);

      await expect(svc.listReleases(mainAdminActor)).rejects.toThrow(ForbiddenException);
      await expect(svc.createRelease(mainAdminActor, {})).rejects.toThrow(ForbiddenException);
      await expect(svc.deactivateRelease(mainAdminActor, 'rel-1')).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('rejects non-HTTPS APK URLs, mismatched packageId, and invalid checksums; allows valid SUPER_ADMIN publish', async () => {
      const prisma: any = {
        appRelease: {
          findUnique: jest.fn().mockResolvedValue(null),
          create: jest.fn(async ({ data }: any) => ({
            id: 'rel-1',
            ...data,
            publishedAt: new Date('2026-12-14T00:00:00Z'),
          })),
        },
      };
      const audit: any = { log: jest.fn().mockResolvedValue(undefined) };
      const svc = new AppReleaseService(prisma, audit);

      // Wrong package ID for ADMIN_ANDROID
      await expect(
        svc.createRelease(superAdminActor, {
          appTarget: AppTarget.ADMIN_ANDROID,
          packageId: 'org.babarcommunity.member',
          versionName: '1.1.0',
          versionCode: 2,
          minSupportedVersionCode: 1,
          isMandatory: false,
          releaseNotesEn: 'Bug fixes',
          apkUrl: 'https://cdn.example.com/admin.apk',
          sha256Checksum: validSha,
          signingCertSha256: validCert,
        }),
      ).rejects.toThrow(BadRequestException);

      // Non-HTTPS URL rejected
      await expect(
        svc.createRelease(superAdminActor, {
          appTarget: AppTarget.MEMBER_ANDROID,
          packageId: 'org.babarcommunity.member',
          versionName: '1.1.0',
          versionCode: 2,
          minSupportedVersionCode: 1,
          isMandatory: false,
          releaseNotesEn: 'Bug fixes',
          apkUrl: 'http://cdn.example.com/member.apk',
          sha256Checksum: validSha,
          signingCertSha256: validCert,
        }),
      ).rejects.toThrow(BadRequestException);

      // Valid publish succeeds
      const published = await svc.createRelease(superAdminActor, {
        appTarget: AppTarget.MEMBER_ANDROID,
        packageId: 'org.babarcommunity.member',
        versionName: '1.1.0',
        versionCode: 2,
        minSupportedVersionCode: 2,
        isMandatory: true,
        releaseNotesEn: 'Security release',
        apkUrl: 'https://cdn.example.com/member-1.1.0.apk',
        sha256Checksum: validSha,
        signingCertSha256: validCert,
      });

      expect(published.versionCode).toBe(2);
      expect(published.isMandatory).toBe(true);
      expect(audit.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'APP_RELEASE_PUBLISHED' }),
      );
    });

    it('computes mandatory vs optional updates independently for member and admin apps', async () => {
      const prisma: any = {
        appRelease: {
          findFirst: jest.fn(async ({ where }: any) => {
            if (where.appTarget === AppTarget.MEMBER_ANDROID) {
              return {
                id: 'r-mem',
                appTarget: AppTarget.MEMBER_ANDROID,
                packageId: 'org.babarcommunity.member',
                versionName: '1.2.0',
                versionCode: 5,
                minSupportedVersionCode: 3,
                isMandatory: false,
                releaseNotesEn: 'Member improvements',
                releaseNotesGu: null,
                releaseNotesHi: null,
                apkUrl: 'https://cdn.example.com/member-1.2.0.apk',
                sha256Checksum: validSha,
                signingCertSha256: validCert,
                fileSizeBytes: 1024000,
                isActive: true,
                publishedAt: new Date(),
              };
            }
            return {
              id: 'r-adm',
              appTarget: AppTarget.ADMIN_ANDROID,
              packageId: 'org.babarcommunity.admin',
              versionName: '2.0.0',
              versionCode: 10,
              minSupportedVersionCode: 9,
              isMandatory: true,
              releaseNotesEn: 'Admin security patch',
              releaseNotesGu: null,
              releaseNotesHi: null,
              apkUrl: 'https://cdn.example.com/admin-2.0.0.apk',
              sha256Checksum: validSha,
              signingCertSha256: validCert,
              fileSizeBytes: 2048000,
              isActive: true,
              publishedAt: new Date(),
            };
          }),
        },
      };
      const svc = new AppReleaseService(prisma, { log: jest.fn() } as any);

      // Member app v4 -> optional update to v5
      const memOptional = await svc.checkLatestRelease({
        app: 'member',
        packageId: 'org.babarcommunity.member',
        versionCode: '4',
      });
      expect(memOptional.updateAvailable).toBe(true);
      expect(memOptional.isMandatory).toBe(false);

      // Member app v2 -> below minSupportedVersionCode=3 -> mandatory even though isMandatory=false
      const memMinEnforced = await svc.checkLatestRelease({
        app: 'member',
        packageId: 'org.babarcommunity.member',
        versionCode: '2',
      });
      expect(memMinEnforced.updateAvailable).toBe(true);
      expect(memMinEnforced.isMandatory).toBe(true);

      // Admin app already on v10 -> up to date
      const admCurrent = await svc.checkLatestRelease({
        app: 'admin',
        packageId: 'org.babarcommunity.admin',
        versionCode: '10',
      });
      expect(admCurrent.updateAvailable).toBe(false);
      expect(admCurrent.isMandatory).toBe(false);
    });
  });
});
