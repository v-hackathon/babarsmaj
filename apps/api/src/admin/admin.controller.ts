import { Body, Controller, Delete, Get, Param, Post, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { AuthUserSummary, PERMISSIONS } from '@babar/shared-types';
import { CurrentUser, RequirePermissions } from '../common/decorators/auth.decorators';
import { AdminService } from './admin.service';

@ApiTags('Administration & Reports')
@ApiBearerAuth()
@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @RequirePermissions(PERMISSIONS.REPORTS_READ)
  @Get('dashboard')
  dashboard(@CurrentUser() actor: AuthUserSummary) {
    return this.adminService.getDashboardMetrics(actor);
  }

  @RequirePermissions(PERMISSIONS.REPORTS_READ)
  @Get('reports')
  reports(
    @CurrentUser() actor: AuthUserSummary,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.adminService.getReportsSummary({ from, to }, actor);
  }

  @RequirePermissions(PERMISSIONS.REPORTS_EXPORT)
  @Get('reports/export-csv')
  async exportCsv(
    @CurrentUser() actor: AuthUserSummary,
    @Query('type') type: string = 'members',
    @Res() res: Response,
  ) {
    const safeType = (type || 'members').replace(/[^a-z0-9_-]/gi, '') || 'members';
    const csv = await this.adminService.exportReportCsv(safeType, actor);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="babar-${safeType}-report.csv"`);
    res.send(csv);
  }

  @RequirePermissions(PERMISSIONS.REPORTS_EXPORT)
  @Get('reports/export-pdf')
  async exportPdf(@CurrentUser() actor: AuthUserSummary, @Res() res: Response) {
    const pdf = await this.adminService.exportSummaryPdf(actor);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="babar-executive-report.pdf"');
    res.send(pdf);
  }

  @RequirePermissions(PERMISSIONS.ROLES_MANAGE)
  @Get('roles')
  roles() {
    return this.adminService.listRolesAndPermissions();
  }

  @RequirePermissions(PERMISSIONS.ROLES_MANAGE)
  @Post('roles/assign')
  assignRole(
    @CurrentUser() actor: AuthUserSummary,
    @Body() body: { userId: string; roleCode: string; departmentId?: string },
  ) {
    return this.adminService.assignRoleToUser(actor, body);
  }

  @RequirePermissions(PERMISSIONS.ROLES_MANAGE)
  @Delete('roles/:userRoleId')
  revokeRole(@CurrentUser() actor: AuthUserSummary, @Param('userRoleId') id: string) {
    return this.adminService.revokeRoleFromUser(actor, id);
  }

  @RequirePermissions(PERMISSIONS.DEPARTMENTS_MANAGE)
  @Get('departments')
  departments() {
    return this.adminService.listDepartments();
  }

  @RequirePermissions(PERMISSIONS.DEPARTMENTS_MANAGE)
  @Post('departments')
  createDepartment(@Body() body: any) {
    return this.adminService.createDepartment(body);
  }

  @RequirePermissions(PERMISSIONS.AUDIT_READ)
  @Get('audit-logs')
  auditLogs(
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('search') search?: string,
    @Query('action') action?: string,
    @Query('entityType') entityType?: string,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
  ) {
    return this.adminService.listAuditLogs(page, limit, {
      search,
      action,
      entityType,
      dateFrom,
      dateTo,
    });
  }

  @RequirePermissions(PERMISSIONS.SETTINGS_MANAGE)
  @Get('settings')
  settings() {
    return this.adminService.listSystemSettings();
  }

  @RequirePermissions(PERMISSIONS.SETTINGS_MANAGE)
  @Post('settings')
  upsertSetting(@CurrentUser() actor: AuthUserSummary, @Body() body: any) {
    return this.adminService.upsertSystemSetting(actor, body);
  }

  @RequirePermissions(PERMISSIONS.AUDIT_READ, PERMISSIONS.PLATFORM_MANAGE)
  @Get('security/overview')
  securityOverview(@CurrentUser() actor: AuthUserSummary) {
    return this.adminService.getGlobalSecurityOverview(actor);
  }

  @RequirePermissions(PERMISSIONS.PLATFORM_MANAGE)
  @Get('backup/summary')
  backupSummary(@CurrentUser() actor: AuthUserSummary) {
    return this.adminService.getBackupSummary(actor);
  }

  @RequirePermissions(PERMISSIONS.PLATFORM_MANAGE)
  @Get('backup/export')
  async exportBackup(@CurrentUser() actor: AuthUserSummary, @Res() res: Response) {
    const snapshot = await this.adminService.exportSanitizedBackup(actor);
    const stamp = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="babar-community-backup-${stamp}.json"`,
    );
    res.send(JSON.stringify(snapshot, null, 2));
  }
}
