import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CityDepartmentCode,
  InterestStatus,
  MatrimonialPhotoStatus,
  MatrimonialProfileFor,
  MatrimonialReportType,
  MatrimonialStatus,
  Prisma,
  ReportStatus,
  VerificationStatus,
} from '@prisma/client';
import * as crypto from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.module';
import { StorageService } from '../storage/storage.module';
import { PdfService } from '../pdf/pdf.module';
import { NotificationService } from '../notifications/notifications.service';
import { CityRoutingService } from '../cities/cities.service';
import { AuthUserSummary, LocaleCode, PERMISSIONS, RoleCode } from '@babar/shared-types';
import { matrimonialProfileSchema, matrimonialProfileUpdateSchema } from '@babar/validation';
import { escapeHtml } from '../common/utils/security-sanitize.util';

@Injectable()
export class MatrimonialService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly storageService: StorageService,
    private readonly pdfService: PdfService,
    private readonly notifications: NotificationService,
    private readonly cityRouting: CityRoutingService,
  ) {}

  private calculateAge(dob: Date): number {
    const today = new Date();
    let age = today.getFullYear() - dob.getFullYear();
    const m = today.getMonth() - dob.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) age--;
    return age;
  }

  private isMatrimonialAdmin(actor: AuthUserSummary): boolean {
    return (
      actor.roles.includes(RoleCode.SUPER_ADMIN) ||
      actor.permissions.includes(PERMISSIONS.MATRIMONIAL_MODERATE)
    );
  }

  private assertAuthorizedViewer(actor: AuthUserSummary): void {
    if (this.isMatrimonialAdmin(actor)) return;
    if (actor.verificationStatus !== VerificationStatus.VERIFIED) {
      throw new ForbiddenException(
        'Only verified community members can browse matrimonial profiles.',
      );
    }
  }

  async createProfile(userId: string, body: unknown) {
    const parsed = matrimonialProfileSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: 'Validation failed',
        errors: parsed.error.flatten().fieldErrors,
      });
    }
    const input = parsed.data;
    const dob = new Date(input.dateOfBirth);
    if (Number.isNaN(dob.getTime()) || dob > new Date()) {
      throw new BadRequestException('Invalid date of birth.');
    }

    const age = this.calculateAge(dob);
    const minLegalAge = input.profileFor === 'GROOM' ? 21 : 18;
    if (age < minLegalAge) {
      throw new ForbiddenException(
        `Minors cannot create matrimonial profiles. Minimum legal age is ${minLegalAge} years.`,
      );
    }

    const member = await this.prisma.memberProfile.findUniqueOrThrow({ where: { userId } });
    const dup = await this.prisma.matrimonialProfile.findFirst({
      where: {
        memberId: member.id,
        deletedAt: null,
        fullName: { equals: input.fullName, mode: 'insensitive' },
        dateOfBirth: dob,
      },
    });
    if (dup) {
      throw new ConflictException(
        `A matrimonial profile for ${input.fullName} with the same date of birth already exists (${dup.profileCode}).`,
      );
    }

    const profileCode = `BCM-${new Date().getFullYear()}-${crypto.randomInt(10000, 99999)}`;

    const profile = await this.prisma.$transaction(async (tx) => {
      const p = await tx.matrimonialProfile.create({
        data: {
          memberId: member.id,
          profileCode,
          profileFor: input.profileFor as MatrimonialProfileFor,
          fullName: input.fullName,
          dateOfBirth: dob,
          heightCm: input.heightCm,
          maritalStatus: input.maritalStatus as never,
          education: input.education,
          occupation: input.occupation,
          annualIncomeRange: input.annualIncomeRange,
          city: input.city,
          district: input.district,
          state: input.state,
          nativeVillage: input.nativeVillage,
          fatherName: input.fatherName,
          motherName: input.motherName,
          siblingsCount: input.siblingsCount,
          aboutSelf: input.aboutSelf,
          hobbies: input.hobbies,
          contactShareConsent: input.contactShareConsent,
          photoShareConsent: input.photoShareConsent ?? true,
          rulesAccepted: Boolean(input.rulesAccepted),
          status: MatrimonialStatus.PENDING_APPROVAL,
        },
      });

      await tx.matrimonialPreference.create({
        data: {
          profileId: p.id,
          partnerAgeMin: input.partnerAgeMin,
          partnerAgeMax: input.partnerAgeMax,
          partnerEducation: input.partnerEducation,
          partnerLocation: input.partnerLocation,
          partnerExpectations: input.partnerExpectations,
        },
      });

      await tx.matrimonialProfileAuditLog.create({
        data: {
          profileId: p.id,
          actorId: userId,
          action: 'PROFILE_CREATED',
          previousStatus: null,
          newStatus: MatrimonialStatus.PENDING_APPROVAL,
          reason: 'Member submitted new matrimonial profile',
        },
      });

      return p;
    });

    const route = await this.cityRouting.registerRequest({
      entityType: 'MATRIMONIAL_PROFILE',
      entityId: profile.id,
      memberId: member.id,
      cityName: input.city,
      departmentCode: CityDepartmentCode.MATRIMONIAL,
      status: MatrimonialStatus.PENDING_APPROVAL,
      title: `New Matrimonial Profile (${profile.profileCode})`,
      linkUrl: `/admin/matrimonial/${profile.id}`,
    });

    const routedProfile = await this.prisma.matrimonialProfile.update({
      where: { id: profile.id },
      data: {
        cityId: route.cityId,
        assignedCityId: route.assignedCityId,
        assignedAdminId: route.assignedAdminId,
        isFallbackAssigned: route.isFallbackAssigned,
      },
    });

    await this.auditService.log({
      actorId: userId,
      action: 'MATRIMONIAL_PROFILE_CREATED',
      entityType: 'MatrimonialProfile',
      entityId: profile.id,
      metadata: {
        city: input.city,
        assignedCityId: route.assignedCityId,
        isFallbackAssigned: route.isFallbackAssigned,
      },
    });

    return routedProfile;
  }

  async getMyProfiles(userId: string) {
    const member = await this.prisma.memberProfile.findUniqueOrThrow({ where: { userId } });
    const profiles = await this.prisma.matrimonialProfile.findMany({
      where: { memberId: member.id, deletedAt: null },
      include: {
        preferences: true,
        photos: {
          where: { deletedAt: null },
          orderBy: [{ isPrimary: 'desc' }, { createdAt: 'desc' }],
        },
        sentInterests: {
          include: {
            toProfile: { select: { id: true, profileCode: true, fullName: true, city: true } },
          },
        },
        receivedInterests: {
          include: {
            fromProfile: {
              select: {
                id: true,
                profileCode: true,
                fullName: true,
                city: true,
                education: true,
                occupation: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return Promise.all(
      profiles.map(async (p) => ({
        ...p,
        age: this.calculateAge(p.dateOfBirth),
        photos: await Promise.all(
          p.photos.map(async (ph) => ({
            ...ph,
            signedUrl: await this.storageService.getSignedDownloadUrl(ph.storageKey, 3600),
          })),
        ),
        receivedInterests: await Promise.all(
          p.receivedInterests.map(async (ri: any) => ({
            ...ri,
            contactDetails:
              ri.status === InterestStatus.ACCEPTED && ri.fromProfile
                ? await this.resolveMutualContact(ri.fromProfileId)
                : null,
          })),
        ),
        sentInterests: await Promise.all(
          p.sentInterests.map(async (si: any) => ({
            ...si,
            contactDetails:
              si.status === InterestStatus.ACCEPTED && si.toProfile
                ? await this.resolveMutualContact(si.toProfileId)
                : null,
          })),
        ),
      })),
    );
  }

  private async resolveMutualContact(profileId: string) {
    const prof = await this.prisma.matrimonialProfile.findUnique({
      where: { id: profileId },
      include: {
        member: { select: { mobileNumber: true, user: { select: { email: true } } } },
      },
    });
    if (!prof || !prof.contactShareConsent) return null;
    return {
      mobileNumber: prof.member.mobileNumber,
      email: prof.member.user.email,
    };
  }

  async updateMyMatrimonialProfile(actor: AuthUserSummary, profileId: string, body: unknown) {
    const parsed = matrimonialProfileUpdateSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: 'Validation failed',
        errors: parsed.error.flatten().fieldErrors,
      });
    }
    const existing = await this.prisma.matrimonialProfile.findFirst({
      where: { id: profileId, deletedAt: null },
    });
    if (!existing || existing.memberId !== actor.memberId) {
      throw new ForbiddenException('You can only edit your own matrimonial profile.');
    }
    const d = parsed.data;

    let nextDob: Date | undefined;
    if (d.dateOfBirth) {
      nextDob = new Date(d.dateOfBirth);
      if (Number.isNaN(nextDob.getTime()) || nextDob > new Date()) {
        throw new BadRequestException('Invalid date of birth.');
      }
      const recalculatedAge = this.calculateAge(nextDob);
      const minAge = existing.profileFor === 'GROOM' ? 21 : 18;
      if (recalculatedAge < minAge) {
        throw new ForbiddenException(`Minimum legal age is ${minAge} years.`);
      }
    }

    const coreEdited =
      (d.fullName && d.fullName !== existing.fullName) ||
      Boolean(nextDob && nextDob.toISOString().slice(0, 10) !== existing.dateOfBirth.toISOString().slice(0, 10)) ||
      (d.education && d.education !== existing.education) ||
      (d.occupation && d.occupation !== existing.occupation) ||
      (d.city && d.city !== existing.city);

    let nextStatus: MatrimonialStatus | undefined =
      d.status && (existing.status === MatrimonialStatus.APPROVED || existing.status === MatrimonialStatus.DEACTIVATED)
        ? (d.status as MatrimonialStatus)
        : undefined;
    if (!d.status && existing.status === MatrimonialStatus.REJECTED) {
      nextStatus = MatrimonialStatus.PENDING_APPROVAL;
    } else if (!d.status && coreEdited && existing.status === MatrimonialStatus.APPROVED) {
      nextStatus = MatrimonialStatus.PENDING_APPROVAL;
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.matrimonialProfile.update({
        where: { id: profileId },
        data: {
          ...(d.fullName ? { fullName: d.fullName } : {}),
          ...(nextDob ? { dateOfBirth: nextDob } : {}),
          ...(d.heightCm !== undefined ? { heightCm: d.heightCm } : {}),
          ...(d.maritalStatus ? { maritalStatus: d.maritalStatus as never } : {}),
          ...(d.education ? { education: d.education } : {}),
          ...(d.occupation ? { occupation: d.occupation } : {}),
          ...(d.annualIncomeRange !== undefined ? { annualIncomeRange: d.annualIncomeRange } : {}),
          ...(d.city ? { city: d.city } : {}),
          ...(d.district ? { district: d.district } : {}),
          ...(d.state ? { state: d.state } : {}),
          ...(d.nativeVillage !== undefined ? { nativeVillage: d.nativeVillage } : {}),
          ...(d.fatherName ? { fatherName: d.fatherName } : {}),
          ...(d.motherName ? { motherName: d.motherName } : {}),
          ...(d.siblingsCount !== undefined ? { siblingsCount: d.siblingsCount } : {}),
          ...(d.aboutSelf !== undefined ? { aboutSelf: d.aboutSelf } : {}),
          ...(d.hobbies !== undefined ? { hobbies: d.hobbies } : {}),
          ...(d.contactShareConsent !== undefined ? { contactShareConsent: d.contactShareConsent } : {}),
          ...(d.photoShareConsent !== undefined ? { photoShareConsent: d.photoShareConsent } : {}),
          ...(nextStatus
            ? {
                status: nextStatus,
                ...(existing.status === MatrimonialStatus.REJECTED ? { moderationNote: null } : {}),
              }
            : {}),
        },
      });

      if (nextStatus && nextStatus !== existing.status) {
        await tx.matrimonialProfileAuditLog.create({
          data: {
            profileId,
            actorId: actor.id,
            action:
              existing.status === MatrimonialStatus.REJECTED
                ? 'PROFILE_RESUBMITTED'
                : 'PROFILE_UPDATED',
            previousStatus: existing.status,
            newStatus: nextStatus,
            reason:
              existing.status === MatrimonialStatus.REJECTED
                ? 'Member updated rejected profile and resubmitted for review'
                : 'Member updated profile visibility or core fields',
          },
        });
      }

      if (
        d.partnerAgeMin !== undefined ||
        d.partnerAgeMax !== undefined ||
        d.partnerEducation !== undefined ||
        d.partnerLocation !== undefined ||
        d.partnerExpectations !== undefined
      ) {
        await tx.matrimonialPreference.upsert({
          where: { profileId },
          update: {
            ...(d.partnerAgeMin !== undefined ? { partnerAgeMin: d.partnerAgeMin } : {}),
            ...(d.partnerAgeMax !== undefined ? { partnerAgeMax: d.partnerAgeMax } : {}),
            ...(d.partnerEducation !== undefined ? { partnerEducation: d.partnerEducation } : {}),
            ...(d.partnerLocation !== undefined ? { partnerLocation: d.partnerLocation } : {}),
            ...(d.partnerExpectations !== undefined ? { partnerExpectations: d.partnerExpectations } : {}),
          },
          create: {
            profileId,
            partnerAgeMin: d.partnerAgeMin,
            partnerAgeMax: d.partnerAgeMax,
            partnerEducation: d.partnerEducation,
            partnerLocation: d.partnerLocation,
            partnerExpectations: d.partnerExpectations,
          },
        });
      }
    });

    return this.prisma.matrimonialProfile.findUnique({
      where: { id: profileId },
      include: { preferences: true, photos: { where: { deletedAt: null } } },
    });
  }

  private validateMatrimonialImageFile(file?: {
    buffer: Buffer;
    mimetype: string;
    originalname: string;
    size: number;
  }) {
    if (!file) {
      throw new BadRequestException('Please attach an image file.');
    }
    const allowed = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
    if (!allowed.has(file.mimetype)) {
      throw new BadRequestException('Only JPG, PNG, and WebP image files are allowed for matrimonial photos.');
    }
    const maxBytes = 5 * 1024 * 1024;
    if (file.size <= 0 || file.size > maxBytes) {
      throw new BadRequestException('Matrimonial photograph size must be between 1 byte and 5 MB.');
    }
    return this.storageService.inspectAndValidateImage(file.buffer, file.mimetype, {
      minWidth: 100,
      minHeight: 100,
      maxWidth: 8000,
      maxHeight: 8000,
    });
  }

  private async promoteNextPrimaryPhoto(tx: Prisma.TransactionClient, profileId: string) {
    const next = await tx.matrimonialPhoto.findFirst({
      where: {
        profileId,
        deletedAt: null,
        status: { notIn: [MatrimonialPhotoStatus.DELETED, MatrimonialPhotoStatus.REJECTED] },
      },
      orderBy: [{ isApproved: 'desc' }, { createdAt: 'asc' }],
    });
    if (next) {
      await tx.matrimonialPhoto.update({
        where: { id: next.id },
        data: { isPrimary: true },
      });
    }
  }

  async deletePhoto(actor: AuthUserSummary, profileId: string, photoId: string) {
    const profile = await this.prisma.matrimonialProfile.findFirst({
      where: { id: profileId, deletedAt: null },
    });
    if (!profile || profile.memberId !== actor.memberId) {
      throw new ForbiddenException('You can only delete your own matrimonial photos.');
    }
    const photo = await this.prisma.matrimonialPhoto.findFirst({
      where: { id: photoId, profileId, deletedAt: null },
    });
    if (!photo) throw new NotFoundException('Photo not found.');

    await this.prisma.$transaction(async (tx) => {
      await tx.matrimonialPhoto.update({
        where: { id: photoId },
        data: {
          status: MatrimonialPhotoStatus.DELETED,
          isApproved: false,
          isPrimary: false,
          deletedAt: new Date(),
          deletedById: actor.id,
        },
      });
      await tx.matrimonialPhotoModerationLog.create({
        data: {
          photoId,
          actorId: actor.id,
          fromStatus: photo.status,
          toStatus: MatrimonialPhotoStatus.DELETED,
          reason: 'Removed by profile owner',
        },
      });
      if (photo.isPrimary) {
        await this.promoteNextPrimaryPhoto(tx, profileId);
      }
    });

    await this.storageService.deleteObject(photo.storageKey);

    await this.auditService.log({
      actorId: actor.id,
      action: 'MATRIMONIAL_PHOTO_DELETED',
      entityType: 'MatrimonialPhoto',
      entityId: photoId,
      metadata: { profileId },
    });

    return { deleted: true };
  }

  async setPrimaryPhoto(actor: AuthUserSummary, profileId: string, photoId: string) {
    const profile = await this.prisma.matrimonialProfile.findFirst({
      where: { id: profileId, deletedAt: null },
    });
    if (!profile || profile.memberId !== actor.memberId) {
      throw new ForbiddenException('Forbidden');
    }
    const photo = await this.prisma.matrimonialPhoto.findFirst({
      where: { id: photoId, profileId, deletedAt: null },
    });
    if (!photo) {
      throw new NotFoundException('Photo not found.');
    }
    if (photo.status === MatrimonialPhotoStatus.REJECTED) {
      throw new BadRequestException('Rejected photos cannot be set as primary. Please upload a replacement.');
    }
    await this.prisma.$transaction([
      this.prisma.matrimonialPhoto.updateMany({
        where: { profileId, deletedAt: null },
        data: { isPrimary: false },
      }),
      this.prisma.matrimonialPhoto.update({ where: { id: photoId }, data: { isPrimary: true } }),
    ]);
    return { updated: true };
  }

  async uploadPhoto(
    userId: string,
    profileId: string,
    file: { buffer: Buffer; mimetype: string; originalname: string; size: number },
  ) {
    this.validateMatrimonialImageFile(file);
    const member = await this.prisma.memberProfile.findUniqueOrThrow({ where: { userId } });
    const profile = await this.prisma.matrimonialProfile.findFirst({
      where: { id: profileId, deletedAt: null },
    });
    if (!profile || profile.memberId !== member.id) {
      throw new ForbiddenException('You can only upload photos to your own matrimonial profile.');
    }
    const activeCount = await this.prisma.matrimonialPhoto.count({
      where: { profileId, deletedAt: null },
    });
    if (activeCount >= 5) {
      throw new BadRequestException('Maximum of 5 active photographs allowed per matrimonial profile.');
    }

    const uploaded = await this.storageService.uploadPrivate(`matrimonial/${profileId}`, file);

    const photo = await this.prisma.$transaction(async (tx) => {
      const created = await tx.matrimonialPhoto.create({
        data: {
          profileId,
          storageKey: uploaded.storageKey,
          mimeType: uploaded.mimeType,
          sizeBytes: uploaded.sizeBytes,
          originalFileName: uploaded.fileName,
          isPrimary: activeCount === 0,
          isApproved: false,
          status: MatrimonialPhotoStatus.PENDING,
        },
      });
      await tx.matrimonialPhotoModerationLog.create({
        data: {
          photoId: created.id,
          actorId: userId,
          fromStatus: null,
          toStatus: MatrimonialPhotoStatus.PENDING,
          reason: 'Uploaded by profile owner',
        },
      });
      return created;
    });

    await this.auditService.log({
      actorId: userId,
      action: 'MATRIMONIAL_PHOTO_UPLOADED',
      entityType: 'MatrimonialPhoto',
      entityId: photo.id,
      metadata: { profileId, mimeType: uploaded.mimeType, sizeBytes: uploaded.sizeBytes },
    });

    return {
      ...photo,
      signedUrl: await this.storageService.getSignedDownloadUrl(photo.storageKey, 3600),
    };
  }

  async replacePhoto(
    actor: AuthUserSummary,
    profileId: string,
    photoId: string,
    file: { buffer: Buffer; mimetype: string; originalname: string; size: number },
  ) {
    this.validateMatrimonialImageFile(file);
    const profile = await this.prisma.matrimonialProfile.findFirst({
      where: { id: profileId, deletedAt: null },
    });
    if (!profile || profile.memberId !== actor.memberId) {
      throw new ForbiddenException('You can only replace photos on your own matrimonial profile.');
    }
    const existing = await this.prisma.matrimonialPhoto.findFirst({
      where: { id: photoId, profileId, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException('Photo not found.');
    }

    const uploaded = await this.storageService.uploadPrivate(`matrimonial/${profileId}`, file);

    const created = await this.prisma.$transaction(async (tx) => {
      await tx.matrimonialPhoto.update({
        where: { id: photoId },
        data: {
          status: MatrimonialPhotoStatus.DELETED,
          isApproved: false,
          isPrimary: false,
          deletedAt: new Date(),
          deletedById: actor.id,
        },
      });
      await tx.matrimonialPhotoModerationLog.create({
        data: {
          photoId,
          actorId: actor.id,
          fromStatus: existing.status,
          toStatus: MatrimonialPhotoStatus.DELETED,
          reason: 'Replaced with a new photograph by owner',
        },
      });

      const nextPhoto = await tx.matrimonialPhoto.create({
        data: {
          profileId,
          storageKey: uploaded.storageKey,
          mimeType: uploaded.mimeType,
          sizeBytes: uploaded.sizeBytes,
          originalFileName: uploaded.fileName,
          isPrimary: existing.isPrimary,
          isApproved: false,
          status: MatrimonialPhotoStatus.PENDING,
        },
      });
      await tx.matrimonialPhotoModerationLog.create({
        data: {
          photoId: nextPhoto.id,
          actorId: actor.id,
          fromStatus: null,
          toStatus: MatrimonialPhotoStatus.PENDING,
          reason: `Resubmitted replacing photo ${photoId.slice(0, 8)}`,
        },
      });
      return nextPhoto;
    });

    await this.storageService.deleteObject(existing.storageKey);

    await this.auditService.log({
      actorId: actor.id,
      action: 'MATRIMONIAL_PHOTO_REPLACED',
      entityType: 'MatrimonialPhoto',
      entityId: created.id,
      metadata: { profileId, replacedPhotoId: photoId },
    });

    return {
      ...created,
      signedUrl: await this.storageService.getSignedDownloadUrl(created.storageKey, 3600),
    };
  }

  async adminReplacePhoto(
    actor: AuthUserSummary,
    profileId: string,
    photoId: string,
    file: { buffer: Buffer; mimetype: string; originalname: string; size: number },
  ) {
    this.validateMatrimonialImageFile(file);
    const profile = await this.prisma.matrimonialProfile.findFirst({
      where: { id: profileId, deletedAt: null },
      include: { member: { select: { userId: true } } },
    });
    if (!profile) {
      throw new NotFoundException('Matrimonial profile not found.');
    }
    const existing = await this.prisma.matrimonialPhoto.findFirst({
      where: { id: photoId, profileId, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException('Photo not found.');
    }

    this.cityRouting.assertCityAccess(actor, profile.assignedCityId, CityDepartmentCode.MATRIMONIAL);
    const uploaded = await this.storageService.uploadPrivate(`matrimonial/${profileId}`, file);
    const autoApprove = profile.status === MatrimonialStatus.APPROVED;
    const nextPhotoStatus = autoApprove
      ? MatrimonialPhotoStatus.APPROVED
      : MatrimonialPhotoStatus.PENDING;

    const created = await this.prisma.$transaction(async (tx) => {
      await tx.matrimonialPhoto.update({
        where: { id: photoId },
        data: {
          status: MatrimonialPhotoStatus.DELETED,
          isApproved: false,
          isPrimary: false,
          deletedAt: new Date(),
          deletedById: actor.id,
        },
      });
      await tx.matrimonialPhotoModerationLog.create({
        data: {
          photoId,
          actorId: actor.id,
          fromStatus: existing.status,
          toStatus: MatrimonialPhotoStatus.DELETED,
          reason: 'Replaced by administrator inside View Profile',
        },
      });

      const nextPhoto = await tx.matrimonialPhoto.create({
        data: {
          profileId,
          storageKey: uploaded.storageKey,
          mimeType: uploaded.mimeType,
          sizeBytes: uploaded.sizeBytes,
          originalFileName: uploaded.fileName,
          isPrimary: existing.isPrimary,
          isApproved: autoApprove,
          status: nextPhotoStatus,
          moderatedAt: autoApprove ? new Date() : null,
          moderatedById: autoApprove ? actor.id : null,
        },
      });
      await tx.matrimonialPhotoModerationLog.create({
        data: {
          photoId: nextPhoto.id,
          actorId: actor.id,
          fromStatus: null,
          toStatus: nextPhotoStatus,
          reason: `Administrator uploaded replacement for photo ${photoId.slice(0, 8)}`,
        },
      });
      return nextPhoto;
    });

    await this.storageService.deleteObject(existing.storageKey);

    await this.notifications.notifyUser({
      userId: profile.member.userId,
      type: 'MATRIMONIAL_PHOTO_STATUS',
      title: 'Matrimonial Photo Updated by Admin',
      body: `An administrator updated a photograph on your profile (${profile.profileCode}).`,
      linkUrl: '/matrimonial/my-profiles',
    });

    await this.auditService.log({
      actorId: actor.id,
      action: 'ADMIN_MATRIMONIAL_PHOTO_REPLACED',
      entityType: 'MatrimonialPhoto',
      entityId: created.id,
      metadata: { profileId, replacedPhotoId: photoId },
    });

    return {
      ...created,
      signedUrl: await this.storageService.getSignedDownloadUrl(created.storageKey, 3600),
    };
  }

  async searchProfiles(
    actor: AuthUserSummary,
    query: {
      profileFor?: MatrimonialProfileFor;
      ageMin?: number;
      ageMax?: number;
      education?: string;
      occupation?: string;
      city?: string;
      cityId?: string;
      district?: string;
      state?: string;
      status?: MatrimonialStatus | 'ALL';
      search?: string;
      page?: number;
      limit?: number;
    },
  ) {
    this.assertAuthorizedViewer(actor);
    const isAdmin = this.isMatrimonialAdmin(actor);
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(query.limit) || 16));

    const adminScope = isAdmin
      ? this.cityRouting.getAdminScope(actor, CityDepartmentCode.MATRIMONIAL)
      : { isGlobal: true, allowedCityIds: [] };

    const where: Prisma.MatrimonialProfileWhereInput = {};
    if (!isAdmin) {
      where.deletedAt = null;
      where.status = MatrimonialStatus.APPROVED;
    } else {
      if (!adminScope.isGlobal) {
        where.assignedCityId = { in: adminScope.allowedCityIds };
      } else if ((query as any).cityId) {
        where.assignedCityId = (query as any).cityId;
      }

      if (query.status === MatrimonialStatus.DELETED) {
        where.OR = [{ status: MatrimonialStatus.DELETED }, { deletedAt: { not: null } }];
      } else if (query.status && query.status !== 'ALL') {
        where.deletedAt = null;
        where.status = query.status;
      } else if (query.status === 'ALL') {
        where.deletedAt = null;
      } else {
        where.deletedAt = null;
        where.status = MatrimonialStatus.APPROVED;
      }
    }

    if (query.profileFor) where.profileFor = query.profileFor;
    if (query.education) where.education = { contains: query.education, mode: 'insensitive' };
    if (query.occupation) where.occupation = { contains: query.occupation, mode: 'insensitive' };
    if (query.city) where.city = { contains: query.city, mode: 'insensitive' };
    if (query.district) where.district = { contains: query.district, mode: 'insensitive' };
    if (query.state) where.state = { contains: query.state, mode: 'insensitive' };

    if (query.search?.trim()) {
      const q = query.search.trim();
      where.AND = [
        {
          OR: [
            { fullName: { contains: q, mode: 'insensitive' } },
            { profileCode: { contains: q, mode: 'insensitive' } },
            { city: { contains: q, mode: 'insensitive' } },
            { district: { contains: q, mode: 'insensitive' } },
            { education: { contains: q, mode: 'insensitive' } },
            { occupation: { contains: q, mode: 'insensitive' } },
          ],
        },
      ];
    }

    const now = new Date();
    if (query.ageMin || query.ageMax) {
      where.dateOfBirth = {};
      if (query.ageMin) {
        where.dateOfBirth.lte = new Date(
          now.getFullYear() - Number(query.ageMin),
          now.getMonth(),
          now.getDate(),
        );
      }
      if (query.ageMax) {
        where.dateOfBirth.gte = new Date(
          now.getFullYear() - Number(query.ageMax) - 1,
          now.getMonth(),
          now.getDate(),
        );
      }
    }

    const countWhere: Prisma.MatrimonialProfileWhereInput =
      isAdmin && !adminScope.isGlobal ? { assignedCityId: { in: adminScope.allowedCityIds } } : {};

    const [total, items, groupedCounts] = await Promise.all([
      this.prisma.matrimonialProfile.count({ where }),
      this.prisma.matrimonialProfile.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          preferences: true,
          photos: {
            where: isAdmin
              ? { deletedAt: null }
              : { deletedAt: null, status: MatrimonialPhotoStatus.APPROVED, isApproved: true },
            orderBy: [{ isPrimary: 'desc' }, { createdAt: 'desc' }],
            take: isAdmin ? 6 : 1,
          },
        },
      }),
      isAdmin
        ? this.prisma.matrimonialProfile.groupBy({
            by: ['status'],
            where: countWhere,
            _count: { _all: true },
          })
        : Promise.resolve([]),
    ]);

    const statusCounts: Record<string, number> = {
      PENDING_APPROVAL: 0,
      APPROVED: 0,
      REJECTED: 0,
      SUSPENDED: 0,
      DEACTIVATED: 0,
      DELETED: 0,
    };
    for (const g of groupedCounts as Array<{ status: string; _count: { _all: number } }>) {
      statusCounts[g.status] = g._count._all;
    }

    const sanitized = await Promise.all(
      items.map(async (p) => {
        const enrichedPhotos = isAdmin
          ? await Promise.all(
              p.photos.map(async (ph) => ({
                id: ph.id,
                status: ph.status,
                isApproved: ph.isApproved,
                isPrimary: ph.isPrimary,
                createdAt: ph.createdAt,
                signedUrl: await this.storageService.getSignedDownloadUrl(ph.storageKey, 3600),
              })),
            )
          : undefined;
        return {
          id: p.id,
          profileCode: p.profileCode,
          profileFor: p.profileFor,
          fullName: p.fullName,
          dateOfBirth: p.dateOfBirth,
          age: this.calculateAge(p.dateOfBirth),
          heightCm: p.heightCm,
          maritalStatus: p.maritalStatus,
          education: p.education,
          occupation: p.occupation,
          city: p.city,
          district: p.district,
          state: p.state,
          aboutSelf: isAdmin ? p.aboutSelf : undefined,
          partnerExpectations: isAdmin ? p.preferences?.partnerExpectations : undefined,
          createdAt: p.createdAt,
          approvedAt: isAdmin ? p.approvedAt : undefined,
          moderationNote: isAdmin ? p.moderationNote : undefined,
          cityId: isAdmin ? p.cityId : undefined,
          assignedCityId: isAdmin ? p.assignedCityId : undefined,
          isFallbackAssigned: isAdmin ? p.isFallbackAssigned : undefined,
          status: p.status,
          photoShareConsent: p.photoShareConsent,
          primaryPhotoUrl:
            p.photos[0] && (isAdmin || p.photoShareConsent)
              ? await this.storageService.getSignedDownloadUrl(p.photos[0].storageKey, 3600)
              : null,
          ...(isAdmin ? { photos: enrichedPhotos } : {}),
        };
      }),
    );

    return {
      items: sanitized,
      meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
      ...(isAdmin ? { counts: statusCounts } : {}),
    };
  }

  async getProfileDetail(actor: AuthUserSummary, profileId: string, ipAddress?: string) {
    this.assertAuthorizedViewer(actor);
    const isAdmin = this.isMatrimonialAdmin(actor);

    const profile = await this.prisma.matrimonialProfile.findFirst({
      where: { id: profileId, deletedAt: null },
      include: {
        member: { select: { id: true, mobileNumber: true, user: { select: { email: true } } } },
        preferences: true,
        photos: {
          where: isAdmin
            ? { deletedAt: null }
            : { deletedAt: null },
          orderBy: [{ isPrimary: 'desc' }, { createdAt: 'desc' }],
        },
      },
    });
    if (!profile) throw new NotFoundException('Matrimonial profile not found.');

    const isOwner = actor.memberId === profile.memberId;
    if (!isAdmin && !isOwner && profile.status !== MatrimonialStatus.APPROVED) {
      throw new ForbiddenException('This profile is not currently approved.');
    }

    // Record access to sensitive matrimonial record
    await this.prisma.matrimonialAccessLog.create({
      data: {
        profileId: profile.id,
        viewerUserId: actor.id,
        action: 'VIEW_PROFILE',
        ipAddress,
      },
    });

    // Contact info ONLY shared if viewer has an ACCEPTED mutual interest and owner gave contactShareConsent
    let contactDetails: { mobileNumber?: string | null; email?: string } | null = null;
    if (isAdmin || isOwner) {
      contactDetails = {
        mobileNumber: profile.member.mobileNumber,
        email: profile.member.user.email,
      };
    } else if (actor.memberId && profile.contactShareConsent) {
      const myProfiles = await this.prisma.matrimonialProfile.findMany({
        where: { memberId: actor.memberId },
        select: { id: true },
      });
      const myIds = myProfiles.map((mp) => mp.id);
      if (myIds.length > 0) {
        const accepted = await this.prisma.matrimonialInterest.findFirst({
          where: {
            status: InterestStatus.ACCEPTED,
            OR: [
              { fromProfileId: { in: myIds }, toProfileId: profile.id },
              { fromProfileId: profile.id, toProfileId: { in: myIds } },
            ],
          },
        });
        if (accepted) {
          contactDetails = {
            mobileNumber: profile.member.mobileNumber,
            email: profile.member.user.email,
          };
        }
      }
    }

    const visiblePhotos = profile.photos.filter(
      (ph) =>
        isAdmin ||
        isOwner ||
        (ph.status === MatrimonialPhotoStatus.APPROVED && ph.isApproved),
    );
    const photos =
      isAdmin || isOwner || profile.photoShareConsent || Boolean(contactDetails)
        ? await Promise.all(
            visiblePhotos.map(async (ph) => ({
              ...ph,
              signedUrl: await this.storageService.getSignedDownloadUrl(ph.storageKey, 3600),
            })),
          )
        : [];

    return {
      id: profile.id,
      profileCode: profile.profileCode,
      profileFor: profile.profileFor,
      fullName: profile.fullName,
      age: this.calculateAge(profile.dateOfBirth),
      dateOfBirth: profile.dateOfBirth,
      heightCm: profile.heightCm,
      maritalStatus: profile.maritalStatus,
      education: profile.education,
      occupation: profile.occupation,
      annualIncomeRange: profile.annualIncomeRange,
      city: profile.city,
      district: profile.district,
      state: profile.state,
      nativeVillage: profile.nativeVillage,
      fatherName: profile.fatherName,
      motherName: profile.motherName,
      siblingsCount: profile.siblingsCount,
      aboutSelf: profile.aboutSelf,
      hobbies: profile.hobbies,
      status: profile.status,
      contactShareConsent: profile.contactShareConsent,
      photoShareConsent: profile.photoShareConsent,
      preferences: profile.preferences,
      photos,
      contactDetails,
    };
  }

  async expressInterest(
    actor: AuthUserSummary,
    fromProfileId: string,
    toProfileId: string,
    message?: string,
  ) {
    this.assertAuthorizedViewer(actor);
    if (fromProfileId === toProfileId) {
      throw new BadRequestException('Cannot express interest to the same profile.');
    }

    const [fromProfile, toProfile] = await Promise.all([
      this.prisma.matrimonialProfile.findUnique({ where: { id: fromProfileId } }),
      this.prisma.matrimonialProfile.findUnique({
        where: { id: toProfileId },
        include: { member: { select: { userId: true } } },
      }),
    ]);

    if (!fromProfile || fromProfile.memberId !== actor.memberId) {
      throw new ForbiddenException('You can only express interest from your own profile.');
    }
    if (fromProfile.status !== MatrimonialStatus.APPROVED) {
      throw new ForbiddenException('Your matrimonial profile must be approved first.');
    }
    if (!toProfile || toProfile.status !== MatrimonialStatus.APPROVED) {
      throw new NotFoundException('Target matrimonial profile is not available.');
    }

    const existing = await this.prisma.matrimonialInterest.findUnique({
      where: { fromProfileId_toProfileId: { fromProfileId, toProfileId } },
    });
    if (existing) {
      throw new ConflictException('Interest has already been expressed to this profile.');
    }

    const interest = await this.prisma.matrimonialInterest.create({
      data: { fromProfileId, toProfileId, message },
    });

    await this.notifications.notifyUser({
      userId: toProfile.member.userId,
      type: 'MATRIMONIAL_INTEREST',
      title: 'New Matrimonial Interest Received',
      body: `${fromProfile.fullName} (${fromProfile.profileCode}) expressed interest in your profile.`,
      linkUrl: '/matrimonial',
    });

    return interest;
  }

  async respondToInterest(
    actor: AuthUserSummary,
    interestId: string,
    status: InterestStatus,
  ) {
    const interest = await this.prisma.matrimonialInterest.findUnique({
      where: { id: interestId },
      include: {
        fromProfile: { include: { member: { select: { userId: true } } } },
        toProfile: true,
      },
    });
    if (!interest) throw new NotFoundException('Interest record not found.');
    if (interest.status !== InterestStatus.PENDING) {
      throw new BadRequestException('Only pending interests can be responded to.');
    }

    if (status === InterestStatus.WITHDRAWN) {
      if (interest.fromProfile.memberId !== actor.memberId) {
        throw new ForbiddenException('Only sender can withdraw interest.');
      }
    } else if (interest.toProfile.memberId !== actor.memberId) {
      throw new ForbiddenException('Only recipient can accept or reject interest.');
    }

    const updated = await this.prisma.matrimonialInterest.update({
      where: { id: interestId },
      data: { status, respondedAt: new Date() },
    });

    if (status === InterestStatus.ACCEPTED) {
      const [profileAId, profileBId] = [interest.fromProfileId, interest.toProfileId].sort();
      const match = await this.prisma.$transaction(async (tx) => {
        // If reciprocal pending interest exists, accept it too
        await tx.matrimonialInterest.updateMany({
          where: {
            fromProfileId: interest.toProfileId,
            toProfileId: interest.fromProfileId,
            status: InterestStatus.PENDING,
          },
          data: { status: InterestStatus.ACCEPTED, respondedAt: new Date() },
        });
        const m = await tx.matrimonialMatch.upsert({
          where: { profileAId_profileBId: { profileAId, profileBId } },
          update: { status: 'ACTIVE', matchedByInterestId: interest.id },
          create: { profileAId, profileBId, matchedByInterestId: interest.id, status: 'ACTIVE' },
        });
        await tx.matrimonialConversation.upsert({
          where: { matchId: m.id },
          update: {},
          create: { matchId: m.id },
        });
        return m;
      });

      const toMember = await this.prisma.memberProfile.findUnique({
        where: { id: interest.toProfile.memberId },
        select: { userId: true },
      });

      await this.notifications.notifyUser({
        userId: interest.fromProfile.member.userId,
        type: 'MATRIMONIAL_MATCH',
        title: 'Mutual Matrimonial Match!',
        body: `${interest.toProfile.fullName} (${interest.toProfile.profileCode}) accepted your interest. Private chat is now unlocked.`,
        linkUrl: '/matrimonial/interests',
      });
      if (toMember) {
        await this.notifications.notifyUser({
          userId: toMember.userId,
          type: 'MATRIMONIAL_MATCH',
          title: 'Mutual Matrimonial Match!',
          body: `You matched with ${interest.fromProfile.fullName} (${interest.fromProfile.profileCode}). Private chat is now unlocked.`,
          linkUrl: '/matrimonial/interests',
        });
      }
      return { ...updated, matchId: match.id };
    }

    if (status === InterestStatus.REJECTED) {
      await this.notifications.notifyUser({
        userId: interest.fromProfile.member.userId,
        type: 'MATRIMONIAL_STATUS',
        title: `Matrimonial Interest ${status}`,
        body: `Your interest sent to ${interest.toProfile.profileCode} was declined.`,
        linkUrl: '/matrimonial/interests',
      });
    } else if (status === InterestStatus.WITHDRAWN) {
      const toMember = await this.prisma.memberProfile.findUnique({
        where: { id: interest.toProfile.memberId },
        select: { userId: true },
      });
      if (toMember) {
        await this.notifications.notifyUser({
          userId: toMember.userId,
          type: 'MATRIMONIAL_STATUS',
          title: 'Matrimonial Interest Withdrawn',
          body: `Interest from ${interest.fromProfile.profileCode} was withdrawn.`,
          linkUrl: '/matrimonial/interests',
        });
      }
    }

    return updated;
  }

  async deleteProfile(
    actor: AuthUserSummary,
    profileId: string,
    isAdminAction = false,
    reason?: string,
  ) {
    const profile = await this.prisma.matrimonialProfile.findFirst({
      where: { id: profileId, deletedAt: null },
      include: {
        member: { select: { userId: true } },
        photos: { where: { deletedAt: null } },
      },
    });
    if (!profile) throw new NotFoundException('Matrimonial profile not found.');
    if (!isAdminAction && profile.memberId !== actor.memberId) {
      throw new ForbiddenException('You can only delete your own matrimonial profile.');
    }
    if (isAdminAction) {
      this.cityRouting.assertCityAccess(actor, profile.assignedCityId, CityDepartmentCode.MATRIMONIAL);
    }

    const cleanReason =
      (reason || '').trim() ||
      (isAdminAction ? 'Deleted by administrator' : 'Deleted at member request');
    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      await tx.matrimonialProfile.update({
        where: { id: profileId },
        data: {
          deletedAt: now,
          deletedById: actor.id,
          status: MatrimonialStatus.DELETED,
          moderationNote: cleanReason,
        },
      });
      await tx.matrimonialProfileAuditLog.create({
        data: {
          profileId,
          actorId: actor.id,
          action: isAdminAction ? 'ADMIN_PROFILE_DELETED' : 'MEMBER_PROFILE_DELETED',
          previousStatus: profile.status,
          newStatus: MatrimonialStatus.DELETED,
          reason: cleanReason,
        },
      });
      for (const ph of profile.photos) {
        await tx.matrimonialPhoto.update({
          where: { id: ph.id },
          data: {
            status: MatrimonialPhotoStatus.DELETED,
            isApproved: false,
            isPrimary: false,
            deletedAt: now,
            deletedById: actor.id,
          },
        });
        await tx.matrimonialPhotoModerationLog.create({
          data: {
            photoId: ph.id,
            actorId: actor.id,
            fromStatus: ph.status,
            toStatus: MatrimonialPhotoStatus.DELETED,
            reason: `Removed as part of profile deletion: ${cleanReason}`,
          },
        });
      }
      await tx.matrimonialInterest.updateMany({
        where: {
          status: InterestStatus.PENDING,
          OR: [{ fromProfileId: profileId }, { toProfileId: profileId }],
        },
        data: { status: InterestStatus.WITHDRAWN, respondedAt: now },
      });
      await tx.matrimonialMatch.updateMany({
        where: {
          status: 'ACTIVE',
          OR: [{ profileAId: profileId }, { profileBId: profileId }],
        },
        data: { status: 'UNMATCHED' },
      });
    });

    await Promise.all(
      profile.photos.map((ph) => this.storageService.deleteObject(ph.storageKey)),
    );

    if (isAdminAction && profile.member?.userId) {
      await this.notifications.notifyUser({
        userId: profile.member.userId,
        type: 'MATRIMONIAL_STATUS',
        title: 'Matrimonial Profile Deleted',
        body: `Your matrimonial profile (${profile.profileCode}) was removed: ${cleanReason}`,
        linkUrl: '/matrimonial/my-profiles',
      });
    }

    await this.cityRouting.syncRequestStatus({
      entityType: 'MATRIMONIAL_PROFILE',
      entityId: profileId,
      status: MatrimonialStatus.DELETED,
      actorId: actor.id,
      reason: cleanReason,
    });

    await this.auditService.log({
      actorId: actor.id,
      action: isAdminAction ? 'ADMIN_MATRIMONIAL_DELETED' : 'MEMBER_MATRIMONIAL_DELETED',
      entityType: 'MatrimonialProfile',
      entityId: profileId,
      metadata: { reason: cleanReason },
    });

    return { deleted: true };
  }

  async listMyMatches(actor: AuthUserSummary) {
    if (!actor.memberId) return [];
    const myProfiles = await this.prisma.matrimonialProfile.findMany({
      where: { memberId: actor.memberId, deletedAt: null },
      select: { id: true },
    });
    const myIds = myProfiles.map((p) => p.id);
    if (myIds.length === 0) return [];

    const matches = await this.prisma.matrimonialMatch.findMany({
      where: {
        status: 'ACTIVE',
        OR: [{ profileAId: { in: myIds } }, { profileBId: { in: myIds } }],
        profileA: { deletedAt: null },
        profileB: { deletedAt: null },
      },
      include: {
        profileA: {
          include: {
            photos: {
              where: { deletedAt: null, status: MatrimonialPhotoStatus.APPROVED, isApproved: true },
              orderBy: [{ isPrimary: 'desc' }, { createdAt: 'desc' }],
              take: 1,
            },
          },
        },
        profileB: {
          include: {
            photos: {
              where: { deletedAt: null, status: MatrimonialPhotoStatus.APPROVED, isApproved: true },
              orderBy: [{ isPrimary: 'desc' }, { createdAt: 'desc' }],
              take: 1,
            },
          },
        },
        conversation: {
          include: {
            messages: { orderBy: { createdAt: 'desc' }, take: 1 },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return Promise.all(
      matches.map(async (m) => {
        const isA = myIds.includes(m.profileAId);
        const counterpart = isA ? m.profileB : m.profileA;
        const unreadCount = m.conversation
          ? await this.prisma.matrimonialMessage.count({
              where: {
                conversationId: m.conversation.id,
                senderMemberId: { not: actor.memberId! },
                readAt: null,
              },
            })
          : 0;
        const photoUrl =
          counterpart.photos[0] && counterpart.photoShareConsent
            ? await this.storageService.getSignedDownloadUrl(counterpart.photos[0].storageKey, 3600)
            : null;
        return {
          id: m.id,
          status: m.status,
          createdAt: m.createdAt,
          conversationId: m.conversation?.id || null,
          isBlocked: m.conversation?.isBlocked || false,
          blockedByMe: m.conversation?.blockedByMemberId === actor.memberId,
          unreadCount,
          lastMessage: m.conversation?.messages[0] || null,
          counterpart: {
            id: counterpart.id,
            profileCode: counterpart.profileCode,
            fullName: counterpart.fullName,
            age: this.calculateAge(counterpart.dateOfBirth),
            education: counterpart.education,
            occupation: counterpart.occupation,
            city: counterpart.city,
            primaryPhotoUrl: photoUrl,
          },
        };
      }),
    );
  }

  private async verifyConversationAccess(actor: AuthUserSummary, conversationId: string) {
    if (!actor.memberId) throw new ForbiddenException('Member account required.');
    const conv = await this.prisma.matrimonialConversation.findUnique({
      where: { id: conversationId },
      include: {
        match: {
          include: {
            profileA: { include: { member: { select: { id: true, userId: true } } } },
            profileB: { include: { member: { select: { id: true, userId: true } } } },
          },
        },
      },
    });
    if (!conv) throw new NotFoundException('Conversation not found.');
    const isMemberA = conv.match.profileA.memberId === actor.memberId;
    const isMemberB = conv.match.profileB.memberId === actor.memberId;
    if (!isMemberA && !isMemberB) {
      throw new ForbiddenException('Unauthorized access to private matrimonial conversation.');
    }
    if (conv.match.status !== 'ACTIVE') {
      throw new ForbiddenException('This matrimonial match is no longer active.');
    }
    return { conv, isMemberA };
  }

  async getConversationMessages(actor: AuthUserSummary, conversationId: string) {
    const { conv, isMemberA } = await this.verifyConversationAccess(actor, conversationId);
    await this.prisma.matrimonialMessage.updateMany({
      where: {
        conversationId,
        senderMemberId: { not: actor.memberId! },
        readAt: null,
      },
      data: { readAt: new Date() },
    });
    const messages = await this.prisma.matrimonialMessage.findMany({
      where: { conversationId },
      orderBy: { createdAt: 'asc' },
      take: 200,
    });
    const counterpart = isMemberA ? conv.match.profileB : conv.match.profileA;
    return {
      conversation: {
        id: conv.id,
        isBlocked: conv.isBlocked,
        blockedByMe: conv.blockedByMemberId === actor.memberId,
      },
      counterpart: {
        id: counterpart.id,
        profileCode: counterpart.profileCode,
        fullName: counterpart.fullName,
        city: counterpart.city,
      },
      messages,
    };
  }

  async sendConversationMessage(actor: AuthUserSummary, conversationId: string, bodyText: string) {
    const clean = (bodyText || '').trim();
    if (!clean || clean.length > 2000) {
      throw new BadRequestException('Message must be between 1 and 2000 characters.');
    }
    const { conv, isMemberA } = await this.verifyConversationAccess(actor, conversationId);
    if (conv.isBlocked) {
      throw new ForbiddenException('This conversation is blocked.');
    }

    const msg = await this.prisma.matrimonialMessage.create({
      data: {
        conversationId,
        senderMemberId: actor.memberId!,
        body: clean,
      },
    });
    await this.prisma.matrimonialConversation.update({
      where: { id: conversationId },
      data: { updatedAt: new Date() },
    });

    const recipientUserId = isMemberA ? conv.match.profileB.member.userId : conv.match.profileA.member.userId;
    const senderProfile = isMemberA ? conv.match.profileA : conv.match.profileB;
    await this.notifications.notifyUser({
      userId: recipientUserId,
      type: 'MATRIMONIAL_MESSAGE',
      title: `New message from ${senderProfile.fullName}`,
      body: clean.slice(0, 120),
      linkUrl: '/matrimonial/interests',
    });

    return msg;
  }

  async toggleBlockConversation(actor: AuthUserSummary, conversationId: string, block: boolean) {
    const { conv } = await this.verifyConversationAccess(actor, conversationId);
    if (!block && conv.blockedByMemberId && conv.blockedByMemberId !== actor.memberId) {
      throw new ForbiddenException('Only the member who blocked this chat can unblock it.');
    }
    return this.prisma.matrimonialConversation.update({
      where: { id: conversationId },
      data: {
        isBlocked: block,
        blockedByMemberId: block ? actor.memberId! : null,
      },
    });
  }

  async listMatchesAdmin(actor: AuthUserSummary) {
    const scope = this.cityRouting.getAdminScope(actor, CityDepartmentCode.MATRIMONIAL);
    const scopeWhere: Prisma.MatrimonialProfileWhereInput = scope.isGlobal
      ? {}
      : { assignedCityId: { in: scope.allowedCityIds } };
    const where: Prisma.MatrimonialMatchWhereInput = !scope.isGlobal
      ? { OR: [{ profileA: scopeWhere }, { profileB: scopeWhere }] }
      : {};
    return this.prisma.matrimonialMatch.findMany({
      where,
      include: {
        profileA: { select: { id: true, profileCode: true, fullName: true, city: true } },
        profileB: { select: { id: true, profileCode: true, fullName: true, city: true } },
        conversation: { select: { id: true, isBlocked: true, _count: { select: { messages: true } } } },
      },
      orderBy: { createdAt: 'desc' },
      take: 60,
    });
  }

  async listInterestsAdmin(actor: AuthUserSummary) {
    const scope = this.cityRouting.getAdminScope(actor, CityDepartmentCode.MATRIMONIAL);
    const scopeWhere: Prisma.MatrimonialProfileWhereInput = scope.isGlobal
      ? {}
      : { assignedCityId: { in: scope.allowedCityIds } };
    const where: Prisma.MatrimonialInterestWhereInput = !scope.isGlobal
      ? { OR: [{ fromProfile: scopeWhere }, { toProfile: scopeWhere }] }
      : {};
    return this.prisma.matrimonialInterest.findMany({
      where,
      include: {
        fromProfile: { select: { id: true, profileCode: true, fullName: true, city: true } },
        toProfile: { select: { id: true, profileCode: true, fullName: true, city: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 60,
    });
  }

  async listPhotosAdmin(
    actor: AuthUserSummary,
    params: {
      approved?: boolean;
      status?: string;
      search?: string;
      profileFor?: MatrimonialProfileFor;
      dateFrom?: string;
      dateTo?: string;
      sort?: 'newest' | 'oldest';
      page?: number;
      limit?: number;
    } = {},
  ) {
    const page = Math.max(1, Number(params.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(params.limit) || 20));
    const where: Prisma.MatrimonialPhotoWhereInput = {};
    const scope = this.cityRouting.getAdminScope(actor, CityDepartmentCode.MATRIMONIAL);
    const scopeProfileWhere: Prisma.MatrimonialProfileWhereInput = scope.isGlobal
      ? {}
      : { assignedCityId: { in: scope.allowedCityIds } };
    const profileFilter: Prisma.MatrimonialProfileWhereInput = { ...scopeProfileWhere };

    const upperStatus = params.status?.toUpperCase();
    if (upperStatus === 'DELETED') {
      where.status = MatrimonialPhotoStatus.DELETED;
    } else if (
      upperStatus &&
      upperStatus !== 'ALL' &&
      (Object.values(MatrimonialPhotoStatus) as string[]).includes(upperStatus)
    ) {
      where.status = upperStatus as MatrimonialPhotoStatus;
      where.deletedAt = null;
    } else if (params.approved !== undefined) {
      where.isApproved = params.approved;
      where.deletedAt = null;
    } else {
      where.deletedAt = null;
    }

    if (params.profileFor) {
      profileFilter.profileFor = params.profileFor;
    }
    if (params.search?.trim()) {
      const q = params.search.trim();
      profileFilter.OR = [
        { fullName: { contains: q, mode: 'insensitive' } },
        { profileCode: { contains: q, mode: 'insensitive' } },
        { city: { contains: q, mode: 'insensitive' } },
      ];
    }
    if (Object.keys(profileFilter).length > 0) {
      where.profile = profileFilter;
    }
    if (params.dateFrom || params.dateTo) {
      where.createdAt = {};
      if (params.dateFrom) where.createdAt.gte = new Date(params.dateFrom);
      if (params.dateTo) {
        const end = new Date(params.dateTo);
        end.setHours(23, 59, 59, 999);
        where.createdAt.lte = end;
      }
    }

    const [total, photos, groupedCounts] = await Promise.all([
      this.prisma.matrimonialPhoto.count({ where }),
      this.prisma.matrimonialPhoto.findMany({
        where,
        include: {
          profile: {
            select: {
              id: true,
              profileCode: true,
              profileFor: true,
              fullName: true,
              city: true,
              district: true,
              state: true,
              status: true,
              photoShareConsent: true,
              member: {
                select: {
                  memberNumber: true,
                  mobileNumber: true,
                  user: { select: { fullName: true, email: true } },
                },
              },
            },
          },
          moderatedBy: { select: { id: true, fullName: true } },
          deletedBy: { select: { id: true, fullName: true } },
          moderationLogs: {
            orderBy: { createdAt: 'desc' },
            take: 3,
            include: { actor: { select: { id: true, fullName: true } } },
          },
        },
        orderBy: { createdAt: params.sort === 'oldest' ? 'asc' : 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.matrimonialPhoto.groupBy({
        by: ['status'],
        where: Object.keys(scopeProfileWhere).length ? { profile: scopeProfileWhere } : undefined,
        _count: { _all: true },
      }),
    ]);

    const statusCounts: Record<string, number> = {
      PENDING: 0,
      PROCESSING: 0,
      APPROVED: 0,
      REJECTED: 0,
      DELETED: 0,
    };
    for (const g of groupedCounts) {
      statusCounts[g.status] = g._count._all;
    }
    const counts = {
      ALL: statusCounts.PENDING + statusCounts.PROCESSING + statusCounts.APPROVED + statusCounts.REJECTED,
      PENDING: statusCounts.PENDING,
      PROCESSING: statusCounts.PROCESSING,
      APPROVED: statusCounts.APPROVED,
      REJECTED: statusCounts.REJECTED,
      DELETED: statusCounts.DELETED,
    };

    const items = await Promise.all(
      photos.map(async (ph) => ({
        ...ph,
        signedUrl: await this.storageService.getSignedDownloadUrl(ph.storageKey, 3600),
      })),
    );

    return {
      items,
      meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
      counts,
    };
  }

  async getPhotoDetailAdmin(actor: AuthUserSummary, photoId: string) {
    const photo = await this.prisma.matrimonialPhoto.findUnique({
      where: { id: photoId },
      include: {
        profile: {
          include: {
            preferences: true,
            member: {
              select: {
                id: true,
                memberNumber: true,
                mobileNumber: true,
                user: { select: { id: true, fullName: true, email: true } },
              },
            },
            photos: {
              where: { deletedAt: null },
              orderBy: [{ isPrimary: 'desc' }, { createdAt: 'desc' }],
            },
          },
        },
        moderatedBy: { select: { id: true, fullName: true, email: true } },
        deletedBy: { select: { id: true, fullName: true, email: true } },
        moderationLogs: {
          orderBy: { createdAt: 'desc' },
          include: { actor: { select: { id: true, fullName: true, email: true } } },
        },
      },
    });
    if (!photo) throw new NotFoundException('Photo not found.');
    this.cityRouting.assertCityAccess(
      actor,
      photo.profile.assignedCityId,
      CityDepartmentCode.MATRIMONIAL,
    );

    const profilePhotos = await Promise.all(
      photo.profile.photos.map(async (ph) => ({
        ...ph,
        signedUrl: await this.storageService.getSignedDownloadUrl(ph.storageKey, 3600),
      })),
    );

    return {
      ...photo,
      signedUrl: await this.storageService.getSignedDownloadUrl(photo.storageKey, 3600),
      profile: {
        ...photo.profile,
        age: this.calculateAge(photo.profile.dateOfBirth),
        photos: profilePhotos,
      },
    };
  }

  async deactivateMyProfile(actor: AuthUserSummary, profileId: string) {
    const profile = await this.prisma.matrimonialProfile.findUnique({ where: { id: profileId } });
    if (!profile || profile.memberId !== actor.memberId) {
      throw new ForbiddenException('Forbidden');
    }
    return this.prisma.matrimonialProfile.update({
      where: { id: profileId },
      data: { status: MatrimonialStatus.DEACTIVATED },
    });
  }

  async reportProfile(
    actor: AuthUserSummary,
    profileId: string,
    body: { reason: string; details?: string; reportType?: MatrimonialReportType },
  ) {
    this.assertAuthorizedViewer(actor);
    const profile = await this.prisma.matrimonialProfile.findFirst({
      where: { id: profileId, deletedAt: null, status: MatrimonialStatus.APPROVED },
    });
    if (!profile) throw new NotFoundException('Profile not found.');

    const created = await this.prisma.matrimonialReport.create({
      data: {
        profileId,
        reportType: body.reportType || MatrimonialReportType.PROFILE,
        reporterUserId: actor.id,
        reason: body.reason,
        details: body.details,
      },
    });

    const route = await this.cityRouting.registerRequest({
      entityType: 'MATRIMONIAL_REPORT',
      entityId: created.id,
      memberId: actor.memberId || null,
      cityName: profile.city,
      departmentCode: CityDepartmentCode.MATRIMONIAL,
      status: ReportStatus.OPEN,
      title: `Reported Matrimonial ${created.reportType}: ${profile.profileCode}`,
      linkUrl: '/admin/matrimonial',
    });

    return this.prisma.matrimonialReport.update({
      where: { id: created.id },
      data: {
        cityId: route.cityId,
        assignedCityId: route.assignedCityId,
        assignedAdminId: route.assignedAdminId,
        isFallbackAssigned: route.isFallbackAssigned,
      },
    });
  }

  async reportPhoto(
    actor: AuthUserSummary,
    photoId: string,
    body: { reason: string; details?: string },
  ) {
    this.assertAuthorizedViewer(actor);
    const photo = await this.prisma.matrimonialPhoto.findFirst({
      where: {
        id: photoId,
        deletedAt: null,
        status: MatrimonialPhotoStatus.APPROVED,
        profile: { deletedAt: null, status: MatrimonialStatus.APPROVED },
      },
      include: { profile: true },
    });
    if (!photo) throw new NotFoundException('Photo not found.');

    const created = await this.prisma.matrimonialReport.create({
      data: {
        profileId: photo.profileId,
        photoId: photo.id,
        reportType: MatrimonialReportType.PHOTO,
        reporterUserId: actor.id,
        reason: body.reason,
        details: body.details,
      },
    });

    const route = await this.cityRouting.registerRequest({
      entityType: 'MATRIMONIAL_REPORT',
      entityId: created.id,
      memberId: actor.memberId || null,
      cityName: photo.profile.city,
      departmentCode: CityDepartmentCode.MATRIMONIAL,
      status: ReportStatus.OPEN,
      title: `Reported Matrimonial Photo (${photo.profile.profileCode})`,
      linkUrl: `/admin/matrimonial/${photo.profileId}`,
    });

    return this.prisma.matrimonialReport.update({
      where: { id: created.id },
      data: {
        cityId: route.cityId,
        assignedCityId: route.assignedCityId,
        assignedAdminId: route.assignedAdminId,
        isFallbackAssigned: route.isFallbackAssigned,
      },
    });
  }

  async getProfileAdmin(actor: AuthUserSummary, profileId: string) {
    if (!this.isMatrimonialAdmin(actor) && !actor.permissions.includes(PERMISSIONS.MATRIMONIAL_READ)) {
      throw new ForbiddenException('Admin permission required.');
    }
    const profile = await this.prisma.matrimonialProfile.findUnique({
      where: { id: profileId },
      include: {
        member: {
          select: {
            id: true,
            memberNumber: true,
            mobileNumber: true,
            user: { select: { id: true, fullName: true, email: true } },
          },
        },
        approvedBy: { select: { id: true, fullName: true, email: true } },
        deletedBy: { select: { id: true, fullName: true, email: true } },
        preferences: true,
        photos: {
          orderBy: [{ deletedAt: 'asc' }, { isPrimary: 'desc' }, { createdAt: 'desc' }],
          include: {
            moderatedBy: { select: { id: true, fullName: true } },
            deletedBy: { select: { id: true, fullName: true } },
            moderationLogs: {
              orderBy: { createdAt: 'desc' },
              include: { actor: { select: { id: true, fullName: true, email: true } } },
            },
          },
        },
        auditLogs: {
          orderBy: { createdAt: 'desc' },
          include: { actor: { select: { id: true, fullName: true, email: true } } },
        },
      },
    });
    if (!profile) throw new NotFoundException('Matrimonial profile not found.');
    this.cityRouting.assertCityAccess(actor, profile.assignedCityId, CityDepartmentCode.MATRIMONIAL);

    const photosWithUrls = await Promise.all(
      profile.photos
        .filter((ph) => !ph.deletedAt)
        .map(async (ph) => ({
          ...ph,
          signedUrl: await this.storageService.getSignedDownloadUrl(ph.storageKey, 3600),
        })),
    );

    const photoHistoryEvents = profile.photos.flatMap((ph) =>
      ph.moderationLogs.map((log) => ({
        id: `photo-${log.id}`,
        kind: 'PHOTO' as const,
        action: `PHOTO_${log.toStatus}`,
        previousStatus: log.fromStatus,
        newStatus: log.toStatus,
        reason: log.reason,
        actor: log.actor,
        photoId: ph.id,
        photoLabel: ph.originalFileName || ph.id.slice(0, 8),
        createdAt: log.createdAt,
      })),
    );

    const profileHistoryEvents = profile.auditLogs.map((log) => ({
      id: `profile-${log.id}`,
      kind: 'PROFILE' as const,
      action: log.action,
      previousStatus: log.previousStatus,
      newStatus: log.newStatus,
      reason: log.reason,
      actor: log.actor,
      createdAt: log.createdAt,
    }));

    const auditHistory = [...profileHistoryEvents, ...photoHistoryEvents].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );

    return {
      ...profile,
      age: this.calculateAge(profile.dateOfBirth),
      photos: photosWithUrls,
      auditHistory,
    };
  }

  async moderateProfile(
    actor: AuthUserSummary,
    profileId: string,
    body: { status: MatrimonialStatus; moderationNote?: string },
  ) {
    const profile = await this.prisma.matrimonialProfile.findUnique({
      where: { id: profileId },
      include: {
        member: { select: { userId: true } },
        photos: {
          where: {
            deletedAt: null,
            status: { in: [MatrimonialPhotoStatus.PENDING, MatrimonialPhotoStatus.PROCESSING] },
          },
        },
      },
    });
    if (!profile) throw new NotFoundException('Profile not found.');
    this.cityRouting.assertCityAccess(actor, profile.assignedCityId, CityDepartmentCode.MATRIMONIAL);
    if (profile.deletedAt || profile.status === MatrimonialStatus.DELETED) {
      throw new BadRequestException('Deleted profiles must be restored using the Restore action.');
    }

    const nextStatus = body.status;
    if (profile.status === nextStatus) {
      throw new BadRequestException(`Profile is already ${nextStatus}.`);
    }

    const reason = (body.moderationNote || '').trim();
    if (
      (nextStatus === MatrimonialStatus.REJECTED || nextStatus === MatrimonialStatus.SUSPENDED) &&
      !reason
    ) {
      throw new BadRequestException(
        `A reason is required when setting a profile to ${nextStatus}.`,
      );
    }

    const now = new Date();
    const actionName =
      nextStatus === MatrimonialStatus.APPROVED
        ? 'PROFILE_APPROVED'
        : nextStatus === MatrimonialStatus.REJECTED
          ? 'PROFILE_REJECTED'
          : nextStatus === MatrimonialStatus.SUSPENDED
            ? 'PROFILE_SUSPENDED'
            : `PROFILE_${nextStatus}`;

    const updated = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.matrimonialProfile.update({
        where: { id: profileId },
        data: {
          status: nextStatus,
          moderationNote:
            nextStatus === MatrimonialStatus.APPROVED
              ? reason || null
              : reason || profile.moderationNote,
          approvedById: nextStatus === MatrimonialStatus.APPROVED ? actor.id : profile.approvedById,
          approvedAt: nextStatus === MatrimonialStatus.APPROVED ? now : profile.approvedAt,
          rejectedAt: nextStatus === MatrimonialStatus.REJECTED ? now : profile.rejectedAt,
          suspendedAt: nextStatus === MatrimonialStatus.SUSPENDED ? now : profile.suspendedAt,
        },
      });

      // Rule 3: Automatic Photo Approval on Profile Approval
      if (nextStatus === MatrimonialStatus.APPROVED && profile.photos.length > 0) {
        await tx.matrimonialPhoto.updateMany({
          where: {
            profileId,
            deletedAt: null,
            status: { in: [MatrimonialPhotoStatus.PENDING, MatrimonialPhotoStatus.PROCESSING] },
          },
          data: {
            status: MatrimonialPhotoStatus.APPROVED,
            isApproved: true,
            rejectionReason: null,
            moderatedAt: now,
            moderatedById: actor.id,
          },
        });
        for (const ph of profile.photos) {
          await tx.matrimonialPhotoModerationLog.create({
            data: {
              photoId: ph.id,
              actorId: actor.id,
              fromStatus: ph.status,
              toStatus: MatrimonialPhotoStatus.APPROVED,
              reason: 'Automatically approved along with profile approval',
            },
          });
        }
      }

      await tx.matrimonialProfileAuditLog.create({
        data: {
          profileId,
          actorId: actor.id,
          action: actionName,
          previousStatus: profile.status,
          newStatus: nextStatus,
          reason:
            reason ||
            (nextStatus === MatrimonialStatus.APPROVED
              ? `Profile approved${profile.photos.length ? ` (${profile.photos.length} attached photo(s) auto-approved)` : ''}`
              : `Status changed to ${nextStatus}`),
        },
      });

      return saved;
    });

    await this.cityRouting.syncRequestStatus({
      entityType: 'MATRIMONIAL_PROFILE',
      entityId: profileId,
      status: nextStatus,
      actorId: actor.id,
      reason: reason || null,
    });

    await this.notifications.notifyUser({
      userId: profile.member.userId,
      type: 'MATRIMONIAL_STATUS',
      title: `Matrimonial Profile ${nextStatus}`,
      body: reason || `Your matrimonial profile (${profile.profileCode}) is now ${nextStatus}.`,
      linkUrl: '/matrimonial/my-profiles',
    });

    await this.auditService.log({
      actorId: actor.id,
      action: 'MATRIMONIAL_MODERATED',
      entityType: 'MatrimonialProfile',
      entityId: profileId,
      metadata: {
        previousStatus: profile.status,
        status: nextStatus,
        reason: reason || undefined,
        autoApprovedPhotos: nextStatus === MatrimonialStatus.APPROVED ? profile.photos.length : 0,
      },
    });

    return updated;
  }

  async restoreProfile(
    actor: AuthUserSummary,
    profileId: string,
    body?: { targetStatus?: MatrimonialStatus; moderationNote?: string },
  ) {
    const profile = await this.prisma.matrimonialProfile.findUnique({
      where: { id: profileId },
      include: {
        member: { select: { userId: true } },
        photos: {
          where: {
            deletedAt: null,
            status: { in: [MatrimonialPhotoStatus.PENDING, MatrimonialPhotoStatus.PROCESSING] },
          },
        },
      },
    });
    if (!profile) throw new NotFoundException('Profile not found.');
    this.cityRouting.assertCityAccess(actor, profile.assignedCityId, CityDepartmentCode.MATRIMONIAL);

    const restorableStatuses: MatrimonialStatus[] = [
      MatrimonialStatus.REJECTED,
      MatrimonialStatus.SUSPENDED,
      MatrimonialStatus.DEACTIVATED,
      MatrimonialStatus.DELETED,
    ];
    if (!restorableStatuses.includes(profile.status) && !profile.deletedAt) {
      throw new BadRequestException(`Profile with status ${profile.status} does not require restoration.`);
    }

    const nextStatus =
      body?.targetStatus === MatrimonialStatus.PENDING_APPROVAL
        ? MatrimonialStatus.PENDING_APPROVAL
        : MatrimonialStatus.APPROVED;
    const reason = (body?.moderationNote || '').trim() || 'Profile restored by administrator';
    const now = new Date();

    const restored = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.matrimonialProfile.update({
        where: { id: profileId },
        data: {
          status: nextStatus,
          deletedAt: null,
          deletedById: null,
          moderationNote: reason,
          approvedById: nextStatus === MatrimonialStatus.APPROVED ? actor.id : profile.approvedById,
          approvedAt: nextStatus === MatrimonialStatus.APPROVED ? now : profile.approvedAt,
        },
      });

      if (nextStatus === MatrimonialStatus.APPROVED && profile.photos.length > 0) {
        await tx.matrimonialPhoto.updateMany({
          where: {
            profileId,
            deletedAt: null,
            status: { in: [MatrimonialPhotoStatus.PENDING, MatrimonialPhotoStatus.PROCESSING] },
          },
          data: {
            status: MatrimonialPhotoStatus.APPROVED,
            isApproved: true,
            rejectionReason: null,
            moderatedAt: now,
            moderatedById: actor.id,
          },
        });
        for (const ph of profile.photos) {
          await tx.matrimonialPhotoModerationLog.create({
            data: {
              photoId: ph.id,
              actorId: actor.id,
              fromStatus: ph.status,
              toStatus: MatrimonialPhotoStatus.APPROVED,
              reason: 'Auto-approved upon profile restoration',
            },
          });
        }
      }

      await tx.matrimonialProfileAuditLog.create({
        data: {
          profileId,
          actorId: actor.id,
          action: 'PROFILE_RESTORED',
          previousStatus: profile.status,
          newStatus: nextStatus,
          reason,
        },
      });

      return saved;
    });

    await this.cityRouting.syncRequestStatus({
      entityType: 'MATRIMONIAL_PROFILE',
      entityId: profileId,
      status: nextStatus,
      actorId: actor.id,
      reason,
    });

    await this.notifications.notifyUser({
      userId: profile.member.userId,
      type: 'MATRIMONIAL_STATUS',
      title: 'Matrimonial Profile Restored',
      body: `Your matrimonial profile (${profile.profileCode}) has been restored (${nextStatus}).`,
      linkUrl: '/matrimonial/my-profiles',
    });

    await this.auditService.log({
      actorId: actor.id,
      action: 'MATRIMONIAL_PROFILE_RESTORED',
      entityType: 'MatrimonialProfile',
      entityId: profileId,
      metadata: { previousStatus: profile.status, newStatus: nextStatus, reason },
    });

    return restored;
  }

  async moderatePhoto(
    actor: AuthUserSummary,
    photoId: string,
    body: { isApproved?: boolean; status?: MatrimonialPhotoStatus; rejectionReason?: string },
  ) {
    const nextStatus: MatrimonialPhotoStatus | undefined = body.status
      ? body.status
      : typeof body.isApproved === 'boolean'
        ? body.isApproved
          ? MatrimonialPhotoStatus.APPROVED
          : MatrimonialPhotoStatus.REJECTED
        : undefined;

    if (!nextStatus) {
      throw new BadRequestException('Moderation status or approval flag is required.');
    }
    if (nextStatus === MatrimonialPhotoStatus.DELETED) {
      throw new BadRequestException('Use the delete endpoint to remove a photo.');
    }

    const photo = await this.prisma.matrimonialPhoto.findUnique({
      where: { id: photoId },
      include: {
        profile: {
          select: {
            id: true,
            profileCode: true,
            fullName: true,
            assignedCityId: true,
            member: { select: { userId: true } },
          },
        },
      },
    });
    if (!photo) throw new NotFoundException('Photo not found.');
    this.cityRouting.assertCityAccess(actor, photo.profile.assignedCityId, CityDepartmentCode.MATRIMONIAL);
    if (photo.status === MatrimonialPhotoStatus.DELETED || photo.deletedAt) {
      throw new BadRequestException('Deleted photographs cannot be moderated.');
    }

    const reason = (body.rejectionReason || '').trim();
    if (nextStatus === MatrimonialPhotoStatus.REJECTED && !reason) {
      throw new BadRequestException('A rejection reason is required when rejecting a photograph.');
    }
    if (
      photo.status === nextStatus &&
      (nextStatus !== MatrimonialPhotoStatus.REJECTED || photo.rejectionReason === reason)
    ) {
      throw new BadRequestException(`Photograph is already marked as ${nextStatus}.`);
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.matrimonialPhoto.update({
        where: { id: photoId },
        data: {
          status: nextStatus,
          isApproved: nextStatus === MatrimonialPhotoStatus.APPROVED,
          rejectionReason: nextStatus === MatrimonialPhotoStatus.REJECTED ? reason : null,
          moderatedAt: new Date(),
          moderatedById: actor.id,
        },
      });
      await tx.matrimonialPhotoModerationLog.create({
        data: {
          photoId,
          actorId: actor.id,
          fromStatus: photo.status,
          toStatus: nextStatus,
          reason:
            reason ||
            (nextStatus === MatrimonialPhotoStatus.APPROVED
              ? 'Approved by matrimonial committee moderator'
              : `Moved to ${nextStatus}`),
        },
      });
      return saved;
    });

    await this.notifications.notifyUser({
      userId: photo.profile.member.userId,
      type: 'MATRIMONIAL_PHOTO_STATUS',
      title: `Matrimonial Photo ${nextStatus}`,
      body:
        nextStatus === MatrimonialPhotoStatus.REJECTED
          ? `Your photo for ${photo.profile.profileCode} was rejected: ${reason}`
          : nextStatus === MatrimonialPhotoStatus.APPROVED
            ? `Your photo for ${photo.profile.profileCode} has been approved and is now ready for verified visibility.`
            : `Your photo for ${photo.profile.profileCode} is now ${nextStatus}.`,
      linkUrl: '/matrimonial/my-profiles',
    });

    await this.auditService.log({
      actorId: actor.id,
      action: 'MATRIMONIAL_PHOTO_MODERATED',
      entityType: 'MatrimonialPhoto',
      entityId: photoId,
      metadata: {
        fromStatus: photo.status,
        toStatus: nextStatus,
        reason: reason || undefined,
        profileId: photo.profile.id,
      },
    });

    return {
      ...updated,
      signedUrl: await this.storageService.getSignedDownloadUrl(updated.storageKey, 3600),
    };
  }

  async deletePhotoAdmin(
    actor: AuthUserSummary,
    photoId: string,
    reason?: string,
    expectedProfileId?: string,
  ) {
    const photo = await this.prisma.matrimonialPhoto.findUnique({
      where: { id: photoId },
      include: {
        profile: {
          select: {
            id: true,
            status: true,
            profileCode: true,
            assignedCityId: true,
            member: { select: { userId: true } },
          },
        },
      },
    });
    if (!photo || (expectedProfileId && photo.profileId !== expectedProfileId)) {
      throw new NotFoundException('Photo not found.');
    }
    this.cityRouting.assertCityAccess(actor, photo.profile.assignedCityId, CityDepartmentCode.MATRIMONIAL);
    if (photo.deletedAt || photo.status === MatrimonialPhotoStatus.DELETED) {
      throw new BadRequestException('Photo is already deleted.');
    }

    const cleanReason = (reason || '').trim() || 'Removed by administrator';

    await this.prisma.$transaction(async (tx) => {
      await tx.matrimonialPhoto.update({
        where: { id: photoId },
        data: {
          status: MatrimonialPhotoStatus.DELETED,
          isApproved: false,
          isPrimary: false,
          deletedAt: new Date(),
          deletedById: actor.id,
        },
      });
      await tx.matrimonialPhotoModerationLog.create({
        data: {
          photoId,
          actorId: actor.id,
          fromStatus: photo.status,
          toStatus: MatrimonialPhotoStatus.DELETED,
          reason: cleanReason,
        },
      });
      if (photo.isPrimary) {
        await this.promoteNextPrimaryPhoto(tx, photo.profileId);
      }
    });

    await this.storageService.deleteObject(photo.storageKey);

    await this.notifications.notifyUser({
      userId: photo.profile.member.userId,
      type: 'MATRIMONIAL_PHOTO_STATUS',
      title: 'Matrimonial Photo Removed',
      body: `A photograph on profile ${photo.profile.profileCode} was removed by moderator: ${cleanReason}`,
      linkUrl: '/matrimonial/my-profiles',
    });

    await this.auditService.log({
      actorId: actor.id,
      action: 'ADMIN_MATRIMONIAL_PHOTO_DELETED',
      entityType: 'MatrimonialPhoto',
      entityId: photoId,
      metadata: { profileId: photo.profileId, reason: cleanReason },
    });

    return { deleted: true };
  }

  async listReports(actor: AuthUserSummary, reportType?: MatrimonialReportType) {
    const scope = this.cityRouting.getAdminScope(actor, CityDepartmentCode.MATRIMONIAL);
    const where: Prisma.MatrimonialReportWhereInput = {};
    if (!scope.isGlobal) {
      where.assignedCityId = { in: scope.allowedCityIds };
    }
    if (reportType) {
      where.reportType = reportType;
    }
    const reports = await this.prisma.matrimonialReport.findMany({
      where,
      include: {
        profile: { select: { id: true, profileCode: true, fullName: true, status: true, city: true } },
        reporter: { select: { id: true, fullName: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    const photoIds = reports.map((r) => r.photoId).filter(Boolean) as string[];
    const photoMap = new Map<string, { signedUrl: string; status: string }>();
    if (photoIds.length > 0) {
      const photos = await this.prisma.matrimonialPhoto.findMany({
        where: { id: { in: photoIds } },
      });
      await Promise.all(
        photos.map(async (ph) => {
          photoMap.set(ph.id, {
            signedUrl: ph.deletedAt ? '' : await this.storageService.getSignedDownloadUrl(ph.storageKey, 3600),
            status: ph.status,
          });
        }),
      );
    }

    return reports.map((r) => ({
      ...r,
      reportedPhoto: r.photoId ? photoMap.get(r.photoId) || null : null,
    }));
  }

  async resolveReport(
    actor: AuthUserSummary,
    reportId: string,
    status: ReportStatus,
    resolutionNote?: string,
    removeReportedPhoto?: boolean,
  ) {
    const report = await this.prisma.matrimonialReport.findUnique({ where: { id: reportId } });
    if (!report) throw new NotFoundException('Report not found.');
    this.cityRouting.assertCityAccess(actor, report.assignedCityId, CityDepartmentCode.MATRIMONIAL);

    if (removeReportedPhoto && report.photoId) {
      await this.deletePhotoAdmin(
        actor,
        report.photoId,
        resolutionNote || `Removed following photo report: ${report.reason}`,
      ).catch(() => {});
    }

    const updated = await this.prisma.matrimonialReport.update({
      where: { id: reportId },
      data: { status, resolutionNote, resolvedAt: new Date() },
    });

    await this.cityRouting.syncRequestStatus({
      entityType: 'MATRIMONIAL_REPORT',
      entityId: reportId,
      status,
      actorId: actor.id,
      reason: resolutionNote || null,
    });

    await this.auditService.log({
      actorId: actor.id,
      action: 'MATRIMONIAL_REPORT_RESOLVED',
      entityType: 'MatrimonialReport',
      entityId: reportId,
      metadata: { status, removeReportedPhoto: Boolean(removeReportedPhoto), resolutionNote },
    });

    return updated;
  }

  async generateBiodataPdf(
    actor: AuthUserSummary,
    profileId: string,
    locale: LocaleCode,
  ): Promise<Buffer> {
    const detail = await this.getProfileDetail(actor, profileId);

    const labels: Record<LocaleCode, Record<string, string>> = {
      en: {
        header: 'BABAR COMMUNITY — MARRIAGE BIODATA',
        sub: 'Verified Matrimonial Introduction Record',
        code: 'Profile Code',
        name: 'Full Name',
        dob: 'Date of Birth / Age',
        height: 'Height',
        marital: 'Marital Status',
        edu: 'Education',
        occ: 'Occupation',
        loc: 'Current Location',
        village: 'Native Village',
        father: "Father's Name",
        mother: "Mother's Name",
        siblings: 'Siblings',
        about: 'About',
        partner: 'Partner Expectations',
      },
      gu: {
        header: 'બાબર સમાજ — લગ્ન બાયોડેટા',
        sub: 'ચકાસાયેલ લગ્ન પરિચય પત્રક',
        code: 'પ્રોફાઇલ કોડ',
        name: 'પૂરું નામ',
        dob: 'જન્મ તારીખ / ઉંમર',
        height: 'ઊંચાઈ',
        marital: 'વૈવાહિક સ્થિતિ',
        edu: 'શિક્ષણ',
        occ: 'વ્યવસાય',
        loc: 'વર્તમાન સ્થળ',
        village: 'મૂળ વતન',
        father: 'પિતાનું નામ',
        mother: 'માતાનું નામ',
        siblings: 'ભાઈ-બહેન',
        about: 'પરિચય',
        partner: 'જીવનસાથી અપેક્ષા',
      },
      hi: {
        header: 'बाबर समाज — विवाह बायोडाटा',
        sub: 'सत्यापित वैवाहिक परिचय विवरण',
        code: 'प्रोफ़ाइल कोड',
        name: 'पूरा नाम',
        dob: 'जन्म तिथि / आयु',
        height: 'कद',
        marital: 'वैवाहिक स्थिति',
        edu: 'शिक्षा',
        occ: 'व्यवसाय',
        loc: 'वर्तमान स्थान',
        village: 'मूल गांव',
        father: 'पिता का नाम',
        mother: 'माता का नाम',
        siblings: 'भाई-बहन',
        about: 'परिचय',
        partner: 'जीवनसाथी अपेक्षाएं',
      },
    };
    const l = labels[locale] || labels.en;

    let photoDataUri: string | null = null;
    const primaryPhoto =
      detail.photos?.find(
        (ph: any) => ph.isPrimary && ph.status === MatrimonialPhotoStatus.APPROVED && !ph.deletedAt,
      ) ||
      detail.photos?.find(
        (ph: any) => ph.status === MatrimonialPhotoStatus.APPROVED && !ph.deletedAt,
      );
    if (primaryPhoto?.storageKey) {
      const buf = await this.storageService.getObjectBuffer(primaryPhoto.storageKey);
      if (buf) {
        const mime = primaryPhoto.storageKey.endsWith('.png')
          ? 'image/png'
          : primaryPhoto.storageKey.endsWith('.webp')
            ? 'image/webp'
            : 'image/jpeg';
        photoDataUri = `data:${mime};base64,${buf.toString('base64')}`;
      }
    }

    const html = `<!DOCTYPE html><html><head><meta charset="utf-8">
    <style>
      body{font-family:'Noto Sans','Noto Sans Gujarati','Noto Sans Devanagari','Nirmala UI',sans-serif;color:#202938;margin:0;padding:24px;background:#fff}
      .frame{border:3px double #D6A84B;padding:24px;border-radius:10px}
      .banner{background:#101D35;color:#fff;padding:18px 20px;border-bottom:4px solid #D6A84B;margin-bottom:20px;display:flex;justify-content:space-between;align-items:center}
      .banner h1{margin:0;color:#D6A84B;font-size:20px}
      .banner p{margin:4px 0 0;font-size:12px;color:#F7F6F2}
      .top-grid{display:flex;gap:20px;align-items:flex-start}
      .photo-box{width:130px;height:160px;border:2px solid #D6A84B;border-radius:8px;overflow:hidden;flex-shrink:0;background:#F7F6F2}
      .photo-box img{width:100%;height:100%;object-fit:cover}
      table{width:100%;border-collapse:collapse;font-size:13px}
      td{padding:8px 10px;border-bottom:1px solid #EFECE3;vertical-align:top}
      td.k{width:34%;font-weight:700;color:#101D35;background:#F7F6F2}
      .sec{margin-top:18px;padding:12px;background:#F7F6F2;border-left:4px solid #28745B;font-size:13px}
      .sec h3{margin:0 0 6px;color:#101D35;font-size:14px}
      .foot{margin-top:20px;font-size:11px;color:#64748B;text-align:center}
    </style></head><body>
      <div class="frame">
        <div class="banner"><div><h1>${l.header}</h1><p>${l.sub}</p></div></div>
        <div class="top-grid">
          <div style="flex:1">
            <table>
              <tr><td class="k">${escapeHtml(l.code)}</td><td>${escapeHtml(detail.profileCode)} (${escapeHtml(detail.profileFor)})</td></tr>
              <tr><td class="k">${escapeHtml(l.name)}</td><td>${escapeHtml(detail.fullName)}</td></tr>
              <tr><td class="k">${escapeHtml(l.dob)}</td><td>${escapeHtml(new Date(detail.dateOfBirth).toISOString().slice(0, 10))} (${escapeHtml(detail.age)} yrs)</td></tr>
              <tr><td class="k">${escapeHtml(l.height)}</td><td>${detail.heightCm ? `${escapeHtml(detail.heightCm)} cm` : '-'}</td></tr>
              <tr><td class="k">${escapeHtml(l.marital)}</td><td>${escapeHtml(detail.maritalStatus)}</td></tr>
              <tr><td class="k">${escapeHtml(l.edu)}</td><td>${escapeHtml(detail.education)}</td></tr>
              <tr><td class="k">${escapeHtml(l.occ)}</td><td>${escapeHtml(detail.occupation)}</td></tr>
              <tr><td class="k">${escapeHtml(l.loc)}</td><td>${escapeHtml(detail.city)}, ${escapeHtml(detail.district)}, ${escapeHtml(detail.state)}</td></tr>
              <tr><td class="k">${escapeHtml(l.village)}</td><td>${escapeHtml(detail.nativeVillage || '-')}</td></tr>
              <tr><td class="k">${escapeHtml(l.father)}</td><td>${escapeHtml(detail.fatherName)}</td></tr>
              <tr><td class="k">${escapeHtml(l.mother)}</td><td>${escapeHtml(detail.motherName)}</td></tr>
              <tr><td class="k">${escapeHtml(l.siblings)}</td><td>${escapeHtml(detail.siblingsCount)}</td></tr>
            </table>
          </div>
          ${photoDataUri ? `<div class="photo-box"><img src="${photoDataUri}" alt="Candidate Photo" /></div>` : ''}
        </div>
        ${detail.aboutSelf ? `<div class="sec"><h3>${escapeHtml(l.about)}</h3><p>${escapeHtml(detail.aboutSelf)}</p></div>` : ''}
        ${detail.preferences?.partnerExpectations ? `<div class="sec"><h3>${escapeHtml(l.partner)}</h3><p>${escapeHtml(detail.preferences.partnerExpectations)}</p></div>` : ''}
        <div class="foot">Generated securely via Babar Community Platform • Contact &amp; photo visibility follows approved privacy consent.</div>
      </div>
    </body></html>`;

    return this.pdfService.renderHtmlToPdf(html);
  }
}
