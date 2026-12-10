export interface HomepageEventItem {
  [key: string]: unknown;
  id: string;
  slug: string;
  category: string;
  title: string;
  titleGu?: string | null;
  titleHi?: string | null;
  description: string;
  descriptionGu?: string | null;
  descriptionHi?: string | null;
  venue: string;
  city: string;
  startAt: string;
  endAt: string;
  isRegistrationOpen?: boolean;
  _count?: { registrations: number };
  galleryItems?: Array<{ id: string; imageUrl?: string | null }>;
}

export interface HomepageGalleryItem {
  [key: string]: unknown;
  id: string;
  mediaKind: string;
  titleEn: string;
  titleGu?: string | null;
  titleHi?: string | null;
  descriptionEn?: string | null;
  descriptionGu?: string | null;
  descriptionHi?: string | null;
  mediaUrl?: string | null;
  thumbnailUrl?: string | null;
  embedUrl?: string | null;
  eventDate?: string | null;
  isFeatured?: boolean;
  category?: {
    id: string;
    slug: string;
    nameEn: string;
    nameGu: string;
    nameHi: string;
  };
}

export interface HomepageCityNode {
  id: string;
  code: string;
  name: string;
  state: string;
  district?: string | null;
  isFallbackCentral: boolean;
  verifiedMembersCount: number;
  convenorName: string | null;
  convenorRoleTitle: string | null;
  teamSize: number;
  activeDepartments: string[];
}

export interface HomepageJobItem {
  id: string;
  slug?: string | null;
  title: string;
  companyName?: string | null;
  category: string;
  jobType: string;
  locationCity: string;
  experienceRange?: string | null;
  salaryRange?: string | null;
  applicationExpiry?: string | null;
  isRemote: boolean;
  employer?: { companyName: string };
}

export interface HomepageScholarshipItem {
  [key: string]: unknown;
  id: string;
  code: string;
  title: string;
  titleGu?: string | null;
  titleHi?: string | null;
  description: string;
  descriptionGu?: string | null;
  descriptionHi?: string | null;
  eligibility: string;
  amountPerStudent: string | number;
  academicYear: string;
  deadline: string;
}

export interface HomepagePayload {
  locale: string;
  stats: {
    verifiedMembersCount: number;
    familiesCount: number;
    activeScholarshipsCount: number;
    scholarshipsAwardedCount?: number;
    availableBloodDonorsCount: number;
    publishedEventsCount: number;
    activeCitiesCount: number;
    approvedWelfareCount: number;
    activeVolunteersCount: number;
    publishedJobsCount: number;
  };
  announcements: Array<{
    id: string;
    category: string;
    isPinned?: boolean;
    publishedAt?: string | null;
    createdAt: string;
    titleEn: string;
    titleGu: string;
    titleHi: string;
    bodyEn: string;
    bodyGu: string;
    bodyHi: string;
  }>;
  upcomingEvents: HomepageEventItem[];
  pastEvents: HomepageEventItem[];
  leadership: Array<{
    id: string;
    fullName: string;
    designationEn: string;
    designationGu: string;
    designationHi: string;
    bioEn?: string | null;
    bioGu?: string | null;
    bioHi?: string | null;
    city?: string | null;
    photoUrl?: string | null;
    isPlaceholder: boolean;
  }>;
  banners?: Array<{
    [key: string]: unknown;
    id: string;
    titleEn: string;
    titleGu?: string | null;
    titleHi?: string | null;
    subtitleEn?: string | null;
    subtitleGu?: string | null;
    subtitleHi?: string | null;
    ctaLabelEn?: string | null;
    ctaUrl?: string | null;
    imageUrl?: string | null;
  }>;
  galleryCategories: Array<{
    id: string;
    slug: string;
    nameEn: string;
    nameGu: string;
    nameHi: string;
  }>;
  galleryPreview: HomepageGalleryItem[];
  communitySharePreview: Array<{
    id: string;
    category: string;
    title: string;
    description: string;
    createdAt: string;
    media: Array<{ mimeType: string; fileName: string; url: string }>;
    author: {
      fullName: string;
      memberNumber: string;
      city?: string | null;
      photoUrl?: string | null;
    };
    _count: { likes: number; comments: number };
  }>;
  activeLiveEvent: {
    id: string;
    titleEn: string;
    titleGu?: string | null;
    titleHi?: string | null;
    scheduledStartAt: string;
  } | null;
  cityNetwork: HomepageCityNode[];
  latestJobs: HomepageJobItem[];
  scholarships: HomepageScholarshipItem[];
  upcomingConventions: Array<{
    id: string;
    slug: string;
    year: number;
    title: string;
    titleGu?: string | null;
    titleHi?: string | null;
    venue: string;
    city: string;
    startDate: string;
  }>;
  publicSettings: Record<string, string>;
  cmsHomepage?: {
    heroBadge?: string;
    heroBadgeGu?: string;
    heroBadgeHi?: string;
    heroHeadline?: string;
    heroHeadlineGu?: string;
    heroHeadlineHi?: string;
    heroSubheadline?: string;
    heroSubheadlineGu?: string;
    heroSubheadlineHi?: string;
    heroImageUrl?: string;
    primaryCtaLabel?: string;
    primaryCtaUrl?: string;
    secondaryCtaLabel?: string;
    secondaryCtaUrl?: string;
    introTitle?: string;
    introTitleGu?: string;
    introTitleHi?: string;
    introDescription?: string;
    introDescriptionGu?: string;
    introDescriptionHi?: string;
    introImageUrl?: string;
    featuredTitle?: string;
    showFeaturedAnnouncements?: boolean;
    showCommunityStats?: boolean;
  };
}
