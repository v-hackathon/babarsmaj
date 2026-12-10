import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CommunityPostCategory, CommunityPostStatus, ReportStatus } from '@prisma/client';
import { AuthUserSummary, PERMISSIONS } from '@babar/shared-types';
import { CurrentUser, Public, RequirePermissions } from '../common/decorators/auth.decorators';
import { CommunityShareService } from './community-share.service';

@ApiTags('Community Share')
@Controller('community-share')
export class CommunityShareController {
  constructor(private readonly communityShareService: CommunityShareService) {}

  @Public()
  @Get('posts')
  listPosts(
    @CurrentUser() actor: AuthUserSummary | undefined,
    @Query('category') category?: CommunityPostCategory,
    @Query('search') search?: string,
    @Query('featured') featured?: string,
    @Query('status') status?: CommunityPostStatus,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.communityShareService.listPosts(actor, {
      category,
      search,
      featured: featured === 'true',
      status,
      page,
      limit,
    });
  }

  @ApiBearerAuth()
  @Post('posts')
  @UseInterceptors(FilesInterceptor('media', 4, { limits: { fileSize: 50 * 1024 * 1024 } }))
  createPost(
    @CurrentUser() actor: AuthUserSummary,
    @Body() body: unknown,
    @UploadedFiles() files?: Express.Multer.File[],
  ) {
    return this.communityShareService.createPost(actor, body, files || []);
  }

  @ApiBearerAuth()
  @Patch('posts/:id')
  updatePost(
    @CurrentUser() actor: AuthUserSummary,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.communityShareService.updateOwnPost(actor, id, body);
  }

  @ApiBearerAuth()
  @Delete('posts/:id')
  deletePost(@CurrentUser() actor: AuthUserSummary, @Param('id') id: string) {
    return this.communityShareService.deletePost(actor, id);
  }

  @ApiBearerAuth()
  @Post('posts/:id/like')
  toggleLike(@CurrentUser() actor: AuthUserSummary, @Param('id') id: string) {
    return this.communityShareService.toggleLike(actor, id);
  }

  @ApiBearerAuth()
  @Post('posts/:id/comments')
  addComment(
    @CurrentUser() actor: AuthUserSummary,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.communityShareService.addComment(actor, id, body);
  }

  @ApiBearerAuth()
  @Post('posts/:id/report')
  reportPost(
    @CurrentUser() actor: AuthUserSummary,
    @Param('id') id: string,
    @Body() body: { reason: string; details?: string },
  ) {
    return this.communityShareService.reportPost(actor, id, body);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.COMMUNITY_SHARE_MODERATE)
  @Patch('admin/posts/:id')
  moderate(
    @CurrentUser() actor: AuthUserSummary,
    @Param('id') id: string,
    @Body() body: { status?: CommunityPostStatus; isFeatured?: boolean; moderationNote?: string },
  ) {
    return this.communityShareService.moderatePost(actor, id, body);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.COMMUNITY_SHARE_MODERATE)
  @Get('admin/reports')
  reports() {
    return this.communityShareService.listReportsAdmin();
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.COMMUNITY_SHARE_MODERATE)
  @Patch('admin/reports/:id')
  resolveReport(
    @Param('id') id: string,
    @Body() body: { status: ReportStatus; resolutionNote?: string },
  ) {
    return this.communityShareService.resolveReportAdmin(id, body.status, body.resolutionNote);
  }
}
