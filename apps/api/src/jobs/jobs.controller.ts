import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UploadedFile,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor, FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JobApplicationStatus, JobListingStatus, JobType, ReportStatus } from '@prisma/client';
import { AuthUserSummary, PERMISSIONS } from '@babar/shared-types';
import { CurrentUser, Public, RequirePermissions } from '../common/decorators/auth.decorators';
import { JobsService } from './jobs.service';

@ApiTags('Jobs & Recruitment')
@Controller('jobs')
export class JobsController {
  constructor(private readonly jobsService: JobsService) {}

  @Public()
  @Get('categories')
  categories(@Query('all') all?: string) {
    return this.jobsService.listCategories(all === 'true');
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.JOBS_MANAGE)
  @Post('admin/categories')
  createCategory(@Body() body: any) {
    return this.jobsService.createCategory(body);
  }

  @ApiBearerAuth()
  @Get('candidate/me')
  myCandidateProfile(@CurrentUser('id') userId: string) {
    return this.jobsService.getOrCreateCandidateProfile(userId);
  }

  @ApiBearerAuth()
  @Put('candidate/me')
  updateCandidateProfile(@CurrentUser('id') userId: string, @Body() body: any) {
    return this.jobsService.upsertCandidateProfile(userId, body);
  }

  @ApiBearerAuth()
  @Get('resumes')
  myResumes(@CurrentUser('id') userId: string) {
    return this.jobsService.listResumes(userId);
  }

  @ApiBearerAuth()
  @Post('resumes')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  uploadResume(
    @CurrentUser('id') userId: string,
    @UploadedFile() file: Express.Multer.File,
    @Body('title') title?: string,
  ) {
    return this.jobsService.uploadResume(userId, file, title);
  }

  @ApiBearerAuth()
  @Patch('resumes/:id/default')
  setDefaultResume(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.jobsService.setDefaultResume(userId, id);
  }

  @ApiBearerAuth()
  @Patch('resumes/:id/replace')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  replaceResume(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File,
    @Body('title') title?: string,
  ) {
    return this.jobsService.replaceResume(userId, id, file, title);
  }

  @ApiBearerAuth()
  @Delete('resumes/:id')
  deleteResume(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.jobsService.deleteResume(userId, id);
  }

  @ApiBearerAuth()
  @Get('employer/me')
  myEmployer(@CurrentUser('id') userId: string) {
    return this.jobsService.getMyEmployerProfile(userId);
  }

  @ApiBearerAuth()
  @Post('employer/register')
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: 'logo', maxCount: 1 },
        { name: 'verificationDoc', maxCount: 1 },
      ],
      { limits: { fileSize: 10 * 1024 * 1024 } },
    ),
  )
  registerEmployerSelf(
    @CurrentUser('id') userId: string,
    @Body() body: any,
    @UploadedFiles()
    files: { logo?: Express.Multer.File[]; verificationDoc?: Express.Multer.File[] },
  ) {
    return this.jobsService.registerEmployerSelf(userId, body, {
      logo: files?.logo?.[0],
      verificationDoc: files?.verificationDoc?.[0],
    });
  }

  @ApiBearerAuth()
  @Get('applications/me')
  myApplications(@CurrentUser('id') userId: string) {
    return this.jobsService.myApplications(userId);
  }

  @ApiBearerAuth()
  @Get('saved')
  mySavedJobs(@CurrentUser('id') userId: string) {
    return this.jobsService.listSavedJobs(userId);
  }

  @ApiBearerAuth()
  @Post(':id/save')
  saveJob(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.jobsService.saveJob(userId, id);
  }

  @ApiBearerAuth()
  @Delete(':id/save')
  unsaveJob(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.jobsService.unsaveJob(userId, id);
  }

  @ApiBearerAuth()
  @Get('applications/:id/resume-download')
  downloadApplicationResume(@CurrentUser() actor: AuthUserSummary, @Param('id') id: string) {
    return this.jobsService.getAuthorizedApplicationResume(actor, id);
  }

  @ApiBearerAuth()
  @Patch('applications/:id/withdraw')
  withdraw(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.jobsService.withdrawApplication(userId, id);
  }

  @ApiBearerAuth()
  @Patch('applications/:id/resume')
  @UseInterceptors(
    FileInterceptor('resume', {
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  updateResume(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
    @UploadedFile() resume: Express.Multer.File,
  ) {
    return this.jobsService.updateApplicationResume(userId, id, resume);
  }

  // Admin & Authorized Recruiter Routes (before :slugOrId wildcard!)
  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.JOBS_MANAGE)
  @Get('admin/all')
  adminJobs(
    @CurrentUser() actor: AuthUserSummary,
    @Query('status') status?: JobListingStatus,
    @Query('search') search?: string,
    @Query('cityId') cityId?: string,
  ) {
    return this.jobsService.listAdminJobs(actor, { status, search, cityId });
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.JOBS_MANAGE)
  @Post('admin')
  createAdminJob(@CurrentUser() actor: AuthUserSummary, @Body() body: any) {
    return this.jobsService.createAdminOrEmployerJob(actor, body);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.JOBS_MANAGE)
  @Patch('admin/:id/moderate')
  moderateAdminJob(
    @CurrentUser() actor: AuthUserSummary,
    @Param('id') id: string,
    @Body() body: { status: JobListingStatus; moderationNote?: string },
  ) {
    return this.jobsService.updateJobAdmin(actor, id, body);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.JOBS_MANAGE)
  @Patch('admin/:id')
  updateAdminJob(
    @CurrentUser() actor: AuthUserSummary,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    return this.jobsService.updateJobAdmin(actor, id, body);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.JOBS_MANAGE)
  @Delete('admin/:id')
  deleteAdminJob(@CurrentUser() actor: AuthUserSummary, @Param('id') id: string) {
    return this.jobsService.deleteJobAdmin(actor, id);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.EMPLOYERS_MANAGE)
  @Get('admin/employers')
  adminEmployers(
    @CurrentUser() actor: AuthUserSummary,
    @Query('cityId') cityId?: string,
    @Query('status') status?: string,
  ) {
    return this.jobsService.listEmployersAdmin(actor, { cityId, status });
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.EMPLOYERS_MANAGE)
  @Post('admin/employers')
  createAdminEmployer(@Body() body: any) {
    return this.jobsService.createOrUpdateEmployerAdmin(body);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.EMPLOYERS_MANAGE)
  @Patch('admin/employers/:id/verify')
  verifyEmployer(
    @CurrentUser() actor: AuthUserSummary,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    return this.jobsService.verifyEmployerAdmin(actor, id, body);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.JOBS_APPLICATIONS_MANAGE)
  @Patch('admin/applications/:id/interviews/:interviewId')
  updateInterviewStatus(
    @CurrentUser() actor: AuthUserSummary,
    @Param('id') appId: string,
    @Param('interviewId') interviewId: string,
    @Body() body: { status: string; notes?: string },
  ) {
    return this.jobsService.updateInterviewStatusAdmin(actor, appId, interviewId, body);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.JOBS_APPLICATIONS_MANAGE)
  @Get('admin/applications')
  adminApplications(
    @CurrentUser() actor: AuthUserSummary,
    @Query('jobId') jobId?: string,
    @Query('status') status?: JobApplicationStatus,
    @Query('search') search?: string,
    @Query('cityId') cityId?: string,
  ) {
    return this.jobsService.listApplicationsAdmin(actor, { jobId, status, search, cityId });
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.JOBS_APPLICATIONS_MANAGE)
  @Patch('admin/applications/:id/status')
  updateAppStatusAdmin(
    @CurrentUser() actor: AuthUserSummary,
    @Param('id') id: string,
    @Body() body: { status: JobApplicationStatus; employerNote?: string; internalNotes?: string },
  ) {
    return this.jobsService.updateApplicationStatusAdmin(actor, id, body);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.JOBS_APPLICATIONS_MANAGE)
  @Post('admin/applications/:id/interview')
  scheduleInterview(
    @CurrentUser() actor: AuthUserSummary,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    return this.jobsService.scheduleInterviewAdmin(actor, id, body);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.JOBS_MANAGE)
  @Get('admin/reports')
  adminReports(@CurrentUser() actor: AuthUserSummary, @Query('cityId') cityId?: string) {
    return this.jobsService.getRecruitmentReportsAdmin(actor, cityId);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.JOBS_MANAGE)
  @Get('admin/reported-jobs')
  reportedJobs(@CurrentUser() actor: AuthUserSummary, @Query('cityId') cityId?: string) {
    return this.jobsService.listReportedJobsAdmin(actor, cityId);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.JOBS_MANAGE)
  @Patch('admin/reported-jobs/:id')
  resolveReportedJob(
    @CurrentUser() actor: AuthUserSummary,
    @Param('id') id: string,
    @Body() body: { status: ReportStatus; resolutionNote?: string; suspendJob?: boolean; suspendEmployer?: boolean },
  ) {
    return this.jobsService.resolveJobReportAdmin(actor, id, body);
  }

  // Public Job Routes
  @Public()
  @Get()
  listPublic(
    @Query('search') search?: string,
    @Query('city') city?: string,
    @Query('category') category?: string,
    @Query('jobType') jobType?: JobType,
    @Query('education') education?: string,
    @Query('experience') experience?: string,
    @Query('salary') salary?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.jobsService.listPublicJobs({
      search,
      city,
      category,
      jobType,
      education,
      experience,
      salary,
      page,
      limit,
    });
  }

  @Public()
  @Get(':slugOrId')
  getOne(
    @Param('slugOrId') slugOrId: string,
    @CurrentUser() actor?: AuthUserSummary,
  ) {
    return this.jobsService.getJobBySlugOrId(slugOrId, actor);
  }

  @ApiBearerAuth()
  @Post(':id/report')
  reportJob(
    @CurrentUser() actor: AuthUserSummary,
    @Param('id') id: string,
    @Body() body: { reason: string; details?: string },
  ) {
    return this.jobsService.reportJob(actor, id, body);
  }

  @ApiBearerAuth()
  @Post(':id/apply')
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: 'resume', maxCount: 1 },
        { name: 'extraDoc', maxCount: 1 },
      ],
      { limits: { fileSize: 10 * 1024 * 1024 } },
    ),
  )
  apply(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
    @Body() body: any,
    @UploadedFiles()
    files?: {
      resume?: Express.Multer.File[];
      extraDoc?: Express.Multer.File[];
    },
  ) {
    return this.jobsService.applyToJob(userId, id, body, {
      resume: files?.resume?.[0],
      extraDoc: files?.extraDoc?.[0],
    });
  }
}
