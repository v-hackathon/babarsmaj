export enum RoleCode {
  SUPER_ADMIN = 'SUPER_ADMIN',
  MAIN_ADMIN = 'MAIN_ADMIN',
  STATE_ADMIN = 'STATE_ADMIN',
  CITY_ADMIN = 'CITY_ADMIN',
  ASSISTANT_CITY_ADMIN = 'ASSISTANT_CITY_ADMIN',
  CITY_DEPARTMENT_MANAGER = 'CITY_DEPARTMENT_MANAGER',
  CITY_STAFF = 'CITY_STAFF',
  ADMIN = 'ADMIN',
  CEO = 'CEO',
  MANAGER = 'MANAGER',
  DEPARTMENT_ADMIN = 'DEPARTMENT_ADMIN',
  DEPARTMENT_STAFF = 'DEPARTMENT_STAFF',
  MATRIMONIAL_ADMIN = 'MATRIMONIAL_ADMIN',
  EDUCATION_ADMIN = 'EDUCATION_ADMIN',
  EVENT_ADMIN = 'EVENT_ADMIN',
  WELFARE_ADMIN = 'WELFARE_ADMIN',
  FINANCE_ADMIN = 'FINANCE_ADMIN',
  MODERATOR = 'MODERATOR',
  EMPLOYER = 'EMPLOYER',
  MEMBER = 'MEMBER',
  VOLUNTEER = 'VOLUNTEER',
}

export const PERMISSIONS = {
  PLATFORM_MANAGE: 'platform:manage',
  SETTINGS_MANAGE: 'settings:manage',
  ROLES_MANAGE: 'roles:manage',
  DEPARTMENTS_MANAGE: 'departments:manage',
  CITIES_READ: 'cities:read',
  CITIES_MANAGE: 'cities:manage',
  WEBSITE_ADMIN_MANAGE: 'website_admin:manage',
  AUDIT_READ: 'audit:read',

  MEMBERS_READ: 'members:read',
  MEMBERS_WRITE: 'members:write',
  MEMBERS_VERIFY: 'members:verify',
  MEMBERS_SUSPEND: 'members:suspend',
  MEMBERS_NOTES_READ: 'members:notes:read',

  FAMILIES_READ: 'families:read',
  FAMILIES_WRITE: 'families:write',

  MATRIMONIAL_READ: 'matrimonial:read',
  MATRIMONIAL_MODERATE: 'matrimonial:moderate',
  MATRIMONIAL_REPORTS_MANAGE: 'matrimonial:reports:manage',

  STUDENTS_READ: 'students:read',
  STUDENTS_WRITE: 'students:write',
  CONVENTIONS_MANAGE: 'conventions:manage',
  SCHOLARSHIPS_MANAGE: 'scholarships:manage',
  CAREERS_MANAGE: 'careers:manage',
  JOBS_MANAGE: 'jobs:manage',
  JOBS_APPLICATIONS_MANAGE: 'jobs:applications:manage',
  EMPLOYERS_MANAGE: 'employers:manage',

  WELFARE_READ: 'welfare:read',
  WELFARE_REVIEW: 'welfare:review',
  WELFARE_APPROVE: 'welfare:approve',
  VOLUNTEERS_MANAGE: 'volunteers:manage',
  BLOOD_DONORS_MANAGE: 'blood_donors:manage',

  EVENTS_MANAGE: 'events:manage',

  FINANCE_READ: 'finance:read',
  DONATIONS_MANAGE: 'donations:manage',
  EXPENSES_MANAGE: 'expenses:manage',
  FINANCE_APPROVE: 'finance:approve',

  CMS_MANAGE: 'cms:manage',
  ANNOUNCEMENTS_MANAGE: 'announcements:manage',
  COMMUNITY_SHARE_MODERATE: 'community_share:moderate',
  GALLERY_MANAGE: 'gallery:manage',
  NOTIFICATIONS_SEND: 'notifications:send',
  REPORTS_READ: 'reports:read',
  REPORTS_EXPORT: 'reports:export',
  AI_ASSISTANT_MANAGE: 'ai_assistant:manage',
} as const;

export type PermissionCode = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export enum LocaleCode {
  EN = 'en',
  GU = 'gu',
  HI = 'hi',
}

export enum CommunityPostCategory {
  COMMUNITY_UPDATES = 'COMMUNITY_UPDATES',
  STUDENT_ACHIEVEMENTS = 'STUDENT_ACHIEVEMENTS',
  JOB_OPPORTUNITIES = 'JOB_OPPORTUNITIES',
  EDUCATIONAL_INFORMATION = 'EDUCATIONAL_INFORMATION',
  EVENTS_ACTIVITIES = 'EVENTS_ACTIVITIES',
  PHOTOS_VIDEOS = 'PHOTOS_VIDEOS',
  GENERAL_INFO = 'GENERAL_INFO',
}

export enum CommunityPostVisibility {
  PUBLIC = 'PUBLIC',
  VERIFIED_MEMBERS = 'VERIFIED_MEMBERS',
}

export enum MediaKind {
  IMAGE = 'IMAGE',
  VIDEO_UPLOAD = 'VIDEO_UPLOAD',
  YOUTUBE_VIDEO = 'YOUTUBE_VIDEO',
  YOUTUBE_LIVE = 'YOUTUBE_LIVE',
  DOCUMENT = 'DOCUMENT',
  PDF = 'PDF',
  BANNER = 'BANNER',
  LOGO = 'LOGO',
}

export enum ContentStatus {
  DRAFT = 'DRAFT',
  PENDING_APPROVAL = 'PENDING_APPROVAL',
  APPROVED = 'APPROVED',
  PUBLISHED = 'PUBLISHED',
  ARCHIVED = 'ARCHIVED',
}

export type AuthProviderStatus = 'ENABLED' | 'DISABLED' | 'PENDING_CONFIGURATION';

export interface AuthSettingsConfig {
  // Login settings
  loginEnabled: boolean;
  emailPasswordLoginEnabled: boolean;
  googleLoginEnabled: boolean;
  forgotPasswordEnabled: boolean;
  otpLoginEnabled: boolean;
  rememberMeEnabled: boolean;
  loginDisabledMessage: string;
  invalidCredentialsMessage: string;
  accountLockedMessage: string;
  accountSuspendedMessage: string;
  // Registration settings
  publicRegistrationEnabled: boolean;
  emailRegistrationEnabled: boolean;
  googleRegistrationEnabled: boolean;
  emailVerificationRequired: boolean;
  adminApprovalRequired: boolean;
  autoAccountActivation: boolean;
  registrationDisabledMessage: string;
  // Status metadata
  googleOAuthConfigured: boolean;
  googleClientIdConfigured: boolean;
  googleClientSecretConfigured: boolean;
  googleCallbackUrl: string;
  googleLoginStatus: AuthProviderStatus;
  googleRegistrationStatus: AuthProviderStatus;
  updatedAt: string | null;
  updatedByName: string | null;
}

export interface PublicAuthConfig {
  loginEnabled: boolean;
  emailPasswordLoginEnabled: boolean;
  googleLoginEnabled: boolean;
  forgotPasswordEnabled: boolean;
  otpLoginEnabled: boolean;
  rememberMeEnabled: boolean;
  loginDisabledMessage: string;
  publicRegistrationEnabled: boolean;
  emailRegistrationEnabled: boolean;
  googleRegistrationEnabled: boolean;
  emailVerificationRequired: boolean;
  adminApprovalRequired: boolean;
  autoAccountActivation: boolean;
  registrationDisabledMessage: string;
  googleOAuthConfigured: boolean;
  googleLoginStatus: AuthProviderStatus;
  googleRegistrationStatus: AuthProviderStatus;
}

export interface MaintenanceConfig {
  enabled: boolean;
  heading: string;
  announcement: string;
  illustrationStyle: 'wrench' | 'shield' | 'upgrade' | 'clock' | 'custom';
  illustrationUrl: string | null;
  expectedCompletionAt: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  contactNote: string | null;
  showSocialLinks: boolean;
  updatedAt: string | null;
  updatedByName: string | null;
}

export interface CmsHomepageConfig {
  heroBadge: string;
  heroBadgeGu?: string;
  heroBadgeHi?: string;
  heroHeadline: string;
  heroHeadlineGu?: string;
  heroHeadlineHi?: string;
  heroSubheadline: string;
  heroSubheadlineGu?: string;
  heroSubheadlineHi?: string;
  heroImageUrl: string;
  primaryCtaLabel: string;
  primaryCtaUrl: string;
  secondaryCtaLabel: string;
  secondaryCtaUrl: string;
  introTitle: string;
  introTitleGu?: string;
  introTitleHi?: string;
  introDescription: string;
  introDescriptionGu?: string;
  introDescriptionHi?: string;
  introImageUrl: string;
  featuredTitle: string;
  featuredSubtitle: string;
  ctaBannerTitle: string;
  ctaBannerDescription: string;
  ctaBannerButtonLabel: string;
  ctaBannerButtonUrl: string;
  showFeaturedAnnouncements: boolean;
  showCommunityStats: boolean;
  updatedAt?: string | null;
}

export interface CmsFooterConfig {
  descriptionEn: string;
  descriptionGu: string;
  descriptionHi: string;
  contactEmail: string;
  contactPhone: string;
  contactAddress: string;
  usefulLinks: Array<{ label: string; href: string }>;
  socialLinks: {
    facebook: string;
    instagram: string;
    youtube: string;
    twitter: string;
    linkedin: string;
    whatsapp: string;
  };
  copyrightText: string;
  developedByText: string;
  updatedAt?: string | null;
}

export interface CmsNavigationConfig {
  topAnnouncementText: string;
  showTopAnnouncementBar: boolean;
  customLinks: Array<{
    id: string;
    label: string;
    href: string;
    position: 'HEADER' | 'DROPDOWN';
    visible: boolean;
    sortOrder: number;
  }>;
  updatedAt?: string | null;
}

export interface CmsSeoConfig {
  defaultTitle: string;
  titleTemplate: string;
  defaultDescription: string;
  defaultKeywords: string;
  defaultOgImageUrl: string;
  robotsAllowIndex: boolean;
  canonicalBaseUrl: string;
  updatedAt?: string | null;
}

export interface CmsWorkflowConfig {
  requireReviewBeforePublish: boolean;
  allowCityAdminsPublishOwnCity: boolean;
  approverRoles: string[];
  publisherRoles: string[];
  updatedAt?: string | null;
}

export enum LiveEventStatus {
  UPCOMING = 'UPCOMING',
  LIVE = 'LIVE',
  COMPLETED = 'COMPLETED',
}

export enum VerificationStatus {
  PENDING = 'PENDING',
  UNDER_REVIEW = 'UNDER_REVIEW',
  VERIFIED = 'VERIFIED',
  REJECTED = 'REJECTED',
  SUSPENDED = 'SUSPENDED',
}

export enum MatrimonialStatus {
  DRAFT = 'DRAFT',
  PENDING_APPROVAL = 'PENDING_APPROVAL',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
  SUSPENDED = 'SUSPENDED',
  DEACTIVATED = 'DEACTIVATED',
}

export enum InterestStatus {
  PENDING = 'PENDING',
  ACCEPTED = 'ACCEPTED',
  REJECTED = 'REJECTED',
  WITHDRAWN = 'WITHDRAWN',
}

export enum WelfareStatus {
  DRAFT = 'DRAFT',
  SUBMITTED = 'SUBMITTED',
  UNDER_REVIEW = 'UNDER_REVIEW',
  ADDITIONAL_INFO_REQUIRED = 'ADDITIONAL_INFO_REQUIRED',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
  ASSISTANCE_IN_PROGRESS = 'ASSISTANCE_IN_PROGRESS',
  COMPLETED = 'COMPLETED',
  CLOSED = 'CLOSED',
}

export const WELFARE_ALLOWED_TRANSITIONS: Record<WelfareStatus, WelfareStatus[]> = {
  [WelfareStatus.DRAFT]: [WelfareStatus.SUBMITTED],
  [WelfareStatus.SUBMITTED]: [
    WelfareStatus.UNDER_REVIEW,
    WelfareStatus.ADDITIONAL_INFO_REQUIRED,
    WelfareStatus.REJECTED,
  ],
  [WelfareStatus.UNDER_REVIEW]: [
    WelfareStatus.ADDITIONAL_INFO_REQUIRED,
    WelfareStatus.APPROVED,
    WelfareStatus.REJECTED,
  ],
  [WelfareStatus.ADDITIONAL_INFO_REQUIRED]: [
    WelfareStatus.UNDER_REVIEW,
    WelfareStatus.REJECTED,
  ],
  [WelfareStatus.APPROVED]: [
    WelfareStatus.ASSISTANCE_IN_PROGRESS,
    WelfareStatus.COMPLETED,
    WelfareStatus.CLOSED,
  ],
  [WelfareStatus.ASSISTANCE_IN_PROGRESS]: [
    WelfareStatus.COMPLETED,
    WelfareStatus.CLOSED,
  ],
  [WelfareStatus.COMPLETED]: [WelfareStatus.CLOSED],
  [WelfareStatus.REJECTED]: [WelfareStatus.CLOSED],
  [WelfareStatus.CLOSED]: [],
};

export enum ScholarshipStatus {
  DRAFT = 'DRAFT',
  SUBMITTED = 'SUBMITTED',
  UNDER_REVIEW = 'UNDER_REVIEW',
  ADDITIONAL_DOCS_REQUIRED = 'ADDITIONAL_DOCS_REQUIRED',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
  DISBURSED = 'DISBURSED',
}

export enum BloodGroup {
  A_POS = 'A_POS',
  A_NEG = 'A_NEG',
  B_POS = 'B_POS',
  B_NEG = 'B_NEG',
  AB_POS = 'AB_POS',
  AB_NEG = 'AB_NEG',
  O_POS = 'O_POS',
  O_NEG = 'O_NEG',
}

export const BLOOD_GROUP_LABELS: Record<BloodGroup, string> = {
  [BloodGroup.A_POS]: 'A+',
  [BloodGroup.A_NEG]: 'A-',
  [BloodGroup.B_POS]: 'B+',
  [BloodGroup.B_NEG]: 'B-',
  [BloodGroup.AB_POS]: 'AB+',
  [BloodGroup.AB_NEG]: 'AB-',
  [BloodGroup.O_POS]: 'O+',
  [BloodGroup.O_NEG]: 'O-',
};

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  message?: string;
  meta?: {
    page?: number;
    limit?: number;
    total?: number;
    totalPages?: number;
  };
  timestamp: string;
}

export interface CityAssignmentSummary {
  id: string;
  cityId: string;
  cityCode: string;
  cityName: string;
  isFallbackCentral: boolean;
  departmentCode: string;
  roleTitle: string;
}

export interface OnboardingSummary {
  profileCompleted: boolean;
  onboardingStep: number;
  missingFields: string[];
  consentRequired: boolean;
  adminOnboardingRequired: boolean;
  isAdminPortalUser: boolean;
}

export interface AuthUserSummary {
  id: string;
  email: string;
  fullName: string;
  preferredLanguage: LocaleCode;
  emailVerified: boolean;
  isActive: boolean;
  roles: RoleCode[];
  permissions: string[];
  cityAssignments?: CityAssignmentSummary[];
  memberId?: string | null;
  memberNumber?: string | null;
  verificationStatus?: VerificationStatus | null;
  onboarding?: OnboardingSummary;
}

export const PAGE_PERMISSION_ACTIONS = [
  'view',
  'create',
  'edit',
  'delete',
  'approve',
  'publish',
  'manage',
] as const;

export type PagePermissionAction = (typeof PAGE_PERMISSION_ACTIONS)[number];

export type PagePermissionStatus = 'ALLOWED' | 'RESTRICTED' | 'NOT_ASSIGNED';

export interface AdminPagePermissionDefinition {
  key: string;
  label: string;
  route: string;
  moduleGroup:
    | 'Governance & Administration'
    | 'Community Portals'
    | 'Jobs & Recruitment'
    | 'Content & Media'
    | 'Finance';
  departmentCodes: string[];
  actionPermissions: Partial<Record<PagePermissionAction, PermissionCode[]>>;
}

export type AdminPagePermissionKey = string;

export const CITY_DEPARTMENT_CODES = [
  'ALL',
  'MATRIMONIAL',
  'JOBS',
  'EDUCATION',
  'EVENTS',
  'CONVENTIONS',
  'SCHOLARSHIPS',
  'WELFARE',
  'MEMBERS',
  'GALLERY',
  'NEWS',
  'SUPPORT',
  'REPORTS',
] as const;

export const ADMIN_PERMISSION_MODULES: AdminPagePermissionDefinition[] = [
  // Governance & Administration
  {
    key: 'executive_overview',
    label: 'Executive Overview',
    route: '/admin',
    moduleGroup: 'Governance & Administration',
    departmentCodes: ['ALL', 'REPORTS'],
    actionPermissions: {
      view: [PERMISSIONS.REPORTS_READ],
      manage: [PERMISSIONS.REPORTS_READ],
    },
  },
  {
    key: 'cities_roles',
    label: 'Cities & Roles',
    route: '/admin/governance',
    moduleGroup: 'Governance & Administration',
    departmentCodes: ['ALL'],
    actionPermissions: {
      view: [PERMISSIONS.CITIES_READ],
      create: [PERMISSIONS.CITIES_MANAGE],
      edit: [PERMISSIONS.CITIES_MANAGE, PERMISSIONS.ROLES_MANAGE],
      delete: [PERMISSIONS.CITIES_MANAGE, PERMISSIONS.ROLES_MANAGE],
      manage: [PERMISSIONS.CITIES_MANAGE, PERMISSIONS.ROLES_MANAGE, PERMISSIONS.AUDIT_READ],
    },
  },
  {
    key: 'website_administration',
    label: 'Website Administration',
    route: '/admin/website-administration',
    moduleGroup: 'Governance & Administration',
    departmentCodes: ['ALL'],
    actionPermissions: {
      view: [PERMISSIONS.WEBSITE_ADMIN_MANAGE],
      create: [PERMISSIONS.WEBSITE_ADMIN_MANAGE],
      edit: [PERMISSIONS.WEBSITE_ADMIN_MANAGE],
      delete: [PERMISSIONS.WEBSITE_ADMIN_MANAGE],
      approve: [PERMISSIONS.WEBSITE_ADMIN_MANAGE],
      publish: [PERMISSIONS.WEBSITE_ADMIN_MANAGE],
      manage: [PERMISSIONS.WEBSITE_ADMIN_MANAGE],
    },
  },
  {
    key: 'system_settings',
    label: 'System Settings',
    route: '/admin/settings',
    moduleGroup: 'Governance & Administration',
    departmentCodes: ['ALL'],
    actionPermissions: {
      view: [PERMISSIONS.SETTINGS_MANAGE],
      edit: [PERMISSIONS.SETTINGS_MANAGE],
      manage: [PERMISSIONS.SETTINGS_MANAGE, PERMISSIONS.PLATFORM_MANAGE],
    },
  },

  // Community Portals
  {
    key: 'members',
    label: 'Members',
    route: '/admin/members',
    moduleGroup: 'Community Portals',
    departmentCodes: ['ALL', 'MEMBERS', 'SUPPORT'],
    actionPermissions: {
      view: [PERMISSIONS.MEMBERS_READ],
      create: [PERMISSIONS.MEMBERS_WRITE],
      edit: [PERMISSIONS.MEMBERS_WRITE],
      delete: [PERMISSIONS.MEMBERS_SUSPEND],
      approve: [PERMISSIONS.MEMBERS_VERIFY],
      manage: [PERMISSIONS.MEMBERS_READ, PERMISSIONS.MEMBERS_WRITE, PERMISSIONS.MEMBERS_VERIFY],
    },
  },
  {
    key: 'matrimonial_moderation',
    label: 'Matrimonial Moderation',
    route: '/admin/matrimonial',
    moduleGroup: 'Community Portals',
    departmentCodes: ['ALL', 'MATRIMONIAL'],
    actionPermissions: {
      view: [PERMISSIONS.MATRIMONIAL_READ],
      edit: [PERMISSIONS.MATRIMONIAL_MODERATE],
      delete: [PERMISSIONS.MATRIMONIAL_MODERATE],
      approve: [PERMISSIONS.MATRIMONIAL_MODERATE],
      publish: [PERMISSIONS.MATRIMONIAL_MODERATE],
      manage: [PERMISSIONS.MATRIMONIAL_READ, PERMISSIONS.MATRIMONIAL_MODERATE, PERMISSIONS.MATRIMONIAL_REPORTS_MANAGE],
    },
  },
  {
    key: 'events_conventions',
    label: 'Events & Conventions',
    route: '/admin/conventions',
    moduleGroup: 'Community Portals',
    departmentCodes: ['ALL', 'CONVENTIONS', 'EVENTS'],
    actionPermissions: {
      view: [PERMISSIONS.CONVENTIONS_MANAGE],
      create: [PERMISSIONS.CONVENTIONS_MANAGE],
      edit: [PERMISSIONS.CONVENTIONS_MANAGE],
      approve: [PERMISSIONS.CONVENTIONS_MANAGE],
      publish: [PERMISSIONS.CONVENTIONS_MANAGE],
      manage: [PERMISSIONS.CONVENTIONS_MANAGE],
    },
  },
  {
    key: 'scholarships',
    label: 'Scholarships',
    route: '/admin/scholarships',
    moduleGroup: 'Community Portals',
    departmentCodes: ['ALL', 'SCHOLARSHIPS'],
    actionPermissions: {
      view: [PERMISSIONS.STUDENTS_READ],
      create: [PERMISSIONS.SCHOLARSHIPS_MANAGE],
      edit: [PERMISSIONS.STUDENTS_WRITE],
      approve: [PERMISSIONS.SCHOLARSHIPS_MANAGE],
      publish: [PERMISSIONS.SCHOLARSHIPS_MANAGE],
      manage: [PERMISSIONS.SCHOLARSHIPS_MANAGE, PERMISSIONS.STUDENTS_READ],
    },
  },
  {
    key: 'welfare_applications',
    label: 'Welfare Applications',
    route: '/admin/welfare',
    moduleGroup: 'Community Portals',
    departmentCodes: ['ALL', 'WELFARE', 'SUPPORT'],
    actionPermissions: {
      view: [PERMISSIONS.WELFARE_READ],
      edit: [PERMISSIONS.WELFARE_REVIEW],
      approve: [PERMISSIONS.WELFARE_APPROVE],
      manage: [PERMISSIONS.WELFARE_READ, PERMISSIONS.WELFARE_REVIEW, PERMISSIONS.WELFARE_APPROVE],
    },
  },

  // Jobs & Recruitment
  {
    key: 'jobs_careers',
    label: 'Jobs & Careers',
    route: '/admin/jobs',
    moduleGroup: 'Jobs & Recruitment',
    departmentCodes: ['ALL', 'JOBS'],
    actionPermissions: {
      view: [PERMISSIONS.JOBS_MANAGE],
      edit: [PERMISSIONS.JOBS_MANAGE],
      delete: [PERMISSIONS.JOBS_MANAGE],
      approve: [PERMISSIONS.JOBS_MANAGE],
      publish: [PERMISSIONS.JOBS_MANAGE],
      manage: [PERMISSIONS.JOBS_MANAGE, PERMISSIONS.CAREERS_MANAGE],
    },
  },
  {
    key: 'post_new_job',
    label: 'Post New Job',
    route: '/admin/jobs/create',
    moduleGroup: 'Jobs & Recruitment',
    departmentCodes: ['ALL', 'JOBS'],
    actionPermissions: {
      view: [PERMISSIONS.JOBS_MANAGE],
      create: [PERMISSIONS.JOBS_MANAGE],
      publish: [PERMISSIONS.JOBS_MANAGE],
      manage: [PERMISSIONS.JOBS_MANAGE],
    },
  },
  {
    key: 'job_applications',
    label: 'Job Applications',
    route: '/admin/jobs/applications',
    moduleGroup: 'Jobs & Recruitment',
    departmentCodes: ['ALL', 'JOBS'],
    actionPermissions: {
      view: [PERMISSIONS.JOBS_APPLICATIONS_MANAGE],
      edit: [PERMISSIONS.JOBS_APPLICATIONS_MANAGE],
      approve: [PERMISSIONS.JOBS_APPLICATIONS_MANAGE],
      manage: [PERMISSIONS.JOBS_APPLICATIONS_MANAGE],
    },
  },
  {
    key: 'employers',
    label: 'Employers',
    route: '/admin/jobs/employers',
    moduleGroup: 'Jobs & Recruitment',
    departmentCodes: ['ALL', 'JOBS'],
    actionPermissions: {
      view: [PERMISSIONS.EMPLOYERS_MANAGE],
      edit: [PERMISSIONS.EMPLOYERS_MANAGE],
      approve: [PERMISSIONS.EMPLOYERS_MANAGE],
      manage: [PERMISSIONS.EMPLOYERS_MANAGE],
    },
  },
  {
    key: 'recruitment_reports',
    label: 'Recruitment Reports',
    route: '/admin/jobs/reports',
    moduleGroup: 'Jobs & Recruitment',
    departmentCodes: ['ALL', 'JOBS', 'REPORTS'],
    actionPermissions: {
      view: [PERMISSIONS.JOBS_MANAGE, PERMISSIONS.REPORTS_READ],
      manage: [PERMISSIONS.JOBS_MANAGE, PERMISSIONS.REPORTS_READ],
    },
  },

  // Content & Media
  {
    key: 'events',
    label: 'Events',
    route: '/admin/events',
    moduleGroup: 'Content & Media',
    departmentCodes: ['ALL', 'EVENTS', 'CONVENTIONS'],
    actionPermissions: {
      view: [PERMISSIONS.EVENTS_MANAGE],
      create: [PERMISSIONS.EVENTS_MANAGE],
      edit: [PERMISSIONS.EVENTS_MANAGE],
      delete: [PERMISSIONS.EVENTS_MANAGE],
      approve: [PERMISSIONS.EVENTS_MANAGE],
      publish: [PERMISSIONS.EVENTS_MANAGE],
      manage: [PERMISSIONS.EVENTS_MANAGE],
    },
  },
  {
    key: 'gallery_live',
    label: 'Gallery & Live Events',
    route: '/admin/gallery',
    moduleGroup: 'Content & Media',
    departmentCodes: ['ALL', 'EVENTS'],
    actionPermissions: {
      view: [PERMISSIONS.GALLERY_MANAGE],
      create: [PERMISSIONS.GALLERY_MANAGE],
      edit: [PERMISSIONS.GALLERY_MANAGE],
      delete: [PERMISSIONS.GALLERY_MANAGE],
      publish: [PERMISSIONS.GALLERY_MANAGE],
      manage: [PERMISSIONS.GALLERY_MANAGE],
    },
  },
  {
    key: 'community_share',
    label: 'Community Share Moderation',
    route: '/admin/community',
    moduleGroup: 'Content & Media',
    departmentCodes: ['ALL', 'SUPPORT'],
    actionPermissions: {
      view: [PERMISSIONS.COMMUNITY_SHARE_MODERATE],
      edit: [PERMISSIONS.COMMUNITY_SHARE_MODERATE],
      delete: [PERMISSIONS.COMMUNITY_SHARE_MODERATE],
      approve: [PERMISSIONS.COMMUNITY_SHARE_MODERATE],
      publish: [PERMISSIONS.ANNOUNCEMENTS_MANAGE],
      manage: [PERMISSIONS.COMMUNITY_SHARE_MODERATE, PERMISSIONS.ANNOUNCEMENTS_MANAGE],
    },
  },
  {
    key: 'cms_content',
    label: 'Content Manager & Pages',
    route: '/admin/cms',
    moduleGroup: 'Content & Media',
    departmentCodes: ['ALL', 'SUPPORT'],
    actionPermissions: {
      view: [PERMISSIONS.CMS_MANAGE, PERMISSIONS.ANNOUNCEMENTS_MANAGE],
      create: [PERMISSIONS.CMS_MANAGE, PERMISSIONS.ANNOUNCEMENTS_MANAGE],
      edit: [PERMISSIONS.CMS_MANAGE, PERMISSIONS.ANNOUNCEMENTS_MANAGE],
      delete: [PERMISSIONS.CMS_MANAGE],
      approve: [PERMISSIONS.CMS_MANAGE],
      publish: [PERMISSIONS.CMS_MANAGE, PERMISSIONS.ANNOUNCEMENTS_MANAGE],
      manage: [PERMISSIONS.CMS_MANAGE, PERMISSIONS.ANNOUNCEMENTS_MANAGE],
    },
  },
  {
    key: 'cms_maintenance',
    label: 'Maintenance & System Controls',
    route: '/admin/cms/maintenance',
    moduleGroup: 'Governance & Administration',
    departmentCodes: ['ALL'],
    actionPermissions: {
      view: [PERMISSIONS.SETTINGS_MANAGE],
      edit: [PERMISSIONS.SETTINGS_MANAGE],
      publish: [PERMISSIONS.SETTINGS_MANAGE],
      manage: [PERMISSIONS.SETTINGS_MANAGE, PERMISSIONS.PLATFORM_MANAGE],
    },
  },
  {
    key: 'ai_assistant',
    label: 'AI Community Assistant',
    route: '/admin/ai-assistant',
    moduleGroup: 'Governance & Administration',
    departmentCodes: ['ALL'],
    actionPermissions: {
      view: [PERMISSIONS.AI_ASSISTANT_MANAGE],
      edit: [PERMISSIONS.AI_ASSISTANT_MANAGE],
      publish: [PERMISSIONS.AI_ASSISTANT_MANAGE],
      manage: [PERMISSIONS.AI_ASSISTANT_MANAGE, PERMISSIONS.PLATFORM_MANAGE],
    },
  },

  // Finance
  {
    key: 'internal_finance',
    label: 'Internal Finance',
    route: '/admin/finance',
    moduleGroup: 'Finance',
    departmentCodes: ['ALL'],
    actionPermissions: {
      view: [PERMISSIONS.FINANCE_READ],
      create: [PERMISSIONS.DONATIONS_MANAGE, PERMISSIONS.EXPENSES_MANAGE],
      edit: [PERMISSIONS.DONATIONS_MANAGE, PERMISSIONS.EXPENSES_MANAGE],
      approve: [PERMISSIONS.FINANCE_APPROVE],
      manage: [PERMISSIONS.FINANCE_READ, PERMISSIONS.DONATIONS_MANAGE, PERMISSIONS.EXPENSES_MANAGE, PERMISSIONS.FINANCE_APPROVE],
    },
  },
  {
    key: 'financial_reports',
    label: 'Financial Reports',
    route: '/admin/reports',
    moduleGroup: 'Finance',
    departmentCodes: ['ALL', 'REPORTS'],
    actionPermissions: {
      view: [PERMISSIONS.FINANCE_READ, PERMISSIONS.REPORTS_READ],
      manage: [PERMISSIONS.FINANCE_READ, PERMISSIONS.REPORTS_READ, PERMISSIONS.REPORTS_EXPORT],
    },
  },
];

export type PagePermissionMatrix = Record<string, Partial<Record<PagePermissionAction, PagePermissionStatus>>>;

export function buildPagePermissionMatrix(params: {
  isSuperAdmin?: boolean;
  departmentCode?: string;
  explicitMatrix?: PagePermissionMatrix | null;
  permissionCodes?: string[];
}): PagePermissionMatrix {
  const permSet = new Set(params.permissionCodes || []);
  const matrix: PagePermissionMatrix = {};

  for (const page of ADMIN_PERMISSION_MODULES) {
    const pageRow: Partial<Record<PagePermissionAction, PagePermissionStatus>> = {};
    const existingRow = params.explicitMatrix?.[page.key];

    for (const action of PAGE_PERMISSION_ACTIONS) {
      const required = page.actionPermissions[action];
      if (!required || required.length === 0) {
        pageRow[action] = 'NOT_ASSIGNED';
        continue;
      }
      if (params.isSuperAdmin) {
        pageRow[action] = 'ALLOWED';
        continue;
      }
      if (existingRow && existingRow[action]) {
        pageRow[action] = existingRow[action];
        continue;
      }
      const hasAll = required.every((code) => permSet.has(code));
      if (hasAll) {
        pageRow[action] = 'ALLOWED';
      } else {
        const deptMismatch =
          params.departmentCode &&
          params.departmentCode !== 'ALL' &&
          !page.departmentCodes.includes(params.departmentCode);
        pageRow[action] = deptMismatch ? 'RESTRICTED' : 'NOT_ASSIGNED';
      }
    }
    matrix[page.key] = pageRow;
  }

  return matrix;
}

export function deriveBackendPermissionsFromMatrix(
  matrix: PagePermissionMatrix,
  baseIncludeCityRead = true,
): PermissionCode[] {
  const granted = new Set<PermissionCode>();
  if (baseIncludeCityRead) {
    granted.add(PERMISSIONS.CITIES_READ);
  }
  for (const page of ADMIN_PERMISSION_MODULES) {
    const row = matrix[page.key];
    if (!row) continue;
    for (const action of PAGE_PERMISSION_ACTIONS) {
      if (row[action] === 'ALLOWED') {
        const codes = page.actionPermissions[action] || [];
        for (const c of codes) granted.add(c);
      }
    }
  }
  return Array.from(granted);
}

// ============================================================================
// AI COMMUNITY ASSISTANT TYPES
// ============================================================================

export type AiLanguageCode = 'en' | 'gu' | 'hi';

export type AiKnowledgeSourceType = 'FAQ' | 'PDF' | 'URL' | 'COMMUNITY_INFO';

export type AiKnowledgeCategory =
  | 'ABOUT'
  | 'MEMBERSHIP'
  | 'MATRIMONIAL'
  | 'JOBS'
  | 'EVENTS'
  | 'SCHOLARSHIPS'
  | 'WELFARE'
  | 'GALLERY'
  | 'CITIES_ADMIN'
  | 'DONATIONS'
  | 'LEGAL_SUPPORT'
  | 'GENERAL';

export interface AiSourceLink {
  title: string;
  url: string;
  category?: string;
}

export interface AiLocalizedStringMap {
  en: string;
  gu: string;
  hi: string;
}

export interface AiSuggestedQuestionItem {
  id: string;
  category: AiKnowledgeCategory;
  en: string;
  gu: string;
  hi: string;
}

export interface AiAssistantSettings {
  enabled: boolean;
  enabledLanguages: AiLanguageCode[];
  voiceInputEnabled: boolean;
  conversationHistoryEnabled: boolean;
  welcomeMessages: AiLocalizedStringMap;
  suggestedQuestions: AiSuggestedQuestionItem[];
  behaviorMode: 'STRICT_COMMUNITY' | 'BALANCED';
  useExternalAiWhenConfigured: boolean;
  rateLimitPerMinute: number;
  retentionDays: number;
  supportPhone: string;
  supportEmail: string;
  supportHours: string;
  supportPageUrl: string;
}

export interface PublicAiAssistantConfig {
  enabled: boolean;
  enabledLanguages: AiLanguageCode[];
  voiceInputEnabled: boolean;
  conversationHistoryEnabled: boolean;
  welcomeMessages: AiLocalizedStringMap;
  suggestedQuestions: AiSuggestedQuestionItem[];
  supportPhone: string;
  supportEmail: string;
  supportHours: string;
  supportPageUrl: string;
}

export interface AiChatMessageDto {
  id: string;
  role: 'USER' | 'ASSISTANT' | 'SYSTEM';
  language: AiLanguageCode;
  content: string;
  sources: AiSourceLink[];
  isUnavailable: boolean;
  isPersonalized: boolean;
  feedbackRating?: 'HELPFUL' | 'NOT_HELPFUL' | 'INCORRECT' | null;
  providerUsed?: string;
  createdAt: string;
}

export interface AiChatResponse {
  conversationId: string;
  language: AiLanguageCode;
  detectedLanguage: AiLanguageCode;
  userMessageId: string;
  assistantMessage: AiChatMessageDto;
}

export interface AiAnalyticsSummary {
  totalConversations: number;
  totalQuestions: number;
  languageBreakdown: { en: number; gu: number; hi: number };
  topQuestions: Array<{ question: string; count: number; language: string }>;
  unansweredCount: number;
  flaggedIncorrectCount: number;
  feedbackSummary: { helpful: number; notHelpful: number; incorrect: number };
  tokenUsage: {
    promptTokens: number;
    completionTokens: number;
    estimatedCostUsd: number;
  };
  securityEventsCount: number;
  recentSecurityEvents: Array<{
    id: string;
    eventType: string;
    severity: string;
    ipAddress?: string | null;
    createdAt: string;
  }>;
}

export enum AppTarget {
  MEMBER_ANDROID = 'MEMBER_ANDROID',
  ADMIN_ANDROID = 'ADMIN_ANDROID',
}

export type AppTargetAlias = 'member' | 'admin';

export interface AppReleaseSummary {
  id: string;
  appTarget: AppTarget;
  packageId: string;
  versionName: string;
  versionCode: number;
  minSupportedVersionCode: number;
  isMandatory: boolean;
  releaseNotesEn: string;
  releaseNotesGu?: string | null;
  releaseNotesHi?: string | null;
  apkUrl: string;
  sha256Checksum: string;
  signingCertSha256: string;
  fileSizeBytes?: number | null;
  isActive: boolean;
  publishedAt: string;
}

export interface AppVersionCheckResponse {
  appTarget: AppTarget;
  packageId: string;
  installedVersionCode: number;
  latestReleaseAvailable: boolean;
  updateAvailable: boolean;
  isMandatory: boolean;
  latestVersionName?: string;
  latestVersionCode?: number;
  minSupportedVersionCode?: number;
  releaseNotes?: {
    en: string;
    gu?: string | null;
    hi?: string | null;
  };
  apkUrl?: string;
  sha256Checksum?: string;
  signingCertSha256?: string;
  fileSizeBytes?: number | null;
  checkedAt: string;
}
