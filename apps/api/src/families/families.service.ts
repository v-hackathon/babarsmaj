import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { FamilyRelation, Gender, Prisma } from '@prisma/client';
import * as crypto from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.module';
import { CityRoutingService } from '../cities/cities.service';
import { AuthUserSummary, PERMISSIONS, RoleCode } from '@babar/shared-types';

@Injectable()
export class FamiliesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly cityRouting: CityRoutingService,
  ) {}

  async getMyFamilies(userId: string) {
    const member = await this.prisma.memberProfile.findUniqueOrThrow({ where: { userId } });
    const families = await this.prisma.familyProfile.findMany({
      where: {
        deletedAt: null,
        OR: [
          { headMemberId: member.id },
          { members: { some: { memberId: member.id } } },
        ],
      },
      include: {
        headMember: { select: { id: true, fullName: true, memberNumber: true } },
        members: {
          include: {
            member: { select: { id: true, fullName: true, memberNumber: true } },
          },
        },
      },
    });

    // Enforce relationship & consent-based visibility: personal DOB/occupation of another linked adult member
    // is only returned if they granted consent (`consentGrantedByMember` & `canViewPersonalDetails`).
    return families.map((fam) => ({
      ...fam,
      members: fam.members.map((fm) => {
        const isSelf = fm.memberId === member.id;
        const canView = isSelf || !fm.memberId || (fm.consentGrantedByMember && fm.canViewPersonalDetails);
        return {
          ...fm,
          dateOfBirth: canView ? fm.dateOfBirth : null,
          education: canView ? fm.education : null,
          occupation: canView ? fm.occupation : null,
        };
      }),
    }));
  }

  async registerFamily(
    userId: string,
    body: {
      familyName: string;
      nativeVillage?: string;
      addressLine1?: string;
      city?: string;
      district?: string;
      state?: string;
      postalCode?: string;
    },
  ) {
    if (!body.familyName?.trim()) {
      throw new BadRequestException('Family name is required.');
    }
    const member = await this.prisma.memberProfile.findUniqueOrThrow({ where: { userId } });
    const familyCode = `BCF-${new Date().getFullYear()}-${crypto.randomInt(1000, 9999)}`;

    const family = await this.prisma.$transaction(async (tx) => {
      const fam = await tx.familyProfile.create({
        data: {
          familyCode,
          familyName: body.familyName.trim(),
          headMemberId: member.id,
          nativeVillage: body.nativeVillage,
          addressLine1: body.addressLine1,
          city: body.city,
          district: body.district,
          state: body.state,
          postalCode: body.postalCode,
        },
      });
      await tx.familyMember.create({
        data: {
          familyId: fam.id,
          memberId: member.id,
          fullName: member.fullName,
          relation: FamilyRelation.HEAD,
          gender: member.gender,
          dateOfBirth: member.dateOfBirth,
          education: member.education,
          occupation: member.occupation,
          isAuthorizedAccount: true,
          canViewPersonalDetails: true,
          consentGrantedByMember: true,
        },
      });
      return fam;
    });

    await this.auditService.log({
      actorId: userId,
      action: 'FAMILY_CREATED',
      entityType: 'FamilyProfile',
      entityId: family.id,
    });
    return family;
  }

  async addFamilyMember(
    userId: string,
    familyId: string,
    body: {
      fullName: string;
      relation: FamilyRelation;
      gender?: Gender;
      dateOfBirth?: string;
      education?: string;
      occupation?: string;
      linkedMemberNumber?: string;
    },
  ) {
    if (!body?.fullName?.trim()) {
      throw new BadRequestException('Full name is required.');
    }
    if (!body?.relation || !Object.values(FamilyRelation).includes(body.relation)) {
      throw new BadRequestException('Valid family relation is required.');
    }
    if (body.gender !== undefined && !Object.values(Gender).includes(body.gender)) {
      throw new BadRequestException('Invalid gender.');
    }
    let parsedDob: Date | undefined;
    if (body.dateOfBirth) {
      parsedDob = new Date(body.dateOfBirth);
      if (Number.isNaN(parsedDob.getTime())) {
        throw new BadRequestException('Invalid date of birth.');
      }
    }

    const actorMember = await this.prisma.memberProfile.findUniqueOrThrow({ where: { userId } });
    const family = await this.prisma.familyProfile.findUnique({ where: { id: familyId } });
    if (!family || family.deletedAt) throw new NotFoundException('Family not found.');
    if (family.headMemberId !== actorMember.id) {
      throw new ForbiddenException('Only the family head can add family members.');
    }

    let linkedMemberId: string | null = null;
    if (body.linkedMemberNumber) {
      const target = await this.prisma.memberProfile.findUnique({
        where: { memberNumber: body.linkedMemberNumber.trim() },
        include: { privacyPreference: true },
      });
      if (!target) throw new NotFoundException('Referenced member number not found.');
      if (target.privacyPreference && !target.privacyPreference.allowFamilyLinking) {
        throw new ForbiddenException('This member has disabled family account linking.');
      }
      linkedMemberId = target.id;
    }

    return this.prisma.familyMember.create({
      data: {
        familyId,
        memberId: linkedMemberId,
        fullName: body.fullName.trim().slice(0, 120),
        relation: body.relation,
        gender: body.gender,
        dateOfBirth: parsedDob,
        education: body.education?.trim().slice(0, 160),
        occupation: body.occupation?.trim().slice(0, 160),
        // Linked members must explicitly grant consent before their personal details are shared
        isAuthorizedAccount: false,
        canViewPersonalDetails: !linkedMemberId,
        consentGrantedByMember: !linkedMemberId,
      },
    });
  }

  async grantFamilyConsent(userId: string, familyMemberId: string, allowView: boolean) {
    if (typeof allowView !== 'boolean') {
      throw new BadRequestException('allowView must be a boolean.');
    }
    const member = await this.prisma.memberProfile.findUniqueOrThrow({ where: { userId } });
    const fm = await this.prisma.familyMember.findUnique({ where: { id: familyMemberId } });
    if (!fm || fm.memberId !== member.id) {
      throw new ForbiddenException('You can only manage consent for your own family link.');
    }
    return this.prisma.familyMember.update({
      where: { id: familyMemberId },
      data: {
        consentGrantedByMember: allowView,
        canViewPersonalDetails: allowView,
      },
    });
  }

  async listAllFamiliesAdmin(actor: AuthUserSummary, search?: string) {
    if (
      !actor.roles.includes(RoleCode.SUPER_ADMIN) &&
      !actor.permissions.includes(PERMISSIONS.FAMILIES_READ)
    ) {
      throw new ForbiddenException('Forbidden');
    }
    const scope = this.cityRouting.getAdminScope(actor);
    const where: Prisma.FamilyProfileWhereInput = {
      deletedAt: null,
      ...(scope.isGlobal ? {} : { headMember: { assignedCityId: { in: scope.allowedCityIds } } }),
      ...(search?.trim()
        ? {
            OR: [
              { familyName: { contains: search.trim(), mode: 'insensitive' } },
              { familyCode: { contains: search.trim(), mode: 'insensitive' } },
              { city: { contains: search.trim(), mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    return this.prisma.familyProfile.findMany({
      where,
      include: {
        headMember: { select: { id: true, fullName: true, memberNumber: true } },
        _count: { select: { members: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }
}
