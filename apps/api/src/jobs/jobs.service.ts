import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CityDepartmentCode,
  JobApplicationStatus,
  JobListingStatus,
  JobType,
  Prisma,
  ReportStatus,
  VerificationStatus,
} from '@prisma/client';
import * as crypto from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.module';
import { StorageService } from '../storage/storage.module';
import { NotificationService } from '../notifications/notifications.service';
import { CityRoutingService } from '../cities/cities.service';
import { AuthUserSummary, PERMISSIONS, RoleCode } from '@babar/shared-types';

@Injectable()
export class JobsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly storageService: StorageService,
    private readonly notifications: NotificationService,
    private readonly cityRouting: CityRoutingService,
  ) {}

  private slugify(title: string): string {
    const base = title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60);
    return `${base || 'job'}-${crypto.randomBytes(3).toString('hex')}`;
  }

  private isExecutiveAdmin(actor: AuthUserSummary): boolean {
    return (
      actor.roles.includes(RoleCode.SUPER_ADMIN) ||
      actor.roles.includes(RoleCode.MAIN_ADMIN) ||
      actor.roles.includes(RoleCode.STATE_ADMIN) ||
      actor.roles.includes(RoleCode.CITY_ADMIN) ||
      actor.roles.includes(RoleCode.CITY_DEPARTMENT_MANAGER) ||
      actor.roles.includes(RoleCode.CITY_STAFF) ||
      actor.roles.includes(RoleCode.ADMIN) ||
      actor.roles.includes(RoleCode.CEO) ||
      actor.roles.includes(RoleCode.MANAGER) ||
      actor.roles.includes(RoleCode.EDUCATION_ADMIN) ||
      actor.roles.includes(RoleCode.DEPARTMENT_ADMIN) ||
      actor.permissions.includes(PERMISSIONS.EMPLOYERS_MANAGE) ||
      actor.permissions.includes(PERMISSIONS.PLATFORM_MANAGE)
    );
  }

  private isRecruiterOrAdmin(actor: AuthUserSummary): boolean {
    return (
      this.isExecutiveAdmin(actor) ||
      actor.roles.includes(RoleCode.EMPLOYER) ||
      actor.permissions.includes(PERMISSIONS.JOBS_MANAGE) ||
      actor.permissions.includes(PERMISSIONS.CAREERS_MANAGE)
    );
  }

  // Categories
  async listCategories(includeInactive = false) {
    return this.prisma.jobCategory.findMany({
      where: includeInactive ? {} : { isActive: true },
      orderBy: { sortOrder: 'asc' },
    });
  }

  async createCategory(body: {
    slug: string;
    nameEn: string;
    nameGu?: string;
    nameHi?: string;
  }) {
    if (!body.slug?.trim() || !body.nameEn?.trim()) {
      throw new BadRequestException('Category slug and English name are required.');
    }
    return this.prisma.jobCategory.upsert({
      where: { slug: body.slug.trim() },
      update: {
        nameEn: body.nameEn.trim(),
        nameGu: body.nameGu?.trim(),
        nameHi: body.nameHi?.trim(),
        isActive: true,
      },
      create: {
        slug: body.slug.trim(),
        nameEn: body.nameEn.trim(),
        nameGu: body.nameGu?.trim() || body.nameEn.trim(),
        nameHi: body.nameHi?.trim() || body.nameEn.trim(),
      },
    });
  }

  // Public Job Search & Detail
  async listPublicJobs(query: {
    search?: string;
    city?: string;
    category?: string;
    jobType?: JobType;
    education?: string;
    experience?: string;
    salary?: string;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(query.limit) || 12));

    const where: Prisma.JobListingWhereInput = {
      deletedAt: null,
      status: { in: [JobListingStatus.PUBLISHED, JobListingStatus.APPROVED] },
    };

    const ands: Prisma.JobListingWhereInput[] = [];
    if (query.search?.trim()) {
      const q = query.search.trim();
      ands.push({
        OR: [
          { title: { contains: q, mode: 'insensitive' } },
          { description: { contains: q, mode: 'insensitive' } },
          { skillsRequired: { contains: q, mode: 'insensitive' } },
          { employer: { companyName: { contains: q, mode: 'insensitive' } } },
        ],
      });
    }
    if (query.city?.trim()) {
      ands.push({ locationCity: { contains: query.city.trim(), mode: 'insensitive' } });
    }
    if (query.category?.trim()) {
      const c = query.category.trim();
      ands.push({
        OR: [
          { category: { contains: c, mode: 'insensitive' } },
          { jobCategory: { slug: c } },
        ],
      });
    }
    if (query.jobType) ands.push({ jobType: query.jobType });
    if (query.education?.trim()) {
      ands.push({ minEducation: { contains: query.education.trim(), mode: 'insensitive' } });
    }
    if (query.experience?.trim()) {
      ands.push({ experienceRange: { contains: query.experience.trim(), mode: 'insensitive' } });
    }
    if (query.salary?.trim()) {
      ands.push({ salaryRange: { contains: query.salary.trim(), mode: 'insensitive' } });
    }
    if (ands.length > 0) where.AND = ands;

    const [total, items] = await Promise.all([
      this.prisma.jobListing.count({ where }),
      this.prisma.jobListing.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        include: {
          employer: {
            select: { id: true, companyName: true, industry: true, city: true, isVerified: true },
          },
          jobCategory: true,
          _count: { select: { applications: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    return {
      items,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async getJobBySlugOrId(slugOrId: string, actor?: AuthUserSummary) {
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      slugOrId,
    );
    const canViewUnpublished = actor ? this.isExecutiveAdmin(actor) : false;
    const job = await this.prisma.jobListing.findFirst({
      where: {
        deletedAt: null,
        ...(canViewUnpublished
          ? {}
          : { status: { in: [JobListingStatus.PUBLISHED, JobListingStatus.APPROVED] } }),
        ...(isUuid ? { OR: [{ id: slugOrId }, { slug: slugOrId }] } : { slug: slugOrId }),
      },
      include: {
        employer: {
          select: {
            id: true,
            companyName: true,
            industry: true,
            city: true,
            website: true,
            description: true,
            isVerified: true,
          },
        },
        jobCategory: true,
        _count: { select: { applications: true } },
      },
    });
    if (!job) throw new NotFoundException('Job listing not found.');
    if (
      !canViewUnpublished &&
      job.status !== JobListingStatus.PUBLISHED &&
      job.status !== JobListingStatus.APPROVED
    ) {
      throw new NotFoundException('Job listing not found.');
    }
    if (!canViewUnpublished) {
      const { moderationNote: _m, assignedAdminId: _a, postedByUserId: _p, ...publicJob } = job;
      return publicJob;
    }
    return job;
  }

  // Member Candidate Profile & Applications
  async getOrCreateCandidateProfile(userId: string) {
    const member = await this.prisma.memberProfile.findUniqueOrThrow({ where: { userId } });
    return this.prisma.candidateProfile.findUnique({ where: { memberId: member.id } });
  }

  async upsertCandidateProfile(
    userId: string,
    body: {
      fullName?: string;
      photoKey?: string;
      email?: string;
      mobileNumber?: string;
      headline?: string;
      education?: string;
      experienceYears?: string;
      previousCompany?: string;
      currentPosition?: string;
      careerSummary?: string;
      languages?: string;
      portfolioUrl?: string;
      linkedinUrl?: string;
      skills?: string;
      preferredCity?: string;
    },
  ) {
    const member = await this.prisma.memberProfile.findUniqueOrThrow({ where: { userId } });
    const safePhotoKey =
      typeof body?.photoKey === 'string' &&
      (body.photoKey.startsWith(`members/${member.id}/`) ||
        body.photoKey.startsWith(`candidates/${member.id}/`))
        ? body.photoKey
        : undefined;
    const safeData = {
      ...(body?.fullName !== undefined ? { fullName: String(body.fullName).trim().slice(0, 120) } : {}),
      ...(safePhotoKey !== undefined ? { photoKey: safePhotoKey } : {}),
      ...(body?.email !== undefined ? { email: String(body.email).trim().slice(0, 160) } : {}),
      ...(body?.mobileNumber !== undefined ? { mobileNumber: String(body.mobileNumber).trim().slice(0, 20) } : {}),
      ...(body?.headline !== undefined ? { headline: String(body.headline).trim().slice(0, 200) } : {}),
      ...(body?.education !== undefined ? { education: String(body.education).trim().slice(0, 160) } : {}),
      ...(body?.experienceYears !== undefined ? { experienceYears: String(body.experienceYears).trim().slice(0, 60) } : {}),
      ...(body?.previousCompany !== undefined ? { previousCompany: String(body.previousCompany).trim().slice(0, 160) } : {}),
      ...(body?.currentPosition !== undefined ? { currentPosition: String(body.currentPosition).trim().slice(0, 160) } : {}),
      ...(body?.careerSummary !== undefined ? { careerSummary: String(body.careerSummary).trim().slice(0, 2000) } : {}),
      ...(body?.languages !== undefined ? { languages: String(body.languages).trim().slice(0, 200) } : {}),
      ...(body?.portfolioUrl !== undefined ? { portfolioUrl: String(body.portfolioUrl).trim().slice(0, 300) } : {}),
      ...(body?.linkedinUrl !== undefined ? { linkedinUrl: String(body.linkedinUrl).trim().slice(0, 300) } : {}),
      ...(body?.skills !== undefined ? { skills: String(body.skills).trim().slice(0, 500) } : {}),
      ...(body?.preferredCity !== undefined ? { preferredCity: String(body.preferredCity).trim().slice(0, 100) } : {}),
    };
    return this.prisma.candidateProfile.upsert({
      where: { memberId: member.id },
      update: safeData,
      create: { memberId: member.id, ...safeData },
    });
  }

  private validateDocumentUpload(
    file: { buffer: Buffer; mimetype: string; originalname: string; size: number },
    opts: { allowImages?: boolean; maxBytes?: number; label?: string } = {},
  ) {
    const allowedDocs = [
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ];
    const allowedImages = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    const maxBytes = opts.maxBytes ?? 5 * 1024 * 1024;
    const isDoc = allowedDocs.includes(file.mimetype);
    const isImage = Boolean(opts.allowImages && allowedImages.includes(file.mimetype));
    if (!isDoc && !isImage) {
      throw new BadRequestException(
        opts.label || 'Only PDF, DOC, and DOCX files are supported.',
      );
    }
    if (file.size <= 0 || file.size > maxBytes) {
      throw new BadRequestException(
        `File must be between 1 byte and ${Math.round(maxBytes / (1024 * 1024))} MB.`,
      );
    }
    if (file.mimetype === 'application/pdf') {
      if (!file.buffer || file.buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
        throw new BadRequestException('Invalid PDF file signature.');
      }
    } else if (isImage) {
      this.storageService.inspectAndValidateImage(file.buffer, file.mimetype, {
        minWidth: 32,
        minHeight: 32,
      });
    }
  }

  async applyToJob(
    userId: string,
    jobId: string,
    body: {
      resumeId?: string;
      educationSummary?: string;
      experienceSummary?: string;
      skillsSummary?: string;
      contactPhone?: string;
      contactEmail?: string;
      coverLetter?: string;
    },
    files: {
      resume?: { buffer: Buffer; mimetype: string; originalname: string; size: number };
      extraDoc?: { buffer: Buffer; mimetype: string; originalname: string; size: number };
    } = {},
  ) {
    const member = await this.prisma.memberProfile.findUniqueOrThrow({
      where: { userId },
      include: { user: { select: { email: true } }, candidateProfile: true },
    });
    const job = await this.prisma.jobListing.findUnique({
      where: { id: jobId },
      include: { employer: { include: { member: { select: { userId: true } } } } },
    });
    if (!job || job.deletedAt || (job.status !== JobListingStatus.PUBLISHED && job.status !== JobListingStatus.APPROVED)) {
      throw new NotFoundException('Published job listing not found.');
    }
    if (job.applicationExpiry && job.applicationExpiry < new Date()) {
      throw new BadRequestException('The application deadline for this job has passed.');
    }

    const existing = await this.prisma.jobApplication.findUnique({
      where: { jobId_memberId: { jobId, memberId: member.id } },
    });
    if (existing && existing.status !== JobApplicationStatus.WITHDRAWN) {
      throw new ConflictException('You have already applied to this job.');
    }

    let resumeKey = member.candidateProfile?.defaultResumeKey || undefined;
    let resumeFileName = member.candidateProfile?.defaultResumeName || undefined;
    if (body.resumeId) {
      const picked = await this.prisma.candidateResume.findFirst({
        where: { id: body.resumeId, memberId: member.id },
      });
      if (picked) {
        resumeKey = picked.storageKey;
        resumeFileName = picked.fileName;
      }
    }
    if (files.resume) {
      this.validateDocumentUpload(files.resume, {
        maxBytes: 5 * 1024 * 1024,
        label: 'Only PDF, DOC, and DOCX resumes are supported.',
      });
      const uploaded = await this.storageService.uploadPrivate(`resumes/${member.id}`, files.resume);
      resumeKey = uploaded.storageKey;
      resumeFileName = uploaded.fileName;
      await this.prisma.$transaction(async (tx) => {
        await tx.candidateProfile.upsert({
          where: { memberId: member.id },
          update: { defaultResumeKey: resumeKey, defaultResumeName: resumeFileName },
          create: {
            memberId: member.id,
            defaultResumeKey: resumeKey,
            defaultResumeName: resumeFileName,
          },
        });
        await tx.candidateResume.updateMany({
          where: { memberId: member.id, isDefault: true },
          data: { isDefault: false },
        });
        await tx.candidateResume.create({
          data: {
            memberId: member.id,
            title: uploaded.fileName,
            fileName: uploaded.fileName,
            storageKey: uploaded.storageKey,
            mimeType: uploaded.mimeType,
            sizeBytes: uploaded.sizeBytes,
            isDefault: true,
          },
        });
      });
    }

    let extraDocKey: string | undefined;
    if (files.extraDoc) {
      this.validateDocumentUpload(files.extraDoc, {
        allowImages: true,
        maxBytes: 10 * 1024 * 1024,
        label: 'Extra document must be PDF, DOC, DOCX, JPEG, PNG, or WebP.',
      });
      const uploadedExtra = await this.storageService.uploadPrivate(
        `job-docs/${member.id}`,
        files.extraDoc,
      );
      extraDocKey = uploadedExtra.storageKey;
    }

    const app = existing
      ? await this.prisma.jobApplication.update({
          where: { id: existing.id },
          data: {
            educationSummary: body.educationSummary || member.education,
            experienceSummary: body.experienceSummary,
            skillsSummary: body.skillsSummary || member.skills,
            contactPhone: body.contactPhone || member.mobileNumber,
            contactEmail: body.contactEmail || member.user.email,
            coverLetter: body.coverLetter,
            resumeKey,
            resumeFileName,
            extraDocKey,
            status: JobApplicationStatus.SUBMITTED,
          },
        })
      : await this.prisma.jobApplication.create({
          data: {
            jobId,
            memberId: member.id,
            educationSummary: body.educationSummary || member.education,
            experienceSummary: body.experienceSummary,
            skillsSummary: body.skillsSummary || member.skills,
            contactPhone: body.contactPhone || member.mobileNumber,
            contactEmail: body.contactEmail || member.user.email,
            coverLetter: body.coverLetter,
            resumeKey,
            resumeFileName,
            extraDocKey,
            status: JobApplicationStatus.SUBMITTED,
          },
        });

    await this.prisma.jobApplicationHistory.create({
      data: {
        applicationId: app.id,
        actorId: userId,
        fromStatus: existing ? existing.status : JobApplicationStatus.SUBMITTED,
        toStatus: JobApplicationStatus.SUBMITTED,
        note: 'Application submitted by candidate',
      },
    });

    const route = await this.cityRouting.registerRequest({
      entityType: 'JOB_APPLICATION',
      entityId: app.id,
      memberId: member.id,
      cityName: job.locationCity,
      departmentCode: CityDepartmentCode.JOBS,
      status: JobApplicationStatus.SUBMITTED,
      title: `New Job Application: ${job.title}`,
      linkUrl: '/admin/jobs/applications',
    });

    await this.prisma.jobApplication.update({
      where: { id: app.id },
      data: {
        cityId: route.cityId,
        assignedCityId: route.assignedCityId,
        assignedAdminId: route.assignedAdminId,
        isFallbackAssigned: route.isFallbackAssigned,
      },
    });

    await this.auditService.log({
      actorId: userId,
      action: 'JOB_APPLICATION_SUBMITTED',
      entityType: 'JobApplication',
      entityId: app.id,
      metadata: { jobId, city: job.locationCity, assignedCityId: route.assignedCityId },
    });

    await this.notifications.notifyUser({
      userId,
      type: 'JOB_APPLICATION_SUBMITTED',
      title: `Application Submitted: ${job.title}`,
      body: `Your application for ${job.title} at ${job.employer.companyName} has been submitted.`,
      linkUrl: '/jobs?tab=applications',
      sendEmail: true,
    });
    if (job.employer?.member?.userId && job.employer.member.userId !== userId) {
      await this.notifications.notifyUser({
        userId: job.employer.member.userId,
        type: 'NEW_JOB_APPLICATION',
        title: `New Candidate Applied: ${job.title}`,
        body: `${member.fullName} applied for ${job.title}.`,
        linkUrl: '/jobs?tab=hiring',
      });
    }

    return app;
  }

  async myApplications(userId: string) {
    const member = await this.prisma.memberProfile.findUniqueOrThrow({ where: { userId } });
    const apps = await this.prisma.jobApplication.findMany({
      where: { memberId: member.id },
      include: {
        job: {
          include: {
            employer: { select: { companyName: true, city: true } },
            jobCategory: true,
          },
        },
        interviews: { orderBy: { scheduledAt: 'desc' } },
        statusHistory: { orderBy: { createdAt: 'desc' } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return Promise.all(
      apps.map(async (a) => ({
        ...a,
        resumeUrl: a.resumeKey
          ? await this.storageService.getSignedDownloadUrl(a.resumeKey, 300)
          : null,
      })),
    );
  }

  async withdrawApplication(userId: string, applicationId: string) {
    const member = await this.prisma.memberProfile.findUniqueOrThrow({ where: { userId } });
    const app = await this.prisma.jobApplication.findUnique({ where: { id: applicationId } });
    if (!app || app.memberId !== member.id) {
      throw new ForbiddenException('You can only withdraw your own application.');
    }
    if (
      app.status === JobApplicationStatus.HIRED ||
      app.status === JobApplicationStatus.REJECTED
    ) {
      throw new BadRequestException(`Cannot withdraw application in ${app.status} state.`);
    }
    const updated = await this.prisma.$transaction(async (tx) => {
      const res = await tx.jobApplication.update({
        where: { id: applicationId },
        data: { status: JobApplicationStatus.WITHDRAWN },
      });
      await tx.jobApplicationHistory.create({
        data: {
          applicationId,
          actorId: userId,
          fromStatus: app.status,
          toStatus: JobApplicationStatus.WITHDRAWN,
          note: 'Withdrawn by candidate',
        },
      });
      return res;
    });
    return updated;
  }

  async updateApplicationResume(
    userId: string,
    applicationId: string,
    file: { buffer: Buffer; mimetype: string; originalname: string; size: number },
  ) {
    if (!file) throw new BadRequestException('Resume file is required.');
    this.validateDocumentUpload(file, {
      maxBytes: 5 * 1024 * 1024,
      label: 'Only PDF, DOC, and DOCX resumes are supported.',
    });
    const member = await this.prisma.memberProfile.findUniqueOrThrow({ where: { userId } });
    const app = await this.prisma.jobApplication.findUnique({ where: { id: applicationId } });
    if (!app || app.memberId !== member.id) {
      throw new ForbiddenException('You can only update your own application.');
    }
    const uploaded = await this.storageService.uploadPrivate(`resumes/${member.id}`, file);
    const updated = await this.prisma.jobApplication.update({
      where: { id: applicationId },
      data: { resumeKey: uploaded.storageKey, resumeFileName: uploaded.fileName },
    });
    return {
      ...updated,
      resumeUrl: await this.storageService.getSignedDownloadUrl(uploaded.storageKey, 300),
    };
  }

  // Admin & Authorized Recruiter Endpoints
  async listAdminJobs(
    actor: AuthUserSummary,
    query: { status?: JobListingStatus; search?: string; cityId?: string },
  ) {
    const isAdmin = this.isExecutiveAdmin(actor);
    const scope = isAdmin
      ? this.cityRouting.getAdminScope(actor, CityDepartmentCode.JOBS)
      : { isGlobal: true, allowedCityIds: [] };

    const where: Prisma.JobListingWhereInput = {
      deletedAt: null,
      ...(query.status ? { status: query.status } : {}),
      ...(isAdmin
        ? !scope.isGlobal
          ? { assignedCityId: { in: scope.allowedCityIds } }
          : query.cityId
            ? { assignedCityId: query.cityId }
            : {}
        : {
            OR: [
              { postedByUserId: actor.id },
              { employer: { memberId: actor.memberId || '' } },
            ],
          }),
      ...(query.search?.trim()
        ? {
            OR: [
              { title: { contains: query.search.trim(), mode: 'insensitive' } },
              { locationCity: { contains: query.search.trim(), mode: 'insensitive' } },
              { employer: { companyName: { contains: query.search.trim(), mode: 'insensitive' } } },
            ],
          }
        : {}),
    };

    return this.prisma.jobListing.findMany({
      where,
      include: {
        employer: true,
        jobCategory: true,
        _count: { select: { applications: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createAdminOrEmployerJob(
    actor: AuthUserSummary,
    body: {
      employerId?: string;
      companyName?: string;
      categorySlug?: string;
      title: string;
      jobType: JobType;
      locationCity: string;
      locationState?: string;
      workLocation?: string;
      isRemote?: boolean;
      minEducation?: string;
      experienceRange?: string;
      salaryRange?: string;
      vacancies?: number;
      description: string;
      responsibilities?: string;
      requirements?: string;
      skillsRequired?: string;
      contactInfo?: string;
      requiredDocuments?: string;
      applicationInstructions?: string;
      applicationExpiry?: string;
      status?: JobListingStatus;
    },
  ) {
    if (!this.isRecruiterOrAdmin(actor)) {
      throw new ForbiddenException('Insufficient permissions to create jobs.');
    }

    const isAdminActor = this.isExecutiveAdmin(actor);
    let employerId = body.employerId;
    if (employerId && !isAdminActor) {
      const targetEmployer = await this.prisma.employerProfile.findUnique({
        where: { id: employerId },
        select: { id: true, memberId: true },
      });
      if (!targetEmployer || targetEmployer.memberId !== actor.memberId) {
        throw new ForbiddenException('You can only post jobs under your own verified employer profile.');
      }
    }
    if (!employerId && actor.memberId) {
      const emp = await this.prisma.employerProfile.findUnique({
        where: { memberId: actor.memberId },
      });
      employerId = emp?.id;
    }
    if (!employerId && isAdminActor) {
      const firstVerified = await this.prisma.employerProfile.findFirst({
        where: { isVerified: true },
      });
      employerId = firstVerified?.id;
    }
    if (!employerId) {
      throw new BadRequestException('Please register or select an Employer first.');
    }

    const cat = body.categorySlug
      ? await this.prisma.jobCategory.findUnique({ where: { slug: body.categorySlug } })
      : await this.prisma.jobCategory.findFirst({ orderBy: { sortOrder: 'asc' } });

    const initialStatus = isAdminActor
      ? body.status || JobListingStatus.PUBLISHED
      : body.status === JobListingStatus.DRAFT
        ? JobListingStatus.DRAFT
        : JobListingStatus.PENDING_APPROVAL;

    const job = await this.prisma.jobListing.create({
      data: {
        employerId,
        categoryId: cat?.id ?? null,
        category: cat?.nameEn || body.categorySlug || 'General',
        slug: this.slugify(body.title),
        title: body.title,
        companyName: body.companyName,
        jobType: body.jobType,
        locationCity: body.locationCity,
        locationState: body.locationState,
        workLocation: body.workLocation,
        isRemote: Boolean(body.isRemote),
        minEducation: body.minEducation,
        experienceRange: body.experienceRange,
        salaryRange: body.salaryRange,
        vacancies: Math.max(1, Number(body.vacancies) || 1),
        description: body.description,
        responsibilities: body.responsibilities,
        requirements: body.requirements,
        skillsRequired: body.skillsRequired,
        contactInfo: body.contactInfo,
        requiredDocuments: body.requiredDocuments,
        applicationInstructions: body.applicationInstructions,
        applicationExpiry: body.applicationExpiry ? new Date(body.applicationExpiry) : null,
        status: initialStatus,
        postedByUserId: actor.id,
      },
      include: { employer: true, jobCategory: true },
    });

    const route = await this.cityRouting.registerRequest({
      entityType: 'JOB_LISTING',
      entityId: job.id,
      memberId: actor.memberId || null,
      cityName: body.locationCity,
      departmentCode: CityDepartmentCode.JOBS,
      status: initialStatus,
      title: `New Job Posting: ${job.title}`,
      linkUrl: '/admin/jobs',
    });

    const routedJob = await this.prisma.jobListing.update({
      where: { id: job.id },
      data: {
        cityId: route.cityId,
        assignedCityId: route.assignedCityId,
        assignedAdminId: route.assignedAdminId,
        isFallbackAssigned: route.isFallbackAssigned,
      },
      include: { employer: true, jobCategory: true },
    });

    await this.prisma.recruitmentActivity.create({
      data: {
        jobId: job.id,
        actorId: actor.id,
        action: 'JOB_CREATED',
        details: `Created job "${job.title}" (${job.status}) routed to ${route.assignedCityName}`,
      },
    });
    await this.auditService.log({
      actorId: actor.id,
      action: 'JOB_CREATED',
      entityType: 'JobListing',
      entityId: job.id,
      metadata: {
        city: body.locationCity,
        assignedCityId: route.assignedCityId,
        isFallbackAssigned: route.isFallbackAssigned,
      },
    });

    return routedJob;
  }

  async updateJobAdmin(
    actor: AuthUserSummary,
    jobId: string,
    body: Partial<{
      title: string;
      categorySlug: string;
      jobType: JobType;
      locationCity: string;
      locationState: string;
      isRemote: boolean;
      minEducation: string;
      experienceRange: string;
      salaryRange: string;
      vacancies: number;
      description: string;
      responsibilities: string;
      requirements: string;
      skillsRequired: string;
      applicationInstructions: string;
      applicationExpiry: string;
      status: JobListingStatus;
      moderationNote: string;
    }>,
  ) {
    if (!this.isRecruiterOrAdmin(actor)) {
      throw new ForbiddenException('Insufficient permissions.');
    }
    const existing = await this.prisma.jobListing.findUnique({
      where: { id: jobId },
      include: { employer: { include: { member: { select: { userId: true } } } } },
    });
    if (!existing || existing.deletedAt) throw new NotFoundException('Job not found.');

    const isOwner = Boolean(actor.memberId && existing.employer.memberId === actor.memberId);
    if (this.isExecutiveAdmin(actor)) {
      this.cityRouting.assertCityAccess(actor, existing.assignedCityId, CityDepartmentCode.JOBS);
    } else if (!isOwner) {
      throw new ForbiddenException('You can only update your own job postings.');
    } else if (
      body.status &&
      (body.status === JobListingStatus.PUBLISHED || body.status === JobListingStatus.APPROVED)
    ) {
      throw new ForbiddenException('Only City Jobs Administrators can approve/publish jobs.');
    }

    const data: Prisma.JobListingUpdateInput = {};
    if (body.title !== undefined) data.title = body.title;
    if (body.jobType !== undefined) data.jobType = body.jobType;
    if (body.locationCity !== undefined) data.locationCity = body.locationCity;
    if (body.locationState !== undefined) data.locationState = body.locationState;
    if (body.isRemote !== undefined) data.isRemote = body.isRemote;
    if (body.minEducation !== undefined) data.minEducation = body.minEducation;
    if (body.experienceRange !== undefined) data.experienceRange = body.experienceRange;
    if (body.salaryRange !== undefined) data.salaryRange = body.salaryRange;
    if (body.vacancies !== undefined) data.vacancies = Math.max(1, Number(body.vacancies));
    if (body.description !== undefined) data.description = body.description;
    if (body.responsibilities !== undefined) data.responsibilities = body.responsibilities;
    if (body.requirements !== undefined) data.requirements = body.requirements;
    if (body.skillsRequired !== undefined) data.skillsRequired = body.skillsRequired;
    if (body.applicationInstructions !== undefined)
      data.applicationInstructions = body.applicationInstructions;
    if (body.applicationExpiry !== undefined) {
      data.applicationExpiry = body.applicationExpiry ? new Date(body.applicationExpiry) : null;
    }
    if (body.status !== undefined) data.status = body.status;
    if (body.moderationNote !== undefined) data.moderationNote = body.moderationNote;

    if (body.categorySlug) {
      const cat = await this.prisma.jobCategory.findUnique({
        where: { slug: body.categorySlug },
      });
      if (cat) {
        data.jobCategory = { connect: { id: cat.id } };
        data.category = cat.nameEn;
      }
    }

    const updated = await this.prisma.jobListing.update({
      where: { id: jobId },
      data,
      include: { employer: true, jobCategory: true },
    });

    await this.prisma.recruitmentActivity.create({
      data: {
        jobId,
        actorId: actor.id,
        action: body.status ? `JOB_STATUS_${body.status}` : 'JOB_UPDATED',
        details: body.moderationNote || `Updated "${updated.title}"`,
      },
    });
    if (body.status) {
      await this.cityRouting.syncRequestStatus({
        entityType: 'JOB_LISTING',
        entityId: jobId,
        status: body.status,
        actorId: actor.id,
        reason: body.moderationNote || null,
      });
      if (existing.employer?.member?.userId && this.isExecutiveAdmin(actor)) {
        await this.notifications.notifyUser({
          userId: existing.employer.member.userId,
          type: 'JOB_MODERATION_UPDATE',
          title: `Job Vacancy ${body.status}: ${updated.title}`,
          body: body.moderationNote || `Your job posting "${updated.title}" is now ${body.status}.`,
          linkUrl: '/jobs?tab=hiring',
        });
      }
    }
    return updated;
  }

  async deleteJobAdmin(actor: AuthUserSummary, jobId: string) {
    if (!this.isRecruiterOrAdmin(actor)) throw new ForbiddenException('Forbidden');
    const existing = await this.prisma.jobListing.findUnique({
      where: { id: jobId },
      include: { employer: true },
    });
    if (!existing) throw new NotFoundException('Job not found.');
    if (this.isExecutiveAdmin(actor)) {
      this.cityRouting.assertCityAccess(actor, existing.assignedCityId, CityDepartmentCode.JOBS);
    } else if (existing.employer.memberId !== actor.memberId) {
      throw new ForbiddenException('Forbidden');
    }
    await this.prisma.jobListing.update({
      where: { id: jobId },
      data: { deletedAt: new Date(), status: JobListingStatus.CLOSED },
    });
    await this.cityRouting.syncRequestStatus({
      entityType: 'JOB_LISTING',
      entityId: jobId,
      status: JobListingStatus.CLOSED,
      actorId: actor.id,
      reason: 'Job deleted/closed',
    });
    return { deleted: true };
  }

  // Employers Management
  async listEmployersAdmin(
    actor?: AuthUserSummary,
    query?: { cityId?: string; status?: string },
  ) {
    const scope = actor
      ? this.cityRouting.getAdminScope(actor, CityDepartmentCode.JOBS)
      : { isGlobal: true, allowedCityIds: [] };
    const where: Prisma.EmployerProfileWhereInput = {};
    if (!scope.isGlobal) {
      where.assignedCityId = { in: scope.allowedCityIds };
    } else if (query?.cityId) {
      where.assignedCityId = query.cityId;
    }
    if (query?.status) {
      where.verificationStatus = query.status as VerificationStatus;
    }
    const list = await this.prisma.employerProfile.findMany({
      where,
      include: {
        member: { select: { id: true, userId: true, fullName: true, memberNumber: true } },
        _count: { select: { jobListings: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    return Promise.all(
      list.map(async (emp) => ({
        ...emp,
        logoUrl: emp.logoKey
          ? await this.storageService.getSignedDownloadUrl(emp.logoKey, 3600)
          : null,
        verificationDocUrl: emp.verificationDocKey
          ? await this.storageService.getSignedDownloadUrl(emp.verificationDocKey, 3600)
          : null,
      })),
    );
  }

  async getMyEmployerProfile(userId: string) {
    const member = await this.prisma.memberProfile.findUniqueOrThrow({ where: { userId } });
    const emp = await this.prisma.employerProfile.findUnique({ where: { memberId: member.id } });
    if (!emp) return null;
    return {
      ...emp,
      logoUrl: emp.logoKey ? await this.storageService.getSignedDownloadUrl(emp.logoKey, 300) : null,
      verificationDocUrl: emp.verificationDocKey
        ? await this.storageService.getSignedDownloadUrl(emp.verificationDocKey, 300)
        : null,
    };
  }

  async registerEmployerSelf(
    userId: string,
    body: {
      companyName: string;
      employerFullName?: string;
      industry: string;
      city: string;
      businessAddress?: string;
      contactInfo?: string;
      website?: string;
      contactEmail?: string;
      contactPhone?: string;
      description?: string;
    },
    files: { logo?: Express.Multer.File; verificationDoc?: Express.Multer.File },
  ) {
    const member = await this.prisma.memberProfile.findUniqueOrThrow({ where: { userId } });
    let logoKey: string | undefined;
    let verificationDocKey: string | undefined;

    if (files.logo) {
      const upLogo = await this.storageService.uploadPrivate(`employers/${member.id}/logo`, files.logo);
      logoKey = upLogo.storageKey;
    }
    if (files.verificationDoc) {
      const upDoc = await this.storageService.uploadPrivate(
        `employers/${member.id}/docs`,
        files.verificationDoc,
      );
      verificationDocKey = upDoc.storageKey;
    }

    const emp = await this.prisma.employerProfile.upsert({
      where: { memberId: member.id },
      update: {
        companyName: body.companyName,
        employerFullName: body.employerFullName || member.fullName,
        industry: body.industry,
        city: body.city,
        businessAddress: body.businessAddress,
        contactInfo: body.contactInfo,
        website: body.website,
        contactEmail: body.contactEmail,
        contactPhone: body.contactPhone,
        description: body.description,
        ...(logoKey ? { logoKey } : {}),
        ...(verificationDocKey ? { verificationDocKey } : {}),
        verificationStatus: VerificationStatus.PENDING,
        isVerified: false,
      },
      create: {
        memberId: member.id,
        companyName: body.companyName,
        employerFullName: body.employerFullName || member.fullName,
        industry: body.industry,
        city: body.city,
        businessAddress: body.businessAddress,
        contactInfo: body.contactInfo,
        website: body.website,
        contactEmail: body.contactEmail,
        contactPhone: body.contactPhone,
        description: body.description,
        logoKey,
        verificationDocKey,
        verificationStatus: VerificationStatus.PENDING,
        isVerified: false,
      },
    });

    const route = await this.cityRouting.registerRequest({
      entityType: 'EMPLOYER_PROFILE',
      entityId: emp.id,
      memberId: member.id,
      cityName: body.city,
      departmentCode: CityDepartmentCode.JOBS,
      status: VerificationStatus.PENDING,
      title: `New Employer Registration: ${emp.companyName}`,
      linkUrl: '/admin/jobs/employers',
    });

    const routedEmp = await this.prisma.employerProfile.update({
      where: { id: emp.id },
      data: {
        cityId: route.cityId,
        assignedCityId: route.assignedCityId,
        assignedAdminId: route.assignedAdminId,
        isFallbackAssigned: route.isFallbackAssigned,
      },
    });

    await this.auditService.log({
      actorId: userId,
      action: 'EMPLOYER_REGISTERED',
      entityType: 'EmployerProfile',
      entityId: emp.id,
      metadata: {
        city: body.city,
        assignedCityId: route.assignedCityId,
        isFallbackAssigned: route.isFallbackAssigned,
      },
    });
    return routedEmp;
  }

  async createOrUpdateEmployerAdmin(body: {
    memberNumber?: string;
    companyName: string;
    industry: string;
    city: string;
    website?: string;
    contactEmail?: string;
    contactPhone?: string;
    description?: string;
    isVerified?: boolean;
  }) {
    let memberId: string | undefined;
    if (body.memberNumber) {
      const m = await this.prisma.memberProfile.findUnique({
        where: { memberNumber: body.memberNumber.trim() },
      });
      if (!m) throw new NotFoundException('Member number not found.');
      memberId = m.id;
    } else {
      const fallback = await this.prisma.memberProfile.findFirst({ orderBy: { createdAt: 'asc' } });
      memberId = fallback?.id;
    }
    if (!memberId) throw new BadRequestException('No member found to associate employer.');

    const verified = body.isVerified ?? true;
    return this.prisma.employerProfile.upsert({
      where: { memberId },
      update: {
        companyName: body.companyName,
        industry: body.industry,
        city: body.city,
        website: body.website,
        contactEmail: body.contactEmail,
        contactPhone: body.contactPhone,
        description: body.description,
        isVerified: verified,
        verificationStatus: verified ? VerificationStatus.VERIFIED : VerificationStatus.PENDING,
      },
      create: {
        memberId,
        companyName: body.companyName,
        industry: body.industry,
        city: body.city,
        website: body.website,
        contactEmail: body.contactEmail,
        contactPhone: body.contactPhone,
        description: body.description,
        isVerified: verified,
        verificationStatus: verified ? VerificationStatus.VERIFIED : VerificationStatus.PENDING,
      },
    });
  }

  async verifyEmployerAdmin(
    actor: AuthUserSummary,
    employerId: string,
    body: {
      isVerified?: boolean;
      verificationStatus?: VerificationStatus;
      isActive?: boolean;
      verificationNote?: string;
    },
  ) {
    const existing = await this.prisma.employerProfile.findUnique({
      where: { id: employerId },
      include: { member: { select: { userId: true } } },
    });
    if (!existing) throw new NotFoundException('Employer not found.');
    this.cityRouting.assertCityAccess(actor, existing.assignedCityId, CityDepartmentCode.JOBS);

    const nextStatus =
      body.verificationStatus ||
      (body.isVerified === true
        ? VerificationStatus.VERIFIED
        : body.isVerified === false
          ? VerificationStatus.REJECTED
          : existing.verificationStatus);
    const nextVerified = nextStatus === VerificationStatus.VERIFIED;
    const nextActive = body.isActive !== undefined ? body.isActive : nextStatus !== VerificationStatus.SUSPENDED;

    const updated = await this.prisma.employerProfile.update({
      where: { id: employerId },
      data: {
        isVerified: nextVerified,
        verificationStatus: nextStatus,
        isActive: nextActive,
        verificationNote: body.verificationNote,
      },
    });

    if (nextVerified && existing.member?.userId) {
      const empRole = await this.prisma.role.findUnique({ where: { code: RoleCode.EMPLOYER } });
      if (empRole) {
        const hasRole = await this.prisma.userRole.findFirst({
          where: { userId: existing.member.userId, roleId: empRole.id },
        });
        if (!hasRole) {
          await this.prisma.userRole.create({
            data: { userId: existing.member.userId, roleId: empRole.id },
          });
        }
      }
    }

    if (existing.member?.userId) {
      await this.notifications.notifyUser({
        userId: existing.member.userId,
        type: 'EMPLOYER_VERIFICATION',
        title: `Employer Verification: ${nextStatus}`,
        body:
          body.verificationNote ||
          `Your employer account for ${existing.companyName} is now ${nextStatus}.`,
        linkUrl: '/jobs?tab=hiring',
      });
    }

    await this.cityRouting.syncRequestStatus({
      entityType: 'EMPLOYER_PROFILE',
      entityId: employerId,
      status: nextStatus,
      actorId: actor.id,
      reason: body.verificationNote || null,
    });

    await this.auditService.log({
      actorId: actor.id,
      action: `EMPLOYER_${nextStatus}`,
      entityType: 'EmployerProfile',
      entityId: employerId,
      metadata: { nextVerified, nextActive, verificationNote: body.verificationNote },
    });

    return updated;
  }

  // Applications, Shortlisting, Interviews & Hiring
  async listApplicationsAdmin(
    actor: AuthUserSummary,
    query: {
      jobId?: string;
      status?: JobApplicationStatus;
      search?: string;
      cityId?: string;
    },
  ) {
    const isExec = this.isExecutiveAdmin(actor);
    if (!isExec && !actor.memberId) {
      return [];
    }
    const scope = isExec
      ? this.cityRouting.getAdminScope(actor, CityDepartmentCode.JOBS)
      : { isGlobal: false, allowedCityIds: [] };

    const apps = await this.prisma.jobApplication.findMany({
      where: {
        ...(!isExec && actor.memberId
          ? { job: { employer: { memberId: actor.memberId } } }
          : !scope.isGlobal
            ? { assignedCityId: { in: scope.allowedCityIds } }
            : query.cityId
              ? { assignedCityId: query.cityId }
              : {}),
        ...(query.jobId ? { jobId: query.jobId } : {}),
        ...(query.status ? { status: query.status } : {}),
        ...(query.search?.trim()
          ? {
              OR: [
                { member: { fullName: { contains: query.search.trim(), mode: 'insensitive' } } },
                { job: { title: { contains: query.search.trim(), mode: 'insensitive' } } },
                { skillsSummary: { contains: query.search.trim(), mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: {
        job: { include: { employer: { select: { companyName: true } } } },
        member: {
          select: {
            id: true,
            userId: true,
            fullName: true,
            memberNumber: true,
            education: true,
            occupation: true,
          },
        },
        interviews: { orderBy: { scheduledAt: 'desc' } },
        statusHistory: { orderBy: { createdAt: 'desc' } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return Promise.all(
      apps.map(async (a) => ({
        ...a,
        resumeUrl: a.resumeKey
          ? await this.storageService.getSignedDownloadUrl(a.resumeKey, 3600)
          : null,
        extraDocUrl: a.extraDocKey
          ? await this.storageService.getSignedDownloadUrl(a.extraDocKey, 3600)
          : null,
      })),
    );
  }

  async getAuthorizedApplicationResume(actor: AuthUserSummary, applicationId: string) {
    const app = await this.prisma.jobApplication.findUnique({
      where: { id: applicationId },
      include: {
        job: { include: { employer: true } },
      },
    });
    if (!app) throw new NotFoundException('Job application not found.');

    const isApplicant = Boolean(actor.memberId && app.memberId === actor.memberId);
    const isJobEmployer = Boolean(actor.memberId && app.job.employer.memberId === actor.memberId);
    const isAdmin = this.isExecutiveAdmin(actor);

    if (!isApplicant && !isJobEmployer && !isAdmin) {
      throw new ForbiddenException('You are not authorized to access this candidate resume.');
    }
    if (isAdmin && !isApplicant && !isJobEmployer) {
      this.cityRouting.assertCityAccess(actor, app.assignedCityId, CityDepartmentCode.JOBS);
    }
    if (!app.resumeKey) {
      throw new NotFoundException('No resume file attached to this application.');
    }

    await this.auditService.log({
      actorId: actor.id,
      action: 'RESUME_ACCESSED',
      entityType: 'JobApplication',
      entityId: applicationId,
    });

    return {
      signedUrl: await this.storageService.getSignedDownloadUrl(app.resumeKey, 3600),
      fileName: app.resumeFileName || 'resume.pdf',
    };
  }

  async updateApplicationStatusAdmin(
    actor: AuthUserSummary,
    applicationId: string,
    body: {
      status: JobApplicationStatus;
      employerNote?: string;
      internalNotes?: string;
    },
  ) {
    const app = await this.prisma.jobApplication.findUnique({
      where: { id: applicationId },
      include: {
        job: { include: { employer: true } },
        member: { select: { userId: true, fullName: true } },
      },
    });
    if (!app) throw new NotFoundException('Job application not found.');
    if (this.isExecutiveAdmin(actor)) {
      this.cityRouting.assertCityAccess(actor, app.assignedCityId, CityDepartmentCode.JOBS);
    } else if (app.job.employer.memberId !== actor.memberId) {
      throw new ForbiddenException('You can only review applications for your own employer job postings.');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const res = await tx.jobApplication.update({
        where: { id: applicationId },
        data: {
          status: body.status,
          employerNote: body.employerNote !== undefined ? body.employerNote : app.employerNote,
          internalNotes: body.internalNotes !== undefined ? body.internalNotes : app.internalNotes,
        },
      });
      await tx.jobApplicationHistory.create({
        data: {
          applicationId,
          actorId: actor.id,
          fromStatus: app.status,
          toStatus: body.status,
          note: body.employerNote || body.internalNotes,
        },
      });
      await tx.recruitmentActivity.create({
        data: {
          jobId: app.jobId,
          actorId: actor.id,
          action: `CANDIDATE_${body.status}`,
          details: `${app.member.fullName} moved to ${body.status}`,
        },
      });
      return res;
    });

    await this.notifications.notifyUser({
      userId: app.member.userId,
      type: 'JOB_APPLICATION_STATUS',
      title: `Job Application Update: ${body.status}`,
      body:
        body.employerNote ||
        `Your application for ${app.job.title} (${app.job.employer.companyName}) is now ${body.status}.`,
      linkUrl: '/jobs/my-applications',
      sendEmail: true,
    });

    await this.auditService.log({
      actorId: actor.id,
      action: 'JOB_APPLICATION_STATUS_UPDATED',
      entityType: 'JobApplication',
      entityId: applicationId,
      metadata: { from: app.status, to: body.status },
    });

    return updated;
  }

  async scheduleInterviewAdmin(
    actor: AuthUserSummary,
    applicationId: string,
    body: {
      scheduledAt: string;
      mode: string;
      locationOrUrl?: string;
      interviewer?: string;
      notes?: string;
    },
  ) {
    const app = await this.prisma.jobApplication.findUnique({
      where: { id: applicationId },
      include: {
        job: { include: { employer: true } },
        member: { select: { userId: true, fullName: true } },
      },
    });
    if (!app) throw new NotFoundException('Job application not found.');
    if (this.isExecutiveAdmin(actor)) {
      this.cityRouting.assertCityAccess(actor, app.assignedCityId, CityDepartmentCode.JOBS);
    } else if (app.job.employer.memberId !== actor.memberId) {
      throw new ForbiddenException('You can only review applications for your own employer job postings.');
    }

    const interview = await this.prisma.$transaction(async (tx) => {
      const iv = await tx.jobInterview.create({
        data: {
          applicationId,
          scheduledAt: new Date(body.scheduledAt),
          mode: body.mode || 'ONLINE',
          locationOrUrl: body.locationOrUrl,
          interviewer: body.interviewer,
          notes: body.notes,
        },
      });
      await tx.jobApplication.update({
        where: { id: applicationId },
        data: { status: JobApplicationStatus.INTERVIEW_SCHEDULED },
      });
      await tx.jobApplicationHistory.create({
        data: {
          applicationId,
          actorId: actor.id,
          fromStatus: app.status,
          toStatus: JobApplicationStatus.INTERVIEW_SCHEDULED,
          note: `Interview scheduled on ${new Date(body.scheduledAt).toLocaleString()} (${body.mode})`,
        },
      });
      await tx.recruitmentActivity.create({
        data: {
          jobId: app.jobId,
          actorId: actor.id,
          action: 'INTERVIEW_SCHEDULED',
          details: `Scheduled ${body.mode} interview for ${app.member.fullName}`,
        },
      });
      return iv;
    });

    await this.notifications.notifyUser({
      userId: app.member.userId,
      type: 'JOB_INTERVIEW_SCHEDULED',
      title: `Interview Scheduled: ${app.job.title}`,
      body: `Your ${body.mode} interview for ${app.job.title} at ${app.job.employer.companyName} is scheduled for ${new Date(body.scheduledAt).toLocaleString()}.`,
      linkUrl: '/jobs/my-applications',
      sendEmail: true,
    });

    return interview;
  }

  async getRecruitmentReportsAdmin(actor?: AuthUserSummary, cityId?: string) {
    const scope = actor
      ? this.cityRouting.getAdminScope(actor, CityDepartmentCode.JOBS)
      : { isGlobal: true, allowedCityIds: [] };
    const cityFilter = !scope.isGlobal
      ? { assignedCityId: { in: scope.allowedCityIds } }
      : cityId
        ? { assignedCityId: cityId }
        : {};

    const [jobsByStatus, appsByStatus, employersCount, interviewsCount, recentActivities, reportedJobsCount] =
      await Promise.all([
        this.prisma.jobListing.groupBy({
          by: ['status'],
          where: { deletedAt: null, ...cityFilter },
          _count: { _all: true },
        }),
        this.prisma.jobApplication.groupBy({
          by: ['status'],
          where: cityFilter,
          _count: { _all: true },
        }),
        this.prisma.employerProfile.count({ where: cityFilter }),
        this.prisma.jobInterview.count({
          where: scope.isGlobal && !cityId ? {} : { application: cityFilter },
        }),
        this.prisma.recruitmentActivity.findMany({
          where: scope.isGlobal && !cityId ? {} : { job: cityFilter },
          include: { job: { select: { title: true } } },
          orderBy: { createdAt: 'desc' },
          take: 20,
        }),
        this.prisma.jobReport.count({ where: { status: ReportStatus.OPEN, ...cityFilter } }),
      ]);

    return {
      jobsByStatus,
      appsByStatus,
      employersCount,
      interviewsCount,
      reportedJobsCount,
      recentActivities,
    };
  }

  async reportJob(
    actor: AuthUserSummary,
    jobId: string,
    body: { reason: string; details?: string },
  ) {
    if (!body.reason?.trim()) throw new BadRequestException('Report reason is required.');
    const job = await this.prisma.jobListing.findFirst({ where: { id: jobId, deletedAt: null } });
    if (!job) throw new NotFoundException('Job not found.');

    const created = await this.prisma.jobReport.create({
      data: {
        jobId,
        reporterUserId: actor.id,
        reason: body.reason.trim(),
        details: body.details?.trim(),
      },
    });

    const route = await this.cityRouting.registerRequest({
      entityType: 'JOB_REPORT',
      entityId: created.id,
      memberId: actor.memberId || null,
      cityName: job.locationCity,
      departmentCode: CityDepartmentCode.JOBS,
      status: ReportStatus.OPEN,
      title: `Reported Job Posting: ${job.title}`,
      linkUrl: '/admin/jobs/reports',
    });

    return this.prisma.jobReport.update({
      where: { id: created.id },
      data: {
        cityId: route.cityId,
        assignedCityId: route.assignedCityId,
        assignedAdminId: route.assignedAdminId,
        isFallbackAssigned: route.isFallbackAssigned,
      },
    });
  }

  async listReportedJobsAdmin(actor: AuthUserSummary, cityId?: string) {
    const scope = this.cityRouting.getAdminScope(actor, CityDepartmentCode.JOBS);
    const where: Prisma.JobReportWhereInput = {};
    if (!scope.isGlobal) {
      where.assignedCityId = { in: scope.allowedCityIds };
    } else if (cityId) {
      where.assignedCityId = cityId;
    }
    return this.prisma.jobReport.findMany({
      where,
      include: {
        job: {
          select: {
            id: true,
            title: true,
            locationCity: true,
            status: true,
            employer: { select: { id: true, companyName: true, verificationStatus: true } },
          },
        },
        reporter: { select: { id: true, fullName: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async resolveJobReportAdmin(
    actor: AuthUserSummary,
    reportId: string,
    body: { status: ReportStatus; resolutionNote?: string; suspendJob?: boolean; suspendEmployer?: boolean },
  ) {
    const rep = await this.prisma.jobReport.findUnique({
      where: { id: reportId },
      include: { job: { include: { employer: { include: { member: { select: { userId: true } } } } } } },
    });
    if (!rep) throw new NotFoundException('Job report not found.');
    this.cityRouting.assertCityAccess(actor, rep.assignedCityId, CityDepartmentCode.JOBS);

    await this.prisma.$transaction(async (tx) => {
      await tx.jobReport.update({
        where: { id: reportId },
        data: { status: body.status, resolutionNote: body.resolutionNote },
      });
      if (body.suspendJob) {
        await tx.jobListing.update({
          where: { id: rep.jobId },
          data: { status: JobListingStatus.FLAGGED, moderationNote: body.resolutionNote || rep.reason },
        });
      }
      if (body.suspendEmployer) {
        await tx.employerProfile.update({
          where: { id: rep.job.employerId },
          data: {
            verificationStatus: VerificationStatus.SUSPENDED,
            isVerified: false,
            isActive: false,
            verificationNote: body.resolutionNote || 'Suspended due to reported job listing',
          },
        });
      }
    });

    await this.cityRouting.syncRequestStatus({
      entityType: 'JOB_REPORT',
      entityId: reportId,
      status: body.status,
      actorId: actor.id,
      reason: body.resolutionNote || null,
    });

    await this.auditService.log({
      actorId: actor.id,
      action: 'JOB_REPORT_RESOLVED',
      entityType: 'JobReport',
      entityId: reportId,
      metadata: { ...body },
    });

    return { updated: true };
  }

  async listSavedJobs(userId: string) {
    const member = await this.prisma.memberProfile.findUniqueOrThrow({ where: { userId } });
    return this.prisma.savedJob.findMany({
      where: { memberId: member.id, job: { deletedAt: null } },
      include: {
        job: {
          include: {
            employer: { select: { companyName: true, city: true, isVerified: true } },
            jobCategory: true,
            _count: { select: { applications: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async saveJob(userId: string, jobId: string) {
    const member = await this.prisma.memberProfile.findUniqueOrThrow({ where: { userId } });
    return this.prisma.savedJob.upsert({
      where: { memberId_jobId: { memberId: member.id, jobId } },
      update: {},
      create: { memberId: member.id, jobId },
    });
  }

  async unsaveJob(userId: string, jobId: string) {
    const member = await this.prisma.memberProfile.findUniqueOrThrow({ where: { userId } });
    await this.prisma.savedJob.deleteMany({
      where: { memberId: member.id, jobId },
    });
    return { removed: true };
  }

  // Resume Library Management
  async listResumes(userId: string) {
    const member = await this.prisma.memberProfile.findUniqueOrThrow({ where: { userId } });
    const resumes = await this.prisma.candidateResume.findMany({
      where: { memberId: member.id },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
    });
    return Promise.all(
      resumes.map(async (r) => ({
        ...r,
        signedUrl: await this.storageService.getSignedDownloadUrl(r.storageKey, 300),
      })),
    );
  }

  async uploadResume(userId: string, file: Express.Multer.File, title?: string) {
    if (!file) throw new BadRequestException('Resume file is required.');
    this.validateDocumentUpload(file, {
      maxBytes: 5 * 1024 * 1024,
      label: 'Only PDF, DOC, and DOCX resumes are supported.',
    });

    const member = await this.prisma.memberProfile.findUniqueOrThrow({ where: { userId } });
    const uploaded = await this.storageService.uploadPrivate(`resumes/${member.id}`, file);
    const existingCount = await this.prisma.candidateResume.count({ where: { memberId: member.id } });
    const makeDefault = existingCount === 0;

    const resume = await this.prisma.candidateResume.create({
      data: {
        memberId: member.id,
        title: title?.trim() || uploaded.fileName,
        fileName: uploaded.fileName,
        storageKey: uploaded.storageKey,
        mimeType: uploaded.mimeType,
        sizeBytes: uploaded.sizeBytes,
        isDefault: makeDefault,
      },
    });

    if (makeDefault) {
      await this.prisma.candidateProfile.upsert({
        where: { memberId: member.id },
        update: { defaultResumeKey: uploaded.storageKey, defaultResumeName: uploaded.fileName },
        create: {
          memberId: member.id,
          defaultResumeKey: uploaded.storageKey,
          defaultResumeName: uploaded.fileName,
        },
      });
    }

    return {
      ...resume,
      signedUrl: await this.storageService.getSignedDownloadUrl(resume.storageKey, 300),
    };
  }

  async setDefaultResume(userId: string, resumeId: string) {
    const member = await this.prisma.memberProfile.findUniqueOrThrow({ where: { userId } });
    const target = await this.prisma.candidateResume.findFirst({
      where: { id: resumeId, memberId: member.id },
    });
    if (!target) throw new NotFoundException('Resume not found.');

    await this.prisma.$transaction([
      this.prisma.candidateResume.updateMany({
        where: { memberId: member.id },
        data: { isDefault: false },
      }),
      this.prisma.candidateResume.update({
        where: { id: resumeId },
        data: { isDefault: true },
      }),
      this.prisma.candidateProfile.upsert({
        where: { memberId: member.id },
        update: { defaultResumeKey: target.storageKey, defaultResumeName: target.fileName },
        create: {
          memberId: member.id,
          defaultResumeKey: target.storageKey,
          defaultResumeName: target.fileName,
        },
      }),
    ]);

    return { updated: true };
  }

  async replaceResume(userId: string, resumeId: string, file: Express.Multer.File, title?: string) {
    if (!file) throw new BadRequestException('Replacement resume file is required.');
    this.validateDocumentUpload(file, {
      maxBytes: 5 * 1024 * 1024,
      label: 'Only PDF, DOC, and DOCX resumes are supported.',
    });

    const member = await this.prisma.memberProfile.findUniqueOrThrow({ where: { userId } });
    const existing = await this.prisma.candidateResume.findFirst({
      where: { id: resumeId, memberId: member.id },
    });
    if (!existing) throw new NotFoundException('Resume not found.');

    const uploaded = await this.storageService.uploadPrivate(`resumes/${member.id}`, file);
    const updated = await this.prisma.candidateResume.update({
      where: { id: resumeId },
      data: {
        title: title?.trim() || uploaded.fileName,
        fileName: uploaded.fileName,
        storageKey: uploaded.storageKey,
        mimeType: uploaded.mimeType,
        sizeBytes: uploaded.sizeBytes,
      },
    });
    if (existing.isDefault) {
      await this.prisma.candidateProfile.upsert({
        where: { memberId: member.id },
        update: { defaultResumeKey: uploaded.storageKey, defaultResumeName: uploaded.fileName },
        create: {
          memberId: member.id,
          defaultResumeKey: uploaded.storageKey,
          defaultResumeName: uploaded.fileName,
        },
      });
    }
    await this.storageService.deleteObject(existing.storageKey);

    return {
      ...updated,
      signedUrl: await this.storageService.getSignedDownloadUrl(updated.storageKey, 3600),
    };
  }

  async deleteResume(userId: string, resumeId: string) {
    const member = await this.prisma.memberProfile.findUniqueOrThrow({ where: { userId } });
    const target = await this.prisma.candidateResume.findFirst({
      where: { id: resumeId, memberId: member.id },
    });
    if (!target) throw new NotFoundException('Resume not found.');

    await this.prisma.candidateResume.delete({ where: { id: resumeId } });
    await this.storageService.deleteObject(target.storageKey);
    if (target.isDefault) {
      const next = await this.prisma.candidateResume.findFirst({
        where: { memberId: member.id },
        orderBy: { createdAt: 'desc' },
      });
      await this.prisma.candidateProfile.updateMany({
        where: { memberId: member.id },
        data: {
          defaultResumeKey: next?.storageKey || null,
          defaultResumeName: next?.fileName || null,
        },
      });
      if (next) {
        await this.prisma.candidateResume.update({
          where: { id: next.id },
          data: { isDefault: true },
        });
      }
    }
    return { deleted: true };
  }

  async updateInterviewStatusAdmin(
    actor: AuthUserSummary,
    applicationId: string,
    interviewId: string,
    body: { status: string; notes?: string },
  ) {
    const iv = await this.prisma.jobInterview.findFirst({
      where: { id: interviewId, applicationId },
      include: {
        application: {
          include: {
            job: {
              select: {
                title: true,
                assignedCityId: true,
                employer: { select: { memberId: true } },
              },
            },
            member: { select: { userId: true } },
          },
        },
      },
    });
    if (!iv) throw new NotFoundException('Interview not found.');
    const isExec = this.isExecutiveAdmin(actor);
    const isEmployerOwner = iv.application.job.employer.memberId === actor.memberId;
    if (!isExec && !isEmployerOwner) {
      throw new ForbiddenException('Only the posting employer or an authorized admin can update this interview.');
    }
    if (isExec) {
      this.cityRouting.assertCityAccess(
        actor,
        iv.application.assignedCityId || iv.application.job.assignedCityId,
        CityDepartmentCode.JOBS,
      );
    }

    const updated = await this.prisma.jobInterview.update({
      where: { id: interviewId },
      data: { status: body.status, ...(body.notes ? { notes: body.notes } : {}) },
    });

    if (body.status === 'COMPLETED') {
      await this.prisma.jobApplication.update({
        where: { id: applicationId },
        data: { status: JobApplicationStatus.INTERVIEW_COMPLETED },
      });
      await this.prisma.jobApplicationHistory.create({
        data: {
          applicationId,
          actorId: actor.id,
          fromStatus: iv.application.status,
          toStatus: JobApplicationStatus.INTERVIEW_COMPLETED,
          note: body.notes || 'Interview marked completed',
        },
      });
    }

    await this.notifications.notifyUser({
      userId: iv.application.member.userId,
      type: 'JOB_INTERVIEW_UPDATE',
      title: `Interview Update: ${iv.application.job.title}`,
      body: `Interview status updated to ${body.status}.`,
      linkUrl: '/jobs?tab=applications',
    });

    return updated;
  }
}
