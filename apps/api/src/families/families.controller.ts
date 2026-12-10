import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { FamilyRelation, Gender } from '@prisma/client';
import { AuthUserSummary, PERMISSIONS } from '@babar/shared-types';
import { CurrentUser, RequirePermissions } from '../common/decorators/auth.decorators';
import { FamiliesService } from './families.service';

@ApiTags('Families')
@ApiBearerAuth()
@Controller('families')
export class FamiliesController {
  constructor(private readonly familiesService: FamiliesService) {}

  @Get('me')
  myFamilies(@CurrentUser('id') userId: string) {
    return this.familiesService.getMyFamilies(userId);
  }

  @Post()
  register(
    @CurrentUser('id') userId: string,
    @Body()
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
    return this.familiesService.registerFamily(userId, body);
  }

  @Post(':id/members')
  addMember(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
    @Body()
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
    return this.familiesService.addFamilyMember(userId, id, body);
  }

  @Patch('members/:familyMemberId/consent')
  consent(
    @CurrentUser('id') userId: string,
    @Param('familyMemberId') familyMemberId: string,
    @Body('allowView') allowView: boolean,
  ) {
    return this.familiesService.grantFamilyConsent(userId, familyMemberId, allowView);
  }

  @RequirePermissions(PERMISSIONS.FAMILIES_READ)
  @Get('admin')
  adminList(@CurrentUser() actor: AuthUserSummary, @Query('search') search?: string) {
    return this.familiesService.listAllFamiliesAdmin(actor, search);
  }
}
