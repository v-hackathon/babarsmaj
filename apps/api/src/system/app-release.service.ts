import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AppTarget } from '@prisma/client';
import {
  AppReleaseSummary,
  AppTarget as SharedAppTarget,
  AppVersionCheckResponse,
  AuthUserSummary,
  RoleCode,
} from '@babar/shared-types';
import { createAppReleaseSchema } from '@babar/validation';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.module';

const PACKAGE_BY_APP_TARGET: Record<AppTarget, string> = {
  MEMBER_ANDROID: 'org.babarcommunity.member',
  ADMIN_ANDROID: 'org.babarcommunity.admin',
};

@Injectable()
export class AppReleaseService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  private assertSuperAdmin(actor: AuthUserSummary): void {
    if (!actor?.roles?.includes(RoleCode.SUPER_ADMIN)) {
      throw new ForbiddenException(
        'Only Super Admins can manage Android APK releases.',
      );
    }
  }

  private normalizeFingerprint(raw: string): string {
    const clean = raw.replace(/:/g, '').trim().toUpperCase();
    return clean.match(/.{1,2}/g)?.join(':') || raw.trim().toUpperCase();
  }

  resolveAppTarget(raw?: string): AppTarget {
    const norm = (raw || '').trim().toUpperCase();
    if (norm === 'MEMBER' || norm === 'MEMBER_ANDROID') {
      return AppTarget.MEMBER_ANDROID;
    }
    if (norm === 'ADMIN' || norm === 'ADMIN_ANDROID') {
      return AppTarget.ADMIN_ANDROID;
    }
    throw new BadRequestException(
      'Invalid app parameter. Expected "member" or "admin".',
    );
  }

  private toSummary(row: {
    id: string;
    appTarget: AppTarget;
    packageId: string;
    versionName: string;
    versionCode: number;
    minSupportedVersionCode: number;
    isMandatory: boolean;
    releaseNotesEn: string;
    releaseNotesGu: string | null;
    releaseNotesHi: string | null;
    apkUrl: string;
    sha256Checksum: string;
    signingCertSha256: string;
    fileSizeBytes: number | null;
    isActive: boolean;
    publishedAt: Date;
  }): AppReleaseSummary {
    return {
      id: row.id,
      appTarget: row.appTarget as unknown as SharedAppTarget,
      packageId: row.packageId,
      versionName: row.versionName,
      versionCode: row.versionCode,
      minSupportedVersionCode: row.minSupportedVersionCode,
      isMandatory: row.isMandatory,
      releaseNotesEn: row.releaseNotesEn,
      releaseNotesGu: row.releaseNotesGu,
      releaseNotesHi: row.releaseNotesHi,
      apkUrl: row.apkUrl,
      sha256Checksum: row.sha256Checksum,
      signingCertSha256: row.signingCertSha256,
      fileSizeBytes: row.fileSizeBytes,
      isActive: row.isActive,
      publishedAt: row.publishedAt.toISOString(),
    };
  }

  async checkLatestRelease(params: {
    app?: string;
    packageId?: string;
    versionCode?: string;
  }): Promise<AppVersionCheckResponse> {
    const appTarget = this.resolveAppTarget(params.app);
    const expectedPackageId = PACKAGE_BY_APP_TARGET[appTarget];

    if (params.packageId && params.packageId.trim() !== expectedPackageId) {
      throw new BadRequestException(
        `Package ID mismatch for ${appTarget}. Expected ${expectedPackageId}.`,
      );
    }

    const parsedCode = Number(params.versionCode || '0');
    const installedVersionCode =
      Number.isFinite(parsedCode) && parsedCode >= 0 ? Math.floor(parsedCode) : 0;

    const latest = await this.prisma.appRelease.findFirst({
      where: { appTarget, isActive: true },
      orderBy: { versionCode: 'desc' },
    });

    const checkedAt = new Date().toISOString();
    if (!latest) {
      return {
        appTarget: appTarget as unknown as SharedAppTarget,
        packageId: expectedPackageId,
        installedVersionCode,
        latestReleaseAvailable: false,
        updateAvailable: false,
        isMandatory: false,
        checkedAt,
      };
    }

    const updateAvailable = latest.versionCode > installedVersionCode;
    const isMandatory =
      updateAvailable &&
      (latest.isMandatory || installedVersionCode < latest.minSupportedVersionCode);

    return {
      appTarget: appTarget as unknown as SharedAppTarget,
      packageId: latest.packageId,
      installedVersionCode,
      latestReleaseAvailable: true,
      updateAvailable,
      isMandatory,
      latestVersionName: latest.versionName,
      latestVersionCode: latest.versionCode,
      minSupportedVersionCode: latest.minSupportedVersionCode,
      releaseNotes: {
        en: latest.releaseNotesEn,
        gu: latest.releaseNotesGu,
        hi: latest.releaseNotesHi,
      },
      apkUrl: latest.apkUrl,
      sha256Checksum: latest.sha256Checksum,
      signingCertSha256: latest.signingCertSha256,
      fileSizeBytes: latest.fileSizeBytes,
      checkedAt,
    };
  }

  async listReleases(actor: AuthUserSummary, app?: string): Promise<AppReleaseSummary[]> {
    this.assertSuperAdmin(actor);
    const where = app ? { appTarget: this.resolveAppTarget(app) } : {};
    const rows = await this.prisma.appRelease.findMany({
      where,
      orderBy: [{ appTarget: 'asc' }, { versionCode: 'desc' }],
      take: 50,
    });
    return rows.map((r) => this.toSummary(r));
  }

  async createRelease(actor: AuthUserSummary, body: unknown): Promise<AppReleaseSummary> {
    this.assertSuperAdmin(actor);
    const parsed = createAppReleaseSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: 'Invalid APK release metadata.',
        errors: parsed.error.flatten().fieldErrors,
      });
    }

    const input = parsed.data;
    const existing = await this.prisma.appRelease.findUnique({
      where: {
        appTarget_versionCode: {
          appTarget: input.appTarget as unknown as AppTarget,
          versionCode: input.versionCode,
        },
      },
    });
    if (existing) {
      throw new ConflictException(
        `Version code ${input.versionCode} already exists for ${input.appTarget}.`,
      );
    }

    const created = await this.prisma.appRelease.create({
      data: {
        appTarget: input.appTarget as unknown as AppTarget,
        packageId: input.packageId,
        versionName: input.versionName,
        versionCode: input.versionCode,
        minSupportedVersionCode: input.minSupportedVersionCode,
        isMandatory: input.isMandatory,
        releaseNotesEn: input.releaseNotesEn,
        releaseNotesGu: input.releaseNotesGu || null,
        releaseNotesHi: input.releaseNotesHi || null,
        apkUrl: input.apkUrl,
        sha256Checksum: input.sha256Checksum.toLowerCase(),
        signingCertSha256: this.normalizeFingerprint(input.signingCertSha256),
        fileSizeBytes: input.fileSizeBytes ?? null,
        isActive: true,
        publishedById: actor.id,
      },
    });

    await this.auditService.log({
      actorId: actor.id,
      action: 'APP_RELEASE_PUBLISHED',
      entityType: 'AppRelease',
      entityId: created.id,
      metadata: {
        appTarget: created.appTarget,
        packageId: created.packageId,
        versionName: created.versionName,
        versionCode: created.versionCode,
        isMandatory: created.isMandatory,
      },
    });

    return this.toSummary(created);
  }

  async deactivateRelease(actor: AuthUserSummary, id: string): Promise<AppReleaseSummary> {
    this.assertSuperAdmin(actor);
    const existing = await this.prisma.appRelease.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('App release not found.');
    }
    const updated = await this.prisma.appRelease.update({
      where: { id },
      data: { isActive: false },
    });

    await this.auditService.log({
      actorId: actor.id,
      action: 'APP_RELEASE_DEACTIVATED',
      entityType: 'AppRelease',
      entityId: id,
      metadata: {
        appTarget: updated.appTarget,
        versionCode: updated.versionCode,
      },
    });

    return this.toSummary(updated);
  }
}
