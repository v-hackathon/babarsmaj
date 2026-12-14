import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { VerificationStatus } from '@prisma/client';
import { AuthUserSummary, LocaleCode, PERMISSIONS } from '@babar/shared-types';
import {
  CurrentUser,
  Public,
  RequirePermissions,
} from '../common/decorators/auth.decorators';
import { MembersService } from './members.service';

@ApiTags('Members')
@Controller('members')
export class MembersController {
  constructor(private readonly membersService: MembersService) {}

  @ApiBearerAuth()
  @Get('me')
  getMe(@CurrentUser('id') userId: string) {
    return this.membersService.getMyProfile(userId);
  }

  @ApiBearerAuth()
  @Get('me/onboarding')
  getMyOnboarding(@CurrentUser('id') userId: string) {
    return this.membersService.getOnboardingState(userId);
  }

  @ApiBearerAuth()
  @Patch('me/onboarding')
  updateMyOnboarding(@CurrentUser('id') userId: string, @Body() body: unknown) {
    return this.membersService.updateOnboardingStep(userId, body);
  }

  @ApiBearerAuth()
  @Post('me/onboarding/complete')
  completeMyOnboarding(@CurrentUser('id') userId: string, @Body() body: unknown) {
    return this.membersService.completeOnboarding(userId, body);
  }

  @ApiBearerAuth()
  @Get('me/dashboard')
  getMyDashboard(@CurrentUser('id') userId: string) {
    return this.membersService.getMyDashboardSummary(userId);
  }

  @ApiBearerAuth()
  @Patch('me')
  updateMe(@CurrentUser('id') userId: string, @Body() body: unknown) {
    return this.membersService.updateMyProfile(userId, body);
  }

  @ApiBearerAuth()
  @Post('me/photo')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  uploadPhoto(
    @CurrentUser('id') userId: string,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    if (!file) {
      throw new BadRequestException('Please choose a valid JPEG, PNG, or WebP photograph.');
    }
    return this.membersService.uploadProfilePhoto(userId, file);
  }

  @ApiBearerAuth()
  @Post('me/documents')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 10 * 1024 * 1024 },
    }),
  )
  uploadDocument(
    @CurrentUser('id') userId: string,
    @Body('documentType') documentType: string,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    if (!file) {
      throw new BadRequestException('Please upload a valid PDF or image document.');
    }
    return this.membersService.uploadMemberDocument(userId, documentType, file);
  }

  @ApiBearerAuth()
  @Get('me/id-card')
  async downloadIdCard(
    @CurrentUser() user: AuthUserSummary,
    @Query('locale') locale: LocaleCode,
    @Res() res: Response,
  ) {
    const pdf = await this.membersService.generateMemberIdCardPdf(
      user.id,
      locale || user.preferredLanguage,
    );
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="babar-member-id-card.pdf"');
    res.send(pdf);
  }

  @Public()
  @Get('directory')
  directory(
    @CurrentUser() user: AuthUserSummary | undefined,
    @Query('search') search?: string,
    @Query('city') city?: string,
    @Query('cityId') cityId?: string,
    @Query('village') village?: string,
    @Query('occupation') occupation?: string,
    @Query('status') status?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.membersService.searchDirectory(user, {
      search,
      city,
      cityId,
      village,
      occupation,
      status,
      page,
      limit,
    });
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.MEMBERS_READ)
  @Get('admin/directory')
  adminCentralDirectory(
    @CurrentUser() actor: AuthUserSummary,
    @Query('category') category?: string,
    @Query('cityId') cityId?: string,
    @Query('city') city?: string,
    @Query('departmentCode') departmentCode?: string,
    @Query('designation') designation?: string,
    @Query('accountStatus') accountStatus?: string,
    @Query('search') search?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.membersService.getCentralAdminDirectory(actor, {
      category,
      cityId,
      city,
      departmentCode,
      designation,
      accountStatus,
      search,
      page,
      limit,
    });
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.MEMBERS_READ)
  @Get('admin/profile/:id')
  adminFullProfile(@CurrentUser() actor: AuthUserSummary, @Param('id') id: string) {
    return this.membersService.getCentralFullMemberProfile(actor, id);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.MEMBERS_WRITE)
  @Patch('admin/profile/:id')
  updateCentralProfile(
    @CurrentUser() actor: AuthUserSummary,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    return this.membersService.updateCentralMemberProfile(actor, id, body);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.MEMBERS_WRITE)
  @Post('admin/profile/:id/photo')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  uploadCentralPhoto(
    @CurrentUser() actor: AuthUserSummary,
    @Param('id') id: string,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    if (!file) {
      throw new BadRequestException('Please choose a valid JPEG, PNG, or WebP photograph.');
    }
    return this.membersService.uploadCentralMemberPhoto(actor, id, file);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.MEMBERS_READ)
  @Get(':id')
  getOne(@CurrentUser() actor: AuthUserSummary, @Param('id') id: string) {
    return this.membersService.getMemberDetailForAdmin(actor, id);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.MEMBERS_VERIFY)
  @Patch(':id/status')
  updateStatus(
    @CurrentUser() actor: AuthUserSummary,
    @Param('id') id: string,
    @Body() body: { status: VerificationStatus; remarks?: string; adminNotes?: string },
  ) {
    return this.membersService.verifyOrUpdateStatus(actor, id, body);
  }
}
