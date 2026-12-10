import { ForbiddenException, Injectable } from '@nestjs/common';
import { AuthUserSummary, MaintenanceConfig, PERMISSIONS, RoleCode } from '@babar/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.module';
import { sanitizeSafeUrl } from '../common/utils/security-sanitize.util';

const MAINTENANCE_KEY = 'maintenance_mode';

const DEFAULT_MAINTENANCE: MaintenanceConfig = {
  enabled: false,
  heading: 'Platform Under Scheduled Maintenance',
  announcement:
    'The Babar Community Digital Platform is undergoing scheduled upgrades to serve you better. Please check back shortly.',
  illustrationStyle: 'wrench',
  illustrationUrl: null,
  expectedCompletionAt: null,
  contactEmail: 'support@babarcommunity.org',
  contactPhone: null,
  contactNote: 'For urgent community assistance, reach our central office.',
  showSocialLinks: true,
  updatedAt: null,
  updatedByName: null,
};

@Injectable()
export class MaintenanceService {
  private cachedConfig: MaintenanceConfig | null = null;
  private cacheExpiresAt = 0;

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async getConfig(bypassCache = false): Promise<MaintenanceConfig> {
    const now = Date.now();
    if (!bypassCache && this.cachedConfig && now < this.cacheExpiresAt) {
      return this.cachedConfig;
    }

    try {
      const rec = await this.prisma.systemSetting.findUnique({
        where: { key: MAINTENANCE_KEY },
      });
      if (!rec || !rec.value) {
        this.cachedConfig = DEFAULT_MAINTENANCE;
        this.cacheExpiresAt = now + 3000;
        return DEFAULT_MAINTENANCE;
      }

      const parsed = JSON.parse(rec.value) as Partial<MaintenanceConfig>;
      const validStyles = ['wrench', 'shield', 'upgrade', 'clock', 'custom'] as const;
      const illustrationStyle = validStyles.includes(parsed.illustrationStyle as (typeof validStyles)[number])
        ? (parsed.illustrationStyle as MaintenanceConfig['illustrationStyle'])
        : 'wrench';

      const config: MaintenanceConfig = {
        enabled: Boolean(parsed.enabled),
        heading:
          typeof parsed.heading === 'string' && parsed.heading.trim()
            ? parsed.heading.trim()
            : DEFAULT_MAINTENANCE.heading,
        announcement:
          typeof parsed.announcement === 'string' && parsed.announcement.trim()
            ? parsed.announcement.trim()
            : DEFAULT_MAINTENANCE.announcement,
        illustrationStyle,
        illustrationUrl:
          typeof parsed.illustrationUrl === 'string' && parsed.illustrationUrl.trim()
            ? parsed.illustrationUrl.trim()
            : null,
        expectedCompletionAt:
          typeof parsed.expectedCompletionAt === 'string' && parsed.expectedCompletionAt
            ? parsed.expectedCompletionAt
            : null,
        contactEmail:
          typeof parsed.contactEmail === 'string' && parsed.contactEmail.trim()
            ? parsed.contactEmail.trim()
            : null,
        contactPhone:
          typeof parsed.contactPhone === 'string' && parsed.contactPhone.trim()
            ? parsed.contactPhone.trim()
            : null,
        contactNote:
          typeof parsed.contactNote === 'string' && parsed.contactNote.trim()
            ? parsed.contactNote.trim()
            : null,
        showSocialLinks: parsed.showSocialLinks !== undefined ? Boolean(parsed.showSocialLinks) : true,
        updatedAt: parsed.updatedAt || rec.updatedAt.toISOString(),
        updatedByName: parsed.updatedByName || null,
      };
      this.cachedConfig = config;
      this.cacheExpiresAt = now + 3000;
      return config;
    } catch {
      return DEFAULT_MAINTENANCE;
    }
  }

  async getSocialLinksFromFooter(): Promise<Record<string, string>> {
    try {
      const footerRec = await this.prisma.siteSetting.findUnique({
        where: { key: 'cms_footer' },
      });
      const val = (footerRec?.valueJson || {}) as { socialLinks?: Record<string, string> };
      return val.socialLinks || {};
    } catch {
      return {};
    }
  }

  async updateConfig(
    actor: AuthUserSummary,
    body: Partial<MaintenanceConfig>,
  ): Promise<MaintenanceConfig> {
    const allowed =
      actor.roles.includes(RoleCode.SUPER_ADMIN) ||
      actor.roles.includes(RoleCode.MAIN_ADMIN) ||
      actor.permissions.includes(PERMISSIONS.SETTINGS_MANAGE);
    if (!allowed) {
      throw new ForbiddenException('Only authorized administrators can configure Maintenance Mode.');
    }

    const current = await this.getConfig(true);
    const validStyles = ['wrench', 'shield', 'upgrade', 'clock', 'custom'] as const;
    const style = validStyles.includes(body.illustrationStyle as (typeof validStyles)[number])
      ? (body.illustrationStyle as MaintenanceConfig['illustrationStyle'])
      : current.illustrationStyle;

    const nextConfig: MaintenanceConfig = {
      enabled: body.enabled !== undefined ? Boolean(body.enabled) : current.enabled,
      heading:
        typeof body.heading === 'string' && body.heading.trim()
          ? body.heading.trim().slice(0, 180)
          : current.heading,
      announcement:
        typeof body.announcement === 'string' && body.announcement.trim()
          ? body.announcement.trim().slice(0, 1500)
          : current.announcement,
      illustrationStyle: style,
      illustrationUrl:
        body.illustrationUrl !== undefined
          ? sanitizeSafeUrl(body.illustrationUrl)
          : current.illustrationUrl,
      expectedCompletionAt:
        body.expectedCompletionAt !== undefined
          ? body.expectedCompletionAt?.trim() || null
          : current.expectedCompletionAt,
      contactEmail:
        body.contactEmail !== undefined ? body.contactEmail?.trim() || null : current.contactEmail,
      contactPhone:
        body.contactPhone !== undefined ? body.contactPhone?.trim() || null : current.contactPhone,
      contactNote:
        body.contactNote !== undefined ? body.contactNote?.trim() || null : current.contactNote,
      showSocialLinks:
        body.showSocialLinks !== undefined
          ? Boolean(body.showSocialLinks)
          : current.showSocialLinks,
      updatedAt: new Date().toISOString(),
      updatedByName: actor.fullName,
    };

    const setting = await this.prisma.systemSetting.upsert({
      where: { key: MAINTENANCE_KEY },
      update: {
        value: JSON.stringify(nextConfig),
        description:
          'Platform Maintenance Mode toggle, heading, message, illustration, contact details, and recovery ETA',
        isPublic: true,
      },
      create: {
        key: MAINTENANCE_KEY,
        value: JSON.stringify(nextConfig),
        description:
          'Platform Maintenance Mode toggle, heading, message, illustration, contact details, and recovery ETA',
        isPublic: true,
      },
    });

    this.cachedConfig = nextConfig;
    this.cacheExpiresAt = Date.now() + 3000;

    const action =
      body.enabled !== undefined && body.enabled !== current.enabled
        ? nextConfig.enabled
          ? 'MAINTENANCE_MODE_ENABLED'
          : 'MAINTENANCE_MODE_DISABLED'
        : 'MAINTENANCE_MODE_UPDATED';

    await this.auditService.log({
      actorId: actor.id,
      action,
      entityType: 'SystemSetting',
      entityId: setting.id,
      metadata: {
        enabled: nextConfig.enabled,
        heading: nextConfig.heading,
        expectedCompletionAt: nextConfig.expectedCompletionAt,
        illustrationStyle: nextConfig.illustrationStyle,
        showSocialLinks: nextConfig.showSocialLinks,
      },
    });

    return nextConfig;
  }
}
