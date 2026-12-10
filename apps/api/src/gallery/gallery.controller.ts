import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor, FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { LiveEventStatus, MediaKind } from '@prisma/client';
import { AuthUserSummary, PERMISSIONS } from '@babar/shared-types';
import { CurrentUser, Public, RequirePermissions } from '../common/decorators/auth.decorators';
import { GalleryService } from './gallery.service';

@ApiTags('Gallery & Live Events')
@Controller('gallery')
export class GalleryController {
  constructor(private readonly galleryService: GalleryService) {}

  @Public()
  @Get('categories')
  categories() {
    return this.galleryService.listCategories();
  }

  @Public()
  @Get('albums')
  albums() {
    return this.galleryService.listAlbums(false);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.GALLERY_MANAGE)
  @Post('admin/albums')
  createAlbum(@Body() body: any) {
    return this.galleryService.createAlbum(body);
  }

  /**
   * Public Gallery Media: strictly returns ONLY published, non-deleted media.
   */
  @Public()
  @Get('media')
  media(
    @Query('category') category?: string,
    @Query('mediaKind') mediaKind?: MediaKind,
    @Query('featured') featured?: string,
    @Query('videosOnly') videosOnly?: string,
    @Query('search') search?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.galleryService.listPublicMedia({
      category,
      mediaKind,
      featured: featured === 'true',
      videosOnly: videosOnly === 'true',
      search,
      page,
      limit,
    });
  }

  /**
   * Admin Gallery Media: returns all Draft, Unpublished, and Published media.
   */
  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.GALLERY_MANAGE)
  @Get('admin/media')
  adminMedia(
    @Query('category') category?: string,
    @Query('mediaKind') mediaKind?: MediaKind,
    @Query('statusFilter')
    statusFilter?: 'ALL' | 'PUBLISHED' | 'DRAFT' | 'UNPUBLISHED' | 'FEATURED',
    @Query('search') search?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.galleryService.listAdminMedia({
      category,
      mediaKind,
      statusFilter,
      search,
      page,
      limit,
    });
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.GALLERY_MANAGE)
  @Post('admin/media')
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: 'mediaFile', maxCount: 1 },
        { name: 'thumbnailFile', maxCount: 1 },
      ],
      { limits: { fileSize: 50 * 1024 * 1024 } },
    ),
  )
  uploadMedia(
    @CurrentUser() actor: AuthUserSummary,
    @Body() body: unknown,
    @UploadedFiles()
    files: {
      mediaFile?: Express.Multer.File[];
      thumbnailFile?: Express.Multer.File[];
    },
  ) {
    return this.galleryService.createMediaAdmin(actor, body, {
      mediaFile: files?.mediaFile?.[0],
      thumbnailFile: files?.thumbnailFile?.[0],
    });
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.GALLERY_MANAGE)
  @Patch('admin/media/:id')
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: 'mediaFile', maxCount: 1 },
        { name: 'thumbnailFile', maxCount: 1 },
      ],
      { limits: { fileSize: 50 * 1024 * 1024 } },
    ),
  )
  updateMedia(
    @CurrentUser() actor: AuthUserSummary,
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
    @UploadedFiles()
    files?: {
      mediaFile?: Express.Multer.File[];
      thumbnailFile?: Express.Multer.File[];
    },
  ) {
    return this.galleryService.updateMediaAdmin(actor, id, body, {
      mediaFile: files?.mediaFile?.[0],
      thumbnailFile: files?.thumbnailFile?.[0],
    });
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.GALLERY_MANAGE)
  @Delete('admin/media/:id')
  deleteMedia(@CurrentUser() actor: AuthUserSummary, @Param('id') id: string) {
    return this.galleryService.deleteMediaAdmin(actor, id);
  }

  @Public()
  @Get('live-events')
  liveEvents() {
    return this.galleryService.listLiveEvents(false);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.GALLERY_MANAGE)
  @Get('admin/live-events')
  adminLiveEvents() {
    return this.galleryService.listLiveEvents(true);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.GALLERY_MANAGE)
  @Post('admin/live-events')
  @UseInterceptors(FileInterceptor('thumbnailFile', { limits: { fileSize: 5 * 1024 * 1024 } }))
  createLiveEvent(
    @CurrentUser() actor: AuthUserSummary,
    @Body() body: unknown,
    @UploadedFile() thumbnailFile?: Express.Multer.File,
  ) {
    return this.galleryService.createLiveEventAdmin(actor, body, thumbnailFile);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.GALLERY_MANAGE)
  @Patch('admin/live-events/:id')
  updateLiveEvent(
    @CurrentUser() actor: AuthUserSummary,
    @Param('id') id: string,
    @Body()
    body: {
      status?: LiveEventStatus;
      isPublished?: boolean;
      titleEn?: string;
      descriptionEn?: string;
    },
  ) {
    return this.galleryService.updateLiveEventAdmin(actor, id, body);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.GALLERY_MANAGE)
  @Delete('admin/live-events/:id')
  deleteLiveEvent(@CurrentUser() actor: AuthUserSummary, @Param('id') id: string) {
    return this.galleryService.deleteLiveEventAdmin(actor, id);
  }
}
