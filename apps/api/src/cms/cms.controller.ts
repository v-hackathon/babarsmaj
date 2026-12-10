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
  Put,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { ContentStatus, LocaleCode } from '@prisma/client';
import {
  AuthUserSummary,
  CmsFooterConfig,
  CmsHomepageConfig,
  CmsNavigationConfig,
  CmsSeoConfig,
  CmsWorkflowConfig,
  PERMISSIONS,
  RoleCode,
} from '@babar/shared-types';
import { CurrentUser, Public, RequireAnyPermission, RequirePermissions } from '../common/decorators/auth.decorators';
import { CmsService } from './cms.service';

@ApiTags('CMS & Public Content')
@Controller('cms')
export class CmsController {
  constructor(private readonly cmsService: CmsService) {}

  @Public()
  @Header('Cache-Control', 'public, max-age=30, stale-while-revalidate=60')
  @Get('homepage')
  homepage(@Query('locale') locale: LocaleCode = LocaleCode.en) {
    return this.cmsService.getHomepagePayload(locale);
  }

  @Public()
  @SkipThrottle()
  @Header('Cache-Control', 'public, max-age=60, stale-while-revalidate=120')
  @Get('site-config')
  siteConfig() {
    return this.cmsService.getSiteConfigPublic();
  }

  @Public()
  @Header('Cache-Control', 'public, max-age=30, stale-while-revalidate=60')
  @Get('pages/:slug')
  getPage(@Param('slug') slug: string, @Query('locale') locale: LocaleCode = LocaleCode.en) {
    return this.cmsService.getPageBySlug(slug, locale);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CMS_MANAGE)
  @Post('pages')
  upsertPage(@CurrentUser() actor: AuthUserSummary, @Body() body: any) {
    return this.cmsService.upsertPageTranslation(body, actor);
  }

  @Public()
  @Get('announcements')
  announcements(
    @CurrentUser() actor?: AuthUserSummary,
    @Query('all') all?: string,
    @Query('cityId') cityId?: string,
    @Query('category') category?: string,
    @Query('search') search?: string,
  ) {
    const canViewAll =
      all === 'true' &&
      !!actor &&
      (actor.roles.includes(RoleCode.SUPER_ADMIN) ||
        actor.permissions.includes(PERMISSIONS.CMS_MANAGE) ||
        actor.permissions.includes(PERMISSIONS.ANNOUNCEMENTS_MANAGE));
    return this.cmsService.listAnnouncements(canViewAll, cityId, category, search);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.ANNOUNCEMENTS_MANAGE)
  @Post('announcements')
  createAnnouncement(@CurrentUser() actor: AuthUserSummary, @Body() body: any) {
    return this.cmsService.createAnnouncement(body, actor);
  }

  // ===========================================================================
  // ADMIN COMPLETE CMS ENDPOINTS
  // ===========================================================================

  @ApiBearerAuth()
  @RequireAnyPermission(PERMISSIONS.CMS_MANAGE, PERMISSIONS.ANNOUNCEMENTS_MANAGE)
  @Get('admin/dashboard')
  adminDashboard(@CurrentUser() actor: AuthUserSummary) {
    return this.cmsService.getAdminCmsDashboard(actor);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CMS_MANAGE)
  @Get('admin/pages')
  listAdminPages(
    @CurrentUser() actor: AuthUserSummary,
    @Query('status') status?: string,
    @Query('pageType') pageType?: string,
    @Query('cityId') cityId?: string,
    @Query('search') search?: string,
  ) {
    return this.cmsService.listAdminPages(actor, { status, pageType, cityId, search });
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CMS_MANAGE)
  @Get('admin/pages/:id')
  getAdminPageDetail(@CurrentUser() actor: AuthUserSummary, @Param('id') id: string) {
    return this.cmsService.getAdminPageDetail(actor, id);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CMS_MANAGE)
  @Post('admin/pages')
  upsertAdminPage(@CurrentUser() actor: AuthUserSummary, @Body() body: any) {
    return this.cmsService.upsertPageAdmin(actor, body);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CMS_MANAGE)
  @Patch('admin/pages/reorder')
  reorderPages(@CurrentUser() actor: AuthUserSummary, @Body() body: { orderedIds: string[] }) {
    return this.cmsService.reorderPages(actor, body.orderedIds || []);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CMS_MANAGE)
  @Patch('admin/pages/:id')
  updateAdminPage(
    @CurrentUser() actor: AuthUserSummary,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    return this.cmsService.upsertPageAdmin(actor, { ...body, id });
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CMS_MANAGE)
  @Patch('admin/pages/:id/status')
  updatePageStatus(
    @CurrentUser() actor: AuthUserSummary,
    @Param('id') id: string,
    @Body() body: { status: ContentStatus; changeNote?: string },
  ) {
    return this.cmsService.updatePageStatus(actor, id, body);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CMS_MANAGE)
  @Delete('admin/pages/:id')
  deleteAdminPage(@CurrentUser() actor: AuthUserSummary, @Param('id') id: string) {
    return this.cmsService.deletePage(actor, id);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.ANNOUNCEMENTS_MANAGE)
  @Get('admin/announcements')
  listAdminAnnouncements(
    @CurrentUser() actor: AuthUserSummary,
    @Query('cityId') cityId?: string,
    @Query('category') category?: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
  ) {
    return this.cmsService.listAdminAnnouncements(actor, { cityId, category, status, search });
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.ANNOUNCEMENTS_MANAGE)
  @Get('admin/announcements/:id')
  getAdminAnnouncementDetail(@CurrentUser() actor: AuthUserSummary, @Param('id') id: string) {
    return this.cmsService.getAdminAnnouncementDetail(actor, id);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.ANNOUNCEMENTS_MANAGE)
  @Post('admin/announcements')
  createAdminAnnouncement(@CurrentUser() actor: AuthUserSummary, @Body() body: any) {
    return this.cmsService.createAnnouncement(body, actor);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.ANNOUNCEMENTS_MANAGE)
  @Patch('admin/announcements/:id')
  updateAdminAnnouncement(
    @CurrentUser() actor: AuthUserSummary,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    return this.cmsService.updateAnnouncement(actor, id, body);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.ANNOUNCEMENTS_MANAGE)
  @Delete('admin/announcements/:id')
  deleteAdminAnnouncement(@CurrentUser() actor: AuthUserSummary, @Param('id') id: string) {
    return this.cmsService.deleteAnnouncement(actor, id);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CMS_MANAGE)
  @Get('admin/homepage')
  getAdminHomepage(@CurrentUser() actor: AuthUserSummary) {
    return this.cmsService.getAdminHomepage(actor);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CMS_MANAGE)
  @Put('admin/homepage')
  saveHomepageConfig(
    @CurrentUser() actor: AuthUserSummary,
    @Body() body: Partial<CmsHomepageConfig>,
  ) {
    return this.cmsService.saveHomepageConfig(actor, body);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CMS_MANAGE)
  @Post('admin/banners')
  upsertBanner(@CurrentUser() actor: AuthUserSummary, @Body() body: any) {
    return this.cmsService.upsertBanner(actor, body);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CMS_MANAGE)
  @Delete('admin/banners/:id')
  deleteBanner(@CurrentUser() actor: AuthUserSummary, @Param('id') id: string) {
    return this.cmsService.deleteBanner(actor, id);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CMS_MANAGE)
  @Get('admin/footer')
  getFooterConfig() {
    return this.cmsService.getFooterConfig();
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CMS_MANAGE)
  @Put('admin/footer')
  saveFooterConfig(
    @CurrentUser() actor: AuthUserSummary,
    @Body() body: Partial<CmsFooterConfig>,
  ) {
    return this.cmsService.saveFooterConfig(actor, body);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CMS_MANAGE)
  @Get('admin/navigation')
  getNavigationConfig() {
    return this.cmsService.getNavigationConfig();
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CMS_MANAGE)
  @Put('admin/navigation')
  saveNavigationConfig(
    @CurrentUser() actor: AuthUserSummary,
    @Body() body: Partial<CmsNavigationConfig>,
  ) {
    return this.cmsService.saveNavigationConfig(actor, body);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CMS_MANAGE)
  @Get('admin/seo')
  getSeoConfig() {
    return this.cmsService.getSeoConfig();
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CMS_MANAGE)
  @Put('admin/seo')
  saveSeoConfig(@CurrentUser() actor: AuthUserSummary, @Body() body: Partial<CmsSeoConfig>) {
    return this.cmsService.saveSeoConfig(actor, body);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CMS_MANAGE)
  @Get('admin/workflow')
  getWorkflowConfig() {
    return this.cmsService.getWorkflowConfig();
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CMS_MANAGE)
  @Put('admin/workflow')
  saveWorkflowConfig(
    @CurrentUser() actor: AuthUserSummary,
    @Body() body: Partial<CmsWorkflowConfig>,
  ) {
    return this.cmsService.saveWorkflowConfig(actor, body);
  }

  @ApiBearerAuth()
  @RequireAnyPermission(PERMISSIONS.CMS_MANAGE, PERMISSIONS.GALLERY_MANAGE)
  @Get('admin/media')
  listAdminMediaAssets(
    @CurrentUser() actor: AuthUserSummary,
    @Query('assetScope') assetScope?: string,
    @Query('mediaKind') mediaKind?: string,
    @Query('cityId') cityId?: string,
    @Query('search') search?: string,
  ) {
    return this.cmsService.listAdminMediaAssets(actor, {
      assetScope,
      mediaKind,
      cityId,
      search,
    });
  }

  @ApiBearerAuth()
  @RequireAnyPermission(PERMISSIONS.CMS_MANAGE, PERMISSIONS.GALLERY_MANAGE, PERMISSIONS.ANNOUNCEMENTS_MANAGE)
  @Post('admin/upload')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 50 * 1024 * 1024 },
    }),
  )
  uploadCmsAsset(
    @CurrentUser() actor: AuthUserSummary,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body()
    body: {
      titleEn?: string;
      descriptionEn?: string;
      assetScope?: string;
      mediaKind?: string;
      cityId?: string;
      externalUrl?: string;
    },
  ) {
    if (!file) {
      throw new BadRequestException('Please choose a valid file to upload.');
    }
    return this.cmsService.uploadCmsAsset(actor, file, body);
  }

  @ApiBearerAuth()
  @RequireAnyPermission(PERMISSIONS.CMS_MANAGE, PERMISSIONS.GALLERY_MANAGE)
  @Delete('admin/media/:id')
  deleteCmsAsset(@CurrentUser() actor: AuthUserSummary, @Param('id') id: string) {
    return this.cmsService.deleteCmsAsset(actor, id);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CMS_MANAGE)
  @Get('admin/revisions')
  listRevisions(
    @Query('entityType') entityType?: string,
    @Query('entityId') entityId?: string,
  ) {
    return this.cmsService.listRevisions(entityType, entityId);
  }

  @Public()
  @Get('leadership')
  leadership(@CurrentUser() actor?: AuthUserSummary, @Query('all') all?: string) {
    const canViewAll =
      all === 'true' &&
      !!actor &&
      (actor.roles.includes(RoleCode.SUPER_ADMIN) || actor.permissions.includes(PERMISSIONS.CMS_MANAGE));
    return this.cmsService.listLeadership(canViewAll);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CMS_MANAGE)
  @Post('leadership')
  upsertLeadership(@Body() body: any) {
    return this.cmsService.upsertLeadership(body);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CMS_MANAGE)
  @Delete('leadership/:id')
  deleteLeadership(@Param('id') id: string) {
    return this.cmsService.deleteLeadership(id);
  }

  @ApiBearerAuth()
  @RequireAnyPermission(
    PERMISSIONS.CMS_MANAGE,
    PERMISSIONS.ANNOUNCEMENTS_MANAGE,
    PERMISSIONS.PLATFORM_MANAGE,
  )
  @Get('admin/contact-inquiries')
  listContactInquiries(
    @Query('status') status?: string,
    @Query('search') search?: string,
  ) {
    return this.cmsService.listContactInquiriesAdmin({ status, search });
  }

  @ApiBearerAuth()
  @RequireAnyPermission(
    PERMISSIONS.CMS_MANAGE,
    PERMISSIONS.ANNOUNCEMENTS_MANAGE,
    PERMISSIONS.PLATFORM_MANAGE,
  )
  @Patch('admin/contact-inquiries/:id')
  updateContactInquiry(
    @CurrentUser() actor: AuthUserSummary,
    @Param('id') id: string,
    @Body() body: { status: string; adminNote?: string },
  ) {
    return this.cmsService.updateContactInquiryAdmin(actor, id, body);
  }

  @Public()
  @Get('gallery')
  gallery(@CurrentUser() actor?: AuthUserSummary, @Query('all') all?: string) {
    const canViewAll =
      all === 'true' &&
      !!actor &&
      (actor.roles.includes(RoleCode.SUPER_ADMIN) ||
        actor.permissions.includes(PERMISSIONS.CMS_MANAGE) ||
        actor.permissions.includes(PERMISSIONS.GALLERY_MANAGE));
    return this.cmsService.listGallery(canViewAll);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CMS_MANAGE)
  @Post('gallery')
  createGalleryItem(@Body() body: any) {
    return this.cmsService.createGalleryItem(body);
  }

  @Public()
  @Post('contact')
  submitContact(@Body() body: unknown) {
    return this.cmsService.submitContactInquiry(body);
  }
}
