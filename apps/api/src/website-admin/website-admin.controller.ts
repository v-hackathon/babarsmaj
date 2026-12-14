import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import {
  AuthUserSummary,
  PagePermissionMatrix,
  PERMISSIONS,
  RoleCode,
} from '@babar/shared-types';
import {
  CurrentUser,
  Public,
  RequirePermissions,
  Roles,
} from '../common/decorators/auth.decorators';

const ADMIN_PORTAL_ROLES = [
  RoleCode.SUPER_ADMIN,
  RoleCode.MAIN_ADMIN,
  RoleCode.STATE_ADMIN,
  RoleCode.CITY_ADMIN,
  RoleCode.ASSISTANT_CITY_ADMIN,
  RoleCode.CITY_DEPARTMENT_MANAGER,
  RoleCode.CITY_STAFF,
  RoleCode.ADMIN,
  RoleCode.CEO,
  RoleCode.MANAGER,
  RoleCode.DEPARTMENT_ADMIN,
  RoleCode.DEPARTMENT_STAFF,
  RoleCode.MATRIMONIAL_ADMIN,
  RoleCode.EDUCATION_ADMIN,
  RoleCode.EVENT_ADMIN,
  RoleCode.WELFARE_ADMIN,
  RoleCode.FINANCE_ADMIN,
  RoleCode.MODERATOR,
];
import {
  CreateWebsiteAdminInput,
  ReplaceWebsiteAdminInput,
  UpdateWebsiteAdminInput,
  WebsiteAdminService,
} from './website-admin.service';

@ApiTags('Website Administration')
@Controller()
export class WebsiteAdminController {
  constructor(private readonly websiteAdminService: WebsiteAdminService) {}

  @Public()
  @Header('Cache-Control', 'public, max-age=30, stale-while-revalidate=60')
  @Get('cms/website-administration')
  publicDirectory() {
    return this.websiteAdminService.getPublicDirectory();
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.WEBSITE_ADMIN_MANAGE)
  @Get('admin/website-admins')
  listConsoleData() {
    return this.websiteAdminService.listAdminConsoleData();
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.WEBSITE_ADMIN_MANAGE)
  @Get('admin/website-admins/history')
  allHistory(
    @Query('category') category?: string,
    @Query('search') search?: string,
    @Query('limit') limit?: string,
  ) {
    return this.websiteAdminService.listAllAdminHistories({
      category,
      search,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.WEBSITE_ADMIN_MANAGE)
  @Get('admin/website-admins/:id')
  detail(@Param('id') id: string) {
    return this.websiteAdminService.getWebsiteAdminDetail(id);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.WEBSITE_ADMIN_MANAGE)
  @Post('admin/website-admins')
  create(
    @CurrentUser() actor: AuthUserSummary,
    @Body() body: CreateWebsiteAdminInput,
  ) {
    return this.websiteAdminService.createWebsiteAdmin(actor, body);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.WEBSITE_ADMIN_MANAGE)
  @Patch('admin/website-admins/:id')
  update(
    @CurrentUser() actor: AuthUserSummary,
    @Param('id') id: string,
    @Body() body: UpdateWebsiteAdminInput,
  ) {
    return this.websiteAdminService.updateWebsiteAdmin(actor, id, body);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.WEBSITE_ADMIN_MANAGE)
  @Post('admin/website-admins/:id/photo')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  uploadPhoto(
    @CurrentUser() actor: AuthUserSummary,
    @Param('id') id: string,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    if (!file) {
      throw new BadRequestException('Please choose a valid JPEG, PNG, or WebP photograph.');
    }
    return this.websiteAdminService.uploadPhoto(actor, id, file);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.WEBSITE_ADMIN_MANAGE)
  @Delete('admin/website-admins/:id/photo')
  removePhoto(@CurrentUser() actor: AuthUserSummary, @Param('id') id: string) {
    return this.websiteAdminService.removePhoto(actor, id);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.WEBSITE_ADMIN_MANAGE)
  @Get('admin/website-admins/:id/permissions')
  getPermissions(@Param('id') id: string) {
    return this.websiteAdminService.getAdminPermissionsDetail(id);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.WEBSITE_ADMIN_MANAGE)
  @Patch('admin/website-admins/:id/permissions')
  updatePermissions(
    @CurrentUser() actor: AuthUserSummary,
    @Param('id') id: string,
    @Body()
    body: {
      pagePermissionsJson: PagePermissionMatrix;
      departmentCode?: string;
      reason?: string;
    },
  ) {
    return this.websiteAdminService.updateAdminPermissions(actor, id, body);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.WEBSITE_ADMIN_MANAGE)
  @Post('admin/website-admins/:id/permissions/reset')
  resetPermissions(
    @CurrentUser() actor: AuthUserSummary,
    @Param('id') id: string,
    @Body() body?: { reason?: string },
  ) {
    return this.websiteAdminService.resetAdminPermissionsToDefaults(actor, id, body?.reason);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.WEBSITE_ADMIN_MANAGE)
  @Post('admin/website-admins/:id/replace')
  replace(
    @CurrentUser() actor: AuthUserSummary,
    @Param('id') id: string,
    @Body() body: ReplaceWebsiteAdminInput,
  ) {
    return this.websiteAdminService.replaceWebsiteAdmin(actor, id, body);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.WEBSITE_ADMIN_MANAGE)
  @Get('admin/website-admins/:id/history')
  history(@Param('id') id: string, @Query('category') category?: string) {
    return this.websiteAdminService.getAdminHistoryAndActivity(id, category);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.WEBSITE_ADMIN_MANAGE)
  @Get('admin/website-admins/:id/security')
  security(@Param('id') id: string) {
    return this.websiteAdminService.getAdminSecurityDetail(id);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.WEBSITE_ADMIN_MANAGE)
  @Post('admin/website-admins/:id/security/password-reset')
  sendPasswordReset(@CurrentUser() actor: AuthUserSummary, @Param('id') id: string) {
    return this.websiteAdminService.sendPasswordResetForAdmin(actor, id);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.WEBSITE_ADMIN_MANAGE)
  @Post('admin/website-admins/:id/security/force-password-change')
  forcePasswordChange(@CurrentUser() actor: AuthUserSummary, @Param('id') id: string) {
    return this.websiteAdminService.forcePasswordChangeForAdmin(actor, id);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.WEBSITE_ADMIN_MANAGE)
  @Post('admin/website-admins/:id/security/revoke-sessions')
  revokeSessions(@CurrentUser() actor: AuthUserSummary, @Param('id') id: string) {
    return this.websiteAdminService.revokeAdminSessions(actor, id);
  }

  @ApiBearerAuth()
  @Roles(...ADMIN_PORTAL_ROLES)
  @Post('admin/onboarding/complete')
  completeOnboarding(
    @CurrentUser() actor: AuthUserSummary,
    @Body() body: unknown,
  ) {
    return this.websiteAdminService.completeAdminOnboarding(actor, body);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.WEBSITE_ADMIN_MANAGE)
  @Delete('admin/website-admins/:id')
  remove(@CurrentUser() actor: AuthUserSummary, @Param('id') id: string) {
    return this.websiteAdminService.deleteWebsiteAdmin(actor, id);
  }
}
