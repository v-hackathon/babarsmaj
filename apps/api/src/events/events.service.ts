import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CityDepartmentCode, EventCategory, EventStatus, Prisma, RegistrationStatus } from '@prisma/client';
import * as crypto from 'crypto';
import * as QRCode from 'qrcode';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.module';
import { PdfService } from '../pdf/pdf.module';
import { NotificationService } from '../notifications/notifications.service';
import { CityRoutingService } from '../cities/cities.service';
import { escapeHtml } from '../common/utils/security-sanitize.util';
import { AuthUserSummary, PERMISSIONS, RoleCode } from '@babar/shared-types';

@Injectable()
export class EventsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly pdfService: PdfService,
    private readonly notifications: NotificationService,
    private readonly cityRouting: CityRoutingService,
  ) {}

  private canViewAllEvents(actor?: AuthUserSummary, permission?: string): boolean {
    if (!actor) return false;
    if (actor.roles.includes(RoleCode.SUPER_ADMIN)) return true;
    return Boolean(permission && actor.permissions.includes(permission));
  }

  async listConventions(includeDraft = false, actor?: AuthUserSummary, cityId?: string) {
    const allowDraft = includeDraft && this.canViewAllEvents(actor, PERMISSIONS.CONVENTIONS_MANAGE);
    const scope =
      allowDraft && actor
        ? this.cityRouting.getAdminScope(actor, CityDepartmentCode.CONVENTIONS)
        : { isGlobal: true, allowedCityIds: [] };
    const where: Prisma.ConventionWhereInput = allowDraft ? {} : { status: EventStatus.PUBLISHED };
    if (allowDraft && !scope.isGlobal) {
      where.assignedCityId = { in: scope.allowedCityIds };
    } else if (cityId) {
      where.assignedCityId = cityId;
    }
    return this.prisma.convention.findMany({
      where,
      include: { events: { include: { sessions: true, _count: { select: { registrations: true } } } } },
      orderBy: { startDate: 'desc' },
    });
  }

  async createConvention(body: {
    slug: string;
    year: number;
    title: string;
    titleGu?: string;
    titleHi?: string;
    description: string;
    descriptionGu?: string;
    descriptionHi?: string;
    venue: string;
    city: string;
    startDate: string;
    endDate: string;
    registrationOpenAt: string;
    registrationCloseAt: string;
    registrationFee?: number;
    maxCapacity?: number;
  }, actor?: AuthUserSummary) {
    const created = await this.prisma.convention.create({
      data: {
        slug: String(body.slug || '').trim(),
        year: Number(body.year),
        title: String(body.title || '').trim(),
        titleGu: body.titleGu?.trim() || null,
        titleHi: body.titleHi?.trim() || null,
        description: String(body.description || '').trim(),
        descriptionGu: body.descriptionGu?.trim() || null,
        descriptionHi: body.descriptionHi?.trim() || null,
        venue: String(body.venue || '').trim(),
        city: String(body.city || '').trim(),
        startDate: new Date(body.startDate),
        endDate: new Date(body.endDate),
        registrationOpenAt: new Date(body.registrationOpenAt),
        registrationCloseAt: new Date(body.registrationCloseAt),
        registrationFee: body.registrationFee !== undefined ? Number(body.registrationFee) : 0,
        maxCapacity: body.maxCapacity !== undefined ? Number(body.maxCapacity) : null,
        status: EventStatus.PUBLISHED,
      },
    });
    const route = await this.cityRouting.registerRequest({
      entityType: 'CONVENTION',
      entityId: created.id,
      memberId: actor?.memberId || null,
      cityName: body.city,
      departmentCode: CityDepartmentCode.CONVENTIONS,
      status: EventStatus.PUBLISHED,
      title: `Convention Routed: ${created.title} (${body.city})`,
      linkUrl: '/admin/events',
    });
    return this.prisma.convention.update({
      where: { id: created.id },
      data: {
        cityId: route.cityId,
        assignedCityId: route.assignedCityId,
        assignedAdminId: route.assignedAdminId,
        isFallbackAssigned: route.isFallbackAssigned,
      },
    });
  }

  async listEvents(
    query: {
      category?: EventCategory;
      includeAll?: boolean;
      includePast?: boolean;
      cityId?: string;
      city?: string;
      page?: number;
      limit?: number;
    },
    actor?: AuthUserSummary,
  ) {
    const allowAll = Boolean(
      query.includeAll && this.canViewAllEvents(actor, PERMISSIONS.EVENTS_MANAGE),
    );
    const scope =
      allowAll && actor
        ? this.cityRouting.getAdminScope(actor, CityDepartmentCode.EVENTS)
        : { isGlobal: true, allowedCityIds: [] };
    const now = new Date();
    const where: Prisma.EventWhereInput = {
      deletedAt: null,
      ...(allowAll ? {} : { status: EventStatus.PUBLISHED }),
      ...(allowAll
        ? query.includePast
          ? { endAt: { lt: now } }
          : {}
        : query.includePast
          ? { endAt: { lt: now } }
          : { endAt: { gte: now } }),
      ...(query.category ? { category: query.category } : {}),
      ...(query.city?.trim() ? { city: { contains: query.city.trim(), mode: 'insensitive' } } : {}),
    };
    if (allowAll && !scope.isGlobal) {
      where.assignedCityId = { in: scope.allowedCityIds };
    } else if (query.cityId) {
      where.assignedCityId = query.cityId;
    }
    const take = Math.min(Math.max(Number(query.limit) || 60, 1), 100);
    const skip = (Math.max(Number(query.page) || 1, 1) - 1) * take;
    return this.prisma.event.findMany({
      where,
      skip,
      take,
      include: {
        sessions: { orderBy: { startAt: 'asc' } },
        _count: { select: { registrations: true } },
      },
      orderBy: { startAt: query.includePast ? 'desc' : 'asc' },
    });
  }

  async createEvent(body: {
    conventionId?: string;
    slug: string;
    category: EventCategory;
    title: string;
    titleGu?: string;
    titleHi?: string;
    description: string;
    descriptionGu?: string;
    descriptionHi?: string;
    venue: string;
    city: string;
    startAt: string;
    endAt?: string;
    maxParticipants?: number;
    status?: EventStatus;
  }, actor?: AuthUserSummary) {
    const parsedStart = new Date(body.startAt);
    if (Number.isNaN(parsedStart.getTime())) {
      throw new BadRequestException('Valid startAt date is required.');
    }
    if (!body.category || !Object.values(EventCategory).includes(body.category)) {
      throw new BadRequestException('Invalid event category.');
    }
    const parsedEnd = body.endAt
      ? new Date(body.endAt)
      : new Date(parsedStart.getTime() + 2 * 60 * 60 * 1000);
    if (Number.isNaN(parsedEnd.getTime())) {
      throw new BadRequestException('Valid endAt date is required.');
    }
    const nextStatus =
      body.status && Object.values(EventStatus).includes(body.status)
        ? body.status
        : EventStatus.PUBLISHED;

    const created = await this.prisma.event.create({
      data: {
        conventionId: body.conventionId || null,
        slug: String(body.slug || '').trim(),
        category: body.category,
        title: String(body.title || '').trim(),
        titleGu: body.titleGu?.trim() || null,
        titleHi: body.titleHi?.trim() || null,
        description: String(body.description || '').trim(),
        descriptionGu: body.descriptionGu?.trim() || null,
        descriptionHi: body.descriptionHi?.trim() || null,
        venue: String(body.venue || '').trim(),
        city: String(body.city || '').trim(),
        startAt: parsedStart,
        endAt: parsedEnd,
        maxParticipants: body.maxParticipants !== undefined ? Number(body.maxParticipants) : null,
        status: nextStatus,
      },
    });
    const route = await this.cityRouting.registerRequest({
      entityType: 'EVENT',
      entityId: created.id,
      memberId: actor?.memberId || null,
      cityName: body.city,
      departmentCode: CityDepartmentCode.EVENTS,
      status: EventStatus.PUBLISHED,
      title: `Event Routed: ${created.title} (${body.city})`,
      linkUrl: '/admin/conventions',
    });
    return this.prisma.event.update({
      where: { id: created.id },
      data: {
        cityId: route.cityId,
        assignedCityId: route.assignedCityId,
        assignedAdminId: route.assignedAdminId,
        isFallbackAssigned: route.isFallbackAssigned,
      },
    });
  }

  async addSession(
    eventId: string,
    body: {
      title: string;
      speakerName?: string;
      speakerBio?: string;
      hallName?: string;
      startAt: string;
      endAt: string;
    },
    actor?: AuthUserSummary,
  ) {
    const ev = await this.prisma.event.findUnique({ where: { id: eventId } });
    if (!ev || ev.deletedAt) throw new NotFoundException('Event not found.');
    if (actor) {
      this.cityRouting.assertCityAccess(actor, ev.assignedCityId, CityDepartmentCode.EVENTS);
    }
    return this.prisma.eventSession.create({
      data: {
        eventId,
        title: String(body.title || '').trim(),
        speakerName: body.speakerName?.trim() || null,
        speakerBio: body.speakerBio?.trim() || null,
        hallName: body.hallName?.trim() || null,
        startAt: new Date(body.startAt),
        endAt: new Date(body.endAt),
      },
    });
  }

  async registerForEvent(
    userId: string,
    eventId: string,
    body: {
      attendeeCount?: number;
      isMinor?: boolean;
      guardianName?: string;
      guardianPhone?: string;
      guardianConsent?: boolean;
      academicInfo?: string;
    },
  ) {
    if (body.isMinor && (!body.guardianName || !body.guardianConsent)) {
      throw new BadRequestException(
        'Guardian name and explicit guardian consent are required for minors.',
      );
    }

    const member = await this.prisma.memberProfile.findUniqueOrThrow({ where: { userId } });
    const registrationCode = `BCE-${crypto.randomInt(100000, 999999)}`;
    const qrToken = crypto.randomBytes(20).toString('hex');

    const { event, reg } = await this.prisma.$transaction(async (tx) => {
      const ev = await tx.event.findUnique({
        where: { id: eventId },
        include: { _count: { select: { registrations: true } } },
      });
      if (!ev || ev.deletedAt || ev.status !== EventStatus.PUBLISHED || !ev.isRegistrationOpen) {
        throw new NotFoundException('Event registration is not open.');
      }
      if (ev.maxParticipants && ev._count.registrations >= ev.maxParticipants) {
        throw new BadRequestException('Event capacity has been reached.');
      }

      const existing = await tx.eventRegistration.findUnique({
        where: { eventId_memberId: { eventId, memberId: member.id } },
      });
      if (existing) {
        throw new ConflictException('You are already registered for this event.');
      }

      const createdReg = await tx.eventRegistration.create({
        data: {
          registrationCode,
          eventId,
          memberId: member.id,
          qrToken,
          status: RegistrationStatus.APPROVED,
          attendeeCount: Math.max(1, Number(body.attendeeCount) || 1),
          isMinor: Boolean(body.isMinor),
          guardianName: body.guardianName,
          guardianPhone: body.guardianPhone,
          guardianConsentAt: body.guardianConsent ? new Date() : null,
          academicInfo: body.academicInfo,
        },
        include: { event: true },
      });
      return { event: ev, reg: createdReg };
    });

    await this.notifications.notifyUser({
      userId,
      type: 'EVENT_REGISTRATION',
      title: `Confirmed: ${event.title}`,
      body: `Registration code ${registrationCode} confirmed for ${event.venue}, ${event.city}.`,
      linkUrl: '/events',
    });

    const qrDataUrl = await QRCode.toDataURL(qrToken);
    return { ...reg, qrDataUrl };
  }

  async myRegistrations(userId: string) {
    const member = await this.prisma.memberProfile.findUniqueOrThrow({ where: { userId } });
    const regs = await this.prisma.eventRegistration.findMany({
      where: { memberId: member.id },
      include: { event: true, attendance: true, certificate: true },
      orderBy: { createdAt: 'desc' },
    });
    return Promise.all(
      regs.map(async (r) => ({
        ...r,
        qrDataUrl: await QRCode.toDataURL(r.qrToken),
      })),
    );
  }

  async checkInByQr(actor: AuthUserSummary, qrToken: string) {
    const reg = await this.prisma.eventRegistration.findUnique({
      where: { qrToken },
      include: { event: true, member: { select: { fullName: true, memberNumber: true } } },
    });
    if (!reg) throw new NotFoundException('Invalid QR registration token.');
    this.cityRouting.assertCityAccess(actor, reg.event.assignedCityId, CityDepartmentCode.EVENTS);
    if (reg.status !== RegistrationStatus.APPROVED) {
      throw new BadRequestException(`Registration status is ${reg.status}`);
    }

    const existing = await this.prisma.attendanceRecord.findUnique({
      where: { registrationId: reg.id },
    });
    if (existing) {
      return { alreadyCheckedIn: true, attendance: existing, registration: reg };
    }

    const attendance = await this.prisma.attendanceRecord.create({
      data: {
        registrationId: reg.id,
        checkedInById: actor.id,
        method: 'QR',
      },
    });
    await this.auditService.log({
      actorId: actor.id,
      action: 'EVENT_QR_CHECKIN',
      entityType: 'EventRegistration',
      entityId: reg.id,
    });
    return { alreadyCheckedIn: false, attendance, registration: reg };
  }

  async issueCertificate(actor: AuthUserSummary, registrationId: string) {
    const reg = await this.prisma.eventRegistration.findUnique({
      where: { id: registrationId },
      include: { event: true, member: true, certificate: true },
    });
    if (!reg) throw new NotFoundException('Registration not found.');
    const isAdmin =
      actor.permissions.includes(PERMISSIONS.EVENTS_MANAGE) ||
      actor.roles.includes(RoleCode.SUPER_ADMIN);
    if (!isAdmin && reg.member.userId !== actor.id) {
      throw new ForbiddenException('Forbidden');
    }
    if (isAdmin && reg.member.userId !== actor.id) {
      this.cityRouting.assertCityAccess(actor, reg.event.assignedCityId, CityDepartmentCode.EVENTS);
    }
    if (reg.status !== RegistrationStatus.APPROVED) {
      throw new BadRequestException('Certificates can only be issued for approved registrations.');
    }

    let cert = reg.certificate;
    if (!cert) {
      cert = await this.prisma.certificate.create({
        data: {
          registrationId: reg.id,
          certificateNumber: `BCC-${new Date().getFullYear()}-${crypto.randomInt(10000, 99999)}`,
          title: reg.event.title,
        },
      });
    }

    const html = `<!DOCTYPE html><html><head><meta charset="utf-8">
    <link href="https://fonts.googleapis.com/css2?family=Noto+Sans+Devanagari:wght@400;700&family=Noto+Sans+Gujarati:wght@400;700&family=Noto+Sans:wght@400;700&display=swap" rel="stylesheet">
    <style>
      body{font-family:'Noto Sans','Noto Sans Gujarati','Noto Sans Devanagari',sans-serif;padding:30px;background:#fff;color:#202938}
      .cert{border:6px double #D6A84B;padding:44px;text-align:center;background:#F7F5EF}
      h1{color:#101D35;margin:0;font-size:28px;letter-spacing:1px}
      h2{color:#28745B;margin:14px 0;font-size:20px}
      .name{font-size:26px;font-weight:700;color:#101D35;border-bottom:2px solid #D6A84B;display:inline-block;padding:6px 28px;margin:18px 0}
      .meta{font-size:12px;color:#64748B;margin-top:26px}
    </style></head><body>
      <div class="cert">
        <h1>BABAR COMMUNITY</h1>
        <h2>CERTIFICATE OF PARTICIPATION</h2>
        <p>This certificate is proudly presented to</p>
        <div class="name">${escapeHtml(reg.member.fullName)}</div>
        <p>for participating in <strong>${escapeHtml(reg.event.title)}</strong></p>
        <p>held at ${escapeHtml(reg.event.venue)}, ${escapeHtml(reg.event.city)}</p>
        <div class="meta">Certificate No: ${escapeHtml(cert.certificateNumber)} • Member ID: ${escapeHtml(reg.member.memberNumber)}</div>
      </div>
    </body></html>`;

    return this.pdfService.renderHtmlToPdf(html);
  }

  async listEventRegistrationsAdmin(eventId: string, actor?: AuthUserSummary) {
    if (actor) {
      const ev = await this.prisma.event.findUnique({ where: { id: eventId } });
      if (!ev) throw new NotFoundException('Event not found.');
      this.cityRouting.assertCityAccess(actor, ev.assignedCityId, CityDepartmentCode.EVENTS);
    }
    return this.prisma.eventRegistration.findMany({
      where: { eventId },
      include: {
        member: { select: { id: true, fullName: true, memberNumber: true, nativeVillage: true, city: true } },
        attendance: true,
        certificate: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async updateRegistrationStatusAdmin(
    actor: AuthUserSummary,
    registrationId: string,
    status: RegistrationStatus,
  ) {
    const reg = await this.prisma.eventRegistration.findUnique({
      where: { id: registrationId },
      include: { event: true, member: { select: { userId: true } } },
    });
    if (!reg) throw new NotFoundException('Registration not found.');
    this.cityRouting.assertCityAccess(actor, reg.event.assignedCityId, CityDepartmentCode.EVENTS);

    const updated = await this.prisma.eventRegistration.update({
      where: { id: registrationId },
      data: { status },
    });
    await this.notifications.notifyUser({
      userId: reg.member.userId,
      type: 'EVENT_REGISTRATION_STATUS',
      title: `Event Registration ${status}: ${reg.event.title}`,
      body: `Your registration (${reg.registrationCode}) is now ${status}.`,
      linkUrl: '/conventions',
    });
    return updated;
  }
}
