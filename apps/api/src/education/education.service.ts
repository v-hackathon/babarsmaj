import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CityDepartmentCode,
  Prisma,
  ScholarshipStatus,
} from '@prisma/client';
import * as crypto from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.module';
import { StorageService } from '../storage/storage.module';
import { NotificationService } from '../notifications/notifications.service';
import { CityRoutingService } from '../cities/cities.service';
import { AuthUserSummary, PERMISSIONS, RoleCode } from '@babar/shared-types';

@Injectable()
export class EducationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly storageService: StorageService,
    private readonly notifications: NotificationService,
    private readonly cityRouting: CityRoutingService,
  ) {}

  async upsertStudentProfile(
    userId: string,
    body: {
      institutionName: string;
      currentCourse: string;
      stream?: string;
      academicYear: string;
      isMinor?: boolean;
      guardianName?: string;
      guardianContact?: string;
      guardianConsent?: boolean;
      achievementsSummary?: string;
    },
  ) {
    if (body.isMinor && (!body.guardianName || !body.guardianConsent)) {
      throw new BadRequestException(
        'Guardian name and explicit guardian consent are required for minor students.',
      );
    }
    const member = await this.prisma.memberProfile.findUniqueOrThrow({ where: { userId } });

    return this.prisma.student.upsert({
      where: { memberId: member.id },
      update: {
        institutionName: body.institutionName,
        currentCourse: body.currentCourse,
        stream: body.stream,
        academicYear: body.academicYear,
        isMinor: Boolean(body.isMinor),
        guardianName: body.guardianName,
        guardianContact: body.guardianContact,
        guardianConsentAt: body.guardianConsent ? new Date() : undefined,
        achievementsSummary: body.achievementsSummary,
      },
      create: {
        memberId: member.id,
        institutionName: body.institutionName,
        currentCourse: body.currentCourse,
        stream: body.stream,
        academicYear: body.academicYear,
        isMinor: Boolean(body.isMinor),
        guardianName: body.guardianName,
        guardianContact: body.guardianContact,
        guardianConsentAt: body.guardianConsent ? new Date() : null,
        achievementsSummary: body.achievementsSummary,
      },
      include: { academicRecords: true },
    });
  }

  async getMyStudentProfile(userId: string) {
    const member = await this.prisma.memberProfile.findUniqueOrThrow({ where: { userId } });
    return this.prisma.student.findUnique({
      where: { memberId: member.id },
      include: { academicRecords: { orderBy: { passingYear: 'desc' } } },
    });
  }

  async addAcademicRecord(
    userId: string,
    body: { examOrDegree: string; institution: string; passingYear: number; percentageOrGpa: string },
  ) {
    const member = await this.prisma.memberProfile.findUniqueOrThrow({ where: { userId } });
    const student = await this.prisma.student.findUnique({ where: { memberId: member.id } });
    if (!student) throw new BadRequestException('Create your student profile first.');
    return this.prisma.academicRecord.create({
      data: {
        studentId: student.id,
        examOrDegree: body.examOrDegree,
        institution: body.institution,
        passingYear: Number(body.passingYear),
        percentageOrGpa: body.percentageOrGpa,
      },
    });
  }

  // Scholarships
  async listScholarships(includeInactive = false, actor?: AuthUserSummary) {
    const canViewInactive =
      includeInactive &&
      Boolean(
        actor &&
          (actor.roles.includes(RoleCode.SUPER_ADMIN) ||
            actor.permissions.includes(PERMISSIONS.SCHOLARSHIPS_MANAGE)),
      );
    return this.prisma.scholarship.findMany({
      where: canViewInactive ? {} : { isActive: true },
      orderBy: { deadline: 'asc' },
    });
  }

  async createScholarship(body: {
    code: string;
    title: string;
    titleGu?: string;
    titleHi?: string;
    description: string;
    descriptionGu?: string;
    descriptionHi?: string;
    eligibility: string;
    amountPerStudent: number;
    academicYear: string;
    deadline: string;
  }) {
    if (!body?.code?.trim() || !body?.title?.trim() || !body?.description?.trim()) {
      throw new BadRequestException('Scholarship code, title, and description are required.');
    }
    const deadline = new Date(body.deadline);
    if (Number.isNaN(deadline.getTime())) {
      throw new BadRequestException('Invalid scholarship deadline.');
    }
    return this.prisma.scholarship.create({
      data: {
        code: body.code.trim(),
        title: body.title.trim(),
        titleGu: body.titleGu?.trim() || null,
        titleHi: body.titleHi?.trim() || null,
        description: body.description.trim(),
        descriptionGu: body.descriptionGu?.trim() || null,
        descriptionHi: body.descriptionHi?.trim() || null,
        eligibility: (body.eligibility || '').trim(),
        amountPerStudent: new Prisma.Decimal(Number(body.amountPerStudent) || 0),
        academicYear: (body.academicYear || '').trim(),
        deadline,
        isActive: true,
      },
    });
  }

  async applyScholarship(
    userId: string,
    body: {
      scholarshipId: string;
      institutionName: string;
      courseName: string;
      percentageOrGpa: string;
      annualFamilyIncome?: number;
      statementOfPurpose: string;
      cityName?: string;
    },
  ) {
    const member = await this.prisma.memberProfile.findUniqueOrThrow({
      where: { userId },
      include: { addresses: { where: { isPrimary: true }, take: 1 } },
    });
    const scholarship = await this.prisma.scholarship.findUnique({
      where: { id: body.scholarshipId },
    });
    if (!scholarship || !scholarship.isActive) {
      throw new NotFoundException('Active scholarship not found.');
    }
    if (scholarship.deadline < new Date()) {
      throw new BadRequestException('Scholarship application deadline has passed.');
    }

    const existing = await this.prisma.scholarshipApplication.findUnique({
      where: { scholarshipId_memberId: { scholarshipId: body.scholarshipId, memberId: member.id } },
    });
    if (existing) {
      throw new ConflictException('You have already applied for this scholarship.');
    }

    const appNumber = `BCS-${new Date().getFullYear()}-${crypto.randomInt(10000, 99999)}`;
    const app = await this.prisma.scholarshipApplication.create({
      data: {
        applicationNumber: appNumber,
        scholarshipId: body.scholarshipId,
        memberId: member.id,
        institutionName: body.institutionName,
        courseName: body.courseName,
        percentageOrGpa: body.percentageOrGpa,
        annualFamilyIncome:
          body.annualFamilyIncome !== undefined
            ? new Prisma.Decimal(body.annualFamilyIncome)
            : null,
        statementOfPurpose: body.statementOfPurpose,
        documentKeys: [],
        status: ScholarshipStatus.SUBMITTED,
      },
    });

    const routeCity = body.cityName || member.city || member.addresses[0]?.city || null;
    const route = await this.cityRouting.registerRequest({
      entityType: 'ScholarshipApplication',
      entityId: app.id,
      memberId: member.id,
      cityName: routeCity,
      departmentCode: CityDepartmentCode.SCHOLARSHIPS,
      status: ScholarshipStatus.SUBMITTED,
      title: `Scholarship Application ${appNumber}: ${member.fullName}`,
      linkUrl: '/admin/education',
    });

    const updatedApp = await this.prisma.scholarshipApplication.update({
      where: { id: app.id },
      data: {
        cityName: route.originalCityName,
        cityId: route.cityId,
        assignedCityId: route.assignedCityId,
        isFallbackAssigned: route.isFallbackAssigned,
      },
    });

    await this.auditService.log({
      actorId: userId,
      action: 'SCHOLARSHIP_APPLIED',
      entityType: 'ScholarshipApplication',
      entityId: app.id,
    });
    return updatedApp;
  }

  private async attachScholarshipDocuments<T extends { documentKeys: string[] }>(row: T) {
    const documents = await Promise.all(
      (row.documentKeys || []).map(async (key, idx) => ({
        index: idx,
        key,
        name: key.split('/').pop() || `Document ${idx + 1}`,
        signedUrl: await this.storageService.getSignedDownloadUrl(key, 900),
      })),
    );
    return { ...row, documents };
  }

  async uploadScholarshipDocuments(
    userId: string,
    applicationId: string,
    files: Array<{ buffer: Buffer; mimetype: string; originalname: string; size: number }>,
  ) {
    if (!files.length) {
      throw new BadRequestException('Please attach at least one PDF, JPG, PNG, or WebP document.');
    }
    const member = await this.prisma.memberProfile.findUniqueOrThrow({ where: { userId } });
    const app = await this.prisma.scholarshipApplication.findUnique({ where: { id: applicationId } });
    if (!app || app.memberId !== member.id) {
      throw new ForbiddenException('You can only upload documents for your own scholarship application.');
    }
    const uploadedKeys: string[] = [];
    const allowedDocs = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    for (const file of files.slice(0, 4)) {
      if (!allowedDocs.includes(file.mimetype)) {
        throw new BadRequestException('Only PDF, JPEG, PNG, and WebP files are allowed.');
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
      const uploaded = await this.storageService.uploadPrivate(`scholarships/${member.id}`, file);
      uploadedKeys.push(uploaded.storageKey);
    }
    const nextKeys = Array.from(new Set([...(app.documentKeys || []), ...uploadedKeys])).slice(0, 6);
    const updated = await this.prisma.scholarshipApplication.update({
      where: { id: app.id },
      data: { documentKeys: nextKeys },
      include: { scholarship: true },
    });
    return this.attachScholarshipDocuments(updated);
  }

  async myScholarshipApplications(userId: string) {
    const member = await this.prisma.memberProfile.findUniqueOrThrow({ where: { userId } });
    const rows = await this.prisma.scholarshipApplication.findMany({
      where: { memberId: member.id },
      include: { scholarship: true },
      orderBy: { createdAt: 'desc' },
    });
    return Promise.all(rows.map((r) => this.attachScholarshipDocuments(r)));
  }

  async listScholarshipApplicationsAdmin(
    actor?: AuthUserSummary,
    status?: ScholarshipStatus,
    cityId?: string,
  ) {
    const scope = actor
      ? this.cityRouting.getAdminScope(actor, CityDepartmentCode.SCHOLARSHIPS)
      : { isGlobal: true, allowedCityIds: [] };

    const where: Prisma.ScholarshipApplicationWhereInput = {
      ...(status ? { status } : {}),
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

    const rows = await this.prisma.scholarshipApplication.findMany({
      where,
      include: {
        scholarship: { select: { title: true, code: true, amountPerStudent: true } },
        member: { select: { id: true, fullName: true, memberNumber: true, city: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    const cities = await this.prisma.city.findMany({ select: { id: true, name: true, code: true } });
    const cityMap = new Map(cities.map((c) => [c.id, c]));
    return Promise.all(
      rows.map(async (r) => ({
        ...(await this.attachScholarshipDocuments(r)),
        assignedCity: r.assignedCityId ? cityMap.get(r.assignedCityId) ?? null : null,
      })),
    );
  }

  async reviewScholarshipApplication(
    actor: AuthUserSummary,
    applicationId: string,
    body: { status: ScholarshipStatus; reviewerNote?: string; approvedAmount?: number },
  ) {
    const existing = await this.prisma.scholarshipApplication.findUnique({
      where: { id: applicationId },
      include: { member: { select: { userId: true } }, scholarship: true },
    });
    if (!existing) throw new NotFoundException('Application not found.');
    this.cityRouting.assertCityAccess(
      actor,
      existing.assignedCityId,
      CityDepartmentCode.SCHOLARSHIPS,
    );

    const updated = await this.prisma.$transaction(async (tx) => {
      const app = await tx.scholarshipApplication.update({
        where: { id: applicationId },
        data: {
          status: body.status,
          reviewerNote: body.reviewerNote,
          approvedAmount:
            body.approvedAmount !== undefined
              ? new Prisma.Decimal(body.approvedAmount)
              : existing.approvedAmount,
          reviewedById: actor.id,
          reviewedAt: new Date(),
        },
      });
      await tx.approvalHistory.create({
        data: {
          entityType: 'ScholarshipApplication',
          entityId: applicationId,
          actorId: actor.id,
          fromState: existing.status,
          toState: body.status,
          comment: body.reviewerNote,
        },
      });
      return app;
    });

    await this.cityRouting.syncRequestStatus({
      entityType: 'ScholarshipApplication',
      entityId: applicationId,
      status: body.status,
      actorId: actor.id,
      reason: body.reviewerNote,
    });

    await this.notifications.notifyUser({
      userId: existing.member.userId,
      type: 'SCHOLARSHIP_UPDATE',
      title: `Scholarship Application ${body.status}`,
      body:
        body.reviewerNote ||
        `Your application ${existing.applicationNumber} for ${existing.scholarship.title} is now ${body.status}.`,
      linkUrl: '/scholarships',
      sendEmail: true,
    });

    return updated;
  }

  // Mentorship
  async listMentorships() {
    return this.prisma.mentorship.findMany({
      where: { status: 'ACTIVE' },
      include: {
        mentorMember: {
          select: { id: true, fullName: true, occupation: true, organizationName: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createMentorship(userId: string, body: { domain: string; topic: string; notes?: string }) {
    const member = await this.prisma.memberProfile.findUniqueOrThrow({ where: { userId } });
    return this.prisma.mentorship.create({
      data: {
        mentorMemberId: member.id,
        domain: body.domain,
        topic: body.topic,
        notes: body.notes,
        status: 'ACTIVE',
      },
    });
  }

  async requestMentorship(
    userId: string,
    body: { mentorMemberId?: string; domain: string; topic: string; requestMessage: string },
  ) {
    if (!body?.domain?.trim() || !body?.topic?.trim() || !body?.requestMessage?.trim()) {
      throw new BadRequestException('Domain, topic, and request message are required.');
    }
    const member = await this.prisma.memberProfile.findUniqueOrThrow({ where: { userId } });
    const student = await this.prisma.student.findUnique({ where: { memberId: member.id } });
    let mentorMemberId = body.mentorMemberId?.trim() || undefined;
    if (mentorMemberId) {
      if (mentorMemberId === member.id) {
        throw new BadRequestException('You cannot request mentorship from yourself.');
      }
      const mentor = await this.prisma.memberProfile.findFirst({
        where: { id: mentorMemberId, deletedAt: null },
        select: { id: true },
      });
      if (!mentor) {
        throw new NotFoundException('Selected mentor was not found.');
      }
    } else {
      const existingActive = await this.prisma.mentorship.findFirst({
        where: { status: 'ACTIVE', mentorMemberId: { not: member.id } },
        orderBy: { createdAt: 'asc' },
      });
      if (!existingActive) {
        throw new BadRequestException('No active mentor is currently available to assign.');
      }
      mentorMemberId = existingActive.mentorMemberId;
    }
    return this.prisma.mentorship.create({
      data: {
        mentorMemberId,
        studentId: student?.id || null,
        domain: body.domain.trim().slice(0, 120),
        topic: body.topic.trim().slice(0, 200),
        menteeName: member.fullName,
        requestMessage: body.requestMessage.trim().slice(0, 2000),
        status: 'REQUESTED',
      },
    });
  }

  async listAdminMentorships(actor?: AuthUserSummary, status?: string) {
    const scope = actor
      ? this.cityRouting.getAdminScope(actor, CityDepartmentCode.EDUCATION)
      : { isGlobal: true, allowedCityIds: [] };
    const where: Prisma.MentorshipWhereInput = {
      ...(status && status !== 'ALL' ? { status } : {}),
      ...(scope.isGlobal
        ? {}
        : {
            OR: [
              { mentorMember: { assignedCityId: { in: scope.allowedCityIds } } },
              { student: { member: { assignedCityId: { in: scope.allowedCityIds } } } },
            ],
          }),
    };
    return this.prisma.mentorship.findMany({
      where,
      include: {
        mentorMember: {
          select: { id: true, fullName: true, occupation: true, organizationName: true, city: true },
        },
        student: { select: { id: true, currentCourse: true, institutionName: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async moderateMentorship(
    actor: AuthUserSummary,
    id: string,
    body: { status: string; notes?: string },
  ) {
    const allowedStatuses = new Set(['REQUESTED', 'ACTIVE', 'COMPLETED', 'CANCELLED', 'REJECTED']);
    if (!body?.status || !allowedStatuses.has(body.status)) {
      throw new BadRequestException('Invalid mentorship status.');
    }
    const existing = await this.prisma.mentorship.findUnique({
      where: { id },
      include: {
        mentorMember: { select: { assignedCityId: true } },
        student: { include: { member: { select: { assignedCityId: true } } } },
      },
    });
    if (!existing) throw new NotFoundException('Mentorship request not found.');
    const cityId =
      existing.student?.member?.assignedCityId ?? existing.mentorMember?.assignedCityId ?? null;
    this.cityRouting.assertCityAccess(actor, cityId, CityDepartmentCode.EDUCATION);

    const updated = await this.prisma.mentorship.update({
      where: { id },
      data: {
        status: body.status,
        ...(body.notes !== undefined ? { notes: body.notes?.trim() } : {}),
      },
    });
    await this.auditService.log({
      actorId: actor.id,
      action: 'MENTORSHIP_UPDATED',
      entityType: 'Mentorship',
      entityId: id,
      metadata: { status: body.status },
    });
    return updated;
  }

  // Career & Employer Self-Service (Legacy duplicate job methods removed; JobsModule handles jobs)
  async registerEmployer(
    userId: string,
    body: { companyName: string; industry: string; website?: string; city: string },
  ) {
    if (!body?.companyName?.trim() || !body?.industry?.trim() || !body?.city?.trim()) {
      throw new BadRequestException('Company name, industry, and city are required.');
    }
    const member = await this.prisma.memberProfile.findUniqueOrThrow({ where: { userId } });
    const safeData = {
      companyName: body.companyName.trim().slice(0, 160),
      industry: body.industry.trim().slice(0, 120),
      website: body.website?.trim().slice(0, 240) || null,
      city: body.city.trim().slice(0, 100),
    };
    return this.prisma.employerProfile.upsert({
      where: { memberId: member.id },
      update: safeData,
      create: { memberId: member.id, ...safeData },
    });
  }

  async myEmployerDashboard(userId: string) {
    const member = await this.prisma.memberProfile.findUniqueOrThrow({ where: { userId } });
    const employer = await this.prisma.employerProfile.findUnique({
      where: { memberId: member.id },
      include: {
        jobListings: {
          include: {
            applications: {
              select: {
                id: true,
                jobId: true,
                memberId: true,
                educationSummary: true,
                experienceSummary: true,
                skillsSummary: true,
                contactPhone: true,
                contactEmail: true,
                coverLetter: true,
                resumeFileName: true,
                status: true,
                employerNote: true,
                createdAt: true,
                updatedAt: true,
                member: { select: { id: true, fullName: true, education: true, occupation: true } },
              },
            },
          },
          orderBy: { createdAt: 'desc' },
        },
      },
    });
    return employer;
  }
}
