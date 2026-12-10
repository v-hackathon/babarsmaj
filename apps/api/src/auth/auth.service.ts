import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { CityDepartmentCode, OtpPurpose, VerificationStatus, LocaleCode as PrismaLocale } from '@prisma/client';
import * as argon2 from 'argon2';
import * as crypto from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { MailService } from '../mail/mail.module';
import { AuditService } from '../audit/audit.module';
import { CityRoutingService } from '../cities/cities.service';
import { AuthSettingsService } from './auth-settings.service';
import {
  buildAuthUserSummaryFromRecord,
  USER_AUTH_INCLUDE,
} from '../common/utils/auth-user-summary';
import {
  AuthUserSummary,
  LocaleCode,
  RoleCode,
} from '@babar/shared-types';
import {
  changePasswordSchema,
  loginPasswordSchema,
  registerSchema,
  requestOtpSchema,
  resetPasswordSchema,
  verifyOtpSchema,
} from '@babar/validation';

export interface VerifiedGoogleIdentity {
  sub: string;
  email: string;
  emailVerified: boolean;
  fullName: string;
  picture?: string | null;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly mailService: MailService,
    private readonly auditService: AuditService,
    private readonly cityRouting: CityRoutingService,
    private readonly authSettings: AuthSettingsService,
  ) {}

  private hashToken(raw: string): string {
    return crypto.createHash('sha256').update(raw).digest('hex');
  }

  private generateOtpCode(): string {
    return String(crypto.randomInt(100000, 1000000));
  }

  private async generateMemberNumber(): Promise<string> {
    const count = await this.prisma.memberProfile.count();
    const seq = String(count + 1).padStart(4, '0');
    const rand = crypto.randomInt(1000, 9999);
    return `BC-${new Date().getFullYear()}-${seq}${rand}`;
  }

  async register(
    body: unknown,
    meta: { ipAddress?: string; userAgent?: string },
  ): Promise<{
    user: AuthUserSummary;
    verificationRequired: boolean;
    accessToken?: string;
    refreshToken?: string;
    pendingAdminApproval?: boolean;
  }> {
    const authCfg = await this.authSettings.getConfig(true);
    if (!authCfg.publicRegistrationEnabled || !authCfg.emailRegistrationEnabled) {
      throw new ForbiddenException({
        message: authCfg.registrationDisabledMessage,
        errorCode: 'REGISTRATION_DISABLED',
      });
    }

    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: 'Validation failed',
        errors: parsed.error.flatten().fieldErrors,
      });
    }
    const input = parsed.data;

    const existing = await this.prisma.user.findUnique({
      where: { email: input.email },
    });
    if (existing) {
      throw new ConflictException('An account with this email already exists.');
    }

    const passwordHash = await argon2.hash(input.password, { type: argon2.argon2id });
    const memberRole = await this.prisma.role.findUnique({
      where: { code: RoleCode.MEMBER },
    });
    if (!memberRole) {
      throw new Error('Default MEMBER role missing. Run database seed.');
    }

    const memberNumber = await this.generateMemberNumber();
    const shouldAutoVerifyMember =
      authCfg.autoAccountActivation && !authCfg.adminApprovalRequired;

    const createdUser = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: input.email,
          mobileNumber: input.mobileNumber || null,
          passwordHash,
          fullName: input.fullName,
          preferredLanguage: input.preferredLanguage as PrismaLocale,
          emailVerified: false,
          privacyConsentAt: new Date(),
          termsAcceptedAt: new Date(),
          isActive: true,
        },
      });

      await tx.userRole.create({
        data: { userId: user.id, roleId: memberRole.id },
      });

      const member = await tx.memberProfile.create({
        data: {
          userId: user.id,
          memberNumber,
          fullName: input.fullName,
          mobileNumber: input.mobileNumber || null,
          city: input.city || null,
          verificationStatus: shouldAutoVerifyMember
            ? VerificationStatus.VERIFIED
            : VerificationStatus.PENDING,
          verifiedAt: shouldAutoVerifyMember ? new Date() : null,
        },
      });

      if (input.city) {
        await tx.memberAddress.create({
          data: {
            memberId: member.id,
            city: input.city,
            country: 'India',
            isPrimary: true,
          },
        });
      }

      await tx.privacyPreference.create({
        data: {
          memberId: member.id,
          showInDirectory: false,
          showPhoneToMembers: false,
          showEmailToMembers: false,
          showAddressToMembers: false,
          showOccupation: true,
        },
      });

      return { user, memberId: member.id };
    });

    if (input.city) {
      const route = await this.cityRouting.registerRequest({
        entityType: 'MemberProfile',
        entityId: createdUser.memberId,
        memberId: createdUser.memberId,
        cityName: input.city,
        departmentCode: CityDepartmentCode.MEMBERS,
        status: VerificationStatus.PENDING,
        title: `New Member Registration: ${input.fullName} (${input.city})`,
        linkUrl: '/admin/members',
      });
      await this.prisma.memberProfile.update({
        where: { id: createdUser.memberId },
        data: {
          cityId: route.cityId,
          assignedCityId: route.assignedCityId,
          isFallbackAssigned: route.isFallbackAssigned,
        },
      });
    }

    if (authCfg.emailVerificationRequired) {
      await this.issueOtp(
        createdUser.user.id,
        createdUser.user.email,
        OtpPurpose.EMAIL_VERIFICATION,
        createdUser.user.preferredLanguage as LocaleCode,
      );
    }

    await this.auditService.log({
      actorId: createdUser.user.id,
      action: 'AUTH_REGISTER',
      entityType: 'User',
      entityId: createdUser.user.id,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    const summary = await this.buildUserSummary(createdUser.user.id);
    if (!authCfg.emailVerificationRequired && authCfg.loginEnabled) {
      await this.prisma.user.update({
        where: { id: createdUser.user.id },
        data: { lastLoginAt: new Date() },
      });
      const tokens = await this.createSessionTokens(createdUser.user.id, meta);
      return {
        user: summary,
        verificationRequired: false,
        pendingAdminApproval: authCfg.adminApprovalRequired && !shouldAutoVerifyMember,
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
      };
    }

    return {
      user: summary,
      verificationRequired: authCfg.emailVerificationRequired,
      pendingAdminApproval: authCfg.adminApprovalRequired && !shouldAutoVerifyMember,
    };
  }

  async issueOtp(
    userId: string,
    email: string,
    purpose: OtpPurpose,
    locale: LocaleCode,
  ): Promise<void> {
    const code = this.generateOtpCode();
    const expiryMinutes = Number(this.configService.get<string>('OTP_EXPIRY_MINUTES') || 10);
    const maxAttempts = Number(this.configService.get<string>('OTP_MAX_ATTEMPTS') || 5);

    await this.prisma.emailVerification.updateMany({
      where: { userId, purpose, consumedAt: null },
      data: { consumedAt: new Date() },
    });

    await this.prisma.emailVerification.create({
      data: {
        userId,
        email,
        purpose,
        codeHash: this.hashToken(code),
        maxAttempts,
        expiresAt: new Date(Date.now() + expiryMinutes * 60 * 1000),
      },
    });

    await this.mailService.sendOtpEmail(email, code, locale, purpose);
  }

  async requestOtp(body: unknown): Promise<{ sent: boolean }> {
    const parsed = requestOtpSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: 'Invalid request',
        errors: parsed.error.flatten().fieldErrors,
      });
    }
    const { email, purpose } = parsed.data;
    const authCfg = await this.authSettings.getConfig(true);
    if (purpose === 'LOGIN') {
      if (!authCfg.loginEnabled) {
        throw new ForbiddenException({
          message: authCfg.loginDisabledMessage,
          errorCode: 'LOGIN_DISABLED',
        });
      }
      if (!authCfg.otpLoginEnabled) {
        throw new ForbiddenException('OTP login is currently disabled by the administrator.');
      }
    }
    if (purpose === 'PASSWORD_RESET' && !authCfg.forgotPasswordEnabled) {
      throw new ForbiddenException('Password recovery is currently disabled by the administrator.');
    }

    const user = await this.prisma.user.findFirst({
      where: { email, isActive: true, deletedAt: null },
    });

    if (user) {
      await this.issueOtp(
        user.id,
        user.email,
        purpose as OtpPurpose,
        user.preferredLanguage as LocaleCode,
      );
    }

    return { sent: true };
  }

  async verifyEmailOtp(
    body: unknown,
    meta: { ipAddress?: string; userAgent?: string },
  ): Promise<{ user: AuthUserSummary; accessToken: string; refreshToken: string }> {
    const parsed = verifyOtpSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: 'Invalid verification input',
        errors: parsed.error.flatten().fieldErrors,
      });
    }
    const { email, code } = parsed.data;
    const authCfg = await this.authSettings.getConfig(true);
    if (!authCfg.loginEnabled) {
      throw new ForbiddenException({
        message: authCfg.loginDisabledMessage,
        errorCode: 'LOGIN_DISABLED',
      });
    }

    const user = await this.prisma.user.findFirst({
      where: { email, isActive: true, deletedAt: null },
    });
    if (!user) {
      throw new UnauthorizedException('Invalid verification code.');
    }

    const record = await this.prisma.emailVerification.findFirst({
      where: {
        userId: user.id,
        purpose: { in: [OtpPurpose.EMAIL_VERIFICATION, OtpPurpose.LOGIN] },
        consumedAt: null,
      },
      orderBy: { createdAt: 'desc' },
    });

    if (record?.purpose === OtpPurpose.LOGIN && !authCfg.otpLoginEnabled) {
      throw new ForbiddenException('OTP login is currently disabled by the administrator.');
    }

    if (!record || record.expiresAt < new Date()) {
      throw new UnauthorizedException('Verification code expired or not found.');
    }
    if (record.attempts >= record.maxAttempts) {
      throw new ForbiddenException('Maximum OTP verification attempts exceeded.');
    }

    const codeHash = this.hashToken(code);
    if (record.codeHash !== codeHash) {
      await this.prisma.emailVerification.update({
        where: { id: record.id },
        data: { attempts: { increment: 1 } },
      });
      throw new UnauthorizedException('Invalid verification code.');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.emailVerification.update({
        where: { id: record.id },
        data: { consumedAt: new Date() },
      });
      await tx.user.update({
        where: { id: user.id },
        data: {
          emailVerified: true,
          emailVerifiedAt: user.emailVerifiedAt ?? new Date(),
          lastLoginAt: new Date(),
        },
      });
    });

    const tokens = await this.createSessionTokens(user.id, meta);
    const summary = await this.buildUserSummary(user.id);
    await this.auditService.log({
      actorId: user.id,
      action: 'AUTH_OTP_LOGIN',
      entityType: 'User',
      entityId: user.id,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return { user: summary, ...tokens };
  }

  async loginWithPassword(
    body: unknown,
    meta: { ipAddress?: string; userAgent?: string },
  ): Promise<{
    user: AuthUserSummary;
    accessToken: string;
    refreshToken: string;
    rememberMe: boolean;
  }> {
    const authCfg = await this.authSettings.getConfig(true);
    if (!authCfg.loginEnabled) {
      throw new ForbiddenException({
        message: authCfg.loginDisabledMessage,
        errorCode: 'LOGIN_DISABLED',
      });
    }
    if (!authCfg.emailPasswordLoginEnabled) {
      throw new ForbiddenException(
        'Email & password sign-in is currently disabled by the platform administrator.',
      );
    }

    const parsed = loginPasswordSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: 'Invalid login credentials',
        errors: parsed.error.flatten().fieldErrors,
      });
    }
    const { email, password, rememberMe } = parsed.data;

    const user = await this.prisma.user.findFirst({
      where: { email, deletedAt: null },
    });

    if (!user || !user.passwordHash) {
      throw new UnauthorizedException(authCfg.invalidCredentialsMessage);
    }
    if (!user.isActive) {
      throw new ForbiddenException(authCfg.accountSuspendedMessage);
    }
    if (user.lockedUntil && user.lockedUntil > new Date()) {
      throw new ForbiddenException(authCfg.accountLockedMessage);
    }

    const valid = await argon2.verify(user.passwordHash, password);
    if (!valid) {
      const maxAttempts = Number(this.configService.get<string>('LOGIN_MAX_ATTEMPTS') || 5);
      const lockoutMin = Number(this.configService.get<string>('LOGIN_LOCKOUT_MINUTES') || 15);
      const nextAttempts = user.failedLoginAttempts + 1;

      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          failedLoginAttempts: nextAttempts,
          lockedUntil:
            nextAttempts >= maxAttempts
              ? new Date(Date.now() + lockoutMin * 60 * 1000)
              : null,
        },
      });
      throw new UnauthorizedException(authCfg.invalidCredentialsMessage);
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: new Date(),
      },
    });

    const tokens = await this.createSessionTokens(user.id, meta);
    const summary = await this.buildUserSummary(user.id);

    await this.auditService.log({
      actorId: user.id,
      action: 'AUTH_PASSWORD_LOGIN',
      entityType: 'User',
      entityId: user.id,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return {
      user: summary,
      ...tokens,
      rememberMe: Boolean(rememberMe && authCfg.rememberMeEnabled),
    };
  }

  async resetPassword(body: unknown): Promise<{ reset: boolean }> {
    const authCfg = await this.authSettings.getConfig(true);
    if (!authCfg.forgotPasswordEnabled) {
      throw new ForbiddenException('Password recovery is currently disabled by the administrator.');
    }

    const parsed = resetPasswordSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: 'Invalid reset payload',
        errors: parsed.error.flatten().fieldErrors,
      });
    }
    const { email, code, newPassword } = parsed.data;

    const user = await this.prisma.user.findFirst({
      where: { email, isActive: true, deletedAt: null },
    });
    if (!user) {
      throw new UnauthorizedException('Invalid reset code.');
    }

    const otp = await this.prisma.emailVerification.findFirst({
      where: { userId: user.id, purpose: OtpPurpose.PASSWORD_RESET, consumedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    if (!otp || otp.expiresAt < new Date() || otp.attempts >= otp.maxAttempts) {
      throw new UnauthorizedException('Reset code expired or invalid.');
    }
    if (otp.codeHash !== this.hashToken(code)) {
      await this.prisma.emailVerification.update({
        where: { id: otp.id },
        data: { attempts: { increment: 1 } },
      });
      throw new UnauthorizedException('Invalid reset code.');
    }

    const passwordHash = await argon2.hash(newPassword, { type: argon2.argon2id });
    await this.prisma.$transaction(async (tx) => {
      await tx.emailVerification.update({
        where: { id: otp.id },
        data: { consumedAt: new Date() },
      });
      await tx.user.update({
        where: { id: user.id },
        data: { passwordHash, failedLoginAttempts: 0, lockedUntil: null },
      });
      await tx.userSession.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    });

    await this.auditService.log({
      actorId: user.id,
      action: 'AUTH_PASSWORD_RESET',
      entityType: 'User',
      entityId: user.id,
    });

    return { reset: true };
  }

  async changePassword(userId: string, body: unknown): Promise<{ changed: boolean }> {
    const parsed = changePasswordSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: 'Validation failed',
        errors: parsed.error.flatten().fieldErrors,
      });
    }
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (user.passwordHash) {
      const ok = await argon2.verify(user.passwordHash, parsed.data.currentPassword);
      if (!ok) throw new UnauthorizedException('Current password is incorrect.');
    }
    const passwordHash = await argon2.hash(parsed.data.newPassword, { type: argon2.argon2id });
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash },
    });
    await this.auditService.log({
      actorId: userId,
      action: 'AUTH_PASSWORD_CHANGED',
      entityType: 'User',
      entityId: userId,
    });
    return { changed: true };
  }

  async refreshSession(
    rawRefreshToken: string,
    meta: { ipAddress?: string; userAgent?: string },
  ): Promise<{ user: AuthUserSummary; accessToken: string; refreshToken: string }> {
    if (!rawRefreshToken) {
      throw new UnauthorizedException('Missing refresh token.');
    }

    const tokenHash = this.hashToken(rawRefreshToken);
    const existing = await this.prisma.userSession.findUnique({
      where: { refreshTokenHash: tokenHash },
      include: { user: { select: { id: true, isActive: true, deletedAt: true } } },
    });

    if (!existing) {
      throw new UnauthorizedException('Session expired or revoked.');
    }
    if (existing.revokedAt) {
      // Refresh token reuse detection: revoke all active sessions for this user
      await this.prisma.userSession.updateMany({
        where: { userId: existing.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      throw new UnauthorizedException('Session expired or revoked.');
    }
    if (existing.expiresAt < new Date() || !existing.user.isActive || existing.user.deletedAt) {
      throw new UnauthorizedException('Session expired or revoked.');
    }

    await this.prisma.userSession.update({
      where: { id: existing.id },
      data: { revokedAt: new Date() },
    });

    const tokens = await this.createSessionTokens(existing.userId, meta);
    const summary = await this.buildUserSummary(existing.userId);
    return { user: summary, ...tokens };
  }

  async logout(rawRefreshToken?: string): Promise<{ loggedOut: boolean }> {
    if (rawRefreshToken) {
      await this.prisma.userSession.updateMany({
        where: { refreshTokenHash: this.hashToken(rawRefreshToken), revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    return { loggedOut: true };
  }

  async listSessions(userId: string) {
    return this.prisma.userSession.findMany({
      where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
      select: { id: true, userAgent: true, ipAddress: true, createdAt: true, expiresAt: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async revokeSession(userId: string, sessionId: string) {
    await this.prisma.userSession.updateMany({
      where: { id: sessionId, userId },
      data: { revokedAt: new Date() },
    });
    return { revoked: true };
  }

  async updatePreferredLanguage(userId: string, preferredLanguage: LocaleCode) {
    if (!Object.values(PrismaLocale).includes(preferredLanguage as PrismaLocale)) {
      throw new BadRequestException('Invalid language selection.');
    }
    await this.prisma.user.update({
      where: { id: userId },
      data: { preferredLanguage: preferredLanguage as PrismaLocale },
    });
    return this.buildUserSummary(userId);
  }

  async deactivateAccount(userId: string) {
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { isActive: false, deactivatedAt: new Date() },
      });
      await tx.userSession.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    });
    await this.auditService.log({
      actorId: userId,
      action: 'AUTH_ACCOUNT_DEACTIVATED',
      entityType: 'User',
      entityId: userId,
    });
    return { deactivated: true };
  }

  async exportMyData(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        mobileNumber: true,
        fullName: true,
        preferredLanguage: true,
        emailVerified: true,
        privacyConsentAt: true,
        termsAcceptedAt: true,
        createdAt: true,
        memberProfile: {
          include: {
            addresses: true,
            privacyPreference: true,
            familyMemberships: true,
            scholarshipApplications: true,
            assistanceRequests: true,
            eventRegistrations: true,
            donations: true,
          },
        },
      },
    });
    await this.auditService.log({
      actorId: userId,
      action: 'DPDP_DATA_EXPORT',
      entityType: 'User',
      entityId: userId,
    });
    return user;
  }

  async buildUserSummary(userId: string): Promise<AuthUserSummary> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      include: USER_AUTH_INCLUDE,
    });
    return buildAuthUserSummaryFromRecord(user);
  }

  private async createSessionTokens(
    userId: string,
    meta: { ipAddress?: string; userAgent?: string },
  ): Promise<{ accessToken: string; refreshToken: string }> {
    const accessTtl = (this.configService.get<string>('JWT_ACCESS_TTL') || '15m') as `${number}${'s' | 'm' | 'h' | 'd'}`;
    const accessToken = await this.jwtService.signAsync(
      { sub: userId },
      {
        secret: this.configService.getOrThrow<string>('JWT_ACCESS_SECRET'),
        expiresIn: accessTtl,
      },
    );

    const refreshToken = crypto.randomBytes(48).toString('hex');
    const refreshDays = Number(this.configService.get<string>('JWT_REFRESH_TTL_DAYS') || 30);

    await this.prisma.userSession.create({
      data: {
        userId,
        refreshTokenHash: this.hashToken(refreshToken),
        userAgent: meta.userAgent?.slice(0, 255),
        ipAddress: meta.ipAddress?.slice(0, 64),
        expiresAt: new Date(Date.now() + refreshDays * 24 * 60 * 60 * 1000),
      },
    });

    return { accessToken, refreshToken };
  }

  private getOAuthStateSecret(): string {
    return (
      this.configService.get<string>('CSRF_SECRET') ||
      this.configService.get<string>('COOKIE_SECRET') ||
      this.configService.getOrThrow<string>('JWT_ACCESS_SECRET')
    );
  }

  private signOAuthState(payload: {
    nonce: string;
    intent: 'login' | 'register';
    returnTo: string;
    redirectUri: string;
    iat: number;
  }): string {
    const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const sig = crypto
      .createHmac('sha256', this.getOAuthStateSecret())
      .update(encoded)
      .digest('base64url');
    return `${encoded}.${sig}`;
  }

  private verifyOAuthStateToken(
    rawState?: string,
    cookieNonce?: string,
    allowedCallbackUrls?: string[],
  ): {
    nonce: string;
    intent: 'login' | 'register';
    returnTo: string;
    redirectUri?: string;
    iat: number;
  } | null {
    if (!rawState || !cookieNonce || !rawState.includes('.')) return null;
    const [encoded, sig] = rawState.split('.');
    if (!encoded || !sig) return null;
    const expectedSig = crypto
      .createHmac('sha256', this.getOAuthStateSecret())
      .update(encoded)
      .digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return null;
    }
    try {
      const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
        nonce?: string;
        intent?: string;
        returnTo?: string;
        redirectUri?: string;
        iat?: number;
      };
      if (!parsed.nonce || parsed.nonce !== cookieNonce) return null;
      if (!parsed.iat || Date.now() - parsed.iat > 10 * 60 * 1000) return null;
      if (
        parsed.redirectUri &&
        allowedCallbackUrls &&
        !allowedCallbackUrls.includes(parsed.redirectUri)
      ) {
        return null;
      }
      const safeReturn =
        typeof parsed.returnTo === 'string' && parsed.returnTo.startsWith('/') && !parsed.returnTo.startsWith('//')
          ? parsed.returnTo
          : '/dashboard';
      return {
        nonce: parsed.nonce,
        intent: parsed.intent === 'register' ? 'register' : 'login',
        returnTo: safeReturn,
        redirectUri: parsed.redirectUri,
        iat: parsed.iat,
      };
    } catch {
      return null;
    }
  }

  getFrontendAppUrl(): string {
    const isProd = (this.configService.get<string>('NODE_ENV') || '').trim() === 'production';
    const rawUrl =
      (isProd ? this.configService.get<string>('APP_URL_PRODUCTION') : undefined) ||
      this.configService.get<string>('APP_URL') ||
      'http://localhost:3000';
    return rawUrl.trim().replace(/^(['"])(.*)\1$/, '$2').replace(/\/+$/, '');
  }

  async buildGoogleAuthRedirect(params: {
    intent?: 'login' | 'register';
    returnTo?: string;
  }): Promise<
    | { ok: true; authUrl: string; stateNonce: string }
    | { ok: false; errorCode: string; message: string; redirectTo: string }
  > {
    const intent: 'login' | 'register' = params.intent === 'register' ? 'register' : 'login';
    const appUrl = this.getFrontendAppUrl();
    const fallbackRoute = intent === 'register' ? '/register' : '/login';
    const authCfg = await this.authSettings.getConfig(true);
    const env = this.authSettings.getGoogleEnvStatus();

    if (!authCfg.loginEnabled) {
      return {
        ok: false,
        errorCode: 'login_disabled',
        message: authCfg.loginDisabledMessage,
        redirectTo: `${appUrl}${fallbackRoute}?oauth_error=login_disabled`,
      };
    }

    if (intent === 'login' && !authCfg.googleLoginEnabled) {
      return {
        ok: false,
        errorCode: 'google_login_disabled',
        message: 'Google Sign-In is currently disabled by the platform administrator.',
        redirectTo: `${appUrl}/login?oauth_error=google_login_disabled`,
      };
    }

    if (
      intent === 'register' &&
      (!authCfg.publicRegistrationEnabled || !authCfg.googleRegistrationEnabled)
    ) {
      return {
        ok: false,
        errorCode: 'registration_disabled',
        message: authCfg.registrationDisabledMessage,
        redirectTo: `${appUrl}/register?oauth_error=registration_disabled`,
      };
    }

    if (!env.configured) {
      return {
        ok: false,
        errorCode: 'not_configured',
        message:
          'Google OAuth is pending configuration by the platform administrator (missing Client ID or Client Secret).',
        redirectTo: `${appUrl}${fallbackRoute}?oauth_error=not_configured`,
      };
    }

    const stateNonce = crypto.randomBytes(24).toString('base64url');
    const safeReturn =
      params.returnTo && params.returnTo.startsWith('/') && !params.returnTo.startsWith('//')
        ? params.returnTo
        : '/dashboard';
    const state = this.signOAuthState({
      nonce: stateNonce,
      intent,
      returnTo: safeReturn,
      redirectUri: env.callbackUrl,
      iat: Date.now(),
    });

    const query = new URLSearchParams({
      client_id: env.clientId,
      redirect_uri: env.callbackUrl,
      response_type: 'code',
      scope: 'openid email profile',
      access_type: 'online',
      prompt: 'select_account',
      state,
    });

    return {
      ok: true,
      authUrl: `https://accounts.google.com/o/oauth2/v2/auth?${query.toString()}`,
      stateNonce,
    };
  }

  protected async verifyGoogleAuthorizationCode(
    code: string,
    redirectUriOverride?: string,
  ): Promise<VerifiedGoogleIdentity> {
    const env = this.authSettings.getGoogleEnvStatus();
    if (!env.configured) {
      throw new BadRequestException('Google OAuth is pending configuration.');
    }
    const allowedCallbacks =
      (env as { allowedCallbackUrls?: string[] }).allowedCallbackUrls || [env.callbackUrl];
    const resolvedRedirectUri =
      redirectUriOverride && allowedCallbacks.includes(redirectUriOverride)
        ? redirectUriOverride
        : env.callbackUrl;

    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: env.clientId,
        client_secret: env.clientSecret,
        redirect_uri: resolvedRedirectUri,
        grant_type: 'authorization_code',
      }).toString(),
    });

    if (!tokenRes.ok) {
      throw new UnauthorizedException('Google token exchange failed.');
    }

    const tokenJson = (await tokenRes.json()) as {
      id_token?: string;
      access_token?: string;
    };

    if (!tokenJson.id_token) {
      throw new UnauthorizedException('Google identity token missing from OAuth response.');
    }

    const infoRes = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(tokenJson.id_token)}`,
    );
    if (!infoRes.ok) {
      throw new UnauthorizedException('Failed to verify Google ID token.');
    }

    const claims = (await infoRes.json()) as {
      sub?: string;
      aud?: string;
      iss?: string;
      email?: string;
      email_verified?: string | boolean;
      name?: string;
      picture?: string;
    };

    const validIssuer =
      claims.iss === 'accounts.google.com' || claims.iss === 'https://accounts.google.com';
    if (!validIssuer || claims.aud !== env.clientId || !claims.sub || !claims.email) {
      throw new UnauthorizedException('Google ID token failed issuer or audience validation.');
    }

    const emailVerified =
      claims.email_verified === true || claims.email_verified === 'true';
    if (!emailVerified) {
      throw new ForbiddenException('Google account email address is not verified.');
    }

    return {
      sub: claims.sub,
      email: claims.email.trim().toLowerCase(),
      emailVerified: true,
      fullName: (claims.name || claims.email.split('@')[0] || 'Community Member').trim(),
      picture: claims.picture || null,
    };
  }

  async handleGoogleCallback(
    params: {
      code?: string;
      state?: string;
      stateCookie?: string;
      error?: string;
      errorDescription?: string;
    },
    meta: { ipAddress?: string; userAgent?: string },
  ): Promise<
    | {
        authenticated: true;
        redirectTo: string;
        user: AuthUserSummary;
        accessToken: string;
        refreshToken: string;
        rememberMe: boolean;
      }
    | {
        authenticated: false;
        redirectTo: string;
        errorCode: string;
      }
  > {
    const appUrl = this.getFrontendAppUrl();
    const env = this.authSettings.getGoogleEnvStatus();
    const allowedCallbacks =
      (env as { allowedCallbackUrls?: string[] }).allowedCallbackUrls || [env.callbackUrl];
    const verifiedState = this.verifyOAuthStateToken(params.state, params.stateCookie, allowedCallbacks);
    const errorRoute = verifiedState?.intent === 'register' ? '/register' : '/login';

    if (params.error) {
      const code = params.error === 'access_denied' ? 'cancelled' : 'oauth_failed';
      return {
        authenticated: false,
        errorCode: code,
        redirectTo: `${appUrl}${errorRoute}?oauth_error=${code}`,
      };
    }

    if (!verifiedState || !params.code) {
      return {
        authenticated: false,
        errorCode: 'invalid_state',
        redirectTo: `${appUrl}/login?oauth_error=invalid_state`,
      };
    }

    const authCfg = await this.authSettings.getConfig(true);
    if (!authCfg.loginEnabled) {
      return {
        authenticated: false,
        errorCode: 'login_disabled',
        redirectTo: `${appUrl}${errorRoute}?oauth_error=login_disabled`,
      };
    }

    let identity: VerifiedGoogleIdentity;
    try {
      identity = await this.verifyGoogleAuthorizationCode(params.code, verifiedState.redirectUri);
    } catch {
      return {
        authenticated: false,
        errorCode: 'verification_failed',
        redirectTo: `${appUrl}${errorRoute}?oauth_error=verification_failed`,
      };
    }

    const normalizedEmail = identity.email.trim().toLowerCase();
    const existingByGoogleOrEmail = await this.prisma.user.findFirst({
      where: {
        OR: [{ googleId: identity.sub }, { email: normalizedEmail }],
      },
      include: {
        userRoles: { include: { role: { select: { code: true } } } },
      },
    });

    if (existingByGoogleOrEmail) {
      if (existingByGoogleOrEmail.deletedAt) {
        return {
          authenticated: false,
          errorCode: 'account_deleted',
          redirectTo: `${appUrl}/login?oauth_error=account_suspended`,
        };
      }
      if (
        existingByGoogleOrEmail.googleId &&
        existingByGoogleOrEmail.googleId !== identity.sub
      ) {
        return {
          authenticated: false,
          errorCode: 'account_conflict',
          redirectTo: `${appUrl}/login?oauth_error=account_conflict`,
        };
      }
      const hasSuperAdminRole = (existingByGoogleOrEmail.userRoles || []).some(
        (ur) => ur.role.code === RoleCode.SUPER_ADMIN,
      );
      if (!existingByGoogleOrEmail.googleId && hasSuperAdminRole) {
        return {
          authenticated: false,
          errorCode: 'admin_oauth_requires_explicit_link',
          redirectTo: `${appUrl}/login?oauth_error=account_conflict`,
        };
      }
      if (!authCfg.googleLoginEnabled) {
        return {
          authenticated: false,
          errorCode: 'google_login_disabled',
          redirectTo: `${appUrl}/login?oauth_error=google_login_disabled`,
        };
      }
      if (!existingByGoogleOrEmail.isActive) {
        return {
          authenticated: false,
          errorCode: 'account_suspended',
          redirectTo: `${appUrl}/login?oauth_error=account_suspended`,
        };
      }

      const wasLinked = !existingByGoogleOrEmail.googleId;
      await this.prisma.user.update({
        where: { id: existingByGoogleOrEmail.id },
        data: {
          googleId: existingByGoogleOrEmail.googleId || identity.sub,
          emailVerified: true,
          emailVerifiedAt: existingByGoogleOrEmail.emailVerifiedAt ?? new Date(),
          lastLoginAt: new Date(),
          failedLoginAttempts: 0,
          lockedUntil: null,
        },
      });

      const tokens = await this.createSessionTokens(existingByGoogleOrEmail.id, meta);
      const summary = await this.buildUserSummary(existingByGoogleOrEmail.id);

      await this.auditService.log({
        actorId: existingByGoogleOrEmail.id,
        action: wasLinked ? 'AUTH_GOOGLE_LINKED_LOGIN' : 'AUTH_GOOGLE_LOGIN',
        entityType: 'User',
        entityId: existingByGoogleOrEmail.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });

      const isAdmin = summary.roles.some((r) => r !== RoleCode.MEMBER && r !== RoleCode.VOLUNTEER && r !== RoleCode.EMPLOYER);
      const dest =
        verifiedState.returnTo !== '/dashboard'
          ? verifiedState.returnTo
          : isAdmin
            ? '/admin'
            : '/dashboard';

      return {
        authenticated: true,
        redirectTo: `${appUrl}${dest}`,
        user: summary,
        ...tokens,
        rememberMe: authCfg.rememberMeEnabled,
      };
    }

    // New user via Google OAuth: must honor public registration & google registration toggles
    if (!authCfg.publicRegistrationEnabled || !authCfg.googleRegistrationEnabled) {
      return {
        authenticated: false,
        errorCode: 'registration_disabled',
        redirectTo: `${appUrl}/register?oauth_error=registration_disabled`,
      };
    }

    const memberRole = await this.prisma.role.findUnique({
      where: { code: RoleCode.MEMBER },
    });
    if (!memberRole) {
      return {
        authenticated: false,
        errorCode: 'verification_failed',
        redirectTo: `${appUrl}/login?oauth_error=verification_failed`,
      };
    }

    const memberNumber = await this.generateMemberNumber();
    const shouldAutoVerify =
      authCfg.autoAccountActivation && !authCfg.adminApprovalRequired;

    const created = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: normalizedEmail,
          googleId: identity.sub,
          fullName: identity.fullName.slice(0, 120),
          preferredLanguage: PrismaLocale.en,
          emailVerified: true,
          emailVerifiedAt: new Date(),
          privacyConsentAt: new Date(),
          termsAcceptedAt: new Date(),
          isActive: true,
          lastLoginAt: new Date(),
        },
      });
      await tx.userRole.create({
        data: { userId: user.id, roleId: memberRole.id },
      });
      const member = await tx.memberProfile.create({
        data: {
          userId: user.id,
          memberNumber,
          fullName: identity.fullName.slice(0, 120),
          verificationStatus: shouldAutoVerify
            ? VerificationStatus.VERIFIED
            : VerificationStatus.PENDING,
          verifiedAt: shouldAutoVerify ? new Date() : null,
        },
      });
      await tx.privacyPreference.create({
        data: {
          memberId: member.id,
          showInDirectory: false,
          showPhoneToMembers: false,
          showEmailToMembers: false,
          showAddressToMembers: false,
          showOccupation: true,
        },
      });
      return user;
    });

    await this.auditService.log({
      actorId: created.id,
      action: 'AUTH_GOOGLE_REGISTER',
      entityType: 'User',
      entityId: created.id,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    const tokens = await this.createSessionTokens(created.id, meta);
    const summary = await this.buildUserSummary(created.id);

    return {
      authenticated: true,
      redirectTo: `${appUrl}/dashboard`,
      user: summary,
      ...tokens,
      rememberMe: authCfg.rememberMeEnabled,
    };
  }
}
