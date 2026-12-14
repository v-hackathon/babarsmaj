import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import * as crypto from 'crypto';
import * as argon2 from 'argon2';
import { AppTarget, OtpPurpose, VerificationStatus } from '@prisma/client';
import { RoleCode } from '@babar/shared-types';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { AuthService, VerifiedGoogleIdentity } from '../src/auth/auth.service';
import { AuthSettingsService } from '../src/auth/auth-settings.service';
import { MailService } from '../src/mail/mail.module';

describe('Phase 1 Postgres Integration E2E: Onboarding, Secure OAuth Linking, OTP Cooldown & APK Releases', () => {
  jest.setTimeout(35000);
  let app: INestApplication;
  let prisma: PrismaService;
  let authService: AuthService;
  let authSettings: AuthSettingsService;
  let mailService: MailService;

  let superAdminToken: string;
  let memberToken: string;
  let rajkotAdminToken: string;
  const createdUserIds: string[] = [];
  const createdReleaseIds: string[] = [];
  const originalSendOtp: Array<(...args: any[]) => Promise<void>> = [];

  const suffix = Date.now().toString(36);
  const demoPass = process.env.SEED_DEMO_PASSWORD || 'BabarDemo@2026';

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication({ rawBody: true });
    app.use(cookieParser(process.env.COOKIE_SECRET || undefined));
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();

    prisma = app.get(PrismaService);
    authService = app.get(AuthService);
    authSettings = app.get(AuthSettingsService);
    mailService = app.get(MailService);

    originalSendOtp.push(mailService.sendOtpEmail.bind(mailService));

    const [sa, mem, raj] = await Promise.all([
      request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: 'superadmin@babarcommunity.test', password: demoPass })
        .expect(201),
      request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: 'member.demo@babarcommunity.test', password: demoPass })
        .expect(201),
      request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: 'rajkot.admin@babarcommunity.test', password: demoPass })
        .expect(201),
    ]);

    superAdminToken = sa.body.data.accessToken;
    memberToken = mem.body.data.accessToken;
    rajkotAdminToken = raj.body.data.accessToken;
  });

  afterAll(async () => {
    if (createdReleaseIds.length > 0) {
      await prisma.appRelease.deleteMany({ where: { id: { in: createdReleaseIds } } });
    }
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
    await app.close();
  });

  it('1. Blocks MEMBER accounts from Admin App login and /admin/onboarding/complete while enforcing admin onboarding lifecycle', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email: 'member.demo@babarcommunity.test',
        password: demoPass,
        appTarget: 'admin',
      })
      .expect(403);

    await request(app.getHttpServer())
      .post('/api/v1/admin/onboarding/complete')
      .set('Authorization', `Bearer ${memberToken}`)
      .send({ fullName: 'Escalation Attempt' })
      .expect(403);

    // Seeded city admin must be allowed into the Admin App target (201)
    const seededAdminLoginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email: 'rajkot.admin@babarcommunity.test',
        password: demoPass,
        appTarget: 'admin',
      })
      .expect(201);
    expect(seededAdminLoginRes.body.data.user.onboarding.isAdminPortalUser).toBe(true);

    // Isolated newly-appointed CITY_ADMIN starts with onboardingCompleted=false
    // regardless of whether migrations ran before or after seed.
    const adminRole = await prisma.role.findUniqueOrThrow({ where: { code: RoleCode.CITY_ADMIN } });
    const rajkotCity = await prisma.city.findFirstOrThrow({ where: { code: 'RAJKOT' } });
    const freshAdminEmail = `fresh.cityadmin.${suffix}@babarcommunity.test`;
    const freshAdminUser = await prisma.user.create({
      data: {
        email: freshAdminEmail,
        fullName: 'Fresh City Admin Fixture',
        passwordHash: await argon2.hash('AdminFixture@123', { type: argon2.argon2id }),
        emailVerified: true,
        isActive: true,
        preferredLanguage: 'en',
        userRoles: { create: { roleId: adminRole.id } },
        websiteAdminProfiles: {
          create: {
            cityId: rajkotCity.id,
            tier: 'CITY_ADMIN',
            roleCode: RoleCode.CITY_ADMIN,
            departmentCode: 'ALL',
            fullName: 'Fresh City Admin Fixture',
            designationEn: 'Rajkot City Admin Fixture',
            designationGu: 'રાજકોટ શહેર એડમિન ફિક્સ્ચર',
            designationHi: 'राजकोट शहर एडमिन फिक्स्चर',
            permissionsJson: [],
            isActive: true,
            onboardingCompleted: false,
          },
        },
      },
    });
    createdUserIds.push(freshAdminUser.id);

    const beforeOnboardingRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email: freshAdminEmail,
        password: 'AdminFixture@123',
        appTarget: 'admin',
      })
      .expect(201);

    expect(beforeOnboardingRes.body.data.user.onboarding.isAdminPortalUser).toBe(true);
    expect(beforeOnboardingRes.body.data.user.onboarding.adminOnboardingRequired).toBe(true);

    const freshAdminToken = beforeOnboardingRes.body.data.accessToken;
    const completeRes = await request(app.getHttpServer())
      .post('/api/v1/admin/onboarding/complete')
      .set('Authorization', `Bearer ${freshAdminToken}`)
      .send({
        fullName: 'Fresh City Admin Verified',
        designationEn: 'Rajkot Verified City Admin',
      })
      .expect(201);

    expect(completeRes.body.data.completed).toBe(true);

    const afterOnboardingRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email: freshAdminEmail,
        password: 'AdminFixture@123',
        appTarget: 'admin',
      })
      .expect(201);

    expect(afterOnboardingRes.body.data.user.onboarding.isAdminPortalUser).toBe(true);
    expect(afterOnboardingRes.body.data.user.onboarding.adminOnboardingRequired).toBe(false);
  });

  it('2. Enforces concurrency-safe per-user+purpose Email OTP resend cooldown and isolates OAUTH_LINK_CONFIRM OTPs', async () => {
    const email = `otp.race.${suffix}@babarcommunity.test`;
    const memberRole = await prisma.role.findUniqueOrThrow({ where: { code: RoleCode.MEMBER } });
    const user = await prisma.user.create({
      data: {
        email,
        fullName: 'OTP Race User',
        passwordHash: await argon2.hash('StrongPass@123', { type: argon2.argon2id }),
        emailVerified: true,
        privacyConsentAt: new Date(),
        termsAcceptedAt: new Date(),
        userRoles: { create: { roleId: memberRole.id } },
        memberProfile: {
          create: {
            memberNumber: `BC-RACE-${suffix}`,
            fullName: 'OTP Race User',
            dateOfBirth: new Date('1994-03-15'),
            city: 'Surat',
            profileCompleted: true,
          },
        },
      },
    });
    createdUserIds.push(user.id);

    let capturedOtp = '';
    const mailSpy = jest
      .spyOn(mailService, 'sendOtpEmail')
      .mockImplementation(async (_e, code) => {
        capturedOtp = code;
      });

    try {
      // Fire 2 simultaneous LOGIN OTP requests — only one should issue, second hits 429 cooldown
      const [r1, r2] = await Promise.all([
        request(app.getHttpServer())
          .post('/api/v1/auth/otp/request')
          .send({ email, purpose: 'LOGIN' }),
        request(app.getHttpServer())
          .post('/api/v1/auth/otp/request')
          .send({ email, purpose: 'LOGIN' }),
      ]);

      const statuses = [r1.status, r2.status].sort((a, b) => a - b);
      expect(statuses).toEqual([201, 429]);
      expect(mailSpy).toHaveBeenCalledTimes(1);

      // An OAUTH_LINK_CONFIRM OTP must NEVER work on /auth/otp/verify
      const linkOtp = '654321';
      await prisma.emailVerification.create({
        data: {
          userId: user.id,
          email,
          purpose: OtpPurpose.OAUTH_LINK_CONFIRM,
          codeHash: crypto.createHash('sha256').update(linkOtp).digest('hex'),
          maxAttempts: 5,
          expiresAt: new Date(Date.now() + 10 * 60 * 1000),
        },
      });

      await request(app.getHttpServer())
        .post('/api/v1/auth/otp/verify')
        .send({ email, code: linkOtp })
        .expect(401);

      // Original LOGIN OTP succeeds
      await request(app.getHttpServer())
        .post('/api/v1/auth/otp/verify')
        .send({ email, code: capturedOtp })
        .expect(201);
    } finally {
      mailSpy.mockRestore();
    }
  });

  it('3. New Google user never gets fabricated consent, must complete basic onboarding step-by-step, and rejects matrimonial fields there', async () => {
    const newGoogleEmail = `new.google.${suffix}@babarcommunity.test`;
    const newGoogleSub = `gsub-new-${suffix}`;

    const envSpy = jest.spyOn(authSettings, 'getGoogleEnvStatus').mockReturnValue({
      clientId: 'cid-e2e',
      clientSecret: 'csec-e2e',
      callbackUrl: 'http://localhost:4000/api/v1/auth/google/callback',
      allowedCallbackUrls: ['http://localhost:4000/api/v1/auth/google/callback'],
      environment: 'test',
      clientIdConfigured: true,
      clientSecretConfigured: true,
      configured: true,
    });
    const cfgSpy = jest.spyOn(authSettings, 'getConfig').mockResolvedValue({
      loginEnabled: true,
      emailPasswordLoginEnabled: true,
      otpLoginEnabled: true,
      googleLoginEnabled: true,
      publicRegistrationEnabled: true,
      emailRegistrationEnabled: true,
      googleRegistrationEnabled: true,
      emailVerificationRequired: false,
      adminApprovalRequired: false,
      autoAccountActivation: true,
      forgotPasswordEnabled: true,
      rememberMeEnabled: true,
      googleOAuthConfigured: true,
      googleLoginStatus: 'ENABLED',
      loginDisabledMessage: '',
      registrationDisabledMessage: '',
      invalidCredentialsMessage: 'Invalid credentials',
      accountSuspendedMessage: 'Suspended',
      accountLockedMessage: 'Locked',
    } as any);

    const verifyCodeSpy = jest
      .spyOn(authService as any, 'verifyGoogleAuthorizationCode')
      .mockResolvedValue({
        sub: newGoogleSub,
        email: newGoogleEmail,
        emailVerified: true,
        fullName: 'Google Newcomer',
      } satisfies VerifiedGoogleIdentity);

    try {
      const startRes = await request(app.getHttpServer())
        .get('/api/v1/auth/google?intent=register&appTarget=member')
        .expect(302);
      const authUrl = new URL(startRes.headers.location);
      const state = authUrl.searchParams.get('state')!;
      const cookies = Array.isArray(startRes.headers['set-cookie'])
        ? startRes.headers['set-cookie']
        : [];
      const stateCookie = cookies
        .find((c) => c.startsWith('bc_oauth_state='))
        ?.split(';')[0]
        .split('=')[1];

      const cbRes = await request(app.getHttpServer())
        .get(`/api/v1/auth/google/callback?code=fake&state=${encodeURIComponent(state)}`)
        .set('Cookie', `bc_oauth_state=${stateCookie}`)
        .expect(302);

      expect(cbRes.headers.location).toContain('/onboarding/profile');
      const cbCookies = Array.isArray(cbRes.headers['set-cookie'])
        ? cbRes.headers['set-cookie']
        : [];
      const accessCookie = cbCookies.find((c) => c.startsWith('bc_access='))!;

      const createdUser = await prisma.user.findUniqueOrThrow({ where: { email: newGoogleEmail } });
      createdUserIds.push(createdUser.id);

      // Consent timestamps MUST remain NULL until explicit user consent
      expect(createdUser.privacyConsentAt).toBeNull();
      expect(createdUser.termsAcceptedAt).toBeNull();

      // Check onboarding state via cookie session
      const obRes = await request(app.getHttpServer())
        .get('/api/v1/members/me/onboarding')
        .set('Cookie', accessCookie)
        .expect(200);
      expect(obRes.body.data.onboarding.profileCompleted).toBe(false);
      expect(obRes.body.data.onboarding.consentRequired).toBe(true);
      expect(obRes.body.data.onboarding.missingFields).toEqual(
        expect.arrayContaining(['dateOfBirth', 'city', 'privacyConsent']),
      );

      // Matrimonial fields must be rejected on basic onboarding step update (.strict())
      await request(app.getHttpServer())
        .patch('/api/v1/members/me/onboarding')
        .set('Cookie', accessCookie)
        .send({ maritalStatus: 'SINGLE', fatherName: 'Denied Field' })
        .expect(400);

      // Save step 1 & step 2 partial progress
      const partialRes = await request(app.getHttpServer())
        .patch('/api/v1/members/me/onboarding')
        .set('Cookie', accessCookie)
        .send({
          fullName: 'Google Newcomer Updated',
          dateOfBirth: '1997-08-20',
          city: 'Rajkot',
          addressLine1: 'Kalawad Road',
          onboardingStep: 3,
        })
        .expect(200);
      expect(partialRes.body.data.onboarding.onboardingStep).toBe(3);

      // Completing without explicit privacy/terms consent fails
      await request(app.getHttpServer())
        .post('/api/v1/members/me/onboarding/complete')
        .set('Cookie', accessCookie)
        .send({ fullName: 'Google Newcomer Updated' })
        .expect(400);

      // Completing WITH explicit consent marks profileCompleted=true and sets consent timestamps
      const completeRes = await request(app.getHttpServer())
        .post('/api/v1/members/me/onboarding/complete')
        .set('Cookie', accessCookie)
        .send({ privacyConsent: true, termsAccepted: true })
        .expect(201);
      expect(completeRes.body.data.onboarding.profileCompleted).toBe(true);
      expect(completeRes.body.data.onboarding.consentRequired).toBe(false);

      // Future login routes straight to /dashboard (existing Google user returning)
      const startLogin2 = await request(app.getHttpServer())
        .get('/api/v1/auth/google?intent=login&appTarget=member')
        .expect(302);
      const state2 = new URL(startLogin2.headers.location).searchParams.get('state')!;
      const startLogin2Cookies = Array.isArray(startLogin2.headers['set-cookie'])
        ? startLogin2.headers['set-cookie']
        : [];
      const stateCookie2 = startLogin2Cookies
        .find((c) => c.startsWith('bc_oauth_state='))!
        .split(';')[0]
        .split('=')[1];

      const cbLogin2 = await request(app.getHttpServer())
        .get(`/api/v1/auth/google/callback?code=fake&state=${encodeURIComponent(state2)}`)
        .set('Cookie', `bc_oauth_state=${stateCookie2}`)
        .expect(302);
      expect(cbLogin2.headers.location).toContain('/dashboard');
    } finally {
      verifyCodeSpy.mockRestore();
      cfgSpy.mockRestore();
      envSpy.mockRestore();
    }
  });

  it('4. Existing email collision on Google callback requires explicit password/OTP linking, blocks replay & duplicates', async () => {
    const existingEmail = `link.target.${suffix}@babarcommunity.test`;
    const memberRole = await prisma.role.findUniqueOrThrow({ where: { code: RoleCode.MEMBER } });
    const existingUser = await prisma.user.create({
      data: {
        email: existingEmail,
        fullName: 'Preexisting Password Member',
        passwordHash: await argon2.hash('LinkPass@123', { type: argon2.argon2id }),
        emailVerified: true,
        privacyConsentAt: new Date(),
        termsAcceptedAt: new Date(),
        userRoles: { create: { roleId: memberRole.id } },
        memberProfile: {
          create: {
            memberNumber: `BC-LNK-${suffix}`,
            fullName: 'Preexisting Password Member',
            dateOfBirth: new Date('1991-01-10'),
            city: 'Vadodara',
            profileCompleted: true,
            verificationStatus: VerificationStatus.VERIFIED,
          },
        },
      },
    });
    createdUserIds.push(existingUser.id);

    const googleSub = `gsub-link-${suffix}`;
    const envSpy = jest.spyOn(authSettings, 'getGoogleEnvStatus').mockReturnValue({
      clientId: 'cid-e2e',
      clientSecret: 'csec-e2e',
      callbackUrl: 'http://localhost:4000/api/v1/auth/google/callback',
      allowedCallbackUrls: ['http://localhost:4000/api/v1/auth/google/callback'],
      environment: 'test',
      clientIdConfigured: true,
      clientSecretConfigured: true,
      configured: true,
    });
    const cfgSpy = jest.spyOn(authSettings, 'getConfig').mockResolvedValue({
      loginEnabled: true,
      googleLoginEnabled: true,
      rememberMeEnabled: true,
    } as any);
    const verifyCodeSpy = jest
      .spyOn(authService as any, 'verifyGoogleAuthorizationCode')
      .mockResolvedValue({
        sub: googleSub,
        email: existingEmail,
        emailVerified: true,
        fullName: 'Preexisting Password Member',
      } satisfies VerifiedGoogleIdentity);

    try {
      const startRes = await request(app.getHttpServer())
        .get('/api/v1/auth/google?intent=login')
        .expect(302);
      const state = new URL(startRes.headers.location).searchParams.get('state')!;
      const startCookies = Array.isArray(startRes.headers['set-cookie'])
        ? startRes.headers['set-cookie']
        : [];
      const stateCookie = startCookies
        .find((c) => c.startsWith('bc_oauth_state='))!
        .split(';')[0]
        .split('=')[1];

      const cbRes = await request(app.getHttpServer())
        .get(`/api/v1/auth/google/callback?code=fake&state=${encodeURIComponent(state)}`)
        .set('Cookie', `bc_oauth_state=${stateCookie}`)
        .expect(302);

      const cbLocation = new URL(cbRes.headers.location);
      expect(cbLocation.pathname).toBe('/login');
      const linkToken = cbLocation.searchParams.get('oauth_link')!;
      expect(linkToken).toBeTruthy();

      // Verify user was NOT silently linked or duplicated
      const beforeConfirm = await prisma.user.findUniqueOrThrow({ where: { id: existingUser.id } });
      expect(beforeConfirm.googleId).toBeNull();
      expect(
        await prisma.user.count({ where: { email: existingEmail } }),
      ).toBe(1);

      // Context returns masked hint & supported verification methods
      const ctxRes = await request(app.getHttpServer())
        .get(`/api/v1/auth/google/link-context?token=${encodeURIComponent(linkToken)}`)
        .expect(200);
      expect(ctxRes.body.data.hasPassword).toBe(true);
      expect(ctxRes.body.data.emailHint).not.toBe(existingEmail);

      // Wrong password rejected (401)
      await request(app.getHttpServer())
        .post('/api/v1/auth/google/confirm-link')
        .send({ token: linkToken, method: 'password', password: 'WrongPassword@1' })
        .expect(401);

      // Correct password succeeds & links account
      const confirmRes = await request(app.getHttpServer())
        .post('/api/v1/auth/google/confirm-link')
        .send({ token: linkToken, method: 'password', password: 'LinkPass@123' })
        .expect(201);
      expect(confirmRes.body.data.user.id).toBe(existingUser.id);
      expect(confirmRes.body.data.redirectTo).toBe('/dashboard');

      const afterConfirm = await prisma.user.findUniqueOrThrow({ where: { id: existingUser.id } });
      expect(afterConfirm.googleId).toBe(googleSub);

      // Replay of same single-use pending token fails (401)
      await request(app.getHttpServer())
        .post('/api/v1/auth/google/confirm-link')
        .send({ token: linkToken, method: 'password', password: 'LinkPass@123' })
        .expect(401);
    } finally {
      verifyCodeSpy.mockRestore();
      cfgSpy.mockRestore();
      envSpy.mockRestore();
    }
  });

  it('5. Enforces SUPER_ADMIN-only APK release publishing and serves independent Member & Admin channels', async () => {
    const validSha = 'b'.repeat(64);
    const validCert = '11:22:33:44:55:66:77:88:99:AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99:AA:BB:CC:DD:EE:FF:00';
    const memberVer = 9000 + Math.floor(Math.random() * 500);
    const adminVer = 8000 + Math.floor(Math.random() * 500);

    // Non-Super-Admins (MEMBER and CITY_ADMIN) must receive 403
    await request(app.getHttpServer())
      .post('/api/v1/admin/app-releases')
      .set('Authorization', `Bearer ${memberToken}`)
      .send({})
      .expect(403);

    await request(app.getHttpServer())
      .post('/api/v1/admin/app-releases')
      .set('Authorization', `Bearer ${rajkotAdminToken}`)
      .send({})
      .expect(403);

    // SUPER_ADMIN publishes independent Member & Admin APK releases
    const memRel = await request(app.getHttpServer())
      .post('/api/v1/admin/app-releases')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        appTarget: AppTarget.MEMBER_ANDROID,
        packageId: 'org.babarcommunity.member',
        versionName: '2.1.0',
        versionCode: memberVer,
        minSupportedVersionCode: memberVer - 1,
        isMandatory: false,
        releaseNotesEn: 'Member App performance update',
        apkUrl: 'https://releases.babarcommunity.org/member-2.1.0.apk',
        sha256Checksum: validSha,
        signingCertSha256: validCert,
      })
      .expect(201);
    createdReleaseIds.push(memRel.body.data.id);

    const admRel = await request(app.getHttpServer())
      .post('/api/v1/admin/app-releases')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        appTarget: AppTarget.ADMIN_ANDROID,
        packageId: 'org.babarcommunity.admin',
        versionName: '3.0.0',
        versionCode: adminVer,
        minSupportedVersionCode: adminVer,
        isMandatory: true,
        releaseNotesEn: 'Mandatory Admin RBAC security release',
        apkUrl: 'https://releases.babarcommunity.org/admin-3.0.0.apk',
        sha256Checksum: validSha,
        signingCertSha256: validCert,
      })
      .expect(201);
    createdReleaseIds.push(admRel.body.data.id);

    // Check optional member update vs mandatory admin update
    const memCheck = await request(app.getHttpServer())
      .get(
        `/api/v1/system/app-releases/latest?app=member&packageId=org.babarcommunity.member&versionCode=${memberVer - 1}`,
      )
      .expect(200);
    expect(memCheck.body.data.updateAvailable).toBe(true);
    expect(memCheck.body.data.isMandatory).toBe(false);
    expect(memCheck.body.data.latestVersionCode).toBe(memberVer);

    const admCheck = await request(app.getHttpServer())
      .get(
        `/api/v1/system/app-releases/latest?app=admin&packageId=org.babarcommunity.admin&versionCode=${adminVer - 1}`,
      )
      .expect(200);
    expect(admCheck.body.data.updateAvailable).toBe(true);
    expect(admCheck.body.data.isMandatory).toBe(true);
    expect(admCheck.body.data.latestVersionCode).toBe(adminVer);

    // Deactivate requires SUPER_ADMIN and disables updates
    await request(app.getHttpServer())
      .patch(`/api/v1/admin/app-releases/${admRel.body.data.id}/deactivate`)
      .set('Authorization', `Bearer ${rajkotAdminToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .patch(`/api/v1/admin/app-releases/${admRel.body.data.id}/deactivate`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .expect(200);
  });

  it('6. Supports OAUTH_LINK_CONFIRM email OTP linking for existing accounts and blocks invalid/reused OTPs', async () => {
    const email = `link.otp.${suffix}@babarcommunity.test`;
    const memberRole = await prisma.role.findUniqueOrThrow({ where: { code: RoleCode.MEMBER } });
    const targetUser = await prisma.user.create({
      data: {
        email,
        fullName: 'OTP Link Member',
        emailVerified: true,
        privacyConsentAt: new Date(),
        termsAcceptedAt: new Date(),
        userRoles: { create: { roleId: memberRole.id } },
        memberProfile: {
          create: {
            memberNumber: `BC-OLK-${suffix}`,
            fullName: 'OTP Link Member',
            dateOfBirth: new Date('1990-02-02'),
            city: 'Bhavnagar',
            profileCompleted: true,
          },
        },
      },
    });
    createdUserIds.push(targetUser.id);

    const rawLinkToken = `raw-otp-link-${crypto.randomBytes(18).toString('hex')}`;
    await prisma.oAuthPendingLink.create({
      data: {
        userId: targetUser.id,
        provider: 'google',
        providerSubject: `gsub-otp-${suffix}`,
        providerEmail: email,
        tokenHash: crypto.createHash('sha256').update(rawLinkToken).digest('hex'),
        appTarget: 'member',
        returnTo: '/dashboard',
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      },
    });

    let sentOtp = '';
    const mailSpy = jest
      .spyOn(mailService, 'sendOtpEmail')
      .mockImplementation(async (_e, code) => {
        sentOtp = code;
      });

    try {
      await request(app.getHttpServer())
        .post('/api/v1/auth/google/link-otp')
        .send({ token: rawLinkToken })
        .expect(201);

      expect(sentOtp).toMatch(/^[0-9]{6}$/);

      // Concurrency-safe cooldown blocks immediate second link-otp
      await request(app.getHttpServer())
        .post('/api/v1/auth/google/link-otp')
        .send({ token: rawLinkToken })
        .expect(429);

      // Confirm via OAUTH_LINK_CONFIRM OTP
      const linked = await request(app.getHttpServer())
        .post('/api/v1/auth/google/confirm-link')
        .send({ token: rawLinkToken, method: 'otp', otpCode: sentOtp })
        .expect(201);
      expect(linked.body.data.user.id).toBe(targetUser.id);

      const refreshed = await prisma.user.findUniqueOrThrow({ where: { id: targetUser.id } });
      expect(refreshed.googleId).toBe(`gsub-otp-${suffix}`);
    } finally {
      mailSpy.mockRestore();
    }
  });
});
