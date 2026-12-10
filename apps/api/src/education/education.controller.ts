import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import {
  ScholarshipStatus,
} from '@prisma/client';
import { AuthUserSummary, PERMISSIONS } from '@babar/shared-types';
import {
  CurrentUser,
  Public,
  RequireAnyPermission,
  RequirePermissions,
} from '../common/decorators/auth.decorators';
import { EducationService } from './education.service';

@ApiTags('Education & Careers')
@Controller()
export class EducationController {
  constructor(private readonly educationService: EducationService) {}

  @ApiBearerAuth()
  @Get('students/me')
  myStudent(@CurrentUser('id') userId: string) {
    return this.educationService.getMyStudentProfile(userId);
  }

  @ApiBearerAuth()
  @Post('students/me')
  upsertStudent(@CurrentUser('id') userId: string, @Body() body: any) {
    return this.educationService.upsertStudentProfile(userId, body);
  }

  @ApiBearerAuth()
  @Post('students/me/records')
  addRecord(@CurrentUser('id') userId: string, @Body() body: any) {
    return this.educationService.addAcademicRecord(userId, body);
  }

  @Public()
  @Get('scholarships')
  listScholarships(
    @CurrentUser() actor: AuthUserSummary | undefined,
    @Query('all') all?: string,
  ) {
    return this.educationService.listScholarships(all === 'true', actor);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.SCHOLARSHIPS_MANAGE)
  @Post('scholarships')
  createScholarship(@Body() body: any) {
    return this.educationService.createScholarship(body);
  }

  @ApiBearerAuth()
  @Post('scholarships/apply')
  applyScholarship(@CurrentUser('id') userId: string, @Body() body: any) {
    return this.educationService.applyScholarship(userId, body);
  }

  @ApiBearerAuth()
  @Post('scholarships/applications/:id/documents')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FilesInterceptor('files', 4, {
      limits: { fileSize: 10 * 1024 * 1024 },
    }),
  )
  uploadScholarshipDocuments(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
    @UploadedFiles() files: Express.Multer.File[],
  ) {
    return this.educationService.uploadScholarshipDocuments(userId, id, files || []);
  }

  @ApiBearerAuth()
  @Get('scholarships/applications/me')
  myApplications(@CurrentUser('id') userId: string) {
    return this.educationService.myScholarshipApplications(userId);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.SCHOLARSHIPS_MANAGE)
  @Get('scholarships/admin/applications')
  adminApplications(
    @CurrentUser() actor: AuthUserSummary,
    @Query('status') status?: ScholarshipStatus,
    @Query('cityId') cityId?: string,
  ) {
    return this.educationService.listScholarshipApplicationsAdmin(actor, status, cityId);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.SCHOLARSHIPS_MANAGE)
  @Patch('scholarships/admin/applications/:id')
  reviewApplication(
    @CurrentUser() actor: AuthUserSummary,
    @Param('id') id: string,
    @Body() body: { status: ScholarshipStatus; reviewerNote?: string; approvedAmount?: number },
  ) {
    return this.educationService.reviewScholarshipApplication(actor, id, body);
  }

  @Public()
  @Get('careers/mentorships')
  mentorships() {
    return this.educationService.listMentorships();
  }

  @ApiBearerAuth()
  @Post('careers/mentorships')
  createMentorship(@CurrentUser('id') userId: string, @Body() body: any) {
    return this.educationService.createMentorship(userId, body);
  }

  @ApiBearerAuth()
  @Post('careers/mentorships/request')
  requestMentorship(@CurrentUser('id') userId: string, @Body() body: any) {
    return this.educationService.requestMentorship(userId, body);
  }

  @ApiBearerAuth()
  @RequireAnyPermission(
    PERMISSIONS.SCHOLARSHIPS_MANAGE,
    PERMISSIONS.CAREERS_MANAGE,
    PERMISSIONS.JOBS_MANAGE,
  )
  @Get('careers/admin/mentorships')
  listAdminMentorships(
    @CurrentUser() actor: AuthUserSummary,
    @Query('status') status?: string,
  ) {
    return this.educationService.listAdminMentorships(actor, status);
  }

  @ApiBearerAuth()
  @RequireAnyPermission(
    PERMISSIONS.SCHOLARSHIPS_MANAGE,
    PERMISSIONS.CAREERS_MANAGE,
    PERMISSIONS.JOBS_MANAGE,
  )
  @Patch('careers/admin/mentorships/:id')
  moderateMentorship(
    @CurrentUser() actor: AuthUserSummary,
    @Param('id') id: string,
    @Body() body: { status: string; notes?: string },
  ) {
    return this.educationService.moderateMentorship(actor, id, body);
  }

  @ApiBearerAuth()
  @Post('careers/employer')
  registerEmployer(@CurrentUser('id') userId: string, @Body() body: any) {
    return this.educationService.registerEmployer(userId, body);
  }

  @ApiBearerAuth()
  @Get('careers/employer/dashboard')
  employerDashboard(@CurrentUser('id') userId: string) {
    return this.educationService.myEmployerDashboard(userId);
  }
}
