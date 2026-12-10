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
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Request, Response } from 'express';
import {
  InterestStatus,
  MatrimonialPhotoStatus,
  MatrimonialProfileFor,
  MatrimonialReportType,
  MatrimonialStatus,
  ReportStatus,
} from '@prisma/client';
import { AuthUserSummary, LocaleCode, PERMISSIONS } from '@babar/shared-types';
import { CurrentUser, RequirePermissions } from '../common/decorators/auth.decorators';
import { MatrimonialService } from './matrimonial.service';

@ApiTags('Matrimonial')
@ApiBearerAuth()
@Controller('matrimonial')
export class MatrimonialController {
  constructor(private readonly matrimonialService: MatrimonialService) {}

  @Get('me')
  myProfiles(@CurrentUser('id') userId: string) {
    return this.matrimonialService.getMyProfiles(userId);
  }

  @Post('profiles')
  create(@CurrentUser('id') userId: string, @Body() body: unknown) {
    return this.matrimonialService.createProfile(userId, body);
  }

  @Post('profiles/:id/photos')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024 } }))
  uploadPhoto(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.matrimonialService.uploadPhoto(userId, id, file);
  }

  @Post('profiles/:id/photos/:photoId/replace')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024 } }))
  replacePhoto(
    @CurrentUser() actor: AuthUserSummary,
    @Param('id') id: string,
    @Param('photoId') photoId: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.matrimonialService.replacePhoto(actor, id, photoId, file);
  }

  @Patch('profiles/:id')
  updateProfile(
    @CurrentUser() actor: AuthUserSummary,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.matrimonialService.updateMyMatrimonialProfile(actor, id, body);
  }

  @Patch('profiles/:id/photos/:photoId/primary')
  setPrimaryPhoto(
    @CurrentUser() actor: AuthUserSummary,
    @Param('id') id: string,
    @Param('photoId') photoId: string,
  ) {
    return this.matrimonialService.setPrimaryPhoto(actor, id, photoId);
  }

  @Delete('profiles/:id/photos/:photoId')
  deletePhoto(
    @CurrentUser() actor: AuthUserSummary,
    @Param('id') id: string,
    @Param('photoId') photoId: string,
  ) {
    return this.matrimonialService.deletePhoto(actor, id, photoId);
  }

  @Get('profiles')
  search(
    @CurrentUser() actor: AuthUserSummary,
    @Query('profileFor') profileFor?: MatrimonialProfileFor,
    @Query('ageMin') ageMin?: number,
    @Query('ageMax') ageMax?: number,
    @Query('education') education?: string,
    @Query('occupation') occupation?: string,
    @Query('city') city?: string,
    @Query('cityId') cityId?: string,
    @Query('district') district?: string,
    @Query('state') state?: string,
    @Query('status') status?: MatrimonialStatus | 'ALL',
    @Query('search') search?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.matrimonialService.searchProfiles(actor, {
      profileFor,
      ageMin,
      ageMax,
      education,
      occupation,
      city,
      cityId,
      district,
      state,
      status,
      search,
      page,
      limit,
    });
  }

  @Get('profiles/:id')
  detail(
    @CurrentUser() actor: AuthUserSummary,
    @Param('id') id: string,
    @Req() req: Request,
  ) {
    return this.matrimonialService.getProfileDetail(actor, id, req.ip);
  }

  @Get('profiles/:id/biodata-pdf')
  async biodataPdf(
    @CurrentUser() actor: AuthUserSummary,
    @Param('id') id: string,
    @Query('locale') locale: LocaleCode,
    @Res() res: Response,
  ) {
    const pdf = await this.matrimonialService.generateBiodataPdf(
      actor,
      id,
      locale || actor.preferredLanguage,
    );
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="biodata-${id.slice(0, 8)}.pdf"`);
    res.send(pdf);
  }

  @Post('interests')
  expressInterest(
    @CurrentUser() actor: AuthUserSummary,
    @Body() body: { fromProfileId: string; toProfileId: string; message?: string },
  ) {
    return this.matrimonialService.expressInterest(
      actor,
      body.fromProfileId,
      body.toProfileId,
      body.message,
    );
  }

  @Patch('interests/:id')
  respondInterest(
    @CurrentUser() actor: AuthUserSummary,
    @Param('id') id: string,
    @Body('status') status: InterestStatus,
  ) {
    return this.matrimonialService.respondToInterest(actor, id, status);
  }

  @Patch('profiles/:id/deactivate')
  deactivate(@CurrentUser() actor: AuthUserSummary, @Param('id') id: string) {
    return this.matrimonialService.deactivateMyProfile(actor, id);
  }

  @Delete('profiles/:id')
  deleteMyProfile(
    @CurrentUser() actor: AuthUserSummary,
    @Param('id') id: string,
    @Body() body?: { reason?: string },
  ) {
    return this.matrimonialService.deleteProfile(actor, id, false, body?.reason);
  }

  @Get('matches')
  myMatches(@CurrentUser() actor: AuthUserSummary) {
    return this.matrimonialService.listMyMatches(actor);
  }

  @Get('conversations/:conversationId/messages')
  getMessages(
    @CurrentUser() actor: AuthUserSummary,
    @Param('conversationId') conversationId: string,
  ) {
    return this.matrimonialService.getConversationMessages(actor, conversationId);
  }

  @Post('conversations/:conversationId/messages')
  sendMessage(
    @CurrentUser() actor: AuthUserSummary,
    @Param('conversationId') conversationId: string,
    @Body('body') body: string,
  ) {
    return this.matrimonialService.sendConversationMessage(actor, conversationId, body);
  }

  @Patch('conversations/:conversationId/block')
  blockConversation(
    @CurrentUser() actor: AuthUserSummary,
    @Param('conversationId') conversationId: string,
    @Body('block') block: boolean,
  ) {
    return this.matrimonialService.toggleBlockConversation(actor, conversationId, Boolean(block));
  }

  @Post('profiles/:id/report')
  report(
    @CurrentUser() actor: AuthUserSummary,
    @Param('id') id: string,
    @Body() body: { reason: string; details?: string; reportType?: MatrimonialReportType },
  ) {
    return this.matrimonialService.reportProfile(actor, id, body);
  }

  @Post('photos/:photoId/report')
  reportPhoto(
    @CurrentUser() actor: AuthUserSummary,
    @Param('photoId') photoId: string,
    @Body() body: { reason: string; details?: string },
  ) {
    return this.matrimonialService.reportPhoto(actor, photoId, body);
  }

  @RequirePermissions(PERMISSIONS.MATRIMONIAL_READ, PERMISSIONS.MATRIMONIAL_MODERATE)
  @Get('admin/profiles/:id')
  adminProfileDetail(@CurrentUser() actor: AuthUserSummary, @Param('id') id: string) {
    return this.matrimonialService.getProfileAdmin(actor, id);
  }

  @RequirePermissions(PERMISSIONS.MATRIMONIAL_MODERATE)
  @Patch('admin/profiles/:id/moderate')
  moderate(
    @CurrentUser() actor: AuthUserSummary,
    @Param('id') id: string,
    @Body() body: { status: MatrimonialStatus; moderationNote?: string },
  ) {
    return this.matrimonialService.moderateProfile(actor, id, body);
  }

  @RequirePermissions(PERMISSIONS.MATRIMONIAL_MODERATE)
  @Post('admin/profiles/:id/restore')
  restoreProfile(
    @CurrentUser() actor: AuthUserSummary,
    @Param('id') id: string,
    @Body() body?: { targetStatus?: MatrimonialStatus; moderationNote?: string },
  ) {
    return this.matrimonialService.restoreProfile(actor, id, body);
  }

  @RequirePermissions(PERMISSIONS.MATRIMONIAL_MODERATE)
  @Post('admin/profiles/:id/photos/:photoId/replace')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024 } }))
  adminReplacePhoto(
    @CurrentUser() actor: AuthUserSummary,
    @Param('id') id: string,
    @Param('photoId') photoId: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.matrimonialService.adminReplacePhoto(actor, id, photoId, file);
  }

  @RequirePermissions(PERMISSIONS.MATRIMONIAL_MODERATE)
  @Delete('admin/profiles/:id/photos/:photoId')
  adminDeleteProfilePhoto(
    @CurrentUser() actor: AuthUserSummary,
    @Param('id') id: string,
    @Param('photoId') photoId: string,
    @Body() body?: { reason?: string },
  ) {
    return this.matrimonialService.deletePhotoAdmin(actor, photoId, body?.reason, id);
  }

  @RequirePermissions(PERMISSIONS.MATRIMONIAL_MODERATE)
  @Get('admin/photos')
  adminPhotos(
    @CurrentUser() actor: AuthUserSummary,
    @Query('approved') approved?: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
    @Query('profileFor') profileFor?: MatrimonialProfileFor,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
    @Query('sort') sort?: 'newest' | 'oldest',
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    const legacyApproved = approved === 'true' ? true : approved === 'false' ? false : undefined;
    return this.matrimonialService.listPhotosAdmin(actor, {
      approved: legacyApproved,
      status,
      search,
      profileFor,
      dateFrom,
      dateTo,
      sort,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @RequirePermissions(PERMISSIONS.MATRIMONIAL_MODERATE)
  @Get('admin/photos/:photoId')
  adminPhotoDetail(@CurrentUser() actor: AuthUserSummary, @Param('photoId') photoId: string) {
    return this.matrimonialService.getPhotoDetailAdmin(actor, photoId);
  }

  @RequirePermissions(PERMISSIONS.MATRIMONIAL_READ)
  @Get('admin/interests')
  adminInterests(@CurrentUser() actor: AuthUserSummary) {
    return this.matrimonialService.listInterestsAdmin(actor);
  }

  @RequirePermissions(PERMISSIONS.MATRIMONIAL_READ)
  @Get('admin/matches')
  adminMatches(@CurrentUser() actor: AuthUserSummary) {
    return this.matrimonialService.listMatchesAdmin(actor);
  }

  @RequirePermissions(PERMISSIONS.MATRIMONIAL_MODERATE)
  @Delete('admin/profiles/:id')
  deleteAdminProfile(
    @CurrentUser() actor: AuthUserSummary,
    @Param('id') id: string,
    @Body() body?: { reason?: string },
  ) {
    return this.matrimonialService.deleteProfile(actor, id, true, body?.reason);
  }

  @RequirePermissions(PERMISSIONS.MATRIMONIAL_MODERATE)
  @Patch('admin/photos/:photoId')
  moderatePhoto(
    @CurrentUser() actor: AuthUserSummary,
    @Param('photoId') photoId: string,
    @Body() body: { isApproved?: boolean; status?: MatrimonialPhotoStatus; rejectionReason?: string },
  ) {
    return this.matrimonialService.moderatePhoto(actor, photoId, body);
  }

  @RequirePermissions(PERMISSIONS.MATRIMONIAL_MODERATE)
  @Delete('admin/photos/:photoId')
  deleteAdminPhoto(
    @CurrentUser() actor: AuthUserSummary,
    @Param('photoId') photoId: string,
    @Body() body?: { reason?: string },
  ) {
    return this.matrimonialService.deletePhotoAdmin(actor, photoId, body?.reason);
  }

  @RequirePermissions(PERMISSIONS.MATRIMONIAL_REPORTS_MANAGE)
  @Get('admin/reports')
  reports(
    @CurrentUser() actor: AuthUserSummary,
    @Query('reportType') reportType?: MatrimonialReportType,
  ) {
    return this.matrimonialService.listReports(actor, reportType);
  }

  @RequirePermissions(PERMISSIONS.MATRIMONIAL_REPORTS_MANAGE)
  @Patch('admin/reports/:id')
  resolveReport(
    @CurrentUser() actor: AuthUserSummary,
    @Param('id') id: string,
    @Body() body: { status: ReportStatus; resolutionNote?: string; removeReportedPhoto?: boolean },
  ) {
    return this.matrimonialService.resolveReport(
      actor,
      id,
      body.status,
      body.resolutionNote,
      body.removeReportedPhoto,
    );
  }
}
