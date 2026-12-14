import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { OAuth2Client } from 'google-auth-library';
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
  confirmGoogleLinkSchema,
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

const ALLOWED_GOOGLE_ID_TOKEN_ALGS = new Set(['RS256', 'ES256']);

@Injectable()
export class AuthService {
  private readonly googleOAuthClients = new Map<string, OAuth2Client>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly mailService: MailService,
    private readonly auditService: AuditService,
    private readonly cityRouting: CityRoutingService,
    private readonly authSettings: AuthSettingsService,
  ) {}

  private getGoogleOAuthClient(clientId: string): OAuth2Client {
    let client = this.googleOAuthClients.get(clientId);
    if (!client) {
      client = new OAuth2Client(clientId);
      this.googleOAuthClients.set(clientId, client);
    }
    return client;
  }

  private maskEmailHint(email: string): string {
    const [local = '', domain = ''] = email.split('@');
    if (!domain) return '***';
    const shown = local.slice(0, Math.min(2, local.length));
    return `${shown}${'*'.repeat(Math.max(local.length - shown.length, 3))}@${domain}`;
  }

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
    options?: { enforceCooldown?: boolean },
  ): Promise<void> {
    const code = this.generateOtpCode();
    const expiryMinutes = Math.max(
      Number(this.configService.get<string>('OTP_EXPIRY_MINUTES') || 10),
      1,
    );
    const maxAttempts = Math.max(
      Number(this.configService.get<string>('OTP_MAX_ATTEMPTS') || 5),
      1,
    );
    const cooldownSeconds = Math.max(
      Number(this.configService.get<string>('OTP_RESEND_COOLDOWN_SECONDS') || 60),
      0,
    );
    const enforceCooldown = options?.enforceCooldown !== false && cooldownSeconds > 0;
    const now = new Date();
    const codeHash = this.hashToken(code);
    const expiresAt = new Date(now.getTime() + expiryMinutes * 60 * 1000);

    const applyOtpTransaction = async (tx: any) => {
      // Per-(userId, purpose) advisory lock prevents concurrent requests bypassing resend cooldown
      if (typeof tx.$executeRaw === 'function') {
        const lockKey = `${userId}:${purpose}`;
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`;
      }

      if (enforceCooldown && typeof tx.emailVerification?.findFirst === 'function') {
        const recent = await tx.emailVerification.findFirst({
          where: { userId, purpose },
          orderBy: { createdAt: 'desc' },
          select: { id: true, createdAt: true },
        });
        if (recent?.createdAt) {
          const elapsedMs = now.getTime() - new Date(recent.createdAt).getTime();
          const cooldownMs = cooldownSeconds * 1000;
          if (elapsedMs < cooldownMs) {
            const retryAfterSeconds = Math.max(
              Math.ceil((cooldownMs - elapsedMs) / 1000),
              1,
            );
            throw new HttpException(
              {
                message: `Please wait ${retryAfterSeconds} seconds before requesting another verification code.`,
                errorCode: 'OTP_RESEND_COOLDOWN',
                retryAfterSeconds,
              },
              HttpStatus.TOO_MANY_REQUESTS,
            );
          }
        }
      }

      await tx.emailVerification.updateMany({
        where: { userId, purpose, consumedAt: null },
        data: { consumedAt: now },
      });

      await tx.emailVerification.create({
        data: {
          userId,
          email,
          purpose,
          codeHash,
          maxAttempts,
          expiresAt,
        },
      });
    };

    if (typeof this.prisma.$transaction === 'function') {
      await this.prisma.$transaction(async (tx) => applyOtpTransaction(tx));
    } else {
      await applyOtpTransaction(this.prisma);
    }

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
    const { email, code, appTarget } = parsed.data;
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

    if (appTarget === 'admin') {
      const preCheckSummary = await this.buildUserSummary(user.id);
      if (!preCheckSummary.onboarding?.isAdminPortalUser) {
        throw new ForbiddenException('Your account is not authorized to access the Admin App.');
      }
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
    const { email, password, rememberMe, appTarget } = parsed.data;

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

    const summary = await this.buildUserSummary(user.id);
    if (appTarget === 'admin' && !summary.onboarding?.isAdminPortalUser) {
      throw new ForbiddenException('Your account is not authorized to access the Admin App.');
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
    appTarget: 'member' | 'admin';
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
    appTarget: 'member' | 'admin';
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
        appTarget?: string;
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
      const appTarget: 'member' | 'admin' =
        parsed.appTarget === 'admin' ? 'admin' : 'member';
      const defaultReturn = appTarget === 'admin' ? '/admin' : '/dashboard';
      const safeReturn =
        typeof parsed.returnTo === 'string' && parsed.returnTo.startsWith('/') && !parsed.returnTo.startsWith('//')
          ? parsed.returnTo
          : defaultReturn;
      return {
        nonce: parsed.nonce,
        intent: parsed.intent === 'register' ? 'register' : 'login',
        appTarget,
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

  private resolvePostAuthRedirect(
    summary: AuthUserSummary,
    requestedReturnTo: string,
    appTarget: 'member' | 'admin',
  ): string {
    if (appTarget === 'admin' || summary.onboarding?.isAdminPortalUser) {
      if (summary.onboarding?.adminOnboardingRequired) {
        return '/admin/onboarding';
      }
      return requestedReturnTo.startsWith('/admin') ? requestedReturnTo : '/admin';
    }
    if (!summary.onboarding?.profileCompleted) {
      return '/onboarding/profile';
    }
    return requestedReturnTo && requestedReturnTo !== '/onboarding/profile'
      ? requestedReturnTo
      : '/dashboard';
  }

  async buildGoogleAuthRedirect(params: {
    intent?: 'login' | 'register';
    appTarget?: 'member' | 'admin';
    returnTo?: string;
  }): Promise<
    | { ok: true; authUrl: string; stateNonce: string }
    | { ok: false; errorCode: string; message: string; redirectTo: string }
  > {
    const appTarget: 'member' | 'admin' = params.appTarget === 'admin' ? 'admin' : 'member';
    const intent: 'login' | 'register' = params.intent === 'register' ? 'register' : 'login';
    const appUrl = this.getFrontendAppUrl();
    const fallbackRoute =
      appTarget === 'admin' ? '/admin/login' : intent === 'register' ? '/register' : '/login';
    const authCfg = await this.authSettings.getConfig(true);
    const env = this.authSettings.getGoogleEnvStatus();

    if (appTarget === 'admin' && intent === 'register') {
      return {
        ok: false,
        errorCode: 'registration_disabled',
        message: 'Public registration is disabled for Admin App.',
        redirectTo: `${appUrl}/admin/login?oauth_error=registration_disabled`,
      };
    }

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
        redirectTo: `${appUrl}${fallbackRoute}?oauth_error=google_login_disabled`,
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
    const defaultReturn = appTarget === 'admin' ? '/admin' : '/dashboard';
    const safeReturn =
      params.returnTo && params.returnTo.startsWith('/') && !params.returnTo.startsWith('//')
        ? params.returnTo
        : defaultReturn;
    const state = this.signOAuthState({
      nonce: stateNonce,
      intent,
      appTarget,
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

  protected async verifyGoogleIdToken(
    idToken: string,
    clientId: string,
  ): Promise<VerifiedGoogleIdentity> {
    const parts = idToken.split('.');
    if (parts.length !== 3) {
      throw new UnauthorizedException('Malformed Google ID token.');
    }

    let header: { alg?: string; kid?: string };
    try {
      header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8')) as {
        alg?: string;
        kid?: string;
      };
    } catch {
      throw new UnauthorizedException('Invalid Google ID token header.');
    }

    if (!header.alg || !ALLOWED_GOOGLE_ID_TOKEN_ALGS.has(header.alg) || !header.kid) {
      throw new UnauthorizedException('Google ID token failed algorithm or key identifier validation.');
    }

    const client = this.getGoogleOAuthClient(clientId);
    let ticket;
    try {
      ticket = await client.verifyIdToken({
        idToken,
        audience: clientId,
      });
    } catch {
      throw new UnauthorizedException('Google ID token signature or key verification failed.');
    }

    const claims = ticket.getPayload();
    if (!claims) {
      throw new UnauthorizedException('Google ID token payload missing.');
    }

    const validIssuer =
      claims.iss === 'accounts.google.com' || claims.iss === 'https://accounts.google.com';
    const nowSeconds = Math.floor(Date.now() / 1000);
    const notBefore = (claims as { nbf?: number }).nbf;
    if (
      !validIssuer ||
      claims.aud !== clientId ||
      typeof claims.exp !== 'number' ||
      claims.exp <= nowSeconds ||
      (typeof notBefore === 'number' && notBefore > nowSeconds + 60) ||
      !claims.sub ||
      !claims.email
    ) {
      throw new UnauthorizedException('Google ID token failed issuer, audience, or expiry validation.');
    }

    if (claims.email_verified !== true) {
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

    return this.verifyGoogleIdToken(tokenJson.id_token, env.clientId);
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
    const appTarget: 'member' | 'admin' = verifiedState?.appTarget === 'admin' ? 'admin' : 'member';
    const baseLoginRoute = appTarget === 'admin' ? '/admin/login' : '/login';
    const errorRoute =
      appTarget === 'admin'
        ? '/admin/login'
        : verifiedState?.intent === 'register'
          ? '/register'
          : '/login';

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
        redirectTo: `${appUrl}${baseLoginRoute}?oauth_error=invalid_state`,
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
          redirectTo: `${appUrl}${baseLoginRoute}?oauth_error=account_suspended`,
        };
      }
      if (
        existingByGoogleOrEmail.googleId &&
        existingByGoogleOrEmail.googleId !== identity.sub
      ) {
        return {
          authenticated: false,
          errorCode: 'account_conflict',
          redirectTo: `${appUrl}${baseLoginRoute}?oauth_error=account_conflict`,
        };
      }
      if (!authCfg.googleLoginEnabled) {
        return {
          authenticated: false,
          errorCode: 'google_login_disabled',
          redirectTo: `${appUrl}${baseLoginRoute}?oauth_error=google_login_disabled`,
        };
      }
      if (!existingByGoogleOrEmail.isActive) {
        return {
          authenticated: false,
          errorCode: 'account_suspended',
          redirectTo: `${appUrl}${baseLoginRoute}?oauth_error=account_suspended`,
        };
      }

      const existingIsAdmin = (existingByGoogleOrEmail.userRoles || []).some(
        (ur) =>
          ur.role.code !== RoleCode.MEMBER &&
          ur.role.code !== RoleCode.VOLUNTEER &&
          ur.role.code !== RoleCode.EMPLOYER,
      );
      if (appTarget === 'admin' && !existingIsAdmin) {
        return {
          authenticated: false,
          errorCode: 'unauthorized_admin_access',
          redirectTo: `${appUrl}/admin/login?oauth_error=unauthorized_admin_access`,
        };
      }

      // Never silently link an unlinked existing account via email match alone.
      // Issue a hashed, single-use, 10-minute pending-link challenge requiring password or email OTP.
      if (!existingByGoogleOrEmail.googleId) {
        const rawLinkToken = crypto.randomBytes(32).toString('base64url');
        const linkTokenHash = this.hashToken(rawLinkToken);
        const now = new Date();
        const expiresAt = new Date(now.getTime() + 10 * 60 * 1000);

        await this.prisma.$transaction(async (tx) => {
          await tx.oAuthPendingLink.updateMany({
            where: {
              userId: existingByGoogleOrEmail.id,
              provider: 'google',
              consumedAt: null,
            },
            data: { consumedAt: now },
          });
          await tx.oAuthPendingLink.create({
            data: {
              userId: existingByGoogleOrEmail.id,
              provider: 'google',
              providerSubject: identity.sub,
              providerEmail: normalizedEmail,
              tokenHash: linkTokenHash,
              appTarget,
              returnTo: verifiedState.returnTo,
              expiresAt,
            },
          });
        });

        await this.auditService.log({
          actorId: existingByGoogleOrEmail.id,
          action: 'AUTH_GOOGLE_LINK_CHALLENGE_ISSUED',
          entityType: 'User',
          entityId: existingByGoogleOrEmail.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        });

        return {
          authenticated: false,
          errorCode: 'oauth_link_required',
          redirectTo: `${appUrl}${baseLoginRoute}?oauth_link=${encodeURIComponent(rawLinkToken)}`,
        };
      }

      await this.prisma.user.update({
        where: { id: existingByGoogleOrEmail.id },
        data: {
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
        action: 'AUTH_GOOGLE_LOGIN',
        entityType: 'User',
        entityId: existingByGoogleOrEmail.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });

      const dest = this.resolvePostAuthRedirect(summary, verifiedState.returnTo, appTarget);

      return {
        authenticated: true,
        redirectTo: `${appUrl}${dest}`,
        user: summary,
        ...tokens,
        rememberMe: authCfg.rememberMeEnabled,
      };
    }

    // Never allow public Google signup through Admin App target
    if (
      appTarget === 'admin' ||
      !authCfg.publicRegistrationEnabled ||
      !authCfg.googleRegistrationEnabled
    ) {
      return {
        authenticated: false,
        errorCode: 'registration_disabled',
        redirectTo: `${appUrl}${appTarget === 'admin' ? '/admin/login' : '/register'}?oauth_error=registration_disabled`,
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
          // Never fabricate consent for new Google users — explicit consent is collected in onboarding
          privacyConsentAt: null,
          termsAcceptedAt: null,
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
          profileCompleted: false,
          onboardingStep: 1,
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
      redirectTo: `${appUrl}/onboarding/profile`,
      user: summary,
      ...tokens,
      rememberMe: authCfg.rememberMeEnabled,
    };
  }

  private async findActivePendingLink(rawToken: string) {
    if (!rawToken || rawToken.length < 16) {
      throw new UnauthorizedException('Invalid or expired Google link challenge token.');
    }
    const tokenHash = this.hashToken(rawToken);
    const link = await this.prisma.oAuthPendingLink.findUnique({
      where: { tokenHash },
      include: {
        user: {
          include: {
            userRoles: { include: { role: { select: { code: true } } } },
          },
        },
      },
    });
    if (!link || link.consumedAt || link.expiresAt <= new Date()) {
      throw new UnauthorizedException('Google account link request has expired or already been used.');
    }
    if (link.attemptCount >= link.maxAttempts) {
      throw new ForbiddenException('Maximum account link verification attempts exceeded.');
    }
    if (!link.user || !link.user.isActive || link.user.deletedAt) {
      throw new ForbiddenException('Associated account is inactive or unavailable.');
    }
    if (link.user.googleId && link.user.googleId !== link.providerSubject) {
      throw new ConflictException('This account is already linked to another Google identity.');
    }
    return link;
  }

  async getGoogleLinkContext(rawToken: string) {
    const link = await this.findActivePendingLink(rawToken);
    return {
      emailHint: this.maskEmailHint(link.providerEmail),
      hasPassword: Boolean(link.user.passwordHash),
      otpSupported: true,
      appTarget: link.appTarget === 'admin' ? 'admin' : 'member',
      expiresAt: link.expiresAt.toISOString(),
    };
  }

  async sendGoogleLinkOtp(rawToken: string): Promise<{ sent: boolean }> {
    const link = await this.findActivePendingLink(rawToken);
    await this.issueOtp(
      link.user.id,
      link.user.email,
      OtpPurpose.OAUTH_LINK_CONFIRM,
      link.user.preferredLanguage as LocaleCode,
      { enforceCooldown: true },
    );
    return { sent: true };
  }

  async confirmGoogleLink(
    body: unknown,
    meta: { ipAddress?: string; userAgent?: string },
  ): Promise<{
    user: AuthUserSummary;
    accessToken: string;
    refreshToken: string;
    rememberMe: boolean;
    redirectTo: string;
  }> {
    const parsed = confirmGoogleLinkSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: 'Invalid account link verification payload.',
        errors: parsed.error.flatten().fieldErrors,
      });
    }

    const { token, method, password, otpCode } = parsed.data;
    const link = await this.findActivePendingLink(token);
    const authCfg = await this.authSettings.getConfig(true);
    if (!authCfg.loginEnabled || !authCfg.googleLoginEnabled) {
      throw new ForbiddenException('Google Sign-In is currently disabled.');
    }

    const isAdminUser = (link.user.userRoles || []).some(
      (ur) =>
        ur.role.code !== RoleCode.MEMBER &&
        ur.role.code !== RoleCode.VOLUNTEER &&
        ur.role.code !== RoleCode.EMPLOYER,
    );
    const appTarget: 'member' | 'admin' = link.appTarget === 'admin' ? 'admin' : 'member';
    if (appTarget === 'admin' && !isAdminUser) {
      throw new ForbiddenException('Your account is not authorized to access the Admin App.');
    }

    let matchedOtpId: string | null = null;
    if (method === 'password') {
      if (!link.user.passwordHash) {
        throw new BadRequestException(
          'This account has no password set. Please verify using Email OTP.',
        );
      }
      const passwordValid = await argon2.verify(link.user.passwordHash, password || '');
      if (!passwordValid) {
        await this.prisma.oAuthPendingLink.update({
          where: { id: link.id },
          data: { attemptCount: { increment: 1 } },
        });
        throw new UnauthorizedException('Incorrect password.');
      }
    } else {
      const otpRecord = await this.prisma.emailVerification.findFirst({
        where: {
          userId: link.user.id,
          purpose: OtpPurpose.OAUTH_LINK_CONFIRM,
          consumedAt: null,
        },
        orderBy: { createdAt: 'desc' },
      });
      if (!otpRecord || otpRecord.expiresAt <= new Date()) {
        throw new UnauthorizedException('Verification code expired or not found.');
      }
      if (otpRecord.attempts >= otpRecord.maxAttempts) {
        throw new ForbiddenException('Maximum OTP verification attempts exceeded.');
      }
      if (otpRecord.codeHash !== this.hashToken(otpCode || '')) {
        await Promise.all([
          this.prisma.emailVerification.update({
            where: { id: otpRecord.id },
            data: { attempts: { increment: 1 } },
          }),
          this.prisma.oAuthPendingLink.update({
            where: { id: link.id },
            data: { attemptCount: { increment: 1 } },
          }),
        ]);
        throw new UnauthorizedException('Invalid verification code.');
      }
      matchedOtpId = otpRecord.id;
    }

    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      const consumed = await tx.oAuthPendingLink.updateMany({
        where: {
          id: link.id,
          consumedAt: null,
          expiresAt: { gt: now },
        },
        data: { consumedAt: now },
      });
      if (consumed.count !== 1) {
        throw new UnauthorizedException('Google account link request already consumed or expired.');
      }

      const linked = await tx.user.updateMany({
        where: {
          id: link.user.id,
          OR: [{ googleId: null }, { googleId: link.providerSubject }],
        },
        data: {
          googleId: link.providerSubject,
          emailVerified: true,
          emailVerifiedAt: link.user.emailVerifiedAt ?? now,
          lastLoginAt: now,
          failedLoginAttempts: 0,
          lockedUntil: null,
        },
      });
      if (linked.count !== 1) {
        throw new ConflictException('Account Google identity changed concurrently.');
      }

      if (matchedOtpId) {
        await tx.emailVerification.update({
          where: { id: matchedOtpId },
          data: { consumedAt: now },
        });
      }
    });

    const tokens = await this.createSessionTokens(link.user.id, meta);
    const summary = await this.buildUserSummary(link.user.id);
    const redirectTo = this.resolvePostAuthRedirect(
      summary,
      link.returnTo || (appTarget === 'admin' ? '/admin' : '/dashboard'),
      appTarget,
    );

    await this.auditService.log({
      actorId: link.user.id,
      action: 'AUTH_GOOGLE_LINKED_CONFIRMED',
      entityType: 'User',
      entityId: link.user.id,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      metadata: { method, appTarget },
    });

    return {
      user: summary,
      ...tokens,
      rememberMe: Boolean(authCfg.rememberMeEnabled),
      redirectTo,
    };
  }
}
