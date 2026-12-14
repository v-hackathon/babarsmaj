import { ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RoleCode } from '@babar/shared-types';
import { AuthSettingsService } from '../src/auth/auth-settings.service';
import { AuthService, VerifiedGoogleIdentity } from '../src/auth/auth.service';
import { CmsService } from '../src/cms/cms.service';

describe('Auth Settings, Google OAuth & Complete CMS Unit Tests', () => {
  it('blocks non-Super Admin from modifying global authentication settings', async () => {
    const prisma: any = {
      systemSetting: { findUnique: jest.fn().mockResolvedValue(null), upsert: jest.fn() },
    };
    const config: any = { get: jest.fn().mockReturnValue('') };
    const audit: any = { log: jest.fn() };
    const svc = new AuthSettingsService(prisma, config as ConfigService, audit);

    await expect(
      svc.updateSettings(
        {
          id: 'u-city',
          email: 'city@test',
          fullName: 'City Admin',
          preferredLanguage: 'en' as any,
          emailVerified: true,
          isActive: true,
          roles: [RoleCode.CITY_ADMIN],
          permissions: [],
        },
        { publicRegistrationEnabled: false },
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('reports Google OAuth status as PENDING_CONFIGURATION when env keys missing and DISABLED when toggled off', async () => {
    const prisma: any = {
      systemSetting: { findUnique: jest.fn().mockResolvedValue(null) },
    };
    const config: any = { get: jest.fn().mockReturnValue('') };
    const audit: any = { log: jest.fn() };
    const svc = new AuthSettingsService(prisma, config as ConfigService, audit);

    const cfg = await svc.getConfig(true);
    expect(cfg.googleOAuthConfigured).toBe(false);
    expect(cfg.googleLoginStatus).toBe('PENDING_CONFIGURATION');

    prisma.systemSetting.findUnique.mockResolvedValue({
      key: 'auth_settings',
      value: JSON.stringify({ googleLoginEnabled: false }),
      updatedAt: new Date(),
    });
    const cfgOff = await svc.getConfig(true);
    expect(cfgOff.googleLoginStatus).toBe('DISABLED');
  });

  it('rejects email registration cleanly when publicRegistrationEnabled is false', async () => {
    const prisma: any = {
      user: { findUnique: jest.fn() },
    };
    const authSettings: any = {
      getConfig: jest.fn().mockResolvedValue({
        publicRegistrationEnabled: false,
        emailRegistrationEnabled: true,
        registrationDisabledMessage: 'Public signup closed.',
      }),
    };
    const authSvc = new AuthService(
      prisma,
      {} as any,
      { get: jest.fn() } as any,
      {} as any,
      { log: jest.fn() } as any,
      {} as any,
      authSettings,
    );

    await expect(authSvc.register({}, {})).rejects.toThrow(ForbiddenException);
  });

  it('handles Google OAuth cancellation, state mismatch, existing account linking & duplicate-free login', async () => {
    const cfg = {
      loginEnabled: true,
      googleLoginEnabled: true,
      publicRegistrationEnabled: false,
      googleRegistrationEnabled: false,
      rememberMeEnabled: true,
      autoAccountActivation: false,
      adminApprovalRequired: true,
    };

    const prisma: any = {
      user: {
        findFirst: jest.fn(),
        update: jest.fn().mockResolvedValue({}),
        findUniqueOrThrow: jest.fn().mockResolvedValue({
          id: 'u1',
          email: 'member@test.com',
          fullName: 'Test Member',
          preferredLanguage: 'en',
          emailVerified: true,
          isActive: true,
          userRoles: [{ role: { code: 'MEMBER', rolePermissions: [] } }],
          cityAssignments: [],
          websiteAdminProfiles: [],
        }),
      },
      userSession: { create: jest.fn().mockResolvedValue({}) },
    };

    const configSvc: any = {
      get: jest.fn((k: string) => {
        if (k === 'APP_URL') return 'http://localhost:3000';
        if (k === 'CSRF_SECRET') return 'test-csrf-secret';
        if (k === 'GOOGLE_CLIENT_ID') return 'gid';
        if (k === 'GOOGLE_CLIENT_SECRET') return 'gsecret';
        return '';
      }),
      getOrThrow: jest.fn().mockReturnValue('test-jwt-secret'),
    };

    const authSvc = new AuthService(
      prisma,
      { signAsync: jest.fn().mockResolvedValue('jwt.access.token') } as any,
      configSvc,
      {} as any,
      { log: jest.fn() } as any,
      {} as any,
      {
        getConfig: jest.fn().mockResolvedValue(cfg),
        getGoogleEnvStatus: jest.fn().mockReturnValue({
          clientId: 'gid',
          clientSecret: 'gsecret',
          callbackUrl: 'http://localhost:4000/api/v1/auth/google/callback',
          configured: true,
        }),
      } as any,
    );

    // 1. Cancelled auth
    const cancelled = await authSvc.handleGoogleCallback({ error: 'access_denied' }, {});
    expect(cancelled.authenticated).toBe(false);
    if (!cancelled.authenticated) expect(cancelled.errorCode).toBe('cancelled');

    // 2. Tampered state
    const badState = await authSvc.handleGoogleCallback(
      { code: 'c1', state: 'bad.sig', stateCookie: 'nonce' },
      {},
    );
    expect(badState.authenticated).toBe(false);
    if (!badState.authenticated) expect(badState.errorCode).toBe('invalid_state');

    // 3. Valid state + unlinked existing email requires explicit verification (no silent link)
    const redirect = await authSvc.buildGoogleAuthRedirect({ intent: 'login', returnTo: '/dashboard' });
    expect(redirect.ok).toBe(true);
    if (!redirect.ok) return;
    const stateParam = new URL(redirect.authUrl).searchParams.get('state')!;

    jest
      .spyOn(authSvc as any, 'verifyGoogleAuthorizationCode')
      .mockResolvedValue({
        sub: 'google-sub-123',
        email: 'member@test.com',
        emailVerified: true,
        fullName: 'Test Member',
      } satisfies VerifiedGoogleIdentity);

    prisma.oAuthPendingLink = {
      updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      create: jest.fn().mockResolvedValue({ id: 'link-1' }),
    };
    prisma.$transaction = jest.fn(async (cb: any) => cb(prisma));

    prisma.user.findFirst.mockResolvedValueOnce({
      id: 'u1',
      email: 'member@test.com',
      googleId: null,
      isActive: true,
      deletedAt: null,
      emailVerifiedAt: null,
      userRoles: [{ role: { code: 'MEMBER' } }],
    });

    const linkRequired = await authSvc.handleGoogleCallback(
      { code: 'valid-code', state: stateParam, stateCookie: redirect.stateNonce },
      {},
    );
    expect(linkRequired.authenticated).toBe(false);
    if (!linkRequired.authenticated) {
      expect(linkRequired.errorCode).toBe('oauth_link_required');
      expect(linkRequired.redirectTo).toContain('/login?oauth_link=');
    }
    expect(prisma.user.update).not.toHaveBeenCalled();

    // 3b. Already-linked user signs in cleanly
    prisma.user.findFirst.mockResolvedValueOnce({
      id: 'u1',
      email: 'member@test.com',
      googleId: 'google-sub-123',
      isActive: true,
      deletedAt: null,
      emailVerifiedAt: new Date(),
      userRoles: [{ role: { code: 'MEMBER' } }],
    });
    const linkedLogin = await authSvc.handleGoogleCallback(
      { code: 'valid-code', state: stateParam, stateCookie: redirect.stateNonce },
      {},
    );
    expect(linkedLogin.authenticated).toBe(true);

    // 4. New user when publicRegistrationEnabled=false is blocked cleanly
    prisma.user.findFirst.mockResolvedValueOnce(null);
    const blockedSignup = await authSvc.handleGoogleCallback(
      { code: 'valid-code', state: stateParam, stateCookie: redirect.stateNonce },
      {},
    );
    expect(blockedSignup.authenticated).toBe(false);
    if (!blockedSignup.authenticated) expect(blockedSignup.errorCode).toBe('registration_disabled');
  });

  it('sanitizes dangerous HTML tags/attributes and blocks unauthorized city CMS mutations', async () => {
    const cityRouting: any = {
      getAdminScope: jest.fn().mockReturnValue({ isGlobal: false, allowedCityIds: ['city-rajkot'] }),
    };
    const cms = new CmsService({} as any, {} as any, cityRouting, { log: jest.fn() } as any);

    const cleaned = cms.sanitizeRichHtml(
      '<h2>Hello</h2><script>alert(1)</script><p onclick="evil()">Safe</p><a href="javascript:alert(2)">Link</a>',
    );
    expect(cleaned).not.toContain('<script');
    expect(cleaned).not.toContain('onclick');
    expect(cleaned).not.toContain('javascript:');

    await expect(
      cms.createAnnouncement(
        {
          titleEn: 'Surat update',
          bodyEn: '<p>Test</p>',
          cityId: 'city-surat',
        },
        {
          id: 'u-rjk',
          email: 'rjk@test',
          fullName: 'Rajkot Admin',
          preferredLanguage: 'en' as any,
          emailVerified: true,
          isActive: true,
          roles: [RoleCode.CITY_ADMIN],
          permissions: [],
        },
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('resolves local vs production Google OAuth callback URLs without trailing slashes or quotes', () => {
    const makeService = (envMap: Record<string, string>) =>
      new AuthSettingsService(
        {} as any,
        { get: jest.fn((k: string) => envMap[k] ?? '') } as any,
        { log: jest.fn() } as any,
      );

    const devStatus = makeService({
      NODE_ENV: 'development',
      GOOGLE_CLIENT_ID: '"gid-dev"',
      GOOGLE_CLIENT_SECRET: '"gsec-dev"',
      API_URL: 'http://localhost:4000/',
      GOOGLE_CALLBACK_URL_LOCAL: 'http://localhost:4000/api/v1/auth/google/callback/',
      GOOGLE_CALLBACK_URL_PRODUCTION: 'https://api.babarsamaj.org/api/v1/auth/google/callback',
    }).getGoogleEnvStatus();

    expect(devStatus.clientId).toBe('gid-dev');
    expect(devStatus.callbackUrl).toBe('http://localhost:4000/api/v1/auth/google/callback');
    expect(devStatus.environment).toBe('development');
    expect(devStatus.allowedCallbackUrls).toEqual([
      'http://localhost:4000/api/v1/auth/google/callback',
      'https://api.babarsamaj.org/api/v1/auth/google/callback',
    ]);

    const prodStatus = makeService({
      NODE_ENV: 'production',
      GOOGLE_CLIENT_ID: 'gid-prod',
      GOOGLE_CLIENT_SECRET: 'gsec-prod',
      API_URL_PRODUCTION: 'https://api.babarsamaj.org/',
    }).getGoogleEnvStatus();

    expect(prodStatus.callbackUrl).toBe('https://api.babarsamaj.org/api/v1/auth/google/callback');
    expect(prodStatus.environment).toBe('production');
  });

  it('binds redirectUri in signed OAuth state, routes register cancel to /register, and blocks suspended or conflicted accounts', async () => {
    const prisma: any = {
      user: {
        findFirst: jest.fn(),
        update: jest.fn(),
        findUniqueOrThrow: jest.fn(),
      },
      userSession: { create: jest.fn() },
    };

    const configSvc: any = {
      get: jest.fn((k: string) => {
        if (k === 'APP_URL') return 'http://localhost:3000/';
        if (k === 'CSRF_SECRET') return 'test-csrf-secret';
        return '';
      }),
      getOrThrow: jest.fn().mockReturnValue('test-jwt-secret'),
    };

    const callbackUrl = 'http://localhost:4000/api/v1/auth/google/callback';
    const authSvc = new AuthService(
      prisma,
      { signAsync: jest.fn().mockResolvedValue('jwt.access.token') } as any,
      configSvc,
      {} as any,
      { log: jest.fn() } as any,
      {} as any,
      {
        getConfig: jest.fn().mockResolvedValue({
          loginEnabled: true,
          googleLoginEnabled: true,
          publicRegistrationEnabled: true,
          googleRegistrationEnabled: true,
          rememberMeEnabled: true,
          autoAccountActivation: true,
          adminApprovalRequired: false,
        }),
        getGoogleEnvStatus: jest.fn().mockReturnValue({
          clientId: 'gid',
          clientSecret: 'gsecret',
          callbackUrl,
          allowedCallbackUrls: [callbackUrl],
          configured: true,
        }),
      } as any,
    );

    const regRedirect = await authSvc.buildGoogleAuthRedirect({
      intent: 'register',
      returnTo: '/dashboard',
    });
    expect(regRedirect.ok).toBe(true);
    if (!regRedirect.ok) return;

    const parsedAuthUrl = new URL(regRedirect.authUrl);
    expect(parsedAuthUrl.searchParams.get('redirect_uri')).toBe(callbackUrl);
    const stateParam = parsedAuthUrl.searchParams.get('state')!;

    // Cancel from /register redirects back to /register?oauth_error=cancelled
    const regCancelled = await authSvc.handleGoogleCallback(
      { error: 'access_denied', state: stateParam, stateCookie: regRedirect.stateNonce },
      {},
    );
    expect(regCancelled.authenticated).toBe(false);
    if (!regCancelled.authenticated) {
      expect(regCancelled.errorCode).toBe('cancelled');
      expect(regCancelled.redirectTo).toBe('http://localhost:3000/register?oauth_error=cancelled');
    }

    const verifySpy = jest
      .spyOn(authSvc as any, 'verifyGoogleAuthorizationCode')
      .mockResolvedValue({
        sub: 'google-sub-new',
        email: 'member@test.com',
        emailVerified: true,
        fullName: 'Test Member',
      } satisfies VerifiedGoogleIdentity);

    // Suspended user blocked cleanly
    prisma.user.findFirst.mockResolvedValueOnce({
      id: 'u-suspended',
      email: 'member@test.com',
      googleId: 'google-sub-new',
      isActive: false,
      deletedAt: null,
    });
    const suspendedRes = await authSvc.handleGoogleCallback(
      { code: 'valid-code', state: stateParam, stateCookie: regRedirect.stateNonce },
      {},
    );
    expect(verifySpy).toHaveBeenCalledWith('valid-code', callbackUrl);
    expect(suspendedRes.authenticated).toBe(false);
    if (!suspendedRes.authenticated) expect(suspendedRes.errorCode).toBe('account_suspended');

    // Conflicting googleId blocked cleanly
    prisma.user.findFirst.mockResolvedValueOnce({
      id: 'u-conflict',
      email: 'member@test.com',
      googleId: 'other-google-sub',
      isActive: true,
      deletedAt: null,
    });
    const conflictRes = await authSvc.handleGoogleCallback(
      { code: 'valid-code', state: stateParam, stateCookie: regRedirect.stateNonce },
      {},
    );
    expect(conflictRes.authenticated).toBe(false);
    if (!conflictRes.authenticated) expect(conflictRes.errorCode).toBe('account_conflict');
  });
});
