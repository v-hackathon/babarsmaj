import { ForbiddenException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AuthProviderStatus,
  AuthSettingsConfig,
  AuthUserSummary,
  PublicAuthConfig,
  RoleCode,
} from '@babar/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.module';

const AUTH_SETTINGS_KEY = 'auth_settings';

type StoredAuthSettings = Omit<
  AuthSettingsConfig,
  | 'googleOAuthConfigured'
  | 'googleClientIdConfigured'
  | 'googleClientSecretConfigured'
  | 'googleCallbackUrl'
  | 'googleLoginStatus'
  | 'googleRegistrationStatus'
>;

const DEFAULT_STORED_AUTH: StoredAuthSettings = {
  loginEnabled: true,
  emailPasswordLoginEnabled: true,
  googleLoginEnabled: true,
  forgotPasswordEnabled: true,
  otpLoginEnabled: true,
  rememberMeEnabled: true,
  loginDisabledMessage:
    'Member sign-in is temporarily disabled by the platform administrator. Please check back later.',
  invalidCredentialsMessage: 'Invalid email or password.',
  accountLockedMessage:
    'Account temporarily locked due to repeated failed attempts. Please try later.',
  accountSuspendedMessage: 'Account has been deactivated.',
  publicRegistrationEnabled: true,
  emailRegistrationEnabled: true,
  googleRegistrationEnabled: true,
  emailVerificationRequired: true,
  adminApprovalRequired: true,
  autoAccountActivation: false,
  registrationDisabledMessage:
    'New public registrations are currently closed. Existing registered members can continue to sign in.',
  updatedAt: null,
  updatedByName: null,
};

@Injectable()
export class AuthSettingsService {
  private cached: StoredAuthSettings | null = null;
  private cacheExpiresAt = 0;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly auditService: AuditService,
  ) {}

  private cleanEnv(value?: string): string {
    if (!value) return '';
    return value.trim().replace(/^(['"])(.*)\1$/, '$2').trim();
  }

  private cleanUrl(value?: string): string {
    return this.cleanEnv(value).replace(/\/+$/, '');
  }

  getGoogleEnvStatus() {
    const isProd = this.cleanEnv(this.configService.get<string>('NODE_ENV')) === 'production';
    const clientId = this.cleanEnv(this.configService.get<string>('GOOGLE_CLIENT_ID'));
    const clientSecret = this.cleanEnv(this.configService.get<string>('GOOGLE_CLIENT_SECRET'));

    const prodApiBase = this.cleanUrl(this.configService.get<string>('API_URL_PRODUCTION'));
    const defaultApiBase = this.cleanUrl(this.configService.get<string>('API_URL'));
    const apiBase = (isProd ? prodApiBase || defaultApiBase : defaultApiBase) || 'http://localhost:4000';

    const localCallback = this.cleanUrl(this.configService.get<string>('GOOGLE_CALLBACK_URL_LOCAL'));
    const prodCallback = this.cleanUrl(
      this.configService.get<string>('GOOGLE_CALLBACK_URL_PRODUCTION'),
    );
    const defaultCallback = this.cleanUrl(this.configService.get<string>('GOOGLE_CALLBACK_URL'));

    const callbackUrl =
      (isProd ? prodCallback || defaultCallback : localCallback || defaultCallback) ||
      `${apiBase}/api/v1/auth/google/callback`;

    const allowedCallbackUrls = Array.from(
      new Set([callbackUrl, localCallback, prodCallback, defaultCallback].filter(Boolean)),
    );

    return {
      clientId,
      clientSecret,
      callbackUrl,
      allowedCallbackUrls,
      environment: isProd ? 'production' : 'development',
      clientIdConfigured: Boolean(clientId),
      clientSecretConfigured: Boolean(clientSecret),
      configured: Boolean(clientId && clientSecret),
    };
  }

  private resolveGoogleStatus(enabled: boolean, configured: boolean): AuthProviderStatus {
    if (!enabled) return 'DISABLED';
    if (!configured) return 'PENDING_CONFIGURATION';
    return 'ENABLED';
  }

  private hydrateConfig(stored: StoredAuthSettings): AuthSettingsConfig {
    const env = this.getGoogleEnvStatus();
    return {
      ...stored,
      googleOAuthConfigured: env.configured,
      googleClientIdConfigured: env.clientIdConfigured,
      googleClientSecretConfigured: env.clientSecretConfigured,
      googleCallbackUrl: env.callbackUrl,
      googleLoginStatus: this.resolveGoogleStatus(stored.googleLoginEnabled, env.configured),
      googleRegistrationStatus: this.resolveGoogleStatus(
        stored.googleRegistrationEnabled && stored.publicRegistrationEnabled,
        env.configured,
      ),
    };
  }

  async getConfig(bypassCache = false): Promise<AuthSettingsConfig> {
    const now = Date.now();
    if (!bypassCache && this.cached && now < this.cacheExpiresAt) {
      return this.hydrateConfig(this.cached);
    }

    try {
      const rec = await this.prisma.systemSetting.findUnique({
        where: { key: AUTH_SETTINGS_KEY },
      });

      if (!rec?.value) {
        this.cached = DEFAULT_STORED_AUTH;
        this.cacheExpiresAt = now + 3000;
        return this.hydrateConfig(DEFAULT_STORED_AUTH);
      }

      const parsed = JSON.parse(rec.value) as Partial<StoredAuthSettings>;
      const merged: StoredAuthSettings = {
        loginEnabled: parsed.loginEnabled ?? DEFAULT_STORED_AUTH.loginEnabled,
        emailPasswordLoginEnabled:
          parsed.emailPasswordLoginEnabled ?? DEFAULT_STORED_AUTH.emailPasswordLoginEnabled,
        googleLoginEnabled: parsed.googleLoginEnabled ?? DEFAULT_STORED_AUTH.googleLoginEnabled,
        forgotPasswordEnabled:
          parsed.forgotPasswordEnabled ?? DEFAULT_STORED_AUTH.forgotPasswordEnabled,
        otpLoginEnabled: parsed.otpLoginEnabled ?? DEFAULT_STORED_AUTH.otpLoginEnabled,
        rememberMeEnabled: parsed.rememberMeEnabled ?? DEFAULT_STORED_AUTH.rememberMeEnabled,
        loginDisabledMessage:
          typeof parsed.loginDisabledMessage === 'string' && parsed.loginDisabledMessage.trim()
            ? parsed.loginDisabledMessage.trim()
            : DEFAULT_STORED_AUTH.loginDisabledMessage,
        invalidCredentialsMessage:
          typeof parsed.invalidCredentialsMessage === 'string' &&
          parsed.invalidCredentialsMessage.trim()
            ? parsed.invalidCredentialsMessage.trim()
            : DEFAULT_STORED_AUTH.invalidCredentialsMessage,
        accountLockedMessage:
          typeof parsed.accountLockedMessage === 'string' && parsed.accountLockedMessage.trim()
            ? parsed.accountLockedMessage.trim()
            : DEFAULT_STORED_AUTH.accountLockedMessage,
        accountSuspendedMessage:
          typeof parsed.accountSuspendedMessage === 'string' &&
          parsed.accountSuspendedMessage.trim()
            ? parsed.accountSuspendedMessage.trim()
            : DEFAULT_STORED_AUTH.accountSuspendedMessage,
        publicRegistrationEnabled:
          parsed.publicRegistrationEnabled ?? DEFAULT_STORED_AUTH.publicRegistrationEnabled,
        emailRegistrationEnabled:
          parsed.emailRegistrationEnabled ?? DEFAULT_STORED_AUTH.emailRegistrationEnabled,
        googleRegistrationEnabled:
          parsed.googleRegistrationEnabled ?? DEFAULT_STORED_AUTH.googleRegistrationEnabled,
        emailVerificationRequired:
          parsed.emailVerificationRequired ?? DEFAULT_STORED_AUTH.emailVerificationRequired,
        adminApprovalRequired:
          parsed.adminApprovalRequired ?? DEFAULT_STORED_AUTH.adminApprovalRequired,
        autoAccountActivation:
          parsed.autoAccountActivation ?? DEFAULT_STORED_AUTH.autoAccountActivation,
        registrationDisabledMessage:
          typeof parsed.registrationDisabledMessage === 'string' &&
          parsed.registrationDisabledMessage.trim()
            ? parsed.registrationDisabledMessage.trim()
            : DEFAULT_STORED_AUTH.registrationDisabledMessage,
        updatedAt: parsed.updatedAt || rec.updatedAt.toISOString(),
        updatedByName: parsed.updatedByName || null,
      };

      this.cached = merged;
      this.cacheExpiresAt = now + 3000;
      return this.hydrateConfig(merged);
    } catch {
      return this.hydrateConfig(DEFAULT_STORED_AUTH);
    }
  }

  async getPublicConfig(): Promise<PublicAuthConfig> {
    const cfg = await this.getConfig();
    return {
      loginEnabled: cfg.loginEnabled,
      emailPasswordLoginEnabled: cfg.emailPasswordLoginEnabled,
      googleLoginEnabled: cfg.googleLoginEnabled,
      forgotPasswordEnabled: cfg.forgotPasswordEnabled,
      otpLoginEnabled: cfg.otpLoginEnabled,
      rememberMeEnabled: cfg.rememberMeEnabled,
      loginDisabledMessage: cfg.loginDisabledMessage,
      publicRegistrationEnabled: cfg.publicRegistrationEnabled,
      emailRegistrationEnabled: cfg.emailRegistrationEnabled,
      googleRegistrationEnabled: cfg.googleRegistrationEnabled,
      emailVerificationRequired: cfg.emailVerificationRequired,
      adminApprovalRequired: cfg.adminApprovalRequired,
      autoAccountActivation: cfg.autoAccountActivation,
      registrationDisabledMessage: cfg.registrationDisabledMessage,
      googleOAuthConfigured: cfg.googleOAuthConfigured,
      googleLoginStatus: cfg.googleLoginStatus,
      googleRegistrationStatus: cfg.googleRegistrationStatus,
    };
  }

  async updateSettings(
    actor: AuthUserSummary,
    body: Partial<StoredAuthSettings>,
  ): Promise<AuthSettingsConfig> {
    if (!actor.roles.includes(RoleCode.SUPER_ADMIN)) {
      throw new ForbiddenException(
        'Access denied: only the Super Admin can modify global authentication settings.',
      );
    }

    const current = await this.getConfig(true);
    const nextStored: StoredAuthSettings = {
      loginEnabled: body.loginEnabled !== undefined ? Boolean(body.loginEnabled) : current.loginEnabled,
      emailPasswordLoginEnabled:
        body.emailPasswordLoginEnabled !== undefined
          ? Boolean(body.emailPasswordLoginEnabled)
          : current.emailPasswordLoginEnabled,
      googleLoginEnabled:
        body.googleLoginEnabled !== undefined
          ? Boolean(body.googleLoginEnabled)
          : current.googleLoginEnabled,
      forgotPasswordEnabled:
        body.forgotPasswordEnabled !== undefined
          ? Boolean(body.forgotPasswordEnabled)
          : current.forgotPasswordEnabled,
      otpLoginEnabled:
        body.otpLoginEnabled !== undefined ? Boolean(body.otpLoginEnabled) : current.otpLoginEnabled,
      rememberMeEnabled:
        body.rememberMeEnabled !== undefined
          ? Boolean(body.rememberMeEnabled)
          : current.rememberMeEnabled,
      loginDisabledMessage:
        typeof body.loginDisabledMessage === 'string' && body.loginDisabledMessage.trim()
          ? body.loginDisabledMessage.trim().slice(0, 500)
          : current.loginDisabledMessage,
      invalidCredentialsMessage:
        typeof body.invalidCredentialsMessage === 'string' &&
        body.invalidCredentialsMessage.trim()
          ? body.invalidCredentialsMessage.trim().slice(0, 300)
          : current.invalidCredentialsMessage,
      accountLockedMessage:
        typeof body.accountLockedMessage === 'string' && body.accountLockedMessage.trim()
          ? body.accountLockedMessage.trim().slice(0, 300)
          : current.accountLockedMessage,
      accountSuspendedMessage:
        typeof body.accountSuspendedMessage === 'string' && body.accountSuspendedMessage.trim()
          ? body.accountSuspendedMessage.trim().slice(0, 300)
          : current.accountSuspendedMessage,
      publicRegistrationEnabled:
        body.publicRegistrationEnabled !== undefined
          ? Boolean(body.publicRegistrationEnabled)
          : current.publicRegistrationEnabled,
      emailRegistrationEnabled:
        body.emailRegistrationEnabled !== undefined
          ? Boolean(body.emailRegistrationEnabled)
          : current.emailRegistrationEnabled,
      googleRegistrationEnabled:
        body.googleRegistrationEnabled !== undefined
          ? Boolean(body.googleRegistrationEnabled)
          : current.googleRegistrationEnabled,
      emailVerificationRequired:
        body.emailVerificationRequired !== undefined
          ? Boolean(body.emailVerificationRequired)
          : current.emailVerificationRequired,
      adminApprovalRequired:
        body.adminApprovalRequired !== undefined
          ? Boolean(body.adminApprovalRequired)
          : current.adminApprovalRequired,
      autoAccountActivation:
        body.autoAccountActivation !== undefined
          ? Boolean(body.autoAccountActivation)
          : current.autoAccountActivation,
      registrationDisabledMessage:
        typeof body.registrationDisabledMessage === 'string' &&
        body.registrationDisabledMessage.trim()
          ? body.registrationDisabledMessage.trim().slice(0, 500)
          : current.registrationDisabledMessage,
      updatedAt: new Date().toISOString(),
      updatedByName: actor.fullName,
    };

    const setting = await this.prisma.systemSetting.upsert({
      where: { key: AUTH_SETTINGS_KEY },
      update: {
        value: JSON.stringify(nextStored),
        description:
          'Global authentication, login methods, registration policy, and Google OAuth controls',
        isPublic: false,
      },
      create: {
        key: AUTH_SETTINGS_KEY,
        value: JSON.stringify(nextStored),
        description:
          'Global authentication, login methods, registration policy, and Google OAuth controls',
        isPublic: false,
      },
    });

    this.cached = nextStored;
    this.cacheExpiresAt = Date.now() + 3000;

    await this.auditService.log({
      actorId: actor.id,
      action: 'AUTH_SETTINGS_UPDATED',
      entityType: 'SystemSetting',
      entityId: setting.id,
      metadata: {
        loginEnabled: nextStored.loginEnabled,
        emailPasswordLoginEnabled: nextStored.emailPasswordLoginEnabled,
        googleLoginEnabled: nextStored.googleLoginEnabled,
        otpLoginEnabled: nextStored.otpLoginEnabled,
        forgotPasswordEnabled: nextStored.forgotPasswordEnabled,
        rememberMeEnabled: nextStored.rememberMeEnabled,
        publicRegistrationEnabled: nextStored.publicRegistrationEnabled,
        emailRegistrationEnabled: nextStored.emailRegistrationEnabled,
        googleRegistrationEnabled: nextStored.googleRegistrationEnabled,
        emailVerificationRequired: nextStored.emailVerificationRequired,
        adminApprovalRequired: nextStored.adminApprovalRequired,
        autoAccountActivation: nextStored.autoAccountActivation,
      },
    });

    return this.hydrateConfig(nextStored);
  }
}
