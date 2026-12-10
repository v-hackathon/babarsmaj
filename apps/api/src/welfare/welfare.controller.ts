import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { BloodGroup, VerificationStatus, WelfareCategory, WelfareStatus } from '@prisma/client';
import { AuthUserSummary, PERMISSIONS } from '@babar/shared-types';
import { CurrentUser, Public, RequirePermissions } from '../common/decorators/auth.decorators';
import { WelfareService } from './welfare.service';

@ApiTags('Welfare, Volunteers & Blood Donors')
@Controller()
export class WelfareController {
  constructor(private readonly welfareService: WelfareService) {}

  @ApiBearerAuth()
  @Post('welfare/applications')
  submitWelfare(@CurrentUser('id') userId: string, @Body() body: unknown) {
    return this.welfareService.submitAssistanceRequest(userId, body);
  }

  @ApiBearerAuth()
  @Post('welfare/applications/:id/documents')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024 } }))
  uploadWelfareDoc(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.welfareService.uploadAssistanceDocument(userId, id, file);
  }

  @ApiBearerAuth()
  @Get('welfare/applications/me')
  myWelfare(@CurrentUser('id') userId: string) {
    return this.welfareService.myAssistanceRequests(userId);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.WELFARE_READ)
  @Get('welfare/admin/applications')
  adminWelfare(
    @CurrentUser() actor: AuthUserSummary,
    @Query('status') status?: WelfareStatus,
    @Query('category') category?: WelfareCategory,
    @Query('cityId') cityId?: string,
  ) {
    return this.welfareService.listAssistanceAdmin(actor, status, category, cityId);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.WELFARE_REVIEW)
  @Patch('welfare/admin/applications/:id/transition')
  transitionWelfare(
    @CurrentUser() actor: AuthUserSummary,
    @Param('id') id: string,
    @Body() body: { toStatus: WelfareStatus; notes?: string; approvedAmount?: number },
  ) {
    return this.welfareService.transitionAssistanceStatus(actor, id, body);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.WELFARE_APPROVE)
  @Post('welfare/admin/applications/:id/disbursement')
  disburse(
    @CurrentUser() actor: AuthUserSummary,
    @Param('id') id: string,
    @Body() body: { amount: number; referenceCode: string; notes?: string },
  ) {
    return this.welfareService.recordDisbursement(actor, id, body);
  }

  // Volunteers
  @ApiBearerAuth()
  @Post('volunteers/register')
  registerVolunteer(@CurrentUser('id') userId: string, @Body() body: any) {
    return this.welfareService.registerVolunteer(userId, body);
  }

  @ApiBearerAuth()
  @Post('volunteers/activities')
  logActivity(@CurrentUser('id') userId: string, @Body() body: any) {
    return this.welfareService.logVolunteerActivity(userId, body);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.VOLUNTEERS_MANAGE)
  @Get('volunteers/admin')
  adminVolunteers(@CurrentUser() actor: AuthUserSummary) {
    return this.welfareService.listVolunteersAdmin(actor);
  }

  // Blood Donors
  @Public()
  @Get('blood-donors/summary')
  publicDonorSummary(
    @Query('bloodGroup') bloodGroup?: BloodGroup,
    @Query('city') city?: string,
  ) {
    return this.welfareService.searchBloodDonorsPublicSummary({ bloodGroup, city });
  }

  @ApiBearerAuth()
  @Post('blood-donors/register')
  registerDonor(@CurrentUser('id') userId: string, @Body() body: unknown) {
    return this.welfareService.registerBloodDonor(userId, body);
  }

  @ApiBearerAuth()
  @Get('blood-donors/search')
  searchDonors(
    @CurrentUser() actor: AuthUserSummary,
    @Query('bloodGroup') bloodGroup?: BloodGroup,
    @Query('city') city?: string,
  ) {
    return this.welfareService.searchBloodDonorsAuthorized(actor, { bloodGroup, city });
  }

  @ApiBearerAuth()
  @Post('blood-donors/emergency-request')
  emergencyRequest(@CurrentUser('id') userId: string, @Body() body: unknown) {
    return this.welfareService.submitEmergencyBloodRequest(userId, body);
  }

  @ApiBearerAuth()
  @Get('blood-donors/me')
  myBloodPortal(@CurrentUser('id') userId: string) {
    return this.welfareService.myBloodRequestsAndAlerts(userId);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.BLOOD_DONORS_MANAGE)
  @Get('blood-donors/admin')
  adminBloodDonors(
    @CurrentUser() actor: AuthUserSummary,
    @Query('verifiedStatus') verifiedStatus?: VerificationStatus,
  ) {
    return this.welfareService.listBloodDonorsAdmin(actor, verifiedStatus);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.BLOOD_DONORS_MANAGE)
  @Patch('blood-donors/admin/:id/verify')
  verifyDonor(
    @CurrentUser() actor: AuthUserSummary,
    @Param('id') id: string,
    @Body('verifiedStatus') verifiedStatus: VerificationStatus,
  ) {
    return this.welfareService.verifyBloodDonor(actor, id, verifiedStatus);
  }
}
