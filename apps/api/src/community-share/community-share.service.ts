import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CommunityPostCategory,
  CommunityPostStatus,
  CommunityPostVisibility,
  Prisma,
  ReportStatus,
  VerificationStatus,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.module';
import { StorageService } from '../storage/storage.module';
import { AuthUserSummary, PERMISSIONS, RoleCode } from '@babar/shared-types';
import { communityCommentSchema, communityPostSchema } from '@babar/validation';

interface PostMediaItem {
  storageKey: string;
  mimeType: string;
  fileName: string;
}

@Injectable()
export class CommunityShareService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly storageService: StorageService,
  ) {}

  private isModerator(actor?: AuthUserSummary): boolean {
    if (!actor) return false;
    return (
      actor.roles.includes(RoleCode.SUPER_ADMIN) ||
      actor.permissions.includes(PERMISSIONS.COMMUNITY_SHARE_MODERATE)
    );
  }

  private assertCanPost(actor: AuthUserSummary): void {
    if (this.isModerator(actor)) return;
    if (actor.verificationStatus !== VerificationStatus.VERIFIED) {
      throw new ForbiddenException(
        'Only verified community members can create Community Share posts.',
      );
    }
  }

  private async signMediaList(rawJson: unknown) {
    if (!Array.isArray(rawJson)) return [];
    const items = rawJson as PostMediaItem[];
    return Promise.all(
      items.map(async (m) => ({
        storageKey: m.storageKey,
        mimeType: m.mimeType,
        fileName: m.fileName,
        url: await this.storageService.getSignedDownloadUrl(m.storageKey, 600),
      })),
    );
  }

  async listPosts(
    actor: AuthUserSummary | undefined,
    query: {
      category?: CommunityPostCategory;
      search?: string;
      featured?: boolean;
      status?: CommunityPostStatus;
      page?: number;
      limit?: number;
    },
  ) {
    const isMod = this.isModerator(actor);
    const isVerifiedMember =
      isMod || actor?.verificationStatus === VerificationStatus.VERIFIED;

    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(30, Math.max(1, Number(query.limit) || 12));

    const where: Prisma.CommunityPostWhereInput = {
      deletedAt: null,
      status: isMod && query.status ? query.status : CommunityPostStatus.APPROVED,
      ...(isVerifiedMember ? {} : { visibility: CommunityPostVisibility.PUBLIC }),
    };

    if (query.category) where.category = query.category;
    if (query.featured) where.isFeatured = true;
    if (query.search) {
      where.OR = [
        { title: { contains: query.search, mode: 'insensitive' } },
        { description: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const [total, posts] = await Promise.all([
      this.prisma.communityPost.count({ where }),
      this.prisma.communityPost.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: [{ isFeatured: 'desc' }, { createdAt: 'desc' }],
        include: {
          author: {
            select: {
              id: true,
              fullName: true,
              memberNumber: true,
              addresses: { where: { isPrimary: true }, select: { city: true }, take: 1 },
            },
          },
          _count: { select: { likes: true, comments: true } },
          likes: actor?.memberId
            ? { where: { memberId: actor.memberId }, select: { memberId: true } }
            : false,
          comments: {
            where: { deletedAt: null },
            orderBy: { createdAt: 'asc' },
            take: 10,
            include: {
              member: { select: { id: true, fullName: true, memberNumber: true } },
            },
          },
        },
      }),
    ]);

    const items = await Promise.all(
      posts.map(async (p) => ({
        id: p.id,
        category: p.category,
        title: p.title,
        description: p.description,
        visibility: p.visibility,
        status: p.status,
        isFeatured: p.isFeatured,
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
        author: {
          id: p.author.id,
          fullName: p.author.fullName,
          memberNumber: p.author.memberNumber,
          city: p.author.addresses[0]?.city ?? null,
        },
        media: await this.signMediaList(p.mediaUrlsJson),
        likesCount: p._count.likes,
        commentsCount: p._count.comments,
        likedByMe: Array.isArray(p.likes) && p.likes.length > 0,
        isMine: actor?.memberId === p.authorMemberId,
        comments: p.comments,
      })),
    );

    return {
      items,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async createPost(
    actor: AuthUserSummary,
    body: unknown,
    files: Array<{ buffer: Buffer; mimetype: string; originalname: string; size: number }> = [],
  ) {
    this.assertCanPost(actor);
    if (!actor.memberId) {
      throw new ForbiddenException('Member profile is required to post.');
    }

    const parsed = communityPostSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: 'Validation failed',
        errors: parsed.error.flatten().fieldErrors,
      });
    }

    const uploadedMedia: PostMediaItem[] = [];
    for (const file of files.slice(0, 4)) {
      if (!file.mimetype.startsWith('image/') && !file.mimetype.startsWith('video/')) {
        throw new BadRequestException('Only images and approved video files can be attached.');
      }
      this.storageService.validateUpload(file);
      if (file.mimetype.startsWith('image/')) {
        this.storageService.inspectAndValidateImage(file.buffer, file.mimetype, {
          minWidth: 16,
          minHeight: 16,
        });
      }
      const res = await this.storageService.uploadPrivate(`community-share/${actor.memberId}`, file);
      uploadedMedia.push({
        storageKey: res.storageKey,
        mimeType: res.mimeType,
        fileName: res.fileName,
      });
    }

    const modSetting = await this.prisma.systemSetting.findUnique({
      where: { key: 'community_share_pre_moderation' },
    });
    const requirePreMod = modSetting?.value === 'true' && !this.isModerator(actor);

    const post = await this.prisma.communityPost.create({
      data: {
        authorMemberId: actor.memberId,
        category: parsed.data.category as CommunityPostCategory,
        title: parsed.data.title,
        description: parsed.data.description,
        visibility: parsed.data.visibility as CommunityPostVisibility,
        status: requirePreMod ? CommunityPostStatus.PENDING : CommunityPostStatus.APPROVED,
        mediaUrlsJson: uploadedMedia as unknown as Prisma.InputJsonValue,
      },
    });

    await this.auditService.log({
      actorId: actor.id,
      action: 'COMMUNITY_POST_CREATED',
      entityType: 'CommunityPost',
      entityId: post.id,
    });

    return { ...post, media: await this.signMediaList(post.mediaUrlsJson) };
  }

  async updateOwnPost(actor: AuthUserSummary, postId: string, body: unknown) {
    const post = await this.prisma.communityPost.findFirst({
      where: { id: postId, deletedAt: null },
    });
    if (!post) throw new NotFoundException('Post not found.');
    if (post.authorMemberId !== actor.memberId && !this.isModerator(actor)) {
      throw new ForbiddenException('You can only edit your own posts.');
    }
    const parsed = communityPostSchema.partial().safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({ message: 'Validation failed' });
    }
    const modSetting = await this.prisma.systemSetting.findUnique({
      where: { key: 'community_share_pre_moderation' },
    });
    const requirePreMod = modSetting?.value === 'true' && !this.isModerator(actor);
    return this.prisma.communityPost.update({
      where: { id: postId },
      data: {
        category: parsed.data.category as CommunityPostCategory | undefined,
        title: parsed.data.title,
        description: parsed.data.description,
        visibility: parsed.data.visibility as CommunityPostVisibility | undefined,
        ...(requirePreMod ? { status: CommunityPostStatus.PENDING } : {}),
      },
    });
  }

  async deletePost(actor: AuthUserSummary, postId: string) {
    const post = await this.prisma.communityPost.findFirst({
      where: { id: postId, deletedAt: null },
    });
    if (!post) throw new NotFoundException('Post not found.');
    if (post.authorMemberId !== actor.memberId && !this.isModerator(actor)) {
      throw new ForbiddenException('You can only delete your own posts.');
    }
    await this.prisma.communityPost.update({
      where: { id: postId },
      data: { deletedAt: new Date(), status: CommunityPostStatus.REMOVED },
    });
    await this.auditService.log({
      actorId: actor.id,
      action: 'COMMUNITY_POST_DELETED',
      entityType: 'CommunityPost',
      entityId: postId,
    });
    return { deleted: true };
  }

  async toggleLike(actor: AuthUserSummary, postId: string) {
    if (!actor.memberId) throw new ForbiddenException('Member profile required.');
    const post = await this.prisma.communityPost.findFirst({
      where: { id: postId, deletedAt: null, status: CommunityPostStatus.APPROVED },
      select: { id: true },
    });
    if (!post) throw new NotFoundException('Post not found.');
    const existing = await this.prisma.communityPostLike.findUnique({
      where: { postId_memberId: { postId, memberId: actor.memberId } },
    });
    if (existing) {
      await this.prisma.communityPostLike.delete({
        where: { postId_memberId: { postId, memberId: actor.memberId } },
      });
      return { liked: false };
    }
    await this.prisma.communityPostLike.create({
      data: { postId, memberId: actor.memberId },
    });
    return { liked: true };
  }

  async addComment(actor: AuthUserSummary, postId: string, body: unknown) {
    this.assertCanPost(actor);
    if (!actor.memberId) throw new ForbiddenException('Member profile required.');
    const parsed = communityCommentSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException('Comment cannot be empty.');
    }
    const post = await this.prisma.communityPost.findFirst({
      where: { id: postId, deletedAt: null, status: CommunityPostStatus.APPROVED },
    });
    if (!post) throw new NotFoundException('Post not found.');

    return this.prisma.communityPostComment.create({
      data: {
        postId,
        memberId: actor.memberId,
        body: parsed.data.body,
      },
      include: {
        member: { select: { id: true, fullName: true, memberNumber: true } },
      },
    });
  }

  async reportPost(
    actor: AuthUserSummary,
    postId: string,
    body: { reason: string; details?: string },
  ) {
    if (!actor.memberId) throw new ForbiddenException('Member profile required.');
    if (!body.reason?.trim()) throw new BadRequestException('Reason is required.');
    const post = await this.prisma.communityPost.findFirst({
      where: { id: postId, deletedAt: null },
      select: { id: true },
    });
    if (!post) throw new NotFoundException('Post not found.');
    return this.prisma.communityPostReport.create({
      data: {
        postId,
        reporterMemberId: actor.memberId,
        reason: body.reason.trim().slice(0, 200),
        details: body.details?.trim().slice(0, 1000),
      },
    });
  }

  async moderatePost(
    actor: AuthUserSummary,
    postId: string,
    body: { status?: CommunityPostStatus; isFeatured?: boolean; moderationNote?: string },
  ) {
    const updated = await this.prisma.communityPost.update({
      where: { id: postId },
      data: {
        status: body.status,
        isFeatured: body.isFeatured,
        moderationNote: body.moderationNote,
        moderatedById: actor.id,
      },
    });
    await this.auditService.log({
      actorId: actor.id,
      action: 'COMMUNITY_POST_MODERATED',
      entityType: 'CommunityPost',
      entityId: postId,
      metadata: { status: body.status, isFeatured: body.isFeatured },
    });
    return updated;
  }

  async listReportsAdmin() {
    return this.prisma.communityPostReport.findMany({
      include: {
        post: { select: { id: true, title: true, status: true, category: true } },
        reporter: { select: { id: true, fullName: true, memberNumber: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async resolveReportAdmin(reportId: string, status: ReportStatus, resolutionNote?: string) {
    return this.prisma.communityPostReport.update({
      where: { id: reportId },
      data: { status, resolutionNote, resolvedAt: new Date() },
    });
  }
}
