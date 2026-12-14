import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CityDepartmentCode,
  Gender,
  LocaleCode as PrismaLocale,
  Prisma,
  VerificationStatus,
  WebsiteAdminTier,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.module';
import { StorageService } from '../storage/storage.module';
import { PdfService } from '../pdf/pdf.module';
import { NotificationService } from '../notifications/notifications.service';
import { CityRoutingService } from '../cities/cities.service';
import { escapeHtml } from '../common/utils/security-sanitize.util';
import {
  buildAuthUserSummaryFromRecord,
  USER_AUTH_INCLUDE,
} from '../common/utils/auth-user-summary';
import {
  AuthUserSummary,
  LocaleCode,
  PERMISSIONS,
  PagePermissionMatrix,
  PermissionCode,
  RoleCode,
  buildPagePermissionMatrix,
  deriveBackendPermissionsFromMatrix,
} from '@babar/shared-types';
import {
  memberProfileUpdateSchema,
  onboardingCompleteSchema,
  onboardingStepUpdateSchema,
} from '@babar/validation';

const EXECUTIVE_MEMBER_ROLES = new Set<string>([
  RoleCode.SUPER_ADMIN,
  RoleCode.MAIN_ADMIN,
  RoleCode.CEO,
  RoleCode.STATE_ADMIN,
]);

const ALLOWED_MEMBER_DOC_TYPES = new Set<string>([
  'IDENTITY_PROOF',
  'ADDRESS_PROOF',
  'EDUCATION_CERTIFICATE',
  'COMMUNITY_PROOF',
  'OTHER',
]);

@Injectable()
export class MembersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly storageService: StorageService,
    private readonly pdfService: PdfService,
    private readonly notifications: NotificationService,
    private readonly cityRouting: CityRoutingService,
  ) {}

  async getMyProfile(userId: string) {
    const member = await this.prisma.memberProfile.findUnique({
      where: { userId },
      include: {
        user: { select: { email: true, preferredLanguage: true, emailVerified: true } },
        addresses: { orderBy: { isPrimary: 'desc' } },
        privacyPreference: true,
        documents: { orderBy: { createdAt: 'desc' } },
        verifications: { orderBy: { createdAt: 'desc' }, take: 10 },
        familyMemberships: {
          include: { family: { select: { id: true, familyCode: true, familyName: true } } },
        },
        headedFamilies: { select: { id: true, familyCode: true, familyName: true } },
        eventRegistrations: {
          include: { event: { select: { title: true, startAt: true, category: true } } },
          take: 5,
        },
      },
    });
    if (!member) throw new NotFoundException('Member profile not found');

    const docsWithUrls = await Promise.all(
      member.documents.map(async (d) => ({
        ...d,
        signedUrl: await this.storageService.getSignedDownloadUrl(d.storageKey, 300),
      })),
    );
    const photoUrl = member.profilePhotoKey
      ? await this.storageService.getSignedDownloadUrl(member.profilePhotoKey, 300)
      : null;

    return { ...member, profilePhotoUrl: photoUrl, documents: docsWithUrls };
  }

  async updateMyProfile(userId: string, body: unknown) {
    const parsed = memberProfileUpdateSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: 'Validation failed',
        errors: parsed.error.flatten().fieldErrors,
      });
    }
    const data = parsed.data;
    const member = await this.prisma.memberProfile.findUnique({ where: { userId } });
    if (!member) throw new NotFoundException('Member profile not found');

    await this.prisma.$transaction(async (tx) => {
      await tx.memberProfile.update({
        where: { id: member.id },
        data: {
          fullName: data.fullName ?? member.fullName,
          middleName: data.middleName,
          surname: data.surname,
          gender: data.gender as never,
          dateOfBirth: data.dateOfBirth ? new Date(data.dateOfBirth) : undefined,
          maritalStatus: data.maritalStatus as never,
          bloodGroup: data.bloodGroup as never,
          mobileNumber: data.mobileNumber,
          whatsappNumber: data.whatsappNumber,
          nativeVillage: data.nativeVillage,
          gotra: data.gotra,
          education: data.education,
          occupation: data.occupation,
          organizationName: data.organizationName,
          skills: data.skills,
          interests: data.interests,
          communityParticipation: data.communityParticipation,
          bio: data.bio,
        },
      });

      if (data.fullName) {
        await tx.user.update({ where: { id: userId }, data: { fullName: data.fullName } });
      }

      if (
        data.city !== undefined ||
        data.district !== undefined ||
        data.state !== undefined ||
        data.addressLine1 !== undefined
      ) {
        const primaryAddr = await tx.memberAddress.findFirst({
          where: { memberId: member.id, isPrimary: true },
        });
        if (primaryAddr) {
          await tx.memberAddress.update({
            where: { id: primaryAddr.id },
            data: {
              addressLine1: data.addressLine1,
              addressLine2: data.addressLine2,
              city: data.city,
              district: data.district,
              state: data.state,
              postalCode: data.postalCode,
              country: data.country ?? primaryAddr.country,
            },
          });
        } else {
          await tx.memberAddress.create({
            data: {
              memberId: member.id,
              addressLine1: data.addressLine1,
              addressLine2: data.addressLine2,
              city: data.city,
              district: data.district,
              state: data.state,
              postalCode: data.postalCode,
              country: data.country ?? 'India',
              isPrimary: true,
            },
          });
        }
      }

      if (
        data.showInDirectory !== undefined ||
        data.showPhoneToMembers !== undefined ||
        data.showEmailToMembers !== undefined ||
        data.showAddressToMembers !== undefined ||
        data.showOccupation !== undefined
      ) {
        await tx.privacyPreference.upsert({
          where: { memberId: member.id },
          update: {
            showInDirectory: data.showInDirectory,
            showPhoneToMembers: data.showPhoneToMembers,
            showEmailToMembers: data.showEmailToMembers,
            showAddressToMembers: data.showAddressToMembers,
            showOccupation: data.showOccupation,
          },
          create: {
            memberId: member.id,
            showInDirectory: data.showInDirectory ?? false,
            showPhoneToMembers: data.showPhoneToMembers ?? false,
            showEmailToMembers: data.showEmailToMembers ?? false,
            showAddressToMembers: data.showAddressToMembers ?? false,
            showOccupation: data.showOccupation ?? true,
          },
        });
      }
    });

    if (data.city) {
      const route = await this.cityRouting.registerRequest({
        entityType: 'MemberProfile',
        entityId: member.id,
        memberId: member.id,
        cityName: data.city,
        departmentCode: CityDepartmentCode.MEMBERS,
        status: member.verificationStatus,
        title: `Member Verification: ${data.fullName ?? member.fullName}`,
        linkUrl: `/admin/members?cityId=`,
      });
      await this.prisma.memberProfile.update({
        where: { id: member.id },
        data: {
          city: data.city,
          cityId: route.cityId,
          assignedCityId: route.assignedCityId,
          isFallbackAssigned: route.isFallbackAssigned,
        },
      });
    }

    await this.auditService.log({
      actorId: userId,
      action: 'MEMBER_PROFILE_UPDATED',
      entityType: 'MemberProfile',
      entityId: member.id,
    });

    return this.getMyProfile(userId);
  }

  private async upsertPrimaryAddress(
    tx: Prisma.TransactionClient,
    memberId: string,
    data: {
      addressLine1?: string;
      addressLine2?: string;
      city?: string;
      district?: string;
      state?: string;
      postalCode?: string;
      country?: string;
    },
  ) {
    if (
      data.city === undefined &&
      data.district === undefined &&
      data.state === undefined &&
      data.addressLine1 === undefined &&
      data.addressLine2 === undefined &&
      data.postalCode === undefined &&
      data.country === undefined
    ) {
      return;
    }
    const primaryAddr = await tx.memberAddress.findFirst({
      where: { memberId, isPrimary: true },
    });
    if (primaryAddr) {
      await tx.memberAddress.update({
        where: { id: primaryAddr.id },
        data: {
          addressLine1: data.addressLine1 ?? primaryAddr.addressLine1,
          addressLine2: data.addressLine2 ?? primaryAddr.addressLine2,
          city: data.city ?? primaryAddr.city,
          district: data.district ?? primaryAddr.district,
          state: data.state ?? primaryAddr.state,
          postalCode: data.postalCode ?? primaryAddr.postalCode,
          country: data.country ?? primaryAddr.country,
        },
      });
    } else {
      await tx.memberAddress.create({
        data: {
          memberId,
          addressLine1: data.addressLine1,
          addressLine2: data.addressLine2,
          city: data.city,
          district: data.district,
          state: data.state,
          postalCode: data.postalCode,
          country: data.country ?? 'India',
          isPrimary: true,
        },
      });
    }
  }

  private async applyCityRoutingForMember(
    memberId: string,
    fullName: string,
    cityName: string,
    verificationStatus: VerificationStatus,
  ) {
    const route = await this.cityRouting.registerRequest({
      entityType: 'MemberProfile',
      entityId: memberId,
      memberId,
      cityName,
      departmentCode: CityDepartmentCode.MEMBERS,
      status: verificationStatus,
      title: `Member Onboarding: ${fullName} (${cityName})`,
      linkUrl: '/admin/members',
    });
    await this.prisma.memberProfile.update({
      where: { id: memberId },
      data: {
        cityId: route.cityId,
        assignedCityId: route.assignedCityId,
        isFallbackAssigned: route.isFallbackAssigned,
      },
    });
  }

  async getOnboardingState(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: USER_AUTH_INCLUDE,
    });
    if (!user || !user.memberProfile) {
      throw new NotFoundException('Member profile not found');
    }
    const member = await this.prisma.memberProfile.findUniqueOrThrow({
      where: { userId },
      include: {
        addresses: { where: { isPrimary: true }, take: 1 },
      },
    });
    const summary = buildAuthUserSummaryFromRecord(user);
    const photoUrl = member.profilePhotoKey
      ? await this.storageService.getSignedDownloadUrl(member.profilePhotoKey, 300)
      : null;

    return {
      fullName: member.fullName,
      dateOfBirth: member.dateOfBirth ? member.dateOfBirth.toISOString().slice(0, 10) : null,
      gender: member.gender,
      mobileNumber: member.mobileNumber || user.mobileNumber || null,
      nativeVillage: member.nativeVillage,
      gotra: member.gotra,
      preferredLanguage: user.preferredLanguage,
      city: member.city || member.addresses[0]?.city || null,
      address: member.addresses[0] ?? null,
      profilePhotoKey: member.profilePhotoKey,
      profilePhotoUrl: photoUrl,
      privacyConsentAt: user.privacyConsentAt,
      termsAcceptedAt: user.termsAcceptedAt,
      onboarding: summary.onboarding,
    };
  }

  async updateOnboardingStep(userId: string, body: unknown) {
    const parsed = onboardingStepUpdateSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: 'Invalid onboarding profile input.',
        errors: parsed.error.flatten().fieldErrors,
      });
    }
    const data = parsed.data;
    const member = await this.prisma.memberProfile.findUnique({ where: { userId } });
    if (!member) throw new NotFoundException('Member profile not found');

    if (data.dateOfBirth && Number.isNaN(new Date(data.dateOfBirth).getTime())) {
      throw new BadRequestException('Invalid dateOfBirth format.');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.memberProfile.update({
        where: { id: member.id },
        data: {
          fullName: data.fullName ?? member.fullName,
          dateOfBirth: data.dateOfBirth ? new Date(data.dateOfBirth) : undefined,
          gender: data.gender === null ? null : (data.gender as Gender | undefined),
          mobileNumber:
            data.mobileNumber !== undefined ? data.mobileNumber || null : undefined,
          nativeVillage: data.nativeVillage,
          gotra: data.gotra,
          city: data.city !== undefined ? data.city : undefined,
          onboardingStep:
            data.onboardingStep !== undefined
              ? Math.max(member.onboardingStep, data.onboardingStep)
              : undefined,
        },
      });

      const userUpdates: Prisma.UserUpdateInput = {};
      if (data.fullName) userUpdates.fullName = data.fullName;
      if (data.mobileNumber !== undefined) userUpdates.mobileNumber = data.mobileNumber || null;
      if (data.preferredLanguage) {
        userUpdates.preferredLanguage = data.preferredLanguage as PrismaLocale;
      }
      if (Object.keys(userUpdates).length > 0) {
        await tx.user.update({ where: { id: userId }, data: userUpdates });
      }

      await this.upsertPrimaryAddress(tx, member.id, data);
    });

    if (data.city) {
      await this.applyCityRoutingForMember(
        member.id,
        data.fullName ?? member.fullName,
        data.city,
        member.verificationStatus,
      );
    }

    return this.getOnboardingState(userId);
  }

  async completeOnboarding(userId: string, body: unknown): Promise<AuthUserSummary> {
    const parsed = onboardingCompleteSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: 'Validation failed',
        errors: parsed.error.flatten().fieldErrors,
      });
    }
    const data = parsed.data;

    const existingUser = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        memberProfile: {
          include: { addresses: { where: { isPrimary: true }, take: 1 } },
        },
      },
    });
    if (!existingUser || !existingUser.memberProfile) {
      throw new NotFoundException('Member profile not found');
    }

    const member = existingUser.memberProfile;
    const resolvedName = (data.fullName ?? member.fullName ?? '').trim();
    const resolvedDob = data.dateOfBirth
      ? new Date(data.dateOfBirth)
      : member.dateOfBirth;
    const resolvedCity = (
      data.city ??
      member.city ??
      member.addresses[0]?.city ??
      ''
    ).trim();

    if (resolvedName.length < 2) {
      throw new BadRequestException('Full name is required to complete your profile.');
    }
    if (!resolvedDob || Number.isNaN(resolvedDob.getTime())) {
      throw new BadRequestException('Valid date of birth is required to complete your profile.');
    }
    if (!resolvedCity) {
      throw new BadRequestException('City is required to complete your profile.');
    }

    const hasExistingPrivacyConsent = Boolean(existingUser.privacyConsentAt);
    const hasExistingTermsConsent = Boolean(existingUser.termsAcceptedAt);
    const willHavePrivacyConsent =
      hasExistingPrivacyConsent || data.privacyConsent === true;
    const willHaveTermsConsent =
      hasExistingTermsConsent || data.termsAccepted === true;

    if (!willHavePrivacyConsent || !willHaveTermsConsent) {
      throw new BadRequestException(
        'Explicit acceptance of the Privacy Policy and Terms & Conditions is required.',
      );
    }

    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.memberProfile.update({
        where: { id: member.id },
        data: {
          fullName: resolvedName,
          dateOfBirth: resolvedDob,
          gender: data.gender === null ? null : (data.gender as Gender | undefined),
          mobileNumber:
            data.mobileNumber !== undefined ? data.mobileNumber || null : undefined,
          nativeVillage: data.nativeVillage ?? member.nativeVillage,
          gotra: data.gotra ?? member.gotra,
          city: resolvedCity,
          profileCompleted: true,
          profileCompletedAt: member.profileCompletedAt ?? now,
          onboardingStep: 5,
        },
      });

      await tx.user.update({
        where: { id: userId },
        data: {
          fullName: resolvedName,
          mobileNumber:
            data.mobileNumber !== undefined ? data.mobileNumber || null : undefined,
          preferredLanguage: data.preferredLanguage
            ? (data.preferredLanguage as PrismaLocale)
            : undefined,
          privacyConsentAt: existingUser.privacyConsentAt ?? now,
          termsAcceptedAt: existingUser.termsAcceptedAt ?? now,
        },
      });

      await this.upsertPrimaryAddress(tx, member.id, {
        ...data,
        city: resolvedCity,
      });
    });

    await this.applyCityRoutingForMember(
      member.id,
      resolvedName,
      resolvedCity,
      member.verificationStatus,
    );

    await this.auditService.log({
      actorId: userId,
      action: 'MEMBER_ONBOARDING_COMPLETED',
      entityType: 'MemberProfile',
      entityId: member.id,
    });

    const updatedUser = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      include: USER_AUTH_INCLUDE,
    });
    return buildAuthUserSummaryFromRecord(updatedUser);
  }

  async getMyDashboardSummary(userId: string) {
    const member = await this.prisma.memberProfile.findUniqueOrThrow({
      where: { userId },
      include: { addresses: { where: { isPrimary: true }, take: 1 } },
    });

    const checks = [
      Boolean(member.fullName),
      Boolean(member.gender),
      Boolean(member.dateOfBirth),
      Boolean(member.mobileNumber),
      Boolean(member.nativeVillage),
      Boolean(member.education),
      Boolean(member.occupation),
      Boolean(member.skills),
      Boolean(member.addresses[0]?.city),
      Boolean(member.profilePhotoKey),
    ];
    const profileCompletion = Math.round(
      (checks.filter(Boolean).length / checks.length) * 100,
    );

    const [
      unreadNotifications,
      eventRegistrations,
      scholarshipApplications,
      jobApplications,
      matrimonialProfiles,
      familyCount,
      recentAnnouncements,
    ] = await Promise.all([
      this.prisma.notification.count({ where: { userId, isRead: false } }),
      this.prisma.eventRegistration.findMany({
        where: { memberId: member.id },
        include: { event: { select: { title: true, startAt: true, city: true } } },
        orderBy: { createdAt: 'desc' },
        take: 4,
      }),
      this.prisma.scholarshipApplication.findMany({
        where: { memberId: member.id },
        include: { scholarship: { select: { title: true } } },
        orderBy: { createdAt: 'desc' },
        take: 4,
      }),
      this.prisma.jobApplication.findMany({
        where: { memberId: member.id },
        include: {
          job: {
            select: {
              title: true,
              employer: { select: { companyName: true } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: 4,
      }),
      this.prisma.matrimonialProfile.findMany({
        where: { memberId: member.id, deletedAt: null },
        include: {
          _count: { select: { receivedInterests: true, sentInterests: true } },
        },
      }),
      this.prisma.familyProfile.count({
        where: {
          deletedAt: null,
          OR: [
            { headMemberId: member.id },
            { members: { some: { memberId: member.id } } },
          ],
        },
      }),
      this.prisma.announcement.findMany({
        where: { status: 'PUBLISHED' },
        orderBy: { publishedAt: 'desc' },
        take: 4,
      }),
    ]);

    const activeMatchesCount =
      matrimonialProfiles.length > 0
        ? await this.prisma.matrimonialMatch.count({
            where: {
              status: 'ACTIVE',
              OR: [
                { profileAId: { in: matrimonialProfiles.map((p) => p.id) } },
                { profileBId: { in: matrimonialProfiles.map((p) => p.id) } },
              ],
            },
          })
        : 0;

    return {
      memberNumber: member.memberNumber,
      verificationStatus: member.verificationStatus,
      registeredCity: member.city || member.addresses[0]?.city || null,
      isFallbackAssigned: member.isFallbackAssigned,
      profileCompletion,
      unreadNotifications,
      eventRegistrations,
      scholarshipApplications,
      jobApplications,
      matrimonialSummary: {
        profileCount: matrimonialProfiles.length,
        activeMatchesCount,
        receivedInterestsCount: matrimonialProfiles.reduce(
          (acc, p) => acc + p._count.receivedInterests,
          0,
        ),
        sentInterestsCount: matrimonialProfiles.reduce(
          (acc, p) => acc + p._count.sentInterests,
          0,
        ),
      },
      familyCount,
      recentAnnouncements,
    };
  }

  async uploadProfilePhoto(
    userId: string,
    file: { buffer: Buffer; mimetype: string; originalname: string; size: number },
  ) {
    if (!file) {
      throw new BadRequestException('Please upload a valid JPEG, PNG, or WebP photograph.');
    }
    this.storageService.validateUpload(file);
    this.storageService.inspectAndValidateImage(file.buffer, file.mimetype, {
      minWidth: 64,
      minHeight: 64,
    });
    const member = await this.prisma.memberProfile.findUnique({ where: { userId } });
    if (!member) throw new NotFoundException('Member profile not found.');

    const uploaded = await this.storageService.uploadPrivate(`members/${member.id}/photo`, file);
    await this.prisma.memberProfile.update({
      where: { id: member.id },
      data: { profilePhotoKey: uploaded.storageKey },
    });
    if (member.profilePhotoKey && member.profilePhotoKey !== uploaded.storageKey) {
      await this.storageService.deleteObject(member.profilePhotoKey);
    }
    return {
      storageKey: uploaded.storageKey,
      signedUrl: await this.storageService.getSignedDownloadUrl(uploaded.storageKey, 300),
    };
  }

  async uploadMemberDocument(
    userId: string,
    documentType: string,
    file: { buffer: Buffer; mimetype: string; originalname: string; size: number },
  ) {
    if (!file) {
      throw new BadRequestException('Please upload a valid document.');
    }
    if (file.mimetype.startsWith('image/')) {
      this.storageService.inspectAndValidateImage(file.buffer, file.mimetype, {
        minWidth: 64,
        minHeight: 64,
      });
    } else if (file.mimetype === 'application/pdf') {
      if (!file.buffer || file.buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
        throw new BadRequestException('Invalid PDF file signature.');
      }
    } else {
      throw new BadRequestException('Member documents must be PDF, JPEG, PNG, or WebP.');
    }
    const cleanType = (documentType || 'IDENTITY_PROOF').trim().toUpperCase();
    const safeDocType = ALLOWED_MEMBER_DOC_TYPES.has(cleanType) ? cleanType : 'OTHER';

    const member = await this.prisma.memberProfile.findUnique({ where: { userId } });
    if (!member) throw new NotFoundException('Member profile not found.');

    const uploaded = await this.storageService.uploadPrivate(`members/${member.id}/docs`, file);
    const doc = await this.prisma.memberDocument.create({
      data: {
        memberId: member.id,
        uploadedById: userId,
        documentType: safeDocType,
        fileName: uploaded.fileName,
        mimeType: uploaded.mimeType,
        sizeBytes: uploaded.sizeBytes,
        storageKey: uploaded.storageKey,
      },
    });
    return {
      ...doc,
      signedUrl: await this.storageService.getSignedDownloadUrl(doc.storageKey, 300),
    };
  }

  /**
   * Member Directory: strictly respects privacy preferences (`showInDirectory = true`)
   * and NEVER returns private phone/email/address unless the member explicitly enabled sharing.
   */
  async searchDirectory(
    actor: AuthUserSummary | undefined,
    query: {
      search?: string;
      city?: string;
      cityId?: string;
      village?: string;
      occupation?: string;
      status?: string;
      page?: number;
      limit?: number;
    },
  ) {
    const isAdmin =
      actor &&
      (actor.roles.includes(RoleCode.SUPER_ADMIN) ||
        actor.permissions.includes(PERMISSIONS.MEMBERS_READ));

    const scope =
      isAdmin && actor
        ? this.cityRouting.getAdminScope(actor, CityDepartmentCode.MEMBERS)
        : { isGlobal: true, allowedCityIds: [] };

    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(query.limit) || 20));

    const where: Prisma.MemberProfileWhereInput = {
      deletedAt: null,
      ...(isAdmin
        ? {}
        : {
            verificationStatus: VerificationStatus.VERIFIED,
            privacyPreference: { showInDirectory: true },
          }),
    };

    if (isAdmin && !scope.isGlobal) {
      where.assignedCityId = { in: scope.allowedCityIds };
    }
    if (query.cityId) {
      if (isAdmin && !scope.isGlobal && !scope.allowedCityIds.includes(query.cityId)) {
        where.assignedCityId = { in: [] };
      } else {
        where.assignedCityId = query.cityId;
      }
    }

    const andClauses: Prisma.MemberProfileWhereInput[] = [];
    if (query.search) {
      andClauses.push({
        OR: [
          { fullName: { contains: query.search, mode: 'insensitive' } },
          { memberNumber: { contains: query.search, mode: 'insensitive' } },
          { nativeVillage: { contains: query.search, mode: 'insensitive' } },
        ],
      });
    }
    if (query.city) {
      andClauses.push({
        OR: [
          { city: { contains: query.city, mode: 'insensitive' } },
          { addresses: { some: { city: { contains: query.city, mode: 'insensitive' } } } },
        ],
      });
    }
    if (andClauses.length > 0) {
      where.AND = andClauses;
    }
    if (query.village) {
      where.nativeVillage = { contains: query.village, mode: 'insensitive' };
    }
    if (query.occupation) {
      where.occupation = { contains: query.occupation, mode: 'insensitive' };
    }
    if (isAdmin && query.status) {
      where.verificationStatus = query.status as VerificationStatus;
    }

    const [total, items, cities] = await Promise.all([
      this.prisma.memberProfile.count({ where }),
      this.prisma.memberProfile.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          user: { select: { email: true } },
          addresses: { where: { isPrimary: true }, take: 1 },
          privacyPreference: true,
        },
      }),
      isAdmin ? this.prisma.city.findMany({ select: { id: true, name: true } }) : Promise.resolve([]),
    ]);
    const cityMap = new Map(cities.map((c) => [c.id, c.name]));

    const sanitized = await Promise.all(
      items.map(async (m) => {
        const priv = m.privacyPreference;
        const addr = m.addresses[0];
        const photoUrl = m.profilePhotoKey
          ? await this.storageService.getSignedDownloadUrl(m.profilePhotoKey, 600)
          : null;
        return {
          id: m.id,
          memberNumber: m.memberNumber,
          fullName: m.fullName,
          nativeVillage: m.nativeVillage,
          verificationStatus: m.verificationStatus,
          occupation: isAdmin || priv?.showOccupation ? m.occupation : null,
          city: m.city ?? addr?.city ?? null,
          assignedCityId: isAdmin ? m.assignedCityId : undefined,
          assignedCityName: isAdmin && m.assignedCityId ? cityMap.get(m.assignedCityId) ?? null : undefined,
          isFallbackAssigned: isAdmin ? m.isFallbackAssigned : undefined,
          district: addr?.district ?? null,
          state: addr?.state ?? null,
          photoUrl,
          mobileNumber:
            isAdmin || (actor && priv?.showPhoneToMembers) ? m.mobileNumber : null,
          email: isAdmin || (actor && priv?.showEmailToMembers) ? m.user.email : null,
          addressLine1:
            isAdmin || (actor && priv?.showAddressToMembers) ? addr?.addressLine1 ?? null : null,
        };
      }),
    );

    return {
      items: sanitized,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async getMemberDetailForAdmin(actor: AuthUserSummary, memberId: string) {
    const member = await this.prisma.memberProfile.findUnique({
      where: { id: memberId },
      include: {
        user: { select: { id: true, email: true, preferredLanguage: true, isActive: true, emailVerified: true } },
        addresses: true,
        privacyPreference: true,
        documents: true,
        verifications: { orderBy: { createdAt: 'desc' } },
      },
    });
    if (!member) throw new NotFoundException('Member not found');
    this.cityRouting.assertCityAccess(
      actor,
      member.assignedCityId,
      CityDepartmentCode.MEMBERS,
    );

    const canSeeNotes =
      actor.roles.includes(RoleCode.SUPER_ADMIN) ||
      actor.permissions.includes(PERMISSIONS.MEMBERS_NOTES_READ);

    const docsWithUrls = await Promise.all(
      member.documents.map(async (d) => ({
        ...d,
        signedUrl: await this.storageService.getSignedDownloadUrl(d.storageKey, 300),
      })),
    );

    return {
      ...member,
      adminNotes: canSeeNotes ? member.adminNotes : undefined,
      documents: docsWithUrls,
    };
  }

  async verifyOrUpdateStatus(
    actor: AuthUserSummary,
    memberId: string,
    body: { status: VerificationStatus; remarks?: string; adminNotes?: string },
  ) {
    if (!Object.values(VerificationStatus).includes(body?.status)) {
      throw new BadRequestException('Invalid verification status.');
    }
    const member = await this.prisma.memberProfile.findUnique({ where: { id: memberId } });
    if (!member) throw new NotFoundException('Member not found');
    if (actor.id === member.userId && !actor.roles.includes(RoleCode.SUPER_ADMIN)) {
      throw new ForbiddenException('Administrators cannot verify or modify their own membership status.');
    }
    this.cityRouting.assertCityAccess(
      actor,
      member.assignedCityId,
      CityDepartmentCode.MEMBERS,
    );

    const updated = await this.prisma.$transaction(async (tx) => {
      const m = await tx.memberProfile.update({
        where: { id: memberId },
        data: {
          verificationStatus: body.status,
          verifiedAt: body.status === VerificationStatus.VERIFIED ? new Date() : member.verifiedAt,
          verifiedById: body.status === VerificationStatus.VERIFIED ? actor.id : member.verifiedById,
          adminNotes: body.adminNotes !== undefined ? body.adminNotes : member.adminNotes,
        },
      });
      await tx.memberVerification.create({
        data: {
          memberId,
          reviewerId: actor.id,
          fromStatus: member.verificationStatus,
          toStatus: body.status,
          remarks: body.remarks,
        },
      });
      await tx.approvalHistory.create({
        data: {
          entityType: 'MemberProfile',
          entityId: memberId,
          actorId: actor.id,
          fromState: member.verificationStatus,
          toState: body.status,
          comment: body.remarks,
        },
      });
      return m;
    });

    await this.cityRouting.syncRequestStatus({
      entityType: 'MemberProfile',
      entityId: memberId,
      status: body.status,
      actorId: actor.id,
      reason: body.remarks,
    });

    await this.notifications.notifyUser({
      userId: member.userId,
      type: 'MEMBERSHIP_STATUS',
      title: `Membership Status Updated: ${body.status}`,
      body: body.remarks || `Your community membership verification status is now ${body.status}.`,
      linkUrl: '/dashboard',
    });

    await this.auditService.log({
      actorId: actor.id,
      action: 'MEMBER_STATUS_CHANGED',
      entityType: 'MemberProfile',
      entityId: memberId,
      metadata: { from: member.verificationStatus, to: body.status },
    });

    return updated;
  }

  async generateMemberIdCardPdf(userId: string, locale: LocaleCode): Promise<Buffer> {
    const member = await this.prisma.memberProfile.findUnique({
      where: { userId },
      include: { addresses: { where: { isPrimary: true }, take: 1 } },
    });
    if (!member) throw new NotFoundException('Member profile not found');
    if (member.verificationStatus !== VerificationStatus.VERIFIED) {
      throw new ForbiddenException('ID card is available after membership verification.');
    }

    const titleMap: Record<LocaleCode, string> = {
      en: 'BABAR COMMUNITY — OFFICIAL MEMBER CARD',
      gu: 'બાબર સમાજ — સત્તાવાર સભ્ય ઓળખપત્ર',
      hi: 'बाबर समाज — आधिकारिक सदस्य पहचान पत्र',
    };
    const city = member.addresses[0]?.city || '-';

    const html = `<!DOCTYPE html><html><head><meta charset="utf-8">
    <link href="https://fonts.googleapis.com/css2?family=Noto+Sans+Devanagari:wght@400;700&family=Noto+Sans+Gujarati:wght@400;700&family=Noto+Sans:wght@400;700&display=swap" rel="stylesheet">
    <style>
      body{font-family:'Noto Sans','Noto Sans Gujarati','Noto Sans Devanagari',sans-serif;background:#F7F5EF;padding:40px;color:#202938}
      .card{width:460px;margin:0 auto;border:2px solid #D6A84B;border-radius:14px;overflow:hidden;background:#fff}
      .hdr{background:#101D35;color:#fff;padding:18px 22px;border-bottom:4px solid #D6A84B}
      .hdr h1{margin:0;font-size:15px;letter-spacing:.6px;color:#D6A84B}
      .hdr p{margin:4px 0 0;font-size:12px;opacity:.9}
      .body{padding:22px}
      .row{display:flex;justify-content:space-between;margin-bottom:10px;border-bottom:1px solid #F0ECE1;padding-bottom:6px;font-size:13px}
      .lbl{color:#64748B;font-weight:600}
      .val{color:#101D35;font-weight:700}
      .badge{display:inline-block;background:#28745B;color:#fff;padding:4px 10px;border-radius:20px;font-size:11px;font-weight:700}
    </style></head><body>
      <div class="card">
        <div class="hdr"><h1>${titleMap[locale] || titleMap.en}</h1><p>One Community. One Family. One Digital Platform.</p></div>
        <div class="body">
          <div class="row"><span class="lbl">Member ID</span><span class="val">${escapeHtml(member.memberNumber)}</span></div>
          <div class="row"><span class="lbl">Name</span><span class="val">${escapeHtml(member.fullName)}</span></div>
          <div class="row"><span class="lbl">Native Village</span><span class="val">${escapeHtml(member.nativeVillage || '-')}</span></div>
          <div class="row"><span class="lbl">City</span><span class="val">${escapeHtml(city)}</span></div>
          <div class="row"><span class="lbl">Status</span><span class="badge">VERIFIED MEMBER</span></div>
        </div>
      </div>
    </body></html>`;

    return this.pdfService.renderHtmlToPdf(html);
  }

  // ============================================================================
  // CENTRALIZED MEMBER MANAGEMENT & PROFILE PERMISSIONS SYSTEM
  // ============================================================================

  private pickPrimaryWebsiteAdmin<
    T extends { isActive: boolean; tier: WebsiteAdminTier; createdAt: Date },
  >(profiles: T[]): T | null {
    if (!profiles || profiles.length === 0) return null;
    const sorted = [...profiles].sort((a, b) => {
      if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
      const order: Record<WebsiteAdminTier, number> = {
        MAIN_WEBSITE_ADMIN: 1,
        CITY_ADMIN: 2,
        ASSISTANT_CITY_ADMIN: 3,
        CITY_TEAM_MANAGER: 4,
      };
      const diff = (order[a.tier] || 9) - (order[b.tier] || 9);
      if (diff !== 0) return diff;
      return b.createdAt.getTime() - a.createdAt.getTime();
    });
    return sorted[0];
  }

  async getCentralAdminDirectory(
    actor: AuthUserSummary,
    query: {
      category?: string;
      cityId?: string;
      city?: string;
      departmentCode?: string;
      designation?: string;
      accountStatus?: string;
      search?: string;
      page?: number;
      limit?: number;
    },
  ) {
    const scope = this.cityRouting.getAdminScope(actor, CityDepartmentCode.MEMBERS);
    const baseWhere: Prisma.MemberProfileWhereInput = {
      deletedAt: null,
      ...(scope.isGlobal ? {} : { assignedCityId: { in: scope.allowedCityIds } }),
    };

    const [allRows, cities] = await Promise.all([
      this.prisma.memberProfile.findMany({
        where: baseWhere,
        include: {
          user: {
            select: {
              id: true,
              email: true,
              isActive: true,
              createdAt: true,
              lastLoginAt: true,
              userRoles: { include: { role: { select: { code: true, name: true } } } },
              cityAssignments: {
                where: { isActive: true },
                include: { city: { select: { id: true, name: true, code: true } } },
              },
              websiteAdminProfiles: {
                include: {
                  city: { select: { id: true, name: true, code: true } },
                },
                orderBy: { createdAt: 'desc' },
              },
            },
          },
          addresses: { where: { isPrimary: true }, take: 1 },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.city.findMany({
        where: { isActive: true },
        orderBy: { name: 'asc' },
        select: { id: true, code: true, name: true },
      }),
    ]);

    const cityNameMap = new Map(cities.map((c) => [c.id, c.name]));

    const normalized = allRows.map((m) => {
      const primaryWa = this.pickPrimaryWebsiteAdmin(m.user.websiteAdminProfiles);
      const primaryCa = m.user.cityAssignments[0] || null;
      const roles = Array.from(new Set(m.user.userRoles.map((ur) => ur.role.code)));

      const resolvedRoleCode =
        primaryWa?.roleCode ||
        roles.find((r) => r !== RoleCode.MEMBER) ||
        RoleCode.MEMBER;

      const assignedCityId =
        primaryWa?.cityId ||
        primaryCa?.cityId ||
        m.assignedCityId ||
        m.cityId ||
        null;

      const assignedCityName =
        primaryWa?.city?.name ||
        primaryCa?.city?.name ||
        (assignedCityId ? cityNameMap.get(assignedCityId) || null : null) ||
        m.city ||
        m.addresses[0]?.city ||
        null;

      const departmentCode =
        primaryWa?.departmentCode || primaryCa?.departmentCode || 'GENERAL';

      const designation =
        primaryWa?.designationEn ||
        primaryCa?.roleTitle ||
        m.user.userRoles.find((ur) => ur.role.code !== RoleCode.MEMBER)?.role.name ||
        m.occupation ||
        'Community Member';

      const photoKey = m.profilePhotoKey || primaryWa?.photoKey || null;
      const permissionsCount = Array.isArray(primaryWa?.permissionsJson)
        ? (primaryWa.permissionsJson as string[]).length
        : 0;

      return {
        id: m.id,
        userId: m.userId,
        memberNumber: m.memberNumber,
        fullName: m.fullName,
        fatherName: m.middleName || null,
        email: m.user.email,
        mobileNumber: m.mobileNumber,
        _photoKey: photoKey,
        _fallbackPhotoUrl:
          primaryWa?.photoUrl && !primaryWa.photoUrl.includes('/storage/signed')
            ? primaryWa.photoUrl
            : null,
        photoUrl: null as string | null,
        city: m.city || m.addresses[0]?.city || null,
        state: m.addresses[0]?.state || null,
        assignedCityId,
        assignedCityName,
        departmentCode,
        designation,
        roleCode: resolvedRoleCode,
        roles,
        tier: primaryWa?.tier || null,
        websiteAdminId: primaryWa?.id || null,
        websiteAdminActive: primaryWa ? primaryWa.isActive : null,
        accountActive: m.user.isActive,
        verificationStatus: m.verificationStatus,
        joinedAt: m.createdAt,
        appointedAt: primaryWa?.appointedAt || null,
        permissionsCount,
      };
    });

    const stats = {
      totalMembers: normalized.length,
      activeMembers: normalized.filter((x) => x.accountActive).length,
      cityAdministrators: normalized.filter(
        (x) =>
          x.accountActive &&
          (x.tier === WebsiteAdminTier.CITY_ADMIN ||
            x.tier === WebsiteAdminTier.ASSISTANT_CITY_ADMIN ||
            x.roles.includes(RoleCode.CITY_ADMIN) ||
            x.roles.includes(RoleCode.ASSISTANT_CITY_ADMIN)),
      ).length,
      departmentManagers: normalized.filter(
        (x) =>
          x.accountActive &&
          (x.tier === WebsiteAdminTier.CITY_TEAM_MANAGER ||
            x.roles.includes(RoleCode.CITY_DEPARTMENT_MANAGER)),
      ).length,
      pendingApprovals: normalized.filter(
        (x) =>
          x.verificationStatus === VerificationStatus.PENDING ||
          x.verificationStatus === VerificationStatus.UNDER_REVIEW,
      ).length,
      inactiveMembers: normalized.filter((x) => !x.accountActive).length,
    };

    const designations = Array.from(
      new Set(normalized.map((x) => x.designation).filter(Boolean)),
    ).sort();

    let filtered = normalized;

    if (query.category && query.category !== 'ALL') {
      switch (query.category) {
        case 'SUPER_ADMIN':
          filtered = filtered.filter((x) => x.roles.includes(RoleCode.SUPER_ADMIN));
          break;
        case 'MAIN_WEBSITE_ADMIN':
          filtered = filtered.filter(
            (x) =>
              x.tier === WebsiteAdminTier.MAIN_WEBSITE_ADMIN ||
              x.roles.includes(RoleCode.MAIN_ADMIN),
          );
          break;
        case 'CITY_ADMIN':
          filtered = filtered.filter(
            (x) =>
              x.tier === WebsiteAdminTier.CITY_ADMIN ||
              x.tier === WebsiteAdminTier.ASSISTANT_CITY_ADMIN ||
              x.roles.includes(RoleCode.CITY_ADMIN) ||
              x.roles.includes(RoleCode.ASSISTANT_CITY_ADMIN),
          );
          break;
        case 'DEPARTMENT_MANAGER':
          filtered = filtered.filter(
            (x) =>
              x.tier === WebsiteAdminTier.CITY_TEAM_MANAGER ||
              x.roles.includes(RoleCode.CITY_DEPARTMENT_MANAGER),
          );
          break;
        case 'TEAM_MEMBER':
          filtered = filtered.filter(
            (x) =>
              x.roles.some((r) => r !== RoleCode.MEMBER) || Boolean(x.websiteAdminId),
          );
          break;
        case 'ACTIVE':
          filtered = filtered.filter((x) => x.accountActive);
          break;
        case 'INACTIVE':
          filtered = filtered.filter((x) => !x.accountActive);
          break;
      }
    }

    if (query.cityId) {
      filtered = filtered.filter((x) => x.assignedCityId === query.cityId);
    }
    if (query.city?.trim()) {
      const c = query.city.trim().toLowerCase();
      filtered = filtered.filter(
        (x) =>
          (x.assignedCityName || '').toLowerCase().includes(c) ||
          (x.city || '').toLowerCase().includes(c),
      );
    }
    if (query.departmentCode && query.departmentCode !== 'ALL') {
      filtered = filtered.filter((x) => x.departmentCode === query.departmentCode);
    }
    if (query.designation?.trim()) {
      const d = query.designation.trim().toLowerCase();
      filtered = filtered.filter((x) => x.designation.toLowerCase().includes(d));
    }
    if (query.accountStatus === 'ACTIVE') {
      filtered = filtered.filter((x) => x.accountActive);
    } else if (query.accountStatus === 'INACTIVE') {
      filtered = filtered.filter((x) => !x.accountActive);
    } else if (query.accountStatus === 'PENDING') {
      filtered = filtered.filter(
        (x) =>
          x.verificationStatus === VerificationStatus.PENDING ||
          x.verificationStatus === VerificationStatus.UNDER_REVIEW,
      );
    }

    if (query.search?.trim()) {
      const q = query.search.trim().toLowerCase();
      filtered = filtered.filter(
        (x) =>
          x.fullName.toLowerCase().includes(q) ||
          x.email.toLowerCase().includes(q) ||
          (x.mobileNumber || '').toLowerCase().includes(q) ||
          x.memberNumber.toLowerCase().includes(q) ||
          x.designation.toLowerCase().includes(q),
      );
    }

    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 24));
    const total = filtered.length;
    const pagedRaw = filtered.slice((page - 1) * limit, page * limit);
    const paged = await Promise.all(
      pagedRaw.map(async ({ _photoKey, _fallbackPhotoUrl, ...rest }) => {
        const photoUrl =
          _photoKey && (await this.storageService.objectExists(_photoKey))
            ? await this.storageService.getSignedDownloadUrl(_photoKey, 86400)
            : _fallbackPhotoUrl;
        return { ...rest, photoUrl };
      }),
    );

    return {
      stats,
      items: paged,
      meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
      cities,
      designations,
    };
  }

  async getCentralFullMemberProfile(actor: AuthUserSummary, idOrUserId: string) {
    const member = await this.prisma.memberProfile.findFirst({
      where: {
        deletedAt: null,
        OR: [{ id: idOrUserId }, { userId: idOrUserId }],
      },
      include: {
        user: {
          include: {
            userRoles: {
              include: {
                role: { include: { rolePermissions: { include: { permission: true } } } },
                department: true,
              },
            },
            cityAssignments: {
              where: { isActive: true },
              include: { city: { select: { id: true, code: true, name: true } } },
            },
            websiteAdminProfiles: {
              include: {
                city: { select: { id: true, code: true, name: true } },
                reportingTo: { select: { id: true, fullName: true, email: true } },
              },
              orderBy: { createdAt: 'desc' },
            },
          },
        },
        addresses: { orderBy: { isPrimary: 'desc' } },
        documents: { orderBy: { createdAt: 'desc' } },
        verifications: { orderBy: { createdAt: 'desc' }, take: 15 },
      },
    });

    if (!member) throw new NotFoundException('Member profile not found.');

    this.cityRouting.assertCityAccess(
      actor,
      member.assignedCityId,
      CityDepartmentCode.MEMBERS,
    );

    const primaryWa = this.pickPrimaryWebsiteAdmin(member.user.websiteAdminProfiles);
    const primaryCa = member.user.cityAssignments[0] || null;
    const primaryAddr = member.addresses[0] || null;
    const roles = Array.from(new Set(member.user.userRoles.map((ur) => ur.role.code as RoleCode)));
    const isSuperAdmin = roles.includes(RoleCode.SUPER_ADMIN);
    const isGlobalPlatformAdmin = roles.some((r) =>
      [RoleCode.SUPER_ADMIN, RoleCode.MAIN_ADMIN, RoleCode.CEO].includes(r),
    );

    const activeWaWithCustom = member.user.websiteAdminProfiles.filter(
      (w) => w.isActive && Array.isArray(w.permissionsJson),
    );
    const effectivePermissionCodes =
      !isGlobalPlatformAdmin && activeWaWithCustom.length > 0
        ? Array.from(
            new Set(
              activeWaWithCustom.flatMap((w) =>
                Array.isArray(w.permissionsJson) ? (w.permissionsJson as string[]) : [],
              ),
            ),
          )
        : Array.from(
            new Set(
              member.user.userRoles.flatMap((ur) =>
                ur.role.rolePermissions.map((rp) => rp.permission.code),
              ),
            ),
          );

    const assignedCityId =
      primaryWa?.cityId || primaryCa?.cityId || member.assignedCityId || member.cityId || null;
    const assignedCityName =
      primaryWa?.city?.name || primaryCa?.city?.name || member.city || primaryAddr?.city || null;
    const departmentCode =
      primaryWa?.departmentCode || primaryCa?.departmentCode || 'GENERAL';

    const pagePermissions = buildPagePermissionMatrix({
      isSuperAdmin,
      departmentCode,
      explicitMatrix: (primaryWa?.pagePermissionsJson as PagePermissionMatrix | null) || null,
      permissionCodes: effectivePermissionCodes,
    });

    const photoKey = member.profilePhotoKey || primaryWa?.photoKey || null;
    const photoUrl =
      photoKey && (await this.storageService.objectExists(photoKey))
        ? await this.storageService.getSignedDownloadUrl(photoKey, 86400)
        : primaryWa?.photoUrl && !primaryWa.photoUrl.includes('/storage/signed')
          ? primaryWa.photoUrl
          : null;

    // Real DB Administrative Activity Metrics scoped to this user
    const [
      jobsCreatedOrManaged,
      jobApplicationsReviewed,
      eventsCreatedOrAssigned,
      matrimonialModerated,
      memberVerificationsDone,
      announcementsPublished,
      supportRequestsHandled,
      recentActivities,
      waHistories,
      cities,
      allRoles,
      reportingCandidates,
    ] = await Promise.all([
      this.prisma.auditLog.count({
        where: { actorId: member.userId, entityType: { in: ['JobListing', 'EmployerProfile'] } },
      }),
      this.prisma.auditLog.count({
        where: { actorId: member.userId, entityType: 'JobApplication' },
      }),
      this.prisma.event.count({
        where: {
          deletedAt: null,
          OR: [
            { assignedAdminId: member.userId },
            ...(assignedCityId ? [{ assignedCityId }] : []),
          ],
        },
      }),
      this.prisma.matrimonialProfileAuditLog.count({
        where: { actorId: member.userId },
      }),
      this.prisma.memberVerification.count({
        where: { reviewerId: member.userId },
      }),
      this.prisma.announcement.count({
        where: { authorId: member.userId },
      }),
      this.prisma.cityRequestAssignment.count({
        where: {
          assignedAdminId: member.userId,
          status: { in: ['APPROVED', 'RESOLVED', 'VERIFIED', 'PUBLISHED', 'REJECTED'] },
        },
      }),
      this.prisma.auditLog.findMany({
        where: { actorId: member.userId },
        orderBy: { createdAt: 'desc' },
        take: 25,
      }),
      primaryWa
        ? this.prisma.websiteAdminHistory.findMany({
            where: { websiteAdminId: primaryWa.id },
            include: { actor: { select: { id: true, fullName: true, email: true } } },
            orderBy: { createdAt: 'desc' },
            take: 25,
          })
        : Promise.resolve([]),
      this.prisma.city.findMany({
        where: { isActive: true },
        orderBy: { name: 'asc' },
        select: { id: true, code: true, name: true },
      }),
      this.prisma.role.findMany({
        include: { rolePermissions: { include: { permission: true } } },
        orderBy: { code: 'asc' },
      }),
      this.prisma.user.findMany({
        where: {
          isActive: true,
          deletedAt: null,
          userRoles: {
            some: {
              role: {
                code: {
                  in: [
                    RoleCode.SUPER_ADMIN,
                    RoleCode.MAIN_ADMIN,
                    RoleCode.STATE_ADMIN,
                    RoleCode.CITY_ADMIN,
                  ],
                },
              },
            },
          },
        },
        select: { id: true, fullName: true, email: true },
        orderBy: { fullName: 'asc' },
      }),
    ]);

    const permissionChangeLogs = await this.prisma.auditLog.findMany({
      where: {
        OR: [
          { entityId: member.id },
          { entityId: member.userId },
          ...(primaryWa ? [{ entityId: primaryWa.id }] : []),
        ],
      },
      include: { actor: { select: { id: true, fullName: true, email: true } } },
      orderBy: { createdAt: 'desc' },
      take: 25,
    });

    return {
      personal: {
        id: member.id,
        userId: member.userId,
        memberNumber: member.memberNumber,
        photoUrl,
        fullName: member.fullName,
        fatherName: member.middleName || null,
        dateOfBirth: member.dateOfBirth,
        gender: member.gender,
        mobileNumber: member.mobileNumber,
        email: member.user.email,
        address: primaryAddr
          ? [
              primaryAddr.addressLine1,
              primaryAddr.addressLine2,
              primaryAddr.city,
              primaryAddr.district,
              primaryAddr.state,
              primaryAddr.postalCode,
            ]
              .filter(Boolean)
              .join(', ')
          : null,
        addressLine1: primaryAddr?.addressLine1 || null,
        city: member.city || primaryAddr?.city || null,
        state: primaryAddr?.state || 'Gujarat',
        nativeVillage: member.nativeVillage,
        occupation: member.occupation,
        education: member.education,
        verificationStatus: member.verificationStatus,
        accountActive: member.user.isActive,
        joinedAt: member.createdAt,
      },
      administrative: {
        websiteAdminId: primaryWa?.id || null,
        designation:
          primaryWa?.designationEn ||
          primaryCa?.roleTitle ||
          member.user.userRoles.find((ur) => ur.role.code !== RoleCode.MEMBER)?.role.name ||
          'Community Member',
        designationGu: primaryWa?.designationGu || primaryWa?.designationEn || '',
        designationHi: primaryWa?.designationHi || primaryWa?.designationEn || '',
        assignedCityId,
        assignedCityName: isGlobalPlatformAdmin ? 'All Cities (Platform-Wide)' : assignedCityName,
        departmentCode,
        roleCode:
          primaryWa?.roleCode ||
          roles.find((r) => r !== RoleCode.MEMBER) ||
          RoleCode.MEMBER,
        roles,
        tier: primaryWa?.tier || null,
        reportingAdmin: primaryWa?.reportingTo || null,
        reportingToUserId: primaryWa?.reportingToUserId || null,
        appointedAt: primaryWa?.appointedAt || null,
        joinedAt: member.createdAt,
        accountActive: member.user.isActive,
        responsibilities: primaryWa?.responsibilityEn || null,
        biography: primaryWa?.biography || member.bio || null,
      },
      activity: {
        jobsManaged: jobsCreatedOrManaged,
        jobApplicationsReviewed,
        eventsManaged: eventsCreatedOrAssigned,
        matrimonialModerated,
        memberVerifications: memberVerificationsDone,
        announcementsPublished,
        supportRequestsHandled,
        recentActivities,
      },
      permissions: {
        isSuperAdmin,
        pagePermissions,
        rawPermissionCodes: effectivePermissionCodes,
        permissionHistory: permissionChangeLogs,
        appointmentHistory: waHistories,
      },
      options: {
        cities,
        roles: allRoles,
        reportingCandidates,
      },
    };
  }

  async updateCentralMemberProfile(
    actor: AuthUserSummary,
    idOrUserId: string,
    body: {
      fullName?: string;
      fatherName?: string;
      mobileNumber?: string;
      gender?: Gender | string | null;
      dateOfBirth?: string | null;
      addressLine1?: string;
      city?: string;
      state?: string;
      occupation?: string;
      education?: string;
      verificationStatus?: VerificationStatus;
      accountActive?: boolean;
      designation?: string;
      assignedCityId?: string | null;
      departmentCode?: CityDepartmentCode | string;
      roleCode?: RoleCode | string;
      tier?: WebsiteAdminTier | string;
      reportingToUserId?: string | null;
      appointedAt?: string | null;
      responsibilities?: string;
      biography?: string;
      pagePermissionsJson?: PagePermissionMatrix;
      reason?: string;
    },
  ) {
    const member = await this.prisma.memberProfile.findFirst({
      where: {
        deletedAt: null,
        OR: [{ id: idOrUserId }, { userId: idOrUserId }],
      },
      include: {
        user: {
          include: {
            userRoles: { include: { role: true } },
            websiteAdminProfiles: { orderBy: { createdAt: 'desc' } },
          },
        },
        addresses: { where: { isPrimary: true }, take: 1 },
      },
    });
    if (!member) throw new NotFoundException('Member profile not found.');

    this.cityRouting.assertCityAccess(
      actor,
      member.assignedCityId,
      CityDepartmentCode.MEMBERS,
    );

    const isPrivilegedAdmin =
      actor.roles.includes(RoleCode.SUPER_ADMIN) ||
      actor.roles.includes(RoleCode.MAIN_ADMIN) ||
      actor.permissions.includes(PERMISSIONS.WEBSITE_ADMIN_MANAGE) ||
      actor.permissions.includes(PERMISSIONS.ROLES_MANAGE) ||
      actor.permissions.includes(PERMISSIONS.PLATFORM_MANAGE);

    const modifyingPrivileges =
      body.roleCode !== undefined ||
      body.tier !== undefined ||
      body.departmentCode !== undefined ||
      body.assignedCityId !== undefined ||
      body.reportingToUserId !== undefined ||
      body.accountActive !== undefined ||
      body.pagePermissionsJson !== undefined ||
      body.designation !== undefined ||
      body.appointedAt !== undefined;

    if (modifyingPrivileges && !isPrivilegedAdmin) {
      throw new ForbiddenException(
        'Only Super Admin or Main Website Admin can modify roles, city assignments, account activation, or access permissions.',
      );
    }

    // Security safeguard: never allow non-Super-Admin users to grant themselves extra permissions or elevate own role
    if (
      actor.id === member.userId &&
      !actor.roles.includes(RoleCode.SUPER_ADMIN) &&
      (body.pagePermissionsJson !== undefined || body.roleCode !== undefined)
    ) {
      throw new ForbiddenException('Users cannot grant themselves additional permissions or roles.');
    }

    const existingWa = this.pickPrimaryWebsiteAdmin(member.user.websiteAdminProfiles);
    const oldRoles = member.user.userRoles.map((ur) => ur.role.code);

    // Enforce strict Super Admin & Executive guards: prevent privilege escalation, self-removal, or removing last Super Admin
    const isActorSuper = actor.roles.includes(RoleCode.SUPER_ADMIN);
    if (
      (body.roleCode === RoleCode.SUPER_ADMIN || oldRoles.includes(RoleCode.SUPER_ADMIN)) &&
      (modifyingPrivileges || body.verificationStatus !== undefined) &&
      !isActorSuper
    ) {
      throw new ForbiddenException(
        'Only active Super Admins can promote, demote, deactivate, or modify Super Admin accounts.',
      );
    }

    if (
      (EXECUTIVE_MEMBER_ROLES.has(String(body.roleCode || '')) ||
        oldRoles.some((r) => EXECUTIVE_MEMBER_ROLES.has(r))) &&
      modifyingPrivileges &&
      !isActorSuper
    ) {
      throw new ForbiddenException(
        'Only active Super Admins can assign or modify platform executive roles.',
      );
    }

    if (
      body.verificationStatus !== undefined &&
      actor.id === member.userId &&
      !isActorSuper
    ) {
      throw new ForbiddenException('Administrators cannot self-verify their own membership.');
    }

    if (
      actor.id === member.userId &&
      (body.accountActive === false ||
        (body.roleCode !== undefined &&
          oldRoles.includes(RoleCode.SUPER_ADMIN) &&
          body.roleCode !== RoleCode.SUPER_ADMIN))
    ) {
      throw new ForbiddenException(
        'You cannot deactivate your own account or remove your own Super Admin role.',
      );
    }

    if (
      oldRoles.includes(RoleCode.SUPER_ADMIN) &&
      member.user.isActive &&
      (body.accountActive === false ||
        (body.roleCode !== undefined && body.roleCode !== RoleCode.SUPER_ADMIN))
    ) {
      const activeSuperCount = await this.prisma.user.count({
        where: {
          isActive: true,
          deletedAt: null,
          userRoles: { some: { role: { code: RoleCode.SUPER_ADMIN } } },
        },
      });
      if (activeSuperCount <= 1) {
        throw new BadRequestException('Cannot remove or deactivate the last active Super Admin.');
      }
    }

    const resolvedCity =
      body.assignedCityId
        ? await this.prisma.city.findUnique({ where: { id: body.assignedCityId } })
        : null;

    await this.prisma.$transaction(async (tx) => {
      // 1. Update User personal / account status
      await tx.user.update({
        where: { id: member.userId },
        data: {
          ...(body.fullName?.trim() ? { fullName: body.fullName.trim() } : {}),
          ...(body.mobileNumber !== undefined ? { mobileNumber: body.mobileNumber?.trim() || null } : {}),
          ...(body.accountActive !== undefined
            ? {
                isActive: body.accountActive,
                deactivatedAt: body.accountActive ? null : new Date(),
              }
            : {}),
        },
      });

      // 2. Update MemberProfile
      await tx.memberProfile.update({
        where: { id: member.id },
        data: {
          ...(body.fullName?.trim() ? { fullName: body.fullName.trim() } : {}),
          ...(body.fatherName !== undefined ? { middleName: body.fatherName?.trim() || null } : {}),
          ...(body.mobileNumber !== undefined ? { mobileNumber: body.mobileNumber?.trim() || null } : {}),
          ...(body.gender !== undefined ? { gender: (body.gender || null) as Gender | null } : {}),
          ...(body.dateOfBirth !== undefined
            ? { dateOfBirth: body.dateOfBirth ? new Date(body.dateOfBirth) : null }
            : {}),
          ...(body.occupation !== undefined ? { occupation: body.occupation?.trim() || null } : {}),
          ...(body.education !== undefined ? { education: body.education?.trim() || null } : {}),
          ...(body.biography !== undefined ? { bio: body.biography?.trim() || null } : {}),
          ...(body.city !== undefined || resolvedCity
            ? { city: resolvedCity?.name || body.city?.trim() || member.city }
            : {}),
          ...(resolvedCity
            ? { cityId: resolvedCity.id, assignedCityId: resolvedCity.id }
            : body.assignedCityId === null
              ? { assignedCityId: null }
              : {}),
          ...(body.verificationStatus !== undefined
            ? {
                verificationStatus: body.verificationStatus,
                verifiedAt:
                  body.verificationStatus === VerificationStatus.VERIFIED
                    ? new Date()
                    : member.verifiedAt,
                verifiedById:
                  body.verificationStatus === VerificationStatus.VERIFIED
                    ? actor.id
                    : member.verifiedById,
              }
            : {}),
        },
      });

      // 3. Upsert primary address if address/city/state passed
      if (
        body.addressLine1 !== undefined ||
        body.city !== undefined ||
        body.state !== undefined ||
        resolvedCity
      ) {
        const primaryAddr = member.addresses[0];
        const nextCityName = resolvedCity?.name || body.city?.trim() || primaryAddr?.city || null;
        if (primaryAddr) {
          await tx.memberAddress.update({
            where: { id: primaryAddr.id },
            data: {
              ...(body.addressLine1 !== undefined
                ? { addressLine1: body.addressLine1?.trim() || null }
                : {}),
              ...(nextCityName ? { city: nextCityName } : {}),
              ...(body.state !== undefined ? { state: body.state?.trim() || null } : {}),
            },
          });
        } else if (body.addressLine1 || nextCityName || body.state) {
          await tx.memberAddress.create({
            data: {
              memberId: member.id,
              addressLine1: body.addressLine1?.trim() || null,
              city: nextCityName,
              state: body.state?.trim() || 'Gujarat',
              isPrimary: true,
            },
          });
        }
      }

      // 4. Sync WebsiteAdmin, UserRole, CityAdminAssignment & Derived Backend Permissions
      if (modifyingPrivileges && isPrivilegedAdmin) {
        const targetRoleCode = (body.roleCode as RoleCode) || existingWa?.roleCode || RoleCode.MEMBER;
        const targetDeptCode = ((body.departmentCode || existingWa?.departmentCode || 'ALL') === 'GENERAL'
          ? 'ALL'
          : (body.departmentCode || existingWa?.departmentCode || 'ALL')) as CityDepartmentCode;

        const derivedTier: WebsiteAdminTier =
          (body.tier as WebsiteAdminTier) ||
          existingWa?.tier ||
          (targetRoleCode === RoleCode.SUPER_ADMIN || targetRoleCode === RoleCode.MAIN_ADMIN
            ? WebsiteAdminTier.MAIN_WEBSITE_ADMIN
            : targetRoleCode === RoleCode.CITY_ADMIN
              ? WebsiteAdminTier.CITY_ADMIN
              : targetRoleCode === RoleCode.ASSISTANT_CITY_ADMIN
                ? WebsiteAdminTier.ASSISTANT_CITY_ADMIN
                : WebsiteAdminTier.CITY_TEAM_MANAGER);

        const nextCityId =
          body.assignedCityId !== undefined
            ? body.assignedCityId
            : existingWa?.cityId ?? member.assignedCityId ?? null;

        let derivedPermCodes: PermissionCode[] | undefined;
        if (body.pagePermissionsJson) {
          derivedPermCodes = deriveBackendPermissionsFromMatrix(body.pagePermissionsJson, true);
        } else if (Array.isArray(existingWa?.permissionsJson)) {
          derivedPermCodes = existingWa.permissionsJson as PermissionCode[];
        }

        const nextAccountActive = body.accountActive ?? member.user.isActive;
        const shouldHaveAdminProfile =
          Boolean(existingWa) ||
          targetRoleCode !== RoleCode.MEMBER ||
          (derivedPermCodes && derivedPermCodes.length > 1) ||
          Boolean(body.pagePermissionsJson);

        if (shouldHaveAdminProfile) {
          const designationEn = (
            body.designation ||
            existingWa?.designationEn ||
            'Community Administrator'
          ).trim();

          const waPayload = {
            cityId: derivedTier === WebsiteAdminTier.MAIN_WEBSITE_ADMIN ? null : nextCityId,
            tier: derivedTier,
            roleCode: targetRoleCode,
            departmentCode: targetDeptCode,
            fullName: (body.fullName || member.fullName).trim(),
            designationEn,
            designationGu: existingWa?.designationGu || designationEn,
            designationHi: existingWa?.designationHi || designationEn,
            responsibilityEn:
              body.responsibilities !== undefined
                ? body.responsibilities?.trim() || null
                : existingWa?.responsibilityEn || null,
            biography:
              body.biography !== undefined
                ? body.biography?.trim() || null
                : existingWa?.biography || null,
            permissionsJson: derivedPermCodes ?? existingWa?.permissionsJson ?? undefined,
            pagePermissionsJson:
              body.pagePermissionsJson !== undefined
                ? (body.pagePermissionsJson as unknown as Prisma.InputJsonValue)
                : existingWa?.pagePermissionsJson ?? undefined,
            reportingToUserId:
              body.reportingToUserId !== undefined
                ? body.reportingToUserId || null
                : existingWa?.reportingToUserId ?? null,
            appointedAt:
              body.appointedAt !== undefined
                ? body.appointedAt
                  ? new Date(body.appointedAt)
                  : new Date()
                : existingWa?.appointedAt ?? new Date(),
            isActive: nextAccountActive && targetRoleCode !== RoleCode.MEMBER,
            deactivatedAt:
              nextAccountActive && targetRoleCode !== RoleCode.MEMBER ? null : new Date(),
          };

          const savedWa = existingWa
            ? await tx.websiteAdmin.update({
                where: { id: existingWa.id },
                data: waPayload,
              })
            : await tx.websiteAdmin.create({
                data: {
                  ...waPayload,
                  userId: member.userId,
                  photoKey: member.profilePhotoKey,
                  appointedById: actor.id,
                },
              });

          // Record appointment / permission history
          await tx.websiteAdminHistory.create({
            data: {
              websiteAdminId: savedWa.id,
              action: body.pagePermissionsJson ? 'PERMISSIONS_UPDATED' : 'PROFILE_UPDATED',
              previousCityId: existingWa?.cityId || null,
              newCityId: savedWa.cityId,
              previousRoleCode: existingWa?.roleCode || oldRoles.find((r) => r !== RoleCode.MEMBER) || RoleCode.MEMBER,
              newRoleCode: targetRoleCode,
              previousPermissionsJson: existingWa?.permissionsJson ?? Prisma.JsonNull,
              newPermissionsJson: savedWa.permissionsJson ?? Prisma.JsonNull,
              reason:
                body.reason?.trim() ||
                'Updated via Centralized Members & Team Management',
              actorId: actor.id,
            },
          });

          // Sync UserRole: validate target role BEFORE removing existing non-MEMBER roles
          if (body.roleCode) {
            const newRoleRec = await tx.role.findUnique({ where: { code: targetRoleCode } });
            if (!newRoleRec) {
              throw new BadRequestException(`Unknown role code: ${targetRoleCode}`);
            }
            const memberRole = await tx.role.findUnique({ where: { code: RoleCode.MEMBER } });
            await tx.userRole.deleteMany({
              where: {
                userId: member.userId,
                ...(memberRole ? { roleId: { not: memberRole.id } } : {}),
              },
            });
            if (targetRoleCode !== RoleCode.MEMBER) {
              await tx.userRole.create({
                data: { userId: member.userId, roleId: newRoleRec.id, assignedBy: actor.id },
              });
            }
          }

          // Sync CityAdminAssignment when assigned to a city
          if (savedWa.cityId) {
            await tx.cityAdminAssignment.updateMany({
              where: { userId: member.userId },
              data: { isActive: false },
            });
            if (savedWa.isActive) {
              await tx.cityAdminAssignment.upsert({
                where: {
                  cityId_userId_departmentCode: {
                    cityId: savedWa.cityId,
                    userId: member.userId,
                    departmentCode: targetDeptCode,
                  },
                },
                update: {
                  roleTitle: designationEn,
                  permissionsJson: derivedPermCodes ?? undefined,
                  isActive: true,
                  assignedById: actor.id,
                },
                create: {
                  cityId: savedWa.cityId,
                  userId: member.userId,
                  departmentCode: targetDeptCode,
                  roleTitle: designationEn,
                  permissionsJson: derivedPermCodes ?? undefined,
                  isActive: true,
                  assignedById: actor.id,
                },
              });
            }
          } else {
            await tx.cityAdminAssignment.updateMany({
              where: { userId: member.userId },
              data: { isActive: false },
            });
          }
        }
      }
    });

    await this.auditService.log({
      actorId: actor.id,
      action: body.pagePermissionsJson
        ? 'MEMBER_PERMISSIONS_UPDATED'
        : body.accountActive !== undefined
          ? body.accountActive
            ? 'MEMBER_ACCOUNT_ACTIVATED'
            : 'MEMBER_ACCOUNT_DEACTIVATED'
          : 'MEMBER_PROFILE_UPDATED',
      entityType: 'MemberProfile',
      entityId: member.id,
      metadata: {
        targetUserId: member.userId,
        previousRoles: oldRoles,
        updatedRole: body.roleCode,
        assignedCityId: body.assignedCityId,
        departmentCode: body.departmentCode,
        accountActive: body.accountActive,
        reason: body.reason,
      },
    });

    return this.getCentralFullMemberProfile(actor, member.id);
  }

  async uploadCentralMemberPhoto(
    actor: AuthUserSummary,
    idOrUserId: string,
    file: { buffer: Buffer; mimetype: string; originalname: string; size: number },
  ) {
    const member = await this.prisma.memberProfile.findFirst({
      where: {
        deletedAt: null,
        OR: [{ id: idOrUserId }, { userId: idOrUserId }],
      },
    });
    if (!member) throw new NotFoundException('Member profile not found.');

    this.cityRouting.assertCityAccess(
      actor,
      member.assignedCityId,
      CityDepartmentCode.MEMBERS,
    );

    this.storageService.validateUpload(file);
    this.storageService.inspectAndValidateImage(file.buffer, file.mimetype, {
      minWidth: 64,
      minHeight: 64,
    });

    const uploaded = await this.storageService.uploadPrivate(
      `members/${member.id}/photo`,
      file,
    );
    const signedUrl = await this.storageService.getSignedDownloadUrl(uploaded.storageKey, 86400);

    await this.prisma.$transaction(async (tx) => {
      await tx.memberProfile.update({
        where: { id: member.id },
        data: { profilePhotoKey: uploaded.storageKey },
      });
      await tx.websiteAdmin.updateMany({
        where: { userId: member.userId },
        data: { photoKey: uploaded.storageKey, photoUrl: signedUrl },
      });
    });

    if (member.profilePhotoKey && member.profilePhotoKey !== uploaded.storageKey) {
      await this.storageService.deleteObject(member.profilePhotoKey);
    }

    await this.auditService.log({
      actorId: actor.id,
      action: 'MEMBER_PHOTO_UPDATED',
      entityType: 'MemberProfile',
      entityId: member.id,
      metadata: { targetUserId: member.userId, storageKey: uploaded.storageKey },
    });

    return { storageKey: uploaded.storageKey, photoUrl: signedUrl };
  }
}
