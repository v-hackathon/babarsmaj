import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  AuthUserSummary,
  CmsFooterConfig,
  CmsHomepageConfig,
  CmsNavigationConfig,
  CmsSeoConfig,
  CmsWorkflowConfig,
  RoleCode,
} from '@babar/shared-types';
import {
  CityDepartmentCode,
  CommunityPostStatus,
  CommunityPostVisibility,
  ContentStatus,
  EventStatus,
  JobListingStatus,
  LiveEventStatus,
  LocaleCode,
  MediaKind,
  Prisma,
  ScholarshipStatus,
  VerificationStatus,
  WelfareStatus,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.module';
import { CityRoutingService } from '../cities/cities.service';
import { AuditService } from '../audit/audit.module';
import { contactMessageSchema, extractYouTubeVideoId } from '@babar/validation';
import { sanitizeCmsRichHtml, sanitizeSafeUrl } from '../common/utils/security-sanitize.util';

const SITE_KEYS = {
  HOMEPAGE: 'cms_homepage',
  FOOTER: 'cms_footer',
  NAVIGATION: 'cms_navigation',
  SEO: 'cms_seo',
  WORKFLOW: 'cms_workflow',
} as const;

const DEFAULT_HOMEPAGE_CONFIG: CmsHomepageConfig = {
  heroBadge: 'Trusted Babar Samaj Digital Network',
  heroHeadline: 'One Community. One Family. One Digital Platform.',
  heroSubheadline:
    'Connecting Babar Community families across cities with verified member profiles, matrimonial guidance, student scholarships, career opportunities, and compassionate welfare support.',
  heroImageUrl: '',
  primaryCtaLabel: 'Become a Verified Member',
  primaryCtaUrl: '/register',
  secondaryCtaLabel: 'Explore Community Services',
  secondaryCtaUrl: '/about',
  introTitle: 'Built for Community Unity, Education & Progress',
  introDescription:
    'Managed centrally with transparent city-wise leadership across Rajkot, Ahmedabad, Surat, Vadodara, and Bhavnagar.',
  introImageUrl: '',
  featuredTitle: 'Featured Community Announcements',
  featuredSubtitle: 'Verified updates, events, scholarships, and regional initiatives.',
  ctaBannerTitle: 'Ready to Connect with Your Community?',
  ctaBannerDescription:
    'Join families and professionals already engaging across cities, events, and welfare programs.',
  ctaBannerButtonLabel: 'Register Your Family',
  ctaBannerButtonUrl: '/register',
  showFeaturedAnnouncements: true,
  showCommunityStats: true,
};

const DEFAULT_FOOTER_CONFIG: CmsFooterConfig = {
  descriptionEn:
    'Official digital platform connecting Babar Community families across cities for education, welfare, careers, and cultural unity.',
  descriptionGu:
    'શિક્ષણ, કલ્યાણ, કારકિર્દી અને સાંસ્કૃતિક એકતા માટે શહેરોમાં વસતા બાબર સમાજના પરિવારોને જોડતું સત્તાવાર ડિજિટલ પ્લેટફોર્મ.',
  descriptionHi:
    'शिक्षा, कल्याण, करियर और सांस्कृतिक एकता के लिए शहरों में बसे बाबर समाज परिवारों को जोड़ने वाला आधिकारिक डिजिटल प्लेटफॉर्म।',
  contactEmail: 'info@babarcommunity.org',
  contactPhone: '+91 281 000 0000',
  contactAddress: 'Babar Samaj Central Office, Rajkot, Gujarat, India',
  usefulLinks: [
    { label: 'About Our Community', href: '/about' },
    { label: 'Community History', href: '/about#history' },
    { label: 'Leadership', href: '/leadership' },
    { label: 'Community Rules', href: '/about#rules' },
    { label: 'FAQ', href: '/faq' },
    { label: 'Contact Us', href: '/contact' },
  ],
  socialLinks: {
    facebook: '',
    instagram: '',
    youtube: '',
    twitter: '',
    linkedin: '',
    whatsapp: '',
  },
  copyrightText: 'Babar Community. All rights reserved.',
  developedByText: 'Developed by Therynox',
};

const DEFAULT_NAVIGATION_CONFIG: CmsNavigationConfig = {
  topAnnouncementText: 'One Community. One Family. One Digital Platform.',
  showTopAnnouncementBar: true,
  customLinks: [],
};

const DEFAULT_SEO_CONFIG: CmsSeoConfig = {
  defaultTitle: 'Babar Community — One Community. One Family.',
  titleTemplate: '%s | Babar Community',
  defaultDescription:
    'Official Babar Community digital platform for verified member directory, matrimonial, student scholarships, jobs, welfare assistance, and city-wise administration.',
  defaultKeywords:
    'Babar Community, Babar Samaj, Rajkot, Ahmedabad, Surat, Vadodara, Scholarships, Matrimonial, Welfare',
  defaultOgImageUrl: '/images/babar-community-logo.jpg',
  robotsAllowIndex: true,
  canonicalBaseUrl: 'http://localhost:3000',
};

const DEFAULT_WORKFLOW_CONFIG: CmsWorkflowConfig = {
  requireReviewBeforePublish: false,
  allowCityAdminsPublishOwnCity: true,
  approverRoles: [RoleCode.SUPER_ADMIN, RoleCode.MAIN_ADMIN, RoleCode.STATE_ADMIN, RoleCode.CITY_ADMIN],
  publisherRoles: [RoleCode.SUPER_ADMIN, RoleCode.MAIN_ADMIN, RoleCode.CITY_ADMIN],
};

const CORE_PAGE_SEEDS: Array<{
  slug: string;
  titleEn: string;
  subtitleEn: string;
  bodyEn: string;
  sortOrder: number;
}> = [
  {
    slug: 'about',
    titleEn: 'About Babar Community',
    subtitleEn: 'United by heritage, service, and shared progress',
    bodyEn:
      'Babar Community brings together families across cities and villages into one trusted, transparent digital home.',
    sortOrder: 1,
  },
  {
    slug: 'history',
    titleEn: 'Community History & Heritage',
    subtitleEn: 'Preserving our roots for future generations',
    bodyEn:
      'Our community history reflects decades of mutual support, cultural values, education, and social unity.',
    sortOrder: 2,
  },
  {
    slug: 'leadership',
    titleEn: 'Leadership & Website Administration',
    subtitleEn: 'Transparent city-wise governance & stewards',
    bodyEn:
      'Dedicated Main and City Website Administrators oversee regional member services, events, scholarships, and community transparency.',
    sortOrder: 3,
  },
  {
    slug: 'contact',
    titleEn: 'Contact Us',
    subtitleEn: 'Reach central administration & city offices',
    bodyEn:
      'Have a question regarding membership, scholarships, welfare, or events? Connect with our central team or your city administrator.',
    sortOrder: 4,
  },
  {
    slug: 'privacy-policy',
    titleEn: 'Privacy Policy & Data Protection',
    subtitleEn: 'DPDP Act Compliant Consent & Privacy Safeguards',
    bodyEn:
      'Personal contact details, matrimonial profiles, financial records, and medical welfare requests are protected by strict consent and role-based access controls.',
    sortOrder: 5,
  },
  {
    slug: 'terms',
    titleEn: 'Terms & Conditions',
    subtitleEn: 'Platform Usage Guidelines',
    bodyEn:
      'Members agree to provide accurate information, respect community dignity, and abide by community moderation guidelines.',
    sortOrder: 6,
  },
  {
    slug: 'community-rules',
    titleEn: 'Community Rules & Code of Conduct',
    subtitleEn: 'Standards for respectful participation across all portals',
    bodyEn:
      'All members participate with mutual respect, authentic profile details, privacy consideration, and constructive community engagement.',
    sortOrder: 7,
  },
  {
    slug: 'faq',
    titleEn: 'Frequently Asked Questions (FAQ)',
    subtitleEn: 'Quick answers about membership, scholarships, matrimonial & events',
    bodyEn:
      'Find answers on how to register, verify your family profile, apply for educational scholarships, and participate in city conventions.',
    sortOrder: 8,
  },
  {
    slug: 'mission-vision',
    titleEn: 'Mission & Vision',
    subtitleEn: 'Shared goals for education, social welfare & transparent governance',
    bodyEn:
      'Our mission is to empower Babar Community families through educational scholarships, ethical matrimonial connections, career mentorship, emergency welfare support, and accountable city chapters.',
    sortOrder: 9,
  },
  {
    slug: 'education',
    titleEn: 'Education & Youth Development',
    subtitleEn: 'Scholarships, career mentorship, and academic excellence',
    bodyEn:
      'Supporting community students across schools, colleges, competitive examinations, vocational training, and annual Students Conventions.',
    sortOrder: 10,
  },
  {
    slug: 'welfare',
    titleEn: 'Social Welfare & Community Aid',
    subtitleEn: 'Confidential medical, financial, senior citizen & emergency support',
    bodyEn:
      'Every welfare assistance request receives a unique tracking ID and confidential committee review with strict beneficiary privacy protection.',
    sortOrder: 11,
  },
  {
    slug: 'matrimonial-info',
    titleEn: 'Matrimonial Services Overview',
    subtitleEn: 'Dignified, verified family introductions with strict privacy controls',
    bodyEn:
      'Access to full matrimonial profiles is restricted to verified community members (18+ bride, 21+ groom) with mutual interest consent.',
    sortOrder: 12,
  },
  {
    slug: 'careers',
    titleEn: 'Career Mentorship & Vocational Guidance',
    subtitleEn: 'Connect with experienced professionals and industry mentors',
    bodyEn:
      'Community mentors offer practical guidance in technology, engineering, medicine, civil services, commerce, and entrepreneurship.',
    sortOrder: 13,
  },
];

@Injectable()
export class CmsService {
  private readonly logger = new Logger(CmsService.name);
  private readonly homepageCache = new Map<string, { expiresAt: number; payload: unknown }>();
  private siteConfigCache: { expiresAt: number; payload: unknown } | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly storageService: StorageService,
    private readonly cityRouting: CityRoutingService,
    private readonly auditService: AuditService,
  ) {}

  invalidatePublicCache() {
    this.homepageCache.clear();
    this.siteConfigCache = null;
  }

  sanitizeRichHtml(input?: string | null): string | null {
    if (!input) return null;
    return sanitizeCmsRichHtml(input);
  }

  private htmlToPlainText(html?: string | null): string {
    if (!html) return '';
    return html
      .replace(/<\/(p|div|li|h[1-6]|tr)>/gi, '\n')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]+>/g, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  private async getSiteJson<T>(key: string, fallback: T): Promise<T> {
    const rec = await this.prisma.siteSetting.findUnique({ where: { key } });
    if (!rec || !rec.valueJson || typeof rec.valueJson !== 'object') {
      return fallback;
    }
    return { ...fallback, ...(rec.valueJson as Partial<T>) };
  }

  private async saveSiteJson<T>(
    key: string,
    value: T,
    actor: AuthUserSummary,
    title: string,
  ): Promise<T> {
    const withMeta = { ...(value as object), updatedAt: new Date().toISOString() } as T;
    await this.prisma.siteSetting.upsert({
      where: { key },
      update: { valueJson: withMeta as unknown as Prisma.InputJsonValue },
      create: { key, valueJson: withMeta as unknown as Prisma.InputJsonValue },
    });

    await this.recordRevision({
      entityType: 'SITE_CONFIG',
      entityId: key,
      title,
      status: 'PUBLISHED',
      snapshotJson: withMeta,
      changeNote: `Updated ${title}`,
      actor,
    });

    await this.auditService.log({
      actorId: actor.id,
      action: `CMS_${key.toUpperCase()}_UPDATED`,
      entityType: 'SiteSetting',
      entityId: key,
      metadata: { title },
    });

    this.invalidatePublicCache();
    return withMeta;
  }

  private async recordRevision(params: {
    entityType: 'PAGE' | 'ANNOUNCEMENT' | 'BANNER' | 'SITE_CONFIG';
    entityId: string;
    title: string;
    status: string;
    snapshotJson: unknown;
    changeNote?: string;
    actor?: AuthUserSummary;
  }) {
    const count = await this.prisma.cmsRevision.count({
      where: { entityType: params.entityType, entityId: params.entityId },
    });
    await this.prisma.cmsRevision.create({
      data: {
        entityType: params.entityType,
        entityId: params.entityId,
        title: params.title.slice(0, 180),
        status: params.status,
        version: count + 1,
        snapshotJson: params.snapshotJson as Prisma.InputJsonValue,
        changeNote: params.changeNote?.slice(0, 400) || null,
        actorId: params.actor?.id || null,
        actorName: params.actor?.fullName || null,
      },
    });
  }

  private async resolveCityAssignment(
    actor: AuthUserSummary,
    requestedCityId?: string | null,
  ): Promise<{ cityId: string | null; cityName: string | null }> {
    const scope = this.cityRouting.getAdminScope(actor);
    let cityId = requestedCityId || null;

    if (!scope.isGlobal) {
      if (cityId && !scope.allowedCityIds.includes(cityId)) {
        throw new ForbiddenException(
          'Access denied: you can only manage CMS content for your authorized city.',
        );
      }
      if (!cityId) {
        if (scope.allowedCityIds.length > 0) {
          cityId = scope.allowedCityIds[0];
        } else {
          throw new ForbiddenException(
            'Access denied: your account has no assigned city for CMS content management.',
          );
        }
      }
    }

    if (!cityId) {
      return { cityId: null, cityName: null };
    }

    const city = await this.prisma.city.findUnique({
      where: { id: cityId },
      select: { id: true, name: true },
    });
    if (!city) {
      throw new BadRequestException('Selected city does not exist.');
    }
    return { cityId: city.id, cityName: city.name };
  }

  private assertCanModifyExistingCityContent(actor: AuthUserSummary, cityId: string | null) {
    const scope = this.cityRouting.getAdminScope(actor);
    if (scope.isGlobal) return;
    if (!cityId || !scope.allowedCityIds.includes(cityId)) {
      throw new ForbiddenException(
        'Access denied: you can only manage CMS content belonging to your authorized city.',
      );
    }
  }

  private async assertWorkflowPermission(
    actor: AuthUserSummary,
    targetStatus: ContentStatus,
    currentStatus: ContentStatus | null,
    cityId: string | null,
  ) {
    if (actor.roles.includes(RoleCode.SUPER_ADMIN) || actor.roles.includes(RoleCode.MAIN_ADMIN)) {
      return;
    }
    const wf = await this.getWorkflowConfig();

    if (targetStatus === ContentStatus.APPROVED) {
      const canApprove = actor.roles.some((r) => wf.approverRoles.includes(r));
      if (!canApprove) {
        throw new ForbiddenException(
          'Access denied: your role is not configured to approve CMS content for review.',
        );
      }
    }

    if (targetStatus === ContentStatus.PUBLISHED) {
      if (
        wf.requireReviewBeforePublish &&
        currentStatus !== ContentStatus.APPROVED &&
        currentStatus !== ContentStatus.PUBLISHED
      ) {
        throw new ForbiddenException(
          'Publishing workflow requires content to be Reviewed & Approved before publication.',
        );
      }
      if (!cityId) {
        throw new ForbiddenException(
          'Access denied: only platform-level administrators can publish global content.',
        );
      }
      if (!wf.allowCityAdminsPublishOwnCity) {
        throw new ForbiddenException(
          'Publishing is restricted to Super Admin / Main Admin per current workflow policy.',
        );
      }
      const canPublish = actor.roles.some((r) => wf.publisherRoles.includes(r));
      if (!canPublish) {
        throw new ForbiddenException(
          'Access denied: your role does not have CMS publish permission.',
        );
      }
    }
  }

  async ensureCorePagesSeeded() {
    for (const core of CORE_PAGE_SEEDS) {
      const existing = await this.prisma.page.findUnique({ where: { slug: core.slug } });
      if (!existing) {
        const created = await this.prisma.page.create({
          data: {
            slug: core.slug,
            pageType: 'CORE',
            status: ContentStatus.PUBLISHED,
            sortOrder: core.sortOrder,
            publishedAt: new Date(),
          },
        });
        await this.prisma.pageTranslation.create({
          data: {
            pageId: created.id,
            locale: LocaleCode.en,
            title: core.titleEn,
            subtitle: core.subtitleEn,
            bodyMarkdown: core.bodyEn,
            bodyHtml: `<p>${core.bodyEn}</p>`,
          },
        });
      }
    }
  }

  async getSiteConfigPublic() {
    const now = Date.now();
    if (this.siteConfigCache && now < this.siteConfigCache.expiresAt) {
      return this.siteConfigCache.payload as {
        homepage: CmsHomepageConfig;
        footer: CmsFooterConfig;
        navigation: CmsNavigationConfig;
        seo: CmsSeoConfig;
      };
    }
    try {
      const [homepage, footer, navigation, seo] = await Promise.all([
        this.getSiteJson<CmsHomepageConfig>(SITE_KEYS.HOMEPAGE, DEFAULT_HOMEPAGE_CONFIG),
        this.getSiteJson<CmsFooterConfig>(SITE_KEYS.FOOTER, DEFAULT_FOOTER_CONFIG),
        this.getSiteJson<CmsNavigationConfig>(SITE_KEYS.NAVIGATION, DEFAULT_NAVIGATION_CONFIG),
        this.getSiteJson<CmsSeoConfig>(SITE_KEYS.SEO, DEFAULT_SEO_CONFIG),
      ]);
      const [freshHeroUrl, freshIntroUrl] = await Promise.all([
        this.storageService.refreshSignedUrlIfNeeded(homepage.heroImageUrl, 3600),
        this.storageService.refreshSignedUrlIfNeeded(homepage.introImageUrl, 3600),
      ]);
      const payload = {
        homepage: {
          ...homepage,
          heroImageUrl: freshHeroUrl,
          introImageUrl: freshIntroUrl,
        },
        footer,
        navigation,
        seo,
      };
      this.siteConfigCache = { expiresAt: now + 15_000, payload };
      return payload;
    } catch (err) {
      const code = (err as { code?: string })?.code;
      const detail = err instanceof Error ? err.message : String(err);
      this.logger.error(
        `getSiteConfigPublic failed${code ? ` (${code})` : ''}: ${detail.slice(0, 240)}`,
      );
      throw err;
    }
  }

  async getHomepagePayload(rawLocale: LocaleCode = LocaleCode.gu) {
    const locale = Object.values(LocaleCode).includes(rawLocale) ? rawLocale : LocaleCode.gu;
    const now = new Date();
    try {

    const [
      announcements,
      upcomingEventsRaw,
      pastEventsRaw,
      leadership,
      verifiedMembersCount,
      familiesCount,
      scholarshipsCount,
      scholarshipsAwardedCount,
      donorsCount,
      publishedEventsCount,
      activeCitiesCount,
      approvedWelfareCount,
      activeVolunteersCount,
      publishedJobsCount,
      banners,
      galleryCategories,
      galleryPreviewRaw,
      communityShareRaw,
      activeLiveEvent,
      citiesRaw,
      memberCityCountsRaw,
      latestJobs,
      scholarships,
      upcomingConventions,
      publicSettingsRaw,
      siteConfig,
    ] = await Promise.all([
      this.prisma.announcement.findMany({
        where: {
          status: ContentStatus.PUBLISHED,
          OR: [{ scheduledAt: null }, { scheduledAt: { lte: now } }],
        },
        orderBy: [{ isPinned: 'desc' }, { sortOrder: 'asc' }, { publishedAt: 'desc' }],
        take: 6,
      }),
      this.prisma.event.findMany({
        where: {
          status: EventStatus.PUBLISHED,
          deletedAt: null,
          endAt: { gte: now },
        },
        include: {
          _count: { select: { registrations: true } },
          galleryItems: {
            where: { status: ContentStatus.PUBLISHED },
            take: 1,
            orderBy: { createdAt: 'desc' },
          },
        },
        orderBy: { startAt: 'asc' },
        take: 4,
      }),
      this.prisma.event.findMany({
        where: {
          status: EventStatus.PUBLISHED,
          deletedAt: null,
          endAt: { lt: now },
        },
        include: {
          _count: { select: { registrations: true } },
          galleryItems: {
            where: { status: ContentStatus.PUBLISHED },
            take: 1,
            orderBy: { createdAt: 'desc' },
          },
        },
        orderBy: { startAt: 'desc' },
        take: 3,
      }),
      this.prisma.leadershipProfile.findMany({
        where: { status: ContentStatus.PUBLISHED, isPlaceholder: false },
        orderBy: { sortOrder: 'asc' },
      }),
      this.prisma.memberProfile.count({
        where: { verificationStatus: VerificationStatus.VERIFIED, deletedAt: null },
      }),
      this.prisma.familyProfile.count({ where: { deletedAt: null } }),
      this.prisma.scholarship.count({ where: { isActive: true } }),
      this.prisma.scholarshipApplication.count({
        where: {
          status: { in: [ScholarshipStatus.APPROVED, ScholarshipStatus.DISBURSED] },
        },
      }),
      this.prisma.bloodDonorProfile.count({ where: { isAvailable: true, contactConsent: true } }),
      this.prisma.event.count({ where: { status: EventStatus.PUBLISHED, deletedAt: null } }),
      this.prisma.city.count({ where: { isActive: true } }),
      this.prisma.assistanceRequest.count({
        where: {
          status: {
            in: [
              WelfareStatus.APPROVED,
              WelfareStatus.ASSISTANCE_IN_PROGRESS,
              WelfareStatus.COMPLETED,
              WelfareStatus.CLOSED,
            ],
          },
        },
      }),
      this.prisma.volunteer.count({
        where: { verificationStatus: VerificationStatus.VERIFIED },
      }),
      this.prisma.jobListing.count({
        where: { status: JobListingStatus.PUBLISHED, deletedAt: null },
      }),
      this.prisma.banner.findMany({
        where: {
          status: ContentStatus.PUBLISHED,
          OR: [{ scheduledAt: null }, { scheduledAt: { lte: now } }],
        },
        orderBy: { sortOrder: 'asc' },
      }),
      this.prisma.mediaCategory.findMany({
        orderBy: { sortOrder: 'asc' },
      }),
      this.prisma.galleryMedia.findMany({
        where: { isPublished: true, deletedAt: null, assetScope: 'GALLERY' },
        include: { category: true },
        orderBy: [{ isFeatured: 'desc' }, { createdAt: 'desc' }],
        take: 9,
      }),
      this.prisma.communityPost.findMany({
        where: {
          status: CommunityPostStatus.APPROVED,
          visibility: CommunityPostVisibility.PUBLIC,
          deletedAt: null,
        },
        include: {
          author: {
            select: {
              fullName: true,
              memberNumber: true,
              city: true,
              profilePhotoKey: true,
              privacyPreference: { select: { showInDirectory: true } },
            },
          },
          _count: { select: { likes: true, comments: true } },
        },
        orderBy: [{ isFeatured: 'desc' }, { createdAt: 'desc' }],
        take: 3,
      }),
      this.prisma.liveEvent.findFirst({
        where: { isPublished: true, status: LiveEventStatus.LIVE },
        orderBy: { scheduledStartAt: 'desc' },
      }),
      this.prisma.city.findMany({
        where: { isActive: true },
        orderBy: [{ isFallbackCentral: 'asc' }, { name: 'asc' }],
        take: 8,
        include: {
          assignments: {
            where: { isActive: true },
            orderBy: { departmentCode: 'asc' },
            include: { user: { select: { fullName: true } } },
          },
        },
      }),
      this.prisma.memberProfile.groupBy({
        by: ['cityId'],
        where: {
          verificationStatus: VerificationStatus.VERIFIED,
          deletedAt: null,
          cityId: { not: null },
        },
        _count: { _all: true },
      }),
      this.prisma.jobListing.findMany({
        where: { status: JobListingStatus.PUBLISHED, deletedAt: null },
        orderBy: { createdAt: 'desc' },
        take: 4,
        select: {
          id: true,
          slug: true,
          title: true,
          companyName: true,
          category: true,
          jobType: true,
          locationCity: true,
          experienceRange: true,
          salaryRange: true,
          applicationExpiry: true,
          isRemote: true,
          employer: { select: { companyName: true } },
        },
      }),
      this.prisma.scholarship.findMany({
        where: { isActive: true },
        orderBy: { deadline: 'asc' },
        take: 4,
        select: {
          id: true,
          code: true,
          title: true,
          titleGu: true,
          titleHi: true,
          description: true,
          descriptionGu: true,
          descriptionHi: true,
          eligibility: true,
          amountPerStudent: true,
          academicYear: true,
          deadline: true,
        },
      }),
      this.prisma.convention.findMany({
        where: { status: EventStatus.PUBLISHED },
        orderBy: { startDate: 'desc' },
        take: 2,
        select: {
          id: true,
          slug: true,
          year: true,
          title: true,
          titleGu: true,
          titleHi: true,
          venue: true,
          city: true,
          startDate: true,
        },
      }),
      this.prisma.systemSetting.findMany({
        where: { isPublic: true },
        select: { key: true, value: true },
      }),
      this.getSiteConfigPublic(),
    ]);

    const galleryPreview = await Promise.all(
      galleryPreviewRaw.map(async (m) => {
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
        return {
          ...m,
          mediaUrl,
          thumbnailUrl,
          embedUrl: m.youtubeId
            ? `https://www.youtube-nocookie.com/embed/${m.youtubeId}?rel=0`
            : null,
        };
      }),
    );

    const communitySharePreview = await Promise.all(
      communityShareRaw.map(async (post) => {
        const rawMedia = Array.isArray(post.mediaUrlsJson)
          ? (post.mediaUrlsJson as Array<{ storageKey: string; mimeType: string; fileName: string }>)
          : [];
        const media = await Promise.all(
          rawMedia.slice(0, 1).map(async (m) => ({
            mimeType: m.mimeType,
            fileName: m.fileName,
            url: await this.storageService.getSignedDownloadUrl(m.storageKey, 600),
          })),
        );
        const allowPhoto = Boolean(post.author.privacyPreference?.showInDirectory && post.author.profilePhotoKey);
        const authorPhotoUrl = allowPhoto && post.author.profilePhotoKey
          ? await this.storageService.getSignedDownloadUrl(post.author.profilePhotoKey, 600)
          : null;
        return {
          id: post.id,
          category: post.category,
          title: post.title,
          description: post.description,
          createdAt: post.createdAt,
          _count: post._count,
          media,
          author: {
            fullName: post.author.fullName,
            memberNumber: post.author.memberNumber,
            city: post.author.privacyPreference?.showInDirectory ? post.author.city : null,
            photoUrl: authorPhotoUrl,
          },
        };
      }),
    );

    const memberCountMap = new Map<string, number>();
    for (const row of memberCityCountsRaw) {
      if (row.cityId) memberCountMap.set(row.cityId, row._count._all);
    }

    const cityNetwork = citiesRaw.map((city) => {
      const convenorAssignment =
        city.assignments.find((a) => a.departmentCode === 'ALL') || city.assignments[0] || null;
      const activeDepartments = Array.from(
        new Set(city.assignments.map((a) => a.departmentCode).filter((d) => d !== 'ALL')),
      );
      return {
        id: city.id,
        code: city.code,
        name: city.name,
        state: city.state,
        district: city.district,
        isFallbackCentral: city.isFallbackCentral,
        verifiedMembersCount: memberCountMap.get(city.id) ?? 0,
        convenorName: convenorAssignment?.user?.fullName || null,
        convenorRoleTitle: convenorAssignment?.roleTitle || null,
        teamSize: city.assignments.length,
        activeDepartments,
      };
    });

    const publicSettings: Record<string, string> = {};
    for (const s of publicSettingsRaw) {
      publicSettings[s.key] = s.value;
    }

    const resolvedBanners = await Promise.all(
      banners.map(async (b) => ({
        ...b,
        imageUrl: await this.storageService.refreshSignedUrlIfNeeded(b.imageKey, 3600),
      })),
    );

    const payload = {
      locale,
      stats: {
        verifiedMembersCount,
        familiesCount,
        activeScholarshipsCount: scholarshipsCount,
        scholarshipsAwardedCount,
        availableBloodDonorsCount: donorsCount,
        publishedEventsCount,
        activeCitiesCount,
        approvedWelfareCount,
        activeVolunteersCount,
        publishedJobsCount,
      },
      announcements,
      upcomingEvents: upcomingEventsRaw,
      pastEvents: pastEventsRaw,
      leadership,
      banners: resolvedBanners,
      galleryCategories,
      galleryPreview,
      communitySharePreview,
      activeLiveEvent,
      cityNetwork,
      latestJobs,
      scholarships,
      upcomingConventions,
      publicSettings,
      cmsHomepage: siteConfig.homepage,
      cmsFooter: siteConfig.footer,
      cmsNavigation: siteConfig.navigation,
      cmsSeo: siteConfig.seo,
    };
    return payload;
    } catch (err) {
      const code = (err as { code?: string })?.code;
      const detail = err instanceof Error ? err.message : String(err);
      this.logger.error(
        `getHomepagePayload(locale=${locale}) failed${code ? ` (${code})` : ''}: ${detail.slice(0, 240)}`,
      );
      throw err;
    }
  }

  // ===========================================================================
  // PUBLIC & ADMIN WEBSITE PAGES
  // ===========================================================================

  async getPageBySlug(slug: string, locale: LocaleCode = LocaleCode.en) {
    let page = await this.prisma.page.findUnique({
      where: { slug },
      include: { translations: true },
    });
    if (!page && CORE_PAGE_SEEDS.some((s) => s.slug === slug)) {
      await this.ensureCorePagesSeeded();
      page = await this.prisma.page.findUnique({
        where: { slug },
        include: { translations: true },
      });
    }
    const now = new Date();
    const isScheduledReady = !page?.scheduledAt || page.scheduledAt <= now;
    if (!page || page.status !== ContentStatus.PUBLISHED || !isScheduledReady) {
      throw new NotFoundException('Page not found.');
    }
    const translation =
      page.translations.find((t) => t.locale === locale) ||
      page.translations.find((t) => t.locale === LocaleCode.en) ||
      page.translations[0];
    return {
      id: page.id,
      slug: page.slug,
      pageType: page.pageType,
      cityId: page.cityId,
      cityName: page.cityName,
      isNoIndex: page.isNoIndex,
      ogImageUrl: page.ogImageUrl,
      seoKeywords: page.seoKeywords,
      translation,
      allTranslations: page.translations,
    };
  }

  async listAdminPages(
    actor: AuthUserSummary,
    filters: { status?: string; pageType?: string; cityId?: string; search?: string } = {},
  ) {
    await this.ensureCorePagesSeeded();
    const scope = this.cityRouting.getAdminScope(actor);

    const where: Prisma.PageWhereInput = {};
    if (!scope.isGlobal) {
      where.cityId = { in: scope.allowedCityIds };
    } else if (filters.cityId && filters.cityId !== 'ALL') {
      where.cityId = filters.cityId === 'GLOBAL' ? null : filters.cityId;
    }

    if (filters.status && filters.status !== 'ALL') {
      where.status = filters.status as ContentStatus;
    }
    if (filters.pageType && filters.pageType !== 'ALL') {
      where.pageType = filters.pageType;
    }
    if (filters.search?.trim()) {
      const q = filters.search.trim();
      where.OR = [
        { slug: { contains: q, mode: 'insensitive' } },
        { cityName: { contains: q, mode: 'insensitive' } },
        { translations: { some: { title: { contains: q, mode: 'insensitive' } } } },
      ];
    }

    const pages = await this.prisma.page.findMany({
      where,
      include: { translations: true },
      orderBy: [{ sortOrder: 'asc' }, { updatedAt: 'desc' }],
    });

    const cities = await this.prisma.city.findMany({
      where: scope.isGlobal ? { isActive: true } : { id: { in: scope.allowedCityIds }, isActive: true },
      orderBy: { name: 'asc' },
      select: { id: true, code: true, name: true },
    });

    return { items: pages, cities, isGlobalAdmin: scope.isGlobal };
  }

  async getAdminPageDetail(actor: AuthUserSummary, idOrSlug: string) {
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idOrSlug);
    const page = await this.prisma.page.findFirst({
      where: isUuid ? { id: idOrSlug } : { slug: idOrSlug },
      include: { translations: true },
    });
    if (!page) throw new NotFoundException('CMS page not found.');
    this.assertCanModifyExistingCityContent(actor, page.cityId);

    const revisions = await this.prisma.cmsRevision.findMany({
      where: { entityType: 'PAGE', entityId: page.id },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });

    return { page, revisions };
  }

  async upsertPageAdmin(
    actor: AuthUserSummary,
    body: {
      id?: string;
      slug: string;
      pageType?: 'CORE' | 'CUSTOM';
      cityId?: string | null;
      status?: ContentStatus;
      scheduledAt?: string | null;
      sortOrder?: number;
      isNoIndex?: boolean;
      ogImageUrl?: string | null;
      seoKeywords?: string | null;
      locale?: LocaleCode;
      title: string;
      subtitle?: string;
      bodyHtml?: string;
      bodyMarkdown?: string;
      seoTitle?: string;
      seoDescription?: string;
      sectionsJson?: unknown;
      changeNote?: string;
    },
  ) {
    const normalizedSlug = body.slug
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '');
    if (!normalizedSlug || normalizedSlug.length < 2) {
      throw new BadRequestException('Valid URL slug is required (e.g. community-rules).');
    }

    const existing = body.id
      ? await this.prisma.page.findUnique({ where: { id: body.id } })
      : await this.prisma.page.findUnique({ where: { slug: normalizedSlug } });

    if (existing) {
      this.assertCanModifyExistingCityContent(actor, existing.cityId);
    }

    if (existing && body.id && existing.slug !== normalizedSlug) {
      const slugTaken = await this.prisma.page.findUnique({ where: { slug: normalizedSlug } });
      if (slugTaken) throw new ConflictException('Another page already uses this URL slug.');
    }

    const { cityId, cityName } = await this.resolveCityAssignment(
      actor,
      body.cityId !== undefined ? body.cityId : existing?.cityId,
    );

    const nextStatus = body.status ?? existing?.status ?? ContentStatus.DRAFT;
    await this.assertWorkflowPermission(actor, nextStatus, existing?.status ?? null, cityId);

    const parsedSchedule = body.scheduledAt ? new Date(body.scheduledAt) : null;
    const cleanHtml = this.sanitizeRichHtml(body.bodyHtml);
    const markdownFallback =
      body.bodyMarkdown?.trim() || this.htmlToPlainText(cleanHtml) || body.title.trim();

    const page = existing
      ? await this.prisma.page.update({
          where: { id: existing.id },
          data: {
            slug: normalizedSlug,
            pageType: body.pageType ?? existing.pageType,
            cityId,
            cityName,
            status: nextStatus,
            scheduledAt: parsedSchedule,
            sortOrder: body.sortOrder ?? existing.sortOrder,
            isNoIndex: body.isNoIndex ?? existing.isNoIndex,
            ogImageUrl: body.ogImageUrl !== undefined ? body.ogImageUrl : existing.ogImageUrl,
            seoKeywords: body.seoKeywords !== undefined ? body.seoKeywords : existing.seoKeywords,
            ...(nextStatus === ContentStatus.APPROVED ? { approvedById: actor.id } : {}),
            ...(nextStatus === ContentStatus.PUBLISHED
              ? { publishedById: actor.id, publishedAt: existing.publishedAt ?? new Date() }
              : {}),
          },
        })
      : await this.prisma.page.create({
          data: {
            slug: normalizedSlug,
            pageType: body.pageType ?? 'CUSTOM',
            cityId,
            cityName,
            authorId: actor.id,
            status: nextStatus,
            scheduledAt: parsedSchedule,
            sortOrder: body.sortOrder ?? 10,
            isNoIndex: Boolean(body.isNoIndex),
            ogImageUrl: body.ogImageUrl || null,
            seoKeywords: body.seoKeywords || null,
            ...(nextStatus === ContentStatus.APPROVED ? { approvedById: actor.id } : {}),
            ...(nextStatus === ContentStatus.PUBLISHED
              ? { publishedById: actor.id, publishedAt: new Date() }
              : {}),
          },
        });

    const targetLocale = body.locale || LocaleCode.en;
    await this.prisma.pageTranslation.upsert({
      where: { pageId_locale: { pageId: page.id, locale: targetLocale } },
      update: {
        title: body.title.trim(),
        subtitle: body.subtitle?.trim() || null,
        bodyMarkdown: markdownFallback,
        bodyHtml: cleanHtml ?? `<p>${markdownFallback}</p>`,
        seoTitle: body.seoTitle?.trim() || null,
        seoDescription: body.seoDescription?.trim() || null,
        sectionsJson:
          body.sectionsJson !== undefined
            ? (body.sectionsJson as Prisma.InputJsonValue)
            : undefined,
      },
      create: {
        pageId: page.id,
        locale: targetLocale,
        title: body.title.trim(),
        subtitle: body.subtitle?.trim() || null,
        bodyMarkdown: markdownFallback,
        bodyHtml: cleanHtml ?? `<p>${markdownFallback}</p>`,
        seoTitle: body.seoTitle?.trim() || null,
        seoDescription: body.seoDescription?.trim() || null,
        sectionsJson:
          body.sectionsJson !== undefined
            ? (body.sectionsJson as Prisma.InputJsonValue)
            : undefined,
      },
    });

    const full = await this.prisma.page.findUniqueOrThrow({
      where: { id: page.id },
      include: { translations: true },
    });

    await this.recordRevision({
      entityType: 'PAGE',
      entityId: page.id,
      title: `${body.title.trim()} (${targetLocale.toUpperCase()})`,
      status: page.status,
      snapshotJson: full,
      changeNote: body.changeNote || `Saved page /${normalizedSlug}`,
      actor,
    });

    await this.auditService.log({
      actorId: actor.id,
      action: existing ? 'CMS_PAGE_UPDATED' : 'CMS_PAGE_CREATED',
      entityType: 'Page',
      entityId: page.id,
      metadata: { slug: normalizedSlug, status: page.status, cityName },
    });

    return full;
  }

  async updatePageStatus(
    actor: AuthUserSummary,
    pageId: string,
    body: { status: ContentStatus; changeNote?: string },
  ) {
    const existing = await this.prisma.page.findUnique({ where: { id: pageId } });
    if (!existing) throw new NotFoundException('CMS page not found.');
    this.assertCanModifyExistingCityContent(actor, existing.cityId);
    await this.assertWorkflowPermission(actor, body.status, existing.status, existing.cityId);

    const updated = await this.prisma.page.update({
      where: { id: pageId },
      data: {
        status: body.status,
        ...(body.status === ContentStatus.APPROVED ? { approvedById: actor.id } : {}),
        ...(body.status === ContentStatus.PUBLISHED
          ? { publishedById: actor.id, publishedAt: new Date() }
          : {}),
      },
      include: { translations: true },
    });

    await this.recordRevision({
      entityType: 'PAGE',
      entityId: updated.id,
      title: updated.translations[0]?.title || updated.slug,
      status: updated.status,
      snapshotJson: updated,
      changeNote: body.changeNote || `Workflow status changed to ${body.status}`,
      actor,
    });

    await this.auditService.log({
      actorId: actor.id,
      action: 'CMS_PAGE_STATUS_UPDATED',
      entityType: 'Page',
      entityId: updated.id,
      metadata: { slug: updated.slug, from: existing.status, to: body.status },
    });

    return updated;
  }

  async reorderPages(actor: AuthUserSummary, orderedIds: string[]) {
    const scope = this.cityRouting.getAdminScope(actor);
    if (!scope.isGlobal) {
      throw new ForbiddenException('Only platform administrators can reorder site pages.');
    }
    await this.prisma.$transaction(
      orderedIds.map((id, idx) =>
        this.prisma.page.update({ where: { id }, data: { sortOrder: idx + 1 } }),
      ),
    );
    await this.auditService.log({
      actorId: actor.id,
      action: 'CMS_PAGES_REORDERED',
      entityType: 'Page',
      entityId: 'reorder',
      metadata: { count: orderedIds.length },
    });
    return { reordered: true };
  }

  async deletePage(actor: AuthUserSummary, pageId: string) {
    const existing = await this.prisma.page.findUnique({ where: { id: pageId } });
    if (!existing) throw new NotFoundException('CMS page not found.');
    this.assertCanModifyExistingCityContent(actor, existing.cityId);
    if (existing.pageType === 'CORE') {
      throw new BadRequestException(
        'Core platform pages cannot be permanently deleted. Change status to Archived/Draft instead.',
      );
    }
    await this.prisma.page.delete({ where: { id: pageId } });
    await this.auditService.log({
      actorId: actor.id,
      action: 'CMS_PAGE_DELETED',
      entityType: 'Page',
      entityId: pageId,
      metadata: { slug: existing.slug },
    });
    return { deleted: true };
  }

  async upsertPageTranslation(
    body: {
      slug: string;
      locale: LocaleCode;
      title: string;
      subtitle?: string;
      bodyMarkdown: string;
      status?: ContentStatus;
    },
    actor?: AuthUserSummary,
  ) {
    if (actor) {
      return this.upsertPageAdmin(actor, body);
    }
    const page = await this.prisma.page.upsert({
      where: { slug: body.slug },
      update: { status: body.status ?? ContentStatus.PUBLISHED },
      create: { slug: body.slug, status: body.status ?? ContentStatus.PUBLISHED },
    });
    return this.prisma.pageTranslation.upsert({
      where: { pageId_locale: { pageId: page.id, locale: body.locale } },
      update: {
        title: body.title,
        subtitle: body.subtitle,
        bodyMarkdown: body.bodyMarkdown,
      },
      create: {
        pageId: page.id,
        locale: body.locale,
        title: body.title,
        subtitle: body.subtitle,
        bodyMarkdown: body.bodyMarkdown,
      },
    });
  }

  // ===========================================================================
  // NEWS, ANNOUNCEMENTS, ARTICLES, STORIES, UPDATES & NOTICES (CITY-SCOPED)
  // ===========================================================================

  async listAnnouncements(
    includeAll = false,
    cityId?: string,
    category?: string,
    search?: string,
  ) {
    const now = new Date();
    const where: Prisma.AnnouncementWhereInput = {};
    if (!includeAll) {
      where.status = ContentStatus.PUBLISHED;
      where.OR = [{ scheduledAt: null }, { scheduledAt: { lte: now } }];
    }
    if (cityId && cityId !== 'ALL') {
      where.cityId = cityId === 'GLOBAL' ? null : cityId;
    }
    if (category && category !== 'ALL') {
      where.category = category;
    }
    if (search?.trim()) {
      const q = search.trim();
      where.AND = [
        {
          OR: [
            { titleEn: { contains: q, mode: 'insensitive' } },
            { titleGu: { contains: q, mode: 'insensitive' } },
            { titleHi: { contains: q, mode: 'insensitive' } },
            { bodyEn: { contains: q, mode: 'insensitive' } },
            { cityName: { contains: q, mode: 'insensitive' } },
          ],
        },
      ];
    }

    return this.prisma.announcement.findMany({
      where,
      orderBy: [{ isPinned: 'desc' }, { sortOrder: 'asc' }, { publishedAt: 'desc' }, { createdAt: 'desc' }],
    });
  }

  async listAdminAnnouncements(
    actor: AuthUserSummary,
    filters: { cityId?: string; category?: string; status?: string; search?: string } = {},
  ) {
    const scope = this.cityRouting.getAdminScope(actor, CityDepartmentCode.NEWS);
    const where: Prisma.AnnouncementWhereInput = {};

    if (!scope.isGlobal) {
      where.cityId = { in: scope.allowedCityIds };
    } else if (filters.cityId && filters.cityId !== 'ALL') {
      where.cityId = filters.cityId === 'GLOBAL' ? null : filters.cityId;
    }

    if (filters.category && filters.category !== 'ALL') {
      where.category = filters.category;
    }
    if (filters.status && filters.status !== 'ALL') {
      where.status = filters.status as ContentStatus;
    }
    if (filters.search?.trim()) {
      const q = filters.search.trim();
      where.OR = [
        { slug: { contains: q, mode: 'insensitive' } },
        { titleEn: { contains: q, mode: 'insensitive' } },
        { cityName: { contains: q, mode: 'insensitive' } },
      ];
    }

    const [items, cities] = await Promise.all([
      this.prisma.announcement.findMany({
        where,
        orderBy: [{ isPinned: 'desc' }, { sortOrder: 'asc' }, { updatedAt: 'desc' }],
      }),
      this.prisma.city.findMany({
        where: scope.isGlobal ? { isActive: true } : { id: { in: scope.allowedCityIds }, isActive: true },
        orderBy: { name: 'asc' },
        select: { id: true, code: true, name: true },
      }),
    ]);

    return { items, cities, isGlobalAdmin: scope.isGlobal };
  }

  async getAdminAnnouncementDetail(actor: AuthUserSummary, id: string) {
    const item = await this.prisma.announcement.findUnique({ where: { id } });
    if (!item) throw new NotFoundException('Content item not found.');
    this.assertCanModifyExistingCityContent(actor, item.cityId);

    const revisions = await this.prisma.cmsRevision.findMany({
      where: { entityType: 'ANNOUNCEMENT', entityId: item.id },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
    return { item, revisions };
  }

  async createAnnouncement(
    body: {
      slug?: string;
      titleEn: string;
      titleGu?: string;
      titleHi?: string;
      bodyEn: string;
      bodyGu?: string;
      bodyHi?: string;
      category?: string;
      cityId?: string | null;
      cityName?: string | null;
      imageUrl?: string | null;
      documentUrl?: string | null;
      documentName?: string | null;
      sortOrder?: number;
      isPinned?: boolean;
      showInBar?: boolean;
      status?: ContentStatus;
      scheduledAt?: string | null;
      changeNote?: string;
    },
    actor?: AuthUserSummary,
  ) {
    let resolvedCityId = body.cityId || null;
    let resolvedCityName = body.cityName || null;

    if (actor) {
      const resolved = await this.resolveCityAssignment(actor, resolvedCityId);
      resolvedCityId = resolved.cityId;
      resolvedCityName = resolved.cityName;
      await this.assertWorkflowPermission(
        actor,
        body.status ?? ContentStatus.PUBLISHED,
        null,
        resolvedCityId,
      );
    }

    const slugBase = (
      body.slug?.trim() ||
      `${body.titleEn}-${Date.now().toString(36)}`
    )
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '');

    const status = body.status ?? ContentStatus.PUBLISHED;
    const scheduledAt = body.scheduledAt ? new Date(body.scheduledAt) : null;

    const cleanBodyEn = this.sanitizeRichHtml(body.bodyEn) || '';
    const cleanBodyGu = this.sanitizeRichHtml(body.bodyGu);
    const cleanBodyHi = this.sanitizeRichHtml(body.bodyHi);

    const created = await this.prisma.announcement.create({
      data: {
        slug: slugBase,
        titleEn: body.titleEn.trim(),
        titleGu: body.titleGu?.trim() || body.titleEn.trim(),
        titleHi: body.titleHi?.trim() || body.titleEn.trim(),
        bodyEn: cleanBodyEn,
        bodyGu: cleanBodyGu ?? cleanBodyEn,
        bodyHi: cleanBodyHi ?? cleanBodyEn,
        category: body.category || 'ANNOUNCEMENT',
        cityId: resolvedCityId,
        cityName: resolvedCityName,
        authorId: actor?.id || null,
        approvedById: status === ContentStatus.APPROVED ? actor?.id || null : null,
        publishedById: status === ContentStatus.PUBLISHED ? actor?.id || null : null,
        imageUrl: sanitizeSafeUrl(body.imageUrl),
        documentUrl: sanitizeSafeUrl(body.documentUrl),
        documentName: body.documentName?.trim() || null,
        sortOrder: body.sortOrder ?? 0,
        isPinned: Boolean(body.isPinned),
        showInBar: Boolean(body.showInBar),
        status,
        scheduledAt,
        publishedAt: status === ContentStatus.PUBLISHED ? new Date() : null,
      },
    });

    if (actor) {
      await this.recordRevision({
        entityType: 'ANNOUNCEMENT',
        entityId: created.id,
        title: created.titleEn,
        status: created.status,
        snapshotJson: created,
        changeNote: body.changeNote || `Created ${created.category}`,
        actor,
      });
      await this.auditService.log({
        actorId: actor.id,
        action: 'CMS_CONTENT_CREATED',
        entityType: 'Announcement',
        entityId: created.id,
        metadata: { category: created.category, cityName: created.cityName, status: created.status },
      });
    }

    return created;
  }

  async updateAnnouncement(
    actor: AuthUserSummary,
    id: string,
    body: {
      titleEn?: string;
      titleGu?: string;
      titleHi?: string;
      bodyEn?: string;
      bodyGu?: string;
      bodyHi?: string;
      category?: string;
      cityId?: string | null;
      imageUrl?: string | null;
      documentUrl?: string | null;
      documentName?: string | null;
      sortOrder?: number;
      isPinned?: boolean;
      showInBar?: boolean;
      status?: ContentStatus;
      scheduledAt?: string | null;
      changeNote?: string;
    },
  ) {
    const existing = await this.prisma.announcement.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Content item not found.');
    this.assertCanModifyExistingCityContent(actor, existing.cityId);

    const nextCity =
      body.cityId !== undefined
        ? await this.resolveCityAssignment(actor, body.cityId)
        : { cityId: existing.cityId, cityName: existing.cityName };

    const nextStatus = body.status ?? existing.status;
    await this.assertWorkflowPermission(actor, nextStatus, existing.status, nextCity.cityId);

    const updated = await this.prisma.announcement.update({
      where: { id },
      data: {
        titleEn: body.titleEn?.trim() ?? existing.titleEn,
        titleGu: body.titleGu?.trim() ?? existing.titleGu,
        titleHi: body.titleHi?.trim() ?? existing.titleHi,
        bodyEn:
          body.bodyEn !== undefined
            ? this.sanitizeRichHtml(body.bodyEn) ?? ''
            : existing.bodyEn,
        bodyGu:
          body.bodyGu !== undefined
            ? this.sanitizeRichHtml(body.bodyGu) ?? ''
            : existing.bodyGu,
        bodyHi:
          body.bodyHi !== undefined
            ? this.sanitizeRichHtml(body.bodyHi) ?? ''
            : existing.bodyHi,
        category: body.category ?? existing.category,
        cityId: nextCity.cityId,
        cityName: nextCity.cityName,
        imageUrl:
          body.imageUrl !== undefined ? sanitizeSafeUrl(body.imageUrl) : existing.imageUrl,
        documentUrl:
          body.documentUrl !== undefined ? sanitizeSafeUrl(body.documentUrl) : existing.documentUrl,
        documentName:
          body.documentName !== undefined
            ? body.documentName?.trim() || null
            : existing.documentName,
        sortOrder: body.sortOrder ?? existing.sortOrder,
        isPinned: body.isPinned ?? existing.isPinned,
        showInBar: body.showInBar ?? existing.showInBar,
        status: nextStatus,
        scheduledAt:
          body.scheduledAt !== undefined
            ? body.scheduledAt
              ? new Date(body.scheduledAt)
              : null
            : existing.scheduledAt,
        ...(nextStatus === ContentStatus.APPROVED ? { approvedById: actor.id } : {}),
        ...(nextStatus === ContentStatus.PUBLISHED
          ? { publishedById: actor.id, publishedAt: existing.publishedAt ?? new Date() }
          : {}),
      },
    });

    await this.recordRevision({
      entityType: 'ANNOUNCEMENT',
      entityId: updated.id,
      title: updated.titleEn,
      status: updated.status,
      snapshotJson: updated,
      changeNote: body.changeNote || `Updated ${updated.category}`,
      actor,
    });

    await this.auditService.log({
      actorId: actor.id,
      action: 'CMS_CONTENT_UPDATED',
      entityType: 'Announcement',
      entityId: updated.id,
      metadata: { category: updated.category, cityName: updated.cityName, status: updated.status },
    });

    return updated;
  }

  async deleteAnnouncement(actor: AuthUserSummary, id: string) {
    const existing = await this.prisma.announcement.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Content item not found.');
    this.assertCanModifyExistingCityContent(actor, existing.cityId);

    await this.prisma.announcement.delete({ where: { id } });
    await this.auditService.log({
      actorId: actor.id,
      action: 'CMS_CONTENT_DELETED',
      entityType: 'Announcement',
      entityId: id,
      metadata: { title: existing.titleEn, cityName: existing.cityName },
    });
    return { deleted: true };
  }

  // ===========================================================================
  // HOMEPAGE BANNERS, FOOTER, NAVIGATION, SEO & WORKFLOW
  // ===========================================================================

  async getAdminHomepage(actor: AuthUserSummary) {
    const scope = this.cityRouting.getAdminScope(actor);
    const [config, banners, workflow, revisions] = await Promise.all([
      this.getSiteJson<CmsHomepageConfig>(SITE_KEYS.HOMEPAGE, DEFAULT_HOMEPAGE_CONFIG),
      this.prisma.banner.findMany({
        where: scope.isGlobal ? {} : { cityId: { in: scope.allowedCityIds } },
        orderBy: { sortOrder: 'asc' },
      }),
      this.getWorkflowConfig(),
      this.prisma.cmsRevision.findMany({
        where: { entityType: 'SITE_CONFIG', entityId: SITE_KEYS.HOMEPAGE },
        orderBy: { createdAt: 'desc' },
        take: 15,
      }),
    ]);
    return { config, banners, workflow, revisions, isGlobalAdmin: scope.isGlobal };
  }

  async saveHomepageConfig(actor: AuthUserSummary, body: Partial<CmsHomepageConfig>) {
    if (!this.cityRouting.getAdminScope(actor).isGlobal) {
      throw new ForbiddenException('Only Super Admin or Main Admin can update Homepage config.');
    }
    const curr = await this.getSiteJson<CmsHomepageConfig>(
      SITE_KEYS.HOMEPAGE,
      DEFAULT_HOMEPAGE_CONFIG,
    );
    const merged: CmsHomepageConfig = {
      ...curr,
      ...body,
      heroImageUrl:
        body.heroImageUrl !== undefined
          ? sanitizeSafeUrl(body.heroImageUrl) || ''
          : curr.heroImageUrl,
      primaryCtaUrl:
        body.primaryCtaUrl !== undefined
          ? sanitizeSafeUrl(body.primaryCtaUrl) || '/'
          : curr.primaryCtaUrl,
      secondaryCtaUrl:
        body.secondaryCtaUrl !== undefined
          ? sanitizeSafeUrl(body.secondaryCtaUrl) || '/'
          : curr.secondaryCtaUrl,
      introImageUrl:
        body.introImageUrl !== undefined
          ? sanitizeSafeUrl(body.introImageUrl) || ''
          : curr.introImageUrl,
      ctaBannerButtonUrl:
        body.ctaBannerButtonUrl !== undefined
          ? sanitizeSafeUrl(body.ctaBannerButtonUrl) || '/'
          : curr.ctaBannerButtonUrl,
    };
    return this.saveSiteJson(SITE_KEYS.HOMEPAGE, merged, actor, 'Homepage Settings');
  }

  async upsertBanner(
    actor: AuthUserSummary,
    body: {
      id?: string;
      key?: string;
      sectionType?: string;
      cityId?: string | null;
      titleEn: string;
      titleGu?: string;
      titleHi?: string;
      subtitleEn?: string;
      subtitleGu?: string;
      subtitleHi?: string;
      ctaLabelEn?: string | null;
      ctaLabelGu?: string | null;
      ctaLabelHi?: string | null;
      ctaUrl?: string | null;
      imageKey?: string | null;
      sortOrder?: number;
      status?: ContentStatus;
      scheduledAt?: string | null;
    },
  ) {
    const existing = body.id
      ? await this.prisma.banner.findUnique({ where: { id: body.id } })
      : null;
    if (existing) {
      this.assertCanModifyExistingCityContent(actor, existing.cityId);
    }
    const { cityId } = await this.resolveCityAssignment(
      actor,
      body.cityId !== undefined ? body.cityId : existing?.cityId,
    );
    const status = body.status ?? existing?.status ?? ContentStatus.PUBLISHED;
    await this.assertWorkflowPermission(actor, status, existing?.status ?? null, cityId);

    const data = {
      key:
        body.key?.trim() ||
        existing?.key ||
        `banner-${Date.now().toString(36)}`,
      sectionType: body.sectionType || existing?.sectionType || 'HERO',
      cityId,
      titleEn: body.titleEn.trim(),
      titleGu: body.titleGu?.trim() || body.titleEn.trim(),
      titleHi: body.titleHi?.trim() || body.titleEn.trim(),
      subtitleEn: body.subtitleEn?.trim() || '',
      subtitleGu: body.subtitleGu?.trim() || body.subtitleEn?.trim() || '',
      subtitleHi: body.subtitleHi?.trim() || body.subtitleEn?.trim() || '',
      ctaLabelEn: body.ctaLabelEn?.trim() || null,
      ctaLabelGu: body.ctaLabelGu?.trim() || null,
      ctaLabelHi: body.ctaLabelHi?.trim() || null,
      ctaUrl: sanitizeSafeUrl(body.ctaUrl),
      imageKey: body.imageKey !== undefined ? body.imageKey : existing?.imageKey || null,
      sortOrder: body.sortOrder ?? existing?.sortOrder ?? 1,
      status,
      scheduledAt:
        body.scheduledAt !== undefined
          ? body.scheduledAt
            ? new Date(body.scheduledAt)
            : null
          : existing?.scheduledAt || null,
    };

    const banner = existing
      ? await this.prisma.banner.update({ where: { id: existing.id }, data })
      : await this.prisma.banner.create({ data });

    await this.auditService.log({
      actorId: actor.id,
      action: existing ? 'CMS_BANNER_UPDATED' : 'CMS_BANNER_CREATED',
      entityType: 'Banner',
      entityId: banner.id,
      metadata: { key: banner.key, status: banner.status },
    });
    return banner;
  }

  async deleteBanner(actor: AuthUserSummary, id: string) {
    const existing = await this.prisma.banner.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Banner not found.');
    this.assertCanModifyExistingCityContent(actor, existing.cityId);
    await this.prisma.banner.delete({ where: { id } });
    return { deleted: true };
  }

  getFooterConfig() {
    return this.getSiteJson<CmsFooterConfig>(SITE_KEYS.FOOTER, DEFAULT_FOOTER_CONFIG);
  }

  async saveFooterConfig(actor: AuthUserSummary, body: Partial<CmsFooterConfig>) {
    if (!this.cityRouting.getAdminScope(actor).isGlobal) {
      throw new ForbiddenException('Only platform administrators can update Footer settings.');
    }
    const curr = await this.getFooterConfig();
    const cleanUsefulLinks = Array.isArray(body.usefulLinks)
      ? body.usefulLinks
          .filter((l) => l && typeof l.label === 'string' && typeof l.href === 'string')
          .map((l) => ({
            label: l.label.trim().slice(0, 80),
            href: sanitizeSafeUrl(l.href) || '#',
          }))
      : curr.usefulLinks;
    const cleanSocialLinks = body.socialLinks
      ? {
          facebook: sanitizeSafeUrl(body.socialLinks.facebook) || '',
          instagram: sanitizeSafeUrl(body.socialLinks.instagram) || '',
          youtube: sanitizeSafeUrl(body.socialLinks.youtube) || '',
          twitter: sanitizeSafeUrl(body.socialLinks.twitter) || '',
          linkedin: sanitizeSafeUrl(body.socialLinks.linkedin) || '',
          whatsapp: sanitizeSafeUrl(body.socialLinks.whatsapp) || '',
        }
      : curr.socialLinks;
    return this.saveSiteJson(
      SITE_KEYS.FOOTER,
      { ...curr, ...body, usefulLinks: cleanUsefulLinks, socialLinks: cleanSocialLinks },
      actor,
      'Footer Settings',
    );
  }

  getNavigationConfig() {
    return this.getSiteJson<CmsNavigationConfig>(SITE_KEYS.NAVIGATION, DEFAULT_NAVIGATION_CONFIG);
  }

  async saveNavigationConfig(actor: AuthUserSummary, body: Partial<CmsNavigationConfig>) {
    if (!this.cityRouting.getAdminScope(actor).isGlobal) {
      throw new ForbiddenException('Only platform administrators can update Navigation settings.');
    }
    const curr = await this.getNavigationConfig();
    const cleanCustomLinks = Array.isArray(body.customLinks)
      ? body.customLinks
          .filter((l) => l && typeof l.label === 'string' && typeof l.href === 'string')
          .map((l) => ({
            ...l,
            label: l.label.trim().slice(0, 80),
            href: sanitizeSafeUrl(l.href) || '#',
          }))
      : curr.customLinks;
    return this.saveSiteJson(
      SITE_KEYS.NAVIGATION,
      { ...curr, ...body, customLinks: cleanCustomLinks },
      actor,
      'Navigation Settings',
    );
  }

  getSeoConfig() {
    return this.getSiteJson<CmsSeoConfig>(SITE_KEYS.SEO, DEFAULT_SEO_CONFIG);
  }

  async saveSeoConfig(actor: AuthUserSummary, body: Partial<CmsSeoConfig>) {
    if (!this.cityRouting.getAdminScope(actor).isGlobal) {
      throw new ForbiddenException('Only platform administrators can update SEO settings.');
    }
    const curr = await this.getSeoConfig();
    return this.saveSiteJson(SITE_KEYS.SEO, { ...curr, ...body }, actor, 'SEO Settings');
  }

  getWorkflowConfig() {
    return this.getSiteJson<CmsWorkflowConfig>(SITE_KEYS.WORKFLOW, DEFAULT_WORKFLOW_CONFIG);
  }

  async saveWorkflowConfig(actor: AuthUserSummary, body: Partial<CmsWorkflowConfig>) {
    if (!actor.roles.includes(RoleCode.SUPER_ADMIN) && !actor.roles.includes(RoleCode.MAIN_ADMIN)) {
      throw new ForbiddenException(
        'Only Super Admin or Main Admin can update CMS approval workflow rules.',
      );
    }
    const curr = await this.getWorkflowConfig();
    return this.saveSiteJson(
      SITE_KEYS.WORKFLOW,
      { ...curr, ...body },
      actor,
      'Publishing Workflow Policy',
    );
  }

  // ===========================================================================
  // MEDIA & DOCUMENT ASSETS MANAGEMENT
  // ===========================================================================

  async listAdminMediaAssets(
    actor: AuthUserSummary,
    filters: { assetScope?: string; mediaKind?: string; cityId?: string; search?: string } = {},
  ) {
    const scope = this.cityRouting.getAdminScope(actor);
    const where: Prisma.GalleryMediaWhereInput = { deletedAt: null };

    if (!scope.isGlobal) {
      where.cityId = { in: scope.allowedCityIds };
    } else if (filters.cityId && filters.cityId !== 'ALL') {
      where.cityId = filters.cityId === 'GLOBAL' ? null : filters.cityId;
    }

    if (filters.assetScope && filters.assetScope !== 'ALL') {
      where.assetScope = filters.assetScope;
    }
    if (filters.mediaKind && filters.mediaKind !== 'ALL') {
      where.mediaKind = filters.mediaKind as MediaKind;
    }
    if (filters.search?.trim()) {
      const q = filters.search.trim();
      where.OR = [
        { titleEn: { contains: q, mode: 'insensitive' } },
        { descriptionEn: { contains: q, mode: 'insensitive' } },
      ];
    }

    const items = await this.prisma.galleryMedia.findMany({
      where,
      include: { category: true },
      orderBy: [{ createdAt: 'desc' }],
      take: 100,
    });

    const signed = await Promise.all(
      items.map(async (item) => ({
        ...item,
        signedUrl: item.storageKey
          ? await this.storageService.getSignedDownloadUrl(item.storageKey, 3600)
          : item.externalUrl,
      })),
    );

    const cities = await this.prisma.city.findMany({
      where: scope.isGlobal ? { isActive: true } : { id: { in: scope.allowedCityIds }, isActive: true },
      orderBy: { name: 'asc' },
      select: { id: true, name: true },
    });

    return { items: signed, cities, isGlobalAdmin: scope.isGlobal };
  }

  async uploadCmsAsset(
    actor: AuthUserSummary,
    file: Express.Multer.File,
    meta: {
      titleEn?: string;
      descriptionEn?: string;
      assetScope?: string;
      mediaKind?: string;
      cityId?: string | null;
      externalUrl?: string;
    },
  ) {
    this.storageService.validateUpload(file);
    if (file.mimetype.startsWith('image/')) {
      this.storageService.inspectAndValidateImage(file.buffer, file.mimetype, {
        minWidth: 1,
        minHeight: 1,
      });
    }

    const { cityId } = await this.resolveCityAssignment(actor, meta.cityId || null);

    const safeScopeFolder = (meta.assetScope || 'CMS_MEDIA')
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '') || 'cms_media';
    const folder = `cms/${safeScopeFolder}`;
    const uploaded = await this.storageService.uploadPrivate(folder, file);
    const signedUrl = await this.storageService.getSignedDownloadUrl(uploaded.storageKey, 3600);

    const category =
      (await this.prisma.mediaCategory.findFirst({ orderBy: { sortOrder: 'asc' } })) ||
      (await this.prisma.mediaCategory.create({
        data: {
          slug: 'community-events',
          nameEn: 'Community Media',
          nameGu: 'સમાજ મીડિયા',
          nameHi: 'सामुदायिक मीडिया',
        },
      }));

    let derivedKind: MediaKind = MediaKind.IMAGE;
    if (meta.mediaKind && Object.values(MediaKind).includes(meta.mediaKind as MediaKind)) {
      derivedKind = meta.mediaKind as MediaKind;
    } else if (file.mimetype === 'application/pdf') {
      derivedKind = MediaKind.PDF;
    } else if (file.mimetype.includes('word')) {
      derivedKind = MediaKind.DOCUMENT;
    } else if (file.mimetype.startsWith('video/')) {
      derivedKind = MediaKind.VIDEO_UPLOAD;
    }

    const record = await this.prisma.galleryMedia.create({
      data: {
        categoryId: category.id,
        mediaKind: derivedKind,
        assetScope: meta.assetScope || 'CMS_MEDIA',
        cityId,
        titleEn: (meta.titleEn?.trim() || file.originalname).slice(0, 160),
        descriptionEn: meta.descriptionEn?.trim() || null,
        storageKey: uploaded.storageKey,
        externalUrl: sanitizeSafeUrl(meta.externalUrl),
        youtubeId: meta.externalUrl ? extractYouTubeVideoId(meta.externalUrl) : null,
        isPublished: true,
        publishedAt: new Date(),
        uploadedById: actor.id,
      },
    });

    await this.auditService.log({
      actorId: actor.id,
      action: 'CMS_MEDIA_UPLOADED',
      entityType: 'GalleryMedia',
      entityId: record.id,
      metadata: {
        title: record.titleEn,
        mediaKind: record.mediaKind,
        assetScope: record.assetScope,
        cityId,
      },
    });

    return { ...record, signedUrl };
  }

  async deleteCmsAsset(actor: AuthUserSummary, id: string) {
    const existing = await this.prisma.galleryMedia.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Media asset not found.');
    this.assertCanModifyExistingCityContent(actor, existing.cityId);

    await this.prisma.galleryMedia.update({
      where: { id },
      data: { deletedAt: new Date(), isPublished: false },
    });
    if (existing.storageKey) {
      await this.storageService.deleteObject(existing.storageKey);
    }
    await this.auditService.log({
      actorId: actor.id,
      action: 'CMS_MEDIA_DELETED',
      entityType: 'GalleryMedia',
      entityId: id,
    });
    return { deleted: true };
  }

  async getAdminCmsDashboard(actor: AuthUserSummary) {
    await this.ensureCorePagesSeeded();
    const scope = this.cityRouting.getAdminScope(actor);
    const cityFilter = scope.isGlobal ? {} : { cityId: { in: scope.allowedCityIds } };

    const [
      totalPages,
      publishedPages,
      draftPages,
      reviewPages,
      approvedPages,
      totalNews,
      publishedNews,
      mediaCount,
      bannersCount,
      recentRevisions,
      workflow,
      cities,
    ] = await Promise.all([
      this.prisma.page.count({ where: cityFilter }),
      this.prisma.page.count({ where: { ...cityFilter, status: ContentStatus.PUBLISHED } }),
      this.prisma.page.count({ where: { ...cityFilter, status: ContentStatus.DRAFT } }),
      this.prisma.page.count({
        where: { ...cityFilter, status: ContentStatus.PENDING_APPROVAL },
      }),
      this.prisma.page.count({ where: { ...cityFilter, status: ContentStatus.APPROVED } }),
      this.prisma.announcement.count({ where: cityFilter }),
      this.prisma.announcement.count({
        where: { ...cityFilter, status: ContentStatus.PUBLISHED },
      }),
      this.prisma.galleryMedia.count({ where: { deletedAt: null, ...cityFilter } }),
      this.prisma.banner.count({ where: cityFilter }),
      this.prisma.cmsRevision.findMany({
        orderBy: { createdAt: 'desc' },
        take: 12,
      }),
      this.getWorkflowConfig(),
      this.prisma.city.findMany({
        where: scope.isGlobal ? { isActive: true } : { id: { in: scope.allowedCityIds }, isActive: true },
        orderBy: { name: 'asc' },
        select: { id: true, code: true, name: true },
      }),
    ]);

    return {
      isGlobalAdmin: scope.isGlobal,
      allowedCityIds: scope.allowedCityIds,
      cities,
      stats: {
        totalPages,
        publishedPages,
        draftPages,
        reviewPages,
        approvedPages,
        totalNews,
        publishedNews,
        mediaCount,
        bannersCount,
      },
      workflow,
      recentRevisions,
    };
  }

  async listRevisions(entityType?: string, entityId?: string) {
    return this.prisma.cmsRevision.findMany({
      where: {
        ...(entityType ? { entityType } : {}),
        ...(entityId ? { entityId } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 40,
    });
  }

  async listLeadership(includeAll = false) {
    return this.prisma.leadershipProfile.findMany({
      where: includeAll ? {} : { status: ContentStatus.PUBLISHED, isPlaceholder: false },
      orderBy: { sortOrder: 'asc' },
    });
  }

  async upsertLeadership(body: {
    id?: string;
    fullName: string;
    designationEn: string;
    designationGu: string;
    designationHi: string;
    bioEn?: string;
    bioGu?: string;
    bioHi?: string;
    city?: string;
    photoUrl?: string;
    category?: string;
    status?: ContentStatus;
    sortOrder?: number;
    isPlaceholder?: boolean;
  }) {
    const cleanData = {
      fullName: body.fullName.trim(),
      designationEn: body.designationEn.trim(),
      designationGu: body.designationGu?.trim() || body.designationEn.trim(),
      designationHi: body.designationHi?.trim() || body.designationEn.trim(),
      bioEn: body.bioEn?.trim() || null,
      bioGu: body.bioGu?.trim() || null,
      bioHi: body.bioHi?.trim() || null,
      city: body.city?.trim() || null,
      photoUrl: sanitizeSafeUrl(body.photoUrl),
      category: body.category?.trim() || 'OFFICE_BEARER',
      status: body.status || ContentStatus.PUBLISHED,
      sortOrder: body.sortOrder ?? 0,
      isPlaceholder: body.isPlaceholder ?? false,
    };
    if (body.id) {
      return this.prisma.leadershipProfile.update({
        where: { id: body.id },
        data: cleanData,
      });
    }
    return this.prisma.leadershipProfile.create({
      data: cleanData,
    });
  }

  async listGallery(includeAll = false) {
    return this.prisma.galleryItem.findMany({
      where: includeAll ? {} : { status: ContentStatus.PUBLISHED },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createGalleryItem(body: {
    titleEn: string;
    titleGu?: string;
    titleHi?: string;
    category: string;
    imageUrl: string;
    eventId?: string;
  }) {
    const cleanImageUrl = sanitizeSafeUrl(body.imageUrl);
    if (!cleanImageUrl) {
      throw new BadRequestException('Valid image URL is required.');
    }
    return this.prisma.galleryItem.create({
      data: {
        titleEn: body.titleEn.trim(),
        titleGu: body.titleGu?.trim() || body.titleEn.trim(),
        titleHi: body.titleHi?.trim() || body.titleEn.trim(),
        category: body.category.trim(),
        imageUrl: cleanImageUrl,
        eventId: body.eventId?.trim() || null,
        status: ContentStatus.PUBLISHED,
      },
    });
  }

  async deleteLeadership(id: string) {
    await this.prisma.leadershipProfile.delete({ where: { id } });
    return { deleted: true };
  }

  async listContactInquiriesAdmin(filters: { status?: string; search?: string } = {}) {
    const where: Prisma.ContactInquiryWhereInput = {};
    if (filters.status && filters.status !== 'ALL') {
      where.status = filters.status;
    }
    if (filters.search?.trim()) {
      const q = filters.search.trim();
      where.OR = [
        { fullName: { contains: q, mode: 'insensitive' } },
        { email: { contains: q, mode: 'insensitive' } },
        { subject: { contains: q, mode: 'insensitive' } },
        { message: { contains: q, mode: 'insensitive' } },
        { cityName: { contains: q, mode: 'insensitive' } },
      ];
    }
    return this.prisma.contactInquiry.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
  }

  async updateContactInquiryAdmin(
    actor: AuthUserSummary,
    id: string,
    body: { status: string; adminNote?: string },
  ) {
    const existing = await this.prisma.contactInquiry.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Contact inquiry not found.');
    const updated = await this.prisma.contactInquiry.update({
      where: { id },
      data: {
        status: body.status,
        adminNote: body.adminNote !== undefined ? body.adminNote.trim() : existing.adminNote,
        respondedById: actor.id,
        respondedAt: new Date(),
      },
    });
    await this.auditService.log({
      actorId: actor.id,
      action: 'CONTACT_INQUIRY_UPDATED',
      entityType: 'ContactInquiry',
      entityId: id,
      metadata: { status: body.status, email: existing.email },
    });
    return updated;
  }

  async submitContactInquiry(body: unknown) {
    const parsed = contactMessageSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: 'Validation failed',
        errors: parsed.error.flatten().fieldErrors,
      });
    }
    const { consent: _, ...data } = parsed.data;
    return this.prisma.contactInquiry.create({ data });
  }
}
