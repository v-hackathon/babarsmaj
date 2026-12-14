import type React from 'react';
import {
  Activity,
  Award,
  BarChart3,
  Bell,
  Bot,
  Briefcase,
  Building2,
  Compass,
  Crown,
  Database,
  FileCheck,
  FileText,
  Globe,
  GraduationCap,
  Heart,
  HeartHandshake,
  History,
  Images,
  KeyRound,
  LayoutDashboard,
  LayoutTemplate,
  Lock,
  Mail,
  MapPin,
  Megaphone,
  MessageSquare,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Users,
  Wrench,
} from 'lucide-react';
import { AuthUserSummary, PermissionCode, PERMISSIONS, RoleCode } from '@babar/shared-types';
import { hasAnyPermission } from '@/lib/rbac';

export type AdminNavItem = {
  id: string;
  href: string;
  matchPaths?: string[];
  matchPrefixes?: string[];
  excludePrefixes?: string[];
  queryMatch?: { key: string; value: string };
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  perms?: readonly PermissionCode[];
  roles?: readonly RoleCode[];
  badge?: string;
};

export type AdminNavSection = {
  id: string;
  heading: string;
  icon: React.ComponentType<{ className?: string }>;
  roles?: readonly RoleCode[];
  items: AdminNavItem[];
};

export const ADMIN_NAV_GROUPS: AdminNavSection[] = [
  {
    id: 'dashboard',
    heading: 'Dashboard',
    icon: LayoutDashboard,
    items: [
      {
        id: 'overview',
        href: '/admin',
        matchPaths: ['/admin'],
        label: 'Executive Overview',
        description: 'Platform-wide statistics, operational queues, and executive summary.',
        icon: LayoutDashboard,
      },
    ],
  },
  {
    id: 'governance-control',
    heading: 'Governance & Control',
    icon: Building2,
    items: [
      {
        id: 'roles-rules-audit',
        href: '/admin/governance',
        matchPaths: ['/admin/governance'],
        label: 'Roles, Rules & Audit',
        description: 'Manage configured cities, committee assignments, and regional routing.',
        icon: MapPin,
        perms: [
          PERMISSIONS.CITIES_READ,
          PERMISSIONS.CITIES_MANAGE,
          PERMISSIONS.ROLES_MANAGE,
          PERMISSIONS.DEPARTMENTS_MANAGE,
        ],
      },
      {
        id: 'website-administration',
        href: '/admin/website-administration',
        matchPaths: ['/admin/website-administration'],
        matchPrefixes: ['/admin/website-administration/'],
        excludePrefixes: ['/admin/website-administration/history'],
        label: 'Website Administration',
        description: 'Manage Main and City Website Administrators, profiles, and permissions.',
        icon: ShieldCheck,
        perms: [PERMISSIONS.WEBSITE_ADMIN_MANAGE, PERMISSIONS.PLATFORM_MANAGE],
      },
      {
        id: 'finance-donations',
        href: '/admin/finance',
        matchPaths: ['/admin/finance'],
        label: 'Finance & Donations',
        description: 'Donations, campaigns, receipts, and approved community expenses.',
        icon: BarChart3,
        perms: [PERMISSIONS.DONATIONS_MANAGE, PERMISSIONS.EXPENSES_MANAGE, PERMISSIONS.FINANCE_READ],
      },
      {
        id: 'platform-reports',
        href: '/admin/reports',
        matchPaths: ['/admin/reports'],
        label: 'Platform Reports',
        description: 'Summary analytics and CSV/PDF platform governance exports.',
        icon: FileCheck,
        perms: [PERMISSIONS.REPORTS_READ, PERMISSIONS.PLATFORM_MANAGE],
      },
    ],
  },
  {
    id: 'access-data-management',
    heading: 'Access & Data Management',
    icon: Crown,
    items: [
      {
        id: 'super-admin-management',
        href: '/admin/super-admins',
        matchPaths: ['/admin/super-admins'],
        label: 'Super Admin Management',
        description: 'Promote verified members, revoke Super Admin access, and review role audit logs.',
        icon: Crown,
        roles: [RoleCode.SUPER_ADMIN],
      },
      {
        id: 'member-roles-permissions',
        href: '/admin/roles',
        matchPaths: ['/admin/roles'],
        label: 'Member Roles & Permissions',
        description: 'Configure platform roles, module permissions, and access scopes.',
        icon: KeyRound,
        perms: [PERMISSIONS.ROLES_MANAGE, PERMISSIONS.DEPARTMENTS_MANAGE],
      },
    ],
  },
  {
    id: 'community-portal',
    heading: 'Community Portal',
    icon: Users,
    items: [
      {
        id: 'members',
        href: '/admin/members',
        matchPaths: ['/admin/members'],
        matchPrefixes: ['/admin/members/'],
        label: 'Members',
        description: 'Manage, verify, and organize registered community members.',
        icon: Users,
        perms: [
          PERMISSIONS.MEMBERS_READ,
          PERMISSIONS.MEMBERS_WRITE,
          PERMISSIONS.MEMBERS_VERIFY,
          PERMISSIONS.FAMILIES_READ,
        ],
      },
      {
        id: 'matrimonial',
        href: '/admin/matrimonial',
        matchPaths: ['/admin/matrimonial'],
        matchPrefixes: ['/admin/matrimonial/'],
        label: 'Matrimonial Moderation',
        description: 'Moderate matrimonial biodata profiles, photos, privacy settings, and reports.',
        icon: Heart,
        perms: [PERMISSIONS.MATRIMONIAL_READ, PERMISSIONS.MATRIMONIAL_MODERATE],
      },
      {
        id: 'events',
        href: '/admin/events',
        matchPaths: ['/admin/events'],
        label: 'Events & Conventions',
        description: 'Manage community conventions, events, and QR check-in attendance.',
        icon: GraduationCap,
        perms: [PERMISSIONS.CONVENTIONS_MANAGE, PERMISSIONS.EVENTS_MANAGE],
      },
      {
        id: 'community-directory',
        href: '/admin/community',
        matchPaths: ['/admin/community'],
        label: 'Community Directory & Share',
        description: 'Approve community share posts, city highlights, and reported submissions.',
        icon: MessageSquare,
        perms: [PERMISSIONS.GALLERY_MANAGE, PERMISSIONS.CMS_MANAGE, PERMISSIONS.PLATFORM_MANAGE],
      },
      {
        id: 'education',
        href: '/admin/education',
        matchPaths: ['/admin/education'],
        label: 'Education & Scholarship',
        description: 'Review student scholarship applications, documents, and mentorship.',
        icon: Award,
        perms: [PERMISSIONS.SCHOLARSHIPS_MANAGE, PERMISSIONS.STUDENTS_READ],
      },
      {
        id: 'welfare',
        href: '/admin/welfare',
        matchPaths: ['/admin/welfare'],
        label: 'Welfare & Blood Donors',
        description: 'Review assistance requests and verify community blood donors.',
        icon: HeartHandshake,
        perms: [
          PERMISSIONS.WELFARE_READ,
          PERMISSIONS.WELFARE_REVIEW,
          PERMISSIONS.BLOOD_DONORS_MANAGE,
        ],
      },
    ],
  },
  {
    id: 'jobs-recruitment',
    heading: 'Jobs & Recruitment',
    icon: Briefcase,
    items: [
      {
        id: 'jobs-careers',
        href: '/admin/jobs',
        matchPaths: ['/admin/jobs', '/admin/jobs/create'],
        label: 'Jobs & Careers',
        description: 'Review, post, and moderate community job listings.',
        icon: Briefcase,
        perms: [PERMISSIONS.JOBS_MANAGE, PERMISSIONS.CAREERS_MANAGE],
      },
      {
        id: 'jobs-applications',
        href: '/admin/jobs/applications',
        matchPaths: ['/admin/jobs/applications'],
        label: 'Job Applications',
        description: 'Track candidate applications, resumes, and interview stages.',
        icon: FileCheck,
        perms: [PERMISSIONS.JOBS_APPLICATIONS_MANAGE, PERMISSIONS.JOBS_MANAGE],
      },
      {
        id: 'jobs-employers',
        href: '/admin/jobs/employers',
        matchPaths: ['/admin/jobs/employers'],
        label: 'Employers',
        description: 'Verify employer organizations and authorized recruiters.',
        icon: Building2,
        perms: [PERMISSIONS.EMPLOYERS_MANAGE, PERMISSIONS.JOBS_MANAGE],
      },
      {
        id: 'jobs-reports',
        href: '/admin/jobs/reports',
        matchPaths: ['/admin/jobs/reports'],
        label: 'Recruitment Reports',
        description: 'Monitor flagged listings and recruitment pipeline metrics.',
        icon: BarChart3,
        perms: [PERMISSIONS.JOBS_MANAGE, PERMISSIONS.REPORTS_READ],
      },
    ],
  },
  {
    id: 'content-website',
    heading: 'Content & Website',
    icon: LayoutTemplate,
    items: [
      {
        id: 'cms-dashboard',
        href: '/admin/cms',
        matchPaths: ['/admin/cms'],
        label: 'Content Dashboard',
        description: 'Centralized CMS overview and content publishing workflow policy.',
        icon: LayoutTemplate,
        perms: [PERMISSIONS.CMS_MANAGE, PERMISSIONS.ANNOUNCEMENTS_MANAGE],
      },
      {
        id: 'cms-pages',
        href: '/admin/cms/pages',
        matchPaths: ['/admin/cms/pages'],
        label: 'Pages Manager',
        description: 'Edit About Us, History, Rules, FAQ, and custom website pages.',
        icon: FileText,
        perms: [PERMISSIONS.CMS_MANAGE],
      },
      {
        id: 'cms-homepage',
        href: '/admin/cms/homepage',
        matchPaths: ['/admin/cms/homepage'],
        label: 'Homepage Manager',
        description: 'Manage hero banners, headlines, introduction sections, and CTAs.',
        icon: Globe,
        perms: [PERMISSIONS.CMS_MANAGE],
      },
      {
        id: 'cms-leadership',
        href: '/admin/cms/leadership',
        matchPaths: ['/admin/cms/leadership'],
        label: 'Leadership Profiles',
        description: 'Office bearers, city representatives, photos, and publish status.',
        icon: Users,
        perms: [PERMISSIONS.CMS_MANAGE],
      },
      {
        id: 'cms-news',
        href: '/admin/cms/news',
        matchPaths: ['/admin/cms/news'],
        label: 'News & Announcements',
        description: 'City-scoped news, official announcements, articles, and notices.',
        icon: Megaphone,
        perms: [PERMISSIONS.ANNOUNCEMENTS_MANAGE, PERMISSIONS.CMS_MANAGE],
      },
      {
        id: 'cms-gallery',
        href: '/admin/gallery',
        matchPaths: ['/admin/gallery'],
        label: 'Gallery & Live Events',
        description: 'Manage photo albums, YouTube videos, categories, and live streams.',
        icon: Images,
        perms: [PERMISSIONS.GALLERY_MANAGE, PERMISSIONS.CMS_MANAGE],
      },
      {
        id: 'cms-media',
        href: '/admin/cms/media',
        matchPaths: ['/admin/cms/media'],
        label: 'Media Assets Library',
        description: 'Uploaded PDFs, banners, logos, and verified CMS assets.',
        icon: Database,
        perms: [PERMISSIONS.CMS_MANAGE, PERMISSIONS.GALLERY_MANAGE],
      },
      {
        id: 'cms-contact',
        href: '/admin/cms/contact',
        matchPaths: ['/admin/cms/contact'],
        label: 'Contact Inquiries',
        description: 'Review visitor contact submissions and track administrative responses.',
        icon: MessageSquare,
        perms: [PERMISSIONS.CMS_MANAGE, PERMISSIONS.ANNOUNCEMENTS_MANAGE, PERMISSIONS.PLATFORM_MANAGE],
      },
      {
        id: 'cms-navigation',
        href: '/admin/cms/navigation',
        matchPaths: ['/admin/cms/navigation'],
        label: 'Navigation Manager',
        description: 'Configure top announcement strip and website navigation links.',
        icon: Compass,
        perms: [PERMISSIONS.CMS_MANAGE],
      },
      {
        id: 'cms-footer',
        href: '/admin/cms/footer',
        matchPaths: ['/admin/cms/footer'],
        label: 'Footer Manager',
        description: 'Manage footer description, contact information, and social links.',
        icon: LayoutTemplate,
        perms: [PERMISSIONS.CMS_MANAGE],
      },
    ],
  },
  {
    id: 'ai-management',
    heading: 'AI Management',
    icon: Bot,
    items: [
      {
        id: 'ai-analytics',
        href: '/admin/ai-assistant',
        matchPaths: ['/admin/ai-assistant'],
        label: 'AI Analytics & Logs',
        description: 'Monitor multilingual AI questions, feedback, token costs, and safety logs.',
        icon: Bot,
        perms: [PERMISSIONS.AI_ASSISTANT_MANAGE, PERMISSIONS.PLATFORM_MANAGE],
      },
      {
        id: 'ai-knowledge',
        href: '/admin/ai-assistant/knowledge',
        matchPaths: ['/admin/ai-assistant/knowledge'],
        label: 'AI Knowledge Base',
        description: 'Manage EN/GU/HI FAQs, PDF uploads, URLs, and publish workflow.',
        icon: FileText,
        perms: [PERMISSIONS.AI_ASSISTANT_MANAGE, PERMISSIONS.PLATFORM_MANAGE],
      },
      {
        id: 'ai-unanswered',
        href: '/admin/ai-assistant/unanswered',
        matchPaths: ['/admin/ai-assistant/unanswered'],
        label: 'Unanswered & Review',
        description: 'Review unanswered questions and resolve knowledge base gaps.',
        icon: MessageSquare,
        perms: [PERMISSIONS.AI_ASSISTANT_MANAGE, PERMISSIONS.PLATFORM_MANAGE],
      },
      {
        id: 'ai-settings',
        href: '/admin/ai-assistant/settings',
        matchPaths: ['/admin/ai-assistant/settings'],
        label: 'AI Assistant Settings',
        description: 'Configure chatbot status, languages, voice input, and rate limits.',
        icon: SlidersHorizontal,
        perms: [PERMISSIONS.AI_ASSISTANT_MANAGE, PERMISSIONS.PLATFORM_MANAGE],
      },
    ],
  },
  {
    id: 'administration-security',
    heading: 'Administration & Security',
    icon: ShieldCheck,
    items: [
      {
        id: 'admin-history',
        href: '/admin/website-administration/history',
        matchPaths: ['/admin/website-administration/history'],
        label: 'Activity History',
        description: 'Chronological administrator appointments, transfers, and role changes.',
        icon: History,
        perms: [PERMISSIONS.WEBSITE_ADMIN_MANAGE, PERMISSIONS.AUDIT_READ],
      },
      {
        id: 'audit-logs',
        href: '/admin/audit-logs',
        matchPaths: ['/admin/audit-logs'],
        label: 'Audit Logs',
        description: 'Platform security audit trail, authentication events, and system activity.',
        icon: Lock,
        perms: [PERMISSIONS.AUDIT_READ, PERMISSIONS.PLATFORM_MANAGE],
      },
      {
        id: 'backup-recovery',
        href: '/admin/security/backup',
        matchPaths: ['/admin/security/backup'],
        label: 'Backup & Recovery',
        description: 'Database inventory and sanitized configuration snapshot exports.',
        icon: Database,
        perms: [PERMISSIONS.PLATFORM_MANAGE],
      },
    ],
  },
];

export const SETTINGS_NAV_ITEMS: AdminNavItem[] = [
  {
    id: 'settings-general',
    href: '/admin/settings?section=general',
    matchPaths: ['/admin/settings'],
    queryMatch: { key: 'section', value: 'general' },
    label: 'General Settings',
    description: 'Platform branding defaults, support contacts, locale, and regional preferences.',
    icon: SlidersHorizontal,
    perms: [PERMISSIONS.SETTINGS_MANAGE, PERMISSIONS.PLATFORM_MANAGE],
  },
  {
    id: 'settings-website',
    href: '/admin/settings?section=website',
    matchPaths: ['/admin/settings'],
    queryMatch: { key: 'section', value: 'website' },
    label: 'Website Settings',
    description: 'Global public website controls, portal modules, and CMS shortcuts.',
    icon: Globe,
    perms: [PERMISSIONS.SETTINGS_MANAGE, PERMISSIONS.CMS_MANAGE, PERMISSIONS.PLATFORM_MANAGE],
  },
  {
    id: 'settings-seo',
    href: '/admin/cms/seo',
    matchPaths: ['/admin/cms/seo'],
    label: 'SEO Settings',
    description: 'Global search metadata, keywords, Open Graph sharing image, and indexing rules.',
    icon: Search,
    perms: [PERMISSIONS.CMS_MANAGE, PERMISSIONS.SETTINGS_MANAGE],
  },
  {
    id: 'settings-email',
    href: '/admin/settings?section=email',
    matchPaths: ['/admin/settings'],
    queryMatch: { key: 'section', value: 'email' },
    label: 'Email Settings',
    description: 'Outgoing SMTP sender metadata and mail delivery preferences.',
    icon: Mail,
    perms: [PERMISSIONS.SETTINGS_MANAGE, PERMISSIONS.PLATFORM_MANAGE],
  },
  {
    id: 'settings-notifications',
    href: '/admin/settings?section=notifications',
    matchPaths: ['/admin/settings'],
    queryMatch: { key: 'section', value: 'notifications' },
    label: 'Notification Settings',
    description: 'Manage notification preferences and send verified-member broadcasts.',
    icon: Bell,
    perms: [PERMISSIONS.SETTINGS_MANAGE, PERMISSIONS.NOTIFICATIONS_SEND, PERMISSIONS.PLATFORM_MANAGE],
  },
  {
    id: 'settings-security',
    href: '/admin/security',
    matchPaths: ['/admin/security'],
    label: 'Security Settings',
    description: 'Monitor administrator security posture, failed logins, and active sessions.',
    icon: ShieldCheck,
    perms: [PERMISSIONS.AUDIT_READ, PERMISSIONS.PLATFORM_MANAGE, PERMISSIONS.WEBSITE_ADMIN_MANAGE],
  },
  {
    id: 'settings-auth',
    href: '/admin/security/auth',
    matchPaths: ['/admin/security/auth'],
    label: 'Login & Registration Settings',
    description: 'Control email login, Google OAuth, OTP login, and public member registration.',
    icon: KeyRound,
    perms: [PERMISSIONS.SETTINGS_MANAGE, PERMISSIONS.PLATFORM_MANAGE],
  },
  {
    id: 'settings-maintenance',
    href: '/admin/cms/maintenance',
    matchPaths: ['/admin/cms/maintenance'],
    label: 'Maintenance Mode',
    description: 'Enable scheduled maintenance mode (HTTP 503), custom notice, and ETA.',
    icon: Wrench,
    perms: [PERMISSIONS.SETTINGS_MANAGE, PERMISSIONS.CMS_MANAGE, PERMISSIONS.PLATFORM_MANAGE],
  },
  {
    id: 'settings-system',
    href: '/admin/settings?section=system',
    matchPaths: ['/admin/settings'],
    queryMatch: { key: 'section', value: 'system' },
    label: 'System Settings',
    description: 'Maintenance quick toggle, system error tracking, and key/value parameters.',
    icon: Activity,
    perms: [PERMISSIONS.SETTINGS_MANAGE, PERMISSIONS.PLATFORM_MANAGE],
  },
  {
    id: 'settings-app-releases',
    href: '/admin/settings/app-releases',
    matchPaths: ['/admin/settings/app-releases'],
    label: 'Android APK Releases',
    description: 'Super Admin control for independent Member & Admin Android APK releases.',
    icon: Smartphone,
    roles: [RoleCode.SUPER_ADMIN],
  },
];

export function hasStrictItemAccess(
  user: AuthUserSummary | null | undefined,
  item: { perms?: readonly PermissionCode[]; roles?: readonly RoleCode[] },
): boolean {
  if (!user) return false;
  if (item.roles && item.roles.length > 0) {
    const hasRole = Boolean(user.roles?.some((r) => item.roles!.includes(r)));
    if (!hasRole) return false;
  }
  return hasAnyPermission(user, item.perms);
}

export function isNavItemActive(
  item: AdminNavItem,
  pathname: string,
  searchParamsStr: string,
): boolean {
  if (item.excludePrefixes?.some((p) => pathname === p || pathname.startsWith(p))) {
    return false;
  }
  const baseHref = item.href.split('?')[0];

  if (item.queryMatch) {
    if (pathname !== baseHref) return false;
    const sp = new URLSearchParams(searchParamsStr);
    const val = sp.get(item.queryMatch.key);
    if (!val && item.queryMatch.value === 'general') {
      return true;
    }
    return val === item.queryMatch.value;
  }

  if (item.matchPaths?.includes(pathname)) return true;
  if (item.matchPrefixes?.some((p) => pathname.startsWith(p))) return true;
  if (baseHref === '/admin') return pathname === '/admin';
  return pathname === baseHref;
}

export type AdminBreadcrumbEntry = {
  label: string;
  href?: string;
};

export type ResolvedAdminRouteMeta = {
  groupId: string;
  groupHeading: string;
  isSettings: boolean;
  title: string;
  description: string;
  breadcrumbs: AdminBreadcrumbEntry[];
};

export function resolveAdminRouteMeta(
  pathname: string,
  searchParamsStr = '',
): ResolvedAdminRouteMeta {
  // 1. Check consolidated Settings items first
  for (const sItem of SETTINGS_NAV_ITEMS) {
    if (isNavItemActive(sItem, pathname, searchParamsStr)) {
      return {
        groupId: 'settings',
        groupHeading: 'Settings',
        isSettings: true,
        title: sItem.label,
        description: sItem.description,
        breadcrumbs: [
          { label: 'Dashboard', href: '/admin' },
          { label: 'Settings', href: '/admin/settings?section=general' },
          { label: sItem.label },
        ],
      };
    }
  }

  // 2. Check main navigation groups
  for (const group of ADMIN_NAV_GROUPS) {
    for (const item of group.items) {
      if (isNavItemActive(item, pathname, searchParamsStr)) {
        const isOverview = item.href === '/admin';
        const isNestedDetail =
          !item.matchPaths?.includes(pathname) &&
          item.matchPrefixes?.some((p) => pathname.startsWith(p));

        const crumbs: AdminBreadcrumbEntry[] = isOverview
          ? [{ label: 'Dashboard' }, { label: 'Executive Overview' }]
          : [
              { label: 'Dashboard', href: '/admin' },
              { label: group.heading, href: group.items[0]?.href },
              isNestedDetail
                ? { label: item.label, href: item.href }
                : { label: item.label },
            ];

        if (isNestedDetail) {
          crumbs.push({ label: 'Details' });
        }

        return {
          groupId: group.id,
          groupHeading: group.heading,
          isSettings: false,
          title: item.label,
          description: item.description,
          breadcrumbs: crumbs,
        };
      }
    }
  }

  // Fallback for unmatched routes / error states
  return {
    groupId: 'dashboard',
    groupHeading: 'Dashboard',
    isSettings: false,
    title: 'Administration Portal',
    description: 'Babar Community Enterprise Management Console.',
    breadcrumbs: [{ label: 'Dashboard', href: '/admin' }, { label: 'Workspace' }],
  };
}
