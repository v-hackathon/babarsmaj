import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  BloodGroup,
  BloodRequestStatus,
  CityDepartmentCode,
  Prisma,
  VerificationStatus,
  WelfareCategory,
  WelfareStatus,
} from '@prisma/client';
import * as crypto from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.module';
import { StorageService } from '../storage/storage.module';
import { NotificationService } from '../notifications/notifications.service';
import { CityRoutingService } from '../cities/cities.service';
import {
  AuthUserSummary,
  WelfareStatus as SharedWelfareStatus,
  WELFARE_ALLOWED_TRANSITIONS,
} from '@babar/shared-types';
import {
  bloodDonorRegisterSchema,
  bloodEmergencyRequestSchema,
  welfareApplicationSchema,
} from '@babar/validation';

@Injectable()
export class WelfareService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly storageService: StorageService,
    private readonly notifications: NotificationService,
    private readonly cityRouting: CityRoutingService,
  ) {}

  async submitAssistanceRequest(userId: string, body: unknown) {
    const parsed = welfareApplicationSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: 'Validation failed',
        errors: parsed.error.flatten().fieldErrors,
      });
    }
    const input = parsed.data;
    const member = await this.prisma.memberProfile.findUniqueOrThrow({
      where: { userId },
      include: { addresses: { where: { isPrimary: true }, take: 1 } },
    });
    const welfareDept = await this.prisma.department.findUnique({ where: { code: 'WELFARE' } });
    const appNumber = `BCW-${new Date().getFullYear()}-${crypto.randomInt(10000, 99999)}`;

    const req = await this.prisma.assistanceRequest.create({
      data: {
        applicationNumber: appNumber,
        memberId: member.id,
        departmentId: welfareDept?.id ?? null,
        category: input.category as WelfareCategory,
        title: input.title,
        description: input.description,
        requestedAmount:
          input.requestedAmount !== undefined
            ? new Prisma.Decimal(input.requestedAmount)
            : null,
        urgencyLevel: input.urgencyLevel as never,
        beneficiaryRelation: input.beneficiaryRelation,
        consentAt: new Date(),
        status: input.submitImmediately ? WelfareStatus.SUBMITTED : WelfareStatus.DRAFT,
      },
    });

    const bodyCity =
      typeof body === 'object' && body !== null && 'cityName' in body
        ? String((body as { cityName?: string }).cityName || '').trim()
        : '';
    const route = await this.cityRouting.registerRequest({
      entityType: 'AssistanceRequest',
      entityId: req.id,
      memberId: member.id,
      cityName: bodyCity || member.city || member.addresses[0]?.city || null,
      departmentCode: CityDepartmentCode.WELFARE,
      status: req.status,
      title: `Welfare Request ${appNumber}: ${input.title}`,
      linkUrl: '/admin/welfare',
    });

    const updated = await this.prisma.assistanceRequest.update({
      where: { id: req.id },
      data: {
        cityName: route.originalCityName,
        cityId: route.cityId,
        assignedCityId: route.assignedCityId,
        isFallbackAssigned: route.isFallbackAssigned,
      },
    });

    await this.auditService.log({
      actorId: userId,
      action: 'WELFARE_REQUEST_CREATED',
      entityType: 'AssistanceRequest',
      entityId: req.id,
    });
    return updated;
  }

  async uploadAssistanceDocument(
    userId: string,
    requestId: string,
    file: { buffer: Buffer; mimetype: string; originalname: string; size: number },
  ) {
    if (!file) {
      throw new BadRequestException('Please select a document to upload.');
    }
    const allowedMimes = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!allowedMimes.includes(file.mimetype)) {
      throw new BadRequestException('Only PDF, JPEG, PNG, and WebP documents are allowed.');
    }
    this.storageService.validateUpload(file);
    if (file.mimetype === 'application/pdf') {
      if (!file.buffer || file.buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
        throw new BadRequestException('Invalid PDF file signature.');
      }
    } else {
      this.storageService.inspectAndValidateImage(file.buffer, file.mimetype, {
        minWidth: 32,
        minHeight: 32,
      });
    }
    const member = await this.prisma.memberProfile.findUniqueOrThrow({ where: { userId } });
    const req = await this.prisma.assistanceRequest.findUnique({ where: { id: requestId } });
    if (!req || req.memberId !== member.id) {
      throw new ForbiddenException('You can only upload documents to your own welfare request.');
    }
    const uploaded = await this.storageService.uploadPrivate(`welfare/${requestId}`, file);
    return this.prisma.assistanceDocument.create({
      data: {
        requestId,
        fileName: uploaded.fileName,
        mimeType: uploaded.mimeType,
        storageKey: uploaded.storageKey,
      },
    });
  }

  async myAssistanceRequests(userId: string) {
    const member = await this.prisma.memberProfile.findUniqueOrThrow({ where: { userId } });
    return this.prisma.assistanceRequest.findMany({
      where: { memberId: member.id, deletedAt: null },
      include: { reviews: { orderBy: { createdAt: 'desc' } }, disbursements: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async listAssistanceAdmin(
    actor?: AuthUserSummary,
    status?: WelfareStatus,
    category?: WelfareCategory,
    cityId?: string,
  ) {
    const scope = actor
      ? this.cityRouting.getAdminScope(actor, CityDepartmentCode.WELFARE)
      : { isGlobal: true, allowedCityIds: [] };

    const where: Prisma.AssistanceRequestWhereInput = {
      deletedAt: null,
      ...(status ? { status } : {}),
      ...(category ? { category } : {}),
    };
    if (!scope.isGlobal) {
      where.assignedCityId = { in: scope.allowedCityIds };
    }
    if (cityId) {
      if (!scope.isGlobal && !scope.allowedCityIds.includes(cityId)) {
        return [];
      }
      where.assignedCityId = cityId;
    }

    const rows = await this.prisma.assistanceRequest.findMany({
      where,
      include: {
        member: { select: { id: true, fullName: true, memberNumber: true, nativeVillage: true, city: true } },
        documents: true,
        reviews: { orderBy: { createdAt: 'desc' } },
        disbursements: true,
      },
      orderBy: { createdAt: 'desc' },
    });
    const cities = await this.prisma.city.findMany({ select: { id: true, name: true, code: true } });
    const cityMap = new Map(cities.map((c) => [c.id, c]));
    return rows.map((r) => ({
      ...r,
      assignedCity: r.assignedCityId ? cityMap.get(r.assignedCityId) ?? null : null,
    }));
  }

  async transitionAssistanceStatus(
    actor: AuthUserSummary,
    requestId: string,
    body: { toStatus: WelfareStatus; notes?: string; approvedAmount?: number },
  ) {
    const existing = await this.prisma.assistanceRequest.findUnique({
      where: { id: requestId },
      include: { member: { select: { userId: true } } },
    });
    if (!existing) throw new NotFoundException('Assistance request not found.');
    this.cityRouting.assertCityAccess(actor, existing.assignedCityId, CityDepartmentCode.WELFARE);

    const current = existing.status as unknown as SharedWelfareStatus;
    const next = body.toStatus as unknown as SharedWelfareStatus;
    const allowed = WELFARE_ALLOWED_TRANSITIONS[current] || [];
    if (!allowed.includes(next)) {
      throw new BadRequestException(
        `Invalid status transition from ${existing.status} to ${body.toStatus}`,
      );
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const req = await tx.assistanceRequest.update({
        where: { id: requestId },
        data: {
          status: body.toStatus,
          approvedAmount:
            body.approvedAmount !== undefined
              ? new Prisma.Decimal(body.approvedAmount)
              : existing.approvedAmount,
        },
      });
      await tx.assistanceReview.create({
        data: {
          requestId,
          reviewerId: actor.id,
          fromStatus: existing.status,
          toStatus: body.toStatus,
          notes: body.notes,
        },
      });
      await tx.approvalHistory.create({
        data: {
          entityType: 'AssistanceRequest',
          entityId: requestId,
          actorId: actor.id,
          fromState: existing.status,
          toState: body.toStatus,
          comment: body.notes,
        },
      });
      return req;
    });

    await this.cityRouting.syncRequestStatus({
      entityType: 'AssistanceRequest',
      entityId: requestId,
      status: body.toStatus,
      actorId: actor.id,
      reason: body.notes,
    });

    await this.notifications.notifyUser({
      userId: existing.member.userId,
      type: 'WELFARE_UPDATE',
      title: `Welfare Request ${body.toStatus}`,
      body:
        body.notes ||
        `Your welfare application ${existing.applicationNumber} status is now ${body.toStatus}.`,
      linkUrl: '/welfare',
      sendEmail: true,
    });

    return updated;
  }

  async recordDisbursement(
    actor: AuthUserSummary,
    requestId: string,
    body: { amount: number; referenceCode: string; notes?: string },
  ) {
    const amount = Number(body?.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new BadRequestException('Disbursement amount must be greater than zero.');
    }
    if (!body?.referenceCode?.trim()) {
      throw new BadRequestException('Disbursement reference code is required.');
    }

    const existing = await this.prisma.assistanceRequest.findUnique({
      where: { id: requestId },
      include: { disbursements: { select: { amount: true } } },
    });
    if (!existing) throw new NotFoundException('Assistance request not found.');
    this.cityRouting.assertCityAccess(actor, existing.assignedCityId, CityDepartmentCode.WELFARE);
    if (
      existing.status !== WelfareStatus.APPROVED &&
      existing.status !== WelfareStatus.ASSISTANCE_IN_PROGRESS
    ) {
      throw new BadRequestException('Disbursement is only allowed for approved requests.');
    }
    if (existing.approvedAmount !== null && existing.approvedAmount !== undefined) {
      const alreadyDisbursed = existing.disbursements.reduce(
        (sum, d) => sum + Number(d.amount),
        0,
      );
      if (alreadyDisbursed + amount > Number(existing.approvedAmount) + 0.01) {
        throw new BadRequestException('Total disbursements cannot exceed the approved amount.');
      }
    }

    return this.prisma.assistanceDisbursement.create({
      data: {
        requestId,
        amount: new Prisma.Decimal(amount),
        referenceCode: body.referenceCode.trim().slice(0, 120),
        recordedById: actor.id,
        notes: body.notes?.trim() || undefined,
      },
    });
  }

  // Volunteers
  async registerVolunteer(
    userId: string,
    body: { skills: string; availability: string; preferredCity: string },
  ) {
    if (!body?.skills?.trim() || !body?.availability?.trim() || !body?.preferredCity?.trim()) {
      throw new BadRequestException('Skills, availability, and preferred city are required.');
    }
    const safeData = {
      skills: body.skills.trim().slice(0, 500),
      availability: body.availability.trim().slice(0, 200),
      preferredCity: body.preferredCity.trim().slice(0, 100),
    };
    const member = await this.prisma.memberProfile.findUniqueOrThrow({ where: { userId } });
    return this.prisma.volunteer.upsert({
      where: { memberId: member.id },
      update: safeData,
      create: { memberId: member.id, ...safeData },
    });
  }

  async logVolunteerActivity(
    userId: string,
    body: { title: string; hoursLogged: number; activityDate: string; notes?: string },
  ) {
    const member = await this.prisma.memberProfile.findUniqueOrThrow({ where: { userId } });
    const volunteer = await this.prisma.volunteer.findUnique({ where: { memberId: member.id } });
    if (!volunteer) throw new BadRequestException('Please register as a volunteer first.');
    return this.prisma.volunteerActivity.create({
      data: {
        volunteerId: volunteer.id,
        title: body.title,
        hoursLogged: new Prisma.Decimal(body.hoursLogged),
        activityDate: new Date(body.activityDate),
        notes: body.notes,
      },
    });
  }

  async listVolunteersAdmin(actor?: AuthUserSummary) {
    const scope = actor
      ? this.cityRouting.getAdminScope(actor, CityDepartmentCode.WELFARE)
      : { isGlobal: true, allowedCityIds: [] };
    return this.prisma.volunteer.findMany({
      where: scope.isGlobal
        ? {}
        : { member: { assignedCityId: { in: scope.allowedCityIds } } },
      include: {
        member: { select: { id: true, fullName: true, memberNumber: true, city: true } },
        activities: { orderBy: { activityDate: 'desc' }, take: 5 },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  // Blood Donor Network (NEVER publish phone numbers publicly!)
  async registerBloodDonor(userId: string, body: unknown) {
    const parsed = bloodDonorRegisterSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: 'Validation failed',
        errors: parsed.error.flatten().fieldErrors,
      });
    }
    const input = parsed.data;
    const member = await this.prisma.memberProfile.findUniqueOrThrow({ where: { userId } });

    return this.prisma.bloodDonorProfile.upsert({
      where: { memberId: member.id },
      update: {
        bloodGroup: input.bloodGroup as BloodGroup,
        city: input.city,
        district: input.district,
        serviceArea: input.serviceArea,
        isAvailable: input.isAvailable,
        contactConsent: input.contactConsent,
      },
      create: {
        memberId: member.id,
        bloodGroup: input.bloodGroup as BloodGroup,
        city: input.city,
        district: input.district,
        serviceArea: input.serviceArea,
        isAvailable: input.isAvailable,
        contactConsent: input.contactConsent,
        verifiedStatus: VerificationStatus.PENDING,
      },
    });
  }

  async searchBloodDonorsPublicSummary(query: { bloodGroup?: BloodGroup; city?: string }) {
    // Public summary returns ONLY aggregate counts by blood group and city — zero personal identities or phones!
    const grouped = await this.prisma.bloodDonorProfile.groupBy({
      by: ['bloodGroup', 'city'],
      where: {
        isAvailable: true,
        contactConsent: true,
        ...(query.bloodGroup ? { bloodGroup: query.bloodGroup } : {}),
        ...(query.city ? { city: { contains: query.city, mode: 'insensitive' } } : {}),
      },
      _count: { _all: true },
    });
    return grouped.map((g) => ({
      bloodGroup: g.bloodGroup,
      city: g.city,
      availableDonorCount: g._count._all,
    }));
  }

  async searchBloodDonorsAuthorized(
    actor: AuthUserSummary,
    query: { bloodGroup?: BloodGroup; city?: string },
  ) {
    if (
      actor.verificationStatus !== VerificationStatus.VERIFIED &&
      !actor.permissions.includes('blood_donors:manage') &&
      !actor.roles.includes('SUPER_ADMIN' as never)
    ) {
      throw new ForbiddenException('Only verified members can search consenting donors.');
    }

    const donors = await this.prisma.bloodDonorProfile.findMany({
      where: {
        isAvailable: true,
        contactConsent: true,
        ...(query.bloodGroup ? { bloodGroup: query.bloodGroup } : {}),
        ...(query.city ? { city: { contains: query.city, mode: 'insensitive' } } : {}),
      },
      include: {
        member: { select: { memberNumber: true, fullName: true } },
      },
      take: 50,
    });

    // Phone number is NEVER exposed directly here — requester sends a consent-based contact request!
    return donors.map((d) => ({
      id: d.id,
      donorCode: d.member.memberNumber,
      displayName: d.member.fullName.split(' ')[0],
      bloodGroup: d.bloodGroup,
      city: d.city,
      district: d.district,
      serviceArea: d.serviceArea,
      verifiedStatus: d.verifiedStatus,
      lastDonatedAt: d.lastDonatedAt,
    }));
  }

  async submitEmergencyBloodRequest(userId: string, body: unknown) {
    const parsed = bloodEmergencyRequestSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: 'Validation failed',
        errors: parsed.error.flatten().fieldErrors,
      });
    }
    const input = parsed.data;
    const member = await this.prisma.memberProfile.findUniqueOrThrow({ where: { userId } });
    const requestCode = `BCBL-${crypto.randomInt(10000, 99999)}`;

    const req = await this.prisma.bloodEmergencyRequest.create({
      data: {
        requestCode,
        requesterMemberId: member.id,
        patientName: input.patientName,
        bloodGroup: input.bloodGroup as BloodGroup,
        unitsNeeded: input.unitsNeeded,
        hospitalName: input.hospitalName,
        city: input.city,
        district: input.district,
        urgencyNote: input.urgencyNote,
        requesterContactPhone: input.requesterContactPhone,
        status: BloodRequestStatus.OPEN,
      },
    });

    // Notify matching consenting donors via in-app notification without exposing their phone numbers
    const matchingDonors = await this.prisma.bloodDonorProfile.findMany({
      where: {
        bloodGroup: input.bloodGroup as BloodGroup,
        city: { contains: input.city, mode: 'insensitive' },
        isAvailable: true,
        contactConsent: true,
      },
      include: { member: { select: { userId: true } } },
      take: 25,
    });

    for (const d of matchingDonors) {
      await this.prisma.bloodContactRequest.create({
        data: { emergencyRequestId: req.id, donorProfileId: d.id },
      });
      await this.notifications.notifyUser({
        userId: d.member.userId,
        type: 'BLOOD_EMERGENCY',
        title: `Urgent Blood Needed (${input.bloodGroup}) in ${input.city}`,
        body: `${input.unitsNeeded} unit(s) needed at ${input.hospitalName}. Open Blood Donor portal to respond if available.`,
        linkUrl: '/blood-donors',
      });
    }

    return { request: req, notifiedDonors: matchingDonors.length };
  }

  async myBloodRequestsAndAlerts(userId: string) {
    const member = await this.prisma.memberProfile.findUniqueOrThrow({ where: { userId } });
    const [donorProfile, myEmergencyRequests] = await Promise.all([
      this.prisma.bloodDonorProfile.findUnique({
        where: { memberId: member.id },
        include: {
          contactRequests: {
            include: { emergencyRequest: true },
            orderBy: { createdAt: 'desc' },
          },
        },
      }),
      this.prisma.bloodEmergencyRequest.findMany({
        where: { requesterMemberId: member.id },
        include: { contactRequests: true },
        orderBy: { createdAt: 'desc' },
      }),
    ]);
    return { donorProfile, myEmergencyRequests };
  }

  async verifyBloodDonor(
    actor: AuthUserSummary,
    donorId: string,
    verifiedStatus: VerificationStatus,
  ) {
    const donor = await this.prisma.bloodDonorProfile.findUnique({
      where: { id: donorId },
      include: { member: { select: { assignedCityId: true } } },
    });
    if (!donor) throw new NotFoundException('Blood donor record not found.');
    this.cityRouting.assertCityAccess(
      actor,
      donor.member.assignedCityId,
      CityDepartmentCode.WELFARE,
    );
    return this.prisma.bloodDonorProfile.update({
      where: { id: donorId },
      data: { verifiedStatus },
    });
  }

  async listBloodDonorsAdmin(actor?: AuthUserSummary, verifiedStatus?: VerificationStatus) {
    const scope = actor
      ? this.cityRouting.getAdminScope(actor, CityDepartmentCode.WELFARE)
      : { isGlobal: true, allowedCityIds: [] };
    return this.prisma.bloodDonorProfile.findMany({
      where: {
        ...(verifiedStatus ? { verifiedStatus } : {}),
        ...(scope.isGlobal ? {} : { member: { assignedCityId: { in: scope.allowedCityIds } } }),
      },
      include: {
        member: {
          select: {
            id: true,
            fullName: true,
            memberNumber: true,
            mobileNumber: true,
            city: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }
}
