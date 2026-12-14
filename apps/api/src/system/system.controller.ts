import { Body, Controller, Get, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import { Request } from 'express';
import { AuthUserSummary, MaintenanceConfig, PERMISSIONS, RoleCode } from '@babar/shared-types';
import {
  CurrentUser,
  Public,
  RequirePermissions,
  Roles,
} from '../common/decorators/auth.decorators';
import { PrismaService } from '../prisma/prisma.service';
import { AppReleaseService } from './app-release.service';
import { ErrorMonitoringService } from './error-monitoring.service';
import { MaintenanceService } from './maintenance.service';

@ApiTags('System & Error Monitoring')
@Controller()
export class SystemController {
  constructor(
    private readonly maintenanceService: MaintenanceService,
    private readonly errorMonitoring: ErrorMonitoringService,
    private readonly appReleaseService: AppReleaseService,
    private readonly prisma: PrismaService,
  ) {}

  @Public()
  @SkipThrottle()
  @Get('system/app-releases/latest')
  getLatestAppRelease(
    @Query('app') app?: string,
    @Query('packageId') packageId?: string,
    @Query('versionCode') versionCode?: string,
  ) {
    return this.appReleaseService.checkLatestRelease({ app, packageId, versionCode });
  }

  @ApiBearerAuth()
  @Roles(RoleCode.SUPER_ADMIN)
  @Get('admin/app-releases')
  listAppReleases(
    @CurrentUser() actor: AuthUserSummary,
    @Query('app') app?: string,
  ) {
    return this.appReleaseService.listReleases(actor, app);
  }

  @ApiBearerAuth()
  @Roles(RoleCode.SUPER_ADMIN)
  @Post('admin/app-releases')
  createAppRelease(@CurrentUser() actor: AuthUserSummary, @Body() body: unknown) {
    return this.appReleaseService.createRelease(actor, body);
  }

  @ApiBearerAuth()
  @Roles(RoleCode.SUPER_ADMIN)
  @Patch('admin/app-releases/:id/deactivate')
  deactivateAppRelease(
    @CurrentUser() actor: AuthUserSummary,
    @Param('id') id: string,
  ) {
    return this.appReleaseService.deactivateRelease(actor, id);
  }

  @Public()
  @SkipThrottle()
  @Get('system/maintenance')
  async getPublicMaintenance() {
    const cfg = await this.maintenanceService.getConfig();
    const socialLinks = cfg.showSocialLinks
      ? await this.maintenanceService.getSocialLinksFromFooter()
      : {};
    return {
      enabled: cfg.enabled,
      heading: cfg.heading,
      announcement: cfg.announcement,
      illustrationStyle: cfg.illustrationStyle,
      illustrationUrl: cfg.illustrationUrl,
      expectedCompletionAt: cfg.expectedCompletionAt,
      contactEmail: cfg.contactEmail,
      contactPhone: cfg.contactPhone,
      contactNote: cfg.contactNote,
      showSocialLinks: cfg.showSocialLinks,
      socialLinks,
      updatedAt: cfg.updatedAt,
    };
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.SETTINGS_MANAGE)
  @Get('admin/maintenance')
  getAdminMaintenance() {
    return this.maintenanceService.getConfig(true);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.SETTINGS_MANAGE)
  @Patch('admin/maintenance')
  updateAdminMaintenance(
    @CurrentUser() actor: AuthUserSummary,
    @Body() body: Partial<MaintenanceConfig>,
  ) {
    return this.maintenanceService.updateConfig(actor, body);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('system/client-error')
  reportClientError(
    @Req() req: Request,
    @CurrentUser() user: AuthUserSummary | undefined,
    @Body()
    body: {
      errorType?: string;
      errorCode?: string;
      route?: string;
      message?: string;
      referenceId?: string;
    },
  ) {
    const cleanRef =
      typeof body?.referenceId === 'string' && /^ERR-\d{8}-[A-F0-9]{6}$/.test(body.referenceId)
        ? body.referenceId
        : undefined;
    const entry = this.errorMonitoring.recordError({
      statusCode: 500,
      errorCode:
        typeof body?.errorCode === 'string'
          ? body.errorCode.slice(0, 64)
          : 'CLIENT_RUNTIME_ERROR',
      errorType:
        typeof body?.errorType === 'string'
          ? body.errorType.slice(0, 64)
          : 'ClientBoundaryError',
      route: typeof body?.route === 'string' ? body.route.slice(0, 180) : '/',
      summary:
        typeof body?.message === 'string'
          ? body.message.slice(0, 280)
          : 'Unexpected frontend rendering interruption',
      referenceId: cleanRef,
      userId: user?.id ?? null,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
    return { referenceId: entry.referenceId, logged: true };
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.AUDIT_READ)
  @Get('admin/error-logs')
  async getErrorLogs(@Query('limit') limit?: string) {
    const take = Math.min(Math.max(Number(limit) || 40, 1), 100);
    const [inMemory, persisted] = await Promise.all([
      Promise.resolve(this.errorMonitoring.getSummary(take)),
      this.prisma.auditLog.findMany({
        where: { action: 'SYSTEM_ERROR_RECORDED' },
        include: { actor: { select: { id: true, fullName: true, email: true } } },
        orderBy: { createdAt: 'desc' },
        take,
      }),
    ]);

    return {
      recent: inMemory.recent,
      frequencies: inMemory.frequencies,
      persisted: persisted.map((p) => ({
        id: p.id,
        referenceId: p.entityId,
        actor: p.actor,
        metadata: p.metadata,
        createdAt: p.createdAt,
      })),
    };
  }
}
