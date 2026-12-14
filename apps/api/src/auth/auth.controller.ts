import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import { Request, Response } from 'express';
import { AuthSettingsConfig, AuthUserSummary, LocaleCode, PERMISSIONS } from '@babar/shared-types';
import { CurrentUser, Public, RequirePermissions } from '../common/decorators/auth.decorators';
import { AuthService } from './auth.service';
import { AuthSettingsService } from './auth-settings.service';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly authSettings: AuthSettingsService,
  ) {}

  private getCookieDomain(): string | undefined {
    const raw = (process.env.COOKIE_DOMAIN || '').trim();
    return raw || undefined;
  }

  private isSecureCookie(req?: Request): boolean {
    const forwardedProto = String(req?.headers?.['x-forwarded-proto'] || '')
      .split(',')[0]
      .trim()
      .toLowerCase();
    if (req?.secure || forwardedProto === 'https') {
      return true;
    }
    if (process.env.NODE_ENV !== 'production') {
      return false;
    }
    const host = (req?.hostname || '').toLowerCase();
    if (host === 'localhost' || host === '127.0.0.1') {
      return false;
    }
    return true;
  }

  private setAuthCookies(
    res: Response,
    accessToken: string,
    refreshToken: string,
    rememberMe = true,
    req?: Request,
  ): void {
    const secure = this.isSecureCookie(req);
    const domain = this.getCookieDomain();
    res.cookie('bc_access', accessToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure,
      ...(domain ? { domain } : {}),
      path: '/',
      maxAge: 15 * 60 * 1000,
    });
    res.cookie('bc_refresh', refreshToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure,
      ...(domain ? { domain } : {}),
      path: '/api/v1/auth',
      ...(rememberMe ? { maxAge: 30 * 24 * 60 * 60 * 1000 } : {}),
    });
  }

  private clearAuthCookies(res: Response, req?: Request): void {
    const secure = this.isSecureCookie(req);
    const domain = this.getCookieDomain();
    res.clearCookie('bc_access', { path: '/', secure, ...(domain ? { domain } : {}) });
    res.clearCookie('bc_refresh', { path: '/api/v1/auth', secure, ...(domain ? { domain } : {}) });
  }

  @Public()
  @SkipThrottle()
  @Get('config')
  getPublicAuthConfig() {
    return this.authSettings.getPublicConfig();
  }

  @Public()
  @Get('google')
  async googleStart(
    @Query('intent') intent: string | undefined,
    @Query('appTarget') appTarget: string | undefined,
    @Query('returnTo') returnTo: string | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const outcome = await this.authService.buildGoogleAuthRedirect({
      intent: intent === 'register' ? 'register' : 'login',
      appTarget: appTarget === 'admin' ? 'admin' : 'member',
      returnTo,
    });
    if (!outcome.ok) {
      res.redirect(outcome.redirectTo);
      return;
    }
    const domain = this.getCookieDomain();
    res.cookie('bc_oauth_state', outcome.stateNonce, {
      httpOnly: true,
      sameSite: 'lax',
      secure: this.isSecureCookie(req),
      ...(domain ? { domain } : {}),
      path: '/api/v1/auth/google',
      maxAge: 10 * 60 * 1000,
    });
    res.redirect(outcome.authUrl);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Get('google/link-context')
  getGoogleLinkContext(@Query('token') token: string) {
    return this.authService.getGoogleLinkContext(token);
  }

  @Public()
  @Throttle({ default: { limit: 3, ttl: 60000 } })
  @Post('google/link-otp')
  sendGoogleLinkOtp(@Body('token') token: string) {
    return this.authService.sendGoogleLinkOtp(token);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('google/confirm-link')
  async confirmGoogleLink(
    @Body() body: unknown,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.confirmGoogleLink(body, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
    this.setAuthCookies(res, result.accessToken, result.refreshToken, result.rememberMe, req);
    return {
      user: result.user,
      accessToken: result.accessToken,
      redirectTo: result.redirectTo,
    };
  }

  @Public()
  @Get('google/callback')
  async googleCallback(
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Query('error') error: string | undefined,
    @Query('error_description') errorDescription: string | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const stateCookie = req.cookies?.bc_oauth_state as string | undefined;
    const domain = this.getCookieDomain();
    res.clearCookie('bc_oauth_state', {
      path: '/api/v1/auth/google',
      secure: this.isSecureCookie(req),
      ...(domain ? { domain } : {}),
    });

    const result = await this.authService.handleGoogleCallback(
      { code, state, stateCookie, error, errorDescription },
      {
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
      },
    );

    if (!result.authenticated) {
      res.redirect(result.redirectTo);
      return;
    }

    this.setAuthCookies(res, result.accessToken, result.refreshToken, result.rememberMe, req);
    res.redirect(result.redirectTo);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('register')
  async register(
    @Body() body: unknown,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.register(body, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
    if (result.accessToken && result.refreshToken) {
      this.setAuthCookies(res, result.accessToken, result.refreshToken, true, req);
    }
    return {
      user: result.user,
      verificationRequired: result.verificationRequired,
      pendingAdminApproval: result.pendingAdminApproval,
      ...(result.accessToken ? { accessToken: result.accessToken } : {}),
    };
  }

  @Public()
  @Throttle({ default: { limit: 6, ttl: 60000 } })
  @Post('otp/request')
  async requestOtp(@Body() body: unknown) {
    return this.authService.requestOtp(body);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('otp/verify')
  async verifyOtp(
    @Body() body: unknown,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.verifyEmailOtp(body, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
    this.setAuthCookies(res, result.accessToken, result.refreshToken, true, req);
    return { user: result.user, accessToken: result.accessToken };
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('login')
  async login(
    @Body() body: unknown,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.loginWithPassword(body, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
    this.setAuthCookies(res, result.accessToken, result.refreshToken, result.rememberMe, req);
    return { user: result.user, accessToken: result.accessToken };
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('password/reset')
  async resetPassword(@Body() body: unknown) {
    return this.authService.resetPassword(body);
  }

  @ApiBearerAuth()
  @Post('password/change')
  async changePassword(@CurrentUser('id') userId: string, @Body() body: unknown) {
    return this.authService.changePassword(userId, body);
  }

  @Public()
  @Post('refresh')
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const rawRefresh = req.cookies?.bc_refresh || (req.body as { refreshToken?: string })?.refreshToken;
    const result = await this.authService.refreshSession(rawRefresh, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
    this.setAuthCookies(res, result.accessToken, result.refreshToken, true, req);
    return { user: result.user, accessToken: result.accessToken };
  }

  @Public()
  @Post('logout')
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const rawRefresh = req.cookies?.bc_refresh;
    this.clearAuthCookies(res, req);
    return this.authService.logout(rawRefresh);
  }

  @ApiBearerAuth()
  @Get('me')
  async me(@CurrentUser() user: AuthUserSummary) {
    return this.authService.buildUserSummary(user.id);
  }

  @Public()
  @SkipThrottle()
  @Get('session')
  async session(@CurrentUser() user?: AuthUserSummary) {
    if (!user?.id) {
      return { authenticated: false, user: null };
    }
    try {
      const summary = await this.authService.buildUserSummary(user.id);
      return { authenticated: true, user: summary };
    } catch {
      return { authenticated: false, user: null };
    }
  }

  @ApiBearerAuth()
  @Patch('language')
  async updateLanguage(
    @CurrentUser('id') userId: string,
    @Body() body: { preferredLanguage: LocaleCode },
  ) {
    return this.authService.updatePreferredLanguage(userId, body.preferredLanguage);
  }

  @ApiBearerAuth()
  @Get('sessions')
  async sessions(@CurrentUser('id') userId: string) {
    return this.authService.listSessions(userId);
  }

  @ApiBearerAuth()
  @Delete('sessions/:id')
  async revokeSession(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.authService.revokeSession(userId, id);
  }

  @ApiBearerAuth()
  @Get('me/export')
  async exportData(@CurrentUser('id') userId: string) {
    return this.authService.exportMyData(userId);
  }

  @ApiBearerAuth()
  @Post('me/deactivate')
  async deactivate(
    @CurrentUser('id') userId: string,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    this.clearAuthCookies(res, req);
    return this.authService.deactivateAccount(userId);
  }
}

@ApiTags('Administration & Security')
@ApiBearerAuth()
@Controller('admin/auth-settings')
export class AdminAuthSettingsController {
  constructor(private readonly authSettings: AuthSettingsService) {}

  @RequirePermissions(PERMISSIONS.SETTINGS_MANAGE)
  @Get()
  getAuthSettings() {
    return this.authSettings.getConfig(true);
  }

  @RequirePermissions(PERMISSIONS.PLATFORM_MANAGE)
  @Patch()
  updateAuthSettings(
    @CurrentUser() actor: AuthUserSummary,
    @Body() body: Partial<AuthSettingsConfig>,
  ) {
    return this.authSettings.updateSettings(actor, body);
  }
}
