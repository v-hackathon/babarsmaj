import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { LiveEventStatus, MediaKind, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.module';
import { StorageService } from '../storage/storage.module';
import { AuthUserSummary } from '@babar/shared-types';
import {
  extractYouTubeVideoId,
  galleryMediaSchema,
  liveEventSchema,
} from '@babar/validation';

@Injectable()
export class GalleryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly storageService: StorageService,
  ) {}

  async listCategories() {
    return this.prisma.mediaCategory.findMany({ orderBy: { sortOrder: 'asc' } });
  }

  async listAlbums(includeUnpublished = false) {
    return this.prisma.galleryAlbum.findMany({
      where: includeUnpublished ? {} : { isPublished: true },
      include: {
        category: true,
        _count: { select: { mediaItems: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createAlbum(body: {
    slug: string;
    categorySlug: string;
    titleEn: string;
    titleGu?: string;
    titleHi?: string;
    descriptionEn?: string;
    descriptionGu?: string;
    descriptionHi?: string;
    eventDate?: string;
  }) {
    const category = await this.prisma.mediaCategory.findUnique({
      where: { slug: body.categorySlug },
    });
    if (!category) throw new BadRequestException('Invalid media category.');
    return this.prisma.galleryAlbum.create({
      data: {
        slug: body.slug,
        categoryId: category.id,
        titleEn: body.titleEn,
        titleGu: body.titleGu,
        titleHi: body.titleHi,
        descriptionEn: body.descriptionEn,
        descriptionGu: body.descriptionGu,
        descriptionHi: body.descriptionHi,
        eventDate: body.eventDate ? new Date(body.eventDate) : null,
      },
    });
  }

  private async formatMedia(m: any) {
    const mediaUrl = m.storageKey
      ? await this.storageService.getSignedDownloadUrl(m.storageKey, 600)
      : m.externalUrl;
    const thumbnailUrl = m.thumbnailKey
      ? await this.storageService.getSignedDownloadUrl(m.thumbnailKey, 600)
      : m.youtubeId
        ? `https://i.ytimg.com/vi/${m.youtubeId}/hqdefault.jpg`
        : m.mediaKind === MediaKind.IMAGE
          ? mediaUrl
          : null;

    const publicationStatus: 'PUBLISHED' | 'DRAFT' | 'UNPUBLISHED' = m.isPublished
      ? 'PUBLISHED'
      : m.publishedAt
        ? 'UNPUBLISHED'
        : 'DRAFT';

    return {
      ...m,
      publicationStatus,
      mediaUrl,
      thumbnailUrl,
      watchUrl: m.youtubeId
        ? `https://www.youtube.com/watch?v=${m.youtubeId}`
        : mediaUrl,
      embedUrl: m.youtubeId
        ? `https://www.youtube-nocookie.com/embed/${m.youtubeId}?rel=0`
        : null,
    };
  }

  private buildMediaWhere(params: {
    category?: string;
    mediaKind?: MediaKind;
    featured?: boolean;
    videosOnly?: boolean;
    search?: string;
    statusFilter?: 'ALL' | 'PUBLISHED' | 'DRAFT' | 'UNPUBLISHED' | 'FEATURED';
    isPublicOnly: boolean;
  }): Prisma.GalleryMediaWhereInput {
    const where: Prisma.GalleryMediaWhereInput = {
      deletedAt: null,
    };

    if (params.isPublicOnly) {
      where.isPublished = true;
    } else if (params.statusFilter === 'PUBLISHED') {
      where.isPublished = true;
    } else if (params.statusFilter === 'DRAFT') {
      where.isPublished = false;
      where.publishedAt = null;
    } else if (params.statusFilter === 'UNPUBLISHED') {
      where.isPublished = false;
      where.publishedAt = { not: null };
    } else if (params.statusFilter === 'FEATURED') {
      where.isFeatured = true;
    }

    if (params.featured) where.isFeatured = true;
    if (params.mediaKind) where.mediaKind = params.mediaKind;

    const andConditions: Prisma.GalleryMediaWhereInput[] = [];

    if (params.videosOnly || params.category === 'videos') {
      andConditions.push({
        OR: [
          {
            mediaKind: {
              in: [MediaKind.VIDEO_UPLOAD, MediaKind.YOUTUBE_VIDEO, MediaKind.YOUTUBE_LIVE],
            },
          },
          { category: { slug: 'videos' } },
        ],
      });
    } else if (params.category && params.category !== 'all') {
      andConditions.push({ category: { slug: params.category } });
    }

    if (params.search?.trim()) {
      const q = params.search.trim();
      andConditions.push({
        OR: [
          { titleEn: { contains: q, mode: 'insensitive' } },
          { titleGu: { contains: q, mode: 'insensitive' } },
          { titleHi: { contains: q, mode: 'insensitive' } },
          { descriptionEn: { contains: q, mode: 'insensitive' } },
          { descriptionGu: { contains: q, mode: 'insensitive' } },
          { descriptionHi: { contains: q, mode: 'insensitive' } },
          { category: { nameEn: { contains: q, mode: 'insensitive' } } },
          { category: { nameGu: { contains: q, mode: 'insensitive' } } },
          { category: { nameHi: { contains: q, mode: 'insensitive' } } },
        ],
      });
    }

    if (andConditions.length > 0) {
      where.AND = andConditions;
    }

    return where;
  }

  async listPublicMedia(query: {
    category?: string;
    mediaKind?: MediaKind;
    featured?: boolean;
    videosOnly?: boolean;
    search?: string;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(60, Math.max(1, Number(query.limit) || 24));
    const where = this.buildMediaWhere({ ...query, isPublicOnly: true });

    const [total, rawItems] = await Promise.all([
      this.prisma.galleryMedia.count({ where }),
      this.prisma.galleryMedia.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        include: { category: true, album: true },
        orderBy: [
          { isFeatured: 'desc' },
          { eventDate: 'desc' },
          { createdAt: 'desc' },
        ],
      }),
    ]);

    const items = await Promise.all(rawItems.map((m) => this.formatMedia(m)));
    return { items, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async listAdminMedia(query: {
    category?: string;
    mediaKind?: MediaKind;
    statusFilter?: 'ALL' | 'PUBLISHED' | 'DRAFT' | 'UNPUBLISHED' | 'FEATURED';
    search?: string;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(60, Math.max(1, Number(query.limit) || 12));
    const where = this.buildMediaWhere({ ...query, isPublicOnly: false });

    const [total, rawItems, counts] = await Promise.all([
      this.prisma.galleryMedia.count({ where }),
      this.prisma.galleryMedia.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        include: { category: true, album: true },
        orderBy: [{ createdAt: 'desc' }],
      }),
      Promise.all([
        this.prisma.galleryMedia.count({ where: { deletedAt: null } }),
        this.prisma.galleryMedia.count({ where: { deletedAt: null, isPublished: true } }),
        this.prisma.galleryMedia.count({
          where: { deletedAt: null, isPublished: false, publishedAt: null },
        }),
        this.prisma.galleryMedia.count({
          where: { deletedAt: null, isPublished: false, publishedAt: { not: null } },
        }),
        this.prisma.galleryMedia.count({ where: { deletedAt: null, isFeatured: true } }),
      ]),
    ]);

    const items = await Promise.all(rawItems.map((m) => this.formatMedia(m)));
    return {
      items,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
      summary: {
        all: counts[0],
        published: counts[1],
        draft: counts[2],
        unpublished: counts[3],
        featured: counts[4],
      },
    };
  }

  async createMediaAdmin(
    actor: AuthUserSummary,
    body: unknown,
    files: {
      mediaFile?: { buffer: Buffer; mimetype: string; originalname: string; size: number };
      thumbnailFile?: { buffer: Buffer; mimetype: string; originalname: string; size: number };
    },
  ) {
    const raw = (body || {}) as Record<string, unknown>;
    const parsed = galleryMediaSchema.safeParse({
      ...raw,
      isFeatured: raw.isFeatured === 'true' || raw.isFeatured === true,
      isPublished:
        raw.isPublished === undefined
          ? false
          : raw.isPublished === 'true' || raw.isPublished === true,
    });
    if (!parsed.success) {
      throw new BadRequestException({
        message: 'Validation failed',
        errors: parsed.error.flatten().fieldErrors,
      });
    }
    const input = parsed.data;
    const category = await this.prisma.mediaCategory.findUnique({
      where: { slug: input.categorySlug },
    });
    if (!category) throw new BadRequestException('Invalid media category.');

    let storageKey: string | null = null;
    let thumbnailKey: string | null = null;
    let youtubeId: string | null = null;

    if (input.mediaKind === MediaKind.YOUTUBE_VIDEO || input.mediaKind === MediaKind.YOUTUBE_LIVE) {
      if (!input.externalUrl) {
        throw new BadRequestException('Official YouTube URL is required.');
      }
      youtubeId = extractYouTubeVideoId(input.externalUrl);
      if (!youtubeId) {
        throw new BadRequestException(
          'Invalid YouTube URL. Supported formats: watch?v=, youtu.be/, embed/, live/, or shorts/.',
        );
      }
    } else {
      if (!files.mediaFile) {
        throw new BadRequestException('Media file upload is required.');
      }
      this.storageService.validateUpload(files.mediaFile);
      if (input.mediaKind === MediaKind.IMAGE) {
        this.storageService.inspectAndValidateImage(
          files.mediaFile.buffer,
          files.mediaFile.mimetype,
          { minWidth: 1, minHeight: 1 },
        );
      } else if (input.mediaKind === MediaKind.PDF) {
        if (
          files.mediaFile.mimetype !== 'application/pdf' ||
          files.mediaFile.buffer.subarray(0, 5).toString('ascii') !== '%PDF-'
        ) {
          throw new BadRequestException('Valid PDF file required for PDF media.');
        }
      } else if (input.mediaKind === MediaKind.VIDEO_UPLOAD) {
        if (!files.mediaFile.mimetype.startsWith('video/')) {
          throw new BadRequestException('Valid video file required.');
        }
      }
      const uploaded = await this.storageService.uploadPrivate('gallery/media', files.mediaFile);
      storageKey = uploaded.storageKey;
    }

    if (files.thumbnailFile) {
      this.storageService.validateUpload(files.thumbnailFile);
      this.storageService.inspectAndValidateImage(
        files.thumbnailFile.buffer,
        files.thumbnailFile.mimetype,
        { minWidth: 1, minHeight: 1 },
      );
      const thumb = await this.storageService.uploadPrivate(
        'gallery/thumbnails',
        files.thumbnailFile,
      );
      thumbnailKey = thumb.storageKey;
    }

    const created = await this.prisma.galleryMedia.create({
      data: {
        albumId: input.albumId || null,
        categoryId: category.id,
        mediaKind: input.mediaKind as MediaKind,
        titleEn: input.titleEn,
        titleGu: input.titleGu || input.titleEn,
        titleHi: input.titleHi || input.titleEn,
        descriptionEn: input.descriptionEn || null,
        descriptionGu: input.descriptionGu || null,
        descriptionHi: input.descriptionHi || null,
        storageKey,
        thumbnailKey,
        externalUrl: input.externalUrl || null,
        youtubeId,
        eventDate: input.eventDate ? new Date(input.eventDate) : null,
        isFeatured: input.isFeatured,
        isPublished: input.isPublished,
        publishedAt: input.isPublished ? new Date() : null,
        uploadedById: actor.id,
      },
      include: { category: true, album: true },
    });

    await this.auditService.log({
      actorId: actor.id,
      action: 'GALLERY_MEDIA_CREATED',
      entityType: 'GalleryMedia',
      entityId: created.id,
      metadata: { mediaKind: created.mediaKind, isPublished: created.isPublished },
    });

    return this.formatMedia(created);
  }

  async updateMediaAdmin(
    actor: AuthUserSummary,
    id: string,
    body: Record<string, unknown>,
    files: {
      mediaFile?: { buffer: Buffer; mimetype: string; originalname: string; size: number };
      thumbnailFile?: { buffer: Buffer; mimetype: string; originalname: string; size: number };
    } = {},
  ) {
    const existing = await this.prisma.galleryMedia.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) throw new NotFoundException('Media item not found.');

    const updateData: Prisma.GalleryMediaUpdateInput = {};

    if (typeof body.categorySlug === 'string' && body.categorySlug.trim()) {
      const cat = await this.prisma.mediaCategory.findUnique({
        where: { slug: body.categorySlug.trim() },
      });
      if (!cat) throw new BadRequestException('Invalid media category.');
      updateData.category = { connect: { id: cat.id } };
    }

    if (typeof body.mediaKind === 'string' && body.mediaKind in MediaKind) {
      updateData.mediaKind = body.mediaKind as MediaKind;
    }

    const targetKind = (updateData.mediaKind as MediaKind | undefined) ?? existing.mediaKind;

    if (typeof body.externalUrl === 'string' && body.externalUrl.trim()) {
      const url = body.externalUrl.trim();
      if (targetKind === MediaKind.YOUTUBE_VIDEO || targetKind === MediaKind.YOUTUBE_LIVE) {
        const ytId = extractYouTubeVideoId(url);
        if (!ytId) {
          throw new BadRequestException(
            'Invalid YouTube URL. Supported formats: watch?v=, youtu.be/, embed/, live/, or shorts/.',
          );
        }
        updateData.externalUrl = url;
        updateData.youtubeId = ytId;
      }
    }

    if (files.mediaFile) {
      this.storageService.validateUpload(files.mediaFile);
      if (targetKind === MediaKind.IMAGE) {
        this.storageService.inspectAndValidateImage(
          files.mediaFile.buffer,
          files.mediaFile.mimetype,
          { minWidth: 1, minHeight: 1 },
        );
      } else if (targetKind === MediaKind.PDF) {
        if (
          files.mediaFile.mimetype !== 'application/pdf' ||
          files.mediaFile.buffer.subarray(0, 5).toString('ascii') !== '%PDF-'
        ) {
          throw new BadRequestException('Valid PDF file required.');
        }
      } else if (targetKind === MediaKind.VIDEO_UPLOAD) {
        if (!files.mediaFile.mimetype.startsWith('video/')) {
          throw new BadRequestException('Valid video file required.');
        }
      }
      const uploaded = await this.storageService.uploadPrivate('gallery/media', files.mediaFile);
      updateData.storageKey = uploaded.storageKey;
    }

    if (files.thumbnailFile) {
      this.storageService.validateUpload(files.thumbnailFile);
      this.storageService.inspectAndValidateImage(
        files.thumbnailFile.buffer,
        files.thumbnailFile.mimetype,
        { minWidth: 1, minHeight: 1 },
      );
      const thumb = await this.storageService.uploadPrivate(
        'gallery/thumbnails',
        files.thumbnailFile,
      );
      updateData.thumbnailKey = thumb.storageKey;
    }

    if (typeof body.titleEn === 'string') updateData.titleEn = body.titleEn.trim();
    if (typeof body.titleGu === 'string') updateData.titleGu = body.titleGu.trim();
    if (typeof body.titleHi === 'string') updateData.titleHi = body.titleHi.trim();
    if (typeof body.descriptionEn === 'string') updateData.descriptionEn = body.descriptionEn.trim();
    if (typeof body.descriptionGu === 'string') updateData.descriptionGu = body.descriptionGu.trim();
    if (typeof body.descriptionHi === 'string') updateData.descriptionHi = body.descriptionHi.trim();
    if (body.eventDate !== undefined) {
      updateData.eventDate = body.eventDate ? new Date(String(body.eventDate)) : null;
    }

    if (body.isFeatured !== undefined) {
      updateData.isFeatured = body.isFeatured === true || body.isFeatured === 'true';
    }
    if (body.isPublished !== undefined) {
      const nextPub = body.isPublished === true || body.isPublished === 'true';
      updateData.isPublished = nextPub;
      if (nextPub && !existing.publishedAt) {
        updateData.publishedAt = new Date();
      }
    }

    const updated = await this.prisma.galleryMedia.update({
      where: { id },
      data: updateData,
      include: { category: true, album: true },
    });

    await this.auditService.log({
      actorId: actor.id,
      action: 'GALLERY_MEDIA_UPDATED',
      entityType: 'GalleryMedia',
      entityId: id,
      metadata: { isPublished: updated.isPublished, isFeatured: updated.isFeatured },
    });

    return this.formatMedia(updated);
  }

  async deleteMediaAdmin(actor: AuthUserSummary, id: string) {
    const existing = await this.prisma.galleryMedia.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) throw new NotFoundException('Media item not found.');

    await this.prisma.galleryMedia.update({
      where: { id },
      data: { deletedAt: new Date(), isPublished: false },
    });
    if (existing.storageKey) {
      await this.storageService.deleteObject(existing.storageKey);
    }
    if (existing.thumbnailKey) {
      await this.storageService.deleteObject(existing.thumbnailKey);
    }
    await this.auditService.log({
      actorId: actor.id,
      action: 'GALLERY_MEDIA_DELETED',
      entityType: 'GalleryMedia',
      entityId: id,
    });
    return { deleted: true };
  }

  // Live Events (strict status accuracy; never auto-marks recordings as live)
  async listLiveEvents(includeUnpublished = false) {
    const events = await this.prisma.liveEvent.findMany({
      where: includeUnpublished ? {} : { isPublished: true },
      orderBy: { scheduledStartAt: 'desc' },
    });

    const formatted = await Promise.all(
      events.map(async (ev) => ({
        ...ev,
        watchUrl: `https://www.youtube.com/watch?v=${ev.youtubeId}`,
        embedUrl: `https://www.youtube-nocookie.com/embed/${ev.youtubeId}?rel=0`,
        thumbnailUrl: ev.thumbnailKey
          ? await this.storageService.getSignedDownloadUrl(ev.thumbnailKey, 600)
          : `https://i.ytimg.com/vi/${ev.youtubeId}/hqdefault.jpg`,
      })),
    );

    return {
      activeLive: formatted.find((e) => e.status === LiveEventStatus.LIVE) || null,
      upcomingEvents: formatted.filter((e) => e.status === LiveEventStatus.UPCOMING),
      completedRecordings: formatted.filter((e) => e.status === LiveEventStatus.COMPLETED),
      all: formatted,
    };
  }

  async createLiveEventAdmin(
    actor: AuthUserSummary,
    body: unknown,
    thumbnailFile?: { buffer: Buffer; mimetype: string; originalname: string; size: number },
  ) {
    const raw = (body || {}) as Record<string, unknown>;
    const parsed = liveEventSchema.safeParse({
      ...raw,
      isPublished:
        raw.isPublished === undefined
          ? true
          : raw.isPublished === 'true' || raw.isPublished === true,
    });
    if (!parsed.success) {
      throw new BadRequestException({
        message: 'Validation failed',
        errors: parsed.error.flatten().fieldErrors,
      });
    }
    const input = parsed.data;
    const youtubeId = extractYouTubeVideoId(input.youtubeUrl);
    if (!youtubeId) {
      throw new BadRequestException('Provide a valid YouTube Live or YouTube Watch URL.');
    }

    let thumbnailKey: string | null = null;
    if (thumbnailFile) {
      this.storageService.validateUpload(thumbnailFile);
      this.storageService.inspectAndValidateImage(thumbnailFile.buffer, thumbnailFile.mimetype, {
        minWidth: 16,
        minHeight: 16,
      });
      const thumb = await this.storageService.uploadPrivate('gallery/live-thumbs', thumbnailFile);
      thumbnailKey = thumb.storageKey;
    }

    const created = await this.prisma.liveEvent.create({
      data: {
        titleEn: input.titleEn,
        titleGu: input.titleGu || input.titleEn,
        titleHi: input.titleHi || input.titleEn,
        descriptionEn: input.descriptionEn,
        descriptionGu: input.descriptionGu,
        descriptionHi: input.descriptionHi,
        youtubeUrl: input.youtubeUrl,
        youtubeId,
        thumbnailKey,
        status: input.status as LiveEventStatus,
        scheduledStartAt: new Date(input.scheduledStartAt),
        scheduledEndAt: input.scheduledEndAt ? new Date(input.scheduledEndAt) : null,
        categorySlug: input.categorySlug,
        isPublished: input.isPublished,
      },
    });

    await this.auditService.log({
      actorId: actor.id,
      action: 'LIVE_EVENT_CREATED',
      entityType: 'LiveEvent',
      entityId: created.id,
    });
    return created;
  }

  async updateLiveEventAdmin(
    actor: AuthUserSummary,
    id: string,
    body: {
      status?: LiveEventStatus;
      isPublished?: boolean;
      titleEn?: string;
      descriptionEn?: string;
    },
  ) {
    if (
      body.status !== undefined &&
      !Object.values(LiveEventStatus).includes(body.status)
    ) {
      throw new BadRequestException('Invalid live event status.');
    }
    const safeUpdate: Prisma.LiveEventUpdateInput = {
      ...(body.status !== undefined ? { status: body.status } : {}),
      ...(body.isPublished !== undefined ? { isPublished: Boolean(body.isPublished) } : {}),
      ...(typeof body.titleEn === 'string' ? { titleEn: body.titleEn.trim().slice(0, 180) } : {}),
      ...(typeof body.descriptionEn === 'string'
        ? { descriptionEn: body.descriptionEn.trim().slice(0, 2000) }
        : {}),
    };
    const updated = await this.prisma.liveEvent.update({
      where: { id },
      data: safeUpdate,
    });
    await this.auditService.log({
      actorId: actor.id,
      action: 'LIVE_EVENT_UPDATED',
      entityType: 'LiveEvent',
      entityId: id,
      metadata: { status: updated.status, isPublished: updated.isPublished },
    });
    return updated;
  }

  async deleteLiveEventAdmin(actor: AuthUserSummary, id: string) {
    const existing = await this.prisma.liveEvent.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Live event not found.');
    await this.prisma.liveEvent.delete({ where: { id } });
    if (existing.thumbnailKey) {
      await this.storageService.deleteObject(existing.thumbnailKey);
    }
    await this.auditService.log({
      actorId: actor.id,
      action: 'LIVE_EVENT_DELETED',
      entityType: 'LiveEvent',
      entityId: id,
    });
    return { deleted: true };
  }
}
